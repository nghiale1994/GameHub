/** One WebSocket to the relay that keeps itself open. Used by the host's worker and by guests. */
export const LINK_END = Object.freeze({ REPLACED: 4001, REFUSED: 4003, CLOSED: 4004, MOVED: 4005, DENIED: 4006 });
export function createRelayLink({ relay, roomId, as, hello = null, onText, onState = () => {}, WebSocketImpl = globalThis.WebSocket,
  schedule = (fn, ms) => setTimeout(fn, ms), cancel = id => clearTimeout(id), now = Date.now }) {
  // The host is heard from often, so that the others soon learn when it is gone.
  const every = as === 'host' ? 10000 : 20000, silence = every * 2 + 10000;
  const url = relay + '/v1/rooms/' + roomId + '?as=' + as;
  let socket = null, ended = false, attempt = 0, retry = null, beat = null, seen = 0;
  const live = ws => ws === socket && !ended;
  function lost(ws, code) {
    if (!live(ws)) return;
    socket = null; cancel(beat);
    if (Object.values(LINK_END).includes(code)) { ended = true; onState('ended', code); return; }
    onState('down');
    if (ended) return;
    retry = schedule(connect, Math.min(15000, 500 * 2 ** attempt++));
  }
  function connect() {
    cancel(retry);
    let ws; try { ws = new WebSocketImpl(url); } catch { return; }
    socket = ws; seen = now();
    ws.onopen = () => { if (!live(ws)) return ws.close(); attempt = 0; seen = now(); const first = typeof hello === 'function' ? hello() : hello; if (first) ws.send(first); onState('up'); };
    ws.onmessage = event => { if (!live(ws)) return; seen = now(); if (typeof event.data === 'string' && event.data !== 'pong') onText(event.data); };
    ws.onclose = event => lost(ws, event.code);
    ws.onerror = () => {};
    // The relay answers this itself. Silence means the network has gone although no close arrived.
    const tick = () => {
      if (!live(ws)) return;
      if (now() - seen > silence) { lost(ws, 1006); try { ws.close(); } catch { /* already gone */ } return; }
      if (ws.readyState === 1) ws.send('ping');
      beat = schedule(tick, every);
    };
    beat = schedule(tick, every);
  }
  connect();
  return {
    send(text) { if (socket?.readyState !== 1) return false; socket.send(text); return true; },
    // The browser says the network or the page is back: do not wait for the next attempt.
    nudge() {
      if (ended) return;
      // After sleep the old connection can look open for a while; it was silent too long to trust.
      if (socket && now() - seen > 30000) { const old = socket; lost(old, 1006); try { old.close(); } catch { /* already gone */ } }
      if (!socket && !ended) { attempt = 0; connect(); }
    },
    close() { if (ended) return; ended = true; cancel(retry); cancel(beat); socket?.close(); socket = null; }
  };
}
