import { readFile } from 'node:fs/promises';
import { createRoomService } from './room-service.mjs';
import { lobbyPolicies } from './lobby-policies.mjs';
import { validateCatalog, validateReleaseManifest } from '../src/hub/contracts.js';
import { waterlineRelease } from '../packages/games/waterline/authority.js';

import { dotwRelease, dotwSoloRelease } from '../packages/games/dotw/company-release.node.js';
export const productReleases=Object.freeze([waterlineRelease,dotwRelease,dotwSoloRelease]);
export async function createProductRoomService(options={}){
  const catalog=validateCatalog(JSON.parse(await readFile(new URL('../src/catalog/games.json',import.meta.url),'utf8')));
  const manifest=validateReleaseManifest(JSON.parse(await readFile(new URL('../src/runtime/releases.json',import.meta.url),'utf8')));
  for(const release of productReleases)if(!manifest.releases.some(r=>r.gameId===release.gameId&&r.version===release.version))throw new Error('Server release missing matching browser release');
  for(const game of catalog.games)for(const mode of game.modes)if(mode.availability==='available'&&!productReleases.some(r=>r.gameId===game.id&&r.modeId===mode.id))throw new Error('Available mode has no game authority');
  return createRoomService({catalog,policies:lobbyPolicies,releases:productReleases,...options});
}
