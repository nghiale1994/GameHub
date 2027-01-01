import { findInvitation, parseRoute, validateCatalog } from './contracts.js';
import { keepFresh, versionLabel } from './build-info.js';
import { openedFromIcon, screenButton } from './full-screen.js';
import { gameCover, gameGallery } from './game-media.js';
import { createPlayers } from './room-players.js';
import { createRoomClient, getSeat, saveSeat, clearSeat as clearTabSeat, invitationUrl, prepareRoomRuntime } from './room-client.js';

const main = document.querySelector('#main');
const homeNav = document.querySelector('#nav-home');
const roomHeader = document.querySelector('#room-header');
const connection = document.querySelector('#connection');
const statusLabels = { development: 'Đang phát triển', planned: 'Dự kiến', available: 'Có thể chơi' };
const catalogUrl = new URL('../catalog/games.json', import.meta.url);

function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function link(text, href, className) {
  const el = element('a', text, className);
  el.href = href;
  return el;
}
function replace(title, items, detail = false) {
  main.classList.toggle('detail', detail);
  main.replaceChildren(...items);
  main.setAttribute('aria-busy', 'false');
  document.title = `${title} | GameHub`;
}
const backLink = () => link('← Danh sách game', '#/', 'back');

/** The app opened from an icon never receives a tapped link, so an invitation can be pasted here. */
function inviteForm() {
  const form = element('form', '', 'mode-panel invite-form'), input = element('input'), go = button('Vào phòng', 'submit'), message = feedback(), row = element('div', '', 'invite-row');
  input.name = 'invite'; input.autocomplete = 'off'; input.inputMode = 'url'; input.placeholder = 'https://…'; input.setAttribute('aria-label', 'Link mời');
  const open = text => { const path = findInvitation(text); if (path) location.hash = path; return !!path; };
  input.addEventListener('paste', event => { if (open(event.clipboardData?.getData('text'))) event.preventDefault(); });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!open(input.value)) { message.textContent = input.value.trim() ? errors.INVALID_INVITE : 'Hãy dán link mời.'; input.focus(); }
  });
  row.append(input);
  if (navigator.clipboard?.readText) {
    const paste = button('Dán'); paste.className = 'button secondary';
    paste.addEventListener('click', async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (!open(text)) message.textContent = 'Nội dung vừa sao chép không có link mời.';
      } catch { message.textContent = 'Hãy giữ ngón tay trong ô rồi chọn Dán.'; input.focus(); }
    });
    row.append(paste);
  }
  row.append(go);
  form.append(element('h2', 'Vào phòng bằng link mời'), row, message);
  return form;
}

function renderCatalog(catalog) {
  homeNav.setAttribute('aria-current', 'page');
  const list = element('section', '', 'game-list');
  list.setAttribute('aria-label', 'Game hiện có');
  for (const game of catalog.games) {
    const card = element('article', '', 'game-card');
    card.dataset.gameId = game.id;
    const content = element('div', '', 'game-card-content'), cover = gameCover(game, `#/game/${game.id}`);
    if (cover) card.append(cover);
    content.append(element('h2', game.title), element('p', game.description), element('p', statusLabels[game.status], 'status'), link('Mở trang game →', `#/game/${game.id}`, 'button'));
    card.append(content); list.append(card);
  }
  if (!catalog.games.length) list.append(element('p', 'Chưa có game nào.'));
  replace('Danh sách game', [element('h1', 'Danh sách game'), ...(openedFromIcon() ? [inviteForm(), list] : [list, inviteForm()])]);
}

