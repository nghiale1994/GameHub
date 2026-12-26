/** Saved rooms in this browser, one record each, newest twenty kept. */
const KEEP = 20;
export function createRoomStore(factory = globalThis.indexedDB) {
  let opening = null;
  const done = request => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  function database() {
    return opening ??= new Promise((resolve, reject) => {
      const request = factory.open('gamehub-rooms', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('rooms', { keyPath: 'roomId' });
      request.onsuccess = () => resolve(request.result); request.onerror = () => { opening = null; reject(request.error); };
    });
  }
  const rooms = async mode => (await database()).transaction('rooms', mode).objectStore('rooms');
  const finished = transaction => new Promise((resolve, reject) => { transaction.oncomplete = resolve; transaction.onerror = transaction.onabort = () => reject(transaction.error); });
  let trimmed = false;
  return {
    get: async roomId => done((await rooms('readonly')).get(roomId)),
    async put(record) {
      const store = await rooms('readwrite'), end = finished(store.transaction);
      store.put(record); await end;
      if (trimmed) return; trimmed = true;
      const all = await done((await rooms('readonly')).getAll());
      for (const old of all.sort((a, b) => b.at - a.at).slice(KEEP)) await done((await rooms('readwrite')).delete(old.roomId));
    },
    // With a key: only the record written under it. Two tabs of one browser may pass a room on.
    async delete(roomId, key) {
      if (key !== undefined && (await done((await rooms('readonly')).get(roomId)))?.key !== key) return;
      await done((await rooms('readwrite')).delete(roomId));
    }
  };
}
