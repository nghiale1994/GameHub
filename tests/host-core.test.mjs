import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { sha256, hmacSha256, toHex, fromHex, randomToken } from '../packages/engine/sha256.js';
import { createProductRoomService } from '../server/game-releases.mjs';

test('the shared SHA-256 and HMAC agree with Node for every length around the block edges', () => {
  for (let n = 0; n < 200; n++) {
    const data = randomBytes(n), key = randomBytes(n);
    assert.equal(toHex(sha256(data)), createHash('sha256').update(data).digest('hex'));
    assert.equal(toHex(hmacSha256(key, data)), createHmac('sha256', key).update(data).digest('hex'));
  }
  assert.equal(toHex(sha256('Thủ vệ')), createHash('sha256').update('Thủ vệ').digest('hex'));
  assert.equal(toHex(fromHex('00ff10')), '00ff10');
  assert.match(randomToken(32), /^[A-Za-z0-9_-]{43}$/); assert.match(randomToken(16), /^[A-Za-z0-9_-]{22}$/);
});

const legal = (svc, auth) => svc.game(auth).view;
// Plays legal choices without looking at hidden cards; returns the number of committed commands.
function advance(svc, seats, steps, salt) {
  let n = 0, tries = 0;
  while (n < steps && tries++ < steps * 6) {
    const first = legal(svc, seats[0]); if (first.state.terminal || ['won', 'lost'].includes(first.state.phase)) break;
    for (const [seatIndex, seat] of seats.entries()) {
      const { state, revision } = legal(svc, seat), send = (kind, payload = {}) => svc.command({ ...seat, command: { commandId: salt + '-' + tries + '-' + seat.id.slice(0, 6), expectedRevision: revision, kind, payload } }).receipt.status === 'committed';
      if (state.crews) {
        if (state.phase === 'setup') { if (send('SELECT_ROLE', { selectionId: 'specialty', optionId: ['scout', 'engineer', 'supply'][seatIndex] })) n++; continue; }
        const act = state.actions.filter(a => a.enabled && a.kind !== 'UNDO'), a = act[tries % Math.max(1, act.length)];
        if (a && send(a.kind, a.target === 'cell' ? { cell: a.targets[tries % a.targets.length] } : {})) { n++; break; } continue;
      }
      const choice = state.pendingChoice;
      if (choice?.ownerId === seat.id && choice.options) { if (send('ANSWER_CHOICE', { choiceId: choice.choiceId, optionId: choice.options[tries % choice.options.length].id })) { n++; break; } continue; }
      const voted = state.world.placement?.votes?.some(v => v.actorId === seat.id);
      const options = state.legalActions.filter(a => a.enabled && a.kind !== 'UNDO' && !(voted && /VOTE/.test(a.kind)));
      const a = options[tries % Math.max(1, options.length)]; if (!a) continue;
      const target = /VOTE/.test(a.kind) ? seats[0].id : a.targets?.length ? a.targets[tries % a.targets.length].id : null;
      if (send(a.kind, target ? { targetId: target } : {})) { n++; break; }
    }
  }
  return n;
}
async function table(gameId, settings, capacity) {
  const svc = await createProductRoomService(), host = svc.create({ gameId, modeId: 'multiplayer', capacity, displayName: 'An', settings });
  const joined = [host, ...Array.from({ length: capacity - 1 }, (_, i) => svc.join({ roomId: host.receipt.roomId, inviteSecret: host.inviteSecret, displayName: 'Khách ' + i }))];
  const seats = joined.map(j => ({ roomId: host.receipt.roomId, seatToken: j.seatToken, id: j.receipt.sessionId }));
  svc.start(seats[0]); return { svc, seats, host };
}
for (const [gameId, settings, capacity] of [['dotw', { hardMachineCards: 3 }, 2], ['dotw', { hardMachineCards: 5 }, 4], ['waterline', { stormStrength: 2 }, 3]])
  test(`a saved ${gameId} room for ${capacity} opens again with the same cards, dice, history and undo`, async () => {
    const { svc, seats } = await table(gameId, settings, capacity);
    if (gameId === 'dotw') {
      for (const seat of seats) {
        const { state, revision } = legal(svc, seat), pick = state.legalActions.find(a => a.kind === 'SELECT_FACTION').targets;
        svc.command({ ...seat, command: { commandId: 'pick-' + seat.id.slice(0, 5), expectedRevision: revision, kind: 'SELECT_FACTION', payload: { targetId: pick[0].id } } });
      }
      const { revision } = legal(svc, seats[0]);
      assert.equal(svc.command({ ...seats[0], command: { commandId: 'begin', expectedRevision: revision, kind: 'START_SETUP', payload: {} } }).receipt.status, 'committed');
    }
    // Who is connected right now is not part of a save.
    const played = (service, seat) => { const { players, ...game } = service.game(seat); assert.equal(players.length, seats.length); return game; };
    assert.ok(advance(svc, seats, 24, 'before') > 10);
    for (let round = 0; round < 3; round++) {
      const saved = JSON.parse(JSON.stringify(svc.save(seats[0].roomId))), other = await createProductRoomService();
      other.restore(saved);
      for (const seat of seats) assert.deepEqual(played(other, seat), played(svc, seat));
      // From here both copies must stay equal, including dice that had not been rolled yet.
      assert.equal(advance(other, seats, 6, 'after' + round), advance(svc, seats, 6, 'after' + round));
      for (const seat of seats) assert.deepEqual(played(other, seat), played(svc, seat));
      const { state, revision } = legal(svc, seats[0]);
      if (state.canUndo ?? state.undoable > 0) { const command = { commandId: 'undo' + round, expectedRevision: revision, kind: 'UNDO', payload: {} }; assert.deepEqual(other.command({ ...seats[0], command }), svc.command({ ...seats[0], command })); }
    }
  });

test('a lobby survives a save; a damaged or foreign save is refused; a repeated join keeps one seat', async () => {
  const svc = await createProductRoomService(), host = svc.create({ gameId: 'dotw', modeId: 'multiplayer', capacity: 3, displayName: 'An', settings: { hardMachineCards: 0 } });
  const seatToken = randomToken(32), ask = { roomId: host.receipt.roomId, inviteSecret: host.inviteSecret, displayName: 'Bình', seatToken };
  assert.equal(svc.join(ask).receipt.sessionId, svc.join(ask).receipt.sessionId);
  assert.equal(svc.resume(ask).snapshot.members.length, 2);
  assert.throws(() => svc.join({ ...ask, seatToken: 'short' }), { code: 'INVALID_BODY' });
  const saved = svc.save(host.receipt.roomId), text = JSON.stringify(saved);
  for (const secret of [host.seatToken, host.inviteSecret, seatToken]) assert.ok(!text.includes(secret));
  const other = await createProductRoomService(); other.restore(saved);
  assert.deepEqual(other.resume(ask).snapshot.members, svc.resume(ask).snapshot.members);
  assert.equal(other.join({ ...ask, seatToken: randomToken(32), displayName: 'Chi' }).snapshot.members.length, 3);
  other.start({ roomId: host.receipt.roomId, seatToken: host.seatToken });
  const running = other.save(host.receipt.roomId), fresh = await createProductRoomService();
  for (const bad of [null, {}, { ...running, format: 2 }, { ...running, gameVersion: '9.9.9' }, { ...running, game: { ...running.game, checkpoint: { ...running.game.checkpoint, revision: 5 } } }])
    assert.throws(() => fresh.restore(bad), { code: 'SAVE_UNUSABLE' });
  assert.throws(() => fresh.resume(ask), { code: 'ROOM_NOT_FOUND' });
});
