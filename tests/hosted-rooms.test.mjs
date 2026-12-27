import test from 'node:test';
import assert from 'node:assert/strict';
import { startLocalRelay } from '../scripts/relay-local.mjs';
import { createProductRoomService } from '../server/game-releases.mjs';
import { randomToken } from '../packages/engine/sha256.js';
import { createRoomHost } from '../src/hub/room-host.js';
import { createRelayLink } from '../src/hub/relay-link.js';
import { createHostedRooms } from '../src/hub/hosted-rooms.js';
import { originAllowed } from '../relay/src/index.js';
import { checkRelay, relayAddress } from '../scripts/relay-address.mjs';
import { connectionFile } from '../scripts/build.mjs';

const until = async (ok, what) => { for (let i = 0; i < 400; i++) { if (await ok()) return; await new Promise(r => setTimeout(r, 10)); } throw new Error('Timed out: ' + what); };
class Site extends WebSocket { constructor(url) { super(url, { headers: { Origin: 'http://127.0.0.1:1' } }); } }
const memory = () => { const data = new Map(); return { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }; };
const disk = () => { const data = new Map(); return { data, get: async id => structuredClone(data.get(id)), put: async r => { data.set(r.roomId, structuredClone(r)); }, delete: async (id, key) => { if (key === undefined || data.get(id)?.key === key) data.delete(id); } }; };

// One browser tab: its own seats, the storage of its browser, and a worker when it hosts.
function tab(t, relay, { storage = memory(), store = disk(), seats = new Map() } = {}, timing = {}) {
  const links = new Set(), traffic = { sent: 0, bytes: 0 };
  const openLink = options => { const link = createRelayLink({ ...options, WebSocketImpl: Site, onText: text => { traffic.bytes += text.length; options.onText(text); } });
    links.add(link); return { ...link, send(text) { traffic.sent++; return link.send(text); } }; };
  const startWorker = () => {
    let gone = false;
    const worker = { postMessage: text => ready.then(h => { if (!gone) text === 'nudge' ? h.nudge() : h.receive(text); }), terminate() { gone = true; } };
    const ready = createProductRoomService({ presence: 'connections' }).then(service => createRoomHost({ service, store, relay: relay.url, newKey: () => randomToken(32), openLink, leaveGrace: 60, claimPatience: 2000,
      local: text => queueMicrotask(() => { if (!gone) worker.onmessage({ data: text }); }) }));
    return worker;
  };
  const rooms = createHostedRooms({ relay: relay.url, storage, seatOf: id => seats.get(id) ?? null, openLink, startWorker, ...timing });
  const quit = () => { for (const link of links) link.close(); links.clear(); };
  t.after(quit);
  return { rooms, storage, store, seats, traffic, quit };
}
const input = { gameId: 'dotw', modeId: 'multiplayer', capacity: 2, displayName: 'An', settings: { hardMachineCards: 2 } };
async function table(t, relay) {
  const host = tab(t, relay), guest = tab(t, relay), h = await host.rooms.create(input), roomId = h.receipt.roomId;
  host.seats.set(roomId, h.seatToken);
  const g = await guest.rooms.join({ roomId, inviteSecret: h.inviteSecret, displayName: 'Bình' });
  guest.seats.set(roomId, g.seatToken);
  return { host, guest, roomId, invite: h.inviteSecret, H: { roomId, seatToken: h.seatToken }, G: { roomId, seatToken: g.seatToken }, ids: [h.receipt.sessionId, g.receipt.sessionId] };
}
const pick = async (rooms, auth, n, commandId) => { const { view } = await rooms.game(auth); return rooms.command({ ...auth, command: { commandId, expectedRevision: view.revision, kind: 'SELECT_FACTION', payload: { targetId: view.state.legalActions.find(a => a.kind === 'SELECT_FACTION').targets[n].id } } }); };

