import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRoomService } from '../server/room-service.mjs';
import { lobbyPolicies } from '../server/lobby-policies.mjs';
import { createPreviewServer } from '../scripts/serve.mjs';
import { parseRoute } from '../src/hub/contracts.js';
import { createRoomClient, invitationUrl, prepareRoomRuntime } from '../src/hub/room-client.js';

const catalog = JSON.parse(await readFile(new URL('../src/catalog/games.json', import.meta.url), 'utf8'));
function service() { return createRoomService({ catalog, policies: lobbyPolicies }); }
const input = (capacity = 2) => ({ gameId: 'dotw', modeId: 'multiplayer', capacity, displayName: 'Host', settings: { hardMachineCards: 3 } });
const check = (code, fn) => assert.throws(fn, error => error.code === code);
const auth = r => ({ roomId: r.receipt.roomId, seatToken: r.seatToken });
const invite = r => ({ roomId: r.receipt.roomId, inviteSecret: r.inviteSecret, displayName: 'Guest' });

test('lobby supports exact 2, 3, 4 seats and server-only settings validation', () => {
  for (const capacity of [2, 3, 4]) {
    const svc = service(); const host = svc.create(input(capacity));
    assert.equal(host.snapshot.capacity, capacity);
    assert.equal(host.snapshot.settings.hardMachineCards, 3);
    for (let i = 1; i < capacity; i++) {
      const guest = svc.join(invite(host));
      assert.equal(guest.snapshot.members.length, i + 1);
      assert.notEqual(guest.seatToken, host.seatToken);
    }
    check('ROOM_FULL', () => svc.join(invite(host)));
    check('NOT_PLAYABLE', () => svc.start(auth(host)));
  }
  const svc = service();
  for (const capacity of [1, 5, 2.5, '2']) check('INVALID_CAPACITY', () => svc.create(input(capacity)));
  for (const value of [-1, 8, '3', 1.5]) check('INVALID_SETTINGS', () => svc.create({ ...input(), settings: { hardMachineCards: value } }));
  check('INVALID_SETTINGS', () => svc.create({ ...input(), settings: { hardMachineCards: 3, unexpected: 1 } }));
  check('INVALID_CAPACITY', () => svc.create({ ...input(), modeId: 'solo', capacity: 2 }));
  check('MODE_UNAVAILABLE', () => svc.create({ ...input(), modeId: 'unknown', capacity: 1 }));
  check('MODE_UNAVAILABLE', () => svc.create({ ...input(), gameId: 'unknown-game' }));
  check('INVALID_NAME', () => svc.create({ ...input(), displayName: ' ' }));
});

test('credentials, authenticated resume, membership revisions, leave and host authority', () => {
  const svc = service(); const host = svc.create(input());
  assert.equal(host.inviteSecret.length, 22);
  assert.equal(host.receipt.roomId.length, 22);
  assert.equal(host.seatToken.length, 43);
  assert.equal(host.receipt.gameVersion, null);
  assert.equal(host.snapshot.playable, false);
  check('INVALID_INVITE', () => svc.join({ ...invite(host), inviteSecret: 'wrong' }));
  check('UNAUTHORIZED', () => svc.resume({ ...auth(host), seatToken: host.inviteSecret }));
  check('ROOM_NOT_FULL', () => svc.start(auth(host)));
  const guest = svc.join(invite(host));
  check('HOST_ONLY', () => svc.start(auth(guest)));
  const resumed = svc.resume(auth(host));
  assert.deepEqual(resumed.snapshot, svc.resume(auth(guest)).snapshot);
  assert.equal(resumed.snapshot.revision, 2);
  assert.equal(resumed.receipt.sessionId, host.receipt.sessionId);
  assert.doesNotMatch(JSON.stringify(resumed), /seatToken|inviteSecret|tokenDigest|inviteDigest/);
  assert.equal(svc.resume(auth(host)).snapshot.members.length, 2);
  assert.deepEqual(svc.leave(auth(guest)), { status: 'left' });
  assert.equal(svc.resume(auth(host)).snapshot.members.length, 1);
  check('UNAUTHORIZED', () => svc.resume(auth(guest)));
  const replacement = svc.join(invite(host));
  assert.equal(replacement.snapshot.revision, 4);
  assert.deepEqual(svc.leave(auth(host)), { status: 'closed' });
  check('ROOM_NOT_FOUND', () => svc.resume(auth(replacement)));
});

