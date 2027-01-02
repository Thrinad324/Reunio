// Builds the cast as GLB files: npm run people -- <path to a clone of github.com/ffunch/vrm-avatar-maker> [name ...]
// The maker (MIT) runs locally in a browser; bodies, skins, hair and clothes are CC0 MakeHuman assets.
import { readFileSync, createReadStream, existsSync, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { deflateRawSync } from 'node:zlib';
import { root } from './common.mjs';

const [maker, ...only] = process.argv.slice(2);
if (!maker || !existsSync(path.join(maker, 'web/editor/index.html'))) throw new Error('Give the folder of the vrm-avatar-maker clone');
const cast = JSON.parse(readFileSync(path.join(root, 'src/people/cast.json'), 'utf8'));
const { chromium } = createRequire(import.meta.url)(existsSync('/opt/node22/lib/node_modules/playwright') ? '/opt/node22/lib/node_modules/playwright' : 'playwright');

const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const web = path.resolve(maker, 'web');
const server = http.createServer((q, r) => {
  const file = path.normalize(path.join(web, decodeURIComponent(new URL(q.url, 'http://x').pathname)));
  const real = existsSync(file) && statSync(file).isDirectory() ? path.join(file, 'index.html') : file;
  if (!real.startsWith(web) || !existsSync(real)) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': types[path.extname(real)] ?? 'application/octet-stream' });
  // Men in a temple go bare-chested; the maker always adds a shirt, so that one rule is switched off.
  if (real.endsWith('editor.js')) { const code = readFileSync(real, 'utf8'), rule = 'merged.top ??= index.categories.top.items[0].id;'; if (!code.includes(rule)) throw new Error('The maker has changed: shirt rule not found'); r.end(code.replace(rule, '')); return; }
  createReadStream(real).pipe(r);
}).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const todo = Object.entries(cast).filter(([n]) => !only.length || only.includes(n));
await Promise.all([0, 1, 2].map(async () => {
  for (let job; (job = todo.shift());) {
    const [name, p] = job;
    const recipe = { version: 1, editor: 'AvatarEditor', name, glasses: null, hat: null, shoes: null, outfit: null, top: null, bottom: 'cortu_jeans_shorts', moustache: null, beard: null, eyes: 'brown', eyebrowHeight: 0.8, face: {},
      makeup: { eyeshadow: { amount: 0, color: '#7a5a8c' }, lips: { amount: 0, color: '#a8323e' }, nails: { amount: 0, color: '#b0283a' } }, ...p };
    const page = await browser.newPage({ acceptDownloads: true, viewport: { width: 500, height: 500 } });
    page.on('pageerror', (e) => console.log(name, 'page error:', e.message));
    const code = deflateRawSync(JSON.stringify(recipe)).toString('base64url');
    await page.goto(`http://127.0.0.1:${server.address().port}/editor/#r=${code}`);
    await page.waitForFunction(() => window.avatarEditor && !document.getElementById('loading') , null, { timeout: 120000 });
    await page.waitForLoadState('networkidle');
    if ((await page.evaluate(() => window.avatarEditor.recipe.name)) !== name) throw new Error(`${name}: the recipe did not load`);
    const [file] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.evaluate(() => { const b = document.getElementById('download-glb'); b.disabled = false; b.click(); })]);
    await file.saveAs(path.join(root, 'public/people', `${name}.glb`));
    console.log(name, 'done'); await page.close();
  }
}));
await browser.close(); server.close();
