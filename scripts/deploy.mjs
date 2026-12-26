/** One press after coding: puts the relay on Cloudflare when it changed, commits, pushes,
 * waits until GitHub Pages has tested and published the site, and opens it. The first run
 * also asks for the few things only the owner can give. Nothing secret passes through here:
 * git and wrangler open their own login pages. */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { connectionFile } from './build.mjs';
import { checkRelay, relayAddress } from './relay-address.mjs';

export class Stop extends Error {}
export function parseRepo(text) {
  const m = /^(?:https:\/\/(?:[^@/]+@)?github\.com\/|git@github\.com:)?([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/.exec(text.trim());
  return m && { owner: m[1], repo: m[2], url: `https://github.com/${m[1]}/${m[2]}.git`, origin: `https://${m[1].toLowerCase()}.github.io`,
    site: `https://${m[1].toLowerCase()}.github.io/` + (m[2].toLowerCase() === m[1].toLowerCase() + '.github.io' ? '' : m[2] + '/') };
}

export async function deploy({ root, ask, say, open, npx, check = checkRelay, get = fetch, wait = ms => new Promise(r => setTimeout(r, ms)), now = Date.now, env = process.env }) {
  const at = (...parts) => join(root, ...parts);
  const git = (args, { quiet = true, ok = false } = {}) => {
    const r = spawnSync('git', args, { cwd: root, env, encoding: 'utf8', maxBuffer: 1 << 26, stdio: quiet ? 'pipe' : 'inherit' });
    if (r.error) throw new Stop('Chưa có Git trên máy. Cài tại https://git-scm.com rồi chạy lại.');
    if (r.status !== 0 && !ok) throw new Stop('Git báo lỗi:\n' + (r.stderr || 'xem dòng phía trên') );
    return r.status === 0 ? (r.stdout ?? '').trim() : null;
  };
  const need = async (question, test, hint) => { for (;;) { const text = (await ask(question)).trim(), value = test(text); if (value) return value; say(hint); } };

  // 1. Where to
  if (git(['rev-parse', '--show-prefix'], { ok: true }) !== '') throw new Stop('Thư mục này không phải gốc của một kho Git: ' + root);
  if (git(['symbolic-ref', '--short', 'HEAD'], { ok: true }) !== 'main') throw new Stop('Kho đang ở nhánh khác. Chuyển về nhánh main rồi chạy lại.');
  let address = git(['config', 'remote.origin.url'], { ok: true });
  const first = !address;
  if (first) {
    say('Lần đầu: tạo một kho TRỐNG trên GitHub (không thêm README), rồi dán địa chỉ kho vào đây.\nVới gói GitHub miễn phí, kho phải là Public: mã và hình của game sẽ công khai.');
    open('https://github.com/new');
    const repo = await need('Địa chỉ kho: ', parseRepo, 'Địa chỉ có dạng https://github.com/TEN/KHO');
    if ((await ask(`Đưa toàn bộ mã và hình lên ${repo.owner}/${repo.repo}? Gõ co để tiếp tục: `)).trim().toLowerCase() !== 'co') throw new Stop('Đã dừng. Chưa có gì được đưa lên.');
    git(['remote', 'add', 'origin', repo.url]); address = repo.url;
  }
  const repo = parseRepo(address);
  if (!repo) throw new Stop('Kho Git đang trỏ tới nơi không phải GitHub: ' + address);
  if (!git(['config', 'user.name'], { ok: true })) git(['config', 'user.name', await need('Tên ghi trong lịch sử mã (công khai): ', x => x, 'Hãy nhập một tên.')]);
  if (!git(['config', 'user.email'], { ok: true })) {
    say('Email này cũng công khai. Nên dùng địa chỉ ...@users.noreply.github.com trong trang GitHub vừa mở.');
    open('https://github.com/settings/emails');
    git(['config', 'user.email', await need('Email: ', x => /^\S+@\S+\.\S+$/.test(x) && x, 'Email chưa đúng dạng.')]);
  }

  // 2. The relay, only when it is missing or its code changed
  const config = at('relay', 'wrangler.jsonc'), record = at('relay', 'deployed.json');
  let text = await readFile(config, 'utf8');
  const wanted = text.replace('"https://*.github.io"', JSON.stringify(repo.origin));
  const hash = createHash('sha256').update((await readFile(at('relay', 'src', 'index.js'), 'utf8') + wanted).replaceAll('\r\n', '\n')).digest('hex');
  const last = await readFile(record, 'utf8').then(JSON.parse).catch(() => null);
  if (last?.hash === hash) say('Trạm Cloudflare: không đổi.');
  else {
    say('\nĐưa trạm chuyển tin lên Cloudflare. Nếu trình duyệt mở ra, hãy đăng nhập và cho phép Wrangler.');
    if (wanted !== text) await writeFile(config, wanted);
    const box = await mkdtemp(join(tmpdir(), 'gamehub-relay-')), out = join(box, 'out.ndjson');
    try {
      if (npx(['--yes', 'wrangler@4', 'deploy'], { cwd: at('relay'), env: { ...env, WRANGLER_OUTPUT_FILE_PATH: out } }) !== 0) throw new Stop('Chưa đưa được trạm lên. Xem dòng phía trên rồi chạy lại.');
      const lines = (await readFile(out, 'utf8').catch(() => '')).split('\n').flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } });
      const target = lines.filter(x => x.type === 'deploy').flatMap(x => x.targets ?? []).find(x => /workers\.dev/.test(x));
      const relay = target ? relayAddress(target) : last?.relay ?? await need('Dán địa chỉ kết thúc bằng workers.dev ở các dòng trên: ', x => { try { const r = relayAddress(x); return /\.workers\.dev$/.test(r) && r; } catch { return null; } }, 'Địa chỉ có dạng https://gamehub-relay.TEN.workers.dev');
      say('Thử trạm: ' + relay);
      for (let i = 1; ; i++) {
        try { await check(relay, repo.origin); break; }
        catch (error) { if (i === 12) throw new Stop('Trạm chưa trả lời (' + error.message + '). Địa chỉ mới có khi cần vài phút; hãy chạy lại file này.'); if (i === 1) say('Địa chỉ mới cần một lúc mới hoạt động. Đang đợi…'); await wait(15000); }
      }
      await writeFile(at('src', 'hub', 'connection.json'), connectionFile(relay));
      await writeFile(record, JSON.stringify({ relay, hash }) + '\n');
      say('Trạm hoạt động.');
    } finally { await rm(box, { recursive: true, force: true }); }
  }

  // 3. The code
  git(['add', '-A']);
  const changed = (git(['diff', '--cached', '--name-only', '-z'], { ok: true }) ?? '').split('\0').filter(Boolean);
  if (changed.length) {
    say(`\n${changed.length} file thay đổi:\n` + changed.slice(0, 12).map(x => '  ' + x).join('\n') + (changed.length > 12 ? '\n  …' : ''));
    const stamp = new Date(now()).toLocaleString('sv-SE').slice(0, 16);
    git(['commit', '-q', '-m', (await ask('Ghi chú cho lần này (Enter để bỏ qua): ')).trim() || 'Cập nhật ' + stamp]);
  }
  const head = git(['rev-parse', 'HEAD']), sent = git(['rev-parse', '-q', '--verify', 'refs/remotes/origin/main'], { ok: true });
  if (head === sent) {
    if ((await ask('Không có gì mới. Phát lại trang? Gõ co nếu muốn: ')).trim().toLowerCase() !== 'co') { say('Trang hiện tại: ' + repo.site); return { site: repo.site, published: false }; }
    git(['commit', '-q', '--allow-empty', '-m', 'Phát lại trang']);
  }
  say('\nĐưa mã lên GitHub. Lần đầu có thể mất vài phút và mở trang đăng nhập.');
  git(['push', '-u', 'origin', 'main'], { quiet: false });
  if (!sent) {
    say('\nChỉ lần đầu: trong trang vừa mở, mục Build and deployment → Source, chọn GitHub Actions.');
    open(`https://github.com/${repo.owner}/${repo.repo}/settings/pages`);
    await ask('Chọn xong thì nhấn Enter: ');
  }

  // 4. Tested and published by GitHub; asked rarely, because it allows 60 questions an hour
  const sha = git(['rev-parse', 'HEAD']), actions = `https://github.com/${repo.owner}/${repo.repo}/actions`;
  say('\nGitHub đang chạy phép thử rồi phát trang. Thường mất vài phút…');
  const until = now() + 20 * 60000;
  while (now() < until) {
    await wait(20000);
    let run;
    try {
      const r = await get(`https://api.github.com/repos/${repo.owner}/${repo.repo}/actions/workflows/pages.yml/runs?head_sha=${sha}&per_page=1`, { headers: { 'User-Agent': 'gamehub-deploy', Accept: 'application/vnd.github+json' } });
      if ([403, 404, 429].includes(r.status)) { say('Không xem được tiến độ từ đây. Xem tại: ' + actions); open(actions); return { site: repo.site, published: null }; }
      run = (await r.json()).workflow_runs?.[0];
    } catch { continue; }
    if (run?.status !== 'completed') continue;
    if (run.conclusion === 'success') { say('\nXONG. Trang đã cập nhật: ' + repo.site); open(repo.site); return { site: repo.site, published: true }; }
    open(run.html_url);
    throw new Stop('GitHub chưa phát được trang; trang cũ vẫn giữ nguyên. Xem bước có dấu đỏ tại:\n' + run.html_url + '\nNếu là lần đầu và lỗi ở bước Pages: chọn Source là GitHub Actions rồi chạy lại file này.');
  }
  say('GitHub chưa xong sau 20 phút. Xem tại: ' + actions); return { site: repo.site, published: null };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const io = createInterface({ input: process.stdin, output: process.stdout });
  // Only addresses made in this file or returned by GitHub, never typed text.
  const open = url => { if (/^https:\/\/[A-Za-z0-9./_-]+$/.test(url)) spawnSync('cmd', ['/c', 'start', '', url]); };
  const npx = (args, options) => { io.pause(); const r = spawnSync('npx ' + args.join(' '), { ...options, shell: true, stdio: 'inherit' }); io.resume(); return r.status; };
  try { await deploy({ root: join(dirname(fileURLToPath(import.meta.url)), '..'), ask: q => io.question(q), say: console.log, open, npx }); }
  catch (error) { console.error('\nDỪNG: ' + (error instanceof Stop ? error.message : error.stack)); process.exitCode = 1; }
  finally { io.close(); }
}
