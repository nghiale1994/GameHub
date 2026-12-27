import { getSeat } from './room-client.js';
import { createRoomChannel } from './room-channel.js';
import { createRelayLink, LINK_END } from './relay-link.js';
import { randomSeatToken } from './seat-token.js';

const KEY = 'gamehub:rooms', KEEP = 20;
const REROUTE = new Set(['HOST_MOVED', 'HOST_CHANGED']);
// The room cannot be opened from here any more, or another player runs it by now.
const GONE = new Set(['ROOM_NOT_FOUND', 'SAVE_UNUSABLE', 'UNAUTHORIZED', 'HOST_MOVED']);
/** The published site has no server: whoever opens a room runs it in a worker of this
 * browser, everyone else reaches that worker through the relay. Same methods as the HTTP
 * client, plus what a page needs to return to a room after it was closed.
 * When the host is gone, any player may take over after `offerAfter`; if nobody does, the
 * first connected seat does so by itself after `takeAfter`. */
export function createHostedRooms({ relay, storage = globalThis.localStorage, seatOf = getSeat, openLink = createRelayLink,
  startWorker = () => new Worker(new URL('./host-worker.js', import.meta.url), { type: 'module' }),
  offerAfter = 8000, takeAfter = 45000, turn = 10000 }) {
  const watchers = new Set(), states = new Map(), guests = new Map(), joining = new Map(), tables = new Map(), clocks = new Map(), taking = new Map();
  let worker = null, home = null, memory = [];
  const show = (roomId, state) => { if (states.get(roomId) === state) return; states.set(roomId, state); for (const w of [...watchers]) if (w.roomId === roomId) w.notify(state); };
  function known() { try { const list = JSON.parse(storage.getItem(KEY)); if (Array.isArray(list)) return list; } catch { /* kept for this visit only */ } return memory; }
  const write = list => { memory = list.slice(0, KEEP); try { storage.setItem(KEY, JSON.stringify(memory)); } catch { /* only the way back is lost */ } };
  const remember = entry => write([entry, ...known().filter(x => x.roomId !== entry.roomId || x.seatToken !== entry.seatToken)]);
  const forget = (roomId, seatToken = seatOf(roomId)) => write(known().filter(x => x.roomId !== roomId || x.seatToken !== seatToken));
  const role = (roomId, seatToken, host) => write(known().map(x => x.roomId === roomId && x.seatToken === seatToken ? { ...x, host } : x));
  // This tab runs the room only with the host's own seat; a second tab here may join as a guest.
  const hosting = roomId => known().some(x => x.host && x.roomId === roomId && x.seatToken === seatOf(roomId));

  function local() {
    if (home) return home.client;
    worker = startWorker();
    const mine = home = createRoomChannel({ post: text => worker.postMessage(text), reason: () => 'SERVICE_UNAVAILABLE', patience: 60000 });
    const broken = () => { mine.fail('HOST_UNSUPPORTED'); if (home === mine) { worker.terminate(); worker = home = null; } };
    worker.onerror = broken;
    worker.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.fatal) broken();
      else if (message.s && message.state === 'moved') { role(message.s, seatOf(message.s), false); if (seatOf(message.s)) remote(message.s); }
      else if (message.s) show(message.s, { up: 'online', joining: 'connecting', down: 'host-cut', unsaved: 'unsaved', elsewhere: 'elsewhere', closed: 'closed' }[message.state]);
      else mine.receive(data);
    };
    return home.client;
  }
  function calm(roomId) { for (const timer of clocks.get(roomId) ?? []) clearTimeout(timer); clocks.delete(roomId); }
  function away(roomId) {
    show(roomId, 'host-away');
    if (clocks.has(roomId) || !seatOf(roomId)) return;
    // Seat order decides who goes first; the next one waits a little longer.
    const { players = [], me } = tables.get(roomId) ?? {}, order = players.filter(p => !p.host && (p.status === 'online' || p.id === me)).findIndex(p => p.id === me);
    clocks.set(roomId, [setTimeout(() => show(roomId, 'host-lost'), offerAfter),
      setTimeout(() => { takeover({ roomId, seatToken: seatOf(roomId) }).catch(() => {}); }, takeAfter + turn * (order < 0 ? 3 : order))]);
  }
  function remote(roomId) {
    let guest = guests.get(roomId);
    if (guest) return guest.channel.client;
    let up = false, host = false, silent = false;
    const present = () => { silent = false; calm(roomId); show(roomId, 'online'); };
    const channel = createRoomChannel({ post: text => link.send(text), ready: () => up && host, reason: () => up ? 'HOST_OFFLINE' : 'RELAY_OFFLINE',
      // Connected on paper, but not answering: the same to the people waiting.
      onSilent() { silent = true; away(roomId); },
      onGive() { const seatToken = seatOf(roomId); if (seatToken) takeover({ roomId, seatToken }).catch(() => {}); } });
    const link = openLink({ relay, roomId, as: 'guest',
      onState(state, code) {
        up = state === 'up'; host = false;
        if (state === 'ended') { channel.fail(code === LINK_END.CLOSED ? 'ROOM_NOT_FOUND' : 'RELAY_OFFLINE'); guests.delete(roomId); }
        if (!up) calm(roomId);
        show(roomId, state === 'ended' ? 'closed' : up ? 'connecting' : 'guest-cut');
      },
      onText(text) {
        if (text === '!host-on') { host = true; present(); channel.resend(); }
        else if (text === '!host-off') { host = false; away(roomId); }
        else { if (silent) present(); channel.receive(text); }
      } });
    guests.set(roomId, guest = { channel, link });
    return channel.client;
  }
  function takeover({ roomId, seatToken }, signal) {
    if (hosting(roomId)) return Promise.resolve({ status: 'host' });
    if (!taking.has(roomId)) taking.set(roomId, (async () => {
      const result = await local().adopt({ roomId, seatToken }, signal);
      if (!known().some(x => x.roomId === roomId && x.seatToken === seatToken)) remember({ roomId, seatToken, inviteSecret: '', gameId: '', name: '', host: true, at: Date.now() });
      role(roomId, seatToken, true); calm(roomId);
      const guest = guests.get(roomId); guests.delete(roomId); guest?.link.close(); guest?.channel.fail('HOST_CHANGED');
      show(roomId, 'online');
      return result;
    })().finally(() => taking.delete(roomId)));
    return taking.get(roomId);
  }
  const to = roomId => hosting(roomId) ? local() : remote(roomId);
  async function route(action, data, signal) {
    let result;
    try { result = await to(data.roomId)[action](data, signal); }
    catch (error) {
      if (!REROUTE.has(error.code)) throw error;
      // The room is run elsewhere now, or here. The seat is the same, so ask there.
      if (error.code === 'HOST_MOVED') role(data.roomId, data.seatToken, false);
      result = await to(data.roomId)[action](data, signal);
    }
    if (result.players) tables.set(data.roomId, { players: result.players, me: result.receipt?.sessionId ?? tables.get(data.roomId)?.me });
    return result;
  }
  const back = () => { worker?.postMessage('nudge'); for (const g of guests.values()) g.link.nudge(); };
  globalThis.addEventListener?.('online', back);
  globalThis.document?.addEventListener?.('visibilitychange', () => { if (!document.hidden) back(); });

  return Object.freeze({
    hosted: true, hosting,
    async capabilities(signal, roomId) {
      if (!roomId) return local().capabilities(signal);
      try { return await to(roomId).capabilities(signal); } catch (error) { if (!REROUTE.has(error.code)) throw error; return to(roomId).capabilities(signal); }
    },
    async create(data, signal) {
      const result = await local().create(data, signal);
      remember({ roomId: result.receipt.roomId, seatToken: result.seatToken, inviteSecret: result.inviteSecret, gameId: data.gameId, name: data.displayName.trim(), host: true, ...(data.capacity === 1 ? { solo: true } : {}), at: Date.now() });
      return result;
    },
    async join(data, signal) {
      // One secret per room until it works: asking again after a lost answer finds the same seat.
      if (!joining.has(data.roomId)) joining.set(data.roomId, randomSeatToken());
      const result = await remote(data.roomId).join({ ...data, seatToken: joining.get(data.roomId) }, signal);
      joining.delete(data.roomId);
      tables.set(data.roomId, { players: result.players, me: result.receipt.sessionId });
      remember({ roomId: data.roomId, seatToken: result.seatToken, inviteSecret: data.inviteSecret, gameId: result.receipt.gameId, name: data.displayName.trim(), host: false, at: Date.now() });
      return result;
    },
    ...Object.fromEntries(['resume', 'leave', 'start', 'restart', 'game', 'command', 'ping', 'transfer'].map(a => [a, (data, signal) => route(a, data, signal)])),
    /** Takes a line out of the saved list. Where this browser runs the room, the game is deleted and the
     * room closes for everyone; a guest only gives up the way back to the seat. */
    async remove({ roomId, seatToken, host }) {
      if (host) try {
        await local().leave({ roomId, seatToken });
        write(known().filter(x => x.roomId !== roomId));
      } catch (error) { if (!GONE.has(error.code)) throw error; }
      forget(roomId, seatToken);
    },
    takeover, forget, seats: roomId => known().filter(x => x.roomId === roomId), saved: gameId => known().filter(x => x.gameId === gameId),
    watch(roomId, notify, signal) {
      const w = { roomId, notify }; watchers.add(w);
      signal.addEventListener('abort', () => watchers.delete(w), { once: true });
      if (states.has(roomId)) notify(states.get(roomId));
    }
  });
}
