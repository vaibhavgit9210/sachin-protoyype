// Builds the server-backed web app into web/dist. `--check` type-checks/bundles both entry points without writing.
import * as esbuild from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shared } from './esbuild-shared.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const outArg = process.argv.indexOf('--out');

if (check) {
  for (const entry of ['main-server.jsx', 'main-local.jsx']) {
    await esbuild.build({ ...shared, entryPoints: [join(root, 'web/src', entry)], outdir: '/tmp/talhex-check', write: false, loader: { '.woff2': 'dataurl', '.webp': 'dataurl', '.png': 'dataurl' } });
  }
  console.log('Bundles OK');
} else {
  const dist = outArg > 0 ? process.argv[outArg + 1] : process.env.WEB_DIST || join(root, 'web/dist');
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist, { recursive: true });
  const result = await esbuild.build({
    ...shared, entryPoints: { app: join(root, 'web/src/main-server.jsx') }, outdir: dist, minify: true, sourcemap: 'linked',
    loader: { '.woff2': 'file', '.webp': 'file', '.png': 'file' }, assetNames: 'assets/[name]-[hash]', publicPath: '/', metafile: true,
  });
  cpSync(join(root, 'web/public/assets/talhex-logo-96.png'), join(dist, 'favicon.png'));
  const html = readFileSync(join(root, 'web/index.html'), 'utf8')
    .replace('<!--STYLES-->', '<link rel="stylesheet" href="/app.css">')
    .replace('<!--SCRIPTS-->', '<script type="module" src="/app.js"></script>');
  writeFileSync(join(dist, 'index.html'), html);
  const out = Object.entries(result.metafile.outputs).filter(([f]) => !f.endsWith('.map')).map(([f, o]) => `${f.replace(root + '/', '')} ${(o.bytes / 1024).toFixed(0)} KB`);
  console.log(`Built ${dist}\n  ${out.join('\n  ')}`);
}
