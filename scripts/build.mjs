import { createHash } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, posix, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateCatalog, validateReleaseManifest } from '../src/hub/contracts.js';
import { validateAssetPack } from '../src/runtime/asset-pack.js';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const dist = join(root, 'dist');
const catalog = validateCatalog(JSON.parse(await readFile(join(root, 'src/catalog/games.json'), 'utf8')));
const runtime = validateReleaseManifest(JSON.parse(await readFile(join(root, 'src/runtime/releases.json'), 'utf8')));
for (const release of runtime.releases) {
  if (!catalog.games.some(game => game.id === release.gameId && game.status === 'available')) throw new Error(`Release has no available game metadata: ${release.gameId}`);
}
for (const game of catalog.games) {
  if (game.status === 'available' && !runtime.releases.some(release => release.gameId === game.id)) throw new Error(`Available game has no runtime release: ${game.id}`);
}
const pictures = catalog.games.flatMap(game => game.media ? [game.media.cover, ...game.media.shots.flatMap(shot => [shot, shot.thumb])] : []);
for (const { file, sha256 } of pictures) if (createHash('sha256').update(await readFile(join(root, 'src/catalog', file))).digest('hex') !== sha256) throw new Error('Catalog picture hash mismatch: ' + file);
// The host's browser runs the rules, so the site carries exactly the package files that
// hub/host-worker.js reaches, and nothing else from packages/.
async function packageFiles() {
  const found = new Set(), read = async (file, code) => {
    for (const [, path] of code.matchAll(/^\s*(?:import|export)\b[^'";]*?from\s*'(\.[^']+)'/gm)) {
      const name = posix.join(posix.dirname(file), path);
      if (!name.startsWith('packages/') || found.has(name)) continue;
      if (name.includes('.node.')) throw new Error('Node-only file in the browser host: ' + name);
      found.add(name);
      if (name.endsWith('.js')) await read(name, await readFile(join(root, name), 'utf8'));
    }
  };
  await read('hub/host-worker.js', await readFile(join(root, 'src/hub/host-worker.js'), 'utf8'));
  return [...found].sort();
}
export const packages = await packageFiles();
export const sourcePath = name => join(root, name.startsWith('packages/') ? '' : 'src', name);
const RELAY = /^(?:wss:\/\/[a-z0-9.-]+|ws:\/\/(?:127\.0\.0\.1|localhost):\d+)$/;
export function connectionFile(relay) {
  if (relay !== null && !RELAY.test(relay)) throw new Error('The relay address must look like wss://gamehub-relay.your-name.workers.dev');
  return JSON.stringify({ relay }) + '\n';
}
export const sources = [...packages, 'index.html', 'sw.js', 'app.webmanifest', 'assets/site.css', 'assets/icon-180.png', 'assets/icon-192.png', 'assets/icon-512.png', 'catalog/games.json', ...pictures.map(picture => 'catalog/' + picture.file), 'hub/app.js', 'hub/game-media.js', 'hub/build-info.js', 'hub/contracts.js', 'hub/full-screen.js', 'hub/room-runtime.js', 'hub/room-client.js', 'hub/room-channel.js', 'hub/room-players.js', 'hub/pack.js', 'hub/relay-link.js', 'hub/seat-token.js', 'hub/hosted-rooms.js', 'hub/host-worker.js', 'hub/room-host.js', 'hub/room-store.js', 'hub/room-service.js', 'hub/lobby-policies.js', 'hub/connection.json', 'runtime/releases.json', 'runtime/board-motion.js', 'runtime/presentation.js', 'runtime/action-session.js', 'runtime/game-view.js', 'runtime/stage-view.js', 'runtime/board-marks.js', 'runtime/sound.js', 'runtime/game-view.css', 'runtime/asset-pack.js', 'runtime/board-layout.js', ...runtime.releases.flatMap(release => release.files)];
export const outputs = [...sources, '.nojekyll', 'build.json', 'manifest.json'];
const allowedDirs = new Set(outputs.flatMap(file => file.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/'))));

/** Puts the build id behind every script, style and data address, so a browser that kept
 * files of an older build asks again. Pictures carry their own hash instead (asset-pack.js),
 * and sw.js keeps one address, as browsers look for its newer version there. */
export function stamp(name, text, { id, number }) {
  if (name.endsWith('.js')) return text
    .replace(/(\b(?:from|import)\s*\(?\s*')(\.{1,2}\/[^'?]+\.js(?:on)?)'/g, `$1$2?v=${id}'`)
    .replace(/(\bnew URL\(')([^'?]+\.(?:js|css|json))'(?=,\s*import\.meta\.url\))/g, (all, start, path) => /(?:build\.json|\/sw\.js)$/.test(path) ? all : `${start}${path}?v=${id}'`);
  if (name === 'index.html') return text
    .replace(/((?:href|src)="\.\/[^"?]+\.(?:js|css))"/g, `$1?v=${id}"`)
    .replace('<meta name="build" content="">', `<meta name="build" content="${[id, number].filter(Boolean).join(' ')}">`);
  return text;
}

async function inspectExisting(dir = dist) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    const rel = relative(dist, path).replaceAll('\\', '/');
    if (entry.isDirectory() && allowedDirs.has(rel)) await inspectExisting(path);
    else if (!entry.isFile() || !outputs.includes(rel)) {
      throw new Error(`Refusing to publish unknown or non-regular output: ${rel}`);
    }
  }
}

export async function build() {
  // A future registered release must pin every declared approved asset and
  // include it in its own exact-version file list; never fetch review originals.
  for(const release of runtime.releases){
    const prefix=`games/${release.gameId}/${release.version}/`;
    for(const packName of ['asset-pack.json','card-art-pack.json','concept-overview-pack.json']){const name=prefix+packName;if(!release.files.includes(name))continue;
      const pack=validateAssetPack(JSON.parse(await readFile(join(root,'src',name),'utf8')));
      if(pack.version!==release.version)throw new Error('Asset pack version mismatch: '+name);
      for(const a of pack.assets){const file=prefix+a.file;if(!release.files.includes(file))throw new Error('Asset absent from release: '+file);const path=join(root,'src',file);if(!(await lstat(path)).isFile()||createHash('sha256').update(await readFile(path)).digest('hex')!==a.sha256)throw new Error('Asset hash mismatch: '+file);}
    }
  }
  await mkdir(dist, { recursive: true });
  if (!(await lstat(dist)).isDirectory()) throw new Error('dist must be a regular directory');
  await inspectExisting();
  const files = [], contents = new Map(), all = createHash('sha256');
  for (const name of sources) {
    const src = sourcePath(name);
    if (!(await lstat(src)).isFile()) throw new Error(`Not a regular source file: ${name}`);
    const bytes = name === 'hub/connection.json' ? Buffer.from(connectionFile(process.env.RELAY_URL || JSON.parse(await readFile(src, 'utf8')).relay)) : await readFile(src);
    contents.set(name, bytes);
    all.update(name + '\0' + bytes.length + '\0').update(bytes);
  }
  // GitHub counts the runs of the workflow that publishes; a build on this computer has no number.
  const number = /^\d+$/.test(process.env.GITHUB_RUN_NUMBER ?? '') ? process.env.GITHUB_RUN_NUMBER : null, id = all.digest('hex').slice(0, 10);
  contents.set('build.json', Buffer.from(JSON.stringify({ id, number }) + '\n'));
  for (const [name, source] of contents) {
    const bytes = /\.js$|^index\.html$/.test(name) ? Buffer.from(stamp(name, source.toString('utf8'), { id, number })) : source;
    await mkdir(dirname(join(dist, name)), { recursive: true });
    await writeFile(join(dist, name), bytes);
    files.push({ path: name, sha256: createHash('sha256').update(bytes).digest('hex') });
  }
  await writeFile(join(dist, '.nojekyll'), '');
  files.push({ path: '.nojekyll', sha256: createHash('sha256').update('').digest('hex') });
  const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  await writeFile(join(dist, 'manifest.json'), JSON.stringify({ version: pkg.version, stage: 'gamehub-foundation', gameplay: runtime.releases.length > 0, files }, null, 2) + '\n');
  await inspectExisting();
  console.log(`Built ${outputs.length} allowlisted files in dist/`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await build();