test('host and guest play through the relay: same rules, own view only, idle pages stay quiet, the host may reload', async t => {
  const relay = await startLocalRelay(); t.after(() => relay.close());
  const { host, guest, roomId, invite, H, G, ids } = await table(t, relay);
  assert.equal((await host.rooms.resume(H)).snapshot.members.length, 2);
  await assert.rejects(guest.rooms.start(G), { code: 'HOST_ONLY' });
  await host.rooms.start(H);
  assert.equal((await pick(guest.rooms, G, 0, 'g1')).receipt.status, 'committed');
  await until(async () => (await host.rooms.game(H)).view.revision === 1, 'host sees the guest move');
  assert.equal((await pick(host.rooms, H, 3, 'h1')).receipt.status, 'committed');
  await until(async () => (await guest.rooms.game({ ...G, afterRevision: 1 })).view.revision === 2, 'guest sees the host move');
  // The guest has only its own projection, and nobody else's secret works for it.
  const a = (await host.rooms.game(H)).view, b = (await guest.rooms.game(G)).view;
  assert.equal(a.state.world.publicSelection !== undefined, true); assert.equal(b.revision, a.revision);
  await assert.rejects(guest.rooms.game({ roomId, seatToken: randomToken(32) }), { code: 'UNAUTHORIZED' });
  // Asking again and again without a change sends nothing.
  await guest.rooms.game({ ...G, afterRevision: 2 }); const before = guest.traffic.sent;
  for (let i = 0; i < 20; i++) assert.deepEqual((await guest.rooms.game({ ...G, afterRevision: 2 })).events, []);
  assert.equal(guest.traffic.sent, before);
  // Host reloads: worker, links and memory are gone, the browser's storage stays.
  const states = []; guest.rooms.watch(roomId, s => states.push(s), new AbortController().signal);
  host.quit(); await until(() => states.at(-1) === 'host-away', 'guest told that the host left');
  const early = guest.rooms.game({ ...G, afterRevision: 0 });
  const again = tab(t, relay, host);
  const back = await again.rooms.game(H); assert.deepEqual(back.view, a); assert.equal(back.events.length, (await early).events.length);
  await until(() => states.at(-1) === 'online', 'guest told that the host is back');
  const { view } = await again.rooms.game(H);
  assert.equal((await again.rooms.command({ ...H, command: { commandId: 'go', expectedRevision: view.revision, kind: 'START_SETUP', payload: {} } })).receipt.status, 'committed');
  await until(async () => (await guest.rooms.game({ ...G, afterRevision: 2 })).view.revision === 3, 'play goes on');
  // Every connection breaks at once.
  relay.drop(); await until(async () => (await guest.rooms.ping({ ...G, tileId: 'core' })).id > 0, 'ping after a cut');
  await until(async () => (await again.rooms.game(H)).pings.some(p => p.seatId === ids[1]), 'host sees the ping');
  // A second tab of the host's browser can be a guest and is offered the way back.
  const second = tab(t, relay, { storage: host.storage });
  assert.equal(second.rooms.hosting(roomId), false); assert.deepEqual(second.rooms.seats(roomId).map(s => [s.name, s.host]), [['An', true]]);
  await assert.rejects(second.rooms.join({ roomId, inviteSecret: invite, displayName: 'Chi' }), { code: 'ROOM_IN_PROGRESS' });
  assert.deepEqual(await again.rooms.leave(H), { status: 'closed' });
  await assert.rejects(guest.rooms.game(G), { code: 'ROOM_NOT_FOUND' }); assert.equal(host.store.data.size, 0);
  await assert.rejects(tab(t, relay).rooms.join({ roomId, inviteSecret: invite, displayName: 'Chi' }), { code: 'ROOM_NOT_FOUND' });
});

