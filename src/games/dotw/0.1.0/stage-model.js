// What the one-screen layout shows, read from the finished DOTW view. Wording only: which
// actions are open comes from the authority's offers, never from here.
const arr=x=>Array.isArray(x)?x:[];
const campGift={'camp-orange':'item-maps','camp-purple':'item-rockets','camp-gold':'item-bread','camp-blue':'item-potions'};
const tools={MOVE:['Di chuyển','status-active-run'],CLEAR_POLLUTION:['Dọn ô nhiễm','pollution','×'],BREACH_WALL:['Đục lỗ tường','hud-breach'],DESTROY_MECH:['Diệt cơ giáp','mech','×'],DESTROY_MECH_NEAR:['Diệt cơ giáp ô kề','mech','×'],GAIN_ITEM:['Lấy vật phẩm',null,'+'],REGROUP:['Tập hợp',null,'➜'],BUILD_CAMP:['Xây trại',null,'+'],BUILD_CAMP_NEAR:['Xây trại ô kề',null,'+'],HEAL:['Hồi phục','hud-hp','+'],REWILD_FACTORY:['Phục hồi nhà máy','factory'],INFILTRATE_CORE:['Xâm nhập Lõi','core-active']};
const order=Object.keys(tools);
const useArt={USE_MAPS_MOVE:['status-active-run'],USE_MAPS_REGROUP:[null,'➜'],USE_FIRE_SCROLL:['mech','×'],USE_TRAVELLING_LIBRARY:[null,'➜'],USE_ROCKETS_DESTROY:['mech','×'],USE_ROCKETS_DESTROY_NEAR:['mech','×'],USE_ROCKETS_BREACH:['hud-breach'],USE_ROCKETS_RIDE:['status-active-run'],USE_BREAD:['hud-ap','+'],USE_FEINT:['mech'],USE_BREAD_REGROUP:[null,'➜'],USE_POTIONS_HEAL:['hud-hp','+'],USE_POTIONS_CLEAR:['pollution','×']};

/** The round as a row: choose, turn over, then each player with the Machine behind them. */
export function turnTrack(view,state,viewer,solo){
  const w=state.world??{},phase=w.phase,stage=phase?.phaseId,rows=view.roster,setup=view.setupStage;
  const person=(id,mark)=>{const r=rows.find(x=>x.id===id);return r?{kind:'player',actorId:id,assetId:r.assetId,color:r.factionColor,label:id===viewer&&!solo?'Lượt của bạn':'Lượt của '+r.name,state:mark}:null;},machine=mark=>({kind:'machine',assetId:'mech',label:'Người máy',state:mark});
  const people=(phase?.order?.length?phase.order:rows.map(r=>r.id)).filter(id=>!arr(phase?.retired).includes(id)||phase?.active===id);
  if(setup){const at=setup==='first-player'?1:0;return [{kind:'phase',assetId:'camp-'+(rows.find(r=>r.id===viewer)?.factionColor??'orange'),label:setup==='hand'?'Chia bài':'Đặt trại',state:at?'done':'now'},...(solo?[]:[{kind:'phase',assetId:'first-player',label:'Chọn người đi đầu',state:at?'now':'next'}]),...(solo?[]:people.flatMap(id=>[person(id,'next'),machine('next')]))].filter(Boolean);}
  const acted=arr(phase?.completed),opening=!['act','auto'].includes(stage),first={kind:'phase',assetId:'pile-hand',label:stage==='reveal'?'Lật Thủ vệ':'Chọn Thủ vệ',state:state.terminal?'done':opening?'now':'done'};
  if(solo){const id=phase?.active??acted.at(-1)??null,who=id&&!opening?person(id,stage==='act'?'now':'done'):null;return [first,...(who?[{...who,label:'Lượt của '+rows.find(r=>r.id===id).name}]:[]),machine(stage==='auto'?'now':'next')];}
  // While the Machine moves, the last player who finished is the one it follows.
  const last=stage==='auto'?acted.at(-1)??null:null;
  return [first,...people.flatMap(id=>{const done=acted.includes(id),now=stage==='act'&&phase.active===id&&!state.terminal;return [person(id,now?'now':done?'done':'next'),machine(last===id&&!state.terminal?'now':done?'done':'next')];})].filter(Boolean);
}
const faces={reboot:['Khởi động lại','engine-profile'],pollution:['Ô nhiễm','pollution'],mechs:['Cơ giáp','mech'],construction:['Xây dựng','wall']};
// The next card is only known while this ongoing ability shows it to everyone.
const readerOf=roster=>{const face=arr(roster).find(r=>r.revealedCard?.cardFace?.abilityId==='punch-card-reader')?.revealedCard;return face?'Kỹ năng “'+face.cardFace.abilityLabel+'” của '+face.label.split(' - ')[0]:'Kỹ năng “Đọc thẻ đục lỗ”';};
/** The Machine deck of this room, card by card, and what each card would do to the board now.
 * The tiles, edges and turns come from the authority; only the wording is made here. */
