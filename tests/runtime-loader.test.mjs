import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomRuntimeLoader } from '../src/hub/room-runtime.js';
import { validateReleaseManifest } from '../src/hub/contracts.js';

const fixture = { schemaVersion: 1, releases: [
  { gameId: 'test-game', version: '1.2.3', entry: 'games/test-game/1.2.3/entry.js', files: ['games/test-game/1.2.3/entry.js'] },
  { gameId: 'other-game', version: '2.0.0', entry: 'games/other-game/2.0.0/entry.js', files: ['games/other-game/2.0.0/entry.js'] }
] };
const baseUrl = new URL('https://example.invalid/gamehub/');
const invitation = { roomId: 'roomA' };
const receipt = { status: 'joined', roomId: 'roomA', gameId: 'test-game', gameVersion: '1.2.3', sessionId: 'test-session' };
const make = (joinRoom, log, releaseManifest = fixture) => createRoomRuntimeLoader({
  baseUrl, joinRoom,
  fetchManifest: async url => { log.push(`manifest:${url.pathname}`); return releaseManifest; },
  importModule: async url => { log.push(`import:${url.pathname}`); return { mount: () => ({ dispose() {} }) }; }
});

test('while join is pending no manifest or game runtime is fetched; success loads only joined release', async () => {
  const log = [];
  let resolve;
  const enter = make(async () => new Promise(r => { resolve = r; }), log);
  assert.deepEqual(log, []);
  const pending = enter(invitation);
  assert.deepEqual(log, []);
  resolve(receipt);
  const result = await pending;
  assert.equal(result.receipt.gameVersion, '1.2.3');
  assert.deepEqual(log, ['manifest:/gamehub/runtime/releases.json', 'import:/gamehub/games/test-game/1.2.3/entry.js']);
});

test('rejected or unconfirmed join never reaches manifest or runtime', async () => {
  const log = [];
  await assert.rejects(make(async () => { throw new Error('denied'); }, log)(invitation), /denied/);
  await assert.rejects(make(async () => ({ ...receipt, status: 'rejected' }), log)(invitation), /not confirmed/);
  await assert.rejects(make(async () => ({ ...receipt, roomId: 'roomB' }), log)(invitation), /not confirmed/);
  assert.deepEqual(log, []);
});

test('unavailable pinned version and cancelled join never import a game', async () => {
  const log = [];
  await assert.rejects(make(async () => ({ ...receipt, gameVersion: '9.0.0' }), log)(invitation), /unavailable/);
  assert.deepEqual(log, ['manifest:/gamehub/runtime/releases.json']);
  log.length = 0;
  const abort = new AbortController();
  await assert.rejects(make(async () => { abort.abort(); return receipt; }, log)(invitation, { signal: abort.signal }), /abort/i);
  assert.deepEqual(log, []);
});

test('release manifest rejects traversal, external entry and cross-game paths', () => {
  for (const entry of ['../entry.js', 'https://other.invalid/entry.js', 'games/other-game/2.0.0/entry.js', 'games/test-game/1.2.3/../entry.js']) {
    assert.throws(() => validateReleaseManifest({ schemaVersion: 1, releases: [{ ...fixture.releases[0], entry, files: [entry] }] }), /Invalid release paths/);
  }
});
