import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, isAbsolute } from 'node:path';
import { createPreviewServer } from '../scripts/serve.mjs';
import { createRoomService } from '../server/room-service.mjs';
import { lobbyPolicies } from '../server/lobby-policies.mjs';
import { handleRoomApi } from '../server/room-api.mjs';
import { createRoomClient } from '../src/hub/room-client.js';

const browserPath = process.env.DOTW_BROWSER ?? [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
].find(existsSync);
if (!browserPath) throw new Error('Set DOTW_BROWSER to the installed Chromium executable');
const profile = await mkdtemp(join(tmpdir(), 'dotw-product-browser-'));
const server = createPreviewServer({ base: '/product-smoke' });
// Test-only responses are never written to src/dist or declared as product releases.
const actualCatalog = JSON.parse(await readFile(new URL('../dist/catalog/games.json', import.meta.url), 'utf8'));
const extraGame = { id: 'browser-fixture', title: 'Browser fixture', description: 'Test-only metadata.', status: 'development', modes: [{ id: 'multi', label: 'Multiplayer', availability: 'development', minPlayers: 2, maxPlayers: 2 }] };
const fixtureEntry = 'games/browser-fixture/1.0.0/entry.js';
const otherEntry = 'games/other-fixture/1.0.0/entry.js';
let testFixtures = false; let testRooms = false;
const roomService = createRoomService({ catalog: actualCatalog, policies: lobbyPolicies });
const originalHandler = server.listeners('request')[0];
server.removeListener('request', originalHandler);
server.on('request', async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  // Rooms here are this test's own: never the relay the built site points at.
  if (path === '/product-smoke/hub/connection.json') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ relay: null }));
  }
  if (testRooms && await handleRoomApi(req, res, path.slice('/product-smoke'.length), roomService)) return;
  if (testFixtures) {
    if (path === '/product-smoke/catalog/games.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ...actualCatalog, games: [...actualCatalog.games, extraGame] }));
    }
    if (path === '/product-smoke/runtime/releases.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ schemaVersion: 1, releases: [
        { gameId: 'browser-fixture', version: '1.0.0', entry: fixtureEntry, files: [fixtureEntry] },
        { gameId: 'other-fixture', version: '1.0.0', entry: otherEntry, files: [otherEntry] }
      ] }));
    }
    if (path === `/product-smoke/${fixtureEntry}` || path === `/product-smoke/${otherEntry}`) {
      res.writeHead(200, { 'Content-Type': 'text/javascript' });
      return res.end('export function mount() { return { marker: "test-only", dispose() {} }; }');
    }
  }
  return originalHandler(req, res);
});
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let browser, ws;
try {
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
  const home = `http://127.0.0.1:${server.address().port}/product-smoke/`;
  browser = spawn(browserPath, ['--headless=new', '--disable-gpu', '--disable-extensions', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    try { port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/)[0]; } catch { await sleep(100); }
  }
  assert.ok(port, 'Chromium DevTools port');
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = targets.find(t => t.type === 'page'); assert.ok(page);
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }); });
  let id = 0;
  const pending = new Map();
  const requests = [];
  ws.addEventListener('message', e => {
    const data = JSON.parse(e.data);
    if (data.method === 'Network.requestWillBeSent') requests.push(data.params.request.url);
    const p = pending.get(data.id); if (!p) return;
    pending.delete(data.id); clearTimeout(p.timer);
    if (data.error) p.reject(new Error(data.error.message)); else p.resolve(data.result);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const key = ++id; const timer = setTimeout(() => { pending.delete(key); reject(new Error(`CDP timeout ${method}`)); }, 5000);
    pending.set(key, { resolve, reject, timer }); ws.send(JSON.stringify({ id: key, method, params }));
  });
  const evaluate = async (expression, awaitPromise = false) => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  async function waitFor(url, heading) {
    for (let i = 0; i < 100; i++) {
      const state = await evaluate(`({url: location.href, ready: document.readyState, busy: document.querySelector('#main')?.getAttribute('aria-busy'), heading: document.querySelector('h1')?.textContent, width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth, css: getComputedStyle(document.body).backgroundColor})`);
      if (state.url === url && state.ready === 'complete' && state.busy === 'false' && state.heading === heading) return state;
      await sleep(50);
    }
    throw new Error(`Page did not reach ${url}`);
  }
  for (const viewport of [{ width: 1280, height: 800, mobile: false }, { width: 390, height: 844, mobile: true }]) {
    await send('Emulation.setDeviceMetricsOverride', { ...viewport, deviceScaleFactor: 1 });
    await send('Page.navigate', { url: home });
    const first = await waitFor(home, 'Danh sách game');
    assert.ok(first.scroll <= first.width, 'home does not overflow horizontally');
    assert.notEqual(first.css, 'rgba(0, 0, 0, 0)', 'stylesheet loaded');
    await evaluate(`document.querySelector('.button').click(); true`);
    const second = await waitFor(new URL('#/game/dotw', home).href, 'DOTW');
    assert.ok(second.scroll <= second.width, 'game page does not overflow horizontally');
    assert.equal(await evaluate(`document.body.textContent.includes('Chưa mở tạo phòng')`), true);
    await evaluate(`document.querySelector('.back').click(); true`);
    await waitFor(new URL('#/', home).href, 'Danh sách game');
    await send('Page.navigate', { url: new URL('#/room/unavailable-room', home).href });
    await waitFor(new URL('#/room/unavailable-room', home).href, 'Phòng chơi');
    assert.equal(await evaluate(`document.body.textContent.includes('Chưa thể vào phòng')`), true);
    await send('Page.navigate', { url: new URL('#/game/unknown-game', home).href });
    await waitFor(new URL('#/game/unknown-game', home).href, 'Không tìm thấy game hoặc trang này.');
    console.log(`PASS Chromium ${viewport.width}×${viewport.height}: browse, metadata detail, back, unavailable room, unknown game, no horizontal overflow`);
  }
  assert.ok(requests.some(url => new URL(url).pathname.endsWith('/catalog/games.json')), 'catalog fetched');
  assert.ok(!requests.some(url => /\/runtime\/releases\.json|\/games\/|\/hub\/room-runtime\.js/.test(new URL(url).pathname)), 'no game runtime or release request before a successful room join');
  console.log('PASS network trace: metadata browsing and unsuccessful room route load no game/release module');
  testRooms = true;
  async function waitUntil(expression) {
    for (let i = 0; i < 120; i++) {
      if (await evaluate(expression)) return;
      await sleep(50);
    }
    throw new Error('Browser lobby assertion timed out: ' + expression);
  }
  await send('Page.navigate', { url: new URL('#/game/dotw', home).href });
  await waitUntil('!!document.querySelector("form.room-form")');
  await evaluate('document.querySelector("input[name=displayName]").value="Host UI"; document.querySelectorAll("form select")[0].value="2"; document.querySelectorAll("form select")[1].value="3"; document.querySelector("form").requestSubmit(); true');
  await waitUntil('document.querySelector(".occupancy")?.textContent.startsWith("1/2")');
  const inviteHref = await evaluate('document.querySelector("input[readonly]").value');
  const [roomId, inviteSecret] = new URL(inviteHref).hash.slice('#/room/'.length).split('.');
  const guestClient = createRoomClient({ baseUrl: new URL('api/', home) });
  const guest = await guestClient.join({ roomId, inviteSecret, displayName: 'Guest API' });
  await waitUntil('document.querySelector(".occupancy")?.textContent.startsWith("2/2") && document.querySelector(".members")?.textContent.includes("Guest API")');
  assert.equal(await evaluate('[...document.querySelectorAll("button")].find(b=>b.textContent==="Chơi").disabled'), true);
  assert.equal(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), true);
  await send('Page.reload');
  await waitUntil('document.querySelector(".occupancy")?.textContent.startsWith("2/2")');
  assert.ok(!requests.some(url => /\/runtime\/releases\.json|\/games\/|\/hub\/room-runtime\.js/.test(new URL(url).pathname)), 'lobby-only joined room must not load game runtime');
  await guestClient.leave({ roomId, seatToken: guest.seatToken });
  await waitUntil('document.querySelector(".occupancy")?.textContent.startsWith("1/2")');
  console.log('PASS real local lobby UI: create, invite, independent HTTP guest, full gate, reload/resume, guest leave, no game runtime');
  testRooms = false;
  testFixtures = true;
  const fixtureHome = new URL('?test-fixture=1', home).href;
  await send('Page.navigate', { url: fixtureHome });
  await waitFor(fixtureHome, 'Danh sách game');
  assert.equal(await evaluate(`document.querySelectorAll('[data-game-id]').length`), actualCatalog.games.length + 1, 'second card from catalog only');
  await evaluate(`document.querySelector('[data-game-id="browser-fixture"] a').click(); true`);
  await waitFor(new URL('#/game/browser-fixture', fixtureHome).href, 'Browser fixture');
  assert.ok(!requests.some(url => /\/runtime\/releases\.json|\/games\//.test(new URL(url).pathname)));
  // Simulate the future authenticated join adapter, then exercise the real native browser import.
  await evaluate(`(async () => {
    const { createRoomRuntimeLoader } = await import(${JSON.stringify(new URL('hub/room-runtime.js', home).href)});
    const enter = createRoomRuntimeLoader({ joinRoom: () => new Promise(resolve => { window.__testConfirm = resolve; }) });
    window.__testPending = enter({ roomId: 'test-room' });
    return true;
  })()`, true);
  assert.ok(!requests.some(url => /\/runtime\/releases\.json|\/games\//.test(new URL(url).pathname)), 'pending join imports no release');
  assert.equal(await evaluate(`(async () => {
    window.__testConfirm({ status: 'joined', roomId: 'test-room', gameId: 'browser-fixture', gameVersion: '1.0.0', sessionId: 'test-only' });
    const { runtime } = await window.__testPending;
    const instance = runtime.mount(); instance.dispose(); return instance.marker;
  })()`, true), 'test-only');
  assert.ok(requests.some(url => new URL(url).pathname.endsWith(`/${fixtureEntry}`)), 'selected game entry requested');
  assert.ok(!requests.some(url => new URL(url).pathname.endsWith(`/${otherEntry}`)), 'unselected game never requested');
  console.log('PASS fixture-only integration: second game renders from metadata; native dynamic import requests only selected release after simulated join confirmation');
  await send('Browser.close').catch(() => {});
} finally {
  if (ws?.readyState === WebSocket.OPEN) ws.close();
  if (browser && browser.exitCode === null) {
    const exited = new Promise(resolve => browser.once('exit', resolve));
    browser.kill(); await Promise.race([exited, sleep(3000)]);
    browser.unref();
  }
  if (server.listening) await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
  // Delete only this process's verified temporary profile, never any product/workbench paths.
  const resolvedTmp = await realpath(tmpdir());
  const resolvedProfile = await realpath(profile);
  const rel = relative(resolvedTmp, resolvedProfile);
  if (rel.startsWith('dotw-product-browser-') && !rel.includes('..') && !isAbsolute(rel)) {
    try { await rm(resolvedProfile, { recursive: true, force: true }); } catch { console.warn('Temporary Chromium profile left in system temp.'); }
  }
}