// The published site names a relay and has no server; the local server says there is none.
async function openRooms() {
  let relay = null;
  try { relay = (await (await fetch(new URL('./connection.json', import.meta.url), { cache: 'no-cache' })).json()).relay; } catch { /* an older local build */ }
  return relay ? (await import('./hosted-rooms.js')).createHostedRooms({ relay }) : createRoomClient();
}
const rooms = await openRooms();
const clearSeat = roomId => { rooms.forget?.(roomId); clearTabSeat(roomId); };
let routeController;
const connectionText = {
  'host-cut': 'Mất kết nối: người khác chưa vào được phòng. Đang nối lại…',
  'guest-cut': 'Mất kết nối. Đang nối lại…',
  'host-away': 'Đang chờ chủ phòng nối lại…',
  'host-lost': 'Chủ phòng mất kết nối. Quyền chủ phòng sẽ tự chuyển trong khoảng một phút.',
  elsewhere: 'Phòng này đang mở ở nơi khác. Hãy dùng trang đó.',
  unsaved: 'Trình duyệt không cho lưu ván. Đừng tải lại hoặc đóng trang này.'
};
// Safari may zoom on two quick taps in spite of touch-action; this stops that and nothing else.
document.addEventListener('dblclick', event => event.preventDefault());
// A page that lays itself out by hand (a game on a phone) needs the height of this line.
new ResizeObserver(() => {
  document.body.style.setProperty('--gh-note', connection.offsetHeight + 'px');
  dispatchEvent(new Event('resize'));
}).observe(connection);
function watchConnection(roomId, signal) {
  const take = button('Nhận quyền chủ phòng'); take.className = 'button secondary';
  take.addEventListener('click', async () => {
    take.disabled = true;
    try { await rooms.takeover({ roomId, seatToken: getSeat(roomId) }, signal); } catch (error) { if (!signal.aborted) connection.firstChild.textContent = errorText(error); }
    finally { take.disabled = false; }
  });
  // A short gap is normal when a page opens; only a lasting one is worth a line.
  let timer = null;
  rooms.watch?.(roomId, state => {
    clearTimeout(timer);
    const text = connectionText[state] ?? '';
    const show = () => { connection.replaceChildren(element('span', text), ...(state === 'host-lost' && getSeat(roomId) ? [take] : [])); connection.hidden = !text; };
    if (text && connection.hidden) timer = setTimeout(show, 1200); else if (state !== 'connecting') show();
  }, signal);
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
}
// A sleeping host screen would stop the game for the whole table.
function keepAwake(signal) {
  let held = null;
  const ask = () => { if (!document.hidden && !signal.aborted) navigator.wakeLock?.request('screen').then(lock => { if (signal.aborted) lock.release(); else held = lock; }).catch(() => {}); };
  document.addEventListener('visibilitychange', ask, { signal });
  signal.addEventListener('abort', () => held?.release().catch(() => {}), { once: true });
  ask();
}
const errors = {
  INVALID_NAME: 'Tên phải có từ 1 đến 40 ký tự.',
  INVALID_CAPACITY: 'Số người không hợp lệ.',
  INVALID_SETTINGS: 'Thiết lập phòng không hợp lệ.',
  INVALID_EDITION: 'Phiên bản chơi không hợp lệ.',
  EDITION_UNAVAILABLE: 'Phiên bản chơi này đang chuẩn bị, chưa mở được.',
  INVALID_INVITE: 'Link mời không hợp lệ.',
  ROOM_FULL: 'Phòng đã đủ người.',
  ROOM_NOT_FOUND: 'Phòng không còn tồn tại.',
  UNAUTHORIZED: 'Phiên tham gia đã hết hiệu lực.',
  HOST_ONLY: 'Chỉ chủ phòng làm được việc này.',
  HOST_PRESENT: 'Chủ phòng vừa nối lại hoặc mới rời vài giây. Hãy đợi một chút rồi thử lại.',
  PLAYER_OFFLINE: 'Người này đang mất kết nối nên chưa nhận được quyền chủ phòng.',
  INVALID_PLAYER: 'Người này không còn trong phòng.',
  ROOM_NOT_FULL: 'Chưa đủ người chơi.',
  NOT_PLAYABLE: 'Game chưa có bản chơi.',
  MODE_UNAVAILABLE: 'Chế độ này chưa mở.',
  ROOM_IN_PROGRESS: 'Ván đang diễn ra. Có thể quay lại bằng cùng tab.',
  GAME_NOT_STARTED: 'Ván chưa bắt đầu.',
  ENGINE_UNAVAILABLE: 'Chưa thể khởi động engine.',
  HOST_OFFLINE: 'Chủ phòng chưa mở trang. Hãy nhờ chủ phòng mở lại rồi thử lại.',
  RELAY_OFFLINE: 'Không nối được tới phòng. Hãy kiểm tra mạng rồi thử lại.',
  HOST_UNSUPPORTED: 'Trình duyệt này không mở được phòng. Hãy cập nhật trình duyệt rồi tải lại trang.',
  ROOM_OPEN_ELSEWHERE: 'Phòng này đang mở ở thẻ khác của trình duyệt.',
  SAVE_UNUSABLE: 'Ván đã lưu thuộc phiên bản game khác nên không mở lại được.'
};
const errorText = error => errors[error.code] ?? 'Không kết nối được với máy chủ phòng. Hãy thử lại.';
function button(text, type = 'button') {
  const el = element('button', text, 'button'); el.type = type; return el;
}
function field(label, input) {
  const wrapper = element('label', '', 'field');
  wrapper.append(element('span', label), input); return wrapper;
}
function playerName() {
  const input = element('input'); input.name = 'displayName'; input.required = true; input.maxLength = 40;
  input.autocomplete = 'nickname'; return input;
}
function feedback() {
  const el = element('p', '', 'feedback'); el.setAttribute('role', 'status'); return el;
}
function submitTask(form, btn, message, signal, task) {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (btn.disabled || signal.aborted) return;
    btn.disabled = true; message.textContent = '';
    try { await task(); }
    catch (error) { if (!signal.aborted) message.textContent = errorText(error); }
    finally { if (!signal.aborted) btn.disabled = false; }
  });
}
function canStoreSeat() {
  try { sessionStorage.setItem('gamehub:probe', '1'); sessionStorage.removeItem('gamehub:probe'); return true; }
  catch { return false; }
}
function createRoomForm(game, mode, policy, signal) {
  const form = element('form', '', 'room-form');
  const displayName = playerName();
  const capacity = element('select');
  // Alone there is no one to tell apart and nothing to wait for: the game opens at once.
  const alone = mode.maxPlayers === 1;
  for (let i = mode.minPlayers; i <= mode.maxPlayers; i++) {
    const option = element('option', String(i)); option.value = String(i); capacity.append(option);
  }
  if (alone) displayName.value = 'Bạn'; else form.append(field('Tên người chơi', displayName), field('Số người', capacity));
  const editions = policy.editions ?? [];
  if (editions.length) {
    // One choice, read out loud with its note; what cannot be played yet stays visible but locked.
    const group = element('fieldset', '', 'edition-choice');
    group.append(element('legend', 'Phiên bản chơi'));
    for (const edition of editions) {
      const row = element('label', '', 'edition-option'), input = element('input'), text = element('span');
      input.type = 'radio'; input.name = 'edition'; input.value = edition.id; input.required = true;
      input.disabled = !edition.available; input.checked = edition === editions.find(e => e.available);
      text.append(element('strong', edition.label)); if (edition.note) text.append(element('small', edition.note));
      row.append(input, text); group.append(row);
    }
    form.append(group);
  }
  const inputs = new Map();
  for (const setting of policy.settings) {
    const input = element('select'); input.required = true;
    const empty = element('option', 'Chọn'); empty.value = ''; input.append(empty);
    for (let i = setting.min; i <= setting.max; i++) {
      const option = element('option', String(i)); option.value = String(i); input.append(option);
    }
    form.append(field(setting.label, input)); inputs.set(setting.id, input);
  }
  const btn = button(alone ? 'Tạo ván Solo' : 'Tạo phòng', 'submit'); const message = feedback();
  form.append(btn, message);
  submitTask(form, btn, message, signal, async () => {
    if (!canStoreSeat()) throw new Error('Session storage unavailable');
    const result = await rooms.create({ gameId: game.id, modeId: mode.id, capacity: Number(capacity.value),
      displayName: displayName.value,
      ...(editions.length ? { edition: form.querySelector('input[name=edition]:checked')?.value } : {}),
      settings: Object.fromEntries([...inputs].map(([key, input]) => [key, Number(input.value)])) }, signal);
    if (signal.aborted) return;
    saveSeat(result.receipt.roomId, result.seatToken);
    // A failed start is not lost: the page of the room offers it again.
    if (alone) await rooms.start({ roomId: result.receipt.roomId, seatToken: result.seatToken }, signal).catch(() => {});
    if (signal.aborted) return;
    location.hash = '/room/' + result.receipt.roomId + '.' + result.inviteSecret;
  });
  return form;
}

