/** Waterline runtime. Authority owns rules and RNG. No protected game content. */
const crewColors=['#24605b','#8d513d','#7256a3','#487743'];
const errors={
  NOT_AUTHORIZED:'Chưa đến lượt bạn hoặc hành động không hợp lệ.', INVALID_TARGET:'Ô này không thể thực hiện hành động.',
  STALE_REVISION:'Trạng thái vừa thay đổi. Hãy thử lại.', UNDO_BOUNDARY:'Không thể quay lại trước mốc khóa.',
  ROOM_NOT_FOUND:'Phòng đã đóng.', INVALID_OPTION:'Lựa chọn không hợp lệ.', SELECTION_CLOSED:'Setup đã hoàn tất.'
};
function el(tag,text='',cls=''){const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node;}
const report=code=>errors[code]??('Lỗi: '+(code||'MẤT KẾT NỐI'));
function button(text,id,click,cls='wl-action'){const b=el('button',text,cls);b.type='button';b.dataset.action=id;b.addEventListener('click',click);return b;}
const targetName=tile=>tile.type==='reservoir'?'Hồ chứa':tile.type==='depot'?'Trạm gốc':'Ô dự án';
export function mount(root,context){
  const stylesheet=el('link');stylesheet.rel='stylesheet';stylesheet.href=new URL('style.css',import.meta.url).href;document.head.append(stylesheet);
  root.classList.add('waterline');
  const status=el('span','Đang tải ván…'), objective=el('strong'), round=el('span'), turn=el('span');
  const summary=el('div','','wl-summary');summary.append(objective,round,turn,status);
  const result=el('section','','wl-result');result.hidden=true;
  const roster=el('div','','wl-roster'), side=el('aside','','wl-side');side.append(el('h2','Đội phục hồi'),roster);
  const guide=el('aside','','wl-guide'), guidance=el('p','Đang tải…','wl-status'), actions=el('div','','wl-actions');
  const info=el('div','','wl-instruction'), eventBanner=el('p','Chưa có sự kiện.','wl-event');eventBanner.setAttribute('role','status');
  const feedback=el('p','','wl-feedback');feedback.setAttribute('role','status');
  const retry=button('Gửi lại lệnh','retry',()=>transmit());retry.hidden=true;
  const roleButton=button('Chọn chuyên môn','choose-role',()=>{if(!dialog.open)dialog.showModal();},'button');
  const dialog=el('dialog','','wl-dialog');dialog.setAttribute('aria-label','Chọn chuyên môn');
  const roleChoices=el('div');dialog.append(el('h2','Chọn kín chuyên môn'),el('p','Chọn một vai trò. Có thể đổi cho tới khi cả đội đã chọn.'),roleChoices,button('Đóng','close-role',()=>dialog.close()));
  guide.append(el('h2','Hướng dẫn'),guidance,roleButton,actions,info,eventBanner,feedback,retry);
  const map=el('div','','wl-map');map.setAttribute('aria-label','Bản đồ mạng nước 5 nhân 5');
  const tiles=Array.from({length:25},(_,i)=>{
    const tile=el('button','','wl-tile');tile.type='button';tile.dataset.cell=String(i);tile.disabled=true;
    tile.addEventListener('click',()=>chooseCell(i));map.append(tile);return tile;
  });
  const legend=el('div','','wl-legend');legend.append(el('span','Ổn định','wl-chip'),el('span','Hư hỏng 1','wl-chip warn'),el('span','Hư hỏng 2','wl-chip bad'),el('span','Hồ chứa / trạm gốc'));
  const mapShell=el('section','','wl-map-shell');mapShell.append(map,legend);
  const layout=el('div','','wl-layout');layout.append(side,guide,mapShell);
  root.append(summary,result,layout,dialog);

  let current=null, pending=null, sending=false, refreshing=false, loaded=false, disposed=false, requiredRevision=0, selected='REPAIR';
  let pollTimer, eventTimer, animating=false, animatedCell=null, presentationRoles=null;
  const queue=[], received=new Set(), actionButtons=new Map();
  const active=()=>!disposed&&!context.signal.aborted;
  const nameFor=id=>current?.state.crews.find(c=>c.id===id)?.name??'Đội';
  const roleFor=id=>current?.state.roles.find(r=>r.id===id)?.label??'Chưa chọn';
  const blocked=()=>!!pending||sending||current.revision<requiredRevision||animating||queue.length>0;
  function chooseCell(cell){
    if(!active()||!current||blocked())return;
    const action=current.state.actions.find(a=>a.kind===selected&&a.enabled&&a.target==='cell');
    if(action?.targets.includes(cell))send(action.kind,{cell});
  }
  function clickAction(kind){
    if(!current||blocked())return;
    const action=current.state.actions.find(a=>a.kind===kind&&a.enabled);
    if(!action)return;
    if(action.target==='cell'){selected=kind;render();}else send(kind,{});
  }
  function eventText(e){
    const p=e.payload;
    switch(e.kind){
      case 'SETUP_SUBMITTED':return nameFor(p.actorId)+' đã chọn kín.';
      case 'SETUP_PRIVATE':return 'Bạn đã chọn '+roleFor(p.role)+'.';
      case 'SETUP_REVEALED':return 'Cả đội đã chọn. Đang phân công chuyên môn.';
      case 'ROLE_ASSIGNED':return nameFor(p.actorId)+' — '+roleFor(p.role)+'.';
      case 'SETUP_COMPLETED':return 'Thiết lập hoàn tất.';
      case 'TURN_STARTED':return 'Vòng '+p.round+': đến lượt '+nameFor(p.actorId)+'.';
      case 'TURN_ENDED':return nameFor(p.actorId)+' đã kết thúc lượt.';
      case 'CREW_MOVED':return nameFor(p.actorId)+' di chuyển tới ô '+(p.cell+1)+'.';
      case 'SUPPLIES_RECOVERED':return nameFor(p.actorId)+' thu hồi '+p.amount+' vật tư.';
      case 'PUMP_RESOLVED':return 'Bơm thử nghiệm: giảm '+p.result+' hư hỏng.';
      case 'SITE_REPAIRED':return 'Ô '+(p.cell+1)+': hư hỏng '+p.before+' → '+p.after+'.';
      case 'STORM_STARTED':return 'Bão làm suy yếu '+p.strength+' ô dự án.';
      case 'STORM_HIT':return 'Bão: ô '+(p.cell+1)+' hư hỏng '+p.before+' → '+p.after+'.';
      case 'STORM_ENDED':return 'Bão đã qua.';
      case 'UNDONE':return 'Đã hoàn tác hành động.';
      case 'GAME_ENDED':return p.phase==='won'?'Cả đội đã mở lại mạng nước!':'Đã hết thời gian phục hồi.';
      default:return e.kind;
    }
  }
  function playNext(){
    if(!active()||animating||!queue.length)return;
    animating=true;const e=queue.shift();
    eventBanner.textContent=eventText(e);eventBanner.classList.add('running');
    if(e.kind==='ROLE_ASSIGNED')presentationRoles?.add(e.payload.actorId);
    if(e.kind==='SETUP_COMPLETED')presentationRoles=null;
    animatedCell=Number.isInteger(e.payload?.cell)?e.payload.cell:null;
    render();
    if(animatedCell!==null)tiles[animatedCell]?.classList.add('flash');
    eventTimer=setTimeout(()=>{
      if(animatedCell!==null)tiles[animatedCell]?.classList.remove('flash');
      animatedCell=null;animating=false;eventBanner.classList.remove('running');render();playNext();
    },['PUMP_RESOLVED','STORM_HIT','ROLE_ASSIGNED','GAME_ENDED'].includes(e.kind)?800:440);
  }
  function visualBoard(state){
    const board=state.tiles.map(t=>({...t}));
    // Show unplayed automatic/event deltas in sequence rather than exposing final tile values all at once.
    for(let i=queue.length-1;i>=0;i--){
      const e=queue[i];if(['SITE_REPAIRED','STORM_HIT'].includes(e.kind)&&Number.isInteger(e.payload.before))board[e.payload.cell].stress=e.payload.before;
    }
    return board;
  }
  function render(){
    if(!current||!active())return;
    const s=current.state, setup=s.phase==='setup', terminal=['won','lost'].includes(s.phase), yours=s.activeId===context.sessionId;
    const busy=blocked(), canAct=s.phase==='action'&&yours&&!busy, board=visualBoard(s);
    root.dataset.revision=String(current.revision);root.dataset.phase=s.phase;root.dataset.round=String(s.round);root.dataset.stable=String(s.stable);root.dataset.connected=String(s.connected);
    objective.textContent='Ổn định '+board.filter(t=>t.type==='site'&&t.stress===0).length+'/'+s.goal+' ô • '+(busy?'Đang cập nhật mạng':s.connected?'Hai hồ đã nối':'Hai hồ chưa nối');
    round.textContent='Vòng '+s.round+'/'+s.maxRounds;
    turn.textContent=setup?'Thiết lập':s.phase==='action'?'Lượt: '+nameFor(s.activeId)+' • '+s.ap+' AP':'Kết thúc ván';
    status.textContent=busy?'Đang xử lý…':terminal?'Ván đã kết thúc':setup?'Chọn chuyên môn':yours?'Đến lượt bạn':'Chờ '+nameFor(s.activeId);
    const own=s.selection.participants.find(p=>p.actorId===context.sessionId);
    guidance.textContent=setup?(own?.selected?'Đã chọn '+roleFor(own.selected)+'. Có thể đổi khi đang chờ.':'Chọn chuyên môn của bạn.') :
      terminal?'Ván đã kết thúc.':busy?'Đang trình bày sự kiện.':yours?'Chọn hành động rồi chọn ô hợp lệ.':'Người chơi khác đang hành động.';
    dialog.hidden=!setup;if(!setup&&dialog.open)dialog.close();
    roleButton.hidden=!setup;roleButton.disabled=busy;
    if(setup){
      roleChoices.replaceChildren(...s.roles.map(role=>{
        const b=button('','role-'+role.id,()=>{dialog.close();send('SELECT_ROLE',{selectionId:s.selection.selectionId,optionId:role.id});},'wl-role');
        b.append(el('b',role.label),el('small',role.description));b.disabled=busy;b.classList.toggle('selected',own?.selected===role.id);b.setAttribute('aria-pressed',String(own?.selected===role.id));return b;
      }));
    }
    for(const action of s.actions){
      if(!actionButtons.has(action.kind)){const b=button('',action.kind.toLowerCase(),()=>clickAction(action.kind));actionButtons.set(action.kind,b);actions.append(b);}
      const b=actionButtons.get(action.kind);b.textContent=action.label+(action.ap||action.supplies?' · '+action.ap+' AP'+(action.supplies?' / '+action.supplies+' VT':''):'');
      b.disabled=!canAct||!action.enabled;b.classList.toggle('selected',action.kind===selected&&action.target==='cell');
    }
    for(const [kind,b] of actionButtons)b.hidden=setup||terminal||!s.actions.some(a=>a.kind===kind);
    const chosen=s.actions.find(a=>a.kind===selected&&a.enabled&&a.target==='cell');
    const help=s.actions.find(a=>a.kind===selected);
    info.replaceChildren(el('b',setup?'Mục tiêu ván':help?.label??'Mục tiêu ván'),el('p',setup?'Ổn định đủ '+s.goal+' ô dự án và tạo đường liên tục giữa hai hồ. Có 5 vòng trước khi hết thời gian.':help?.description??'Kết nối hai hồ qua các ô ổn định, đồng thời đạt số ô mục tiêu.'));
    if(!setup&&!terminal)info.append(el('p','Kết thúc lượt: không thể quay lại sau hành động này.','wl-warning'));
    retry.hidden=!pending||sending;
    roster.replaceChildren(...s.crews.map((crew,i)=>{
      const p=el('div','','wl-person');p.style.setProperty('--crew-color',crewColors[i]);p.classList.toggle('active',crew.id===s.activeId);
      const row=s.selection.participants.find(x=>x.actorId===crew.id);
      const role=setup?(row.status==='submitted'?'Đã chọn kín':'Chờ chọn'):presentationRoles&&!presentationRoles.has(crew.id)?'Chờ xử lý':roleFor(crew.role);
      p.append(el('b',crew.name+(crew.id===context.sessionId?' (Bạn)':'')+(context.players?.get(crew.id)?.status==='offline'?' · Mất kết nối':'')),el('small',role),el('span','VT: '+crew.supplies+(crew.id===s.activeId?' • AP: '+s.ap:'')));return p;
    }));
    for(const tile of board){
      const b=tiles[tile.id];b.dataset.stress=String(tile.stress);b.dataset.type=tile.type;
      const legal=canAct&&chosen?.targets.includes(tile.id);
      b.disabled=!legal;b.classList.toggle('legal',!!legal);b.classList.toggle('route',tile.stress===0);
      const markers=el('div','','wl-crew-markers');
      for(const [i,c] of s.crews.entries())if(c.position===tile.id){const mark=el('span',String(i+1),'wl-crew-marker');mark.title=c.name;mark.style.setProperty('--crew-color',crewColors[i]);markers.append(mark);}
      b.replaceChildren(el('small','Ô '+(tile.id+1)),el('b',targetName(tile)),el('span',tile.type==='site'?(tile.stress?'H'+tile.stress:'Ổn định'):'●','wl-condition'),markers);
      b.setAttribute('aria-label','Ô '+(tile.id+1)+', '+targetName(tile)+', hư hỏng '+tile.stress);
    }
    result.hidden=!terminal||busy;
    if(terminal){result.classList.toggle('lost',s.phase==='lost');result.replaceChildren(el('h2',s.phase==='won'?'THẮNG — Mạng nước đã khôi phục':'THUA — Hết 5 vòng'),el('p','Ổn định '+s.stable+'/'+s.goal+' ô. '+(s.connected?'Đã kết nối hai hồ.':'Chưa kết nối hai hồ.')));}
  }
  async function refresh(){
    if(!active()||refreshing)return;
    refreshing=true;
    try{
      const r=await context.read(current?.revision??0);if(!active()||(current&&r.view.revision<current.revision))return;
      if(loaded&&current?.state.phase==='setup'&&r.view.state.phase==='action')presentationRoles=new Set();
      current=r.view;
      for(const e of r.events)if(!received.has(e.id)){received.add(e.id);if(loaded)queue.push(e);}
      loaded=true;render();playNext();
    }catch(e){if(active())feedback.textContent=report(e.code);if(['ROOM_NOT_FOUND','UNAUTHORIZED'].includes(e.code)){disposed=true;tiles.forEach(b=>b.disabled=true);actionButtons.forEach(b=>b.disabled=true);roleButton.disabled=true;if(dialog.open)dialog.close();}}
    finally{refreshing=false;}
  }
  async function send(kind,payload){if(!active()||!current||pending||sending)return;pending={commandId:crypto.randomUUID(),expectedRevision:current.revision,kind,payload};await transmit();}
  async function transmit(){
    if(!active()||!pending||sending)return;sending=true;render();
    try{const {receipt}=await context.submit(pending);if(!active())return;pending=null;
      if(receipt.status==='committed'){requiredRevision=receipt.revision;feedback.textContent='';}else feedback.textContent=report(receipt.code);
      await refresh();
    }catch(e){if(active())feedback.textContent='Chưa nhận được xác nhận. Gửi lại cùng lệnh để tránh xử lý trùng.';}
    finally{sending=false;render();}
  }
  async function loop(){if(!active())return;await refresh();if(active())pollTimer=setTimeout(loop,550);}
  loop();
  return {dispose(){disposed=true;clearTimeout(pollTimer);clearTimeout(eventTimer);queue.length=0;if(dialog.open)dialog.close();stylesheet.remove();}};
}
