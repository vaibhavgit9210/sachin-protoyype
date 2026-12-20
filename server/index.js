// TALHEX prototype server — zero dependencies (Node ≥ 20).
// * Every API request runs through core/service, which authorises the caller (tenant isolation,
//   roles, shortlist gates, consent). The UI is never trusted for access control.
// * Files are served only via short-lived signed URLs, and the permission check is re-run at
//   download time, so revoked access also blocks previously issued links.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedDemo } from '../core/seed.js';
import { AppError, clock } from '../core/util.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIST = resolve(process.env.WEB_DIST || join(ROOT, 'web', 'dist'));
const MIME_TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json', '.map': 'application/json' };
const SESSION_IDLE_MS = 8 * 60 * 60 * 1000;
const LINK_TTL_MS = 5 * 60 * 1000;
const MAX_BODY = 9 * 1024 * 1024;

export const scryptHasher = {
  hash(pw) { const salt = randomBytes(16); return `scrypt$${salt.toString('base64')}$${scryptSync(String(pw), salt, 32).toString('base64')}`; },
  verify(pw, stored) {
    const [alg, s, k] = String(stored || '').split('$');
    if (alg !== 'scrypt' || !s || !k) return false;
    const key = scryptSync(String(pw), Buffer.from(s, 'base64'), 32);
    const expected = Buffer.from(k, 'base64');
    return key.length === expected.length && timingSafeEqual(key, expected);
  },
};