function savedRooms(game) {
  const all = rooms.saved?.(game.id) ?? [];
  // Where this browser runs the room, only that seat can open it for everyone.
  const list = all.filter(room => room.host || !all.some(other => other.host && other.roomId === room.roomId));
  if (!list.length) return null;
  const panel = element('section', '', 'mode-panel saved-rooms'), items = element('ul'), message = feedback();
  for (const room of list) {
    const row = element('li'), open = button(room.solo ? 'Tiếp tục ván' : 'Mở lại'), label = (room.solo ? 'Ván Solo' : room.name + (room.host ? ' (Chủ phòng)' : '')) + ' · ' + new Date(room.at).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
    open.className = 'button secondary'; open.setAttribute('aria-label', (room.solo ? 'Tiếp tục ' : 'Mở lại phòng: ') + label);
    open.addEventListener('click', () => { saveSeat(room.roomId, room.seatToken); location.hash = '/room/' + room.roomId + '.' + room.inviteSecret; });
    const remove = button('Xóa'); remove.className = 'button secondary'; remove.setAttribute('aria-label', 'Xóa ' + (room.solo ? '' : 'phòng: ') + label);
    remove.addEventListener('click', async () => {
      if (!window.confirm(room.solo ? 'Xóa ván này? Ván sẽ mất hẳn, không chơi tiếp được.' : room.host ? 'Xóa phòng này? Phòng sẽ đóng với mọi người và ván sẽ mất hẳn.' : 'Xóa phòng này khỏi danh sách? Bạn sẽ không vào lại được chỗ của mình trong ván này.')) return;
      message.textContent = ''; open.disabled = remove.disabled = true; remove.textContent = 'Đang xóa...';
      try { await rooms.remove(room); if (getSeat(room.roomId) === room.seatToken) clearTabSeat(room.roomId); } catch (error) { message.textContent = errorText(error); open.disabled = remove.disabled = false; remove.textContent = 'Xóa'; return; }
      row.remove(); if (!items.children.length) panel.remove();
    });
    const actions = element('div', '', 'saved-actions'); actions.append(open, remove);
    row.append(element('span', label), actions); items.append(row);
  }
  panel.append(element('h2', list.some(room => room.solo) ? 'Ván và phòng gần đây' : 'Phòng gần đây'), items, message);
  return panel;
}

