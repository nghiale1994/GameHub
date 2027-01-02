import { createStage,menuIcon } from './stage-view.js';
import { drawBoardMarks } from './board-marks.js';
import { createActionSession } from './action-session.js';
import { createSound } from './sound.js';
import { axialBoardLayout } from './board-layout.js';
import { createBoardMotion,createBoardPings } from './board-motion.js';
import { defaultEventDuration } from './presentation.js';

const el=(tag,text='',cls='')=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,action,click,disabled=false)=>{const b=el('button',text,'gh-button');b.type='button';b.dataset.action=action;b.disabled=disabled;b.addEventListener('click',click);return b;};
const storageOf=()=>{try{return globalThis.localStorage??null;}catch{return null;}};
const array=x=>Array.isArray(x)?x:[];
const findAction=(state,kind)=>array(state?.legalActions).find(a=>a.kind===kind);
const formatCosts=(costs,label)=>array(costs).map(c=>`${Math.abs(c.amount)} ${label(c.resourceId)}`).join(' + ');
const randomText={none:'Không có yếu tố ngẫu nhiên',roll:'Có tung xúc xắc',sample:'Có chọn ngẫu nhiên',conditional:'Có thể có yếu tố ngẫu nhiên'};
const lockText='(không thể quay lại sau hành động này)';

/** Use only the visible event payload, not the future authoritative board.
 * Games with another projection schema can pass a custom display reducer. */
export function reduceProjectedBoard(state,event){
  const p=event.payload??{};
  if(Array.isArray(state.world?.resolvingCards)){
    if(event.kind==='DECK_CARD_REVEALED'&&typeof p.sequenceId==='string'&&p.card?.id&&typeof p.card.label==='string')state.world.resolvingCards=[...state.world.resolvingCards.filter(r=>r.sequenceId!==p.sequenceId),structuredClone(p)];
    if(event.kind==='DECK_CARD_RESOLVED')state.world.resolvingCards=state.world.resolvingCards.filter(r=>r.sequenceId!==p.sequenceId||r.card.id!==p.card?.id);
  }
  if(event.kind.startsWith('EFFECT_')&&typeof p.batchId==='string'&&Array.isArray(p.actorStatuses)){
    const batches=array(state.effectBatches).filter(b=>b.batchId!==p.batchId);
    state.effectBatches=[...batches,structuredClone(p)];
  }
  if(event.kind==='PHASE_ENTERED')state.effectBatches=array(state.effectBatches).filter(b=>array(b.actorStatuses).some(x=>x.status!=='done'));
  if(event.kind==='SETUP_BOARD_READY'&&state?.world&&Array.isArray(p.board?.tiles)&&Array.isArray(p.board?.pieces)){state.world.board=structuredClone(p.board);return state;}
  const board=state?.world?.board;if(!board||!Array.isArray(board.tiles)||!Array.isArray(board.pieces))return state;
  const piece=board.pieces.find(x=>x.id===p.pieceId),tile=board.tiles.find(x=>x.id===p.tileId);
  switch(event.kind){
    case 'PIECE_MOVED':case 'PIECE_RELOCATED':if(piece&&board.tiles.some(x=>x.id===p.to))piece.tileId=p.to;break;
    case 'PIECE_PLACED':if(!piece&&typeof p.pieceId==='string'&&typeof p.definitionId==='string'&&tile)board.pieces.push({id:p.pieceId,definitionId:p.definitionId,tileId:p.tileId,...(typeof p.ownerId==='string'?{ownerId:p.ownerId}:{}),...(typeof p.label==='string'?{label:p.label}:{}),...(typeof p.assetId==='string'?{assetId:p.assetId}:{}),...(Number.isSafeInteger(p.count)&&p.count>0?{count:p.count}:{}),...(Number.isFinite(p.rotationDeg)?{rotationDeg:p.rotationDeg}:{})});break;
    case 'PIECE_REMOVED':if(piece)board.pieces=board.pieces.filter(x=>x.id!==p.pieceId);break;
    case 'CELL_COUNTER_CHANGED':if(tile&&tile.counters&&typeof p.counterId==='string'&&Object.hasOwn(tile.counters,p.counterId)&&Number.isSafeInteger(p.after))tile.counters[p.counterId]=p.after;break;
    case 'TERRAIN_CHANGED':if(tile&&typeof p.after==='string'){tile.terrainId=p.after;delete tile.terrainLabel;delete tile.assetId;}break;
    case 'DOTW_ENGINE_BEAT':{
      if(Array.isArray(p.markers)){const ids=new Set(p.markers.map(m=>m.id));board.edgeMarkers=[...array(board.edgeMarkers).filter(m=>!ids.has(m.id)),...structuredClone(p.markers)];}
      break;
    }
    case 'EDGE_MARKER_CHANGED':{
      const markers=Array.isArray(board.edgeMarkers)?board.edgeMarkers:[];
      if(typeof p.markerId!=='string')break;
      if(p.operation==='remove'){board.edgeMarkers=markers.filter(x=>x.id!==p.markerId);break;}
      const m=p.marker;
      if(p.operation==='upsert'&&m?.id===p.markerId&&typeof m.from==='string'&&typeof m.to==='string'&&m.from!==m.to&&board.tiles.some(x=>x.id===m.from)&&board.tiles.some(x=>x.id===m.to)){
        board.edgeMarkers=[...markers.filter(x=>x.id!==m.id),structuredClone(m)];
      }
      break;
    }
    case 'PIECE_STAT_CHANGED':if(piece&&piece.data&&typeof p.field==='string'&&Object.hasOwn(piece.data,p.field)&&Number.isSafeInteger(p.after))piece.data[p.field]=p.after;break;
  }return state;
}

const eventNames={SOLO_HAND_DEALT:'Rút 3 lá vào Tay bài chung',SETUP_CAMP_CONFIRMED:'Đã chốt trại khởi đầu',DOTW_CORE_RESTORED:"Lõi đã được phục hồi",DECK_DRAW_STARTED:'Đang rút bài',DECK_CARD_REVEALED:'Lật bài',DECK_CARD_RESOLVED:'Đã xử lý lá bài',DECK_REFILLED:'Bổ sung bộ bài',DECK_DRAW_SKIPPED:'Bỏ qua rút bài: bộ bài trống',ACTOR_RETIRED:'Không còn lượt',DIGITAL_PASSIVES_CHANGED:"Thay đổi kỹ năng duy trì",ORDER_CHOICE_COMMITTED:"Đã chốt lựa chọn",CARD_RANDOM_SELECTED:"Game đang chọn lá bài",DIGITAL_SELECTION_OPENED:'Bắt đầu chọn Thủ vệ',SELECTION_OWN_UPDATED:'Đã gửi lá của bạn',PUBLIC_SELECTION_CHANGED:'Lựa chọn phe đã thay đổi',PUBLIC_SELECTION_FINALIZED:'Đã chốt các phe',SELECTION_SUBMITTED:'Đã gửi lựa chọn kín',SELECTION_REVEALED:'Lật các lá đã chọn',EFFECT_BATCH_STARTED:'Bắt đầu xử lý hiệu ứng',EFFECT_STARTED:'Đang xử lý hiệu ứng',EFFECT_COMPLETED:'Đã xử lý hiệu ứng',EFFECT_BATCH_ORDERED:'Thứ tự xử lý đã thay đổi',EFFECT_BATCH_COMPLETED:'Đã xử lý hết hiệu ứng',PIECE_MOVED:'Di chuyển quân',PIECE_RELOCATED:'Di chuyển quân',PIECE_PLACED:'Đặt quân',PIECE_REMOVED:'Loại quân',CELL_COUNTER_CHANGED:'Thay đổi trạng thái ô',TERRAIN_CHANGED:'Thay đổi địa hình',EDGE_MARKER_CHANGED:'Thay đổi cạnh ô',CARD_MOVED:'Di chuyển lá bài',CARDS_SHUFFLED:'Xáo bài',RANDOM_RESOLVED:'Đã xác định kết quả ngẫu nhiên',FIXED_RESULT:'Kết quả cố định',RESOURCE_CHANGED:'Thay đổi tài nguyên',TURN_ORDER_CHANGED:'Đổi thứ tự lượt',PHASE_ENTERED:'Chuyển giai đoạn',GAME_ENDED:'Ván đã kết thúc',UNDONE:'Đã hoàn tác'};
const setupEventNames={SETUP_BOARD_READY:'Bàn cờ đã được dựng',SETUP_SHUFFLED:'Xáo bài để thiết lập',SETUP_DEALT:'Chia bài ban đầu',SETUP_COMPLETED:'Thiết lập hoàn tất'};
export function defaultEventLabel(e){
  const machineNames={DOTW_ENGINE_BEAT:'Hai động cơ tiến đồng thời',DOTW_DIRECTION_CHANGED:'Đổi hướng Máy',DOTW_TOXIC_CHANGED:'Thay đổi thang độc tố',DOTW_TOXIC_TRIGGERED:'Thảm họa độc tố',DOTW_TOXIC_COMPLETED:'Đã xử lý thảm họa độc tố',DOTW_ENCLOSURES_FROZEN:'Xác định các ô bao kín',DOTW_POLLUTION_RESERVED:'Chuẩn bị ô nhiễm',DOTW_PURSUIT:'Cơ giáp truy đuổi',DOTW_SURVEILLANCE_EXHAUSTED:'Đưa một Thủ vệ vào Đã dùng',DOTW_MACHINE_LOSS:'Máy kích hoạt điều kiện thua'};
  if(machineNames[e.kind])return machineNames[e.kind];
  if(e.kind==='SETUP_FIRST_PLAYER_OPENED')return 'Bắt đầu chọn người đi đầu';
  if(e.kind==='DIGITAL_REVEAL_USED')return 'Dùng '+e.payload.label;
  if(e.kind==='DIGITAL_REVEAL_DECLINED')return 'Bỏ qua '+e.payload.label;
  if(e.kind==='DOTW_REVEAL_SKIPPED')return 'Bỏ qua '+e.payload.label+': '+e.payload.reason;
  if(e.kind==='SETUP_PLACEMENT_OPENED')return 'Bắt đầu chọn vị trí đặt quân';
  if(e.kind==='SETUP_BOARD_BUILT')return 'Đã dựng bàn cờ, chờ đặt quân';
  if(e.kind==='FIRST_PLAYER_VOTE_CHANGED')return 'Đã cập nhật phiếu chọn người đi đầu';
  if(e.kind==='FIRST_PLAYER_VOTES_RESET')return 'Phiếu chọn người đi đầu đã được đặt lại';
  if(e.kind==='DIGITAL_HAND_REFILLED')return 'Bộ bài phe được bổ sung';
  if(e.kind==='MACHINE_CARD_PEEKED')return 'Bài Máy kế tiếp: '+(e.payload.card?.label??'');
  if(e.kind==='ROSTER_HAND_DRAWN')return 'Tự động rút '+e.payload.count+' lá vào tay bài';
  if(e.kind==='DIGITAL_HAND_FALLBACK')return 'Tự động rút 1 lá vào tay bài';
  const name=setupEventNames[e.kind]??eventNames[e.kind]??e.kind,p=e.payload??{};
  if(['DECK_CARD_REVEALED','DECK_CARD_RESOLVED'].includes(e.kind)&&typeof p.card?.label==='string')return name+': '+p.card.label;
  if(e.kind==='CARD_RANDOM_SELECTED')return p.method==='only'?'Game chọn lá duy nhất':'Game đang chọn lá ngẫu nhiên';
  if(e.kind==='CARD_MOVED'&&p.displayDestination==='fallen')return 'Đưa lá bài vào mộ';
  return ['RANDOM_RESOLVED','FIXED_RESULT'].includes(e.kind)&&['string','number'].includes(typeof p.result)?`${name}: ${p.result}`:name;
}

// Codes stay in the program; players read what happened and what to do.
const errorNames={STALE_REVISION:'Trạng thái vừa thay đổi. Hãy chọn lại.',ROOM_NOT_FOUND:'Phòng đã đóng.',UNAUTHORIZED:'Không còn chỗ trong phòng này. Hãy vào lại bằng link mời.',READ_FAILED:'Mất kết nối. Đang thử lại…',SERVICE_UNAVAILABLE:'Mất kết nối. Đang thử lại…',RECEIPT_UNKNOWN:'Chưa rõ máy chủ đã nhận lệnh. Bấm Gửi lại lệnh.',GAME_RESTARTED:'Chủ phòng đã mở ván mới.'};
/** A reusable game view, loaded only from a joined game runtime. describe()
 * supplies labels/visible board/hand/roster from the viewer's projection.
 * The UI never decides legal targets, effects, costs or outcomes. */
