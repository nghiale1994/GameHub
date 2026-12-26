import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { dist, outputs } from '../scripts/build.mjs';
import { createPreviewServer } from '../scripts/serve.mjs';
import { parseRoute, validateCatalog, validateReleaseManifest } from '../src/hub/contracts.js';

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
    for (const [, path] of code.matchAll(/(?:from\s*|import\(|new URL\()'(\.[^']+)'/g)) if (/\.(?:js|json)$/.test(path)) assert.ok(files.has(new URL(path, 'http://x/' + name).pathname.slice(1)), name + ' -> ' + path);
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
