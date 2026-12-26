/** Runs relay/src/index.js on this computer, for tests and for rehearsing the published
 * site. Only the parts of the Cloudflare runtime that file uses are imitated here. */
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

function frame(opcode, payload) {
  const size = payload.length, head = size < 126 ? Buffer.from([0x80 | opcode, size]) : size < 65536 ? Buffer.from([0x80 | opcode, 126, size >> 8, size & 255]) : Buffer.alloc(10);
  if (size >= 65536) { head[0] = 0x80 | opcode; head[1] = 127; head.writeBigUInt64BE(BigInt(size), 2); }
  return Buffer.concat([head, payload]);
}
class Socket {
  readyState = 0; tags = []; attachment = null; tcp = null; early = [];
  serializeAttachment(value) { this.attachment = structuredClone(value); }
  deserializeAttachment() { return structuredClone(this.attachment); }
  write(opcode, payload) { const bytes = frame(opcode, payload); if (this.tcp) this.tcp.write(bytes); else this.early.push(bytes); }
  send(text) { if (this.readyState !== 1) throw new Error('Socket is not open'); this.write(1, Buffer.from(text)); }
  close(code = 1000, reason = '') {
    if (this.readyState > 1) return; this.readyState = 2;
    const body = Buffer.alloc(2 + Buffer.byteLength(reason)); body.writeUInt16BE(code); body.write(reason, 2); this.write(8, body);
  }
}
class Upgrade { constructor(body, init = {}) { this.body = body; this.status = init.status ?? 200; this.webSocket = init.webSocket ?? null; } }

export async function startLocalRelay({ port = 0, origins = 'http://127.0.0.1:*' } = {}) {
  const pairs = new Map(), sockets = new Set(), rooms = new Map();
  globalThis.WebSocketPair ??= class { constructor() { const server = new Socket(), client = { server }; this[0] = client; this[1] = server; } };
  globalThis.WebSocketRequestResponsePair ??= class { constructor(request, response) { Object.assign(this, { request, response }); } };
  const plain = globalThis.Response; // Only the 101 answer is special; everything else in this process keeps the real class.
  globalThis.Response = function (body, init) { return init?.status === 101 ? new Upgrade(body, init) : new plain(body, init); };
  const { default: worker, Room } = await import('../relay/src/index.js');
  function room(name) {
    if (rooms.has(name)) return rooms.get(name);
    const data = new Map(), ctx = { sockets: new Set(), auto: null,
      setWebSocketAutoResponse(pair) { this.auto = pair; },
      acceptWebSocket(ws, tags) { ws.readyState = 1; ws.tags = tags; ws.room = item; this.sockets.add(ws); },
      getWebSockets(tag) { return [...this.sockets].filter(ws => !tag || ws.tags.includes(tag)); },
      storage: { get: async key => data.get(key), put: async (key, value) => { data.set(key, value); }, setAlarm: async () => {}, delete: async key => data.delete(key), deleteAll: async () => data.clear() },
      getWebSocketAutoResponseTimestamp: ws => ws.heard ?? null };
    const item = { ctx, object: new Room(ctx) }; rooms.set(name, item); return item;
  }
  // A port wildcard is only for this local copy; the published list names hosts.
  const allowed = origin => origins === 'http://127.0.0.1:*' ? /^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(origin ?? '') ? origin : '' : origins;
  const env = origin => ({ ALLOWED_ORIGINS: allowed(origin), ROOMS: { idFromName: name => name, get: name => ({ fetch: request => room(name).object.fetch(request) }) } });
  const ask = req => ({ url: 'http://relay' + req.url, headers: { get: name => req.headers[name.toLowerCase()] ?? null } });
  const server = createServer(async (req, res) => { const r = await worker.fetch(ask(req), env(req.headers.origin)); const body = await r.text(); res.writeHead(r.status); res.end(body); });
  server.on('upgrade', async (req, tcp) => {
    tcp.on('error', () => {});
    const r = await worker.fetch(ask(req), env(req.headers.origin));
    if (r.status !== 101) return tcp.end(`HTTP/1.1 ${r.status} Refused\r\nConnection: close\r\n\r\n`);
    const ws = r.webSocket.server, { ctx, object } = ws.room; sockets.add(tcp); let work = Promise.resolve(), left = false;
    const run = task => { work = work.then(task).catch(error => console.error('Relay fault', error)); };
    tcp.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
    ws.tcp = tcp; for (const bytes of ws.early) tcp.write(bytes);
    const leave = code => { if (left) return; left = true; ctx.sockets.delete(ws); ws.readyState = 3; sockets.delete(tcp); run(() => object.webSocketClose(ws, code)); };
    let data = Buffer.alloc(0), parts = [];
    tcp.on('data', chunk => {
      data = Buffer.concat([data, chunk]);
      for (;;) {
        if (data.length < 2) return;
        let size = data[1] & 127, at = 2;
        if (size === 126) { if (data.length < 4) return; size = data.readUInt16BE(2); at = 4; } else if (size === 127) { if (data.length < 10) return; size = Number(data.readBigUInt64BE(2)); at = 10; }
        if (data.length < at + 4 + size) return;
        const mask = data.subarray(at, at + 4), payload = Buffer.from(data.subarray(at + 4, at + 4 + size)), opcode = data[0] & 15, last = data[0] & 128;
        for (let i = 0; i < size; i++) payload[i] ^= mask[i & 3];
        data = data.subarray(at + 4 + size);
        if (opcode === 8) { const code = size >= 2 ? payload.readUInt16BE(0) : 1005; if (ws.readyState === 1) { ws.readyState = 2; tcp.write(frame(8, payload)); } leave(code); tcp.end(); return; }
        if (opcode === 9) { tcp.write(frame(10, payload)); continue; }
        if (opcode > 2) continue;
        parts.push(payload); if (!last) continue;
        const text = Buffer.concat(parts).toString('utf8'); parts = [];
        if (text === ctx.auto?.request) { ws.heard = new Date(); ws.send(ctx.auto.response); } else run(() => object.webSocketMessage(ws, text));
      }
    });
    tcp.on('close', () => leave(1006));
  });
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
  return { url: 'ws://127.0.0.1:' + server.address().port, rooms,
    // As if every connection broke at once; the pages must find their way back.
    drop() { for (const tcp of sockets) tcp.destroy(); },
    close: () => new Promise(resolve => { globalThis.Response = plain; for (const tcp of sockets) tcp.destroy(); server.close(resolve); server.closeAllConnections(); }) };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const relay = await startLocalRelay({ port: Number(process.env.RELAY_PORT ?? 8787) });
  console.log('Local relay: ' + relay.url);
}
