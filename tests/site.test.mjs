import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { dist, outputs, stamp } from '../scripts/build.mjs';
import { keepFresh, readBuild, versionLabel } from '../src/hub/build-info.js';
import { createPreviewServer } from '../scripts/serve.mjs';
import { findInvitation, parseRoute, validateCatalog, validateReleaseManifest } from '../src/hub/contracts.js';
import { screenMode } from '../src/hub/full-screen.js';

async function list(dir = dist, prefix = '') {
  const results = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.isDirectory()) results.push(...await list(join(dir, e.name), `${prefix}${e.name}/`));
    else { assert.ok(e.isFile()); results.push(prefix + e.name); }
  }
  return results;
}

test('public artifact contains exactly the allowlist and valid hashes', async () => {
  assert.deepEqual((await list()).sort(), [...outputs].sort());
  const manifest = JSON.parse(await readFile(join(dist, 'manifest.json'), 'utf8'));
  assert.equal(manifest.stage, 'gamehub-foundation');
  assert.deepEqual(manifest.files.map(x => x.path).sort(), outputs.filter(x => x !== 'manifest.json').sort());
  for (const file of manifest.files) {
    assert.equal(createHash('sha256').update(await readFile(join(dist, file.path))).digest('hex'), file.sha256);
  }
  const runtime = validateReleaseManifest(JSON.parse(await readFile(join(dist, 'runtime/releases.json'), 'utf8')));
  assert.equal(manifest.gameplay, runtime.releases.length > 0);
});

