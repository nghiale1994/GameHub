import { RoomError } from './room-service.js';
import { createRelayLink, LINK_END } from './relay-link.js';
import { pack, unpack } from './pack.js';
const REMOTE = new Set(['capabilities', 'join', 'resume', 'leave', 'start', 'restart', 'game', 'command', 'ping']);
const MOVES = new Set(['create', 'join', 'leave', 'start', 'restart', 'command']);
const PRIVATE = new Set(['create', 'transfer', 'adopt']);

/** The host's side: runs the room service, keeps every room in `store`, and answers this
 * browser (`local`) and the guests that arrive through the relay. A change is stored here
 * and sent to the relay before anyone hears of it: neither a reload nor another host ever
 * takes back something a guest has seen. While the relay is out of reach nothing moves,
 * because another player may already be the host. A room for one person never uses the relay:
 * nobody can join it or take it over, so it plays on without a connection. */
export function createRoomHost({ service, store, relay, newKey, local, lock = async () => () => {}, openLink = createRelayLink, now = Date.now,
  leaveGrace = 4000, claimPatience = 6000 }) {
  const rooms = new Map(); // roomId -> { key, link, up, guests: Map(connection -> seat), release, v, waiting }
  const moved = new Set();
  let queue = Promise.resolve();
  const tell = message => local(JSON.stringify(message));
  const enqueue = task => queue = queue.then(task).catch(() => {});
  function announce(roomId, room) {
    room.v = Math.max(room.v + 1, now());
    const text = JSON.stringify({ r: roomId, v: room.v });
    local(text); for (const guest of room.guests.keys()) room.link.send(guest + ' ' + text);
  }
  // Settles once the relay has answered, or when it has been asked long enough.
  const decided = room => room.up || room.over ? Promise.resolve() : new Promise(resolve => {
    const timer = setTimeout(done, claimPatience); function done() { clearTimeout(timer); room.waiting.delete(done); resolve(); }
    room.waiting.add(done);
  });
  const decide = room => { for (const done of [...room.waiting]) done(); };
  // A page that reloads or changes network is back within seconds; only a longer gap is news.
  function gone(roomId, room, seatId) {
    setTimeout(() => enqueue(() => {
      if (rooms.get(roomId) !== room || [...room.guests.values()].includes(seatId) || seatId === room.own) return;
      if (service.connection(roomId, seatId, false)) announce(roomId, room);
    }), leaveGrace);
  }
  function drop(roomId, room) {
    if (rooms.get(roomId) !== room) return;
    rooms.delete(roomId); service.forget(roomId); moved.add(roomId);
    enqueue(async () => { await store.delete(roomId, room.key); room.release(); });
  }
  const NO_LINK = { send() {}, close() {}, nudge() {} };
  function attach(roomId, key, take = null, alone = false) {
    const room = { key, release: () => {}, guests: new Map(), own: null, v: now(), link: null, up: false, over: null, waiting: new Set(), state: null };
    if (alone) { room.alone = room.up = true; room.link = NO_LINK; tell({ s: roomId, state: 'up' }); return room; }
    let taking = take;
    room.link = openLink({ relay, roomId, as: 'host', hello: () => taking ? '!take ' + taking + ' ' + key : '!claim ' + key,
      onState(state, code) {
        room.up = false;
        for (const [guest, seat] of [...room.guests]) { room.guests.delete(guest); gone(roomId, room, seat); }
        if (state === 'ended') { room.over = code; if (code === LINK_END.MOVED) drop(roomId, room); decide(room); }
        if (take && !room.state) return;
        tell({ s: roomId, state: state === 'ended' ? { [LINK_END.CLOSED]: 'closed', [LINK_END.MOVED]: 'moved' }[code] ?? 'elsewhere' : state === 'up' ? 'joining' : 'down' });
      },
      onText(text) {
        if (text === '!claimed') {
          room.up = true; tell({ s: roomId, state: 'up' });
          // The relay may have missed the last change; it must never offer an older game.
          if (!taking) { enqueue(() => backup(roomId, room)); decide(room); }
          return;
        }
        if (text.startsWith('!state ')) { taking = null; room.state = text.slice(7); decide(room); return; }
        if (text[0] === '-') { const guest = text.slice(1), seat = room.guests.get(guest); room.guests.delete(guest); if (seat) gone(roomId, room, seat); return; }
        const cut = text.indexOf(' '); if (cut < 1) return;
        const guest = text.slice(0, cut), raw = text.slice(cut + 1);
        if (!room.guests.has(guest)) room.guests.set(guest, null);
        if (raw.length <= 8192) receive(raw, { roomId, room, guest, post: answer => room.link.send(guest + ' ' + answer) });
      } });
    return room;
  }
  async function backup(roomId, room) {
    if (!room.up || room.alone || rooms.get(roomId) !== room) return;
    const seats = service.seats(roomId).map(s => s.tokenDigest).join(',');
    room.link.send('!save ' + seats + ' ' + await pack(service.save(roomId)));
  }
  async function keep(roomId, room) {
    try { await store.put({ roomId, key: room.key, at: now(), room: service.save(roomId) }); }
    catch { tell({ s: roomId, state: 'unsaved' }); }
    await backup(roomId, room);
  }
  async function open(roomId) {
    if (moved.has(roomId)) throw new RoomError('HOST_MOVED');
    const saved = typeof roomId === 'string' ? await store.get(roomId) : null;
    if (!saved) return;
    const release = await lock(roomId);
    if (!release) throw new RoomError('ROOM_OPEN_ELSEWHERE');
    try { service.restore(saved.room); } catch (error) { release(); throw error; }
    const room = attach(roomId, saved.key, null, saved.room.capacity === 1); room.release = release; rooms.set(roomId, room);
    // Someone else may have become the host while this browser was closed.
    await decided(room);
    if (room.over === LINK_END.MOVED) { drop(roomId, room); throw new RoomError('HOST_MOVED'); }
  }
  // Another player's browser becomes the host: from the relay's save, with a key of its own.
  async function adopt({ roomId, seatToken }) {
    if (rooms.has(roomId)) return;
    const room = attach(roomId, newKey(), seatToken);
    await decided(room);
    if (!room.state) { room.link.close(); throw new RoomError(room.over === LINK_END.DENIED ? 'HOST_PRESENT' : room.over === LINK_END.CLOSED ? 'ROOM_NOT_FOUND' : 'RELAY_OFFLINE'); }
    try {
      service.restore(await unpack(room.state)); room.state = 'used';
      room.own = service.seatOf(roomId, seatToken); service.makeHost(roomId, room.own); service.connection(roomId, room.own, true);
    } catch (error) { service.forget(roomId); room.link.close(); throw error; }
    moved.delete(roomId); rooms.set(roomId, room);
    room.release = await lock(roomId, true) || (() => {});
    await keep(roomId, room); announce(roomId, room);
  }
  // The successor is named to the relay and asked to take over; this host goes on until it has.
  function offer({ roomId, seatToken, seatId }, room) {
    const { players, receipt } = service.resume({ roomId, seatToken });
    if (!players.find(p => p.id === receipt.sessionId).host) throw new RoomError('HOST_ONLY');
    const heir = service.seats(roomId).find(s => s.id === seatId && s.id !== receipt.sessionId);
    if (!heir) throw new RoomError('INVALID_PLAYER');
    const guests = [...room.guests].filter(([, seat]) => seat === seatId).map(([guest]) => guest);
    if (!guests.length) throw new RoomError('PLAYER_OFFLINE');
    room.link.send('!give ' + heir.tokenDigest); room.link.send(guests.at(-1) + ' ' + JSON.stringify({ r: roomId, give: true }));
    return { status: 'offered' };
  }
  function present(roomId, room, source, seatId) {
    if (!source) room.own = seatId; else if (room.guests.has(source.guest)) room.guests.set(source.guest, seatId); else return;
    if (service.connection(roomId, seatId, true)) announce(roomId, room);
  }
  async function answer({ a, d }, source) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) throw new RoomError('INVALID_BODY');
    if (a === 'capabilities') return { ok: service.capabilities() };
    if (source ? !REMOTE.has(a) || d.roomId !== source.roomId || rooms.get(d.roomId) !== source.room : !PRIVATE.has(a) && !REMOTE.has(a)) throw new RoomError('NOT_FOUND');
    if (a === 'adopt') { await adopt(d); return { ok: { status: 'host' } }; }
    if (a !== 'create' && !rooms.has(d.roomId)) await open(d.roomId);
    let room = rooms.get(d.roomId);
    if (room && !room.up && (MOVES.has(a) || a === 'ping' || a === 'transfer')) {
      await decided(room);
      if (room.over === LINK_END.MOVED) throw new RoomError('HOST_MOVED');
      if (!room.up) throw new RoomError('RELAY_OFFLINE');
    }
    if (a === 'transfer') return { ok: offer(d, room) };
    if (room && d.seatToken && a !== 'join' && a !== 'leave') present(d.roomId, room, source, service.seatOf(d.roomId, d.seatToken));
    const ok = service[a](d), roomId = a === 'create' ? ok.receipt.roomId : d.roomId;
    if (a === 'create') { room = attach(roomId, newKey(), null, ok.snapshot.capacity === 1); room.release = await lock(roomId) || (() => {}); rooms.set(roomId, room); room.own = ok.receipt.sessionId; service.connection(roomId, room.own, true); }
    if (ok.status === 'closed') {
      room.link.send('!end'); rooms.delete(roomId); room.release(); await store.delete(roomId, room.key);
      return { ok, v: now() };
    }
    if (a === 'join') present(roomId, room, source, ok.receipt.sessionId);
    if (ok.players) ok.players = service.resume({ roomId, seatToken: d.seatToken ?? ok.seatToken }).players;
    if (MOVES.has(a) && ok.receipt?.status !== 'rejected') { await keep(roomId, room); announce(roomId, room); }
    else if (a === 'ping') announce(roomId, room);
    return { ok, v: room.v };
  }
  function receive(raw, source = null) {
    const post = source?.post ?? local;
    let frame; try { frame = JSON.parse(raw); } catch { return; }
    if (!Number.isSafeInteger(frame?.n)) return;
    // One request at a time: storing is asynchronous and must not let another one overtake it.
    return enqueue(async () => {
      let result;
      try { result = await answer(frame, source); }
      catch (error) { result = { err: error instanceof RoomError ? error.code : 'INTERNAL_ERROR' }; }
      post(JSON.stringify({ n: frame.n, ...result }));
    });
  }
  return { receive, nudge() { for (const room of rooms.values()) room.link.nudge(); } };
}
