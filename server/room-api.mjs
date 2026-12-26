import { RoomError } from './room-service.mjs';
const actions = new Set(['create', 'join', 'resume', 'leave', 'start', 'restart', 'game', 'command', 'ping', 'transfer', 'takeover']);
function json(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(payload));
}
export async function handleRoomApi(req, res, route, service) {
  if (!service || !route.startsWith('/api/')) return false;
  if (route === '/api/capabilities' && req.method === 'GET') {
    json(res, 200, service.capabilities()); return true;
  }
  const action = route.match(/^\/api\/rooms\/([a-z]+)$/)?.[1];
  if (!actions.has(action)) { json(res, 404, { error: 'NOT_FOUND' }); return true; }
  if (req.method !== 'POST') { json(res, 405, { error: 'METHOD_NOT_ALLOWED' }); return true; }
  // Local same-origin browser requests only; no CORS or credentialed cross-origin API.
  const origin = req.headers.origin;
  if (origin && origin !== `http://${req.headers.host}`) {
    json(res, 403, { error: 'ORIGIN_DENIED' }); return true;
  }
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) {
    json(res, 415, { error: 'INVALID_CONTENT_TYPE' }); return true;
  }
  try {
    const chunks = []; let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 8192) { json(res, 413, { error: 'BODY_TOO_LARGE' }); return true; }
      chunks.push(chunk);
    }
    const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new RoomError('INVALID_BODY');
    json(res, 200, service[action](payload));
  } catch (error) {
    json(res, error instanceof RoomError ? error.status : error instanceof SyntaxError ? 400 : 500,
      { error: error instanceof RoomError ? error.code : error instanceof SyntaxError ? 'INVALID_BODY' : 'INTERNAL_ERROR' });
  }
  return true;
}