async function renderGame(game, signal) {
  const version = element('p', '', 'game-version'); version.hidden = true;
  const items = [backLink(), element('h1', game.title), version, element('p', game.description, 'intro')];
  // Pictures beside the way in, or above it where there is no room for two columns.
  const gallery = gameGallery(game), page = element('div', '', 'game-page'), play = element('div', '', 'game-play'), panels = new Map();
  if (gallery) page.append(gallery);
  page.append(play); items.push(page);
  const saved = savedRooms(game); if (saved) play.append(saved);
  for (const mode of game.modes) {
    const panel = element('section', '', 'mode-panel');
    const heading = element('h2', mode.label);
    heading.id = 'mode-' + mode.id;
    panel.setAttribute('aria-labelledby', heading.id);
    const playerCount = mode.minPlayers === mode.maxPlayers ? mode.minPlayers + ' người' : mode.minPlayers + '–' + mode.maxPlayers + ' người';
    const note = element('p', 'Chưa mở tạo phòng.');
    panel.append(heading, element('p', playerCount + ' · ' + statusLabels[mode.availability]), note);
    panels.set(mode.id, { panel, note }); play.append(panel);
  }
  replace(game.title, items, true);
  try {
    const capabilities = await rooms.capabilities(signal);
    if (signal.aborted || capabilities.protocol !== 1) return;
    for (const mode of game.modes) {
      const policy = capabilities.modes.find(p => p.gameId === game.id && p.modeId === mode.id);
      if (!policy || mode.availability === 'planned') continue;
      if (policy.gameVersion) { version.textContent = 'Phiên bản game ' + versionLabel(policy.gameVersion); version.hidden = false; }
      const { panel, note } = panels.get(mode.id);
      note.textContent = policy.playable ? rooms.hosted ? mode.maxPlayers === 1 ? 'Bạn điều khiển hai phe. Ván chạy và tự lưu ngay trên trình duyệt này.' : 'Ván chạy trên trình duyệt của người tạo phòng. Chủ phòng giữ trang mở tới khi chơi xong.' : 'Có bản chơi thử cục bộ.' : 'Phòng chờ thử nghiệm cục bộ. Chưa có bản chơi.';
      panel.append(createRoomForm(game, mode, policy, signal));
    }
  } catch (error) { if (rooms.hosted && !signal.aborted) for (const { note } of panels.values()) note.textContent = errorText(error); }
}

/** Who sits in the room, who is connected, and the one thing that can be done about it. */
function playerRows({ roomId, seatToken, me, players, message, signal }) {
  const list = players.list(), mine = players.get(me), away = list.some(p => p.host && p.status === 'offline');
  const act = (text, label, task) => {
    const b = button(text); b.className = 'button secondary'; b.setAttribute('aria-label', label);
    b.addEventListener('click', async () => {
      b.disabled = true; message.textContent = 'Đang chuyển quyền chủ phòng…';
      try { await task(); if (!signal.aborted) message.textContent = 'Đã gửi. Quyền chủ phòng chuyển trong giây lát.'; }
      catch (error) { if (!signal.aborted) message.textContent = errorText(error); }
      finally { b.disabled = false; }
    });
    return b;
  };
  return list.map(p => {
    const row = element('li'), words = element('span', '', 'player-name');
    words.append(element('strong', p.displayName + (p.id === me ? ' (Bạn)' : '')), element('small', [p.host ? 'Chủ phòng' : '', p.status === 'online' ? 'Đang kết nối' : 'Mất kết nối'].filter(Boolean).join(' · ')));
    row.dataset.status = p.status; row.append(words);
    if (mine?.host && p.id !== me && p.status === 'online') row.append(act('Trao quyền', 'Trao quyền chủ phòng cho ' + p.displayName, () => rooms.transfer({ roomId, seatToken, seatId: p.id }, signal)));
    if (!mine?.host && p.id === me && away) row.append(act('Nhận quyền', 'Nhận quyền chủ phòng', () => rooms.takeover({ roomId, seatToken }, signal)));
    return row;
  });
}

