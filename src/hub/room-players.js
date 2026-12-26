/** What a game may know about the people in its room, whatever carries the room.
 *   players.list()       -> [{ id, displayName, host, status: 'online' | 'offline' }]
 *   players.get(id)      -> one of them, or null
 *   players.watch(fn)    -> calls fn(list) now and after each change; returns a stop function
 * These are facts about the room, never about the game: no rule may depend on them. */
export function createPlayers() {
  let known = [], shown = [], hostAway = false;
  const watchers = new Set();
  function refresh() {
    const next = known.map(p => Object.freeze({ ...p, status: p.host && hostAway ? 'offline' : p.status }));
    if (JSON.stringify(next) === JSON.stringify(shown)) return;
    shown = Object.freeze(next);
    for (const fn of [...watchers]) { try { fn(shown); } catch { /* a view must not stop the room */ } }
  }
  return {
    update(list) { if (Array.isArray(list)) { known = list; refresh(); } },
    // With the host gone nobody reports any more; at least this much is certain.
    hostAway(value) { hostAway = value; refresh(); },
    api: Object.freeze({
      list: () => shown, get: id => shown.find(p => p.id === id) ?? null,
      watch(fn) { watchers.add(fn); if (shown.length) fn(shown); return () => { watchers.delete(fn); }; }
    })
  };
}
