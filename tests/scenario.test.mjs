import test from 'node:test';
import assert from 'node:assert/strict';
import { createScenarioServer } from './scenario-server.mjs';
import { scenarioRelease, scenarioEntry, createSignalGrid } from './fixtures/signal-grid/scenario.mjs';
import { createRoomClient } from '../src/hub/room-client.js';
import { createPreviewServer } from '../scripts/serve.mjs';

const auth = r => ({ roomId: r.receipt.roomId, seatToken: r.seatToken });
const command = (commandId, expectedRevision, kind, payload = {}) => ({ commandId, expectedRevision, kind, payload });
async function listen(t, server) {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve=> { server.close(resolve); server.closeAllConnections(); }));
  return new URL('http://127.0.0.1:' + server.address().port + '/');
}

test('real scenario authority: join, host start, independent seat commands, undo/retry, lock, terminal and auth', async t => {
  const server = await createScenarioServer({ release: { ...scenarioRelease,
    createEngine: input => createSignalGrid({ ...input, randomIndex: () => 2 }) } });
  const base = await listen(t, server);
  const h = createRoomClient({ baseUrl: new URL('api/', base) }), g = createRoomClient({ baseUrl: new URL('api/', base) });
  const host = await h.create({ gameId: 'signal-grid', modeId: 'multiplayer', capacity: 2, displayName: 'A', settings: {}, gameVersion: 'fake' });
  assert.equal(host.receipt.gameVersion, scenarioRelease.version);
  assert.equal(host.snapshot.playable, true);
  await assert.rejects(h.start(auth(host)), { code: 'ROOM_NOT_FULL' });
  await assert.rejects(h.game(auth(host)), { code: 'GAME_NOT_STARTED' });
  const guest = await g.join({ roomId: host.receipt.roomId, inviteSecret: host.inviteSecret, displayName: 'B' });
  await assert.rejects(g.start(auth(guest)), { code: 'HOST_ONLY' });
  const started = await h.start(auth(host));
  assert.equal(started.snapshot.status, 'playing');
  assert.equal((await h.start(auth(host))).snapshot.revision, started.snapshot.revision);
  await assert.rejects(g.join({ roomId: host.receipt.roomId, inviteSecret: host.inviteSecret, displayName: 'C' }), { code: 'ROOM_IN_PROGRESS' });
  await assert.rejects(g.leave(auth(guest)), { code: 'ROOM_IN_PROGRESS' });
  const read = (c, a, afterRevision = 0) => c.game({ ...auth(a), afterRevision });
  const send = (c, a, cmd) => c.command({ ...auth(a), command: cmd });
  assert.equal((await read(h, host)).view.revision, 0);
  assert.equal((await read(g, guest)).view.state.outcome, 'setup');
  assert.equal((await read(g, guest)).view.state.activePlayerId, null);
  const setupCommand = (id, rev, optionId) => command(id,rev,'SELECT_CALIBRATION',{selectionId:'calibration',optionId});
  await send(h,host,setupCommand('setup-host',0,'node-7'));
  const beforeReveal = await read(g,guest);
  assert.equal(beforeReveal.view.state.outcome,'setup');
  const hidden = beforeReveal.view.state.selection.participants.find(p=>p.actorId===host.receipt.sessionId);
  assert.deepEqual(hidden,{actorId:host.receipt.sessionId,status:'submitted'});
  assert.ok(!beforeReveal.events.some(e=>e.kind==='SETUP_PRIVATE_SELECTION'));
  assert.equal((await read(h,host)).view.state.selection.participants[0].selected,'node-7');
  await send(g,guest,setupCommand('setup-guest',1,'node-8'));
  const setupDone = await read(g,guest);
  assert.equal(setupDone.view.revision,2);
  assert.equal(setupDone.view.state.outcome,'playing');
  assert.equal(setupDone.view.state.activePlayerId,host.receipt.sessionId);
  assert.deepEqual(setupDone.view.state.resolution.completed,[host.receipt.sessionId,guest.receipt.sessionId]);
  assert.deepEqual(setupDone.view.state.calibration.map(c=>c.cell),[7,8]);
  await assert.rejects(g.game({ ...auth(guest), seatToken: 'bad' }), { code: 'UNAUTHORIZED' });
  await assert.rejects(send(g, guest, { ...command('spoof', 0, 'PULSE', { cell: 0 }), actorId: host.receipt.sessionId }), { code: 'INVALID_COMMAND' });
  assert.equal((await send(g, guest, command('bad-turn', 2, 'PULSE', { cell: 0 }))).receipt.code, 'NOT_AUTHORIZED');
  const pulse = command('pulse-1', 2, 'PULSE', { cell: 0 });
  const committed = await send(h, host, pulse);
  assert.equal(committed.receipt.revision, 3);
  assert.deepEqual(await send(h, host, pulse), committed);
  assert.equal((await read(g, guest)).view.state.signal, 3);
  assert.equal((await send(h, host, command('stale', 2, 'STEADY', { cell: 1 }))).receipt.code, 'STALE_REVISION');
  assert.equal((await send(h, host, command('undo', 3, 'UNDO')) ).receipt.revision, 4);
  const afterUndo = await read(g, guest, 2);
  assert.equal(afterUndo.view.state.signal, 0);
  assert.deepEqual(afterUndo.events.map(e=>e.kind), ['PULSE_RESOLVED','NODE_ACTIVATED','UNDONE']);
  // Change target and insert a non-random action: same semantic RNG slot remains.
  await send(h, host, command('steady', 4, 'STEADY', { cell: 2 }));
  await send(h, host, command('pulse-again', 5, 'PULSE', { cell: 1 }));
  assert.equal((await read(g, guest)).view.state.nodes[1].value, 3);
  await send(h, host, command('pass', 6, 'END_TURN'));
  assert.equal((await send(h, host, command('old-undo', 7, 'UNDO'))).receipt.code, 'NOT_AUTHORIZED');
  assert.equal((await send(g, guest, command('new-undo', 7, 'UNDO'))).receipt.code, 'UNDO_BOUNDARY');
  await send(g, guest, command('b-1', 7, 'PULSE', { cell: 3 }));
  await send(g, guest, command('b-2', 8, 'PULSE', { cell: 4 }));
  await send(g, guest, command('b-end', 9, 'END_TURN'));
  await send(h, host, command('a-3', 10, 'PULSE', { cell: 5 }));
  await send(h, host, command('win', 11, 'END_TURN'));
  const aFinal = await read(h, host), bFinal = await read(g, guest, 11);
  assert.equal(aFinal.view.state.outcome, 'won');
  assert.equal(aFinal.view.state.signal, 13);
  assert.equal(bFinal.view.state.outcome, 'won');
  assert.equal(bFinal.view.revision, 12);
  assert.deepEqual(bFinal.events.map(e=>e.kind), ['TURN_ENDED','GAME_ENDED']);
  assert.equal((await send(h, host, command('terminal-undo', 12, 'UNDO'))).receipt.code, 'NOT_AUTHORIZED');
  assert.doesNotMatch(JSON.stringify(aFinal), /seatToken|inviteSecret|domainKey|undoStack|tokenDigest/);
  assert.equal((await fetch(new URL(scenarioEntry, base))).status, 200);
  assert.equal((await fetch(new URL('tests/fixtures/signal-grid/scenario.mjs', base))).status, 404);
  await h.leave(auth(host));
  await assert.rejects(read(g, guest), { code: 'ROOM_NOT_FOUND' });
});