test('real HTTP two independent clients: invite route, membership, permissions, no gameplay', async t => {
  const server = createPreviewServer({ base: '/hub-test', roomService: service() });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const base = new URL('http://127.0.0.1:' + server.address().port + '/hub-test/');
  const hostClient = createRoomClient({ baseUrl: new URL('api/', base) });
  const guestClient = createRoomClient({ baseUrl: new URL('api/', base) });
  assert.equal((await hostClient.capabilities()).scope, 'local-lobby');
  const host = await hostClient.create(input());
  const url = new URL(invitationUrl(host.receipt.roomId, host.inviteSecret, base.href));
  assert.equal(url.pathname, '/hub-test/');
  assert.ok(!url.href.includes(host.seatToken));
  const route = parseRoute(url.hash);
  assert.equal(route.roomId, host.receipt.roomId);
  const guest = await guestClient.join({ ...route, displayName: 'Guest' });
  const status = await hostClient.resume(auth(host));
  assert.equal(status.snapshot.members.length, 2);
  await assert.rejects(guestClient.start(auth(guest)), error => error.code === 'HOST_ONLY');
  await assert.rejects(hostClient.start(auth(host)), error => error.code === 'NOT_PLAYABLE');
  assert.equal((await guestClient.resume(auth(guest))).receipt.gameVersion, null);
  assert.equal(await prepareRoomRuntime({ client: hostClient, ...auth(host), importLoader: () => { throw new Error('Lobby must not import loader'); } }), null);
  const denied = await fetch(new URL('api/rooms/resume', base), { method: 'POST', headers: { Origin: 'https://example.com', 'Content-Type': 'application/json' }, body: JSON.stringify(auth(host)) });
  assert.equal(denied.status, 403);
  assert.equal((await fetch(new URL('server/room-service.mjs', base))).status, 404);
  await guestClient.leave(auth(guest)); await hostClient.leave(auth(host));
});

test('a finished game can be replaced by a new one: host only, same seats and settings, never twice by a repeated click', () => {
  let terminal = false; const opened = [];
  const release = { gameId: 'dotw', modeId: 'multiplayer', version: '0.1.0', createEngine(input) { opened.push(input); return { dispatch: () => ({ status: 'committed' }), view: () => ({ revision: 0, state: { terminal } }), history: () => [] }; } };
  const svc = createRoomService({ catalog, policies: lobbyPolicies, releases: [release] });
  const host = svc.create(input()), guest = svc.join(invite(host));
  check('GAME_NOT_STARTED', () => svc.restart({ ...auth(host), gameNumber: 1 }));
  svc.start(auth(host)); svc.start(auth(host)); assert.equal(opened.length, 1); assert.equal(svc.game(auth(guest)).gameNumber, 1);
  check('GAME_NOT_FINISHED', () => svc.restart({ ...auth(host), gameNumber: 1 })); terminal = true;
  check('HOST_ONLY', () => svc.restart({ ...auth(guest), gameNumber: 1 })); assert.equal(opened.length, 1);
  svc.restart({ ...auth(host), gameNumber: 1 }); check('GAME_RESTARTED', () => svc.restart({ ...auth(host), gameNumber: 1 }));
  assert.equal(opened.length, 2); assert.deepEqual(opened[1].members, opened[0].members); assert.deepEqual(opened[1].settings, opened[0].settings);
  assert.equal(svc.game(auth(guest)).gameNumber, 2);
  // A command prepared for the previous game never reaches the new one.
  check('GAME_RESTARTED', () => svc.command({ ...auth(guest), gameNumber: 1, command: { commandId: 'old', expectedRevision: 0, kind: 'X', payload: {} } }));
});

