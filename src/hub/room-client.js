const defaultBase = new URL('../api/', import.meta.url);
export class RoomClientError extends Error {
  constructor(code) { super(code); this.code = code; }
}
export function createRoomClient({ baseUrl = defaultBase, fetchImpl = fetch } = {}) {
  async function request(path, data, signal) {
    const response = await fetchImpl(new URL(path, baseUrl), {
      ...(data === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
      cache: 'no-store', signal
    });
    const json = await response.json().catch(() => null);
    if (!response.ok || !json) throw new RoomClientError(json?.error ?? 'SERVICE_UNAVAILABLE');
    return json;
  }
  return {
    capabilities: signal => request('capabilities', undefined, signal),
    ...Object.fromEntries(['create', 'join', 'resume', 'leave', 'start', 'restart', 'game', 'command', 'ping', 'transfer', 'takeover'].map(action =>
      [action, (data, signal) => request('rooms/' + action, data, signal)]))
  };
}
const keyFor = roomId => 'gamehub:seat:' + roomId;
export function getSeat(roomId) {
  try { return sessionStorage.getItem(keyFor(roomId)); } catch { return null; }
}
export function saveSeat(roomId, seatToken) {
  sessionStorage.setItem(keyFor(roomId), seatToken);
}
export function clearSeat(roomId) {
  try { sessionStorage.removeItem(keyFor(roomId)); } catch { /* no session storage */ }
}
export function invitationUrl(roomId, inviteSecret, href = location.href) {
  const url = new URL(href);
  url.hash = '/room/' + roomId + '.' + inviteSecret;
  return url.href;
}

/** Bridge from an authenticated server session to the existing release loader.
 * Local lobby receipts deliberately have no gameVersion, so no runtime is fetched.
 * The eventual game mount/dispose contract belongs to P0/P1, not this lobby.
 */
export async function prepareRoomRuntime({ client, roomId, seatToken, signal, importLoader = () => import('./room-runtime.js') }) {
  signal?.throwIfAborted();
  const result = await client.resume({ roomId, seatToken }, signal);
  signal?.throwIfAborted();
  const receipt = result?.receipt;
  if (receipt?.status !== 'joined' || receipt.roomId !== roomId) throw new RoomClientError('UNAUTHORIZED');
  if (receipt.gameVersion === null && result.snapshot?.playable === false) return null;
  const { createRoomRuntimeLoader } = await importLoader();
  signal?.throwIfAborted();
  const enter = createRoomRuntimeLoader({ joinRoom: async () => receipt });
  return enter({ roomId }, { signal });
}
