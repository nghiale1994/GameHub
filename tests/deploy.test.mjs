import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deploy, parseRepo, Stop } from '../scripts/deploy.mjs';

test('repository address decides the site address', () => {
  assert.deepEqual(parseRepo('https://github.com/Ten-A/Game.Hub.git'), { owner: 'Ten-A', repo: 'Game.Hub', url: 'https://github.com/Ten-A/Game.Hub.git', origin: 'https://ten-a.github.io', site: 'https://ten-a.github.io/Game.Hub/' });
  assert.equal(parseRepo('git@github.com:a/b.git').site, 'https://a.github.io/b/'); assert.equal(parseRepo('https://github.com/a/a.github.io').site, 'https://a.github.io/');
  for (const bad of ['', 'x', 'https://gitlab.com/a/b', 'https://github.com/a/b/c', 'a/b & calc']) assert.equal(parseRepo(bad), null);
});

test('account details that Wrangler leaves next to the relay are never committed', async () => {
  const ignored = (await readFile(new URL('../.gitignore', import.meta.url), 'utf8')).split(/\r?\n/);
  for (const line of ['.wrangler/', '.dev.vars*', '.env']) assert.ok(ignored.includes(line), line);
});

test('one press: first run asks and sets up, later runs only send what changed', async t => {
  const box = await mkdtemp(join(tmpdir(), 'gamehub-deploy-')); t.after(() => rm(box, { recursive: true, force: true, maxRetries: 5 }));
  const root = join(box, 'product'), bare = join(box, 'remote.git'), config = join(box, 'gitconfig');
  // GitHub stands in this folder; the machine's own git settings and logins are not used.
  await writeFile(config, `[url "${bare.replaceAll('\\', '/')}"]\n\tinsteadOf = https://github.com/Ten/hub.git\n`);
  const env = { ...process.env, GIT_CONFIG_GLOBAL: config, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim();
  for (const dir of ['relay/src', 'src/hub']) await mkdir(join(root, dir), { recursive: true });
  for (const file of ['relay/src/index.js', 'relay/wrangler.jsonc']) await cp(new URL('../' + file, import.meta.url), join(root, file));
  await writeFile(join(root, 'relay/wrangler.jsonc'), (await readFile(join(root, 'relay/wrangler.jsonc'), 'utf8')).replace(/"ALLOWED_ORIGINS": "[^"]*"/, '"ALLOWED_ORIGINS": "https://*.github.io"'));
  await writeFile(join(root, 'src/hub/connection.json'), '{ "relay": null }\n');
  git(box, 'init', '-q', '--bare', bare); git(root, 'init', '-q', '-b', 'main');
  let said, asked, opened, relays = 0, checks = 0, conclusion = 'success', status = 200, time = 0;
  const press = (answers, extra = {}) => { said = []; asked = []; opened = []; return deploy({ root, env, say: x => said.push(x), open: x => opened.push(x), wait: async ms => { time += ms; }, now: () => time,
    ask: async q => { asked.push(q); assert.ok(answers.length, 'unexpected question: ' + q); return answers.shift(); },
    npx: (args, o) => { assert.deepEqual(args, ['--yes', 'wrangler@4', 'deploy']); relays++; execFileSync(process.execPath, ['-e', 'require("fs").writeFileSync(process.env.WRANGLER_OUTPUT_FILE_PATH, JSON.stringify({type:"wrangler-session"})+"\\n"+JSON.stringify({type:"deploy",targets:["https://gamehub-relay.ten.workers.dev"]})+"\\n")'], { env: o.env }); return 0; },
    check: async (relay, origin) => { assert.equal(relay, 'wss://gamehub-relay.ten.workers.dev'); assert.equal(origin, 'https://ten.github.io'); if (++checks < 3) throw new Error('not yet'); },
    get: async url => { assert.match(url, /repos\/Ten\/hub\/actions\/workflows\/pages\.yml\/runs\?head_sha=[0-9a-f]{40}/); return { status, json: async () => ({ workflow_runs: [{ status: 'completed', conclusion, html_url: 'https://github.com/Ten/hub/actions/runs/1' }] }) }; }, ...extra }); };
  await assert.rejects(press(['https://github.com/Ten/hub', 'khong']), Stop); assert.equal(git(root, 'remote'), '');
  assert.deepEqual(await press(['sai', 'https://github.com/Ten/hub', 'co', 'An', 'an@users.noreply.github.com', '', '']), { site: 'https://ten.github.io/hub/', published: true });
  assert.equal(git(bare, 'rev-parse', 'main'), git(root, 'rev-parse', 'HEAD')); assert.equal(relays, 1); assert.equal(checks, 3);
  assert.deepEqual(JSON.parse(git(bare, 'show', 'main:src/hub/connection.json')), { relay: 'wss://gamehub-relay.ten.workers.dev' });
  assert.match(git(bare, 'show', 'main:relay/wrangler.jsonc'), /"ALLOWED_ORIGINS": "https:\/\/ten\.github\.io"/); assert.equal(opened.at(-1), 'https://ten.github.io/hub/');
  assert.equal((await press([''])).published, false); // nothing new: nothing sent
  await writeFile(join(root, 'game có dấu.js'), '1'); assert.equal((await press(['sửa game'])).published, true);
  assert.equal(relays, 1); assert.equal(git(bare, 'log', '-1', '--format=%s', 'main'), 'sửa game');
  conclusion = 'failure'; await assert.rejects(press(['co']), /trang cũ vẫn giữ nguyên/);
  status = 404; await writeFile(join(root, 'relay/src/index.js'), '// new relay'); assert.equal((await press([''])).published, null); assert.equal(relays, 2);
  git(root, 'checkout', '-q', '-b', 'khac'); await assert.rejects(press([]), /nhánh main/);
});
