import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { outputs, stamp } from '../scripts/build.mjs';
import { validateCatalog } from '../src/hub/contracts.js';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const catalog = async () => JSON.parse(await readFile(new URL('../src/catalog/games.json', import.meta.url), 'utf8'));

/** sw.js with a site, a store and nothing else around it. */
async function worker(site) {
  const stores = new Map(), on = {}, asked = [];
  const open = async name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const kept = stores.get(name);
    return { match: async url => kept.get(url)?.clone(), put: async (url, r) => { if (site.full) throw new Error('QuotaExceededError'); kept.set(url, r); }, keys: async () => [...kept.keys()].map(url => ({ url })), delete: async r => kept.delete(r.url) };
  };
  const self = { location: new URL('https://hub.test/GameHub/sw.js'), addEventListener: (name, f) => { on[name] = f; }, skipWaiting() {}, clients: { claim: async () => {} } };
  const fetch = async request => {
    asked.push(request.url);
    const bytes = site[new URL(request.url).pathname], r = new Response(bytes ?? 'missing', { status: bytes ? 200 : 404 });
    Object.defineProperty(r, 'type', { value: 'basic' });
    return r;
  };
  vm.runInNewContext(await readFile(new URL('../src/sw.js', import.meta.url), 'utf8'), { self, caches: { open, keys: async () => [...stores.keys()], delete: async n => stores.delete(n) }, fetch, URL, crypto: webcrypto, Uint8Array });
  const get = async (path, method = 'GET') => {
    let answer; const later = [];
    on.fetch({ request: { url: new URL(path, 'https://hub.test/GameHub/').href, method }, respondWith: p => { answer = p; }, waitUntil: p => later.push(p) });
    const response = await answer; await Promise.all(later);
    return response && response.text();
  };
  return { get, asked, stores, activate: async () => { let p; on.activate({ waitUntil: x => { p = x; } }); await p; } };
}

test('a picture is downloaded once, and a new drawing replaces the old one', async () => {
  const site = { '/GameHub/a.png': 'first' }, w = await worker(site), v = text => 'a.png?v=' + sha(text).slice(0, 10);
  assert.equal(await w.get(v('first')), 'first'); assert.equal(await w.get(v('first')), 'first'); assert.equal(w.asked.length, 1);
  site['/GameHub/a.png'] = 'second';
  assert.equal(await w.get(v('second')), 'second'); assert.equal(await w.get(v('second')), 'second'); assert.equal(w.asked.length, 2);
  assert.deepEqual([...w.stores.get('gamehub-pictures-1').keys()], ['https://hub.test/GameHub/' + v('second')]);
});

test('only pictures that match their address are kept; everything else is left to the browser', async () => {
  const w = await worker({ '/GameHub/a.png': 'other bytes' }), address = 'a.png?v=' + sha('expected').slice(0, 10);
  assert.equal(await w.get(address), 'other bytes'); assert.equal(await w.get(address), 'other bytes'); assert.equal(w.asked.length, 2);
  assert.equal(await w.get('gone.png?v=0123456789'), 'missing'); assert.equal(w.stores.get('gamehub-pictures-1').size, 0);
  for (const path of ['index.html', 'hub/app.js?v=0123456789', 'build.json', 'a.png', 'a.png?v=0123456789&x=1', 'https://elsewhere.test/a.png?v=0123456789']) assert.equal(await w.get(path), undefined, path);
  assert.equal(await w.get(address, 'HEAD'), undefined);
});

test('a full device still shows pictures, and an older store is cleared', async () => {
  const w = await worker({ '/GameHub/a.png': 'x', full: true }), address = 'a.png?v=' + sha('x').slice(0, 10);
  assert.equal(await w.get(address), 'x'); assert.equal(await w.get(address), 'x');
  w.stores.set('gamehub-pictures-0', new Map()); w.stores.set('unrelated', new Map()); await w.activate();
  assert.deepEqual([...w.stores.keys()].sort(), ['gamehub-pictures-1', 'unrelated']);
});

test('sw.js keeps one address in every build and is published at the root', () => {
  assert.ok(outputs.includes('sw.js'));
  const line = "navigator.serviceWorker?.register(new URL('../sw.js', import.meta.url))";
  assert.equal(stamp('hub/app.js', line, { id: 'abc', number: '1' }), line);
});

test('DOTW shows at least five pictures; every one is published, matches its hash and has words', async () => {
  const data = validateCatalog(await catalog());
  assert.ok(data.games.find(g => g.id === 'dotw').media.shots.length >= 5);
  for (const game of data.games) for (const p of [game.media.cover, ...game.media.shots, ...game.media.shots.map(s => s.thumb)]) {
    assert.ok(outputs.includes('catalog/' + p.file), p.file);
    const bytes = await readFile(new URL('../src/catalog/' + p.file, import.meta.url));
    assert.equal(sha(bytes), p.sha256, p.file); assert.ok(bytes.length < 200_000, p.file + ' is light');
  }
  const broken = change => { const copy = structuredClone(data); change(copy.games[0]); return () => validateCatalog(copy); };
  assert.doesNotThrow(broken(g => { delete g.media; }));
  for (const change of [g => { g.media.shots = []; }, g => { g.media.cover.file = '../x.webp'; }, g => { g.media.cover.sha256 = 'x'; }, g => { g.media.shots[0].caption = ''; }, g => { delete g.media.shots[0].thumb; }, g => { g.media = null; }]) assert.throws(broken(change), /Invalid/);
});