test('the published site carries everything the host browser loads, and no file that needs Node', async () => {
  const files = new Set(outputs);
  for (const name of outputs.filter(x => /^(?:hub|packages)\/.*\.js$/.test(x))) {
    const code = await readFile(join(dist, name), 'utf8');
    assert.doesNotMatch(code, /from\s*'node:|\bBuffer\b|\bprocess\./, name);
    for (const [, path] of code.matchAll(/(?:from\s*|import\(|new URL\()'(\.[^']+)'/g)) if (/\.(?:js|json)(?:\?|$)/.test(path)) assert.ok(files.has(new URL(path, 'http://x/' + name).pathname.slice(1)), name + ' -> ' + path);
  }
  assert.ok(files.has('hub/host-worker.js') && files.has('hub/connection.json'));
});

test('catalog is metadata only, extensible and route IDs are checked', async () => {
  const catalog = validateCatalog(JSON.parse(await readFile(join(dist, 'catalog/games.json'), 'utf8')));
  const added = structuredClone(catalog.games[0]);
  added.id = 'sample-game'; added.title = 'Sample game (test only)';
  assert.equal(validateCatalog({ ...catalog, games: [...catalog.games, added] }).games.length, catalog.games.length + 1);
  assert.throws(() => validateCatalog({ ...catalog, games: [...catalog.games, catalog.games[0]] }), /Invalid game/);
  assert.throws(() => validateCatalog({ ...catalog, games: [{ ...added, entry: 'games/x.js' }] }), /Invalid game/);
  assert.deepEqual(parseRoute('#/game/sample-game'), { kind: 'game', gameId: 'sample-game' });
  assert.deepEqual(parseRoute('#/room/test-room'), { kind: 'room' });
  assert.deepEqual(parseRoute('#/game/../secret'), { kind: 'not-found' });
});

test('hub shell, metadata and generic JS work under project path; old review routes are denied', async t => {
  const server = createPreviewServer({ base: '/test-product' });
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const home = `http://127.0.0.1:${server.address().port}/test-product/`;
  const resp = await fetch(home); assert.equal(resp.status, 200);
  const html = await resp.text(); assert.match(html, /lang="vi"/);
  assert.match(html, /name="viewport"/);
  assert.doesNotMatch(html, /preview-data|fixture-authority|<h2>DOTW|modulepreload|prefetch|href="\/|<button\b/i);
  for (const [, href] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const target = new URL(href, home); assert.ok(target.href.startsWith(home));
    assert.equal((await fetch(target)).status, 200, target.href);
  }
  for (const path of ['catalog/games.json', 'hub/app.js', 'hub/contracts.js', 'assets/site.css']) assert.equal((await fetch(new URL(path, home))).status, 200);
  assert.equal((await fetch(new URL('#/game/dotw', home))).status, 200);
  for (const path of ['dotw/', 'docs/', 'source/ui/game-shell/index.html', 'packages/engine/reference-rng.node.js', 'packages/games/dotw/company-release.node.js', 'server/room-service.mjs', 'relay/src/index.js', '.git/config', 'assets/review.png', '../../AGENTS.md']) {
    assert.equal((await fetch(new URL(path, home))).status, 404, path);
  }
});

test('an invitation is found in a link or in the message around it, and nothing else is', () => {
  const path = '/room/' + 'a'.repeat(22) + '.' + 'B_-9'.repeat(5) + 'zz';
  for (const text of ['https://example.test/GameHub/#' + path, 'Vào chơi nhé: http://x.test/#' + path + ' tối nay', '#' + path + '\n']) assert.equal(findInvitation(text), path);
  assert.equal(parseRoute('#' + findInvitation('x#' + path)).kind, 'room');
  for (const text of ['', null, undefined, 'https://example.test/', '#/game/dotw', '#/room/short.short', '#' + path + 'z', 'javascript:alert(1)']) assert.equal(findInvitation(text), null);
});

test('the full screen button is offered only where it can do something', () => {
  const at = (navigator, document, shown = []) => screenMode({ navigator, document, matchMedia: q => ({ matches: shown.some(m => q.includes(m)) }) });
  assert.equal(at({}, { fullscreenEnabled: true }), 'toggle');
  assert.equal(at({ standalone: false }, { fullscreenEnabled: true }), 'toggle', 'iPad');
  assert.equal(at({ standalone: false }, {}), 'icon', 'iPhone in Safari');
  assert.equal(at({ standalone: true }, {}), 'installed', 'iPhone from the icon');
  assert.equal(at({}, { fullscreenEnabled: true }, ['fullscreen']), 'installed', 'Android from the icon');
  assert.equal(at({}, { fullscreenEnabled: true, fullscreenElement: {} }, ['fullscreen']), 'toggle');
  assert.equal(at({}, {}), 'none');
});

test('the Home Screen description names files that are published', async () => {
  const app = JSON.parse(await readFile(join(dist, 'app.webmanifest'), 'utf8'));
  assert.equal(app.start_url, './'); assert.equal(app.scope, './'); assert.equal(app.display, 'standalone');
  for (const icon of app.icons) {
    assert.ok(outputs.includes(icon.src), icon.src);
    const png = await readFile(join(dist, icon.src));
    assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), icon.sizes);
  }
});

test('every script, style and data address carries the build id, so one page never mixes two builds', async () => {
  const { id, number } = JSON.parse(await readFile(join(dist, 'build.json'), 'utf8')), page = await readFile(join(dist, 'index.html'), 'utf8');
  assert.match(id, /^[0-9a-f]{10}$/);
  assert.equal(/<meta name="build" content="([^"]*)">/.exec(page)[1], [id, number].filter(Boolean).join(' '));
  for (const [, url] of page.matchAll(/(?:href|src)="(\.\/[^"]+\.(?:js|css)[^"]*)"/g)) assert.ok(url.endsWith('?v=' + id), url);
  for (const name of outputs.filter(x => x.endsWith('.js'))) {
    const code = await readFile(join(dist, name), 'utf8');
    for (const [, url] of code.matchAll(/\b(?:from|import)\s*\(?\s*'(\.[^']+)'/g)) assert.ok(url.endsWith('?v=' + id), name + ' ' + url);
    for (const [, url] of code.matchAll(/new URL\('([^']+\.(?:js|css|json)[^']*)',\s*import\.meta\.url\)/g)) assert.ok(url.endsWith('?v=' + id) || url === '../build.json' || url === '../sw.js', name + ' ' + url);
  }
  assert.equal(stamp('a.js', "import x from './b.js';new URL('./w.js', import.meta.url);'./text.js'", { id: 'q' }), "import x from './b.js?v=q';new URL('./w.js?v=q', import.meta.url);'./text.js'");
});

test('the page shows the number of the published build and loads itself again once when a newer one is out', async () => {
  const page = content => ({ querySelector: () => ({ content }), listeners: [], visibilityState: 'visible', addEventListener(_, f) { this.listeners.push(f); } });
  assert.equal(versionLabel('0.1.0', readBuild(page('abc 8'))), '0.1.0.8');
  assert.equal(versionLabel('0.1.0', readBuild(page('abc'))), '0.1.0');
  let live = 'abc', reloads = 0, room = false;const kept = new Map(), document = page('abc 8'), storage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  const options = { build: readBuild(document), document, storage, inRoom: () => room, reload: () => { reloads++; }, get: async () => ({ ok: true, json: async () => ({ id: live, number: '9' }) }) };
  assert.equal(await keepFresh(options), false);
  live = 'def';
  room = true; document.listeners[0](); await new Promise(r => setImmediate(r)); assert.equal(reloads, 0, 'not while in a room');
  room = false; document.listeners[0](); await new Promise(r => setImmediate(r)); assert.equal(reloads, 1);
  assert.equal(await keepFresh(options), false, 'once for each build'); assert.equal(reloads, 1);
  assert.equal(await keepFresh({ ...options, get: async () => { throw Error('offline'); } }), false);
  assert.equal(await keepFresh({ ...options, build: { id: null, number: null }, get: () => assert.fail('the source tree has no build') }), false);
});

test('a phone keeps its layout when the page is zoomed out: each height rule also asks the screen', async () => {
  const css = await readFile(new URL('../src/games/dotw/0.1.0/style.css', import.meta.url), 'utf8');
  const rules = [...css.matchAll(/@media([^{]*)\{/g)].map(m => m[1]).filter(q => /height:56[01]px/.test(q));
  assert.ok(rules.length >= 10);
  for (const q of rules) for (const side of ['width', 'height']) assert.ok(q.includes(q.includes('max-height:560px') ? `(max-device-${side}:500px)` : `(min-device-${side}:501px)`), q);
});

test('on a phone held sideways a connection notice has its own room in the right column', async () => {
  const css = await readFile(new URL('../src/games/dotw/0.1.0/style.css', import.meta.url), 'utf8'), app = await readFile(new URL('../src/hub/app.js', import.meta.url), 'utf8');
  assert.match(app, /setProperty\('--gh-note', connection\.offsetHeight/);
  assert.match(css, /--dotw-top:calc\(2\.3rem \+ var\(--gh-note,0px\)\)/);
  assert.match(css, />\.connection\{position:absolute;[^}]*top:2\.3rem;[^}]*width:var\(--dotw-side\)/);
  assert.match(css, /grid-template-rows:var\(--dotw-top\)/);
});

test('two quick taps do not zoom the page, and pinching stays allowed', async () => {
  const css = await readFile(new URL('../src/assets/site.css', import.meta.url), 'utf8'), app = await readFile(new URL('../src/hub/app.js', import.meta.url), 'utf8'), page = await readFile(new URL('../src/index.html', import.meta.url), 'utf8');
  assert.match(css, /html, body \{ touch-action:manipulation; \}/);
  assert.match(app, /addEventListener\('dblclick', event => event\.preventDefault\(\)\)/);
  assert.doesNotMatch(page, /user-scalable|maximum-scale/);
});

test('items stand in two rows with a critter as tall as both, one row on a phone held sideways, and a usable one wears the faction colour', async () => {
  const css = await readFile(new URL('../src/games/dotw/0.1.0/style.css', import.meta.url), 'utf8'), view = await readFile(new URL('../src/runtime/game-view.js', import.meta.url), 'utf8');
  assert.match(view, /node\.dataset\.item=i\.id/);
  assert.match(css, /\.gh-items\{grid-column:2;grid-row:2\/4;display:grid;grid-template:repeat\(2,var\(--gh-item\)\)\/repeat\(2,var\(--gh-item\)\)/);
  assert.match(css, /\.gh-item\[data-item=critter\]\{grid-column:3;grid-row:1\/3/);
  assert.match(css, /\.gh-items\{order:2;grid-template:var\(--gh-item\)\/none/);
  assert.match(css, /\.gh-item\[data-available=true\]\{border-color:var\(--faction-strong/);
  for (const color of ['orange', 'purple', 'gold', 'blue']) assert.match(css, new RegExp('data-faction-color=' + color + '\\]\\{--faction-strong:#'));
});
