// Runs only in the published site, in the browser of the person who opens a room.
// Its own thread: working out a turn never makes the board stutter.
import { randomToken, sha256, toHex } from '../packages/engine/sha256.js';
import { createReferenceRandomIndex, createReferenceSeed } from '../packages/engine/reference-rng.js';
import { waterlineRelease } from '../packages/games/waterline/authority.js';
import { createDotwRelease, createDotwSolo, DOTW_VERSION } from '../packages/games/dotw/company-release.js';
import { createRoomServiceWith } from './room-service.js';
import { lobbyPolicies } from './lobby-policies.js';
import { createRoomHost } from './room-host.js';
import { createRoomStore } from './room-store.js';

const read = async path => {
  const response = await fetch(new URL('../' + path + new URL(import.meta.url).search, import.meta.url));
  if (!response.ok) throw new Error('Missing ' + path);
  return response.json();
};
// Two tabs must never run the same room. The lock ends by itself with this worker.
// A new host waits a moment for the old one in another tab; the relay has already shut that one out.
const lock = (roomId, wait = false) => navigator.locks ? new Promise(resolve => {
  navigator.locks.request('gamehub-host-' + roomId, wait ? { signal: AbortSignal.timeout(5000) } : { ifAvailable: true }, held => held ? new Promise(release => resolve(release)) : resolve(null)).catch(() => resolve(null));
}) : async () => {};
async function boot() {
  const pack = 'games/dotw/' + DOTW_VERSION + '/';
  const [catalog, { relay }, assets, cards] = await Promise.all([read('catalog/games.json'), read('hub/connection.json'), read(pack + 'asset-pack.json'), read(pack + 'card-art-pack.json')]);
  const createRoomService = createRoomServiceWith({ randomToken, sha256, toHex, createSeed: createReferenceSeed, createRandomIndex: createReferenceRandomIndex });
  const service = createRoomService({ catalog, policies: lobbyPolicies, presence: 'connections', releases: [waterlineRelease, createDotwRelease(assets, cards), createDotwSolo(assets, cards)] });
  return createRoomHost({ service, store: createRoomStore(), relay, newKey: () => randomToken(32), lock, local: text => postMessage(text) });
}
const ready = boot();
ready.catch(() => postMessage(JSON.stringify({ fatal: true })));
onmessage = event => { ready.then(host => event.data === 'nudge' ? host.nudge() : host.receive(event.data), () => {}); };
