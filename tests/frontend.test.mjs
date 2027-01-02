// Static checks on the deployed front end (public/). These guard the failures that
// only show up for real people in a browser: missing scripts, broken element ids,
// unlabeled form controls, placeholder copy and a misconfigured Vercel proxy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(root, 'public');
const read = file => readFileSync(path.join(publicDir, file), 'utf8');
const htmlPages = readdirSync(publicDir).filter(file => file.endsWith('.html'));

test('every page declares a language, a title and a viewport', () => {
  for (const page of htmlPages) {
    const html = read(page);
    assert.match(html, /<html lang="en">/, page);
    assert.match(html, /<title>[^<]+<\/title>/, page);
    assert.match(html, /name="viewport"/, page);
  }
});

test('every local script and stylesheet a page loads actually exists', () => {
  // Regression: Vercel served index.html referencing /ui.js, which was missing from the repo,
  // so every button on the judged site silently failed.
  for (const page of htmlPages) {
    const html = read(page);
    const assets = [...html.matchAll(/(?:src|href)="\/([^"#?]+\.(?:js|css|svg))"/g)].map(match => match[1]);
    for (const asset of assets) {
      assert.ok(existsSync(path.join(publicDir, asset)), `${page} loads /${asset}, which does not exist`);
    }
  }
});

test('pages that use ReunioUI load ui.js first', () => {
  for (const page of htmlPages) {
    const html = read(page);
    const scripts = [...html.matchAll(/<script[^>]+src="\/([^"]+)"/g)].map(match => match[1]);
    const usesUi = scripts.some(script => script !== 'ui.js' && read(script).includes('window.ReunioUI'));
    if (usesUi) assert.equal(scripts[0], 'ui.js', page + ' must load ui.js before its page script');
  }
});

test('every element id a page script looks up exists in its page', () => {
  const pairs = { 'index.html': 'app.js', 'dashboard.html': 'dashboard.js', 'login.html': 'login.js', 'help.html': 'help.js', 'admin.html': 'admin.js' };
  for (const [page, script] of Object.entries(pairs)) {
    const html = read(page);
    const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]));
    const source = read(script);
    const used = new Set([...source.matchAll(/\$\('([a-z0-9-]+)'\)/g)].map(match => match[1]));
    for (const id of used) {
      if (source.includes(`id="${id}`) || source.includes(`id=\\"${id}`)) continue; // created dynamically
      assert.ok(ids.has(id), `${script} uses #${id}, missing from ${page}`);
    }
  }
});

test('every visible form control has an accessible label', () => {
  for (const page of htmlPages) {
    const html = read(page);
    const labelled = new Set([...html.matchAll(/<label[^>]*\bfor="([^"]+)"/g)].map(match => match[1]));
    for (const [tag, attrs] of [...html.matchAll(/<(input|select|textarea)\b([^>]*)>/g)].map(match => [match[1], match[2]])) {
      if (/type="(hidden|checkbox)"/.test(attrs)) continue; // checkboxes are wrapped in their label
      const id = attrs.match(/\bid="([^"]+)"/)?.[1];
      const ok = /aria-label=/.test(attrs) || (id && labelled.has(id));
      assert.ok(ok, `${page}: <${tag} ${attrs.trim().slice(0, 60)}> has no label`);
    }
  }
});

test('images have alt text and buttons declare a type', () => {
  for (const page of htmlPages) {
    const html = read(page);
    for (const img of html.match(/<img\b[^>]*>/g) || []) assert.match(img, /\balt="[^"]+"/, page + ': ' + img);
    for (const button of html.match(/<button\b[^>]*>/g) || []) assert.match(button, /\btype="(button|submit)"/, page + ': ' + button);
  }
});

