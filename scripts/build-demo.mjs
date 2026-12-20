// Builds a single, self-contained HTML file (dist/talhex-prototype.html) that runs the whole prototype in the
// browser: the same core service layer runs locally with seeded sample data (no server, no network).
import * as esbuild from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shared } from './esbuild-shared.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const result = await esbuild.build({
  ...shared, entryPoints: { app: join(root, 'web/src/main-local.jsx') }, outdir: join(root, 'dist'), write: false, minify: true,
  loader: { '.woff2': 'dataurl', '.webp': 'dataurl', '.png': 'dataurl' },
});
const js = result.outputFiles.find((f) => f.path.endsWith('.js')).text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const css = (result.outputFiles.find((f) => f.path.endsWith('.css'))?.text || '').replace(/<\/style/gi, '<\\/style');
const favicon = `data:image/png;base64,${readFileSync(join(root, 'web/public/assets/talhex-logo-96.png')).toString('base64')}`;
const html = readFileSync(join(root, 'web/index.html'), 'utf8')
  .replace('<html lang="en-IN">', '<html lang="en-IN" data-router="hash">')
  // Prototype with fictional data: keep it out of search results so it is never mistaken for the live TALHEX site.
  .replace('<meta charset="utf-8">', '<meta charset="utf-8">\n  <meta name="robots" content="noindex, nofollow">')
  .replace('/favicon.png', favicon)
  .replace('<!--STYLES-->', () => `<style>${css}</style>`)
  .replace('<!--SCRIPTS-->', () => `<script type="module">${js}</script>`);
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/talhex-prototype.html'), html);
console.log(`Built dist/talhex-prototype.html (${(html.length / 1024).toFixed(0)} KB)`);
