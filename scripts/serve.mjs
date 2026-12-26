import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectionFile, dist, outputs } from './build.mjs';
import { createProductRoomService } from '../server/game-releases.mjs';
import { handleRoomApi } from '../server/room-api.mjs';

const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const routes = new Map([['/', 'index.html'], ...outputs.filter(file => file !== '.nojekyll').map(file => [`/${file}`, file])]);

export function createPreviewServer({ base = '', roomService = null } = {}) {
  if (base && !/^\/[a-zA-Z0-9_-]+$/.test(base)) throw new Error('BASE_PATH must be a single path segment');
  return createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const route = pathname.startsWith(base + '/') ? pathname.slice(base.length) : '';
    if (await handleRoomApi(req, res, route, roomService)) return;
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    const file = routes.get(route);
    if (!file) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Không tìm thấy trang.'); }
    try {
      // With rooms on this server the pages must use it, even when the build names a relay.
      const bytes = roomService && file === 'hub/connection.json' ? Buffer.from(connectionFile(null)) : await readFile(join(dist, file));
      res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': bytes.length, 'X-Content-Type-Options': 'nosniff' });
      res.end(req.method === 'HEAD' ? undefined : bytes);
    } catch { res.writeHead(500); res.end('Build the site first.'); }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const base = process.env.BASE_PATH ?? '';
  const port = Number(process.env.PORT ?? 4173);
  const roomService = process.argv.includes('--rooms') ? await createProductRoomService() : null;
  createPreviewServer({ base, roomService }).listen(port, '127.0.0.1', () => console.log(`Local product site: http://127.0.0.1:${port}${base}/`));
}