function showLobby(catalog, route, result, signal) {
  const roomId = route.roomId;
  const seatToken = getSeat(roomId);
  const game = catalog.games.find(g => g.id === result.snapshot.gameId);
  const alone = result.snapshot.capacity === 1;
  const title = (game?.title ?? result.snapshot.gameId) + (alone ? ' — Ván Solo' : ' — Phòng chờ');
  const members = element('ol', '', 'members');
  const occupied = element('p', '', 'occupancy');
  const note = element('p', '', 'feedback'); note.setAttribute('role', 'status');
  const updates = element('p', '', 'feedback'); updates.setAttribute('role', 'status');
  const start = button('Chơi'); start.disabled = true;
  const me = result.receipt.sessionId, table = createPlayers(), players = table.api, confirmText = feedback();
  table.update(result.players);
  // The role can move while the page is open, so nobody keeps it in a constant.
  const isHost = () => players.get(me)?.host ?? me === result.snapshot.hostSeatId;
  const rows = message => playerRows({ roomId, seatToken, me, players, message, signal });
  const HOST_AWAY = new Set(['host-away', 'host-lost']);
  rooms.watch?.(roomId, state => { if (state !== 'connecting') table.hostAway(HOST_AWAY.has(state)); }, signal);
  let latest = result.snapshot, prepared = null, loading = !!latest.playable, loadFailed = false, stopped = false, starting = false;
  let instance;
  signal.addEventListener('abort', () => {
    stopped = true;
    try { instance?.dispose(); } catch { /* release cleanup only */ }
  }, { once: true });
  const leave = button('Rời phòng');
  leave.className = 'button secondary';
  const leaveMessage = feedback();
  const invite = element('input'); invite.readOnly = true; invite.value = invitationUrl(roomId, route.inviteSecret);
  const copy = button('Sao chép link mời');
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(invite.value); leaveMessage.textContent = 'Đã sao chép link.'; }
    catch { invite.focus(); invite.select(); leaveMessage.textContent = 'Hãy sao chép link đã chọn.'; }
  });
  const settings = element('section', '', 'room-settings');
  const fieldList = element('dl');
  const configured = result.snapshot.settings;
  // Labels come from room capability metadata; unknown settings use their ID.
  rooms.capabilities(signal, roomId).then(capabilities => {
    if (signal.aborted) return;
    const policy = capabilities.modes.find(p => p.gameId === result.snapshot.gameId && p.modeId === result.snapshot.modeId);
    const { edition, gameVersion } = result.snapshot, rows = [];
    if (edition) rows.push(['Phiên bản chơi', policy?.editions?.find(e => e.id === edition)?.label ?? edition]);
    for (const [key, value] of Object.entries(configured)) rows.push([policy?.settings.find(s => s.id === key)?.label ?? key, String(value)]);
    if (gameVersion) rows.push(['Phiên bản game', versionLabel(gameVersion)]);
    fieldList.replaceChildren(...rows.flatMap(([label, value]) => [element('dt', label), element('dd', value)]));
  }).catch(() => {});
  settings.append(element('h2', 'Thiết lập'), fieldList);
  const panel = element('section', '', 'mode-panel');
  if (alone) panel.append(settings, updates, start, note);
  else panel.append(element('h2', 'Người chơi'), occupied, members, confirmText, settings, field('Link mời', invite), copy, updates, start, note);
  panel.append(leave, leaveMessage);
  replace(title, [backLink(), element('h1', title), panel], true);
  function mountGame() {
    if (stopped || signal.aborted || !prepared || latest.status !== 'playing') return;
    stopped = true;
    const runtimeRoot = element('section', '', 'game-runtime');
    // The running game puts its own help button here, beside its name.
    const headerSlot = element('span', '', 'room-game-tools');
    const version = element('span', 'v' + versionLabel(latest.gameVersion), 'room-game-version');
    version.title = 'Phiên bản game ' + versionLabel(latest.gameVersion);
    // The room's own window: the same for every game.
    const dialog = element('dialog', '', 'players-dialog'), dialogList = element('ol', '', 'members'), dialogText = feedback(), shut = button('Đóng');
    dialog.setAttribute('aria-label', alone ? 'Ván Solo' : 'Người chơi trong phòng'); shut.addEventListener('click', () => dialog.close());
    if (alone) dialog.append(element('h2', 'Ván Solo'), dialogText, element('p', rooms.hosted ? 'Ván tự lưu trên trình duyệt này. Mở lại bằng nút Tiếp tục ván ở trang game.' : 'Ván giữ trên máy chủ cục bộ tới khi máy chủ tắt.', 'players-note'), shut);
    else dialog.append(element('h2', 'Người chơi'), dialogList, dialogText, element('p', 'Chủ phòng chuyển quyền thì ván, bài và chỗ ngồi giữ nguyên.', 'players-note'), shut);
    const people = button(alone ? 'Ván' : 'Người chơi'); people.className = 'button secondary room-players';
    people.addEventListener('click', () => { dialogText.textContent = ''; dialogList.replaceChildren(...rows(dialogText)); dialog.showModal(); });
    const back = link('←', '#/', 'back'); back.append(element('span', ' Game', 'back-name')); back.setAttribute('aria-label', 'Danh sách game');
    const full = screenButton({ short: true, signal });
    const controls = [back, element('h1', game?.title ?? latest.gameId), headerSlot, version, people, ...(full ? [full] : [])];
    // Outside the header, so it still opens while a game covers the whole screen.
    document.body.append(dialog); signal.addEventListener('abort', () => dialog.remove(), { once: true });
    // A game with its own full-screen layout hides this header and offers the same entries in its menu.
    const roomMenu = Object.freeze({
      version: version.textContent,
      compact: on => document.body.classList.toggle('game-screen', !!on && !signal.aborted),
      items: () => [
        { id: 'people', icon: alone ? 'solo' : 'people', label: people.textContent, run: () => people.click() },
        ...(full ? [{ id: 'screen', label: full.getAttribute('aria-label'), run: () => full.click() }] : []),
        { id: 'games', label: 'Về danh sách game', run: () => back.click() }
      ]
    });
    signal.addEventListener('abort', () => document.body.classList.remove('game-screen'), { once: true });
    {
      const close = button(alone ? 'Bỏ ván' : 'Đóng phòng');
      let awake = null, wasHost = isHost();
      signal.addEventListener('abort', players.watch(list => {
        const online = list.filter(p => p.status === 'online').length, host = isHost();
        if (!alone) people.replaceChildren(element('span', 'Người chơi ', 'people-word'), online + '/' + list.length); people.setAttribute('aria-label', alone ? 'Ván Solo' : people.textContent); people.dataset.status = online < list.length ? 'offline' : 'online';
        close.hidden = !host;
        if (host !== wasHost) { wasHost = host; dialogText.textContent = ''; }
        if (host && rooms.hosted && !alone && !awake) { awake = new AbortController(); keepAwake(AbortSignal.any([signal, awake.signal])); }
        if (!host) { awake?.abort(); awake = null; }
        if (dialog.open) dialogList.replaceChildren(...rows(dialogText));
      }), { once: true });
      close.addEventListener('click', async () => {
        if (!window.confirm(alone ? 'Bỏ ván sẽ xóa ván này, không mở lại được. Tiếp tục?' : 'Đóng phòng sẽ kết thúc ván cho tất cả người chơi. Tiếp tục?')) return;
        close.disabled = true;
        try {
          await rooms.leave({ roomId, seatToken }, signal);
          if (!signal.aborted) { clearSeat(roomId); location.hash = '/game/' + latest.gameId; }
        } catch (error) { if (!signal.aborted) { close.disabled = false; dialogText.textContent = errorText(error); } }
      });
      close.className = 'button secondary'; dialog.append(close);
    }
    roomHeader.replaceChildren(...controls);
    roomHeader.hidden = false;
    homeNav.hidden = true;
    replace(game?.title ?? latest.gameId, [runtimeRoot], false);
    function mountRuntime() {
      let gameNumber, replaced = false;
      // The host opened a new game in this room: every seat moves to it.
      const follow = () => {
        if (replaced || signal.aborted) return;
        replaced = true;
        setTimeout(() => {
          if (signal.aborted) return;
          try { instance?.dispose(); } catch { /* release cleanup only */ }
          headerSlot.replaceChildren(); runtimeRoot.replaceChildren(); mountRuntime();
        }, 0);
      };
      const guarded = async task => {
        if (replaced) throw new Error('Game replaced');
        try { return await task(); } catch (error) { if (error.code === 'GAME_RESTARTED') follow(); throw error; }
      };
      try {
        instance = prepared.runtime.mount(runtimeRoot, Object.freeze({
          roomId, sessionId: me, signal, headerSlot, players, roomMenu,
          get host() { return isHost(); },
          read: (afterRevision = 0) => guarded(async () => {
            const next = await rooms.game({ roomId, seatToken, afterRevision }, signal);
            gameNumber ??= next.gameNumber;
            table.update(next.players);
            if (next.gameNumber !== gameNumber) { follow(); throw new Error('Game replaced'); }
            return next;
          }),
          submit: command => guarded(() => rooms.command({ roomId, seatToken, command, gameNumber }, signal)),
          ping: tileId => guarded(() => rooms.ping({ roomId, seatToken, tileId, gameNumber }, signal)),
          get restart() { return isHost() ? () => guarded(async () => { await rooms.restart({ roomId, seatToken, gameNumber }, signal); follow(); }) : null; }
        }));
        if (!instance || typeof instance.dispose !== 'function') throw new Error('Runtime cleanup contract missing');
      } catch {
        runtimeRoot.replaceChildren(element('p', 'Không khởi động được game. Hãy tải lại trang.'), link('Tải lại', location.href, 'button'));
      }
    }
    mountRuntime();
  }
  function update(snapshot) {
    if (stopped || signal.aborted || snapshot.revision < latest.revision) return;
    latest = snapshot;
    occupied.textContent = snapshot.members.length + '/' + snapshot.capacity + ' người đã giữ chỗ';
    const host = isHost();
    start.hidden = !host; leave.textContent = alone ? 'Bỏ ván' : host ? 'Đóng phòng' : 'Rời phòng';
    // Redrawn only when it says something new, so that a button is not replaced under a finger.
    const seen = JSON.stringify([snapshot.capacity, players.list()]);
    if (seen !== members.dataset.seen) {
      members.dataset.seen = seen;
      members.replaceChildren(...rows(confirmText), ...Array.from({ length: Math.max(0, snapshot.capacity - players.list().length) }, () => element('li', 'Chỗ trống')));
    }
    const full = snapshot.members.length === snapshot.capacity;
    start.disabled = starting || !host || !snapshot.playable || !full || !prepared || snapshot.status !== 'waiting';
    leave.disabled = snapshot.status === 'playing' && !host;
    if (loading) note.textContent = 'Đang tải phiên bản game đã ghim…';
    else if (loadFailed) note.textContent = 'Không tải được game. Hãy tải lại trang.';
    else if (snapshot.status === 'playing') { note.textContent = 'Đang mở ván…'; mountGame(); }
    else if (!full) note.textContent = 'Đang chờ đủ người.';
    else if (alone) note.textContent = 'Có thể bắt đầu.';
    else note.textContent = snapshot.playable ? (host ? 'Đã đủ người. Có thể bắt đầu.' : 'Đã đủ người. Chờ chủ phòng bắt đầu.') : 'Đã đủ người. Game chưa có bản chơi.';
  }
  update(result.snapshot);
  signal.addEventListener('abort', players.watch(() => update(latest)), { once: true });
  if (latest.playable) {
    prepareRoomRuntime({ client: rooms, roomId, seatToken, signal }).then(value => {
      if (signal.aborted || stopped) return;
      if (!value || value.receipt.gameVersion !== latest.gameVersion || value.receipt.gameId !== latest.gameId || value.receipt.sessionId !== result.receipt.sessionId) throw new Error('Mismatched runtime');
      prepared = value; loading = false; update(latest);
    }).catch(() => { if (!signal.aborted && !stopped) { loading = false; loadFailed = true; update(latest); } });
  }
  start.addEventListener('click', async () => {
    if (start.disabled || stopped || signal.aborted) return;
    starting = true; update(latest);
    try {
      const response = await rooms.start({ roomId, seatToken }, signal);
      if (!signal.aborted) update(response.snapshot);
    } catch (error) { if (!signal.aborted && !stopped) updates.textContent = errorText(error); }
    finally { starting = false; if (!signal.aborted && !stopped) update(latest); }
  });
  leave.addEventListener('click', async () => {
    if (isHost() && !window.confirm(alone ? 'Bỏ ván này?' : 'Đóng phòng sẽ đưa tất cả thành viên ra ngoài. Tiếp tục?')) return;
    leave.disabled = true;
    try {
      await rooms.leave({ roomId, seatToken }, signal);
      if (signal.aborted) return;
      clearSeat(roomId); location.hash = '/game/' + result.snapshot.gameId;
    } catch (error) {
      if (!signal.aborted) { leaveMessage.textContent = errorText(error); leave.disabled = false; }
    }
  });
  async function poll() {
    if (signal.aborted || stopped) return;
    try {
      const next = await rooms.resume({ roomId, seatToken }, signal);
      if (signal.aborted || stopped) return;
      table.update(next.players); update(next.snapshot); updates.textContent = '';
    } catch (error) {
      if (signal.aborted || stopped) return;
      if (['ROOM_NOT_FOUND', 'UNAUTHORIZED'].includes(error.code)) {
        clearSeat(roomId);
        replace('Phòng chơi', [backLink(), element('h1', 'Phòng chơi'), element('p', errorText(error))], true);
        return;
      }
      updates.textContent = 'Mất kết nối. Đang thử kết nối lại…';
    }
    if (!signal.aborted && !stopped) setTimeout(poll, 1500);
  }
  setTimeout(poll, 1500);
}

