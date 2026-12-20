// Screenshot + smoke-test helper (uses the pre-installed Playwright Chromium).
//   node scripts/screenshot.mjs [--as email] [--out dir] [--mobile] [--scale 1] [--full] [--port 0] /path1 /path2 ...
// Starts an in-process server (run `npm run build` first), signs in as the given demo account and
// screenshots each path. Console errors, page errors and failed API calls are printed — exit code 1 if any.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { createServer } from '../server/index.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const argv = process.argv.slice(2);
const opt = (name, dflt) => { const i = argv.indexOf(`--${name}`); if (i < 0) return dflt; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const flag = (name) => { const i = argv.indexOf(`--${name}`); if (i < 0) return false; argv.splice(i, 1); return true; };
const as = opt('as', null);
const out = resolve(opt('out', 'screenshots'));
const scale = Number(opt('scale', '1'));
const port = Number(opt('port', '0'));
const mobile = flag('mobile');
const full = flag('full');
const paths = argv.length ? argv : ['/'];
mkdirSync(out, { recursive: true });

const { server } = createServer({ log: false });
await new Promise((r) => server.listen(port, r));
const base = `http://localhost:${server.address().port}`;
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: scale, isMobile: mobile });
const page = await context.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
page.on('response', async (r) => {
  if (r.url().includes('/api/rpc/') && r.status() >= 500) problems.push(`api ${r.status()}: ${r.url()}`);
});

await page.goto(`${base}/`);
if (as) {
  const ok = await page.evaluate(async (email) => {
    const s = await (await fetch('/api/session')).json();
    const r = await fetch('/api/rpc/auth.login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': s.csrf }, body: JSON.stringify({ email, password: 'Demo@1234' }) });
    return r.ok;
  }, as);
  if (!ok) { console.error(`Login failed for ${as}`); process.exitCode = 1; }
}
for (const p of paths) {
  const before = problems.length;
  await page.goto(`${base}${p}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(250);
  const name = `${(as || 'anon').split('@')[0]}${p.replace(/[^a-z0-9]+/gi, '_')}${mobile ? '_m' : ''}.png`.replace(/_+\.png$/, '.png');
  await page.screenshot({ path: join(out, name), fullPage: full });
  const h1 = await page.locator('h1').first().textContent().catch(() => null);
  console.log(`${p} -> ${join(out, name)}  h1="${(h1 || '').trim()}"${problems.length > before ? `  PROBLEMS: ${problems.slice(before).join(' | ')}` : ''}`);
}
await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]);
server.closeAllConnections?.();
server.close();
if (problems.length) { console.log(`\n${problems.length} problem(s) found.`); process.exitCode = 1; }
process.exit();
