/** Message relay for GameHub rooms. It knows no rules: it lets the browsers of one room find
 * each other and keeps the host's latest save, so that another player of the same room can
 * go on as host. It never opens that save. One Durable Object per room.
 *
 * Host   -> "!claim <key>" once, then "<guest> <text>" to one guest, "!end" to close the room,
 *           "!save <seat digests> <data>" after a change, "!give <seat digest>" to name a successor.
 * Heir   -> "!take <seat token> <new key>": allowed for a named successor at once, and for any
 *           seat of the save when the host is gone. The old key is worthless from then on.
 * Relay  -> host:  "!claimed", "!state <data>" after a take, "<guest> <text>", "-<guest>" when a guest leaves.
 * Guest  -> any text goes to the host.   Relay -> guest: "!host-on", "!host-off", or the host's text.
 */
const PATH = /^\/v1\/rooms\/([A-Za-z0-9_-]{22})$/, KEY = /^!claim [A-Za-z0-9_-]{43}$/, TAKE = /^!take ([A-Za-z0-9_-]{43}) ([A-Za-z0-9_-]{43})$/, SAVE = /^!save ([0-9a-f]{64}(?:,[0-9a-f]{64}){0,7}) /, GIVE = /^!give ([0-9a-f]{64})$/;
const REPLACED = 4001, REFUSED = 4003, CLOSED = 4004, MOVED = 4005, DENIED = 4006;
// A host says "ping" every 10 seconds; a phone that lost its network never says goodbye.
const HOST_SILENT_MS = 30000, HOST_LEFT_MS = 5000, HEIR_MS = 30000;
const MAX_GUESTS = 16, MAX_GUEST_TEXT = 16384, KEEP_MS = 30 * 24 * 60 * 60 * 1000;

export function originAllowed(origin, list) {
  let url; try { url = new URL(origin); } catch { return false; }
  return String(list ?? '').split(',').map(x => x.trim()).filter(Boolean).some(rule => {
    if (!rule.includes('*')) return rule === url.origin;
    const [head, tail] = rule.split('*');
    const middle = url.origin.slice(head.length, url.origin.length - tail.length);
    return url.origin.startsWith(head) && url.origin.endsWith(tail) && /^[a-z0-9-]+$/.test(middle);
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), room = PATH.exec(url.pathname)?.[1];
    if (url.pathname === '/') return new Response('GameHub relay is running.\n');
    if (!room || !['host', 'guest'].includes(url.searchParams.get('as'))) return new Response('Not found\n', { status: 404 });
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('WebSocket only\n', { status: 426 });
    if (!originAllowed(request.headers.get('Origin'), env.ALLOWED_ORIGINS)) return new Response('Origin not allowed\n', { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(request);
  }
};

const send = (socket, text) => { try { socket.send(text); return true; } catch { return false; } };
const shut = (socket, code, reason) => { try { socket.close(code, reason); } catch { /* already closing */ } };
const digest = async text => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), b => b.toString(16).padStart(2, '0')).join('');