test('no unfinished placeholder copy is shown to visitors', () => {
  for (const page of htmlPages) {
    assert.doesNotMatch(read(page), /\[PLACEHOLDER|TODO|lorem ipsum/i, page);
  }
});

test('the report form leads with the AI photo step and the consent boxes', () => {
  const html = read('index.html');
  const photo = html.indexOf('id="photo"');
  assert.ok(photo > 0 && photo < html.indexOf('id="title"'), 'photo upload comes before the item name');
  for (const id of ['photo-consent', 'photo-ai-consent', 'photo-ai-safe', 'photo-status']) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(html, /role="status"[^>]*aria-live="polite"|aria-live="polite"[^>]*role="status"/);
});

test('vercel.json proxies the API and sign-in to Hatchable', () => {
  const config = JSON.parse(read('vercel.json'));
  const rewrite = source => config.rewrites.find(rule => rule.source === source)?.destination || '';
  assert.match(rewrite('/api/:path*'), /^https:\/\/the-lost-found-xkve\.hatchable\.site\/api\/:path\*$/);
  assert.match(rewrite('/__hatchable/:path*'), /^https:\/\/the-lost-found-xkve\.hatchable\.site\/__hatchable\/:path\*$/);
  for (const page of ['/login', '/dashboard', '/help', '/privacy', '/terms']) {
    assert.ok(existsSync(path.join(publicDir, rewrite(page).slice(1))), page + ' rewrites to a real file');
  }
});

/** Runs public/ui.js in a sandbox and returns window.ReunioUI. */
function loadUi(fetchImpl) {
  const window = {};
  vm.runInNewContext(read('ui.js'), { window, globalThis: window, document: { getElementById: () => null }, fetch: fetchImpl, setTimeout, clearTimeout });
  return window.ReunioUI;
}

test('the 3D scene is built, lazy and has a static fallback', () => {
  const html = read('index.html');
  assert.match(html, /<script type="module" src="\/3d\/main\.js"><\/script>/);
  assert.match(html, /class="hero-art" data-scene3d role="img" aria-label="[^"]+"/);
  assert.match(html, /class="hero-item"/, 'the illustration must stay in the HTML as the fallback');

  const dir = path.join(publicDir, '3d');
  const entry = read('3d/main.js');
  assert.ok(entry.length < 4096, 'the entry must stay tiny; three.js belongs in lazy chunks');
  for (const file of readdirSync(dir).filter(name => name.endsWith('.js'))) {
    const source = read('3d/' + file);
    for (const [, chunk] of source.matchAll(/(?:from|import)\s*\(?"\.\/([^"]+\.js)"/g)) {
      assert.ok(existsSync(path.join(dir, chunk)), `${file} loads ${chunk}, which does not exist`);
    }
  }
  for (const file of ['draco_wasm_wrapper.js', 'draco_decoder.wasm']) assert.ok(existsSync(path.join(dir, 'draco', file)), file);
});

test('ui.js escapes HTML so user text can never inject markup', () => {
  const ui = loadUi();
  assert.equal(ui.escapeHTML('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  assert.equal(ui.escapeHTML(null), '');
});

test('ui.js turns API failures into friendly messages with status codes', async () => {
  const ui = loadUi(async () => ({ ok: false, status: 503, json: async () => ({ error: 'Photo identification failed. Try another clear image.' }) }));
  await assert.rejects(ui.api('identify'), error => error.status === 503 && /Try another clear image/.test(error.message));
  assert.equal(ui.friendlyError(401, 'login_required'), 'Please sign in to continue.');
  assert.equal(ui.friendlyError(429), 'Too many requests. Please wait a moment and try again.');
  assert.equal(ui.friendlyError(500, 'internal_code'), 'Request failed. Please try again.');
});

test('ui.js sends JSON with same-origin credentials (required by the CSRF guard)', async () => {
  let seen;
  const ui = loadUi(async (url, options) => {
    seen = { url, options };
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  });
  await ui.api('terms/status');
  assert.equal(seen.url, '/api/terms/status');
  assert.equal(seen.options.credentials, 'same-origin');
  assert.equal(seen.options.headers['Content-Type'], 'application/json');
});

test('the hidden attribute always wins over component display styles', () => {
  // Regression: .btn{display:inline-flex} made <button hidden> ("Use another email") visible.
  assert.match(read('theme.css'), /\[hidden\]\{display:none!important\}/);
});

test('every page has the favicon and the branded logo mark', () => {
  for (const page of htmlPages) {
    const html = read(page);
    assert.match(html, /rel="icon" href="\/favicon\.svg"/, page + ' favicon');
    if (/class="brand"/.test(html) && page !== '404.html') assert.match(html, /class="brand-mark"/, page + ' logo mark');
  }
});