test('a lost join answer keeps one seat; a guest cannot create, host or read another room through the relay', async t => {
  const relay = await startLocalRelay(); t.after(() => relay.close());
  const host = tab(t, relay), h = await host.rooms.create({ ...input, capacity: 3 }), roomId = h.receipt.roomId, H = { roomId, seatToken: h.seatToken };
  host.seats.set(roomId, h.seatToken);
  const other = await host.rooms.create(input);
  const guest = tab(t, relay), ask = { roomId, inviteSecret: h.inviteSecret, displayName: 'Bình' };
  await guest.rooms.capabilities(undefined, roomId);
  const joining = guest.rooms.join(ask); relay.drop(); await joining;
  assert.equal((await host.rooms.resume(H)).snapshot.members.length, 2);
  const answers = [], raw = new Site(relay.url + '/v1/rooms/' + roomId + '?as=guest'); raw.onmessage = e => answers.push(e.data);
  await until(() => answers.includes('!host-on'), 'raw guest');
  raw.send(JSON.stringify({ n: 1, a: 'create', d: input })); raw.send(JSON.stringify({ n: 2, a: 'save', d: H })); raw.send('not json'); raw.send('!end');
  raw.send(JSON.stringify({ n: 3, a: 'resume', d: { roomId: other.receipt.roomId, seatToken: other.seatToken } }));
  raw.send(JSON.stringify({ n: 4, a: 'join', d: { ...ask, inviteSecret: 'wrong' } }));
  await until(() => answers.some(x => x.includes('"n":4')), 'raw answers');
  assert.deepEqual(answers.filter(x => x[0] === '{').map(x => JSON.parse(x).err).filter(Boolean), ['NOT_FOUND', 'NOT_FOUND', 'NOT_FOUND', 'INVALID_INVITE']);
  const closed = new Promise(resolve => { raw.onclose = e => resolve(e.code); }); raw.send('x'.repeat(20000)); assert.equal(await closed, 4003);
  const thief = new Site(relay.url + '/v1/rooms/' + roomId + '?as=host'), refused = new Promise(resolve => { thief.onclose = e => resolve(e.code); });
  thief.onopen = () => thief.send('!claim ' + randomToken(32)); assert.equal(await refused, 4005);
  assert.equal((await guest.rooms.capabilities(undefined, roomId)).protocol, 1);
});

test('the relay serves only the listed pages', async t => {
  assert.equal(originAllowed('https://an.github.io', 'https://*.github.io'), true);
  for (const bad of [null, '', 'null', 'https://github.io', 'http://an.github.io', 'https://an.github.io.evil.com', 'https://evil.com/.github.io', 'https://a.b.github.io']) assert.equal(originAllowed(bad, 'https://*.github.io'), false, String(bad));
  assert.equal(originAllowed('https://an.github.io', 'https://binh.github.io'), false); assert.equal(originAllowed('https://an.github.io', undefined), false);
  const relay = await startLocalRelay({ origins: 'https://an.github.io' }); t.after(() => relay.close());
  const base = relay.url.replace('ws:', 'http:');
  assert.equal((await fetch(base + '/')).status, 200); assert.equal((await fetch(base + '/v1/rooms/x')).status, 404); assert.equal((await fetch(base + '/v1/rooms/' + 'a'.repeat(22) + '?as=guest')).status, 426);
  await checkRelay(relay.url, 'https://an.github.io', 3000);
  await assert.rejects(checkRelay(relay.url, 'https://binh.github.io', 3000));
  assert.equal(relayAddress(' https://gamehub-relay.an.workers.dev/ '), 'wss://gamehub-relay.an.workers.dev'); assert.equal(relayAddress('gamehub-relay.an.workers.dev'), 'wss://gamehub-relay.an.workers.dev');
  assert.equal(JSON.parse(connectionFile(null)).relay, null); assert.throws(() => connectionFile('ws://gamehub-relay.an.workers.dev')); assert.throws(() => connectionFile('wss://x.dev/path'));
  const ws = new Site(relay.url + '/v1/rooms/' + 'a'.repeat(22) + '?as=guest'); await new Promise(resolve => { ws.onerror = resolve; }); assert.notEqual(ws.readyState, 1);
});

test('a link that slept too long is replaced at once, a healthy one is kept', () => {
  let time = 0; const made = [], states = [];
  class Fake { constructor() { this.readyState = 0; made.push(this); } send() {} close() { this.closed = true; } }
  const link = createRelayLink({ relay: 'ws://x', roomId: 'r', as: 'guest', onText() {}, onState: s => states.push(s), WebSocketImpl: Fake, now: () => time, schedule: () => 0, cancel() {} });
  made[0].readyState = 1; made[0].onopen(); time = 10000; link.nudge(); assert.equal(made.length, 1);
  time = 60000; link.nudge(); assert.equal(made.length, 2); assert.equal(made[0].closed, true);
  made[0].onmessage({ data: 'late' }); made[0].onclose({ code: 1006 }); assert.equal(made.length, 2); assert.deepEqual(states, ['up', 'down']);
});