async function renderRoom(catalog, route, signal) {
  const heading = element('h1', 'Phòng chơi');
  replace('Phòng chơi', [backLink(), heading, element('p', 'Chưa thể vào phòng.')], true);
  if (!route.roomId) return;
  // A solo game has one seat, kept by this browser: a new tab goes straight back to it.
  const own = !getSeat(route.roomId) && (rooms.seats?.(route.roomId) ?? []).find(seat => seat.solo);
  if (own) saveSeat(route.roomId, own.seatToken);
  watchConnection(route.roomId, signal);
  if (rooms.hosted) main.lastElementChild.textContent = own || rooms.hosting?.(route.roomId) ? 'Đang mở ván…' : 'Đang nối tới phòng…';
  for (;;) {
    try { await rooms.capabilities(signal, route.roomId); break; }
    catch (error) {
      if (signal.aborted || !rooms.hosted) return;
      // The host may open the page later than the guests: keep asking, and say so.
      const waiting = ['HOST_OFFLINE', 'RELAY_OFFLINE'].includes(error.code);
      main.lastElementChild.textContent = errorText(error);
      if (['ROOM_NOT_FOUND', 'SAVE_UNUSABLE'].includes(error.code)) clearSeat(route.roomId);
      if (!waiting) return;
    }
  }
  if (signal.aborted) return;
  const seatToken = getSeat(route.roomId);
  if (seatToken) {
    try {
      const result = await rooms.resume({ roomId: route.roomId, seatToken }, signal);
      if (!signal.aborted) showLobby(catalog, route, result, signal);
      return;
    } catch (error) {
      if (signal.aborted) return;
      if (error.code !== 'UNAUTHORIZED') {
        if (rooms.hosted && ['ROOM_NOT_FOUND', 'SAVE_UNUSABLE'].includes(error.code)) clearSeat(route.roomId);
        replace('Phòng chơi', [backLink(), heading, element('p', errorText(error)), link('Tải lại', location.href, 'button')], true);
        return;
      }
      clearSeat(route.roomId);
    }
  }
  const form = element('form', '', 'mode-panel room-form');
  const displayName = playerName(), btn = button('Vào phòng', 'submit'), message = feedback();
  form.append(field('Tên người chơi', displayName), btn, message);
  const earlier = rooms.seats?.(route.roomId) ?? [];
  const returning = earlier.map(seat => {
    const again = button('Tiếp tục với tên ' + seat.name + (seat.host ? ' (Chủ phòng)' : ''));
    again.addEventListener('click', () => { saveSeat(route.roomId, seat.seatToken); renderRoom(catalog, route, signal); });
    return again;
  });
  const back = element('section', '', 'mode-panel returning');
  back.append(element('h2', 'Bạn đã có chỗ trong phòng này'), ...returning);
  replace('Phòng chơi', [backLink(), heading, ...(returning.length ? [back] : []), form], true);
  submitTask(form, btn, message, signal, async () => {
    if (!canStoreSeat()) throw new Error('Session storage unavailable');
    const result = await rooms.join({ roomId: route.roomId, inviteSecret: route.inviteSecret, displayName: displayName.value }, signal);
    if (signal.aborted) return;
    saveSeat(route.roomId, result.seatToken);
    showLobby(catalog, route, result, signal);
  });
}

