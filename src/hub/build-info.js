/** Which published build this page runs. scripts/build.mjs writes it into index.html and puts
 * the same id behind every script and style address, so one page never mixes two builds. */
export function readBuild(document = globalThis.document) {
  const [id, number] = (document?.querySelector('meta[name=build]')?.content ?? '').split(' ');
  return { id: id || null, number: number || null };
}
/** The game's own version, then the number of the published site: 0.1.0.8 */
export const versionLabel = (version, build = readBuild()) => build.number ? version + '.' + build.number : version;

const KEY = 'gamehub:build';
/** A browser may keep the first page for ten minutes after a new one is published. When the
 * site has moved on, load it again: once for each build, never in the middle of a visit to a room. */
export function keepFresh({ build = readBuild(), document = globalThis.document, storage = globalThis.sessionStorage, inRoom = () => false,
  reload = () => location.reload(), get = () => fetch(new URL('../build.json', import.meta.url), { cache: 'no-store' }) } = {}) {
  if (!build.id) return Promise.resolve(false);
  const check = async () => {
    try {
      const response = await get();
      if (!response.ok) return false;
      const { id } = await response.json();
      if (typeof id !== 'string' || id === build.id || storage.getItem(KEY) === id) return false;
      storage.setItem(KEY, id);
      reload();
      return true;
    } catch { return false; /* offline, or no storage to remember the one reload */ }
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !inRoom()) check(); });
  return check();
}