const status = async (rooms, auth) => (await rooms.resume(auth)).players.map(p => [p.displayName, p.host, p.status]);
test('everyone sees who is connected; the host hands the room over and goes on as a player', async t => {
  const relay = await startLocalRelay(); t.after(() => relay.close());
  const { host, guest, roomId, H, G, ids } = await table(t, relay);
  const both = [['An', true, 'online'], ['Bình', false, 'online']];
  await until(async () => JSON.stringify(await status(host.rooms, H)) === JSON.stringify(both), 'both online');
  assert.deepEqual(await status(guest.rooms, G), both);
  guest.quit(); await until(async () => (await status(host.rooms, H))[1][2] === 'offline', 'guest seen leaving');
  await assert.rejects(host.rooms.transfer({ ...H, seatId: ids[1] }), { code: 'PLAYER_OFFLINE' });
  const g2 = tab(t, relay, guest); await g2.rooms.resume(G); await until(async () => (await status(host.rooms, H))[1][2] === 'online', 'guest back');
  await host.rooms.start(H); assert.equal((await pick(host.rooms, H, 0, 'h1')).receipt.status, 'committed');
  await assert.rejects(g2.rooms.transfer({ ...G, seatId: ids[0] }), { code: 'NOT_FOUND' }); // only the host's own page
  await assert.rejects(g2.rooms.takeover(G), { code: 'HOST_PRESENT' });
  assert.equal(g2.rooms.hosting(roomId), false);
  const before = await g2.rooms.game(G);
  assert.deepEqual(await host.rooms.transfer({ ...H, seatId: ids[1] }), { status: 'offered' });
  await until(() => g2.rooms.hosting(roomId) && !host.rooms.hosting(roomId), 'roles exchanged');
  const after = await g2.rooms.game(G); assert.deepEqual(after.view, before.view); assert.deepEqual(after.events, before.events); assert.equal(after.gameNumber, before.gameNumber);
  await until(async () => JSON.stringify(await status(host.rooms, H)) === JSON.stringify([['An', false, 'online'], ['Bình', true, 'online']]), 'old host is a player');
  assert.equal(host.store.data.size, 0); assert.equal(g2.store.data.size, 1);
  assert.equal((await pick(g2.rooms, G, 2, 'g1')).receipt.status, 'committed'); assert.equal((await host.rooms.game(H)).view.revision, 2);
  await assert.rejects(host.rooms.restart({ ...H, gameNumber: 1 }), { code: 'HOST_ONLY' });
  // And back again, so that a browser which gave the room away can still run it later.
  assert.deepEqual(await g2.rooms.transfer({ ...G, seatId: ids[0] }), { status: 'offered' });
  await until(() => host.rooms.hosting(roomId) && !g2.rooms.hosting(roomId), 'room returned');
  assert.equal((await g2.rooms.game(G)).view.revision, 2);
  assert.deepEqual(await host.rooms.leave(H), { status: 'closed' });
  await until(async () => g2.rooms.game(G).then(() => false, error => error.code === 'ROOM_NOT_FOUND'), 'closed for everyone');
});

