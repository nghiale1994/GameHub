import { validateCatalog, RELEASE_VERSION } from './contracts.js';

const SEAT_TOKEN = /^[A-Za-z0-9_-]{43}$/, SAVE_FORMAT = 1;
const own = (value, key) => Object.hasOwn(value, key);
// Pings only point at a tile for the people in the room: never a game event, never kept.
const PING_LIFE = 5000, PING_GAP = 400;
// Without open connections to look at, a seat is present while its page keeps asking.
const HEARD_FOR = 10000;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export class RoomError extends Error {
  constructor(code, status = 400) { super(code); this.code = code; this.status = status; }
}
const fail = (code, status) => { throw new RoomError(code, status); };
function name(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 40 || /[\x00-\x1f\x7f]/.test(value)) fail('INVALID_NAME');
  return value.trim();
}

/** Room coordinator: the same code on the local server and in the host's browser.
 * `crypto` is packages/engine/sha256.js plus the seeded generator, passed in because
 * the published site and the source tree keep the packages in different places. */
export function createRoomServiceWith({ randomToken: token, sha256, toHex, createSeed, createRandomIndex }) {
const digest = value => toHex(sha256(value));
// Both sides are digests, so the time taken says nothing about the secret itself.
const matches = (value, expected) => typeof value === 'string' && value.length <= 128 && digest(value) === expected;
return function createRoomService({ catalog, policies, releases = [], maxRooms = 100, now = Date.now, presence = 'requests' }) {
  catalog = validateCatalog(catalog);
  const rooms = new Map();
  const registered = new Map();
  for (const release of releases) {
    const key = release.gameId + ':' + release.modeId;
    const game = catalog.games.find(g => g.id === release.gameId);
    if (registered.has(key) || game?.status !== 'available' ||
      game.modes.find(m => m.id === release.modeId)?.availability !== 'available' ||
      !RELEASE_VERSION.test(release.version) || typeof release.createEngine !== 'function') throw new Error('Invalid registered engine release');
    registered.set(key, release);
  }
  const releaseFor = (gameId, modeId) => registered.get(gameId + ':' + modeId);
  const optionsFor = (gameId, modeId) => policies.find(policy => policy.gameId === gameId && policy.modeId === modeId);
  const roomFor = roomId => {
    const room = rooms.get(roomId);
    if (!room) fail('ROOM_NOT_FOUND', 404);
    return room;
  };
  // Drawing up what a seat may see is the slow part, and pages ask far more often than the game moves.
  function viewOf(room, seat) {
    const known = room.views.get(seat.id), engine = room.engine;
    if (known?.engine === engine && known.moves === room.moves) return known.view;
    const view = engine.view(seat.id);
    room.views.set(seat.id, { engine, moves: room.moves, view });
    return view;
  }
  function authenticate(room, seatToken) {
    const seat = [...room.seats.values()].find(s => matches(seatToken, s.tokenDigest));
    if (!seat) fail('UNAUTHORIZED', 401);
    room.heard.set(seat.id, now());
    return seat;
  }
  const online = (room, seatId) => presence === 'connections' ? room.connected.has(seatId) : now() - (room.heard.get(seatId) ?? -Infinity) < HEARD_FOR;
  // Room facts, never game facts: who sits here, who runs the room, who is connected.
  const players = room => [...room.seats.values()].map(({ id, displayName }) => ({ id, displayName, host: id === room.hostSeatId, status: online(room, id) ? 'online' : 'offline' }));
  function snapshot(room) {
    return {
      roomId: room.id, gameId: room.gameId, modeId: room.modeId, gameVersion: room.release?.version ?? null,
      status: room.engine ? 'playing' : 'waiting', capacity: room.capacity, revision: room.revision,
      edition: room.edition, settings: { ...room.settings }, hostSeatId: room.hostSeatId,
      members: [...room.seats.values()].map(({ id, displayName }) => ({ id, displayName })),
      playable: !!room.release
    };
  }
  function member(room, displayName, seatToken = token(32)) {
    const seat = { id: token(16), displayName: name(displayName), tokenDigest: digest(seatToken) };
    room.seats.set(seat.id, seat); room.heard.set(seat.id, now());
    return { seat, seatToken };
  }
  function response(room, seat, extra = {}) {
    return {
      receipt: { status: 'joined', roomId: room.id, gameId: room.gameId, gameVersion: room.release?.version ?? null, sessionId: seat.id },
      snapshot: snapshot(room), players: players(room), ...extra
    };
  }
  function create(input) {
    const { gameId, modeId, capacity, displayName, settings, edition } = input;
    const game = catalog.games.find(g => g.id === gameId);
    const mode = game?.modes.find(m => m.id === modeId);
    const policy = optionsFor(gameId, modeId);
    if (!mode || mode.availability === 'planned' || !policy) fail('MODE_UNAVAILABLE', 409);
    if (!Number.isSafeInteger(capacity) || capacity < mode.minPlayers || capacity > mode.maxPlayers) fail('INVALID_CAPACITY');
    if (!object(settings) || Object.keys(settings).length !== policy.settings.length || policy.settings.some(s =>
      !own(settings, s.id) || !Number.isSafeInteger(settings[s.id]) || settings[s.id] < s.min || settings[s.id] > s.max)) fail('INVALID_SETTINGS');
    const editions = policy.editions ?? [], chosen = edition === undefined ? editions.find(e => e.available) : editions.find(e => e.id === edition);
    if (edition !== undefined && !chosen) fail('INVALID_EDITION');
    if (chosen && !chosen.available) fail('EDITION_UNAVAILABLE', 409);
    if (rooms.size >= maxRooms) fail('ROOM_LIMIT', 503);
    const inviteSecret = token(16);
    const room = { id: token(16), inviteDigest: digest(inviteSecret), gameId, modeId, capacity,
      edition: chosen?.id ?? null, settings: { ...settings }, seats: new Map(), pings: [], lastPing: 0, revision: 1, release: releaseFor(gameId, modeId), engine: null, gameNumber: 0, views: new Map(), moves: 0, heard: new Map(), connected: new Set() };
    const { seat, seatToken } = member(room, displayName);
    room.hostSeatId = seat.id;
    rooms.set(room.id, room);
    return response(room, seat, { seatToken, inviteSecret });
  }
  function join({ roomId, inviteSecret, displayName, seatToken: own }) {
    const room = roomFor(roomId);
    if (!matches(inviteSecret, room.inviteDigest)) fail('INVALID_INVITE', 403);
    if (own !== undefined) {
      // A guest may bring its own secret, so that asking again after a lost answer finds the same seat.
      if (typeof own !== 'string' || !SEAT_TOKEN.test(own)) fail('INVALID_BODY');
      const known = [...room.seats.values()].find(s => matches(own, s.tokenDigest));
      if (known) return response(room, known, { seatToken: own });
    }
    if (room.engine) fail('ROOM_IN_PROGRESS', 409);
    if (room.seats.size >= room.capacity) fail('ROOM_FULL', 409);
    const { seat, seatToken } = member(room, displayName, own);
    room.revision++;
    return response(room, seat, { seatToken });
  }
  function resume({ roomId, seatToken }) {
    const room = roomFor(roomId);
    return response(room, authenticate(room, seatToken));
  }
  function leave({ roomId, seatToken }) {
    const room = roomFor(roomId);
    const seat = authenticate(room, seatToken);
    if (room.hostSeatId === seat.id) {
      rooms.delete(room.id);
      return { status: 'closed' };
    }
    if (room.engine) fail('ROOM_IN_PROGRESS', 409);
    room.seats.delete(seat.id);
    room.revision++;
    return { status: 'left' };
  }
  function newEngine(room, seed) {
    const engine = room.release.createEngine({ members: snapshot(room).members, settings: { ...room.settings }, edition: room.edition, randomIndex: createRandomIndex(seed) });
    if (!engine || ['dispatch', 'view', 'history'].some(method => typeof engine[method] !== 'function')) fail('ENGINE_UNAVAILABLE', 500);
    return engine;
  }
  // The host role only: opening, restarting and closing the room. Seats and the game stay as they are.
  function transfer({ roomId, seatToken, seatId }) {
    const room = roomFor(roomId), seat = authenticate(room, seatToken);
    if (seat.id !== room.hostSeatId) fail('HOST_ONLY', 403);
    if (!room.seats.has(seatId) || seatId === seat.id) fail('INVALID_PLAYER');
    if (!online(room, seatId)) fail('PLAYER_OFFLINE', 409);
    room.hostSeatId = seatId; room.revision++;
    return response(room, seat);
  }
  function takeover({ roomId, seatToken }) {
    const room = roomFor(roomId), seat = authenticate(room, seatToken);
    if (seat.id !== room.hostSeatId) {
      if (online(room, room.hostSeatId)) fail('HOST_PRESENT', 409);
      room.hostSeatId = seat.id; room.revision++;
    }
    return response(room, seat);
  }
  function openGame(room) {
    const seed = createSeed();
    room.engine = newEngine(room, seed); room.seed = seed; room.pings = []; room.gameNumber++; room.revision++;
  }
  function start({ roomId, seatToken }) {
    const room = roomFor(roomId);
    const seat = authenticate(room, seatToken);
    if (seat.id !== room.hostSeatId) fail('HOST_ONLY', 403);
    if (room.seats.size !== room.capacity) fail('ROOM_NOT_FULL', 409);
    if (!room.release) fail('NOT_PLAYABLE', 409);
    if (!room.engine) openGame(room);
    return response(room, seat);
  }
  // A new game for the same seats and settings, only once the current one has ended.
  function restart({ roomId, seatToken, gameNumber }) {
    const room = roomFor(roomId);
    const seat = authenticate(room, seatToken);
    if (seat.id !== room.hostSeatId) fail('HOST_ONLY', 403);
    if (!room.engine) fail('GAME_NOT_STARTED', 409);
    // A repeated click must not throw away the game it has just opened.
    if (gameNumber !== room.gameNumber) fail('GAME_RESTARTED', 409);
    if (room.engine.view(seat.id).state?.terminal !== true) fail('GAME_NOT_FINISHED', 409);
    openGame(room);
    return response(room, seat);
  }
  function game({ roomId, seatToken, afterRevision = 0 }) {
    const room = roomFor(roomId);
    const seat = authenticate(room, seatToken);
    if (!room.engine) fail('GAME_NOT_STARTED', 409);
    if (!Number.isSafeInteger(afterRevision) || afterRevision < 0) fail('INVALID_REVISION');
    const view = structuredClone(viewOf(room, seat));
    room.pings = room.pings.filter(p => now() - p.at < PING_LIFE);
    return { gameNumber: room.gameNumber, players: players(room), view, events: room.engine.history(seat.id, afterRevision),
      pings: room.pings.map(({ id, seatId, tileId }) => ({ id, seatId, tileId })) };
  }
  function ping({ roomId, seatToken, tileId, gameNumber }) {
    const room = roomFor(roomId);
    const seat = authenticate(room, seatToken);
    if (!room.engine) fail('GAME_NOT_STARTED', 409);
    if (gameNumber !== undefined && gameNumber !== room.gameNumber) fail('GAME_RESTARTED', 409);
    const tiles = viewOf(room, seat).state?.world?.board?.tiles;
    if (typeof tileId !== 'string' || !Array.isArray(tiles) || !tiles.some(t => t.id === tileId)) fail('INVALID_TILE');
    if (room.pings.some(p => p.seatId === seat.id && now() - p.at < PING_GAP)) fail('PING_TOO_FAST', 429);
    room.pings = [...room.pings.filter(p => now() - p.at < PING_LIFE), { id: ++room.lastPing, seatId: seat.id, tileId, at: now() }];
    return { id: room.lastPing };
  }
  function command({ roomId, seatToken, command, gameNumber }) {
    const room = roomFor(roomId);
    const seat = authenticate(room, seatToken);
    if (!room.engine) fail('GAME_NOT_STARTED', 409);
    if (gameNumber !== undefined && gameNumber !== room.gameNumber) fail('GAME_RESTARTED', 409);
    if (!object(command) || Object.keys(command).sort().join(',') !== 'commandId,expectedRevision,kind,payload') fail('INVALID_COMMAND');
    // This reference uses one actor per seat. The room, not the client, binds identity.
    room.moves++;
    return { receipt: room.engine.dispatch(seat.id, { ...command, actorId: seat.id }) };
  }
  // Everything needed to open the room again on the same machine. Holds hidden cards: never sent out.
  function save(roomId) {
    const room = roomFor(roomId), { id, inviteDigest, gameId, modeId, capacity, edition, settings, revision, gameNumber, hostSeatId, seed } = room;
    return structuredClone({ format: SAVE_FORMAT, id, inviteDigest, gameId, modeId, capacity, edition, settings, revision, gameNumber, hostSeatId,
      gameVersion: room.release?.version ?? null, seats: [...room.seats.values()], game: room.engine ? { seed, checkpoint: room.engine.checkpoint() } : null });
  }
  function restore(saved) {
    if (saved?.format !== SAVE_FORMAT || typeof saved.id !== 'string' || !Array.isArray(saved.seats) || !saved.seats.some(s => s.id === saved.hostSeatId)) fail('SAVE_UNUSABLE', 409);
    if (rooms.has(saved.id)) return;
    const { format, gameVersion, seats, game: running, ...fields } = structuredClone(saved);
    const room = { ...fields, seats: new Map(seats.map(s => [s.id, s])), pings: [], lastPing: now(), release: releaseFor(saved.gameId, saved.modeId), engine: null, views: new Map(), moves: 0, heard: new Map(), connected: new Set() };
    if ((room.release?.version ?? null) !== gameVersion) fail('SAVE_UNUSABLE', 409);
    if (running) {
      try { room.engine = newEngine(room, running.seed); room.engine.restore(running.checkpoint); room.seed = running.seed; }
      catch { fail('SAVE_UNUSABLE', 409); }
    }
    // A later number tells every waiting page that it must read the room again.
    room.revision++;
    rooms.set(room.id, room);
  }
  return { capabilities: () => ({
    protocol: 1, scope: releases.length ? 'local-scenario' : 'local-lobby',
    modes: policies.map(policy => ({ ...structuredClone(policy), playable: !!releaseFor(policy.gameId, policy.modeId), gameVersion: releaseFor(policy.gameId, policy.modeId)?.version ?? null }))
  }), create, join, resume, leave, start, restart, game, command, ping, transfer, takeover, save, restore,
    // For the host's side only, which already knows who is asking.
    seatOf: (roomId, seatToken) => authenticate(roomFor(roomId), seatToken).id,
    seats: roomId => [...roomFor(roomId).seats.values()].map(({ id, tokenDigest }) => ({ id, tokenDigest })),
    connection(roomId, seatId, connected) {
      const room = rooms.get(roomId); if (!room?.seats.has(seatId) || room.connected.has(seatId) === connected) return false;
      if (connected) room.connected.add(seatId); else room.connected.delete(seatId);
      return true;
    },
    makeHost(roomId, seatId) { const room = roomFor(roomId); if (room.hostSeatId !== seatId) { room.hostSeatId = seatId; room.revision++; } },
    forget: roomId => { rooms.delete(roomId); }
  };
};
}
