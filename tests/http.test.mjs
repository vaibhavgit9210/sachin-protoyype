// Server hardening: sessions, CSRF, security headers, signed + re-authorised file links, rate limiting.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from '../server/index.js';

let srv; let base;
before(async () => {
  srv = createServer({ log: false, secret: 'test-secret' });
  await new Promise((r) => srv.server.listen(0, r));
  base = `http://localhost:${srv.server.address().port}`;
});
after(() => { srv.server.closeAllConnections?.(); srv.server.close(); });

class Client {
  cookie = ''; csrf = '';
  take(r) { const sc = r.headers.get('set-cookie'); if (sc) this.cookie = sc.split(';')[0]; }
  async session() { const r = await fetch(`${base}/api/session`, { headers: { cookie: this.cookie } }); this.take(r); const j = await r.json(); this.csrf = j.csrf; return r; }
  async rpc(method, args = {}, { csrf = true } = {}) {
    const r = await fetch(`${base}/api/rpc/${method}`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: this.cookie, ...(csrf ? { 'x-csrf-token': this.csrf } : {}) }, body: JSON.stringify(args) });
    this.take(r);
    const j = await r.json();
    if (j.csrf) this.csrf = j.csrf;
    return { status: r.status, ...j };
  }
  get(path) { return fetch(`${base}${path}`, { headers: { cookie: this.cookie } }); }
  async login(email) { await this.session(); const r = await this.rpc('auth.login', { email, password: 'Demo@1234' }); assert.equal(r.status, 200, JSON.stringify(r.error)); return r; }
}
const appId = (ref) => srv.state.db.applications.find((a) => a.ref === ref).id;

test('session cookie is HttpOnly/SameSite and responses carry security headers', async () => {
  const r = await new Client().session();
  const sc = r.headers.get('set-cookie');
  assert.match(sc, /HttpOnly/);
  assert.match(sc, /SameSite=Lax/);
  assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('cache-control'), 'no-store');
});

test('state-changing calls require the CSRF token; data calls require a session', async () => {
  const c = new Client();
  await c.session();
  const noToken = await c.rpc('auth.login', { email: 'priya.menon@acme.example', password: 'Demo@1234' }, { csrf: false });
  assert.equal(noToken.status, 403);
  assert.equal(noToken.error.code, 'CSRF');
  const anon = await c.rpc('company.overview');
  assert.equal(anon.status, 401);
  const unknown = await c.rpc('db.dump');
  assert.equal(unknown.status, 404);
});

test('sign-in rotates the session id (no session fixation)', async () => {
  const c = new Client();
  await c.session();
  const before = c.cookie;
  await c.rpc('auth.login', { email: 'priya.menon@acme.example', password: 'Demo@1234' });
  assert.notEqual(c.cookie, before);
  const me = await c.rpc('auth.me');
  assert.equal(me.result.user.name, 'Priya Menon');
});

test('file links are signed, bound to the session, re-authorised at download, and die when access is revoked', async () => {
  const priya = new Client();
  await priya.login('priya.menon@acme.example');
  const id = `dossier:${appId('TX-1009')}:candidate_summary`;
  const link = await priya.rpc('documents.link', { id });
  assert.equal(link.status, 200);
  const ok = await priya.get(link.result.url);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('content-type'), 'application/pdf');
  assert.match(ok.headers.get('content-disposition'), /^attachment/);
  assert.equal(Buffer.from(await ok.arrayBuffer()).subarray(0, 4).toString(), '%PDF');
  // Another browser (no session / other user) cannot use the link.
  const stranger = new Client();
  await stranger.session();
  assert.equal((await stranger.get(link.result.url)).status, 403);
  // Tampering breaks the signature.
  assert.equal((await priya.get(link.result.url.replace(/.$/, (ch) => (ch === 'A' ? 'B' : 'A')))).status, 403);
  // Other tenants cannot even obtain a link.
  const suresh = new Client();
  await suresh.login('suresh.iyer@meridian.example');
  assert.equal((await suresh.rpc('documents.link', { id })).status, 404);
  // Revocation: after the client rejects, the previously issued link stops working.
  const rej = await priya.rpc('client.reject', { applicationId: appId('TX-1009'), reason: 'Not the right fit for this role' });
  assert.equal(rej.status, 200);
  assert.equal((await priya.get(link.result.url)).status, 404);
});

test('repeated failed sign-ins are rate limited', async () => {
  const c = new Client();
  await c.session();
  let last;
  for (let i = 0; i < 11; i++) last = await c.rpc('auth.login', { email: 'priya.menon@acme.example', password: `wrong-${i}` });
  assert.equal(last.status, 429);
  assert.equal(last.error.code, 'RATE_LIMITED');
});