export function createServer({ demo = process.env.DEMO !== '0', secret = process.env.SESSION_SECRET || randomBytes(32).toString('hex'), log = true } = {}) {
  let state = seedDemo({ hasher: scryptHasher, demo });
  const sessions = new Map();
  const loginAttempts = new Map();
  const secureCookies = process.env.COOKIE_SECURE === '1';

  const sign = (payload) => createHmac('sha256', secret).update(payload).digest('base64url');
  const newSession = () => { const s = { id: randomBytes(24).toString('base64url'), csrf: randomBytes(24).toString('base64url'), userId: null, membershipId: null, lastSeen: Date.now() }; sessions.set(s.id, s); return s; };
  function getSession(req) {
    const sid = /(?:^|;\s*)tx_sid=([^;]+)/.exec(req.headers.cookie || '')?.[1];
    const s = sid && sessions.get(sid);
    if (s && Date.now() - s.lastSeen < SESSION_IDLE_MS) { s.lastSeen = Date.now(); return s; }
    if (s) sessions.delete(sid);
    return null;
  }
  const setCookie = (res, s) => res.setHeader('Set-Cookie', `tx_sid=${s.id}; Path=/; HttpOnly; SameSite=Lax${secureCookies ? '; Secure' : ''}; Max-Age=${SESSION_IDLE_MS / 1000}`);
  /** Rotate the session id on privilege change (prevents session fixation). */
  function rotate(res, s, patch) { sessions.delete(s.id); const n = { ...newSession(), ...patch }; sessions.set(n.id, n); setCookie(res, n); return n; }
  const ctxOf = (s) => (s?.userId ? state.svc.buildContext(s.userId, s.membershipId) : null);

  function securityHeaders(res) {
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  }
  const json = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
  const fail = (res, e) => {
    if (e instanceof AppError) return json(res, e.status || 400, { error: e.toJSON() });
    console.error(e);
    return json(res, 500, { error: { code: 'INTERNAL', message: 'Something went wrong. The error has been logged.' } });
  };
  function readBody(req) {
    return new Promise((ok, ko) => {
      let size = 0; const chunks = [];
      req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { ko(new AppError('PAYLOAD_TOO_LARGE', 'Request too large.', 413)); req.destroy(); } else chunks.push(c); });
      req.on('end', () => { try { ok(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { ko(new AppError('BAD_JSON', 'Invalid JSON body.', 400)); } });
      req.on('error', ko);
    });
  }
  function rateLimited(ip) {
    const now = Date.now();
    const a = (loginAttempts.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
    loginAttempts.set(ip, a);
    return a.length >= 10;
  }

  function fileLink(s, kind, id, version, inline) {
    const payload = Buffer.from(JSON.stringify({ k: kind, id, v: version || null, i: !!inline, u: s.userId, m: s.membershipId, exp: Date.now() + LINK_TTL_MS })).toString('base64url');
    return `/api/files/${payload}.${sign(payload)}`;
  }

  async function handleRpc(req, res, method) {
    let s = getSession(req);
    if (!s) return json(res, 401, { error: { code: 'NO_SESSION', message: 'Session expired. Reload the page.' } });
    if (req.headers['x-csrf-token'] !== s.csrf) return json(res, 403, { error: { code: 'CSRF', message: 'Security token mismatch. Reload the page.' } });
    const args = await readBody(req);
    const ctx = ctxOf(s);
    const svc = state.svc;
    switch (method) {
      case 'auth.login': {
        const ip = req.socket.remoteAddress;
        if (rateLimited(ip)) throw new AppError('RATE_LIMITED', 'Too many sign-in attempts. Try again in 10 minutes.', 429);
        try {
          const r = svc.call('auth.login', null, args);
          s = rotate(res, s, { userId: r.userId, membershipId: r.membershipId });
        } catch (e) { loginAttempts.get(ip)?.push(Date.now()) ?? loginAttempts.set(ip, [Date.now()]); throw e; }
        return json(res, 200, { result: svc.call('auth.me', ctxOf(s)), csrf: s.csrf });
      }
      case 'auth.logout': { s = rotate(res, s, { userId: null, membershipId: null }); return json(res, 200, { result: { ok: true }, csrf: s.csrf }); }
      case 'auth.switchContext': { const r = svc.call(method, ctx, args); s.membershipId = r.membershipId; return json(res, 200, { result: svc.call('auth.me', ctxOf(s)) }); }
      case 'signup.complete': case 'talent.register': {
        const r = svc.call(method, ctx, args);
        s = rotate(res, s, { userId: r.userId, membershipId: r.membershipId });
        return json(res, 200, { result: r, csrf: s.csrf });
      }
      case 'demo.loginAs': {
        if (!demo) throw new AppError('FORBIDDEN', 'Demo mode is disabled.', 403);
        const c = svc.buildContext(args.userId, args.membershipId);
        if (!c || !state.db.users.find((u) => u.id === args.userId)?.demoAccount) throw new AppError('NOT_FOUND', 'Unknown demo user.', 404);
        s = rotate(res, s, { userId: c.userId, membershipId: c.membershipId });
        return json(res, 200, { result: svc.call('auth.me', ctxOf(s)), csrf: s.csrf });
      }
      case 'demo.reset': {
        if (!demo) throw new AppError('FORBIDDEN', 'Demo mode is disabled.', 403);
        clock.offsetMs = 0; // undo any "advance clock" before re-seeding relative to today
        state = seedDemo({ hasher: scryptHasher, demo });
        for (const x of sessions.values()) { x.userId = null; x.membershipId = null; }
        return json(res, 200, { result: { ok: true } });
      }
      case 'documents.link': {
        svc.call('documents.content', ctx, { id: args.id, version: args.version, check: true }); // authorise now (and again at download)
        return json(res, 200, { result: { url: fileLink(s, 'doc', args.id, args.version, args.inline), expiresInSeconds: LINK_TTL_MS / 1000 } });
      }
      case 'exports.link': {
        svc.call('exports.content', ctx, { jobId: args.jobId, check: true });
        return json(res, 200, { result: { url: fileLink(s, 'export', args.jobId), expiresInSeconds: LINK_TTL_MS / 1000 } });
      }
      default:
        return json(res, 200, { result: svc.call(method, ctx, args) });
    }
  }

  function handleFile(req, res, token) {
    const [payload, sig] = String(token).split('.');
    const expected = payload ? sign(payload) : '';
    if (!sig || sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return json(res, 403, { error: { code: 'BAD_LINK', message: 'Invalid link.' } });
    let p; try { p = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')); } catch { return json(res, 400, { error: { code: 'BAD_LINK', message: 'Invalid link.' } }); }
    if (Date.now() > p.exp) return json(res, 410, { error: { code: 'LINK_EXPIRED', message: 'This download link has expired. Open the document again from your workspace.' } });
    // Bind the link to the browser session that requested it and re-check permissions now.
    const s = getSession(req);
    if (!s || s.userId !== p.u) return json(res, 403, { error: { code: 'FORBIDDEN', message: 'Sign in to download this file.' } });
    const ctx = state.svc.buildContext(p.u, p.m);
    const file = p.k === 'export' ? state.svc.call('exports.content', ctx, { jobId: p.id }) : state.svc.call('documents.content', ctx, { id: p.id, version: p.v });
    const bytes = Buffer.from(file.base64, 'base64');
    const inline = p.i && file.mime === 'application/pdf';
    if (inline) res.removeHeader('Content-Security-Policy'); // let the browser's PDF viewer render it
    res.writeHead(200, { 'Content-Type': file.mime, 'Content-Length': bytes.length, 'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${file.filename.replace(/[^\w .()-]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`, 'Cache-Control': 'no-store, private' });
    res.end(bytes);
  }

  function serveStatic(req, res, urlPath) {
    const rel = normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '');
    let file = join(DIST, rel);
    if (!file.startsWith(DIST)) return json(res, 400, { error: { code: 'BAD_PATH', message: 'Bad path.' } });
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html');
    if (!existsSync(file)) { res.writeHead(503, { 'Content-Type': 'text/plain' }); return res.end('Run `npm run build` first.'); }
    const type = MIME_TYPES[extname(file)] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': file.endsWith('index.html') ? 'no-cache' : 'public, max-age=300' });
    createReadStream(file).pipe(res);
  }

  const server = createHttpServer(async (req, res) => {
    const started = Date.now();
    securityHeaders(res);
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname === '/api/session' && req.method === 'GET') {
        let s = getSession(req);
        if (!s) { s = newSession(); setCookie(res, s); }
        return json(res, 200, { csrf: s.csrf, me: state.svc.call('auth.me', ctxOf(s)), mode: 'server' });
      }
      if (url.pathname.startsWith('/api/rpc/') && req.method === 'POST') return await handleRpc(req, res, url.pathname.slice('/api/rpc/'.length));
      if (url.pathname.startsWith('/api/files/') && req.method === 'GET') return handleFile(req, res, url.pathname.slice('/api/files/'.length));
      if (url.pathname === '/healthz') return json(res, 200, { ok: true });
      if (url.pathname.startsWith('/api/')) return json(res, 404, { error: { code: 'NOT_FOUND', message: 'Unknown endpoint.' } });
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: { code: 'METHOD', message: 'Method not allowed.' } });
      return serveStatic(req, res, url.pathname);
    } catch (e) { return fail(res, e); }
    finally { if (log && url.pathname.startsWith('/api/')) console.log(`${req.method} ${url.pathname.slice(0, 60)} ${res.statusCode} ${Date.now() - started}ms`); }
  });
  return { server, get state() { return state; }, sessions };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  const { server } = createServer();
  server.listen(port, () => console.log(`TALHEX prototype on http://localhost:${port}  (demo password for seeded accounts: Demo@1234)`));
}