test('scenario loss and public build isolation', async t => {
  const engine = createSignalGrid({ members: [{id:'a',displayName:'A'},{id:'b',displayName:'B'}], randomIndex: () => 0 });
  engine.dispatch('a', {...command('sa',0,'SELECT_CALIBRATION',{selectionId:'calibration',optionId:'node-0'}), actorId:'a'});
  engine.dispatch('b', {...command('sb',1,'SELECT_CALIBRATION',{selectionId:'calibration',optionId:'node-1'}), actorId:'b'});
  for (let turn = 1; turn <= 4; turn++) {
    const actorId = turn % 2 ? 'a' : 'b';
    const receipt = engine.dispatch(actorId, { ...command('end' + turn, turn + 1, 'END_TURN'), actorId });
    assert.equal(receipt.status, 'committed');
  }
  assert.equal(engine.view('a').state.outcome, 'lost');
  const base = await listen(t, createPreviewServer());
  const catalog = await (await fetch(new URL('catalog/games.json', base))).json();
  const manifest = await (await fetch(new URL('runtime/releases.json', base))).json();
  assert.ok(!catalog.games.some(g => g.id === 'signal-grid'));
  assert.ok(!manifest.releases.some(g => g.gameId === 'signal-grid'));
  assert.equal((await fetch(new URL(scenarioEntry, base))).status, 404);
});