export function mountGameView(root,context,{describe,setupActions,resourceLabel=id=>id,resourceAsset=()=>null,eventLabel=defaultEventLabel,assetResolver=null,eventAsset=()=>null,eventRoll=()=>null,rollFaces=[],eventNotice=()=>null,changedAsset=()=>null,eventChanges=null,sound=null,historyView=null,chains={},sessionOptions={},setupRenderer=null,compactGuide=false,concepts=null,linkTerms=null}={}){
  if(typeof describe!=='function'||typeof resourceLabel!=='function'||typeof resourceAsset!=='function'||typeof eventLabel!=='function'||typeof eventAsset!=='function'||(assetResolver!==null&&typeof assetResolver.resolve!=='function')||!setupActions||!['select','clear','finalize'].every(k=>typeof setupActions[k]==='string'))throw new TypeError('Invalid game view adapter');
  const stylesheet=el('link');stylesheet.rel='stylesheet';stylesheet.href=new URL('game-view.css',import.meta.url).href;document.head.append(stylesheet);
  root.classList.add('gh-game');if(compactGuide)root.classList.add('gh-inline-guidance');
  const header=el('header','','gh-game-head'),phase=el('strong','Đang tải ván'),round=el('span'),status=el('span');header.append(phase,round,status);const historyButton=button('Lịch sử','history',()=>openHistory());historyButton.hidden=true;header.append(historyButton);
  const helpButton=button('?','help',()=>openHelp());helpButton.classList.add('gh-help-button');helpButton.title='Cách chơi';helpButton.setAttribute('aria-label','Cách chơi');helpButton.hidden=true;(context.headerSlot??header).append(helpButton);
  // Sound follows what is shown. Without it (an old browser, a test page) nothing asks about it.
  const sounds=sound?createSound({bank:sound.bank,music:sound.music,storage:storageOf(),onChange:()=>paintSound()}):null,soundButtons=[];let menuSound=null;
  function paintSound(){const off=sounds.settings().muted;for(const b of soundButtons){b.setAttribute('aria-pressed',String(off));b.title=off?'Bật âm thanh':'Tắt âm thanh';b.setAttribute('aria-label',b.title);}if(menuSound)menuSound.replaceChildren(menuIcon(off?'quiet':'loud'),el('span',off?'Bật âm thanh':'Tắt âm thanh'));}
  function soundButton(){const b=button('','sound',()=>{sounds.change({muted:!sounds.settings().muted});sounds.play('tap');});b.classList.add('gh-sound-button');soundButtons.push(b);paintSound();return b;}
  const tapped=e=>{if(e.target.closest?.('button,[role=button]'))sounds.play('tap');};
  if(sounds){root.addEventListener('click',tapped);context.headerSlot?.append(soundButton());}
  // On a wide page the history stands in the room's top bar; elsewhere it stays with the guide.
  const wide=compactGuide&&context.headerSlot&&typeof matchMedia==='function'?matchMedia('(min-width:901px) and (min-height:561px) and (min-device-width:501px) and (min-device-height:501px)'):null;
  function placeHistory(){historyButton.classList.toggle('gh-history-top',wide.matches);if(wide.matches)context.headerSlot.append(historyButton);else header.append(historyButton);}
  if(wide){placeHistory();wide.addEventListener?.('change',placeHistory);}
  const roster=el('aside','','gh-roster'),rosterRows=el('div'),rosterTabs=el('div','','gh-library-tabs');const rosterTitle=el('h2','Người chơi');roster.append(rosterTitle,rosterTabs,rosterRows);let rosterMode='defenders';
  const live=el('div','','gh-guide-live'),guide=el(compactGuide?'div':'aside','','gh-guide'),guideBody=el('div','','gh-guide-body'),eventBox=el('div','','gh-event'),feedback=el('p','','gh-feedback');eventBox.setAttribute('role','status');feedback.setAttribute('role','status');if(!compactGuide)guide.append(el('h2','Hướng dẫn'));if(compactGuide){header.append(live,guide);live.append(eventBox,feedback);guide.append(guideBody);}else guide.append(guideBody,eventBox,feedback);
  const mapShell=el('section','','gh-map-shell'),map=el('div','','gh-map');mapShell.setAttribute('aria-label','Bàn cờ');const hud=el('div','','gh-map-hud');hud.hidden=true;mapShell.append(hud,map);
  const layout=el('div','','gh-board-layout');if(compactGuide)layout.append(mapShell,roster);else layout.append(mapShell,guide,roster);
  const result=el('section','','gh-result');result.hidden=true;
  const modal=el('dialog','','gh-dialog'),modalTitle=el('h2','Tay bài'),modalBody=el('div','','gh-dialog-body'),modalHeader=el('div','','gh-dialog-header'),ruleBack=button('‹ Quay lại','rule-back',()=>{if(ruleHistory.length>1){ruleHistory.pop();renderConcept();placeConcept();}else leaveConcept();});ruleBack.hidden=true;modal.setAttribute('aria-label','Tay bài');modalHeader.append(ruleBack,modalTitle,button('× Đóng','close-modal',()=>ruleReturn?leaveConcept():modal.close()));modal.append(modalHeader,modalBody);
  // Command menu anchored to the viewer's own leader on the board.
  const pieceMenu=el('div','','gh-piece-menu');pieceMenu.hidden=true;pieceMenu.setAttribute('role','menu');
  root.replaceChildren(header,result,layout,modal,pieceMenu);
  let disposed=false,lastRender='',campDraft=null,campOwner=null,handDraft=null,libraryView=null,menuLevel=null,menuAnchor=null,ruleHistory=[],ruleOrigin=null,ruleReturn=null,helpShown=false,choicePrompt=null,choiceDraft=null,prompted=null,endShown=false,historyState=null,historyCount=0,located=null,locateTimer=null;
  // The one-screen layout, for a game whose view model describes it.
  const stage=compactGuide?createStage({el,button,addImage,metric,appendRuns,withTerms:runs=>withTerms(runs),api:{
    ...(sounds?{soundButton}:{}),openHelp:()=>openHelp(),openMenu:()=>openStageMenu(),openMachine:()=>openMachineSide(),openRule:id=>{if(concepts?.get(id))openConcept(id);},
    openInfo:zone=>{if(renderHudInfo(zone,stageHud)&&!modal.open)modal.showModal();},openCards:id=>{const p=rosterNow.find(r=>r.id===id);if(p?.library)openLibrary(p.library,0,id);},
    watch:id=>{preview=null;watching=watching===id&&id!==null?null:id;rerender();showBoard();},ping:id=>pingHome(id),preview:id=>{preview=preview?.card!==id?{card:id,flipped:preview?.flipped===true}:null;rerender();showBoard();},readCard:type=>openKind(type),flipPreview:()=>{if(preview)preview={...preview,flipped:!preview.flipped};rerender();},openItem:id=>{openItem=id;rerender();},redraw:()=>rerender(),
    choose:kind=>{armed=null;void session.chooseAction(kind);rerender();},cancel:()=>{openItem=null;armed=null;session.cancelSelection();},
    // A button that is only an icon first says what it does; the next press does it.
    arm:kind=>{session.cancelSelection();armed={kind,revision:session.snapshot().authoritative?.revision};rerender();}}}):null;
  let staged=false,watching=null,preview=null,marks=null,openItem=null,armed=null,menuPeople=null,stageHud=null,turnKey='',stageZones=null;
  const pings=createBoardPings();let seenPing=0,rosterNow=[],piecesNow=[],firstTap=null,pressAt=null;
  const motion=createBoardMotion(),durationOf=e=>(sessionOptions.durationFor??defaultEventDuration)(e),assetUrl=id=>id&&assetResolver?assetResolver.resolve(id).url:null;
  function imageFor(assetId,cls){if(!assetId)return null;if(!assetResolver)throw new TypeError('Missing release asset resolver');const a=assetResolver.resolve(assetId),img=el('img','',cls);img.src=a.url;img.alt='';img.dataset.asset=assetId;img.draggable=false;return img;}
  function addImage(parent,assetId,cls){const img=imageFor(assetId,cls);if(img)parent.append(img);}
  // Fetched before the first throw, so no side of the die is ever blank by accident.
  const rollArt=assetResolver?[...new Set(rollFaces)].map(id=>imageFor(id,'')):[];for(const img of rollArt)img.decode?.().catch(()=>{});
  function metric(parent,m){
    const value=m.max===undefined?String(m.value):m.value+'/'+m.max,label=m.label??resourceLabel(m.id),node=el('span','','gh-metric');
    const art=m.assetId??resourceAsset(m.id);
    node.setAttribute('aria-label',label+' '+value);node.title=m.remaining===undefined?label:label+' · Đang có / giới hạn · Còn '+m.remaining;node.dataset.resource=m.id??'';
    // A figure that needs attention: 'warn' is bad news, 'ready' opens something. The words say which.
    if(m.alert){node.dataset.alert=m.alert;if(m.alertLabel){node.title=label+' · '+m.alertLabel;node.setAttribute('aria-label',label+' '+value+' · '+m.alertLabel);}}
    if(art)addImage(node,art,'gh-metric-art');else node.append(el('span',label+' '));
    // The limit is its own element, so a tight layout may leave out a limit everyone knows.
    const figure=el('span',String(m.value));if(m.max!==undefined)figure.append(el('span','/'+m.max,'gh-metric-max'));
    node.append(figure);const danger=Number.isFinite(m.dangerAt)&&m.value>=m.dangerAt;if(danger)node.classList.add('gh-metric-danger');if(danger&&m.dangerLabel){node.title+=' · '+m.dangerLabel;node.setAttribute('aria-label',label+' '+value+' · '+m.dangerLabel);}parent.append(node);
  }
  // One press target over a whole group of small icons; it only opens the explanation.
  function infoHit(parent,p,part){
    const title=p.info?.[part]?.title;if(!title)return;const zone=part+':'+p.id,b=button('','card-info-'+part+'-'+p.id,()=>{if(renderHudInfo(zone,null)&&!modal.open)modal.showModal();});
    b.className='gh-info-hit';b.title='Xem chú thích: '+title;b.setAttribute('aria-label',b.title);parent.append(b);
  }
  // The other side: what its last card did, what may come next and what it holds on the board.
  // With mark it is a picture for the help: same look, nothing to press.
  function opponentPanel(parent,side,{last=null,mark=null}={}){
    const part=(cls,title,n)=>{const box=el('section','','gh-side-part '+cls),head=el('div','','gh-side-head');if(mark)mark(head,n);head.append(...title.map((t,i)=>el(i?'span':'strong',t)));box.append(head);parent.append(box);return {box,head};};
    if(last){
      const {box,head}=part('gh-side-last',['Vừa rút',...(last.who?['Sau lượt của '+last.who]:[])],1),row=el('div','','gh-side-card'),text=el('div','','gh-side-words'),title=el('strong',last.label);
      if(last.badge)title.append(el('span',last.badge,'gh-side-hard'));addImage(row,last.assetId,'gh-side-art');text.append(title);
      if(last.lines.length){const list=el('ul');for(const l of last.lines){const line=el('li');if(l.tone==='danger')line.className='gh-side-alarm';addImage(line,l.assetId,'gh-icon');line.append(el('span',l.text));list.append(line);}text.append(list);}
      if(last.more)text.append(el('small','Còn '+last.more+' diễn biến khác'));row.append(text);box.append(row);
      if(mark)head.append(el('span','Xem lại','gh-button'));else{const b=button('Xem lại','machine-replay',()=>{historyState??=freshHistory();historyState.filter='machine';historyState.round='all';historyState.scroll=0;openHistory();});b.title='Xem lại trong Lịch sử';head.append(b);}
    }
    if(side.next){
      const {box}=part('gh-side-next',['Lá kế tiếp','còn '+side.next.left+'/'+side.next.total+' lá'],2),list=el('div','','gh-side-kinds');
      for(const k of side.next.rows){
        const row=mark||!k.count?el('div'):button('','machine-kind-'+k.type,()=>openKind(k.type)),name=el('span','','gh-side-name'),risks=k.forecasts.flatMap(f=>f.parts.map(p=>p.risk)),risk=risks.includes('loss')?'loss':risks.includes('warn')?'warn':null;
        row.className='gh-side-kind';row.dataset.kind=k.type;if(!k.count)row.dataset.empty='true';if(risk)row.dataset.risk=risk;
        addImage(row,k.assetId,'gh-side-art');name.append(el('strong',k.label),el('span',k.count?k.count+' lá'+(k.hard?' · '+k.hard+' khó':''):'Hết','gh-side-count'));row.append(name,forecastLines(k,false));
        if(!mark&&k.count){row.title='Xem lá '+k.label+' còn trong bộ bài';row.setAttribute('aria-label',k.label+', '+k.count+' lá. '+k.forecasts.map(forecastText).join(' '));}list.append(row);
      }
      box.append(list);
    }
    if(side.factories){
      const f=side.factories,{box}=part('gh-side-factories',[f.label,f.value+'/'+f.max+' trên bản đồ · còn '+f.left+' lá'],3),row=el('div','','gh-side-actions');
      if(mark){for(const t of ['Tìm lò nung','Tìm hai động cơ'])row.append(el('span',t,'gh-button'));}
      else{for(const l of side.locate){const b=button('','machine-locate-'+l.id,()=>pingParts(l.at));addImage(b,l.assetId,'gh-icon');b.append(el('span',l.label));row.append(b);}row.append(button('Xem tất cả lá','roster-machine-library',()=>openLibrary(rosterLibrary)));}
      box.append(row);
    }
  }
  const forecastText=f=>(f.hard?'Lá khó: ':'')+[...f.parts.map(p=>p.label+' '+p.from+' → '+p.to+'/'+p.max+(p.risk==='loss'?', vượt giới hạn, thua ván':p.risk==='warn'?', mức nguy hiểm':'')),...(f.text?[f.text]:[])].join(', ')+'.';
  function forecastLines(k,full){
    const box=el('span','','gh-side-forecasts');
    for(const f of k.forecasts){const line=el('span','','gh-side-forecast');if(f.hard)line.append(el('span','Khó','gh-side-hard'));for(const p of f.parts){const n=el('span','','gh-side-figure');n.title=p.label+(p.risk==='loss'?' · Vượt giới hạn: thua ván':p.risk==='warn'?' · Nguy hiểm: thêm một lá cùng loại nữa là thua':'');if(p.risk)n.dataset.risk=p.risk;addImage(n,p.assetId,'gh-icon');n.append(el('span',(full?p.label+' ':'')+p.from+' → '+p.to+'/'+p.max+(p.risk==='loss'?' · thua':'')));line.append(n);}if(f.text&&(full||!f.parts.length))line.append(el('span',f.text));box.append(line);}
    return box;
  }
  // One kind of card still to come: what it would do now, then the cards themselves.
  function openKind(type,scrollTop=0){
    const model=describe(session.snapshot().authoritative.state,viewerOf(session.snapshot().authoritative.state)),row=model.machineSide?.next?.rows.find(k=>k.type===type);if(!row)return false;
    modal.dataset.kind='machine-kind';modal.dataset.zone=type;modalTitle.textContent=row.label+' · '+(row.count?'còn '+row.count+' lá':'hết');modal.setAttribute('aria-label',modalTitle.textContent);
    const cards=el('div','','gh-library-body');for(const c of array(model.machineLibrary?.tabs[0]?.cards).filter(c=>c.type===type)){const item=el('div','','gh-hand-card');renderCardFace(item,c);cards.append(item);}
    modalBody.replaceChildren(...(row.count?[el('p',row.forecasts.some(f=>f.parts.length)?'Nếu lá kế tiếp thuộc loại này, bộ đếm tăng ít nhất:':'Nếu lá kế tiếp thuộc loại này:','gh-side-lead'),forecastLines(row,true),cards]:[el('p','Không còn lá loại này trong bộ bài. Các lá đã dùng quay lại khi bộ bài được xáo lại.')]));modalBody.scrollTop=scrollTop;if(!modal.open)modal.showModal();return true;
  }
  // The story is read again only when it grew and nothing is still being shown on the board.
  let lastDraw=null,lastDrawAt=-1,rosterLibrary=null;
  function lastDrawn(snap,model){
    if(!historyView)return null;const played=session.history();
    if(!snap.busy&&played.length!==lastDrawAt){lastDrawAt=played.length;lastDraw=historyView(played,snap.authoritative.state,viewerOf(snap.authoritative.state)).lastDraw??null;}
    const face=lastDraw&&array(model.machineLibrary?.tabs).flatMap(t=>array(t.cards)).find(c=>(c.definitionId??c.id)===lastDraw.definitionId);if(!face)return null;
    return {assetId:face.assetId,label:face.faceLabel??face.label,badge:face.badge,who:lastDraw.who,lines:lastDraw.lines.slice(0,4),more:Math.max(0,lastDraw.lines.length-4)};
  }
  // Tone is data, not part of the wording, so new statuses choose their colour.
  function statusBadge(label,tone,cls){const node=el('span',label,cls);node.dataset.tone=tone??'neutral';return node;}
  // Two rows: the running figure and short name, then habitat, action points left and ability type.
  function defenderLines(card,c){
    const f=c.cardFace,type=f.abilityType==='reveal'?'Khi lật':'Duy trì',facts=el('span','','gh-defender-facts'),ap=el('span','','gh-defender-ap');card.classList.add('gh-defender-lines');
    addImage(facts,c.habitatAssetId,'gh-icon');addImage(ap,'hud-ap','gh-icon');ap.append(el('span',String(c.apLeft??f.ap)));if((c.apLeft??f.ap)===0)ap.classList.add('gh-metric-danger');facts.append(ap);addImage(facts,f.abilityAssetId,'gh-icon');const name=el('span','','gh-defender-name');addImage(name,'status-active-run','gh-icon');name.append(el('span',c.shortLabel));card.append(name,facts);
    const words=['Đang hoạt động',c.habitatLabel,(c.apLeft??f.ap)+' điểm hành động',type].filter(Boolean).join(' · ');card.title=(card.title||c.label)+' · '+words;card.setAttribute('aria-label',card.title);
  }
  function rosterDetails(row,p,body=row,identity=row,compactDetail=null,openActive=null,openActiveDisabled=false){
    const horizontal=body!==row,activity=horizontal?el('div','','gh-faction-activity'):body,ability=horizontal?el('div','','gh-faction-ability'):body;
    if(p.active===true){row.classList.add('gh-active');identity.append(el('span','Đến lượt','gh-active-badge'));}
    if(p.finished===true)row.classList.add('gh-finished');
    if(p.metrics?.length){const bar=el('div','','gh-metrics');for(const m of p.metrics)metric(bar,m);infoHit(bar,p,'metrics');body.append(bar);}
    if(p.revealedCard){const open=horizontal&&openActive,card=open?button('','active-defender-'+p.id,open,openActiveDisabled):el('div','','gh-revealed-card');if(open){card.className='gh-revealed-card gh-revealed-open';card.title='Xem '+p.revealedCard.label+' trong '+p.library.tabs[0].label;card.setAttribute('aria-label',card.title);}if(horizontal&&p.revealedCard.shortLabel&&p.revealedCard.cardFace)defenderLines(card,p.revealedCard);else{addImage(card,p.revealedCard.flagAssetId,'gh-icon');addImage(card,p.revealedCard.habitatAssetId,'gh-icon');addImage(card,p.revealedCard.assetId,'gh-roster-art');card.append(el('span',p.revealedCard.label));if(horizontal&&p.revealedCard.cardFace?.abilityAssetId){const f=p.revealedCard.cardFace,type=el('span',f.abilityType==='reveal'?'Khi lật':'Duy trì','gh-faction-ability-type');addImage(type,f.abilityAssetId,'gh-icon');card.append(type);}}ability.append(card);}
    // The compact faction card omits ongoing skill text; the active Defender button opens it.
    if(!horizontal&&p.ongoing?.length){const bar=el('div','','gh-ongoing');for(const e of p.ongoing){const item=el('span','','gh-ongoing-item');item.title=[e.label,e.duration].filter(Boolean).join(' | ');item.setAttribute('aria-label',item.title);addImage(item,e.assetId,'gh-metric-art');if(e.groupAssetId)addImage(item,e.groupAssetId,'gh-metric-art');if(e.label)item.append(el('span',e.label));bar.append(item);}ability.append(bar);}
    if(horizontal){if(compactDetail)ability.append(statusBadge(compactDetail,p.detailTone,'gh-faction-detail'));activity.append(ability);}
    if(p.items?.length){const bar=el('div','','gh-items');for(const i of p.items){const node=el('span','','gh-item');node.title=i.label??'';node.dataset.item=i.id;node.dataset.available=String(i.available===true);node.setAttribute('aria-label',(i.label??'')+(i.available?' — Có thể dùng':' — Chưa dùng được'));addImage(node,i.assetId,'gh-metric-art');if(!i.assetId)node.append(el('span',i.label??''));bar.append(node);}infoHit(bar,p,'items');activity.append(bar);}
    if(horizontal)body.append(activity);
    // One shared slot below the flag: Core arrival replaces the first-player marker.
    if(horizontal){const slot=el('div','','gh-faction-marker'),label=p.goalAssetId?'Đã vào Lõi':p.firstPlayerAssetId?'Người đi đầu':'';if(label){slot.title=label;slot.setAttribute('role','img');slot.setAttribute('aria-label',label);addImage(slot,p.goalAssetId??p.firstPlayerAssetId,'gh-faction-marker-art');}identity.append(slot);}
    else if(p.goalAssetId){const goal=el('span','','gh-goal');goal.setAttribute('aria-label','Hoàn thành');addImage(goal,p.goalAssetId,'gh-metric-art');row.append(goal);}
  }
  function illustration(item,c,cls){const img=imageFor(c.assetId,cls);if(img){img.loading='lazy';img.decoding='async';img.alt=c.faceLabel??c.label;item.append(img);}}
  // Picture with its badge, name, then the numbered steps in the order played.
  function illustratedFace(item,c){
    item.classList.add('gh-illustrated-card');item.dataset.family=c.family??'';
    const figure=el('div','','gh-illustration-figure'),text=el('div','','gh-illustration-text');illustration(figure,c,'gh-illustration');if(c.badge)figure.append(el('span',c.badge,'gh-card-badge'));
    text.append(el('strong',c.faceLabel??c.label,'gh-illustration-title'));
    if(c.steps?.length){const list=el('ol','','gh-card-steps');for(const step of c.steps){const line=appendRuns(el('li'),step.runs);if(step.extra)line.classList.add('gh-step-extra');list.append(line);}text.append(list);}else if(c.description)text.append(el('p',c.description));
    item.append(figure,text);
  }
  function renderCardFace(item,c){
    if(!c.cardFace&&c.illustrated)return illustratedFace(item,c);
    if(!c.cardFace){addImage(item,c.flagAssetId,'gh-icon');addImage(item,c.habitatAssetId,'gh-icon');addImage(item,c.assetId,'gh-card-art');item.append(el('strong',c.label));if(c.description)item.append(el('p',c.description));return;}
    const f=c.cardFace;item.classList.add('gh-defender-face');item.dataset.cardDefinition=c.definitionId??c.id;item.dataset.cardGroup=f.group;
    const badges=el('div','','gh-defender-badges');metric(badges,{id:'ap',value:f.ap,assetId:'hud-ap',label:'Điểm hành động'});addImage(badges,c.flagAssetId,'gh-icon');addImage(badges,c.habitatAssetId,'gh-icon');item.append(badges);
    const img=imageFor(c.assetId,'gh-defender-portrait');if(img){img.loading='lazy';img.decoding='async';img.alt=c.label;const figure=el('div','','gh-defender-figure');figure.append(img);if(c.active)figure.append(el('span','Đang hoạt động','gh-active-badge'));item.append(figure);}
    item.append(el('strong',c.label,'gh-defender-title'));const ability=el('div','','gh-defender-ability');addImage(ability,f.abilityAssetId,'gh-icon');ability.append(abilityType(f),el('strong',f.abilityLabel));if(f.borrowed)item.append(el('span','Kỹ năng mượn','gh-borrowed-badge'));item.append(ability,appendRuns(el('p','','gh-defender-effect'),f.abilityRuns??f.abilityDescription));
    if(f.borrowed){const own=el('div','','gh-borrowed-own');own.append(el('strong',f.borrowed.own.abilityLabel),el('p',f.borrowed.own.abilityDescription));item.append(el('p','Mượn từ: '+f.borrowed.from,'gh-borrowed-from'),own);}
  }
  function abilityType(f){return appendRuns(el('span','','gh-ability-type'),[{text:f.abilityType==='reveal'?'Khi lật':'Duy trì',conceptId:f.abilityTypeConcept}]);}
  // One drawing for a leader's shared and own abilities: the faction choice and the card library.
  function drawDeckGroups(body,cards,leaderLabel,detail=false){
    const groups=[{id:'core',title:'Kỹ năng chung (Core)',cards:cards.filter(c=>c.cardFace.group==='core')},{id:'specific',title:'Kỹ năng riêng · '+leaderLabel,cards:cards.filter(c=>c.cardFace.group!=='core')}];
    for(const g of groups){const section=el('section','','gh-setup-deck-group');section.dataset.deckGroup=g.id;section.append(el('h3',g.title+' · '+(detail?g.cards.reduce((n,c)=>n+(c.count??1),0)+' lá':new Set(g.cards.map(c=>c.cardFace.abilityId)).size+' kỹ năng')));
      if(detail){const grid=el('div','','gh-setup-deck-grid');for(const c of g.cards){for(let n=0;n<(c.count??1);n++){const item=el('div','','gh-hand-card');renderCardFace(item,c);grid.append(item);}}section.append(grid);}
      else{const skills=new Map();for(const c of g.cards)if(!skills.has(c.cardFace.abilityId))skills.set(c.cardFace.abilityId,c.cardFace);const list=el('div','','gh-setup-skill-list');for(const f of skills.values()){const row=el('article','','gh-setup-skill');row.dataset.skill=f.abilityId;const title=el('div','','gh-setup-skill-title');addImage(title,f.abilityAssetId,'gh-icon');title.append(el('strong',f.abilityLabel),abilityType(f));row.append(title,appendRuns(el('p'),f.abilityRuns??f.abilityDescription));list.append(row);}section.append(list);}
      body.append(section);}
  }
  function openLeaderPreview(option){
    modal.dataset.kind='roster';modalTitle.textContent=option.label;modal.setAttribute('aria-label',option.label);
    const intro=el('div','', 'gh-setup-preview');addImage(intro,option.flagAssetId,'gh-icon');addImage(intro,option.assetId,'gh-roster-art');
    if(option.description)intro.append(el('p',option.description));intro.append(el('p',`Bộ bài: ${option.deckCount} lá`));
    const cards=array(option.previewCards);
    if(cards.length&&cards.every(c=>c.cardFace)){
      const tabs=el('div','','gh-library-tabs gh-setup-deck-tabs'),body=el('div','','gh-setup-deck-body');
      function select(detail){overview.setAttribute('aria-pressed',String(!detail));details.setAttribute('aria-pressed',String(detail));body.replaceChildren();
        drawDeckGroups(body,cards,option.leaderLabel??option.label,detail);
      }
      const overview=button('Khái quát','setup-deck-overview',()=>select(false)),details=button('Chi tiết','setup-deck-detail',()=>select(true));tabs.append(overview,details);modalBody.replaceChildren(intro,tabs,body);select(false);
    }else modalBody.replaceChildren(intro,...cards.map(c=>{const item=el('div','','gh-hand-card');renderCardFace(item,c);return item;}));
    modalBody.scrollTop=0;if(!modal.open)modal.showModal();
  }
  // One seat usually is one player. A solo seat plays two: the authority says which one has
  // something to do now, and everything on screen is seen from there.
  const viewerOf=state=>state?.solo?.viewerId??context.sessionId,seatsOf=state=>state?.solo?.actors??[context.sessionId];
  function librarySelection(actorId,snap,model){
    if(!compactGuide||!snap.authoritative||!seatsOf(snap.authoritative.state).includes(actorId)||model.publicSelection?.phase==='collecting'||model.parallelPlacement||model.hand?.commitInModal!==true||model.hand.actionKind!=='SELECT_CARD')return null;
    const offer=findAction(snap.authoritative.state,'SELECT_CARD');
    return offer?.enabled?{allowed:new Set(array(offer.targets).map(t=>t.id)),can:snap.canInteract&&!snap.authoritative.state.terminal}:null;
  }
  function renderLibrary(library,snap,model,scrollTop=0){
    modal.dataset.kind='library';modalTitle.textContent=library.label;modal.setAttribute('aria-label',library.label);
    const tabs=el('div','','gh-library-tabs'),body=el('div','','gh-library-body');
    const selection=librarySelection(libraryView.actorId,snap,model);if(selection)modalTitle.textContent='Chọn Thủ vệ · '+(viewerOf(snap.authoritative?.state)===context.sessionId?library.label:library.tabs[0].label);
    const skills=library.skills,skillsAt=skills?library.tabs.length:-1;
    function select(index,resetScroll=false){const tab=library.tabs[index];if(!tab&&index!==skillsAt)return;libraryView.index=index;tabButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
      body.className=tab?'gh-library-body':'gh-setup-deck-body';if(!tab){body.replaceChildren();drawDeckGroups(body,skills.cards,skills.leaderLabel);if(resetScroll)modalBody.scrollTop=0;return;}
      body.replaceChildren(...(array(tab.cards).length?tab.cards.flatMap((c,i)=>{
        const item=el('div','','gh-hand-card');renderCardFace(item,c);if(c.active&&!c.cardFace)item.append(el('span','Đang hoạt động','gh-active-badge'));
        if(tab.pileAssetId==='pile-hand'&&!c.active&&selection?.allowed.has(c.id)){
          const chosen=handDraft===c.id;if(chosen)item.classList.add('gh-card-selected');
          const b=button(chosen?'Đang chọn ✓':'Chọn','hand-'+c.id,()=>{
            const now=session.snapshot(),liveModel=describe(now.authoritative.state,viewerOf(now.authoritative.state)),live=librarySelection(libraryView.actorId,now,liveModel);
            if(!live?.can||!live.allowed.has(c.id))return;
            handDraft=c.id;rerender();
          },!selection.can);b.classList.add('gh-hand-select');b.setAttribute('aria-pressed',String(chosen));item.append(b);
        }
        return c.section&&c.section!==tab.cards[i-1]?.section?[el('h3',c.section,'gh-library-section'),item]:[item];
      }):[el('p','Không có lá bài nào.')]));
      if(tab.note)body.append(el('p',tab.note));if(resetScroll)modalBody.scrollTop=0;}
    const tabButtons=[...library.tabs,...(skills?[{label:'Kỹ năng',pileAssetId:skills.assetId}]:[])].map((tab,i)=>{const b=button('','library-tab-'+i,()=>select(i,true));addImage(b,tab.pileAssetId,'gh-tab-icon');b.append(el('span',tab.label));return b;});tabs.append(...tabButtons);
    const foot=selection?choiceFoot('library-confirm',handDraft!==null,selection.can,confirmDefender,array(library.tabs[0]?.cards).find(c=>c.id===handDraft)?.label):null;
    modalBody.replaceChildren(...(selection&&model.handNote?[appendRuns(el('p','','gh-choice-lead'),model.handNote)]:[]),tabs,body,...(foot?[foot]:[]));select(Math.min(libraryView.index,tabButtons.length-1));modalBody.scrollTop=scrollTop;
  }
  function openLibrary(library,initialTab=0,actorId=null){
    const snap=session.snapshot(),model=describe(snap.authoritative.state,viewerOf(snap.authoritative.state));
    libraryView={actorId,index:initialTab};renderLibrary(library,snap,model);if(!modal.open)modal.showModal();
  }
  // Each counter names its icon, so no meaning depends on the art alone. A zone is a board
  // corner, or 'metrics:<player>' / 'items:<player>' for one faction card.
  function renderHudInfo(zone,hud,scrollTop=0,roster=rosterNow){
    const at=zone.indexOf(':'),part=at<0?zone:zone.slice(0,at),row=at<0?null:roster.find(p=>p.id===zone.slice(at+1)),info=(at<0?hud:row)?.info?.[part];if(!info)return false;
    const rows=row?array(row[part]).map(m=>part==='items'?{...m,value:m.available===true?'Đang có':'Chưa có',muted:m.available!==true}:m):zone==='inventory'?[...array(hud?.inventory),hud?.direction]:zone==='burial'?array(hud?.burial):[hud?.[zone]];
    modal.dataset.kind='hud';modal.dataset.zone=zone;modalTitle.textContent=info.title;modal.setAttribute('aria-label',info.title);
    const list=el('div','','gh-hud-info');
    for(const m of rows.filter(Boolean)){const row=el('div','','gh-hud-info-row');row.dataset.resource=m.id;if(m.muted)row.dataset.muted='true';addImage(row,m.assetId??resourceAsset(m.id),'gh-hud-info-art');const text=el('div');text.append(appendRuns(el('strong'),[{text:m.label??resourceLabel(m.id),conceptId:m.conceptId}]));if(m.note)text.append(appendRuns(el('p'),m.note));const value=el('span',m.max===undefined?String(m.value):m.value+'/'+m.max,'gh-hud-info-value');if(m.alert){value.dataset.alert=m.alert;if(m.alertLabel)text.append(el('p',m.alertLabel,'gh-hud-info-alert'));}if(Number.isFinite(m.dangerAt)&&m.value>=m.dangerAt){value.dataset.danger='true';if(m.dangerLabel)text.append(el('p',m.dangerLabel,'gh-hud-info-danger'));}row.append(text,value);list.append(row);}
    const lead=el('div','','gh-hud-info-lead');addImage(lead,info.iconAssetId,'gh-hud-info-art');lead.append(appendRuns(el('p'),info.lead));modalBody.replaceChildren(lead,list);modalBody.scrollTop=scrollTop;return true;
  }
  // Rule names are links inside the text. Reading a rule never sends a command
  // and never changes a selection, the open menu or the turn.
  function ruleLink(text,id,label=''){
    if(!concepts?.get(id))return el('span',text);
    // Inline, not a button box: a long name must wrap with one unbroken underline.
    const link=el('a',text,'gh-rule-link'),open=e=>{e?.preventDefault?.();e?.stopPropagation?.();openConcept(id);};link.dataset.action='rule-'+id;link.tabIndex=0;link.setAttribute('role','button');if(label)link.setAttribute('aria-label',label);
    link.addEventListener('click',open);link.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')open(e);});return link;
  }
  function appendRuns(parent,runs,selfId=null){for(const r of typeof runs==='string'?[{text:runs}]:array(runs))if(r.assetId)addImage(parent,r.assetId,'gh-inline-icon');else parent.append(r.conceptId&&r.conceptId!==selfId?ruleLink(r.text,r.conceptId):r.tone?toned(r):el('span',r.text));return parent;}
  // Guidance is written as plain sentences; the game says which of its words open a rule.
  // A rule already linked in the same message is not linked again.
  const termRuns=(text,seen)=>linkTerms&&concepts?linkTerms(text,seen):[{text}];
  const withTerms=(runs,seen=new Set())=>{const list=typeof runs==='string'?[{text:runs}]:array(runs);for(const r of list)if(r.conceptId)seen.add(r.conceptId);return list.flatMap(r=>r.conceptId||r.assetId||r.tone||!r.text?[r]:termRuns(r.text,seen));};
  function linkGuide(nodes){
    if(!linkTerms||!concepts)return;const seen=new Set(),texts=[];
    const walk=node=>{const action=node.dataset?.action;if(action){if(action.startsWith('rule-'))seen.add(action.slice(5));}else if(node.children.length)for(const child of [...node.children])walk(child);else if(node.textContent)texts.push(node);};
    for(const node of nodes)walk(node);
    for(const node of texts){const runs=termRuns(node.textContent,seen);if(runs.some(r=>r.conceptId)){node.replaceChildren();appendRuns(node,runs);}}
  }
  function toned(r){const node=el('strong',r.text,'gh-tone-word');node.dataset.tone=r.tone;return node;}
  // One shape for every decision that is not made on the map: what is being chosen,
  // why, the options, then an explicit confirmation. Closing it only shows the board.
  function choiceFoot(action,ready,can,run,chosen=''){
    const foot=el('div','','gh-choice-foot'),commit=button('Chốt lựa chọn',action,run,!can||!ready);commit.classList.add('gh-choice-commit');
    foot.append(button('Xem bàn chơi','choice-close',()=>modal.close()),el('span',chosen?'Đang chọn: '+chosen:'Chưa chọn','gh-choice-picked'),commit);return foot;
  }
  function renderChoice(){
    const p=choicePrompt,seen=new Set(),scroll=modalBody.scrollTop??0,draft=choiceDraft?.key===p.key&&p.options.some(o=>o.id===choiceDraft.id&&!o.disabled)?choiceDraft.id:null;
    modal.dataset.kind='choice';modalTitle.textContent=p.title;modal.setAttribute('aria-label',p.title);
    const pick=o=>()=>{choiceDraft={key:p.key,id:o.id};rerender();},cards=p.options.some(o=>o.card),list=el('div','',cards?'gh-choice-cards gh-library-body':'gh-choice-list');
    for(const o of p.options){
      const chosen=draft===o.id,b=button(cards?chosen?'Đang chọn ✓':'Chọn':'','choice-'+o.id,pick(o),!p.can||o.disabled===true);b.setAttribute('aria-pressed',String(chosen));
      if(cards){const item=el('div','','gh-hand-card');if(o.card)renderCardFace(item,o.card);else item.append(el('strong',o.label));if(chosen)item.classList.add('gh-card-selected');b.classList.add('gh-hand-select');item.append(b);list.append(item);continue;}
      addImage(b,o.assetId,'gh-choice-art');const words=el('span','','gh-choice-words');words.append(el('strong',o.label));if(o.note)words.append(el('small',o.note));b.append(words);list.append(b);
    }
    modalBody.replaceChildren(...array(p.lead).map(runs=>appendRuns(el('p','','gh-choice-lead'),withTerms(runs,seen))),list,...(p.lock?[el('p','Không thể quay lại sau khi chốt.','gh-lock')]:[]),
      choiceFoot('choice-commit',draft!==null,p.can,async()=>{if(draft!==null&&await p.run(draft)&&modal.open&&modal.dataset.kind==='choice'&&(!choicePrompt||choicePrompt.key===p.key))modal.close();},p.options.find(o=>o.id===draft)?.label));
    modalBody.scrollTop=scroll;
  }
  function openChoice(){if(!choicePrompt)return;prompted=choicePrompt.key;if(choicePrompt.open)return choicePrompt.open();renderChoice();modalBody.scrollTop=0;if(!modal.open)modal.showModal();}
  // The same decision stays one button away while the board is being studied.
  function offerChoice(prompt){choicePrompt=prompt;const b=button(prompt.openLabel,'open-choice',()=>openChoice(),!prompt.can);b.classList.add('gh-open-choice');guideBody.append(b);}
  async function confirmDefender(){const id=handDraft;if(id&&await confirmLockedTarget('SELECT_CARD',id)&&modal.open&&modal.dataset.kind==='library')modal.close();}
  // How to win, in a few lines. Reading it never sends a command.
  function openHelp(help=describe(session.snapshot().authoritative.state,viewerOf(session.snapshot().authoritative.state)).help,tab='guide'){
    if(!help)return;
    modal.dataset.kind='help';modalTitle.textContent=help.title;modal.setAttribute('aria-label',help.title);
    const tabs=help.rules&&concepts?.list?el('div','','gh-concept-tabs'):null;
    if(tabs){tabs.setAttribute('role','tablist');for(const [id,label] of [['guide','Cách chơi'],...(help.game?[['game','Ván đấu']]:[]),...(help.screen?[['screen','Giao diện']]:[]),['rules','Tra luật']]){const b=button(label,'help-'+id,()=>openHelp(help,id));b.setAttribute('role','tab');b.setAttribute('aria-selected',String(id===tab));tabs.append(b);}}
    if(tabs&&tab==='rules'){modalBody.replaceChildren(tabs,...ruleIndex(help.rules));modalBody.scrollTop=0;if(!modal.open)modal.showModal();return;}
    if(tabs&&tab==='game'&&help.game){modalBody.replaceChildren(tabs,...gameFlow(help.game));modalBody.scrollTop=0;if(!modal.open)modal.showModal();return;}
    if(tabs&&tab==='screen'&&help.screen){modalBody.replaceChildren(tabs,...screenGuide(stage?.allowed()?help.screen.stage??help.screen:help.screen));modalBody.scrollTop=0;if(!modal.open)modal.showModal();return;}
    const steps=el('ol','','gh-help-steps');for(const step of array(help.steps))steps.append(appendRuns(el('li'),step));
    const start=button(help.action??'Đóng','help-start',()=>modal.close());start.classList.add('gh-help-start');
    modalBody.replaceChildren(...(tabs?[tabs]:[]),...(help.intro?[el('p',help.intro,'gh-help-intro')]:[]),appendRuns(el('p','','gh-help-lead'),help.lead),steps,appendRuns(el('p','','gh-help-note'),help.note),...(help.goals?[goalBoxes(help.goals)]:[]),start);
    modalBody.scrollTop=0;if(!modal.open)modal.showModal();
  }
  function goalBoxes(goals){
    const node=el('section','','gh-rule-goals');for(const g of array(goals)){const box=el('div','','gh-rule-goal');box.dataset.tone=g.tone??'';const list=el('ul');for(const line of g.lines)list.append(appendRuns(el('li'),line));box.append(appendRuns(el('h3'),g.title),list);node.append(box);}return node;
  }
  // What the screen shows: an example picture of each part, numbered, and a line for each number.
  function screenGuide(guide){
    const mark=(parent,n)=>{const b=el('span',String(n),'gh-screen-mark');b.setAttribute('aria-hidden','true');parent.append(b);},group=(parent,cls,n,fill)=>{const box=el('div','',cls);mark(box,n);fill(box);parent.append(box);return box;};
    const hexField=(field,rows)=>{for(const line of rows){const row=el('div','','gh-screen-hexes');for(const [ground,...parts] of line){const hex=el('div','','gh-screen-hex');addImage(hex,ground,'gh-screen-ground');const on=el('div','','gh-screen-parts');for(const id of parts)addImage(on,id,'gh-screen-part');hex.append(on);row.append(hex);}field.append(row);}};
    const figures={
      board(root,s){
        const field=el('div','','gh-screen-field');hexField(field,s.rows);
        root.append(field);for(const c of s.corners)group(root,'gh-screen-corner',c.mark,box=>{for(const m of c.metrics)metric(box,m);}).dataset.corner=String(c.mark);
      },
      faction(root,s){
        const card=el('div','','gh-screen-faction');card.dataset.factionColor=s.color;root.append(card);
        group(card,'gh-screen-leader',1,box=>addImage(box,s.assetId,'gh-screen-portrait'));
        const facts=el('div','','gh-screen-facts');facts.append(el('strong',s.name));group(facts,'gh-screen-group',2,box=>{for(const m of s.metrics)metric(box,m);});card.append(facts);
        group(card,'gh-screen-group gh-screen-defender',3,box=>{box.append(el('strong',s.defender.label));addImage(box,s.defender.habitatAssetId,'gh-icon');metric(box,{id:'ap',value:s.defender.ap,assetId:'hud-ap'});addImage(box,s.defender.abilityAssetId,'gh-icon');});
        group(card,'gh-screen-group gh-screen-items',4,box=>{for(const i of s.items){const item=el('span','','gh-screen-item');item.dataset.available=String(i.available);addImage(item,i.assetId,'gh-metric-art');box.append(item);}});
        group(card,'gh-screen-group gh-screen-piles',5,box=>{for(const p of s.piles)metric(box,{id:p.assetId,value:p.count,assetId:p.assetId});});
      },
      opponent(root,s){opponentPanel(root,s.panel,{last:s.last,mark});},
      // The one-screen layout in small: each numbered group stands where it stands in the game.
      stage(root,s){
        const art=(box,list)=>{for(const a of array(list)){const one=el('span','','gh-mini-art');for(const k of ['face','card','item','off'])if(a[k])one.dataset[k]='true';addImage(one,a.assetId,'');box.append(one);}};
        if(s.rows)group(root,'gh-mini-field',s.rowsMark,box=>{const field=el('div','','gh-screen-field');hexField(field,s.rows);box.append(field);}).dataset.area='field';
        for(const g of s.groups)group(root,'gh-mini-group',g.mark,box=>{art(box,g.art);if(g.text)box.append(el('strong',g.text));for(const m of array(g.metrics))metric(box,m);for(const t of array(g.lines))box.append(el('span',t,'gh-mini-line'));for(const t of array(g.tools)){const tool=el('span','','gh-mini-tool');if(t.off)tool.dataset.off='true';addImage(tool,t.assetId,'');if(t.text)tool.append(el('span',t.text));box.append(tool);}art(box,g.after);}).dataset.area=g.area;
      }
    };
    return [appendRuns(el('p','','gh-help-lead'),guide.lead),...guide.parts.map(part=>{
      const section=el('section','','gh-screen-part-guide'),scene=el('div','','gh-screen-scene'),picture=el('div','','gh-screen-picture'),list=el('ol','','gh-screen-notes');section.dataset.part=part.id;
      scene.dataset.kind=part.scene.kind;scene.setAttribute('role','img');scene.setAttribute('aria-label','Ví dụ: '+part.scene.label);figures[part.scene.kind](picture,part.scene);scene.append(el('span','Ví dụ','gh-flow-badge'),picture);
      for(const item of part.items){const line=el('li');mark(line,item.mark);line.append(appendRuns(el('p'),item.text));list.append(line);}
      section.append(el('h3',part.title),scene,list);
      if(part.legend){const legend=el('ul','','gh-screen-legend');for(const item of part.legend.items){const line=el('li');addImage(line,item.assetId,'gh-screen-legend-art');line.append(appendRuns(el('p'),item.text));legend.append(line);}section.append(el('h4',part.legend.title),legend);}
      if(part.note)section.append(appendRuns(el('p','','gh-screen-note'),part.note));return section;
    }),...(guide.tip?[helpTip(guide.tip)]:[])];
  }
  function helpTip(tip){
    const box=el('section','','gh-help-tip'),list=el('ul');for(const line of [...tip.lines,...(context.ping?array(tip.pingLines):[])])list.append(appendRuns(el('li'),line));box.append(el('h3',tip.title),list);return box;
  }
  const icon=(parent,id,cls)=>addImage(parent,id,cls);
  function drawScene(scene){
    const figure=el('div','','gh-flow-scene'),row=el('div','','gh-flow-cells');figure.setAttribute('role','img');figure.setAttribute('aria-label',(scene.badge??'Ví dụ')+': '+scene.label);if(scene.chain)figure.classList.add('gh-flow-chain');figure.append(el('span',scene.badge??'Ví dụ','gh-flow-badge'));if(array(scene.trails).length)figure.append(...scene.trails.map(drawTrail));else figure.append(row);
    for(const c of scene.cells){
      const cell=el('div','','gh-flow-cell');if(c.tone)cell.dataset.tone=c.tone;const head=el('div','','gh-flow-head');icon(head,c.assetId,'gh-flow-flag');icon(head,c.markerAssetId,'gh-flow-marker');cell.append(head);
      if(c.card){const card=el('div','','gh-flow-card');card.dataset.face=c.card.down?'down':'up';if(c.card.down)icon(card,c.card.down,'gh-flow-back');else{const facts=el('div','','gh-flow-facts'),ap=el('span','','gh-flow-ap');icon(ap,'hud-ap','gh-icon');ap.append(el('span',String(c.card.ap)));facts.append(ap);icon(facts,c.card.habitatAssetId,'gh-icon');card.append(facts);icon(card,c.card.assetId,'gh-flow-art');}cell.append(card);}
      if(c.skill){const skill=el('div','','gh-flow-skill');icon(skill,c.skill.assetId,'gh-icon');skill.append(el('span',c.skill.label));cell.append(skill);}
      for(const s of array(c.steps)){const step=el('div','','gh-flow-step');icon(step,s.assetId,'gh-icon');step.append(el('span',s.label));cell.append(step);}
      if(c.tag)cell.append(el('strong',c.tag,'gh-flow-tag'));row.append(cell);
    }
    if(scene.end)row.append(el('div',scene.end,'gh-flow-end'));return figure;
  }
  // The same tiles walked with two different cards: what each one costs.
  function drawTrail(t){
    const line=el('div','','gh-flow-trail'),who=el('div','','gh-flow-trail-who'),tiles=el('div','','gh-flow-trail-tiles'),cost=el('strong',t.cost,'gh-flow-tag');line.dataset.tone=t.tone??'';icon(who,t.assetId,'gh-icon');who.append(el('span',t.label));
    for(const x of t.tiles){const hex=el('div','','gh-screen-hex'),on=el('div','','gh-screen-parts');icon(hex,x.assetId,'gh-screen-ground');icon(on,x.pieceAssetId,'gh-screen-part');if(x.stop)on.append(el('span',String(x.stop),'gh-flow-stop'));hex.append(on);tiles.append(hex);}
    line.append(who,tiles,cost);return line;
  }
  function kindList(kinds){const list=el('div','','gh-flow-kinds');for(const k of kinds){const row=el('div','','gh-flow-kind'),text=el('div');icon(row,k.assetId,'gh-flow-kind-art');text.append(el('strong',k.label),appendRuns(el('p'),k.text));row.append(text);list.append(row);}return list;}
  // Numbered steps, each with its words and, beside them, a picture. selfId: the rule being read, never linked to itself.
  function flowSteps(steps,selfId=null){
    const list=el('ol','','gh-flow-steps');
    for(const step of steps){const item=el('li'),words=el('div','','gh-flow-words');words.append(appendRuns(el('p'),step.text,selfId));if(step.key)words.append(appendRuns(el('p','','gh-flow-key'),step.key,selfId));item.append(words);if(step.kinds)item.append(kindList(step.kinds));if(step.scene)item.append(drawScene(step.scene));list.append(item);}
    return list;
  }
  // How a game goes: phases, their steps, and a small example picture made of the game's own icons.
  function gameFlow(game){
    return [appendRuns(el('p','','gh-help-lead'),game.lead),...game.phases.map(phase=>{
      const section=el('section','','gh-flow-phase');section.append(el('h3',phase.title),appendRuns(el('p','','gh-flow-who'),phase.who),flowSteps(phase.steps));return section;
    }),appendRuns(el('p','','gh-help-note'),game.end)];
  }
  // Every rule by group, with a search over names and full wording, accents optional.
  function ruleIndex(rules){
    const plain=text=>String(text).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase(),search=el('input','','gh-rule-search'),none=el('p','Không có luật nào khớp.','gh-rule-none');
    search.type='search';search.placeholder='Tìm luật, ví dụ: ủng hộ';search.setAttribute('aria-label','Tìm luật');search.dataset.action='rule-search';none.hidden=true;
    const byId=new Map(concepts.list.map(c=>[c.id,c])),groups=array(rules.groups).map(g=>{
      const node=el('section','','gh-rule-group'),grid=el('div','','gh-rule-links'),links=g.ids.map(id=>byId.get(id)).filter(Boolean).map(c=>{const link=ruleLink(c.title,c.id);grid.append(link);return {link,words:plain(c.title+' '+c.text)};});
      node.append(el('h3',g.title),grid);return {node,links};
    });
    search.addEventListener('input',()=>{
      const words=plain(search.value??'').split(/\s+/).filter(Boolean);let found=0;
      for(const g of groups){let here=0;for(const l of g.links){const hit=words.every(w=>l.words.includes(w));l.link.hidden=!hit;if(hit)here++;}g.node.hidden=!here;found+=here;}
      none.hidden=found>0;
    });
    return [search,...groups.map(g=>g.node),none];
  }
  // Two tabs: the approved picture, then the full wording. A picture is art only;
  // every rule it names is a text link beside it. A topic has steps with small
  // pictures in both tabs instead; its second tab is still the full wording.
  function renderConcept(){
    const view=ruleHistory.at(-1),concept=view&&concepts.get(view.id);if(!concept)return;
    const topic=concepts.topic?.(view.id)??null,picture=topic?null:concepts.overview?.(view.id)??null,tab=topic||picture?view.tab:'detail';
    modal.dataset.kind='concept';modalTitle.textContent=concept.title;modal.setAttribute('aria-label',concept.title);ruleBack.hidden=ruleHistory.length<2&&!ruleReturn;
    const nodes=[];
    if(topic||picture){
      const bar=el('div','','gh-concept-tabs');bar.setAttribute('role','tablist');
      for(const [id,label] of [['overview','Khái quát'],['detail','Chi tiết']]){const b=button(label,'concept-'+id,()=>showConceptTab(id));b.setAttribute('role','tab');b.setAttribute('aria-selected',String(id===tab));b.tabIndex=id===tab?0:-1;b.addEventListener('keydown',e=>{if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;e.preventDefault?.();showConceptTab(id==='overview'?'detail':'overview');});bar.append(b);}
      nodes.push(bar);
    }
    if(tab==='overview'){
      const links=(label,ids)=>appendRuns(el('p','','gh-concept-links'),[{text:label},...ids.flatMap((id,i)=>[...(i?[{text:' · '}]:[]),{text:concepts.get(id).title,conceptId:id}])],concept.id);
      const related=[...new Set(concept.rules.flat().map(r=>r.conceptId).filter(id=>id&&id!==concept.id&&!picture?.shared.includes(id)))];
      if(topic)nodes.push(appendRuns(el('p','','gh-rule-text'),topic.lead,concept.id),flowSteps(topic.overview,concept.id));
      else{
        if(picture.shared.length>1)nodes.push(links('Trong hình này: ',picture.shared));
        if(picture.note)nodes.push(el('p',picture.note,'gh-concept-note'));
        const figure=el('div','','gh-concept-picture'),img=document.createElement('img');figure.style.setProperty('aspect-ratio',picture.width+'/'+(picture.height-picture.cropTop));
        img.alt='Minh họa '+concept.title+'. Tab Chi tiết có đủ quy tắc bằng chữ.';img.draggable=false;img.dataset.asset=picture.assetId;img.style.setProperty('top',-picture.cropTop/(picture.height-picture.cropTop)*100+'%');
        img.addEventListener('error',()=>{figure.replaceChildren(el('p','Không tải được hình. Mời xem tab Chi tiết.'));figure.style.setProperty('aspect-ratio','auto');});img.src=picture.url;figure.append(img);nodes.push(figure);
      }
      if(related.length)nodes.push(links('Khái niệm liên quan: ',related));
    }else if(topic)nodes.push(flowSteps(concept.rules.map((text,i)=>({text,scene:topic.scenes[i]})),concept.id));
    else nodes.push(...concept.rules.map(line=>appendRuns(el('p','','gh-rule-text'),line,concept.id)));
    modalBody.replaceChildren(...nodes);
  }
  // A concept that shares a picture opens at its own part of it.
  function placeConcept(){
    const view=ruleHistory.at(-1),picture=concepts?.overview?.(view?.id);if(!view)return;const saved=view.scroll[view.tab];if(saved!==null){modalBody.scrollTop=saved;return;}
    const figure=view.tab==='overview'&&picture&&picture.top>picture.cropTop+20?[...modalBody.children].find(n=>n.className==='gh-concept-picture'):null;
    modalBody.scrollTop=figure?.getBoundingClientRect?figure.offsetTop-modalBody.offsetTop+figure.getBoundingClientRect().width/picture.width*(picture.top-picture.cropTop)-(modalBody.children[0].offsetHeight??0)-8:0;
  }
  function keepConceptScroll(){const view=ruleHistory.at(-1);if(view)view.scroll[view.tab]=modalBody.scrollTop??0;}
  function showConceptTab(tab){keepConceptScroll();ruleHistory.at(-1).tab=tab;renderConcept();placeConcept();[...modalBody.children[0].children].find(b=>b.dataset.action==='concept-'+tab)?.focus?.({preventScroll:true});}
  // One dialog and one history: a rule already in it is returned to, not stacked again.
  function openConcept(id){
    if(modal.open&&modal.dataset.kind==='concept')keepConceptScroll();else{
      ruleHistory=[];ruleOrigin=document.activeElement?.dataset?.action??null;
      // Opened from a card or a note: keep that text, its tab and its position.
      ruleReturn=modal.open?{kind:modal.dataset.kind,title:modalTitle.textContent,label:modal.getAttribute?.('aria-label')??modalTitle.textContent,nodes:[...modalBody.children],scroll:modalBody.scrollTop??0,focus:document.activeElement}:null;
    }
    const seen=ruleHistory.findIndex(x=>x.id===id);if(seen>=0)ruleHistory.length=seen+1;else ruleHistory.push({id,tab:concepts.topic?.(id)||concepts.overview?.(id)?'overview':'detail',scroll:{overview:null,detail:null}});
    renderConcept();if(!modal.open)modal.showModal();placeConcept();
  }
  // Leaving a rule returns to the text it was opened from, never to the board.
  function leaveConcept(){
    const back=ruleReturn;ruleHistory=[];ruleReturn=null;ruleBack.hidden=true;if(!back)return modal.close();
    modal.dataset.kind=back.kind;modalTitle.textContent=back.title;modal.setAttribute('aria-label',back.label);modalBody.replaceChildren(...back.nodes);modalBody.scrollTop=back.scroll;
    rerender();if(modal.open&&back.focus?.isConnected)back.focus.focus?.({preventScroll:true});
  }
  modal.addEventListener('cancel',e=>{if(modal.dataset.kind==='concept'&&ruleReturn){e.preventDefault?.();leaveConcept();}});
  modal.addEventListener('close',()=>{if(!disposed&&(choicePrompt&&prompted!==choicePrompt.key||root.dataset.phase==='terminal'&&!endShown))setTimeout(()=>{if(!disposed&&!modal.open)rerender();},0);ruleBack.hidden=true;ruleReturn=null;if(!ruleHistory.length)return;ruleHistory=[];const target=ruleOrigin&&[...(root.querySelectorAll?.('[data-action]')??[])].find(n=>n.dataset.action===ruleOrigin);target?.focus?.();});
  // The story of the game, newest first. It reads played events only.
  function renderHistory(keep=false){
    const played=session.history(),view=historyView(played,session.snapshot().authoritative.state,viewerOf(session.snapshot().authoritative.state)),s=historyState,before=modalBody.scrollHeight??0,at=modalBody.scrollTop??0;historyCount=played.length;
    modal.dataset.kind='history';modalTitle.textContent='Lịch sử ván';modal.setAttribute('aria-label','Lịch sử ván');
    if(!view.filters.some(f=>f.id===s.filter))s.filter='all';if(s.round!=='all'&&!view.rounds.some(r=>String(r)===s.round))s.round='all';
    const bar=el('div','','gh-history-bar'),body=el('div','','gh-history');
    for(const f of view.filters){const b=button('','history-filter-'+f.id,()=>{s.filter=f.id;s.shown=60;renderHistory();modalBody.scrollTop=0;});addImage(b,f.assetId,'gh-icon');b.append(el('span',f.label));b.setAttribute('aria-pressed',String(f.id===s.filter));bar.append(b);}
    if(view.rounds.length>1){const pick=el('select','','gh-history-round');pick.dataset.action='history-round';pick.setAttribute('aria-label',view.roundName??'Vòng');for(const r of ['all',...view.rounds]){const o=el('option',r==='all'?'Mọi '+(view.roundName??'Vòng').toLowerCase():(view.roundName??'Vòng')+' '+r);o.value=String(r);o.selected=String(r)===s.round;pick.append(o);}pick.value=s.round;pick.addEventListener('change',()=>{s.round=pick.value;s.shown=60;renderHistory();modalBody.scrollTop=0;});bar.append(pick);}
    const rows=view.entries.filter(e=>(s.filter==='all'||e.filters.includes(s.filter))&&(s.round==='all'||String(e.round)===s.round)).reverse();let group=null;
    for(const e of rows.slice(0,s.shown)){
      if(e.group!==group){group=e.group;const head=el('h3',e.group,'gh-history-group');head.dataset.side=e.side;body.append(head);}
      const row=el('div','','gh-history-row'),open=s.open.has(e.id),more=e.details.length>0,main=more?button('','history-item-'+e.id,()=>{open?s.open.delete(e.id):s.open.add(e.id);renderHistory(true);}):el('div');main.className='gh-history-main';row.dataset.side=e.side;if(e.tone)row.dataset.tone=e.tone;
      addImage(main,e.actorAssetId,'gh-history-actor');if(e.assetId!==e.actorAssetId)addImage(main,e.assetId,'gh-icon');main.append(el('span',e.text));if(more){main.setAttribute('aria-expanded',String(open));main.append(el('small',open?'Thu gọn':'Chi tiết'));}
      row.append(main);if(e.tiles.length){const b=button('Xem ô','history-locate-'+e.id,()=>locate(e.tiles));b.title='Chỉ vị trí trên bàn chơi hiện tại';b.classList.add('gh-history-locate');row.append(b);}
      if(open){const list=el('ul','','gh-history-details');for(const d of e.details)list.append(el('li',d));row.append(list);}
      body.append(row);
    }
    if(!rows.length)body.append(el('p','Chưa có diễn biến phù hợp.'));if(rows.length>s.shown)body.append(button('Xem thêm','history-more',()=>{s.shown+=60;renderHistory(true);}));
    modalBody.replaceChildren(bar,body);modalBody.scrollTop=keep?at:at>0?at+Math.max(0,(modalBody.scrollHeight??0)-before):0;
  }
  // Show where it happened on the board as it is now, then offer the way back.
  function locate(tiles){
    historyState.scroll=modalBody.scrollTop??0;located=new Set(tiles);if(locateTimer!==null)clearTimeout(locateTimer);locateTimer=setTimeout(()=>{located=null;locateTimer=null;if(!disposed)rerender();},8000);locateTimer?.unref?.();
    modal.close();rerender();mapShell.scrollIntoView?.({block:'nearest'});
  }
  const freshHistory=()=>({filter:'all',round:'all',open:new Set(),shown:60,scroll:0});
  function openHistory(){
    if(historyView){const back=located!==null;historyState??=freshHistory();renderHistory();modalBody.scrollTop=0;if(!modal.open)modal.showModal();if(back)modalBody.scrollTop=historyState.scroll;return;}
    modal.dataset.kind='history';modalTitle.textContent='Lịch sử ván';modal.setAttribute('aria-label','Lịch sử ván');
    const events=session.history().reverse(),body=el('div','','gh-history'),more=button('Xem thêm','history-more',()=>page());let shown=0;
    function page(){for(const e of events.slice(shown,shown+40)){const line=el('div','','gh-history-row');addImage(line,eventAsset(e),'gh-icon');line.append(el('span',eventLabel(e)),el('small','Bước '+e.revision));body.append(line);}shown+=40;more.hidden=shown>=events.length;}
    modalBody.replaceChildren(el('p','Chỉ xem lại diễn biến; không thay đổi trạng thái ván.'),body,more);page();if(!events.length)body.append(el('p','Chưa có diễn biến.'));modalBody.scrollTop=0;if(!modal.open)modal.showModal();
  }
  // The result, then what to do next. The board and the history stay readable.
  function openEnding(end=describe(session.snapshot().authoritative.state,viewerOf(session.snapshot().authoritative.state)).ending){
    if(!end)return;endShown=true;modal.dataset.kind='end';modal.dataset.tone=end.won?'won':'lost';modalTitle.textContent=end.title;modal.setAttribute('aria-label',end.title);
    const list=el('div','','gh-end-rows');for(const r of end.rows){const row=el('div','','gh-end-row');addImage(row,r.assetId,'gh-end-portrait');const words=el('div');words.append(el('strong',r.name+(r.id===context.sessionId?' (Bạn)':'')),el('small',r.detail));row.append(words);const facts=el('span','','gh-end-facts');for(const m of r.metrics)metric(facts,m);row.append(facts,statusBadge(r.status,r.reached?'done':'neutral','gh-end-status'));list.append(row);}
    const foot=el('div','','gh-end-actions'),note=el('p','','gh-end-note');note.setAttribute('role','status');
    foot.append(button('Xem bàn chơi','end-board',()=>modal.close()),button('Lịch sử','end-history',()=>openHistory()));
    if(typeof context.restart==='function'){const again=button('Ván mới','end-restart',async()=>{again.disabled=true;note.textContent='Đang mở ván mới…';try{await context.restart();}catch{if(!disposed){again.disabled=false;note.textContent='Chưa mở được ván mới. Hãy thử lại.';}}});again.classList.add('gh-choice-commit');foot.append(again);note.textContent=end.restartNote??'Ván mới giữ nguyên phòng, người chơi và số lá Máy khó; mọi người chọn phe lại.';}
    else if(context.host===false)note.textContent='Chủ phòng có thể mở ván mới; bạn sẽ được đưa vào tự động.';
    modalBody.replaceChildren(el('p',end.reason,'gh-end-reason'),...(end.summary?[el('p',end.summary,'gh-end-summary')]:[]),list,note,foot);modalBody.scrollTop=0;if(!modal.open)modal.showModal();
  }
  function compactArt(button,object,cls){
    if(!object.assetId)return;
    button.classList.add('gh-art-only');button.textContent='';button.title=object.label??object.id;button.setAttribute('aria-label',object.label??object.id);addImage(button,object.assetId,cls);
    if(Number.isFinite(object.rotationDeg))button.style.setProperty('--gh-art-rotation',object.rotationDeg+'deg');
    if(object.direction==='LEFT'||object.direction==='RIGHT'){const lights=el('span','','gh-engine-lights');lights.dataset.direction=object.direction;lights.append(el('i'),el('i'));button.append(lights);}
    if(Number.isSafeInteger(object.count)&&object.count>1)button.append(el('span',String(object.count),'gh-piece-count'));
  }
  function costIcons(parent,costs){for(const id of new Set(array(costs).map(c=>c.resourceId)))addImage(parent,resourceAsset(id),'gh-icon');}
  async function sendTarget(kind,id){if(await session.chooseAction(kind))return session.chooseTarget(id);return false;}
  // A concurrent camp confirmation can advance the room revision even though
  // this player's own legal tile is unchanged. Recheck once after a known
  // stale rejection; an unknown receipt must never be resubmitted as new.
  async function confirmLockedTarget(kind,id){
    for(let attempt=0;attempt<2;attempt++){
      const now=session.snapshot(),a=findAction(now.authoritative?.state,kind);
      if(!now.canInteract||!a?.enabled||!array(a.targets).some(t=>t.id===id))return false;
      if(!await session.chooseAction(kind)||!await session.chooseTarget(id))return false;
      if(await session.commitStaged())return true;
      if(session.snapshot().error!=='STALE_REVISION')return false;
    }
    return false;
  }
  // The same recheck for a decision without a target: another player's step may have
  // arrived first, and the offer is read again before the command is repeated.
  async function confirmAction(kind){
    for(let attempt=0;attempt<2;attempt++){
      const now=session.snapshot();if(!now.canInteract||!findAction(now.authoritative?.state,kind)?.enabled)return false;
      if(await session.chooseAction(kind)&&(!session.snapshot().staged||await session.commitStaged()))return true;
      if(session.snapshot().error!=='STALE_REVISION')return false;
    }
    return false;
  }
  const confirmInitialCamp=id=>confirmLockedTarget('PLACE_INITIAL_CAMP',id);
  // The guide has a fixed size. Text, choices and confirmation each keep their
  // own zone and scroll inside it, so no phase can push the board down.
  function arrangeGuide(){
    stageZones=null;
    const text=el('div','','gh-guide-text'),choices=el('div','','gh-guide-choices'),commit=el('div','','gh-guide-commit');
    const nodes=[...guideBody.children],isLock=n=>n.className.includes('gh-lock');for(const node of [...nodes.filter(isLock),...nodes.filter(n=>!isLock(n))]){const action=node.dataset.action;(!action?text:/^(confirm-|commit$|cancel-|retry$|undo$|END_ACTIONS$)/.test(action)?commit:choices).append(node);}
    linkGuide([...text.children]);
    if(staged){stageZones={text:text.children.length?text:null,choices:choices.children.length?choices:null,commit:commit.children.length?commit:null};guideBody.replaceChildren();return;}
    guideBody.replaceChildren(text,...[choices,commit].filter(zone=>zone.children.length));
  }
  // Armed only for the position it was pressed in: any change on the table takes it back.
  const armedOffer=snap=>{const a=staged&&armed&&!snap.busy&&!snap.staged&&!snap.selectedAction&&armed.revision===snap.authoritative?.revision?findAction(snap.authoritative.state,armed.kind):null;return a?.enabled?a:null;};
  const itemPrompt=model=>{const item=openItem&&model.stage.tray?.items.find(i=>i.id===openItem);return item?'Chọn cách dùng '+item.label+'.':null;};
  // Moves the shared parts between the two layouts: the board, the event line and the guide.
  function arrange(on){
    if(on===staged)return;staged=on;root.classList.toggle('gh-staged',on);context.roomMenu?.compact?.(on);
    if(on){root.replaceChildren(stage.node,result,modal,pieceMenu,roomNote);stage.board.append(mapShell);}
    else{layout.replaceChildren(mapShell,roster);header.append(live,guide);root.replaceChildren(header,result,layout,modal,pieceMenu,roomNote);watching=null;preview=null;openItem=null;}
    if(typeof window!=='undefined'&&typeof Event==='function')window.dispatchEvent?.(new Event('resize'));
  }
  function showBoard(){const box=map.getBoundingClientRect?.();if(box&&typeof window!=='undefined'&&(box.top<0||box.top>window.innerHeight-120))mapShell.scrollIntoView?.({block:'start'});}
  // Pieces that pulse while their owner is the one the bottom bar shows.
  function seenParts(board,viewer,own){
    if(marks?.parts)return new Set(marks.parts);const who=watching??marks?.owner??(own?viewer:null);if(!who)return new Set();
    if(who==='machine')return new Set([...array(board?.pieces).filter(p=>p.definitionId==='furnace'),...array(board?.edgeMarkers).filter(m=>m.definitionId==='engine')].map(x=>x.id));
    return new Set(array(board?.pieces).filter(p=>p.definitionId==='organizer'&&p.ownerId===who).map(p=>p.id));
  }
  function openMachineSide(){
    const snap=session.snapshot(),model=describe(snap.authoritative.state,viewerOf(snap.authoritative.state));if(!model.machineLibrary)return;rosterLibrary=model.machineLibrary;
    modal.dataset.kind='machine-side';modalTitle.textContent='Phe người máy';modal.setAttribute('aria-label','Phe người máy');const box=el('div','','gh-machine-side');
    if(model.machineSide)opponentPanel(box,model.machineSide,{last:array(model.resolvingCards).length?null:lastDrawn(snap,model)});else box.append(button('Xem tất cả lá','roster-machine-library',()=>openLibrary(rosterLibrary)));
    modalBody.replaceChildren(box);modalBody.scrollTop=0;if(!modal.open)modal.showModal();
  }
  function soundRows(){
    const row=(key,label)=>{const box=el('label','','gh-sound-row'),input=el('input');input.type='range';input.min='0';input.max='100';input.step='5';input.value=String(sounds.settings()[key]);input.dataset.action='sound-'+key;
      input.addEventListener('input',()=>sounds.change({[key]:Number(input.value),muted:false}));if(key==='effects')input.addEventListener('change',()=>sounds.play('turn'));box.append(menuIcon(key),el('span',label),input);return box;};
    const all=menuSound=el('button','','gh-button gh-stage-menu-row');all.type='button';all.dataset.action='menu-sound';
    all.addEventListener('click',()=>{sounds.change({muted:!sounds.settings().muted});sounds.play('tap');});paintSound();
    return [row('music','Nhạc nền'),row('effects','Tiếng động'),all];
  }
  const isAway=id=>id!==context.sessionId&&context.players?.get(id)?.status==='offline';
  /** A line that waits for people. When all of them lost the connection, that is the reason to give; otherwise their names follow. */
  function waitLine(text,ids,rows){
    const wanted=[...new Set(array(ids))].filter(id=>id!==context.sessionId),gone=wanted.filter(isAway),names=gone.map(id=>nameFor(id,rows)).join(', ');
    return el('p',!gone.length?text:gone.length===wanted.length?'Chờ '+names+' kết nối lại.':text+' '+names+' mất kết nối.',gone.length?'gh-away-line':'');
  }
  // One short line when somebody else leaves or returns. A short gap says nothing, and for the host the room has its own line.
  const roomNote=el('p','','gh-room-note'),told=new Map();let settleTimer=null,noteTimer=null;roomNote.setAttribute('role','status');roomNote.hidden=true;root.append(roomNote);
  function tellRoom(){
    clearTimeout(settleTimer);if(!told.size){for(const p of array(context.players?.list?.()))told.set(p.id,p.status);return;}
    settleTimer=setTimeout(()=>{
      const left=[],back=[];for(const p of array(context.players?.list?.())){const was=told.get(p.id);told.set(p.id,p.status);if(was&&was!==p.status&&!p.host&&p.id!==context.sessionId)(p.status==='offline'?left:back).push(p.displayName);}
      if(!left.length&&!back.length)return;
      roomNote.textContent=[left.length?left.join(', ')+' mất kết nối.':'',back.length?back.join(', ')+' đã kết nối lại.':''].filter(Boolean).join(' ');roomNote.dataset.tone=left.length?'away':'back';roomNote.hidden=false;
      clearTimeout(noteTimer);noteTimer=setTimeout(()=>{roomNote.hidden=true;},5000);
    },1500);
  }
  // Who has lost the connection, in words; empty while everybody is there.
  const awayText=()=>{const list=array(context.players?.list?.()).filter(p=>p.status==='offline');return list.length?list.map(p=>p.id===context.sessionId?'Bạn':p.displayName).join(', ')+' mất kết nối':'';};
  /** The row of the room: one dot for each player, green while connected and red when not, and the names of those who are not. */
  function paintPeople(){
    if(!menuPeople)return;const {row,item}=menuPeople,list=array(context.players?.list?.()),fresh=array(context.roomMenu?.items?.()).find(i=>i.id===item.id)??item,away=awayText(),words=el('span','','gh-menu-words');
    words.append(el('span',fresh.label));if(away)words.append(el('small',away));row.replaceChildren(menuIcon(fresh.icon??'people'),words);
    if(list.length>1){const dots=el('span','','gh-menu-dots');dots.setAttribute('aria-hidden','true');for(const p of list){const dot=el('i');dot.dataset.status=p.status;dots.append(dot);}row.append(dots);}
  }
  function openStageMenu(){
    modal.dataset.kind='menu';modalTitle.textContent='Menu';modal.setAttribute('aria-label','Menu');const box=el('div','','gh-stage-menu'),busy=session.snapshot().busy;
    const line=(id,label,icon,run,disabled=false)=>{const b=button('','menu-'+id,()=>{modal.close();run();},disabled);b.classList.add('gh-stage-menu-row');b.append(icon,el('span',label));box.append(b);return b;},robot=menuIcon('machine');addImage(robot,'mech','');
    line('help','Hướng dẫn',menuIcon('help'),()=>openHelp());line('history','Lịch sử',menuIcon('history'),()=>openHistory(),busy);line('machine','Phe người máy',robot,()=>openMachineSide());
    if(sounds)box.append(...soundRows());
    menuPeople=null;for(const i of array(context.roomMenu?.items?.())){const row=line('room-'+i.id,i.label,menuIcon(i.icon??i.id),i.run);if(i.id==='people'){menuPeople={row,item:i};paintPeople();}}if(context.roomMenu?.version)box.append(el('p',context.roomMenu.version,'gh-stage-version'));
    modalBody.replaceChildren(box);modalBody.scrollTop=0;if(!modal.open)modal.showModal();
  }
  // Pings: the leader portrait shows its piece to the viewer only; a double click or
  // double tap on a tile shows that tile to everyone in the room. Neither is a command.
  const stageNode=()=>map.querySelector?.('.gh-hex-stage')??map;
  function pingLeader(piece,color){
    const box=map.getBoundingClientRect?.();if(box&&typeof window!=='undefined'&&(box.top<0||box.bottom>window.innerHeight))mapShell.scrollIntoView?.({block:'center'});
    pings.add({tileId:piece.tileId,pieceId:piece.id,color},stageNode());
  }
  // The face in the bottom bar: rings on the tile its Organizer stands on, again at every press.
  function pingHome(id){
    const piece=piecesNow.find(x=>x.definitionId==='organizer'&&x.ownerId===id);
    if(piece?.tileId)pings.add({tileId:piece.tileId,color:colorOf(id)},stageNode());
  }
  // Parts of the Machine: rings for this player only, like the leader's portrait.
  function pingParts(parts){
    const box=map.getBoundingClientRect?.();if(box&&typeof window!=='undefined'&&(box.top<0||box.bottom>window.innerHeight))mapShell.scrollIntoView?.({block:'center'});
    for(const p of parts)pings.add({...p,color:'machine'},stageNode());
  }
  const colorOf=id=>rosterNow.find(p=>p.id===id)?.factionColor;
  function pingTile(tileId){if(typeof context.ping!=='function')return;pings.add({tileId,color:colorOf(viewerOf(session.snapshot().authoritative?.state))},stageNode());Promise.resolve(context.ping(tileId)).catch(()=>{/* a lost ping is not worth a message */});}
  function receivePings(list){for(const p of array(list))if(p.id>seenPing){seenPing=p.id;if(p.seatId!==context.sessionId)pings.add({tileId:p.tileId,color:colorOf(p.seatId)},stageNode());}}
  // Counted by tile, not by element: the board may be redrawn between the two taps.
  // A tile whose click acts at once (no confirmation) keeps that click and is never pinged.
  const tileAt=e=>e.target.closest?.('[data-tile]');
  map.addEventListener('pointerdown',e=>{pressAt=e.isPrimary&&e.button===0?{x:e.clientX,y:e.clientY,tile:tileAt(e)?.dataset.tile,acts:tileAt(e)?.dataset.actsAtOnce==='true'}:null;});
  map.addEventListener('pointerup',e=>{
    const p=pressAt;pressAt=null;if(!p?.tile||Math.hypot(e.clientX-p.x,e.clientY-p.y)>12){firstTap=null;return;}
    if(firstTap&&firstTap.tile===p.tile&&e.timeStamp-firstTap.time<400){firstTap=null;if(!p.acts)pingTile(p.tile);}
    else firstTap=p.acts?null:{tile:p.tile,time:e.timeStamp};
  });
  function rerender(){lastRender='';render(session.snapshot());}
  function setMenu(level){menuLevel=level;rerender();if(level)[...(pieceMenu.children[1]?.children??[])].map(n=>n.dataset.action?n:n.children[0]).find(b=>b?.dataset.action?.startsWith('menu-')&&!b.disabled)?.focus?.();}
  // Keep the menu beside its piece and inside the visible window.
  function placeMenu(){
    if(pieceMenu.hidden||!menuAnchor?.getBoundingClientRect||typeof window==='undefined')return;
    const a=menuAnchor.getBoundingClientRect(),m=pieceMenu.getBoundingClientRect(),gap=8,edge=6,W=document.documentElement.clientWidth,H=window.innerHeight;
    const left=a.right+gap+m.width<=W-edge?a.right+gap:a.left-gap-m.width>=edge?a.left-gap-m.width:Math.max(edge,Math.min(W-m.width-edge,(a.left+a.right-m.width)/2));
    pieceMenu.style.setProperty('left',left+'px');pieceMenu.style.setProperty('top',Math.max(edge,Math.min(H-m.height-edge,(a.top+a.bottom-m.height)/2))+'px');
  }
  // One menu: actions or items, then a page for each, then the uses of one item. Opening
  // or going back sends nothing; authority offers alone decide what is enabled.
  // One list in a fixed order: a green frame can be chosen; faded text cannot, and is
  // not a button, so its name opens the rule and the text says what is missing.
  function renderMenu(menu,auth,can){
    const offer=kind=>findAction(auth,kind),rolls=u=>offer(u.kind)?.enabled===true&&offer(u.kind).randomness==='roll',usable=i=>i.uses.some(u=>offer(u.kind)?.enabled),item=menu.items.find(i=>i.id===menuLevel);
    const row=(label,action,run,{disabled=false,reason='',assetId=null,note='',risk=null,costs=[],concept=null,opensPage=false}={})=>{
      if(disabled){
        const line=el('div','','gh-menu-locked');line.setAttribute('role','group');line.setAttribute('aria-label','Chưa thực hiện được');line.dataset.locked=action;line.append(appendRuns(el('span','','gh-menu-label'),[{text:label.replace(/ ›$/,''),conceptId:concept}]));if(reason?.length)line.append(appendRuns(el('small','','gh-menu-reason'),reason));return line;
      }
      // The button is the whole frame; the text lies over it and only its rule names take a click.
      const line=el('div','','gh-menu-row'),b=button('',action,run,!can),name=label.replace(/ ›$/,'');line.setAttribute('role','none');b.setAttribute('role','menuitem');b.setAttribute('aria-label',name);line.append(b);addImage(line,assetId,'gh-icon');
      line.append(appendRuns(el('span','','gh-menu-label'),[{text:name,conceptId:opensPage?null:concept}]));
      if(costs.length)costIcons(line,costs);if(note)line.append(el('small',note,'gh-menu-note'));
      if(risk)line.append(appendRuns(el('small','','gh-menu-risk'),risk));return line;
    };
    // A price is worth a mark only when something changed it from the usual one.
    const unusual=u=>array(offer(u.kind)?.costs).filter(c=>c.resourceId!==u.usualCost?.resourceId||c.amount!==u.usualCost.amount);
    const use=u=>{const o=offer(u.kind);return row(u.label??o?.label??u.kind,'menu-'+u.kind,()=>{menuLevel=null;void session.chooseAction(u.kind);rerender();},{disabled:!o?.enabled,assetId:u.assetId,reason:u.reason,note:u.note,concept:u.concept,costs:unusual(u),risk:rolls(u)?menu.risk?.note:null});};
    const head=el('div','','gh-menu-head'),list=el('div','','gh-menu-list');
    if(menuLevel!=='root')head.append(button('‹ Quay lại','menu-back',()=>setMenu(item?'items':'root')));
    head.append(el('strong',item?item.label:menuLevel==='items'?'Dùng vật phẩm':menuLevel==='actions'?menu.actionsLabel:menu.label),button('×','menu-close',()=>setMenu(null)));head.children[head.children.length-1].setAttribute('aria-label','Đóng menu');
    const shown=item?item.uses:menuLevel==='actions'?menu.actions:[];let entries;
    if(shown.length)entries=shown.map(use);
    else if(menuLevel==='items')entries=menu.items.map(i=>row(i.label,'menu-item-'+i.id,()=>setMenu(i.id),{assetId:i.assetId,disabled:!usable(i),reason:i.available?'Chưa có mục tiêu hợp lệ.':'Chưa có vật phẩm này.',note:'Đã có',concept:i.concept}));
    else entries=[row(menu.actionsLabel+' ›','menu-actions',()=>setMenu('actions'),{disabled:!menu.actions.some(u=>offer(u.kind)?.enabled),reason:menu.actionsReason,concept:menu.actionsConcept,opensPage:true}),row('Dùng vật phẩm ›','menu-items',()=>setMenu('items'),{disabled:!menu.items.some(usable),reason:'Chưa có vật phẩm dùng được.',concept:menu.itemsConcept,opensPage:true}),...array(menu.extras).map(use)];
    list.append(...entries);
    const danger=menu.risk?.fall&&shown.some(rolls)?[appendRuns(el('p','','gh-menu-danger'),menu.risk.fall)]:[];
    pieceMenu.setAttribute('aria-label',head.children[head.children.length-2].textContent);pieceMenu.replaceChildren(head,list,...danger);
  }
  // The offer itself says whether it rolls; the binding words how much is at stake.
  function guideRisk(offer,model){
    const risk=offer?.randomness==='roll'?model.actionMenu?.risk:null;if(!risk)return null;
    guideBody.append(appendRuns(el('span','','gh-roll-note'),risk.note));if(risk.fall)guideBody.append(appendRuns(el('span','','gh-menu-danger'),risk.fall));return risk;
  }
  function costText(x){
    const repeat=x.undo==='allow'&&['roll','sample'].includes(x.randomness)?'Giữ kết quả ngẫu nhiên khi quay lại cùng tập kết quả hợp lệ':'';
    return [formatCosts(x.costs,resourceLabel),x.randomnessLabel??randomText[x.randomness],x.undo==='lock'?lockText:repeat].filter(Boolean).join(' | ');
  }
  // Before → after when the balance is public; otherwise the plain price.
  function costChange(costs,balances){return array(costs).map(c=>{const now=balances?.[c.actorId]?.[c.resourceId],label=resourceLabel(c.resourceId);return Number.isSafeInteger(now)?label+' '+now+' → '+(now+c.amount):'Tiêu hao: '+Math.abs(c.amount)+' '+label;}).join(' · ');}
  function nameFor(id,rows){return rows.find(p=>p.id===id)?.name??id;}
  function render(snap){
    if(disposed||!snap.authoritative)return;
    // Avoid recreating focused controls on an unchanged polling response.
    const key=JSON.stringify(snap);if(key===lastRender)return;
    try{
    const auth=snap.authoritative.state,display=snap.display?.state??auth,viewer=viewerOf(auth),model=describe(auth,viewer),visual=describe(display,viewerOf(display)),rows=array(snap.busy&&!model.parallelPlacement?visual.roster:model.roster);rosterNow=array(model.roster);piecesNow=array(visual.board?.pieces);
    const setup=model.publicSelection?.phase==='collecting'?model.publicSelection:null,firstPlayer=auth.world?.firstPlayerSelection;
    const can=snap.canInteract&&!auth.terminal,privateHand=compactGuide&&!setup&&!model.parallelPlacement&&model.hand?.commitInModal===true&&model.hand.actionKind==='SELECT_CARD'&&!(snap.busy&&visual.turnSide==='machine');
    const privateOffer=privateHand?findAction(auth,'SELECT_CARD'):null,privateTargets=new Set(array(privateOffer?.targets).map(t=>t.id));
    if(!privateHand||!privateOffer?.enabled||!privateTargets.has(handDraft))handDraft=null;
    const actionMenu=compactGuide&&!setup&&!model.parallelPlacement&&!privateHand&&(!snap.busy&&(array(auth.legalActions).some(a=>a.enabled&&a.kind!=='SELECT_CARD')||auth.pendingChoice?.ownerId===viewer||auth.canUndo===true));
    // A step of somebody else is named on the button; the stage then gives it a row of its own.
    const undoButton=()=>{const b=button(model.undoLabel??'Quay lại','undo',()=>void session.undo(),!can);if(model.undoLabel&&model.undoLabel!=='Quay lại')b.classList.add('gh-undo-named');return b;};
    arrange(!!stage?.allowed()&&!setup&&!!model.stage);
    if(sounds&&!snap.busy)sounds.tune(sound.tension(model,auth));
    const pieceActions=compactGuide&&!snap.busy&&!auth.terminal&&!auth.pendingChoice&&!setup&&!model.parallelPlacement&&!privateHand&&array(model.board?.pieces).some(p=>p.id===model.actionMenu?.pieceId)?model.actionMenu:null;
    if(!pieceActions||menuLevel&&!['root','actions','items',...pieceActions.items.map(i=>i.id)].includes(menuLevel))menuLevel=null;menuAnchor=null;
    historyButton.hidden=!model.machineLibrary||!!setup;historyButton.disabled=snap.busy&&!historyView;historyButton.textContent=located?'Về lịch sử':'Lịch sử';helpButton.hidden=!model.help;choicePrompt=null;
    root.dataset.revision=String(snap.authoritative.revision);root.dataset.phase=setup?'setup':model.parallelPlacement?'setup-placement':snap.busy?'resolving':auth.terminal?'terminal':model.setupPlacement?'setup-placement':'play';
    phase.textContent=setup?'Chọn phe':auth.terminal&&!snap.busy&&model.ending?'Ván đã kết thúc':visual.phase??'';round.textContent=visual.round??'';
    status.textContent=compactGuide&&snap.currentEvent?'':snap.busy?'Đang xử lý':snap.sending?'Đang gửi':auth.terminal?(model.ending?'':'Kết thúc'):setup?(setupRenderer?'':'Chọn công khai'):model.status??'';
    // Public allocation is live from authoritative state (not delayed by animation).
    const publicRows=setup?.participants??model.publicSelection?.participants??[];
    rosterRows.replaceChildren(...rows.map(p=>{
      const r=el('div','','gh-roster-row'),horizontal=!setup&&!!model.perimeterHud;
      r.dataset.actor=p.id;
      if(horizontal){r.classList.add('gh-faction-horizontal');if(p.factionColor)r.dataset.factionColor=p.factionColor;}
      const identity=horizontal?el('div','','gh-faction-identity'):r,body=horizontal?el('div','','gh-faction-body'):r;
      const assignment=publicRows.find(x=>x.actorId===p.id),effect=array((snap.busy?display:auth).effectBatches).flatMap(x=>array(x.actorStatuses)).find(x=>x.actorId===p.id);
      addImage(identity,p.flagAssetId,horizontal?'gh-faction-flag':'gh-metric-art');
      const leader=horizontal&&p.assetId?array(visual.board?.pieces).find(x=>x.definitionId==='organizer'&&x.ownerId===p.id):null;
      if(leader){const b=button('','ping-leader-'+p.id,()=>pingLeader(leader,p.factionColor));b.className='gh-roster-art gh-leader-ping';b.title='Tìm '+(leader.label??'Thủ lĩnh')+' trên bàn cờ';b.setAttribute('aria-label',b.title);addImage(b,p.assetId,'gh-leader-ping-art');identity.append(b);}
      else addImage(identity,p.assetId,'gh-roster-art');
      const heading=horizontal?el('div','','gh-faction-heading'):body;
      heading.append(el('strong',p.name+(p.id===context.sessionId?' (Bạn)':'')));
      const seat=context.players?.get(p.id);if(seat?.status==='offline'){r.dataset.connection='offline';heading.append(el('span','Mất kết nối','gh-seat-offline'));}
      if(assignment)heading.append(el('span',assignment.label??'Chưa chọn phe','gh-assignment'));
      if(firstPlayer&&setup){const v=firstPlayer.votes.find(x=>x.actorId===p.id);heading.append(el('span',v?.candidateId?'Đi đầu: '+nameFor(v.candidateId,rows):'Chưa chọn người đi đầu','gh-assignment'));}
      else if(model.setupPlacement&&firstPlayer?.locked&&firstPlayer.firstActorId===p.id)heading.append(el('span','Người đi đầu khi thiết lập','gh-assignment'));
      // When no active Defender is shown, use its otherwise empty
      // space for the existing status instead of reserving a second text row.
      const compactDetail=horizontal&&!p.revealedCard?p.detail:null;
      if(p.detail&&!compactDetail)heading.append(statusBadge(p.detail,p.detailTone,'gh-faction-detail'));
      if(effect){const [label,tone]={waiting:['Chờ xử lý','waiting'],processing:['Đang xử lý','processing'],done:['Đã xong','done'],skipped:['Bỏ qua','neutral']}[effect.status]??[effect.status,'neutral'];heading.append(statusBadge(label,tone,'gh-effect-status'));};
      if(horizontal){r.append(identity,body);body.append(heading);}
      // Tab 0 is the owner's hand (active card first) or an opponent's public active card.
      rosterDetails(r,p,body,identity,compactDetail,p.library?()=>openLibrary(p.library,0,p.id):null,snap.busy);
      if(p.library){
        if(horizontal&&p.library.tabs.every(t=>Number.isSafeInteger(t.count))){
          const piles=el('div','','gh-faction-piles');
          // Keep visual deck/hand order. Opponent active tab remains public, never a hand counter.
          const entries=p.library.tabs.map((tab,i)=>({tab,i}));if(entries[1]?.tab.pileAssetId==='pile-deck')entries.splice(0,2,entries[1],entries[0]);
          for(const {tab,i} of entries){
            const action=i===0?'library-'+p.id:'library-'+p.id+'-pile-'+i;
            const handEntry=privateHand&&seatsOf(auth).includes(p.id)&&tab.pileAssetId==='pile-hand'&&privateOffer?.enabled;
            const b=button('',action,()=>openLibrary(p.library,i,p.id),snap.busy);b.title=tab.label+' '+tab.count;b.setAttribute('aria-label',b.title);
            if(handEntry)b.classList.add('gh-pile-interactive');
            // The one pile a strip-sized card keeps: your hand, or another player's deck.
            if(tab.pileAssetId===(p.library.tabs.some(t=>t.pileAssetId==='pile-hand')?'pile-hand':'pile-deck'))b.classList.add('gh-pile-main');
            if(tab.pileAssetId)addImage(b,tab.pileAssetId,'gh-metric-art');else b.append(el('span','Hoạt động','gh-faction-public-active'));
            b.append(el('span',String(tab.count)));
            piles.append(b);
          }
          r.append(piles);
        }else body.append(button('Xem bài','library-'+p.id,()=>openLibrary(p.library,0,p.id),snap.busy));
      }
      if(compactGuide&&model.parallelPlacement?.stage==='first-player'){
        const placement=model.parallelPlacement,publicVote=placement.votes.find(v=>v.actorId===p.id)?.candidateId;heading.append(statusBadge(publicVote?'Đã chọn: '+nameFor(publicVote,rows):'Chưa bỏ phiếu',publicVote?'done':'pending','gh-faction-detail'));
      }
      return r;
    }));
    rosterTabs.replaceChildren();rosterTitle.textContent=auth.solo?'Hai phe của bạn':'Người chơi';if(!setup&&model.machineLibrary){rosterTabs.append(button('Phe thủ vệ','roster-defenders',()=>{rosterMode='defenders';lastRender='';render(snap);}),button('Phe người máy','roster-machine',()=>{rosterMode='machine';lastRender='';render(snap);}));for(const b of rosterTabs.children){b.setAttribute('aria-pressed',String(b.dataset.action==='roster-'+rosterMode));if(visual.turnSide&&b.dataset.action==='roster-'+visual.turnSide){const dot=el('span','','gh-turn-dot');dot.setAttribute('role','img');dot.setAttribute('aria-label','Đang tới lượt');dot.title='Đang tới lượt';b.append(dot);}}if(rosterMode==='machine'){rosterRows.replaceChildren();if(!visual.perimeterHud)for(const m of array(visual.hudCounters))metric(rosterRows,m);}}
    guideBody.replaceChildren();if(!compactGuide&&!setup&&!model.parallelPlacement&&model.machineLibrary)guideBody.append(button("Bài Máy / Nhà máy","machine-library",()=>openLibrary(model.machineLibrary),snap.busy));mapShell.replaceChildren(hud,map);map.replaceChildren();map.className='gh-map';hud.replaceChildren();hud.hidden=staged||setup!==null||(!visual.perimeterHud&&!array(visual.hudCounters).length);hud.className='gh-map-hud';
    if(!hud.hidden&&visual.perimeterHud){const h=visual.perimeterHud;hud.classList.add('gh-perimeter-hud');const inventory=el('div','','gh-map-inventory'),right=el('div','','gh-map-status'),burial=el('div','','gh-map-burial');inventory.dataset.hud='inventory';right.dataset.hud='toxic';burial.dataset.hud='burial';inventory.setAttribute('aria-label',(h.info?.inventory?.title??'Thành phần')+' · Đang có / giới hạn');for(const m of array(h.inventory))metric(inventory,m);if(h.direction)metric(inventory,h.direction);if(h.toxic)metric(right,h.toxic);burial.setAttribute('aria-label','Thủ vệ đã ngã xuống theo địa hình');addImage(burial,'pile-fallen','gh-burial-heading');for(const m of array(h.burial))metric(burial,m);hud.append(inventory,right,burial);if(h.rewild){const rewild=el('div','','gh-map-rewild');rewild.dataset.hud='rewild';metric(rewild,h.rewild);hud.append(rewild);}if(h.info)for(const box of hud.children){const zone=box.dataset.hud,title=h.info[zone]?.title;if(!title)continue;const b=button('','hud-info-'+zone,()=>{if(renderHudInfo(zone,h)&&!modal.open)modal.showModal();});b.className='gh-hud-hit';b.title='Xem chú thích: '+title;b.setAttribute('aria-label',b.title);box.append(b);}}else if(!hud.hidden)for(const m of visual.hudCounters)metric(hud,m);
    if(!setup&&visual.nextMachineCard&&!auth.terminal){
      const next=visual.nextMachineCard,item=el('div','','gh-resolving-card');
      item.append(el('strong','Bài Máy kế tiếp'));if(next.illustrated)illustratedFace(item,next);else{addImage(item,next.assetId,'gh-roster-art');item.append(el('span',next.label));if(next.description)item.append(el('p',next.description));}if(!compactGuide)guideBody.append(item);else if(rosterMode==='machine')rosterRows.append(item);
    }
    if(!setup)for(const r of array(visual.resolvingCards)){
      const item=el('div','','gh-resolving-card');item.dataset.sequence=r.sequenceId;
      item.append(el('strong',auth.terminal&&!snap.busy?'Bài khi ván kết thúc':'Đang xử lý bài'));
      if(r.card?.illustrated)illustratedFace(item,r.card);else{addImage(item,r.card?.assetId,'gh-roster-art');item.append(el('span',r.card?.label??''));if(r.card?.description)item.append(el('p',r.card.description));}if(!compactGuide)guideBody.append(item);else if(rosterMode==='machine')rosterRows.append(item);
    }
    // After the card being resolved, which is the news of the moment.
    if(!setup&&rosterMode==='machine'&&model.machineLibrary){
      rosterLibrary=model.machineLibrary;
      if(model.machineSide)opponentPanel(rosterRows,model.machineSide,{last:array(visual.resolvingCards).length?null:lastDrawn(snap,model)});else rosterRows.append(button('Xem tất cả lá','roster-machine-library',()=>openLibrary(rosterLibrary)));
    }
    if(setup&&setupRenderer){
      map.classList.add('gh-setup','gh-custom-setup');
      setupRenderer({isOffline:id=>context.players?.get(id)?.status==='offline',root:map,setup,firstPlayer,rows,viewerId:viewer,solo:!!auth.solo,snap,auth,can,actions:setupActions,el,button,addImage,
        getAction:kind=>findAction(auth,kind),
        refresh:()=>{lastRender='';render(session.snapshot());},
        chooseTarget:async(kind,id)=>{if(await session.chooseAction(kind))return session.chooseTarget(id);return false;},
        chooseAction:kind=>session.chooseAction(kind),commit:()=>session.commitStaged(),cancel:()=>session.cancelSelection(),retry:()=>session.retry(),openPreview:openLeaderPreview,openHelp:model.help&&!context.headerSlot?()=>openHelp():null});
    }else if(setup){
      map.classList.add('gh-setup');map.append(el('h2','Chọn phe công khai'),el('p','Mọi người thấy lựa chọn hiện tại của nhau. Có thể đổi hoặc bỏ chọn trước khi chủ phòng xác nhận.'));
      const select=findAction(auth,setupActions.select),legal=new Set(array(select?.targets).map(t=>t.id));
      for(const o of array(setup.options)){const claimed=o.selectedBy!==null&&o.selectedBy!==undefined,caption=o.selected?' - Bạn đang chọn':claimed?' - '+nameFor(o.selectedBy,rows):'';const b=button(o.label+caption,'faction-'+o.id,()=>sendTarget(setupActions.select,o.id),!can||!select?.enabled||!legal.has(o.id)||!o.available);addImage(b,o.flagAssetId,'gh-icon');addImage(b,o.assetId,'gh-icon');b.dataset.option=o.id;b.setAttribute('aria-pressed',String(o.selected));map.append(b);if(Array.isArray(o.previewCards))map.append(button('Xem bo bai: '+(o.leaderLabel??o.label),'leader-info-'+o.id,()=>openLeaderPreview(o),snap.busy));}
      guideBody.append(el('p',setup.ready&&firstPlayer&&!firstPlayer.firstActorId?'Cần thống nhất người đi đầu trước khi chủ phòng bắt đầu.':setup.ready?'Tất cả đã chọn. Chờ chủ phòng bắt đầu thiết lập.':'Chờ tất cả người chơi chọn phe.'));
      if(firstPlayer&&setup.ready){
        const vote=findAction(auth,'VOTE_FIRST_PLAYER');guideBody.append(el('h3','Chọn người đi đầu'),el('p',firstPlayer.firstActorId?'Đã thống nhất: '+nameFor(firstPlayer.firstActorId,rows):'Mọi người chọn cùng một người đi đầu. Có thể đổi lựa chọn.'));
        for(const t of array(vote?.targets))guideBody.append(button(t.label,'first-player-'+t.id,()=>sendTarget('VOTE_FIRST_PLAYER',t.id),!can||!vote.enabled));
      }
      for(const kind of [setupActions.clear,setupActions.finalize]){const a=findAction(auth,kind);if(a)guideBody.append(button(a.label,kind,()=>void session.chooseAction(kind),!can||!a.enabled));}
    }else if(model.parallelPlacement){
      const placement=model.parallelPlacement,own=placement.participants.find(p=>p.actorId===viewer),camp=findAction(auth,'PLACE_INITIAL_CAMP'),legal=new Set(array(camp?.targets).map(t=>t.id));
      if(campOwner!==own?.actorId){campOwner=own?.actorId;campDraft=null;}
      if(placement.stage==='hand'){
        const deal=placement.deal,offer=findAction(auth,deal.kind),targets=new Set(array(offer?.targets).map(t=>t.id));
        guideBody.append(el('p',deal.prompt));offerChoice({key:'solo-hand',can,title:deal.title,openLabel:deal.openLabel,lock:true,lead:array(deal.lead),options:deal.options.filter(o=>targets.has(o.id)),run:id=>confirmLockedTarget(deal.kind,id)});
        renderBoard(visual.board,null,false,snap.currentEvent,null,null,{selectedId:null,choose:()=>{}});
      }else if(placement.stage==='camp'){
        if(!own?.remaining)campDraft=null;
        if(!compactGuide)guideBody.append(el('h3','Đặt trại khởi đầu'));
        guideBody.append(el('p',placement.campPrompt??`${placement.participants.filter(p=>!p.remaining).length}/${placement.participants.length} người đã chốt`));
        guideBody.append(waitLine(own?.remaining?(campDraft&&!legal.has(campDraft)?'Ô đã chọn không còn hợp lệ. Hãy chọn ô khác.':'Chọn một ô sáng trên bàn cờ, rồi chốt Trại và Thủ lĩnh.'): 'Bạn đã chốt trại khởi đầu. Chờ '+(placement.participants.filter(p=>p.remaining).map(p=>nameFor(p.actorId,rows)).join(', ')||'các người chơi còn lại')+' chốt trại.',placement.participants.filter(p=>p.remaining).map(p=>p.actorId),rows));
        if(own?.remaining){guideBody.append(button('Chốt trại khởi đầu','confirm-initial-camp',async()=>{const id=campDraft;if(id)await confirmInitialCamp(id);},!can||!campDraft||!legal.has(campDraft)));if(campDraft&&!compactGuide)guideBody.append(button('Đổi ô','clear-initial-camp-draft',()=>{campDraft=null;lastRender='';render(session.snapshot());},!can));}
        renderBoard(visual.board,camp,can,snap.currentEvent,null,null,{selectedId:campDraft,choose:id=>{campDraft=id;lastRender='';render(session.snapshot());}});
      }else{
        campDraft=null;const vote=findAction(auth,'VOTE_INITIAL_PLAYER'),targets=new Set(array(vote?.targets).map(t=>t.id)),mine=placement.votes.find(v=>v.actorId===viewer)?.candidateId;
        if(staged)guideBody.append(el('p',mine?'Bạn chọn '+nameFor(mine,rows)+' đi đầu. Đổi được tới khi cả nhóm chọn cùng một người.':'Ai đi đầu? Cả nhóm cần chọn cùng một người.'));
        else if(compactGuide){guideBody.append(el('p',mine?'Đã chốt người đi đầu: '+nameFor(mine,rows)+'. Bạn có thể đổi phiếu trước khi đồng thuận.':'Cả nhóm cần chọn cùng một người đi đầu.'));const unheard=placement.participants.map(p=>p.actorId).filter(id=>isAway(id)&&!placement.votes.some(v=>v.actorId===id&&v.candidateId));if(unheard.length)guideBody.append(waitLine('',unheard,rows));if(targets.size)offerChoice({key:'first-player',can,quiet:!!mine,title:'Chọn người đi đầu',openLabel:mine?'Đổi người đi đầu':'Chọn người đi đầu',lead:array(model.firstPlayerNote),options:placement.participants.map(p=>{const votes=placement.votes.filter(v=>v.candidateId===p.actorId).length;return {id:p.actorId,label:nameFor(p.actorId,rows)+(p.actorId===context.sessionId?' (Bạn)':''),assetId:rows.find(r=>r.id===p.actorId)?.assetId,note:votes+'/'+placement.participants.length+' phiếu'+(mine===p.actorId?' · Phiếu của bạn':''),disabled:!targets.has(p.actorId)||mine===p.actorId};}),run:id=>sendTarget('VOTE_INITIAL_PLAYER',id)});}
        else{guideBody.append(el('h3','Chọn người đi đầu'),el('p','Tất cả đã chốt trại. Cùng thống nhất người đi đầu.'));for(const p of placement.participants){const b=button(`${nameFor(p.actorId,rows)} · ${placement.votes.filter(v=>v.candidateId===p.actorId).length}/${placement.participants.length} phiếu`,'first-player-'+p.actorId,()=>sendTarget('VOTE_INITIAL_PLAYER',p.actorId),!can||!targets.has(p.actorId));b.setAttribute('aria-pressed',String(mine===p.actorId));guideBody.append(b);}}
        renderBoard(visual.board,null,false,snap.currentEvent,null,null,{selectedId:null,choose:()=>{}});
      }
    }else{
      campDraft=null;
      // The authority may already be at a later phase, with a dealt hand or a
      // pending decision. Hide those controls until the visible event queue has
      // finished; use the final projection only once it has reconciled.
      const active=snap.busy?null:findAction(auth,snap.selectedAction),hand=snap.busy?null:model.hand,choice=snap.busy?null:auth.pendingChoice;
      const shown=(snap.busy?[]:array(auth.legalActions)).filter(a=>(a.kind!==hand?.actionKind||hand?.showInGuide===true)&&![setupActions.select,setupActions.clear,setupActions.finalize].includes(a.kind));
      // Walls and camps offered as options are picked on the map: list rows cannot tell them apart.
      const componentIds=new Set([...array(visual.board?.pieces),...array(visual.board?.edgeMarkers)].map(x=>x.id)),componentChoice=compactGuide&&choice?.ownerId===viewer&&array(choice.options).length>0&&choice.options.every(o=>componentIds.has(o.id));
      if(compactGuide){
        const mapIds=new Set([...array(visual.board?.tiles),...array(visual.board?.pieces),...array(visual.board?.edgeMarkers)].map(t=>t.id));
        if(privateHand){
          const participants=array(auth.world?.extra?.dotwDigitalFlow?.selection?.participants),total=participants.length,submitted=participants.filter(p=>p.status==='submitted').length;
          const progress=total?' · '+submitted+'/'+total+' đã chốt':'';
          if(privateOffer?.enabled){
            const selected=array(hand?.cards).find(c=>c.id===handDraft);
            guideBody.append(el('p',staged?(selected?'Đã chọn '+(selected.shortLabel??selected.label)+'. '+(model.stage.reach?.[handDraft]?.tiles.length?'Viền trắng: 1 điểm là tới. ':'')+'Chốt rồi không đổi được.':'Chọn Thủ vệ cho '+(auth.solo?'lượt này':'vòng này'+progress)):selected?'Đã chọn: '+selected.label+'. Chốt lựa chọn; không thể đổi lá sau khi chốt.':model.handPrompt??(rosterMode==='machine'?'Mở Phe thủ vệ, chọn Thủ vệ cho vòng này từ Tay bài.':'Chọn Thủ vệ cho vòng này từ Tay bài.')+progress));
            const mine=array(model.roster).find(p=>p.id===viewer)?.library;
            if(mine&&!staged)offerChoice({key:'defender-'+(auth.world?.extra?.dotwDigitalFlow?.selection?.selectionId??model.round),can,quiet:!!selected,openLabel:selected?'Đổi Thủ vệ':'Chọn Thủ vệ',open:()=>openLibrary(mine,0,viewer)});
            guideBody.append(button('Chốt lựa chọn','confirm-defender',confirmDefender,!can||!handDraft||!privateTargets.has(handDraft)));
          }else guideBody.append(waitLine('Bạn đã chốt Thủ vệ. Chờ '+(participants.filter(p=>p.status!=='submitted').map(p=>nameFor(p.actorId,rows)).join(', ')||'các người chơi còn lại')+' chọn'+progress+'.',participants.filter(p=>p.status!=='submitted').map(p=>p.actorId),rows));
        }else if(model.decision&&!snap.busy){
          const d=model.decision,kinds=new Map(d.options.map(o=>[o.id,o.kind]));
          guideBody.append(el('p',d.prompt));
          offerChoice({...d,can,run:id=>confirmAction(kinds.get(id))});
          if(auth.canUndo===true)guideBody.append(undoButton());
        }else if(choice){
          const own=choice.ownerId===viewer,tileChoice=componentChoice||own&&(choice.ordered?.target==='tile'||choice.presentation?.target==='tile');
          guideBody.append(waitLine(own?(choice.ordered?.prompt??choice.presentation?.prompt??(tileChoice?'Chọn một ô hợp lệ trên bàn cờ.':'Chọn một phương án.')):model.waiting??'Chờ '+nameFor(choice.ownerId,rows)+' hoàn tất lựa chọn.',own?[]:model.waitingFor??[choice.ownerId],rows));
          if(own&&model.choiceNote)guideBody.append(appendRuns(el('span','','gh-action-description'),model.choiceNote));
          const linked=new Set(array(model.choiceNote).map(r=>r.conceptId)),rules=own?array(model.choiceConcepts).filter(id=>!linked.has(id)).map(id=>concepts?.get(id)).filter(Boolean):[];
          if(rules.length)guideBody.append(appendRuns(el('span','','gh-choice-rules'),[{text:'Luật: '},...rules.flatMap((c,i)=>[...(i?[{text:' · '}]:[]),{text:c.title,conceptId:c.id}])]));
          if(own&&choice.undo==='lock')guideBody.append(el('span','Không thể quay lại sau khi chốt.','gh-lock'));
          if(own&&choice.ordered)guideBody.append(el('span',`Còn lại: ${choice.ordered.remaining}/${choice.ordered.total}`));
          if(own&&!tileChoice){
            const info=model.choiceInfo??{},face=new Map(array(hand?.cards).map(c=>[c.id,c])),lead=[model.choiceNote??info.purpose].filter(x=>x?.length);
            if(rules.length)lead.push([{text:'Luật: '},...rules.flatMap((c,i)=>[...(i?[{text:' · '}]:[]),{text:c.title,conceptId:c.id}])]);
            offerChoice({key:choice.choiceId,can,title:info.title??choice.presentation?.prompt??'Chọn một phương án',openLabel:info.openLabel??'Mở lựa chọn',lead,lock:choice.undo==='lock',
              options:array(choice.options).map(o=>({id:o.id,label:o.label,...info.options?.[o.id],...(face.has(o.id)?{card:{...face.get(o.id),active:false}}:{})})),
              run:async id=>{if(!await session.chooseChoice(id))return false;return session.snapshot().staged?session.commitStaged():true;}});
          }
          if((own||auth.canUndo===true)&&!snap.staged){if(auth.canUndo===true)guideBody.append(undoButton());else guideBody.append(el('span','Bước trước đã chốt, không quay lại được.','gh-undo-note'));}
        }else if(active&&!privateHand){
          const onMap=array(active.targets).some(t=>mapIds.has(t.id)),chain=snap.chain?.kind===active.kind&&snap.chain.steps?chains[active.kind]:null;
          guideBody.append(appendRuns(el('p'),[{text:active.label,conceptId:model.kindConcepts?.[active.kind]},{text:' — '+(chain?chain.progress(snap.chain.steps):onMap?'Chọn mục tiêu đang sáng.':'Chọn mục tiêu.')}]));
          const cost=costChange(active.costs,model.balances);if(cost)guideBody.append(el('span',cost,'gh-cost'));
          guideRisk(active,model);
          const hint=model.actionMenu?.hints?.[active.kind];if(hint){if(!chain)guideBody.append(appendRuns(el('span','','gh-action-hint'),hint));}
          // The linked name already opens the full rule; the guide keeps to what this step needs.
          else if(active.description&&!concepts?.get(model.kindConcepts?.[active.kind]))guideBody.append(el('span',active.description,'gh-action-description'));
          for(const t of array(active.targets).filter(t=>!mapIds.has(t.id))){const text=formatCosts(t.costs,resourceLabel),b=button(t.label+(text?' · '+text:''),'target-'+t.id,()=>session.chooseTarget(t.id),!can);costIcons(b,t.costs);guideBody.append(b);}
          if(!snap.staged){
            const leave=button(chain?chain.end:'Bỏ chọn','cancel-action',()=>session.cancelSelection(),!can);if(chain)leave.dataset.main='true';guideBody.append(leave);
            if(chain)guideBody.append(auth.canUndo===true?undoButton():el('span','Bước trước đã chốt, không quay lại được.','gh-undo-note'));
          }
        }else if(pieceActions&&armedOffer(snap)){
          const offer=armedOffer(snap),cost=costChange(offer.costs,model.balances),name=model.stage.tray?.actions.find(a=>a.kind===offer.kind)?.label??offer.label;
          guideBody.append(appendRuns(el('p'),[{text:name,conceptId:model.kindConcepts?.[offer.kind]},{text:' — Bấm lần nữa để làm ngay.'}]));if(cost)guideBody.append(el('span',cost,'gh-cost'));guideRisk(offer,model);
          guideBody.append(button('Bỏ chọn','cancel-action',()=>{armed=null;rerender();},!can));
        }else if(actionMenu){
          const offers=shown.filter(a=>a.kind!==hand?.actionKind&&a.enabled&&(!pieceActions||a.kind==='END_ACTIONS'));
          if(!snap.staged&&model.offerPrompt&&!pieceActions)guideBody.append(appendRuns(el('p'),model.offerPrompt));
          else if(!snap.staged)guideBody.append(el('p',pieceActions?(staged?itemPrompt(model)??model.stage.tray?.prompt:null)??pieceActions.prompt:offers.length?'Chọn hành động.':model.waiting&&!auth.world?.phase?.active?model.waiting:auth.world?.phase?.active&&auth.world.phase.active!==viewer?model.waiting??'Chờ '+nameFor(auth.world.phase.active,rows)+' hành động.':'Bạn có thể quay lại bước trước.'));
          for(const a of offers){
            const summary=a.target==='none'?formatCosts(a.costs,resourceLabel):'',named=model.offerLabels?.[a.kind],b=button(named??a.label+(summary?' · '+summary:''),a.kind,()=>array(model.instantOffers).includes(a.kind)?confirmAction(a.kind):session.chooseAction(a.kind),!can);
            // One button stands out: ending the turn, once nothing is left to spend.
            if(a.kind==='END_ACTIONS'&&pieceActions?.spent)b.dataset.main='true';
            if(staged&&a.kind==='END_ACTIONS'&&model.stage.endLabel)b.replaceChildren(el('span',model.stage.endLabel.title),el('small',model.stage.endLabel.note));
            if(a.kind!=='END_ACTIONS'||!snap.staged)guideBody.append(b);
          }
          if(!snap.staged){if(auth.canUndo===true)guideBody.append(undoButton());else if(pieceActions)guideBody.append(el('span','Chưa có bước nào để quay lại trong lượt này.','gh-undo-note'));}
        }else if(!snap.busy&&model.waiting){
          guideBody.append(waitLine(model.waiting,model.waitingFor,rows));
        }else if(snap.busy||visual.resolvingCards?.length){
          const names=array(visual.resolvingCards).map(x=>x.card?.label).filter(Boolean);
          guideBody.append(el('p',names.length?'Đang xử lý: '+names.join(' → ')+'.':'Đang xử lý hiệu ứng trên bàn cờ.'));
        }else if(visual.instructions)guideBody.append(el('p',visual.instructions));
      }else{
      if(visual.instructions)guideBody.append(el('p',visual.instructions));
      for(const a of shown){
        // Targetless reversible actions dispatch immediately. Their quote must
        // therefore be visible BEFORE the click, not in a confirmation step.
        const summary=a.target==='none'?costText(a):'';
        const b=button(a.label+(summary?' | '+summary:''),a.kind,()=>void session.chooseAction(a.kind),!can||!a.enabled);
        if(a.description)b.title=a.description;
        if(a.target==='none')costIcons(b,a.costs);
        b.setAttribute('aria-pressed',String(snap.selectedAction===a.kind));guideBody.append(b);
      }
      if(hand){const a=findAction(auth,hand.actionKind),b=button(hand.label??'Tay bài','open-hand',()=>{modal.dataset.kind='hand';modal.setAttribute('aria-label',hand.label??'Tay bai');lastRender='';render(snap);if(!modal.open)modal.showModal();},!can||(!a?.enabled&&hand.viewOnlyAllowed!==true));addImage(b,hand.assetId,'gh-icon');guideBody.append(b);}
      if(choice){
        const own=choice.ownerId===viewer,order=own?choice.ordered:null;
        guideBody.append(el('h3',own?(order?.prompt??choice.presentation?.prompt??'Lựa chọn của bạn'):'Chờ '+nameFor(choice.ownerId,rows)));
        if(choice.presentation&&choice.undo==='lock'&&own)guideBody.append(el('p',lockText,'gh-lock'));
        if(order)guideBody.append(el('p',`Còn lại: ${order.remaining}/${order.total}`),el('p',order.warning,'gh-lock'));
        if(own)for(const o of array(choice.options)){
          const b=button(o.label,'choice-'+o.id,()=>void session.chooseChoice(o.id),!can);
          if(order||choice.presentation)b.setAttribute('aria-pressed',String(snap.staged?.type==='choice'&&snap.staged.optionId===o.id));
          guideBody.append(b);
        }
      }
      if(active){guideBody.append(el('h3',active.label));if(active.description)guideBody.append(el('p',active.description));const costs=costText(active);if(costs){const line=el('p',costs,'gh-cost');costIcons(line,active.costs);guideBody.append(line);}
        for(const t of array(active.targets)){const text=costText(t),b=button(t.label+(text?' | '+text:''),'target-'+t.id,()=>void session.chooseTarget(t.id),!can);costIcons(b,t.costs);guideBody.append(b);if(t.description&&t.description!==active.description)guideBody.append(el('p',t.description,'gh-cost'));}
        guideBody.append(button('Bỏ chọn hành động','cancel-action',()=>session.cancelSelection(),!can));}
      if(!snap.busy)guideBody.append(button('Quay lại','undo',()=>void session.undo(),!can||auth.canUndo!==true));
      }
      marks=lookedAt(model,snap,privateHand&&privateOffer?.enabled);const looking=!!marks?.parts;
      renderBoard(visual.board,looking?null:active,can&&!looking,snap.currentEvent,componentChoice||choice?.ownerId===viewer&&(choice.ordered?.target==='tile'||choice.presentation?.target==='tile')?choice:null,snap.staged,null,can&&!staged?pieceActions:null,visual.resolvingCards);
      if(hand&&!compactGuide&&!['library','history'].includes(modal.dataset.kind)){
        const a=findAction(auth,hand.actionKind),allowed=new Map(array(a?.targets).map(t=>[t.id,t]));modalTitle.textContent=hand.label??'Tay bài';modal.setAttribute('aria-label',modalTitle.textContent);
        modalBody.replaceChildren(...array(hand.cards).map(c=>{
          const item=el('div','','gh-hand-card');renderCardFace(item,c);if(c.active&&!c.cardFace)item.append(el('span','Đang hoạt động','gh-active-badge'));
          const b=button('Chọn','hand-'+c.id,()=>{
            if(hand.commitInModal!==true&&modal.open)modal.close();return sendTarget(hand.actionKind,c.id);
          },!can||!a?.enabled||!allowed.has(c.id));item.append(b);return item;
        }));
        if(!compactGuide&&hand.commitInModal===true&&snap.staged?.type==='target'&&snap.staged.kind===hand.actionKind){const chosen=array(hand.cards).find(c=>c.id===snap.staged.targetId);modalBody.append(el('p','Đã chọn: '+(chosen?.label??snap.staged.targetId)),button('Chốt lựa chọn','hand-commit',()=>void session.commitStaged(),!can),button('Đổi lựa chọn','hand-cancel-stage',()=>session.cancelSelection(),!can));}
      }else if(!['library','history','hud','concept','help','choice','end','menu','machine-side','machine-kind'].includes(modal.dataset.kind)){modalBody.replaceChildren();if(modal.open)modal.close();}

    }
    if(snap.staged&&!snap.busy&&!model.parallelPlacement&&!privateHand){
      const ordered=snap.staged.type==='choice'?auth.pendingChoice?.ordered:null,placement=snap.staged.type==='choice'?auth.pendingChoice?.presentation:null;
      if(ordered||placement){
        const selected=array(auth.pendingChoice.options).find(o=>o.id===snap.staged.optionId);
        guideBody.append(el('p','Đang chọn: '+(selected?.label??snap.staged.optionId)));
      }else if(compactGuide){const a=findAction(auth,snap.staged.kind),t=snap.staged.type==='target'?array(a?.targets).find(x=>x.id===snap.staged.targetId):null;const label=t?.label??a?.label??array(auth.pendingChoice?.options).find(x=>x.id===snap.staged.optionId)?.label;const cost=costChange(t?.costs??a?.costs,model.balances),note=model.actionMenu?.confirmNotes?.[snap.staged.kind];guideBody.append(el('span',(label?'Đã chọn: '+label+'. ':'')+(cost?cost+'. ':'')+(note?note+' ':'')+'Không thể quay lại sau khi chốt.','gh-lock'));guideRisk(a,model);}
      else guideBody.append(el('p',lockText,'gh-lock'));
      guideBody.append(button(compactGuide||ordered||placement?'Chốt lựa chọn':'Chốt hành động','commit',()=>void session.commitStaged(),!can),button('Đổi lựa chọn','cancel-stage',()=>session.cancelSelection(),!can));
    }
    if(staged)menuLevel=null;pieceMenu.hidden=!menuLevel||!pieceActions;if(pieceMenu.hidden)pieceMenu.replaceChildren();else{renderMenu(pieceActions,auth,can);placeMenu();}
    if(snap.pending&&snap.error==='RECEIPT_UNKNOWN')guideBody.append(button('Gửi lại lệnh','retry',()=>void session.retry(),snap.sending));
    const ended=auth.terminal&&!snap.busy,resultText=ended?model.result??'Ván đã kết thúc.':'';
    if(compactGuide){if(ended){choicePrompt=null;guideBody.replaceChildren(el('p',resultText,'gh-guide-result'),...(model.ending?[button('Kết quả','open-ending',()=>openEnding())]:[]));}arrangeGuide();}
    if(staged)drawStage(snap,{model,visual,auth,viewer,can,rows,pieceActions,privateHand,privateOffer,privateTargets,ended});
    feedback.textContent=snap.error?errorNames[snap.error]??'Chưa thực hiện được. Hãy thử lại.':'';
    eventBox.textContent=snap.currentEvent?eventLabel(snap.currentEvent,visual):'';eventBox.dataset.event=snap.currentEvent?.kind??'';
    eventBox.dataset.method=snap.currentEvent?.payload?.method==='random'?'random':'';
    if(compactGuide)eventBox.title=eventBox.textContent;
    if(snap.currentEvent)addImage(eventBox,eventAsset(snap.currentEvent,visual),'gh-event-art');
    result.hidden=compactGuide||!ended;result.textContent=result.hidden?'':resultText;
    const shownKind=modal.dataset.kind,stays=['hud','menu','machine-side','machine-kind','concept','help','choice','end',...(historyView?['history']:[]),...(privateHand&&!auth.terminal||ended?['library','history']:[])].includes(shownKind);
    if(modal.open&&(setup&&!['roster','concept','help'].includes(shownKind)||!setup&&shownKind==='roster'||(snap.busy||auth.terminal)&&!stays))modal.close();
    // A decision opens by itself once. Closed by the player, it waits behind its button.
    if(modal.open&&shownKind==='choice'){if(choicePrompt&&!choicePrompt.open){prompted=choicePrompt.key;renderChoice();}else{prompted=null;modal.close();}}
    if(choicePrompt?.can&&!choicePrompt.quiet&&!(staged&&stage.busyWithFlip())&&!modal.open&&prompted!==choicePrompt.key)openChoice();
    if(modal.open&&shownKind==='history'&&historyView&&!snap.busy&&session.history().length!==historyCount)renderHistory();
    if(ended&&model.ending&&!endShown&&!modal.open)openEnding(model.ending);
    // Entering a room at faction selection opens the welcome once; the ? button brings it back.
    if(setup&&model.help&&!helpShown){helpShown=true;if(!modal.open)openHelp(model.help);}
    if(modal.open&&modal.dataset.kind==='machine-kind'&&!openKind(modal.dataset.zone,modalBody.scrollTop??0))modal.close();
    stageHud=visual.perimeterHud;if(modal.open&&modal.dataset.kind==='hud'&&!renderHudInfo(modal.dataset.zone,visual.perimeterHud,modalBody.scrollTop??0))modal.close();
    if(compactGuide&&modal.open&&modal.dataset.kind==='library'&&libraryView?.actorId){
      const library=array(model.roster).find(p=>p.id===libraryView.actorId)?.library;
      if(library)renderLibrary(library,snap,model,modalBody.scrollTop??0);else modal.close();
    }
    markChange(snap.currentEvent);lastRender=key;
    }catch(error){
      // A failed projection must never leave commands from an earlier revision clickable.
      lastRender='';root.dataset.phase='error';root.dataset.revision=String(snap.authoritative.revision);guideBody.replaceChildren();map.replaceChildren();rosterRows.replaceChildren();hud.replaceChildren();hud.hidden=true;modalBody.replaceChildren();if(modal.open)modal.close();menuLevel=null;pieceMenu.hidden=true;pieceMenu.replaceChildren();result.hidden=true;eventBox.replaceChildren();phase.textContent='Không thể hiển thị';round.textContent='';status.textContent='';feedback.textContent='Dữ liệu hiển thị không hợp lệ. Hãy tải lại ván.';throw error;
    }
  }
  function rollView(event){const r=eventRoll(event);return r?{...r,face:assetUrl(r.face),faces:r.faces.map(assetUrl)}:null;}
  // What the Machine is about to do, shown over the board before its pieces move.
  function noticeView(event,resolving){
    const n=eventNotice(event);if(!n)return null;
    const box=el('div','',n.card?'gh-notice-card':'gh-notice-text');if(n.tone)box.dataset.tone=n.tone;
    if(n.card){
      const card=array(resolving).find(r=>r.sequenceId===n.card)?.card;if(!card?.illustrated)return null;
      if(n.text)box.append(el('span',n.text,'gh-notice-caption'));const face=el('div','','gh-notice-face');
      // Links cannot be used while the card passes by; the card stays readable in its tab.
      illustratedFace(face,{...card,steps:card.steps?.map(s=>({...s,runs:array(s.runs).map(r=>({text:r.text}))}))});box.append(face);
    }else{addImage(box,n.assetId,'gh-notice-art');const text=el('div');text.append(el('strong',n.text));if(n.detail)text.append(el('span',n.detail));box.append(text);}
    return box;
  }
  // The number that an event just changed on a player's card.
  function markChange(event){
    const asset=event&&changedAsset(event),row=asset&&[...rosterRows.children].find(n=>n.dataset.actor===event.payload?.actorId);if(!row?.querySelectorAll)return;
    for(const img of row.querySelectorAll('img'))if(img.dataset.asset===asset)(img.closest('.gh-metric,.gh-item')??img).classList.add('gh-changed');
  }
  function drawStage(snap,{model,visual,auth,viewer,can,rows,pieceActions,privateHand,privateOffer,privateTargets,ended}){
    const look=visual.stage??model.stage,offer=kind=>findAction(auth,kind),placement=model.parallelPlacement,voteOffer=placement?.stage==='first-player'?findAction(auth,'VOTE_INITIAL_PLAYER'):null;
    stageHud=visual.perimeterHud;
    const people=rows.map(p=>({...p,ap:look.points?.[p.id]??null,factionLabel:look.factions?.[p.id]??'',offline:context.players?.get(p.id)?.status==='offline'}));
    const step=look.track.findIndex(s=>s.state==='now'),mine=look.acting&&!snap.busy,key=(model.round??'')+':'+step+':'+mine;if(key!==turnKey){turnKey=key;if(mine)watching=null;preview=null;}
    if(snap.busy||!look.preview?.cards.some(c=>c.id===preview?.card&&c.now))preview=null;
    if(!pieceActions||snap.staged)openItem=null;
    const withOffer=u=>({...u,enabled:offer(u.kind)?.enabled===true,instant:offer(u.kind)?.target==='none'&&offer(u.kind).undo!=='lock'}),raw=pieceActions&&model.stage.tray?model.stage.tray:null,selected=snap.selectedAction??armedOffer(snap)?.kind??null;
    const tray=raw?{...raw,can,selected,armed:!snap.selectedAction&&selected!==null,actions:raw.actions.map(withOffer),items:raw.items.map(i=>({...i,uses:i.uses.map(withOffer)})),openItem:openItem??raw.items.find(i=>i.uses.some(u=>u.kind===selected))?.id??null}:null;
    const cards=privateHand&&privateOffer?.enabled?{draft:handDraft,can,pick:id=>{handDraft=handDraft===id?null:id;rerender();},cards:array(model.hand.cards).filter(c=>!c.active).map(c=>({...c,allowed:privateTargets.has(c.id)}))}:null;
    const seats=new Map(rows.map(r=>[r.id,r])),chosen=voteOffer?placement.votes.find(v=>v.actorId===viewer)?.candidateId:null,targets=new Set(array(voteOffer?.targets).map(t=>t.id));
    const vote=voteOffer?{can,total:placement.participants.length,run:id=>sendTarget('VOTE_INITIAL_PLAYER',id),options:placement.participants.map(p=>({id:p.actorId,label:nameFor(p.actorId,rows)+(p.actorId===context.sessionId?' (Bạn)':''),detail:look.factions?.[p.actorId],assetId:seats.get(p.actorId)?.assetId,mine:chosen===p.actorId,disabled:!targets.has(p.actorId)||chosen===p.actorId,voters:placement.votes.filter(v=>v.candidateId===p.actorId).map(v=>({assetId:seats.get(v.actorId)?.assetId}))}))}:null;
    const shownCards=people.filter(p=>p.revealedCard?.cardFace),opened=!placement&&!auth.solo&&shownCards.length&&shownCards.length===people.filter(p=>!p.finished).length;
    stage.render({away:awayText(),track:look.track,round:visual.round||visual.firstRound||'Vòng 1',counters:look.counters,machineLabel:look.machine.label,goals:look.goals,watch:watching,watchable:!placement,viewer,mine:snap.busy?false:mine?'turn':tray||cards||vote||stageZones?.commit||stageZones?.choices?'task':false,rows:people,
      others:auth.solo&&cards?people:people.filter(p=>p.id!==viewer),preview:look.preview?{...look.preview,...preview}:null,me:people.find(p=>p.id===viewer),machine:look.machine,tray,hand:cards,vote,live,busy:snap.busy,zones:stageZones??{},confirming:!!snap.staged,
      flip:{fresh:!opened,key:opened?'round-'+(visual.round??''):null,cards:shownCards.map(p=>({name:p.id===context.sessionId?'Bạn':p.name,card:p.revealedCard}))}});
  }
  // What is only being looked at: the next Machine card, or the reach of the card in hand.
  function lookedAt(model,snap,choosing){
    if(!staged||snap.busy)return null;const card=model.stage.preview?.cards.find(c=>c.id===preview?.card&&c.now);
    if(card){const shown=preview.flipped&&card.flip?card.flip:card.now;return {...shown.marks,parts:shown.parts};}
    const reach=choosing&&handDraft?model.stage.reach?.[handDraft]:null;return reach?.tiles.length?{owner:reach.owner,tiles:reach.tiles.map(tileId=>({tileId,tone:'see'}))}:null;
  }
  function renderBoard(board,active,can,event,orderedChoice=null,pendingTarget=null,campPick=null,menu=null,resolving=[]){
    const tiles=array(board?.tiles),pieces=array(board?.pieces);if(!tiles.length){map.append(el('p','Bàn cờ chưa được thiết lập.'));return;}
    const menuTile=menu&&pieces.find(p=>p.id===menu.pieceId)?.tileId,toggleMenu=()=>setMenu(menuLevel?null:'root');
    const opensMenu=node=>{node.disabled=false;node.classList.add('gh-opens-menu');node.title='Mở menu hành động';node.setAttribute('aria-haspopup','menu');node.setAttribute('aria-expanded',String(menuLevel!==null));};
    const targetIds=new Set(array(active?.targets).map(t=>t.id)),tileTargets=orderedChoice?new Set(array(orderedChoice.options).map(o=>o.id)):targetIds,payload=event?.payload??{};
    // Choosing on the board comes back from whatever was being looked at.
    const chooseTile=id=>(watching=null,campPick)?campPick.choose(id):orderedChoice?session.chooseChoice(id):session.chooseTarget(id);
    const choosePart=id=>orderedChoice?session.chooseChoice(id):session.chooseTarget(id);
    const immediate=id=>can&&!campPick&&(orderedChoice?tileTargets.has(id)&&orderedChoice.undo!=='lock':array(active?.targets).some(t=>t.id===id&&t.undo!=='lock'));
    function markTile(button,cell,id){
      if(immediate(id))cell.dataset.actsAtOnce='true';
      if(orderedChoice){
        const pressed=pendingTarget?.type==='choice'&&pendingTarget.choiceId===orderedChoice.choiceId&&pendingTarget.optionId===id;
        button.setAttribute('aria-pressed',String(pressed));
        if(pressed)cell.classList.add('gh-choice-selected');
      }
      if(!orderedChoice&&!campPick&&pendingTarget?.type==='target'&&pendingTarget.targetId===id){button.setAttribute('aria-pressed','true');cell.classList.add('gh-choice-selected');}
      if(campPick){const pressed=campPick.selectedId===id;button.setAttribute('aria-pressed',String(pressed));if(pressed)cell.classList.add('gh-choice-selected');}
    }
    if(board.layout==='axial'){
      const markers=array(board.edgeMarkers),geometry=axialBoardLayout(tiles,markers),stage=el('div','','gh-hex-stage');map.classList.add('gh-map-axial');if(board.compact)stage.classList.add('gh-compact');if(board.compactSlots)stage.classList.add('gh-compact-slots');stage.style.setProperty('--gh-ratio',String(geometry.ratio));
      const place=(node,point)=>{node.style.setProperty('left',point.left+'%');node.style.setProperty('top',point.top+'%');if(point.width!==undefined){node.style.setProperty('width',point.width+'%');node.style.setProperty('height',point.height+'%');}};
      const byId=new Map(tiles.map(t=>[t.id,t])),effects=[];
      const seen=staged?seenParts(board,viewerOf(session.snapshot().authoritative?.state),!campPick&&root.dataset.phase!=='setup-placement'):new Set();
      // Every endless animation starts from one clock, so drawing the board again never makes it jump.
      stage.style.setProperty('--gh-clock',-(Date.now()%18000)+'ms');
      for(const point of geometry.tiles){const tile=byId.get(point.id),cell=el('div','','gh-hex-cell');cell.dataset.tile=tile.id;if(located?.has(tile.id))cell.classList.add('gh-located');if(tile.slotLayout)cell.dataset.slotLayout=tile.slotLayout;place(cell,point);addImage(cell,tile.assetId,'gh-hex-art');
        if([payload.tileId,payload.from,payload.to].includes(tile.id)||pieces.some(p=>p.tileId===tile.id&&p.id===payload.pieceId))cell.classList.add('gh-flash');
        const part=orderedChoice&&pieces.find(p=>p.tileId===tile.id&&tileTargets.has(p.id)),legal=!!part||tileTargets.has(tile.id),tileMenu=menuTile===tile.id&&!legal,b=button(tile.label??tile.id,'tile-'+tile.id,()=>tileMenu?toggleMenu():void chooseTile(part?part.id:tile.id),!can||!legal);b.classList.add('gh-hex-hit');if(campPick||board.hideTileLabels||board.compact&&!tile.label){b.textContent='';b.setAttribute('aria-label',campPick?(legal?'Ô trại khởi đầu hợp lệ':'Ô không thể đặt trại'):(tile.terrainLabel??tile.label??'Ô bàn cờ')+(legal?' · Có thể chọn':''));}if(legal)cell.classList.add('gh-hex-target');else if(board.compactSlots&&can&&tileTargets.size&&tiles.some(t=>tileTargets.has(t.id)))cell.classList.add('gh-hex-ineligible');markTile(b,cell,tile.id);if(tileMenu)opensMenu(b);cell.append(b);
        const overlays=el('div','','gh-hex-overlays');
        const tilePieces=pieces.filter(p=>p.tileId===tile.id);
        function piece(p){const own=menu?.pieceId===p.id&&!legal,pb=button(p.label??p.definitionId??p.id,'piece-'+p.id,()=>own?toggleMenu():void choosePart(p.id),!can||!tileTargets.has(p.id));if(own){opensMenu(pb);menuAnchor=pb;}pb.classList.add('gh-piece');if(board.compact&&p.assetId)compactArt(pb,p,'gh-piece-art');else addImage(pb,p.assetId,'gh-piece-art');if(tileTargets.has(p.id))pb.classList.add('gh-target');if(seen.has(p.id))pb.classList.add('gh-seen');return pb;}
        if(board.compactSlots){
          const slots={top:el('div','','gh-cell-top'),organizers:el('div','','gh-cell-organizers'),bottom:el('div','','gh-cell-bottom')};
          for(const p of tilePieces){const pb=piece(p);addImage(pb,p.glowAssetId,'gh-piece-glow');pb.dataset.visualType=p.definitionId??'';if(p.factionColor)pb.dataset.factionColor=p.factionColor;if(p.visualActive)pb.classList.add('gh-piece-active');(slots[p.visualSlot]??slots.organizers).append(pb);}
          const held=slot=>tilePieces.filter(p=>(p.visualSlot??'organizers')===slot).length,mechs=tile.counters?.mech??0;
          slots.organizers.dataset.count=String(held('organizers'));
          // What the tile holds decides where each group stands; the stylesheet has the places.
          const holds={leaders:held('organizers'),side:held('bottom'),mechs:mechs>3&&tile.terrainId!=='core'?'many':tile.terrainId==='core'?Math.min(mechs,1):mechs};
          for(const [k,v] of Object.entries(holds))cell.dataset[k]=String(v);if(tile.terrainId==='core')cell.dataset.core='true';
          // Smoke rises over the edge of its tile, so it lies on the stage and not in the clipped cell.
          const smoking=tilePieces.find(p=>p.effect==='smoke');
          if(smoking){const fx=el('div','','gh-hex-fx');fx.setAttribute('aria-hidden','true');fx.dataset.effect='smoke';for(const [k,v] of Object.entries(cell.dataset))if(k!=='tile')fx.dataset[k]=v;place(fx,point);fx.append(...[0,1,2].map(()=>el('i','','gh-puff')));effects.push(fx);}
          // A counter that fills the tile: one rising level with its number.
          function fill(id){
            const n=tile.counters?.[id]??0,node=el('div','','gh-cell-counter gh-cell-fill');if(n>0){
              node.dataset.resource=id;node.setAttribute('role','img');node.setAttribute('aria-label',resourceLabel(id)+' '+n);node.title=resourceLabel(id)+' '+n;
              const token=el('span','','gh-cell-token');token.dataset.count=String(n);token.dataset.level=String(Math.min(n,3));token.append(el('span',String(n),'gh-cell-token-count'));node.append(token);
            }return node;
          }
          function strip(id,side){
            const n=tile.counters?.[id]??0,node=el('div','','gh-cell-counter gh-cell-counter-'+side);if(n>0){
              node.dataset.resource=id;node.setAttribute('aria-label',resourceLabel(id)+' '+n);
              const core=tile.terrainId==='core'&&id==='mech',aggregate=n>=4&&!core;
              for(let i=0;i<(core||aggregate?1:n);i++){
                const token=el('span','','gh-cell-token');addImage(token,resourceAsset(id),'gh-cell-counter-art');
                if(aggregate){token.dataset.count=String(n);token.append(el('span',String(n),'gh-cell-token-count'));}
                node.append(token);
              }
            }return node;
          }
          overlays.append(...array(board.fillCounters).map(fill),slots.top,strip('mech','left'),slots.organizers,...(array(board.fillCounters).includes('pollution')?[]:[strip('pollution','right')]),slots.bottom);
        }else{if(tile.counters)for(const [k,v] of Object.entries(tile.counters)){if(board.compact){if(v!==0)metric(overlays,{id:k,value:v});}else overlays.append(el('span',k+': '+v,'gh-counter'));}for(const p of tilePieces)overlays.append(piece(p));}
        cell.append(overlays);stage.append(cell);
      }
      const byMarker=new Map(markers.map(m=>[m.id,m]));for(const point of geometry.markers){const m=byMarker.get(point.id),b=button(m.label??m.id,'edge-'+m.id,()=>void choosePart(m.id),!can||!tileTargets.has(m.id));b.classList.add('gh-edge-marker');b.dataset.edge=m.id;if(m.visualType)b.dataset.visualType=m.visualType;place(b,point);b.style.setProperty('--gh-edge-angle',point.angle+'deg');if(board.compact){b.style.setProperty('--gh-edge-width',point.sideWidth+'%');b.style.setProperty('--gh-edge-height',point.sideHeight+'%');}if(board.compact&&m.assetId)compactArt(b,m,'gh-edge-art');else addImage(b,m.assetId,'gh-edge-art');if(tileTargets.has(m.id))b.classList.add('gh-target');if(seen.has(m.id))b.classList.add('gh-seen');stage.append(b);}
      stage.append(...effects);if(marks)stage.append(...drawBoardMarks({el,addImage,tiles,marks}));
      if(!hud.hidden&&hud.className.split(' ').includes('gh-perimeter-hud')){mapShell.replaceChildren(map);stage.append(hud);}
      map.append(stage);motion.play(stage,{pieces,edgeMarkers:markers},{event,duration:event?durationOf(event):600,art:id=>assetUrl(resourceAsset(id)),roll:event?rollView(event):null,notice:event?noticeView(event,resolving):null,floats:event?array(eventChanges?.(event)):[]});pings.draw(stage);return;
    }
    const xs=tiles.map(t=>t.x),ys=tiles.map(t=>t.y);if(![...xs,...ys].every(Number.isSafeInteger))throw new TypeError('Invalid projected board coordinates');
    const minX=Math.min(...xs),minY=Math.min(...ys),cols=Math.max(...xs)-minX+1,rows=Math.max(...ys)-minY+1;
    if(cols>128||rows>128)throw new TypeError('Game view needs custom board renderer for sparse large map');
    map.style.setProperty('--gh-cols',String(cols));map.style.setProperty('--gh-rows',String(rows));
    for(const tile of tiles){const cell=el('div','','gh-cell');cell.dataset.tile=tile.id;cell.style.setProperty('grid-column',String(tile.x-minX+1));cell.style.setProperty('grid-row',String(tile.y-minY+1));
      addImage(cell,tile.assetId,'gh-grid-art');
      const flash=[payload.tileId,payload.from,payload.to].includes(tile.id)||pieces.some(p=>p.tileId===tile.id&&p.id===payload.pieceId);if(flash)cell.classList.add('gh-flash');
      const tileLabel=tile.label??tile.id,b=button(tileLabel,'tile-'+tile.id,()=>void chooseTile(tile.id),!can||!tileTargets.has(tile.id));if(tileTargets.has(tile.id))b.classList.add('gh-target');markTile(b,cell,tile.id);cell.append(b);
      if(tile.terrainLabel??tile.terrainId)cell.append(el('span',tile.terrainLabel??tile.terrainId,'gh-terrain'));
      if(tile.counters)for(const [k,v] of Object.entries(tile.counters))cell.append(el('span',`${k}: ${v}`,'gh-counter'));
      for(const p of pieces.filter(p=>p.tileId===tile.id)){const pb=button(p.label??p.definitionId??p.id,'piece-'+p.id,()=>void session.chooseTarget(p.id),!can||!targetIds.has(p.id));pb.classList.add('gh-piece');addImage(pb,p.assetId,'gh-piece-art');if(targetIds.has(p.id))pb.classList.add('gh-target');cell.append(pb);}
      map.append(cell);
    }
  }
  const session=createActionSession({reducePresentation:reduceProjectedBoard,chainKinds:Object.keys(chains),...sessionOptions,context:{...context,read:async after=>{const next=await context.read(after);if(!disposed)receivePings(next?.pings);return next;}},onChange:render,...(sounds?{onEvent:e=>{const state=session.snapshot().authoritative?.state;for(const [id,info] of sound.events(e,seatsOf(state)))sounds.play(id,info);}}:{})});
  // Escape closes the menu or drops an unsent action; it never answers a pending choice.
  const onKey=e=>{if(e.key!=='Escape'||modal.open)return;if(menuLevel){setMenu(null);menuAnchor?.focus?.();}else{const s=session.snapshot();if(s.selectedAction||s.staged&&s.staged.type!=='choice')session.cancelSelection();}};
  const onPress=e=>{if(menuLevel&&!modal.open&&!pieceMenu.contains(e.target)&&!e.target.closest?.('.gh-opens-menu')){
    // Hide without a re-render: the pressed control must survive until its click.
    menuLevel=null;pieceMenu.hidden=true;for(const n of root.querySelectorAll('.gh-opens-menu'))n.setAttribute('aria-expanded','false');
  }};
  document.addEventListener?.('keydown',onKey);document.addEventListener?.('pointerdown',onPress);
  if(typeof window!=='undefined'){window.addEventListener('resize',placeMenu);window.addEventListener('scroll',placeMenu,true);}
  // Connections come from the hub; the board only shows them. A new host may open the next game.
  let wasHost=context.host;
  const unwatch=context.players?.watch(()=>{if(disposed)return;tellRoom();paintPeople();const snap=session.snapshot();if(snap.authoritative){lastRender='';render(snap);}if(wasHost!==context.host){wasHost=context.host;if(modal.open&&modal.dataset.kind==='end')openEnding();}});
  const resizeStage=()=>stage?.size(),unstage=stage?.onChange(()=>{if(!disposed&&session.snapshot().authoritative)rerender();});if(stage&&typeof window!=='undefined')window.addEventListener?.('resize',resizeStage);
  session.start();
  function dispose(){if(disposed)return;disposed=true;clearTimeout(settleTimer);clearTimeout(noteTimer);roomNote.remove?.();root.removeEventListener?.('click',tapped);sounds?.dispose();unwatch?.();unstage?.();if(staged)context.roomMenu?.compact?.(false);wide?.removeEventListener?.('change',placeHistory);session.dispose();document.removeEventListener?.('keydown',onKey);document.removeEventListener?.('pointerdown',onPress);if(typeof window!=='undefined'){window.removeEventListener('resize',placeMenu);window.removeEventListener('resize',resizeStage);window.removeEventListener('scroll',placeMenu,true);}if(locateTimer!==null)clearTimeout(locateTimer);if(modal.open)modal.close();helpButton.remove();stylesheet.remove();root.classList.remove('gh-game','gh-inline-guidance','gh-staged');root.replaceChildren();context.signal?.removeEventListener?.('abort',dispose);}
  context.signal?.addEventListener?.('abort',dispose,{once:true});if(context.signal?.aborted)dispose();
  return Object.freeze({dispose,refresh:session.refresh,snapshot:session.snapshot});
}
