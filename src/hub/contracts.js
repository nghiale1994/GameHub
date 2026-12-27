export const GAME_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const RELEASE_VERSION = /^\d+\.\d+\.\d+(?:-[a-z0-9]+(?:[.-][a-z0-9]+)*)?$/;
const states = new Set(['development', 'planned', 'available']);
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const keys = (value, expected) => object(value) && Object.keys(value).length === expected.length && expected.every(key => Object.hasOwn(value, key));
const label = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 500;
const integer = value => Number.isSafeInteger(value) && value > 0;

const picture = (value, extra = []) => keys(value, ['file', 'sha256', ...extra]) && typeof value.file === 'string' && /^media\/[a-z0-9-]+\/[a-z0-9-]+\.webp$/.test(value.file) && typeof value.sha256 === 'string' && /^[a-f0-9]{64}$/.test(value.sha256);
const media = value => keys(value, ['cover', 'shots']) && picture(value.cover) && Array.isArray(value.shots) && value.shots.length > 0 && value.shots.every(shot => picture(shot, ['thumb', 'caption']) && picture(shot.thumb) && label(shot.caption));

export function validateCatalog(input) {
  if (!keys(input, ['schemaVersion', 'games']) || input.schemaVersion !== 1 || !Array.isArray(input.games)) throw new Error('Invalid catalog schema');
  const ids = new Set();
  for (const game of input.games) {
    if (!keys(game, ['id', 'title', 'description', 'status', 'modes', ...(Object.hasOwn(game ?? {}, 'media') ? ['media'] : [])]) || Object.hasOwn(game, 'media') && !media(game.media) || typeof game.id !== 'string' || !GAME_ID.test(game.id) || ids.has(game.id) || !label(game.title) || !label(game.description) || !states.has(game.status) || !Array.isArray(game.modes) || !game.modes.length) throw new Error('Invalid game metadata');
    ids.add(game.id);
    const modes = new Set();
    for (const mode of game.modes) {
      if (!keys(mode, ['id', 'label', 'availability', 'minPlayers', 'maxPlayers']) || typeof mode.id !== 'string' || !GAME_ID.test(mode.id) || modes.has(mode.id) || !label(mode.label) || !states.has(mode.availability) || !integer(mode.minPlayers) || !integer(mode.maxPlayers) || mode.minPlayers > mode.maxPlayers) throw new Error('Invalid mode metadata');
      modes.add(mode.id);
    }
    if (game.status !== 'available' && game.modes.some(mode => mode.availability === 'available')) throw new Error('Unavailable game has an available mode');
  }
  return input;
}

export function validateReleaseManifest(input) {
  if (!keys(input, ['schemaVersion', 'releases']) || input.schemaVersion !== 1 || !Array.isArray(input.releases)) throw new Error('Invalid release manifest');
  const ids = new Set();
  for (const release of input.releases) {
    if (!keys(release, ['gameId', 'version', 'entry', 'files']) || typeof release.gameId !== 'string' || !GAME_ID.test(release.gameId) || typeof release.version !== 'string' || !RELEASE_VERSION.test(release.version) || !Array.isArray(release.files)) throw new Error('Invalid release');
    const id = `${release.gameId}@${release.version}`;
    if (ids.has(id)) throw new Error('Duplicate release');
    ids.add(id);
    const prefix = `games/${release.gameId}/${release.version}/`;
    const safeFile = path => typeof path === 'string' && path.startsWith(prefix) && path.slice(prefix.length).split('/').every(part => /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(part));
    if (!safeFile(release.entry) || !/\.m?js$/.test(release.entry) || !release.files.includes(release.entry) || new Set(release.files).size !== release.files.length || release.files.some(path => !safeFile(path))) throw new Error('Invalid release paths');
  }
  return input;
}

/** The room address inside whatever was pasted: a link, or a message around one. Null when there is none. */
export function findInvitation(text) {
  const found = /#(\/room\/[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{22})(?![A-Za-z0-9_-])/.exec(String(text ?? ''));
  return found ? found[1] : null;
}

export function parseRoute(hash) {
  const path = hash.replace(/^#/, '');
  if (!path || path === '/') return { kind: 'catalog' };
  const game = /^\/game\/([a-z0-9-]+)$/.exec(path);
  if (game && GAME_ID.test(game[1])) return { kind: 'game', gameId: game[1] };
  const invitation = /^\/room\/([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{22})$/.exec(path);
  if (invitation) return { kind: 'room', roomId: invitation[1], inviteSecret: invitation[2] };
  if (/^\/room\/[A-Za-z0-9_-]+$/.test(path)) return { kind: 'room' };
  return { kind: 'not-found' };
}
