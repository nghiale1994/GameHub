import { RoomClientError } from './room-client.js';
const ACTIONS = ['join', 'resume', 'leave', 'start', 'restart', 'game', 'command', 'ping'];
const FRESH = 15000;

/** Room requests over a two-way channel, with the same methods as the HTTP client.
 * Every request may be repeated safely, so what was not answered is sent again when the
 * channel returns. The host announces each change of a room, so a page asking twice a
 * second is answered here and only a real change travels. */
export function createRoomChannel({ post, ready = () => true, reason = () => 'HOST_OFFLINE', patience = 15000, onSilent = () => {}, onGive = () => {},
  schedule = (fn, ms) => setTimeout(fn, ms), cancel = id => clearTimeout(id), now = Date.now }) {
  let serial = 0, failed = null;
  const waiting = new Map(), versions = new Map(), answers = new Map();
  function settle(n, finish) {
    const item = waiting.get(n); if (!item) return;
    waiting.delete(n); cancel(item.timer); item.signal?.removeEventListener('abort', item.abort); finish(item);
  }
  function request(a, d, signal) {
    if (failed) return Promise.reject(new RoomClientError(failed));
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(signal.reason);
      const n = ++serial, item = { frame: JSON.stringify({ n, a, d }), resolve, reject, signal };
      item.abort = () => settle(n, i => i.reject(signal.reason));
      item.timer = schedule(() => { settle(n, i => i.reject(new RoomClientError(reason()))); if (ready()) onSilent(); }, patience);
      signal?.addEventListener('abort', item.abort, { once: true });
      waiting.set(n, item);
      if (ready()) post(item.frame);
    });
  }
  function remembered(a, d) {
    const known = answers.get(a + d.roomId + d.seatToken);
    if (!known || !ready() || known.v !== versions.get(d.roomId) || now() - known.at > FRESH) return null;
    if (a === 'resume') return structuredClone(known.body);
    const after = d.afterRevision ?? 0;
    if (after >= known.body.view.revision) return { ...structuredClone({ ...known.body, events: [] }), pings: [] };
    return after === known.after ? { ...structuredClone(known.body), pings: [] } : null;
  }
  async function read(a, d, signal) {
    const known = remembered(a, d); if (known) return known;
    const { body, v } = await request(a, d, signal);
    versions.set(d.roomId, v);
    answers.set(a + d.roomId + d.seatToken, { body: structuredClone(body), v, at: now(), after: d.afterRevision ?? 0 });
    return body;
  }
  const call = async (a, d, signal) => (await request(a, d, signal)).body;
  return {
    receive(text) {
      let m; try { m = JSON.parse(text); } catch { return; }
      if (m?.r && m.give) return onGive();
      if (m?.r && m.v !== undefined) { versions.set(m.r, m.v); return; }
      if (!Number.isSafeInteger(m?.n)) return;
      settle(m.n, item => m.err ? item.reject(new RoomClientError(m.err)) : item.resolve({ body: m.ok, v: m.v }));
    },
    // The other side may have moved on while the channel was down: trust nothing kept from before.
    resend() { answers.clear(); for (const item of waiting.values()) post(item.frame); },
    fail(code) { failed = code; for (const n of [...waiting.keys()]) settle(n, item => item.reject(new RoomClientError(code))); },
    client: Object.freeze({
      capabilities: signal => call('capabilities', {}, signal), create: (d, signal) => call('create', d, signal),
      transfer: (d, signal) => call('transfer', d, signal), adopt: (d, signal) => call('adopt', d, signal),
      ...Object.fromEntries(ACTIONS.map(a => [a, a === 'game' || a === 'resume' ? (d, signal) => read(a, d, signal) : (d, signal) => call(a, d, signal)]))
    })
  };
}