test('the host vanishes: a player takes over from the last change, the old host returns as a player', async t => {
  const relay = await startLocalRelay(); t.after(() => relay.close());
  const { host, guest, roomId, H, G } = await table(t, relay);
  const third = tab(t, relay); await assert.rejects(third.rooms.join({ roomId, inviteSecret: 'a'.repeat(22), displayName: 'Lạ' }), { code: 'INVALID_INVITE' });
  await host.rooms.start(H); await pick(host.rooms, H, 0, 'h1'); await pick(guest.rooms, G, 1, 'g1');
  const last = (await guest.rooms.game(G)).view;
  host.quit(); const states = []; guest.rooms.watch(roomId, s => states.push(s), new AbortController().signal);
  await until(() => states.at(-1) === 'host-away', 'host gone');
  await assert.rejects(guest.rooms.takeover(G), { code: 'HOST_PRESENT' }); // it may only be reloading
  await assert.rejects(third.rooms.takeover({ roomId, seatToken: randomToken(32) }), { code: 'HOST_PRESENT' }); // not a seat of this room
  await new Promise(r => setTimeout(r, 5100));
  assert.deepEqual(await guest.rooms.takeover(G), { status: 'host' });
  assert.deepEqual((await guest.rooms.game(G)).view, last);
  const { view } = await guest.rooms.game(G); assert.equal((await guest.rooms.command({ ...G, command: { commandId: 'after', expectedRevision: view.revision, kind: 'UNDO', payload: {} } })).receipt.status, 'committed');
  // The old host opens its page again, with its own older save of the room.
  assert.equal(host.store.data.size, 1);
  const again = tab(t, relay, host); assert.equal((await again.rooms.game(H)).view.revision, last.revision + 1);
  assert.equal(again.rooms.hosting(roomId), false); assert.deepEqual((await status(again.rooms, H)).map(p => p[1]), [false, true]);
  await until(() => host.store.data.size === 0, 'old save removed');
});

test('nobody presses anything: the first connected seat takes over by itself; a silent host is replaced too', async t => {
  const relay = await startLocalRelay(); t.after(() => relay.close());
  const timing = { offerAfter: 100, takeAfter: 5300, turn: 800 };
  const host = tab(t, relay), h = await host.rooms.create({ ...input, capacity: 3 }), roomId = h.receipt.roomId, H = { roomId, seatToken: h.seatToken }; host.seats.set(roomId, h.seatToken);
  const others = []; for (const displayName of ['Bình', 'Chi']) { const x = tab(t, relay, {}, timing), j = await x.rooms.join({ roomId, inviteSecret: h.inviteSecret, displayName }); x.seats.set(roomId, j.seatToken); x.auth = { roomId, seatToken: j.seatToken }; others.push(x); }
  await host.rooms.start(H); for (const x of others) await x.rooms.game(x.auth);
  const states = []; others[1].rooms.watch(roomId, s => states.push(s), new AbortController().signal);
  host.quit(); await until(() => states.includes('host-lost'), 'offered');
  for (let i = 0; i < 80 && !others[0].rooms.hosting(roomId); i++) await new Promise(r => setTimeout(r, 100));
  assert.deepEqual(others.map(x => x.rooms.hosting(roomId)), [true, false]);
  await until(async () => (await status(others[1].rooms, others[1].auth)).map(p => p[1]).join() === 'false,true,false', 'the others follow'); assert.equal(states.at(-1), 'online');
  await until(async () => (await status(others[1].rooms, others[1].auth))[0][2] === 'offline', 'the lost player is shown as such');
  // A phone in a tunnel: the relay still holds its socket, but it has been silent for too long.
  for (const { ctx } of relay.rooms.values()) for (const ws of ctx.getWebSockets('host')) { ws.heard = null; ws.serializeAttachment({ host: true, at: Date.now() - 31000 }); }
  assert.deepEqual(await others[1].rooms.takeover(others[1].auth), { status: 'host' });
  await until(() => !others[0].rooms.hosting(roomId), 'fenced');
});

test('while the relay is out of reach the host cannot move ahead of the others', async t => {
  const relay = await startLocalRelay(), { host, H } = await table(t, relay); await host.rooms.start(H);
  const { view } = await host.rooms.game(H); await relay.close(); await new Promise(r => setTimeout(r, 50));
  await assert.rejects(pick(host.rooms, H, 0, 'x'), { code: 'RELAY_OFFLINE' });
  assert.equal((await host.rooms.game(H)).view.revision, view.revision);
});