function render(catalog) {
  routeController?.abort();
  roomHeader.replaceChildren();
  roomHeader.hidden = true;
  connection.hidden = true;
  homeNav.hidden = false;
  routeController = new AbortController();
  const { signal } = routeController;
  const route = parseRoute(location.hash);
  homeNav.removeAttribute('aria-current');
  if (route.kind === 'catalog') return renderCatalog(catalog);
  if (route.kind === 'game') {
    const game = catalog.games.find(item => item.id === route.gameId);
    if (game) return renderGame(game, signal);
  }
  if (route.kind === 'room') return renderRoom(catalog, route, signal);
  replace('Không tìm thấy', [backLink(), element('h1', 'Không tìm thấy game hoặc trang này.')], true);
}

// Only a convenience: without it pictures are downloaded as usual.
navigator.serviceWorker?.register(new URL('../sw.js', import.meta.url)).catch(() => {});
keepFresh({ inRoom: () => parseRoute(location.hash).kind === 'room' });
const fullScreen = screenButton(); if (fullScreen) homeNav.after(fullScreen);
try {
  const response = await fetch(catalogUrl);
  if (!response.ok) throw new Error('Catalog request failed');
  const catalog = validateCatalog(await response.json());
  render(catalog);
  window.addEventListener('hashchange', () => render(catalog));
} catch {
  replace('Không tải được danh sách', [element('h1', 'Không tải được danh sách game'), element('p', 'Vui lòng tải lại trang.'), link('Tải lại', location.pathname, 'button')]);
}