test('an edition is chosen at creation: standard by default, an unfinished one is listed but never opens', () => {
  const opened = [], release = { gameId: 'dotw', modeId: 'multiplayer', version: '0.1.0', createEngine(input) { opened.push(input); return { dispatch: () => ({}), view: () => ({ revision: 0, state: {} }), history: () => [] }; } };
  const locked = lobbyPolicies.map(p => p.gameId !== 'dotw' ? p : { ...p, editions: p.editions.map(e => e.id === 'critter-moon' ? { ...e, available: false } : e) });
  const svc = createRoomService({ catalog, policies: locked, releases: [release] });
  const mode = svc.capabilities().modes.find(m => m.gameId === 'dotw');
  assert.deepEqual(mode.editions.map(e => [e.id, e.available]), [['standard', true], ['critter-moon', false]]); assert.equal(mode.gameVersion, '0.1.0');
  assert.equal(svc.create(input()).snapshot.edition, 'standard');
  const host = svc.create({ ...input(), edition: 'standard' }); svc.join(invite(host)); svc.start(auth(host));
  assert.equal(opened[0].edition, 'standard'); assert.deepEqual(opened[0].settings, { hardMachineCards: 3 });
  check('EDITION_UNAVAILABLE', () => svc.create({ ...input(), edition: 'critter-moon' }));
  // The shipped list has both editions open, and the chosen one reaches the engine.
  const now = createRoomService({ catalog, policies: lobbyPolicies, releases: [release] }), moon = now.create({ ...input(), edition: 'critter-moon' });
  now.join(invite(moon)); now.start(auth(moon)); assert.equal(opened.at(-1).edition, 'critter-moon');
  for (const edition of ['other', null, 1]) check('INVALID_EDITION', () => svc.create({ ...input(), edition }));
  const other = svc.create({ gameId: 'waterline', modeId: 'multiplayer', capacity: 2, displayName: 'Host', settings: { stormStrength: 1 } });
  assert.equal(other.snapshot.edition, null);
});

test('a ping reaches every seat for a few seconds, points only at a real tile and never becomes a game event', () => {
  let clock = 1000, dispatched = 0;
  const release = { gameId: 'dotw', modeId: 'multiplayer', version: '0.1.0', createEngine: () => ({ dispatch: () => { dispatched++; }, view: () => ({ revision: 4, state: { terminal: true, world: { board: { tiles: [{ id: 'q0r0' }, { id: 'q1r0' }] } } } }), history: () => [] }) };
  const svc = createRoomService({ catalog, policies: lobbyPolicies, releases: [release], now: () => clock });
  const host = svc.create(input()), guest = svc.join(invite(host));
  check('GAME_NOT_STARTED', () => svc.ping({ ...auth(guest), tileId: 'q0r0' })); svc.start(auth(host));
  assert.deepEqual(svc.ping({ ...auth(guest), tileId: 'q0r0', gameNumber: 1 }), { id: 1 });
  const seen = [{ id: 1, seatId: guest.receipt.sessionId, tileId: 'q0r0' }];
  for (const seat of [host, guest]) { const read = svc.game(auth(seat)); assert.deepEqual(read.pings, seen); assert.equal(read.view.revision, 4); assert.deepEqual(read.events, []); }
  check('PING_TOO_FAST', () => svc.ping({ ...auth(guest), tileId: 'q1r0' }));
  assert.equal(svc.ping({ ...auth(host), tileId: 'q1r0' }).id, 2);
  for (const tileId of ['q9r9', null, 7, undefined]) check('INVALID_TILE', () => svc.ping({ ...auth(host), tileId }));
  check('UNAUTHORIZED', () => svc.ping({ roomId: host.receipt.roomId, seatToken: 'wrong', tileId: 'q0r0' }));
  check('GAME_RESTARTED', () => svc.ping({ ...auth(host), tileId: 'q0r0', gameNumber: 9 }));
  clock += 5000; assert.deepEqual(svc.game(auth(host)).pings, []); assert.equal(dispatched, 0);
  clock += 1000; svc.ping({ ...auth(host), tileId: 'q0r0' }); svc.restart({ ...auth(host), gameNumber: 1 }); assert.deepEqual(svc.game(auth(host)).pings, []);
});