export class Room {
  constructor(ctx) {
    this.ctx = ctx;
    // Answered without waking the room, so an idle lobby costs nothing.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  // The one connection that has proved it holds this room's key.
  host() { return this.ctx.getWebSockets('host').find(ws => ws.deserializeAttachment()?.host === true && ws.readyState === 1); }
  guests() { return this.ctx.getWebSockets('guest'); }
  // Gone means: said goodbye a moment ago (a reload is quicker), or silent for too long.
  hostGone(left) {
    const host = this.host();
    if (!host) return !left || Date.now() - left >= HOST_LEFT_MS;
    const heard = Math.max(host.deserializeAttachment().at ?? 0, +(this.ctx.getWebSocketAutoResponseTimestamp(host) ?? 0));
    return Date.now() - heard > HOST_SILENT_MS;
  }

  async fetch(request) {
    const as = new URL(request.url).searchParams.get('as'), pair = new WebSocketPair(), [client, socket] = [pair[0], pair[1]];
    const closed = await this.ctx.storage.get('closed') === true, full = as === 'guest' && this.guests().length >= MAX_GUESTS;
    const id = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(16).padStart(2, '0')).join('');
    this.ctx.acceptWebSocket(socket, as === 'host' ? ['host'] : ['guest', 'g:' + id]);
    socket.serializeAttachment(as === 'host' ? { host: false } : { id });
    if (closed) shut(socket, CLOSED, 'room closed');
    else if (full) shut(socket, REFUSED, 'room full');
    else if (as === 'guest') send(socket, this.host() ? '!host-on' : '!host-off');
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(socket, message) {
    if (typeof message !== 'string') return shut(socket, REFUSED, 'text only');
    const who = socket.deserializeAttachment();
    if (who.id) {
      if (message.length > MAX_GUEST_TEXT) return shut(socket, REFUSED, 'too long');
      const host = this.host(); if (host) send(host, who.id + ' ' + message);
      return;
    }
    if (!who.host) return message.startsWith('!take ') ? this.take(socket, message) : this.claim(socket, message);
    if (message === '!end') return this.end();
    if (message.startsWith('!save ')) return this.save(message);
    if (message.startsWith('!give ')) { const heir = GIVE.exec(message)?.[1]; if (heir) await this.ctx.storage.put('heir', { seat: heir, until: Date.now() + HEIR_MS }); return; }
    const cut = message.indexOf(' '), guest = cut > 0 && this.ctx.getWebSockets('g:' + message.slice(0, cut))[0];
    if (guest) send(guest, message.slice(cut + 1));
  }
  async claim(socket, message) {
    if (!KEY.test(message)) return shut(socket, REFUSED, 'no key');
    // The first host of a room sets its key; only the same key may take the room again.
    const key = await digest(message), known = await this.ctx.storage.get('key');
    if (known && known !== key) return shut(socket, MOVED, 'another host now');
    if (!known) await this.ctx.storage.put('key', key);
    await this.enthrone(socket, REPLACED);
  }
  async save(message) {
    const seats = SAVE.exec(message); if (!seats) return;
    // A save that does not fit must not leave an older one behind: that would turn back the game.
    try { await this.ctx.storage.put('save', { seats: seats[1].split(','), data: message.slice(seats[0].length) }); }
    catch { await this.ctx.storage.delete('save'); }
  }
  async take(socket, message) {
    const parts = TAKE.exec(message); if (!parts) return shut(socket, REFUSED, 'no key');
    const [seat, key] = [await digest(parts[1]), await digest('!claim ' + parts[2])];
    const [save, known, heir, left] = [await this.ctx.storage.get('save'), await this.ctx.storage.get('key'), await this.ctx.storage.get('heir'), await this.ctx.storage.get('left')];
    const named = heir?.seat === seat && heir.until > Date.now();
    // The same key again: the answer to the first take was lost on the way.
    if (!save?.seats.includes(seat) || !(known === key || named || this.hostGone(left))) return shut(socket, DENIED, 'host is here');
    await this.ctx.storage.put('key', key); await this.ctx.storage.delete('heir');
    await this.enthrone(socket, MOVED, save.data);
  }
  async enthrone(socket, farewell, state) {
    await this.ctx.storage.setAlarm(Date.now() + KEEP_MS);
    for (const old of this.ctx.getWebSockets('host')) if (old !== socket && old.deserializeAttachment()?.host) { old.serializeAttachment({ host: false }); shut(old, farewell, 'opened elsewhere'); }
    socket.serializeAttachment({ host: true, at: Date.now() });
    send(socket, '!claimed'); if (state !== undefined) send(socket, '!state ' + state);
    for (const guest of this.guests()) send(guest, '!host-on');
  }
  async end() {
    await this.ctx.storage.put('closed', true); await this.ctx.storage.delete('save');
    for (const ws of this.ctx.getWebSockets()) shut(ws, CLOSED, 'room closed');
  }
  async webSocketClose(socket, code) {
    const who = socket.deserializeAttachment();
    socket.serializeAttachment(who?.id ? who : { host: false });
    if (who?.id) { const host = this.host(); if (host) send(host, '-' + who.id); }
    else if (who?.host && !this.host()) { for (const guest of this.guests()) send(guest, '!host-off'); await this.ctx.storage.put('left', Date.now()); }
    shut(socket, code >= 1000 && code < 5000 && ![1005, 1006, 1015].includes(code) ? code : 1000, 'bye');
  }
  async webSocketError(socket) { return this.webSocketClose(socket, 1011); }
  // A room nobody has hosted for a month is forgotten.
  async alarm() {
    if (this.host()) await this.ctx.storage.setAlarm(Date.now() + KEEP_MS); else await this.ctx.storage.deleteAll();
  }
}
