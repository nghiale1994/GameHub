/** Original local integration scenario; this file is never part of the public build. */
const labels = {
  NOT_AUTHORIZED: 'Không phải lượt của bạn hoặc ván đã kết thúc.',
  CELL_OCCUPIED: 'Trạm đã được kích hoạt.', NO_ACTIONS: 'Đã hết hành động.',
  STALE_REVISION: 'Trạng thái đã thay đổi. Hãy thử lại.',
  UNDO_BOUNDARY: 'Đã khóa hoàn tác sau khi kết thúc lượt.',
  UNDO_NOT_OWNER: 'Không thể hoàn tác hành động của người khác.',
  INVALID_OPTION: 'Lựa chọn không hợp lệ.', SELECTION_CLOSED: 'Bước chọn đã kết thúc.',
  UNDO_FORBIDDEN: 'Không thể hoàn tác.',
  ROOM_NOT_FOUND: 'Phòng đã đóng.', UNAUTHORIZED: 'Phiên tham gia không còn hợp lệ.'
};
const report = code => labels[code] ?? ('Lỗi: ' + code);
const el = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text) e.textContent = text; if (cls) e.className = cls;
  return e;
};
function btn(text, action, id) {
  const b = el('button', text, 'button'); b.type = 'button';
  if (id) b.dataset.action = id; b.addEventListener('click', action); return b;
}
export function mount(root, context) {
  const style = el('style');
  style.textContent = '.game-runtime [hidden]{display:none!important}.sg-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(230px,300px);gap:24px}.sg-board{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.sg-node{aspect-ratio:1;min-width:0;border:1px solid #96a99d;background:#f3f7f4;border-radius:12px;color:#22382b;display:grid;place-content:center;gap:5px;text-align:center;font:inherit;cursor:pointer}.sg-node.selected{outline:3px solid #315d8d;outline-offset:-3px;background:#e6effa}.sg-dialog{width:min(90vw,440px);border:1px solid #96a99d;border-radius:12px;padding:20px}.sg-dialog::backdrop{background:#172c2966}.sg-option-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.sg-option-list .button{margin:0}.sg-node.activated{background:#d0ead4;border-color:#467e50}.sg-node:disabled{cursor:default}.sg-node strong{font-size:clamp(1.1rem,3vw,2rem)}.sg-control{display:flex;flex-wrap:wrap;gap:8px;margin-block:10px}.sg-control .button{margin:0}.sg-control .chosen{outline:3px solid #7a9b7e;outline-offset:2px}.sg-summary{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:baseline}.sg-summary strong{font-size:1.7rem}.sg-status,.sg-event{padding:10px;background:#e9f1e9;border-radius:8px;min-height:40px}.sg-event{background:#f4efe2}.sg-history{max-height:265px;overflow:auto;padding-left:23px}.sg-history li{padding:5px 0}.sg-player{border-bottom:1px solid #dce5dd;padding:6px 0}.sg-player.active{font-weight:700;color:#287341}.sg-anim{animation:sgflash .5s ease-out}@keyframes sgflash{from{background:#fee4a4;transform:scale(.98)}to{background:#d0ead4;transform:scale(1)}}@media(max-width:700px){.sg-layout{grid-template-columns:1fr}.sg-node{aspect-ratio:1.3}.sg-summary strong{font-size:1.3rem}}@media(prefers-reduced-motion:reduce){.sg-anim{animation:none}}';
  const summary = el('div', '', 'sg-summary');
  const score = el('strong'), turn = el('p'); summary.append(score, turn);
  const status = el('p', 'Đang tải ván…', 'sg-status'); status.setAttribute('role', 'status');
  const board = el('div', '', 'sg-board'); board.setAttribute('aria-label', 'Lưới trạm tín hiệu');
  const nodes = Array.from({ length: 9 }, (_, i) => {
    const node = el('button', '', 'sg-node');
    node.type = 'button'; node.dataset.cell = String(i); node.disabled = true;
    node.addEventListener('click', () => chooseCell(i));
    board.append(node); return node;
  });
  const actions = el('div', '', 'sg-control');
  let mode = 'STEADY';
  const steady = btn('Ổn định +1', () => { mode = 'STEADY'; update(); }, 'steady');
  const pulse = btn('Thử tín hiệu (0/2/3)', () => { mode = 'PULSE'; update(); }, 'pulse');
  const chooseList = btn('Chọn trạm trong danh sách', () => {
    if (!dialog.open && !chooseList.disabled) dialog.showModal();
  }, 'setup-list');
  actions.append(steady, pulse, chooseList);
  const dialog = el('dialog', '', 'sg-dialog'); dialog.setAttribute('aria-label', 'Danh sách trạm hiệu chỉnh');
  const optionList = el('div', '', 'sg-option-list');
  dialog.append(el('h2','Chọn trạm hiệu chỉnh'), optionList, btn('Đóng', () => dialog.close(), 'close-list'));
  const undo = btn('Hoàn tác', () => send('UNDO', {}), 'undo');
  const end = btn('Kết thúc lượt', () => send('END_TURN', {}), 'end-turn');
  const retry = btn('Gửi lại lệnh', () => transmit(), 'retry'); retry.hidden = true;
  const commands = el('div', '', 'sg-control'); commands.append(undo, end, retry);
  const eventBanner = el('p', 'Chưa có sự kiện.', 'sg-event'); eventBanner.setAttribute('aria-live', 'polite');
  const feedback = el('p', '', 'feedback'); feedback.setAttribute('role','status');
  const roster = el('div');
  const history = el('ol', '', 'sg-history');
  const left = el('section'); left.append(summary, status, actions, board, commands, eventBanner, feedback);
  const right = el('aside'); right.append(el('h2','Người chơi'), roster, el('h2','Lịch sử'), history);
  const layout = el('div', '', 'sg-layout'); layout.append(left, right);
  root.append(style, dialog, el('p','Lab nguyên bản: 2 người, 4 lượt, 2 hành động mỗi lượt. Chọn cách kích hoạt, sau đó chọn trạm trống. Đủ 12 tín hiệu khi kết thúc lượt để thắng.'), layout);

  let current = null, pending = null, sending = false, requiredRevision = 0, refreshing = false, disposed = false, timer, eventTimer;
  const messages = [], playback = [], presented = new Set();
  let animating = false, loaded = false, presentation = null;
  const active = () => !disposed && !context.signal.aborted;
  const nameFor = id => current?.state.players.find(p => p.id === id)?.name ?? '?';
  function chooseCell(i) {
    if (!current) return;
    if (current.state.outcome === 'setup') {
      if (dialog.open) dialog.close();
      return send('SELECT_CALIBRATION', { selectionId: current.state.selection.selectionId, optionId: 'node-' + i });
    }
    return send(mode, { cell: i });
  }
  function eventText(e) {
    const p = e.payload;
    if (e.kind === 'SETUP_SELECTION_SUBMITTED') return nameFor(p.actorId) + ' đã chọn kín.';
    if (e.kind === 'SETUP_PRIVATE_SELECTION') return 'Bạn đã chọn trạm ' + (Number(p.optionId.slice(5))+1) + '.';
    if (e.kind === 'SETUP_REVEALED') return 'Cả hai đã chọn. Bắt đầu lật và xử lý theo thứ tự.';
    if (e.kind === 'RESOLUTION_STARTED') return 'Đang xử lý lựa chọn của ' + nameFor(p.actorId) + '.';
    if (e.kind === 'CALIBRATION_ASSIGNED') return nameFor(p.actorId) + ' hiệu chỉnh trạm ' + (p.cell+1) + '.';
    if (e.kind === 'RESOLUTION_COMPLETED') return nameFor(p.actorId) + ' đã xử lý xong.';
    if (e.kind === 'SETUP_COMPLETED') return 'Thiết lập hoàn tất.';
    if (e.kind === 'CALIBRATION_BONUS') return 'Thưởng hiệu chỉnh: +' + p.value;
    if (e.kind === 'PULSE_RESOLVED') return 'Tín hiệu ngẫu nhiên: +' + p.value;
    if (e.kind === 'NODE_ACTIVATED') return nameFor(p.by) + ' kích hoạt trạm ' + (p.cell + 1) + ': +' + p.value;
    if (e.kind === 'TURN_ENDED') return nameFor(p.by) + ' kết thúc lượt ' + p.turn;
    if (e.kind === 'TURN_STARTED') return 'Lượt ' + p.turn + ': ' + nameFor(p.player);
    if (e.kind === 'UNDO' || e.kind === 'UNDONE') return 'Hoàn tác bước revision ' + p.revision + '.';
    if (e.kind === 'GAME_ENDED') return p.outcome === 'won' ? 'Cả đội thắng!' : 'Cả đội thua.';
    return e.kind;
  }
  function playNext() {
    if (!active() || animating || !playback.length) return;
    animating = true; const e = playback.shift();
    eventBanner.textContent = eventText(e); presented.add(e.id);
    if (presentation) {
      if (e.kind === 'RESOLUTION_STARTED') presentation.status.set(e.payload.actorId, 'processing');
      if (e.kind === 'CALIBRATION_ASSIGNED') presentation.assigned.add(e.payload.actorId);
      if (e.kind === 'RESOLUTION_COMPLETED') presentation.status.set(e.payload.actorId, 'done');
      if (e.kind === 'SETUP_COMPLETED') presentation = null;
    }
    const cell = nodes[e.payload?.cell];
    if (cell) cell.classList.add('sg-anim');
    update();
    eventTimer = setTimeout(() => {
      if (cell) cell.classList.remove('sg-anim');
      animating = false; update(); playNext();
    }, ['PULSE_RESOLVED','SETUP_REVEALED','CALIBRATION_ASSIGNED'].includes(e.kind) ? 700 : 420);
  }
  function update() {
    if (!current || !active()) return;
    const s = current.state;
    root.dataset.revision = String(current.revision);
    root.dataset.signal = String(s.signal);
    root.dataset.turn = String(s.turn);
    root.dataset.outcome = s.outcome;
    score.textContent = s.signal + ' / ' + s.target + ' tín hiệu';
    turn.textContent = 'Lượt ' + s.turn + '/' + s.maxTurns + ' | Còn ' + s.remaining + ' hành động';
    const setup = s.outcome === 'setup';
    const ownSelection = s.selection.participants.find(p => p.actorId === context.sessionId);
    const yours = s.activePlayerId === context.sessionId;
    const blocked = !!pending || sending || current.revision < requiredRevision || animating || playback.length > 0;
    const allowed = s.outcome === 'playing' && yours && !blocked && !presentation;
    const setupAllowed = setup && !blocked;
    status.textContent = setup ? (ownSelection?.status === 'submitted' ?
      'Đã chọn kín. Có thể đổi trạm trong khi chờ người kia.' : 'Chọn kín một trạm hiệu chỉnh. Khi cả hai chọn, game tự lật.') :
      presentation ? 'Đang xử lý thiết lập…' : s.outcome === 'won' ? 'Cả đội thắng!' : s.outcome === 'lost' ? 'Cả đội thua.' :
      (yours ? 'Đến lượt bạn.' : 'Đang chờ lượt của ' + nameFor(s.activePlayerId) + '.');
    if (setup) turn.textContent = 'Thiết lập: ' + s.selection.participants.filter(p=>p.status==='submitted').length + '/2 đã chọn';
    steady.hidden = pulse.hidden = setup || !!presentation;
    chooseList.hidden = !setup;
    chooseList.disabled = !setupAllowed;
    if (!setup && dialog.open) dialog.close();
    if (setup) optionList.replaceChildren(...(ownSelection?.options ?? []).map(option => {
      const cell = Number(option.slice(5));
      const b = btn('Trạm ' + (cell+1), () => chooseCell(cell), 'setup-option-' + cell);
      b.disabled = !setupAllowed; b.setAttribute('aria-pressed', String(ownSelection?.selected === option)); return b;
    }));
    steady.disabled = pulse.disabled = !allowed || s.remaining < 1;
    steady.classList.toggle('chosen', mode === 'STEADY'); pulse.classList.toggle('chosen', mode === 'PULSE');
    steady.setAttribute('aria-pressed', String(mode === 'STEADY')); pulse.setAttribute('aria-pressed', String(mode === 'PULSE'));
    undo.disabled = !allowed || !s.undoable; end.disabled = !allowed;
    undo.hidden = end.hidden = setup || !!presentation;
    retry.hidden = !pending || sending;
    for (const [i,n] of nodes.entries()) {
      const value = s.nodes[i];
      n.disabled = setup ? !setupAllowed : !allowed || !s.remaining || value !== null;
      n.classList.toggle('activated', value !== null);
      n.classList.toggle('selected', setup && ownSelection?.selected === 'node-' + i);
      const calibrated = s.calibration.filter(c => c.cell === i && (!presentation || presentation.assigned.has(c.actorId)));
      n.replaceChildren(el('span', 'Trạm ' + (i + 1)),
        el('strong', value === null ? (setup && ownSelection?.selected === 'node-' + i ? 'Đã chọn' : '-') : '+' + value.value),
        el('small', value ? nameFor(value.owner) : calibrated.length ? 'Hiệu chỉnh: ' + calibrated.map(c => nameFor(c.actorId)).join(', ') : 'Trống'));
      n.setAttribute('aria-label', 'Trạm ' + (i+1) + (value ? ', đã kích hoạt' : ', trống'));
    }
    roster.replaceChildren(...s.players.map(p => {
      const row = s.selection.participants.find(x=>x.actorId===p.id);
      const phaseStatus = setup ? row.status : presentation ? presentation.status.get(p.id) : null;
      const label = ({waiting:setup ? 'Chờ chọn' : 'Chờ xử lý',submitted:'Đã chọn kín',processing:'Đang xử lý',done:'Đã xong'})[phaseStatus] ?? '';
      const line = el('p', p.name + (p.id === context.sessionId ? ' (Bạn)' : '') +
        (label ? ' - ' + label : p.id === s.activePlayerId && s.outcome === 'playing' ? ' - Đang chơi' : ''), 'sg-player');
      line.dataset.actor = p.id; line.dataset.setupStatus = phaseStatus ?? '';
      line.classList.toggle('active', phaseStatus === 'processing' || (!phaseStatus && p.id === s.activePlayerId));
      return line;
    }));
    history.replaceChildren(...messages.filter(e=>presented.has(e.id)).slice(-18).map(e => el('li', eventText(e))));
  }
  async function refresh() {
    if (!active() || refreshing) return;
    refreshing = true;
    try {
      const result = await context.read(current?.revision ?? 0);
      if (!active() || (current && result.view.revision < current.revision)) return;
      if (loaded && current?.state.outcome === 'setup' && result.view.state.outcome === 'playing') {
        presentation = { status: new Map(result.view.state.players.map(p=>[p.id,'waiting'])), assigned: new Set() };
      }
      current = result.view;
      for (const e of result.events) if (!messages.some(old => old.id === e.id)) {
        messages.push(e);
        if (loaded) playback.push(e); else presented.add(e.id);
      }
      loaded = true;
      update(); playNext();
    } catch (e) {
      if (active() && !pending) feedback.textContent = report(e.code ?? 'SERVICE_UNAVAILABLE');
      if (['ROOM_NOT_FOUND','UNAUTHORIZED'].includes(e.code)) { if(dialog.open) dialog.close(); disposed = true; nodes.forEach(n=>n.disabled=true); steady.disabled=pulse.disabled=undo.disabled=end.disabled=retry.disabled=chooseList.disabled=true; }
    } finally { refreshing = false; }
  }
  async function send(kind, payload) {
    if (!active() || !current || pending || sending) return;
    pending = { commandId: crypto.randomUUID(), expectedRevision: current.revision, kind, payload };
    await transmit();
  }
  async function transmit() {
    if (!active() || !pending || sending) return;
    sending = true; update();
    try {
      const { receipt } = await context.submit(pending);
      if (!active()) return;
      pending = null;
      if (receipt.status === 'committed') { requiredRevision = receipt.revision; feedback.textContent = ''; }
      else feedback.textContent = report(receipt.code);
      await refresh();
    } catch (e) {
      if (active()) feedback.textContent = 'Chưa nhận được phản hồi. Gửi lại cùng lệnh để tránh trùng.';
    } finally { sending = false; update(); }
  }
  async function loop() {
    if (!active()) return;
    await refresh();
    if (active()) timer = setTimeout(loop, 600);
  }
  loop();
  return { dispose() { if(dialog.open) dialog.close(); disposed = true; clearTimeout(timer); clearTimeout(eventTimer); playback.length=0; } };
}