export function machinePreview(view,state,solo){
  const x=state.world?.extra,f=x?.machineForecast,m=x?.dotwCompanyBoard,deck=arr(view.machineSide?.deck);if(!deck.length||!m||state.terminal)return null;
  const everyone=solo?'bạn':'cả nhóm',sides={LEFT:'Trái',RIGHT:'Phải'},turned=m.machineDirection==='LEFT'?'RIGHT':'LEFT',supply=m.supply;
  const furnace=view.board.pieces.find(p=>p.definitionId==='furnace'),engines=arr(view.board.edgeMarkers).filter(e=>e.definitionId==='engine'),both=engines.map(e=>e.id),tile=id=>view.board.tiles.find(t=>t.id===id);
  // A card past a limit ends the game at once, so there is nothing more to show on the board.
  const over=(what,parts)=>({text:what+' sẽ vượt giới hạn cho phép: rút lá này là '+everyone+' thua.',alert:true,lethal:true,parts,marks:{}});
  // What a hard card puts on the Core stands before its gate instead.
  const outside=id=>tile(id)?.terrainId==='core'?m.gateLocation:id;
  const make={
    reboot:hard=>({text:'Hướng Máy đổi từ '+sides[m.machineDirection]+' sang '+sides[turned]+(hard?', rồi Máy rút thêm 1 lá.':'.'),alert:false,parts:both,marks:{}}),
    pollution:hard=>{
      const p=f.pollution,direct=hard?3:0,toxic=m.toxicTrack+p.toxic+direct;if(p.stop||supply.pollution<6+direct)return over('Ô nhiễm',[furnace.id]);
      const into=[p.toxic?p.toxic+' ô nhiễm hết chỗ':'',direct?'3 ô nhiễm của lá khó':''].filter(Boolean).join(' và ');
      return {text:'Lò nung'+(tile(furnace.tileId)?.terrainId==='core'?' ở Lõi':'')+(p.tiles.length?' thêm 1 ô nhiễm vào mỗi ô viền vàng.':' không còn ô nào để thêm ô nhiễm.')+(into?' '+into[0].toUpperCase()+into.slice(1)+' vào thang độc tố'+(toxic>=6?', gây thảm họa độc tố.':'.'):''),alert:toxic>=6,
        parts:[furnace.id],marks:{tiles:p.tiles.map(tileId=>({tileId,badge:'+1'})),arrows:p.tiles.map(tileId=>({points:[{tileId:furnace.tileId},{tileId}],short:[.24,.6]}))}};
    },
    mechs:(hard,side)=>{
      const p=f[side].mechs,leader=hard?view.board.pieces.find(o=>o.definitionId==='organizer'&&o.ownerId===state.world.phase?.active)?.tileId:null,extra=leader?outside(leader):null;if(p.stop||supply.mech<p.tiles.length+(hard?1:0))return over('Cơ giáp',both);
      // The number stands away from the edge the engine sits on.
      const sorted=[...engines].sort((a,b)=>a.id.localeCompare(b.id)),low=id=>{const e=sorted[p.tiles.indexOf(id)];return !!e&&tile(e.from===id?e.to:e.from)?.y<tile(id)?.y;},count=new Map();
      for(const id of p.tiles)count.set(id,(count.get(id)??0)+1);const engineTiles=count.size;if(extra)count.set(extra,(count.get(extra)??0)+1);
      return {text:(engineTiles===1?'Mỗi động cơ thêm 1 cơ giáp vào cùng một ô':'Mỗi động cơ thêm 1 cơ giáp')+', rồi cơ giáp ở ô kề truy đuổi Thủ lĩnh.'+(hard?' Lá khó thêm 1 cơ giáp ở '+(extra&&extra!==leader?'ô trước cổng Lõi.':'Thủ lĩnh của lượt này.'):''),alert:false,parts:both,
        marks:{tiles:[...count].map(([tileId,n])=>({tileId,badge:'+'+n,low:low(tileId)})),arrows:p.tiles.flatMap((tileId,i)=>{const e=sorted[i];return e?[{points:[{from:e.from,to:e.to},{tileId}],short:[.05,.62]}]:[];})}};
    },
    construction:(hard,side)=>{
      const p=f[side].construction,n=p.factories.length;if(p.stop==='supply')return over('Tường',both);if(n>supply.factory)return over('Nhà máy',both);if(supply.mech<n+(hard?1:0))return over('Cơ giáp',both);
      const extra=hard&&!p.stop&&!n?outside(furnace.tileId):null;
      return {text:'Hai động cơ đi theo mũi tên'+(p.walls.length?' và dựng '+p.walls.length+' tường vàng':'')+(n?', rồi xây nhà máy ở '+n+' ô bị vây kín.':'.')+(p.stop?' Động cơ hết đường đi: rút lá này là '+everyone+' thua.':hard?' Lá khó thêm 1 cơ giáp ở '+(extra&&extra!==furnace.tileId?'ô trước cổng Lõi.':'lò nung.'):''),alert:!!p.stop||n>0,lethal:!!p.stop,parts:both,
        marks:{tiles:[...p.factories.map(tileId=>({tileId,assetId:'factory'})),...(extra?[{tileId:extra,badge:'+1'}]:[])],walls:p.walls,arrows:p.paths.filter(w=>w.steps.length).map(w=>({points:['tail','head'].map(end=>({...w.steps.at(-1),end}))}))}};
    }};
  const ready=!!f&&!!furnace;
  return {direction:sides[m.machineDirection],other:sides[turned],left:deck.filter(c=>c.left).length,total:deck.length,reader:deck.some(c=>c.next)?readerOf(view.roster):null,cards:deck.map(c=>{
    const [label,assetId]=faces[c.type],turns=c.type==='mechs'||c.type==='construction';
    return {id:c.id,type:c.type,label,assetId,hard:c.hard,left:c.left,next:c.next,now:ready&&(c.type!=='pollution'||f.pollution)?make[c.type](c.hard,m.machineDirection):null,flip:ready&&turns?make[c.type](c.hard,turned):null};
  })};
}
const habitatIds={'habitat-forest-maple-r6':'R','habitat-plains-rice-r6':'DB','habitat-wetland':'DL','habitat-mountain':'N'};
/** Tiles one point away with each card of the hand, and whose leader it would be. */
function handReach(view,state,viewer,solo){
  const all=state.world?.extra?.dotwCardReach;if(!all)return {};
  return Object.fromEntries(arr(view.hand?.cards).map(c=>{const owner=solo?view.roster.find(r=>r.name===c.section)?.id:viewer;return [c.id,{owner,tiles:all[owner]?.[habitatIds[c.habitatAssetId]]??[]}];}));
}
export function stageModel(view,state,viewer,{solo=false,concepts={}}={}){
  const hud=view.perimeterHud,board=view.board;if(!hud||!board||!view.roster.length)return null;
  const me=view.roster.find(r=>r.id===viewer),phase=state.world?.phase,camp=arr(me?.metrics).find(m=>m.id==='camp');
  const burial=[...arr(hud.burial)].sort((a,b)=>b.value-a.value)[0];
  const counters=[...arr(hud.inventory).map(m=>({...m,zone:'inventory'})),...(hud.toxic?[{...hud.toxic,zone:'toxic'}]:[]),...(hud.rewild?[{...hud.rewild,zone:'rewild'}]:[]),...(burial?[{...burial,id:'fallen',assetId:'pile-fallen',zone:'burial',caption:burial.value?'Ngã xuống, '+burial.label:'Ngã xuống'}]:[]),...(hud.direction?[{...hud.direction,zone:'inventory'}]:[])];
  const preview=machinePreview(view,state,solo);
  const full=camp&&camp.value>=camp.max,goals=camp?[{id:'camp',label:'Xây trại',value:camp.value,max:camp.max,conceptId:'XAY_TRAI',state:full||me.finished?'done':'now'},{id:'core',label:'Vào Lõi',conceptId:'XAM_NHAP_LOI',state:me.finished?'done':full?'now':'next'}]:[];
  const here=board.pieces.find(p=>p.id===view.actionMenu?.pieceId)?.tileId,own=me?.factionColor?'camp-'+me.factionColor:null,near=board.pieces.find(p=>p.definitionId==='camp'&&p.tileId===here),balance=view.balances?.[viewer]??{};
  const menu=view.actionMenu,act=menu?{...menu,
    prompt:menu.spent?'Hết điểm hành động. Dùng vật phẩm hoặc kết thúc lượt.':'Chọn một hành động hoặc vật phẩm',
    actions:arr(menu.actions).map(a=>{const [label,assetId,badge]=tools[a.kind]??[a.label??a.kind,null];return {...a,label,badge,assetId:assetId??(a.kind==='GAIN_ITEM'?campGift[near?.assetId]??'item-bread':own)};}).sort((a,b)=>order.indexOf(a.kind)-order.indexOf(b.kind)),
    items:[...arr(menu.items).map(i=>({...i,uses:i.uses.map(u=>({...u,assetId:useArt[u.kind]?.[0]??own??i.assetId,badge:useArt[u.kind]?.[1]}))})),...arr(menu.extras).map(x=>({id:'critter',label:x.label.replace(/^Dùng /,''),assetId:x.assetId,concept:x.concept,available:balance.critter===1,uses:[{...x,label:'Dùng'}]}))]}:null;
  const acting=!!menu&&phase?.active===viewer;
  return {track:turnTrack({...view,setupStage:state.world?.extra?.dotwSetupPlacement?view.parallelPlacement?.stage??view.setupPlacementView?.stage??null:null},state,viewer,solo),counters,goals,preview,reach:handReach(view,state,viewer,solo),tray:act,acting,
    endLabel:acting?{title:'Kết thúc lượt',note:menu.spent?'Đã hết điểm':'Còn '+(balance.ap??0)+' điểm'}:null,
    points:Object.fromEntries(view.roster.map(r=>{const card=r.revealedCard,total=card?.cardFace?.ap,left=view.balances?.[r.id]?.ap;return [r.id,card&&Number.isSafeInteger(total)?{total,left:phase?.phaseId!=='reveal'&&Number.isSafeInteger(left)?left:total}:null];})),
    machine:{direction:hud.direction?.value,furnace:board.pieces.some(p=>p.definitionId==='furnace'),label:view.machineSide?.next?'Bài Máy còn '+view.machineSide.next.left+' lá':'Bài Máy'},
    factions:Object.fromEntries(view.roster.map(r=>[r.id,r.library?.label?.split(' · ')[0]??'']))};
}
