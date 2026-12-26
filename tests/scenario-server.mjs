import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createPreviewServer } from '../scripts/serve.mjs';
import { createRoomService } from '../server/room-service.mjs';
import { lobbyPolicies } from '../server/lobby-policies.mjs';
import { scenarioGame, scenarioPolicy, scenarioRelease, scenarioManifest, scenarioEntry } from './fixtures/signal-grid/scenario.mjs';

/** Explicit dev-only allowlist. Nothing here is copied to src/ or dist/. */
export async function createScenarioServer({ base = '', release = scenarioRelease } = {}) {
  const catalog = JSON.parse(await readFile(new URL('../src/catalog/games.json', import.meta.url), 'utf8'));
  catalog.games = catalog.games.filter(game => game.status !== 'available');
  catalog.games.push(scenarioGame);
  const roomService = createRoomService({ catalog, policies: [...lobbyPolicies.filter(p=>catalog.games.some(g=>g.id===p.gameId)), scenarioPolicy], releases: [release] });
  const server = createPreviewServer({ base, roomService });
  const staticHandler = server.listeners('request')[0];
  const fixtureFiles = new Map([
    [base + '/catalog/games.json', { type: 'application/json; charset=utf-8', body: JSON.stringify(catalog) }],
    [base + '/runtime/releases.json', { type: 'application/json; charset=utf-8', body: JSON.stringify(scenarioManifest) }],
    [base + '/' + scenarioEntry, { type: 'text/javascript; charset=utf-8', body: await readFile(new URL('./fixtures/signal-grid/entry.js', import.meta.url)) }]
  ]);
  server.removeListener('request', staticHandler);
  server.on('request', (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const file = fixtureFiles.get(path);
    if (file && ['GET','HEAD'].includes(req.method)) {
      res.writeHead(200, { 'Content-Type': file.type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      return res.end(req.method === 'HEAD' ? undefined : file.body);
    }
    return staticHandler(req, res);
  });
  return server;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT ?? 4174);
  const server = await createScenarioServer();
  server.listen(port, '127.0.0.1', () => console.log('Local Multiplayer Lab: http://127.0.0.1:' + port + '/'));
}
