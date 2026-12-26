import { GAME_ID, RELEASE_VERSION, validateReleaseManifest } from './contracts.js';

const defaultBase = new URL('../', import.meta.url);
// The build id behind this file's own address; empty in the source tree.
const stamp = new URL(import.meta.url).search;
const roomIdPattern = /^[A-Za-z0-9_-]{1,128}$/;

function joinedReceipt(receipt, requestedRoomId) {
  if (!receipt || receipt.status !== 'joined' || receipt.roomId !== requestedRoomId || typeof receipt.gameId !== 'string' || !GAME_ID.test(receipt.gameId) || typeof receipt.gameVersion !== 'string' || !RELEASE_VERSION.test(receipt.gameVersion) || typeof receipt.sessionId !== 'string' || !receipt.sessionId) throw new Error('Room join not confirmed');
  return receipt;
}

/** Generic runtime boundary. joinRoom must call the authenticated room service.
 * Never treat URL parameters, local storage or a client-supplied receipt as authorization.
 * No game code is imported until the join succeeds and its exact release is resolved.
 * This is a client loading gate, not a server access-control boundary.
 */
export function createRoomRuntimeLoader({
  joinRoom,
  baseUrl = defaultBase,
  fetchManifest = async url => {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Runtime manifest unavailable');
    return response.json();
  },
  importModule = url => import(url.href)
}) {
  if (typeof joinRoom !== 'function') throw new Error('Room service adapter required');
  const base = new URL(baseUrl);
  if (!base.pathname.endsWith('/')) throw new Error('Runtime base must end in /');
  return async function enterRoom(invitation, { signal } = {}) {
    if (!invitation || typeof invitation.roomId !== 'string' || !roomIdPattern.test(invitation.roomId)) throw new Error('Invalid room invitation');
    signal?.throwIfAborted();
    const receipt = joinedReceipt(await joinRoom(invitation, { signal }), invitation.roomId);
    signal?.throwIfAborted();
    const manifest = validateReleaseManifest(await fetchManifest(new URL('runtime/releases.json' + stamp, base)));
    signal?.throwIfAborted();
    const release = manifest.releases.find(item => item.gameId === receipt.gameId && item.version === receipt.gameVersion);
    if (!release) throw new Error('Room game version is unavailable');
    const runtime = await importModule(new URL(release.entry + stamp, base));
    signal?.throwIfAborted();
    if (typeof runtime.mount !== 'function') throw new Error('Invalid game runtime: mount missing');
    return { receipt, runtime };
  };
}