test('a room can change hands before the game starts, and the local server offers the same', async t => {
  const relay = await startLocalRelay(); t.after(() => relay.close());
  const { host, guest, roomId, H, G, ids } = await table(t, relay);
  await until(async () => (await status(host.rooms, H))[1][2] === 'online', 'guest online');
  await host.rooms.transfer({ ...H, seatId: ids[1] }); await until(() => guest.rooms.hosting(roomId), 'handed over');
  assert.equal((await guest.rooms.start(G)).snapshot.status, 'playing'); assert.equal((await host.rooms.game(H)).view.revision, 0);
  let time = 0; const service = await createProductRoomService({ now: () => time });
  const a = service.create(input), A = { roomId: a.receipt.roomId, seatToken: a.seatToken }, b = service.join({ roomId: A.roomId, inviteSecret: a.inviteSecret, displayName: 'Bình' }), B = { roomId: A.roomId, seatToken: b.seatToken };
  assert.throws(() => service.takeover(B), { code: 'HOST_PRESENT' }); assert.throws(() => service.transfer({ ...B, seatId: a.receipt.sessionId }), { code: 'HOST_ONLY' });
  time = 11000; assert.deepEqual(service.takeover(B).players.map(p => [p.host, p.status]), [[false, 'offline'], [true, 'online']]);
  service.resume(A); service.transfer({ ...B, seatId: a.receipt.sessionId }); assert.equal(service.resume(A).players[0].host, true);
});

test('a line can be taken out of the saved list: the host closes the room for good, a guest only gives up the seat', async t => {
  const relay = await startLocalRelay(); t.after(() => relay.close());
  const { host, guest, roomId, H, G } = await table(t, relay); await host.rooms.start(H);
  const entry = side => side.rooms.saved('dotw').find(x => x.roomId === roomId);
  // A guest: the room goes on without a word to anyone.
  await guest.rooms.remove(entry(guest)); assert.deepEqual(guest.rooms.saved('dotw'), []);
  assert.equal((await host.rooms.resume(H)).players.length, 2);
  // The host, days later: a new page that has not opened the room.
  const states = []; guest.rooms.watch(roomId, s => states.push(s), new AbortController().signal);
  host.quit(); const later = tab(t, relay, { storage: host.storage, store: host.store });
  await later.rooms.remove(entry(later));
  assert.deepEqual(later.rooms.saved('dotw'), []); assert.equal(host.store.data.size, 0);
  await until(() => states.at(-1) === 'closed', 'guest told that the room is closed');
  await assert.rejects(guest.rooms.resume(G), { code: 'ROOM_NOT_FOUND' });
});

test('removing a solo game needs no connection; a room someone else runs by now only leaves the list', async t => {
  const relay = await startLocalRelay(); t.after(() => relay.close());
  const alone = tab(t, { url: 'ws://127.0.0.1:9' }), one = await alone.rooms.create({ ...input, modeId: 'solo', capacity: 1, displayName: 'Bạn' }), other = await alone.rooms.create({ ...input, modeId: 'solo', capacity: 1, displayName: 'Bạn' });
  await alone.rooms.remove(alone.rooms.saved('dotw').find(x => x.roomId === one.receipt.roomId));
  assert.deepEqual(alone.rooms.saved('dotw').map(x => x.roomId), [other.receipt.roomId]); assert.deepEqual([...alone.store.data.keys()], [other.receipt.roomId]);
  const { host, guest, roomId, H, G } = await table(t, relay); await host.rooms.start(H); host.quit();
  await new Promise(r => setTimeout(r, 5200)); assert.deepEqual(await guest.rooms.takeover(G), { status: 'host' });
  const later = tab(t, relay, { storage: host.storage, store: host.store });
  await later.rooms.remove(later.rooms.saved('dotw')[0]); assert.deepEqual(later.rooms.saved('dotw'), []);
  assert.equal((await guest.rooms.resume(G)).players.length, 2, 'the others play on');
  // Out of reach: nothing is lost and the line stays, so it can be tried again.
  guest.quit(); relay.close(); const offline = tab(t, relay, { storage: guest.storage, store: guest.store });
  await assert.rejects(offline.rooms.remove(offline.rooms.saved('dotw')[0]), { code: 'RELAY_OFFLINE' });
  assert.equal(offline.rooms.saved('dotw').length, 1); assert.ok(offline.store.data.has(roomId));
});
