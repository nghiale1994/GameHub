import { linkTerms } from './term-links.js';
import { stageModel } from './stage-model.js';
import { dotwEventSounds,dotwSound,dotwTension } from './sounds.js';
import { createAssetResolver } from '../../../runtime/asset-pack.js';
import { axialBoardLayout } from '../../../runtime/board-layout.js';
import { defaultEventDuration } from '../../../runtime/presentation.js';
import { mountGameView, reduceProjectedBoard, defaultEventLabel } from '../../../runtime/game-view.js';

// This adapter binds original approved artwork to viewer-safe presentation
// data. It never computes occupancy, quantities, faction rules or outcomes.
const terrainAssets=Object.freeze({R:'terrain-forest',DB:'terrain-plains',DL:'terrain-wetland',N:'terrain-mountain',core:'core-active'});
const resourceAssets=Object.freeze({ap:'hud-ap',hp:'hud-hp',damage:'hud-damage',toxic:'hud-toxic',pollution:'pollution',robot:'mech',mech:'mech',breach:'hud-breach',support:'hud-support',factory:'factory','item-maps':'item-maps','item-bread':'item-bread','item-potions':'item-potions','item-rockets':'item-rockets'});
const critterAssets=Object.freeze({coven:'critter-dragonfly',order:'critter-bee',council:'critter-ant',sect:'critter-beetle'});
const resourceLabels=Object.freeze({critter:'Linh trùng',guard:'Bảo hộ',supply:'Tiếp tế',focus:'Tập trung',ap:'Điểm hành động',hp:'Sinh lực',damage:'Sát thương',toxic:'Thang độc tố',pollution:'Ô nhiễm',robot:'Robot',breach:'Đục lỗ tường',support:'Ủng hộ',factory:'Nhà máy'});
const faceAssets=Object.freeze({target:'die-face-target','double-slash':'die-face-double-slash',blank:'die-face-blank'});
const componentAssets=['wall','breach-orange','breach-purple','breach-gold','breach-blue','engine-board','engine-profile','factory','furnace','rewild','core-active','core-gate','core-restored','camp-orange','camp-purple','camp-gold','camp-blue','pile-deck','pile-hand','pile-used','pile-discard','pile-fallen','ability-ongoing','ability-reveal','ability-group','first-player','status-goal','item-maps','item-rockets','item-bread','item-potions','hud-random-damage-r1','portrait-boar','portrait-squirrel','portrait-owl','portrait-fox','portrait-bear','portrait-lizard','portrait-turtle','portrait-egret','faction-flag-order','faction-flag-sect','faction-flag-council','faction-flag-coven','habitat-forest-maple-r6','habitat-plains-rice-r6','habitat-wetland','habitat-mountain'];
// Icons used inside the welcome sentences.
const helpAssets=['core-active','core-gate','hud-support','mech','wall','pollution','factory','pile-deck','camp-orange','camp-purple','camp-gold','camp-blue'];
export const dotwResourceAsset=id=>Object.hasOwn(resourceAssets,id)?resourceAssets[id]:null;
const habitatLabels=Object.freeze({'habitat-forest-maple-r6':'Rừng','habitat-plains-rice-r6':'Đồng bằng','habitat-wetland':'Đầm lầy','habitat-mountain':'Núi'});
const itemResourceLabels=Object.freeze({'item-maps':'Bản đồ','item-bread':'Bánh mì','item-potions':'Thuốc','item-rockets':'Tên lửa'});
export const dotwResourceLabel=id=>Object.hasOwn(itemResourceLabels,id)?itemResourceLabels[id]:Object.hasOwn(resourceLabels,id)?resourceLabels[id]:id;
// The printed die: four targets, one double slash opposite one blank.
const dieFaces=['target','target','target','target','double-slash','blank'].map(f=>faceAssets[f]);
// The face was drawn by the authority; these only say how to show it.
const damageRoll=event=>event?.kind==='RANDOM_RESOLVED'&&Object.hasOwn(faceAssets,event.payload?.displayFace);
const damageText=p=>p.undecided?'Kết quả '+p.damage+' sát thương, có thể tung lại':p.damage>0?'Nhận '+p.damage+' sát thương '+(p.threat==='melee'?'cận chiến':'tầm xa'):'Không nhận sát thương';
export const dotwEventRoll=event=>damageRoll(event)?{face:faceAssets[event.payload.displayFace],faces:dieFaces,caption:damageText(event.payload),tone:event.payload.damage>0?'danger':null}:null;
// While the die still rolls, the live line must not give the result away; history does.
export const dotwEventLabel=(event,live)=>damageRoll(event)?live?'Đang tung xúc xắc sát thương':'Xúc xắc sát thương: '+damageText(event.payload).toLowerCase():machineLabel(event)??defaultEventLabel(event);
// Plain words for what the Machine just did, taken from the event alone.
function machineLabel({kind,payload:p={}}){
  if(kind==='CELL_COUNTER_CHANGED'&&['pollution','mech'].includes(p.counterId)){
    const what=p.counterId==='mech'?'cơ giáp':'ô nhiễm',n=Math.abs(p.after-p.before);
    if(p.moved)return 'Dời '+n+' '+what;
    if(p.from)return 'Ô nhiễm phát tán từ lò nung';
    if(p.to)return p.to==='toxic'?'Ô nhiễm của ô này chuyển lên thang độc tố':'Cơ giáp truy đuổi Thủ lĩnh';
    return (p.after>p.before?'Thêm ':'Bớt ')+n+' '+what;
  }
  if(kind==='RESOURCE_CHANGED'&&p.resourceId==='critter')return p.after>p.before?'Linh trùng dùng được':'Dùng Linh trùng';
  switch(kind){
    case 'DIGITAL_REVEAL_ACTIONS_DECLINED':return 'Bỏ qua Linh trùng';
    case 'DOTW_CRITTER_USED':return 'Dùng '+p.label;
    case 'DOTW_ABILITY_BORROWED':return 'Mượn kỹ năng '+p.label;
    case 'EDGE_MARKER_CHANGED':return p.repaired?'Gỡ dấu đục lỗ khỏi tường':null;
    case 'DOTW_POLLUTION_RESERVED':return 'Máy thêm '+p.count+' ô nhiễm';
    case 'DOTW_TOXIC_CHANGED':return 'Thang độc tố: '+p.before+' → '+p.after;
    case 'DOTW_DIRECTION_CHANGED':return 'Máy đổi hướng: '+(p.direction==='RIGHT'?'Phải':'Trái');
    case 'DOTW_ENCLOSURES_FROZEN':return p.tiles?.length?p.tiles.length+' ô bị bao kín, sẽ có nhà máy':'Chưa có ô nào bị bao kín';
    case 'DOTW_ENGINE_BEAT':return 'Hai động cơ tiến một nhịp, để lại tường';
    case 'PHASE_ENTERED':return {collect:'Bắt đầu chọn Thủ vệ',reveal:'Lật Thủ vệ',act:'Bắt đầu pha hành động',auto:'Bước rút bài Máy'}[p.phaseId]??null;
    case 'PIECE_RELOCATED':return p.definitionId==='furnace'?'Lò nung chuyển đến nhà máy':null;
    case 'PIECE_PLACED':return p.definitionId==='factory'?'Máy xây nhà máy':null;
    default:return null;
  }
}
const limits={mech:['cơ giáp',20],pollution:['ô nhiễm',30],wall:['tường',34],factory:['nhà máy',3]};
// Which limit was passed and by how much, when the authority said so.
export function dotwLossText(outcome,detail){
  const limit=outcome==='supply-shortage'?limits[detail?.resource]:null;
  return limit?'Đã vượt quá giới hạn '+limit[0]+' cho phép: '+(limit[1]-detail.available+detail.required)+'/'+limit[1]+'.':dotwLosses[outcome];
}
const dotwLosses={'supply-shortage':'Một thành phần của Máy đã vượt quá giới hạn cho phép.','engine-reroute-impossible':'Động cơ không thể đổi đường.','toxic-no-progress':'Thảm họa độc tố không còn ô hợp lệ để phát tán.','two-fallen-same-habitat':'Hai Thủ vệ cùng địa hình đã ngã xuống.'};
/** A card or a short announcement over the board before the pieces move. */
export function dotwEventNotice({kind,payload:p={}}){
  if(kind==='DECK_CARD_REVEALED'&&['machine','machine-child','factory'].includes(p.sequenceId))return {card:p.sequenceId,text:{machine:'Lá bài Máy','machine-child':'Lá bài Máy rút thêm',factory:'Lá bài Nhà máy'}[p.sequenceId]};
  if(kind==='DECK_DRAW_STARTED'&&p.sequenceId==='machine')return {assetId:'pile-deck',text:'Phe người máy phản công',detail:'Rút một lá bài Máy'};
  if(kind==='DOTW_TOXIC_TRIGGERED')return {assetId:'hud-toxic',tone:'danger',text:'Thảm họa độc tố',detail:'6 ô nhiễm phát tán từ lò nung'};
  if(kind==='DOTW_MACHINE_LOSS')return {assetId:'hud-toxic',tone:'danger',text:'Cả nhóm thua',detail:dotwLossText(p.outcome,p)??''};
  return null;
}
// Time to read a card, then a steady beat for each token.
function machineDuration({kind,payload:p={}}){
  if(dotwEventNotice({kind,payload:p}))return kind==='DECK_CARD_REVEALED'?p.sequenceId==='factory'?2400:2800:kind==='DOTW_MACHINE_LOSS'?2600:kind==='DOTW_TOXIC_TRIGGERED'?1700:1100;
  if(kind==='CELL_COUNTER_CHANGED')return p.to==='toxic'?150:p.from||p.to?500:null;
  if(kind==='DOTW_TOXIC_CHANGED')return p.from?500:400;
  if(kind==='DOTW_ENGINE_BEAT')return 1100;
  if(kind==='DOTW_DIRECTION_CHANGED')return 900;
  if(kind==='DOTW_ENCLOSURES_FROZEN')return p.tiles?.length?1100:600;
  if(kind==='DOTW_SURVEILLANCE_EXHAUSTED')return 700;
  // A single card's own bookkeeping steps need no pause of their own.
  if(kind.startsWith('EFFECT_')&&p.actorStatuses?.length===1)return 200;
  if(kind==='DOTW_PURSUIT')return p.sources?.length?250:150;
  return null;
}
export const dotwEventDuration=event=>damageRoll(event)?2300:event.kind==='PIECE_MOVED'&&Array.isArray(event.payload?.path)&&event.payload.path.length>2?Math.min(1500,450+250*(event.payload.path.length-1)):machineDuration(event)??defaultEventDuration(event);
export const dotwChangedAsset=event=>event.kind==='DOTW_SURVEILLANCE_EXHAUSTED'?'pile-used':event.kind==='RESOURCE_CHANGED'?event.payload.resourceId==='damage'?'hud-hp':dotwResourceAsset(event.payload.resourceId):null;
/** What a change says over the board: which number moved, by how much, and where. */
export function dotwEventChanges(event){
  const p=event.payload??{},by=Number.isSafeInteger(p.before)&&Number.isSafeInteger(p.after)?p.after-p.before:0;
  if(event.kind==='RESOURCE_CHANGED'&&by&&dotwResourceAsset(p.resourceId))return [p.resourceId==='damage'?{actorId:p.actorId,resource:'hp',amount:-by}:{actorId:p.actorId,resource:p.resourceId,amount:by}];
  if(event.kind==='CELL_COUNTER_CHANGED'&&by&&dotwResourceAsset(p.counterId))return [{tileId:p.tileId,resource:p.counterId,amount:by}];
  if(event.kind==='PIECE_PLACED'&&p.definitionId==='camp')return [{actorId:p.ownerId,pieceId:p.pieceId,amount:1}];
  const color=event.kind==='EDGE_MARKER_CHANGED'&&!p.repaired?/^breach-(.+)$/.exec(p.marker?.assetId??'')?.[1]:null;
  return color?[{color,resource:'breach',amount:1}]:[];
}
export const dotwEventAsset=(event,live)=>{
  if(live&&damageRoll(event))return null;
  if(event?.kind==='DOTW_CRITTER_USED')return critterAssets[event.payload?.critter]??null;
  if(event?.kind==='DOTW_ABILITY_BORROWED')return 'ability-reveal';
  if(['DIGITAL_HAND_FALLBACK','ROSTER_HAND_DRAWN'].includes(event?.kind))return 'pile-hand';
  if(['DIGITAL_HAND_REFILLED','DECK_DRAW_STARTED','DECK_REFILLED'].includes(event?.kind))return 'pile-deck';
  if(['DECK_CARD_REVEALED','MACHINE_CARD_PEEKED'].includes(event?.kind))return event.payload?.card?.assetId??'pile-deck';
  if(event?.kind==='DECK_CARD_RESOLVED')return 'pile-discard';
  if(event?.kind==='CARD_RANDOM_SELECTED'&&event.payload?.displaySource==='hand')return 'pile-hand';
  if(event?.kind==='CARD_MOVED'&&event.payload?.displayDestination==='fallen')return 'pile-fallen';
  const face=event?.payload?.displayFace;
  return event?.kind==='RANDOM_RESOLVED'&&Object.hasOwn(faceAssets,face)?faceAssets[face]:null;
};
export function bindDotwBoard(board,{coreRestored=false}={}){
  if(board==null)return null;
  if(!Array.isArray(board.tiles)||!Array.isArray(board.pieces))throw new TypeError('Invalid DOTW board projection');
  const tiles=board.tiles.map(tile=>{
    if(!Object.hasOwn(terrainAssets,tile.terrainId))throw new TypeError('Unknown DOTW terrain: '+tile.terrainId);
    return {...tile,assetId:tile.terrainId==='core'&&coreRestored?'core-restored':terrainAssets[tile.terrainId]};
  });
  const edgeMarkers=(board.edgeMarkers??[]).map(m=>({...m}));
  // A marker denotes an explicit side between neighboring hexes, never a
  // guessed connection or a marker at the vertex of a cell.
  if(tiles.length)axialBoardLayout(tiles,edgeMarkers);
  const byId=new Map(tiles.map(t=>[t.id,t]));
  for(const m of edgeMarkers){
    const a=byId.get(m.from),b=byId.get(m.to);
    if(!a||!b||Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y),Math.abs(a.x-b.x+a.y-b.y))!==1)throw new TypeError('DOTW marker must be on a shared hex edge');
  }
  return {...board,layout:'axial',compact:true,compactSlots:true,fillCounters:['pollution'],hideTileLabels:true,tiles,pieces:board.pieces.map(p=>({...p})),edgeMarkers};
}
// Definition previews, not runtime deck order. Own hand is still supplied by
// the viewer-safe zone projection; this binding merely enriches visible IDs.
export function bindDotwRosterView(state,view){
  const catalog=state?.world?.extra?.dotwRoster;
  if(!catalog)return view;
  const factions=new Map(catalog.factions.map(f=>[f.id,f])),leaders=new Map(catalog.leaders.map(l=>[l.id,l]));
  const byCard=new Map(catalog.leaders.flatMap(l=>l.deck.map(c=>[c.id,{...c,flagAssetId:factions.get(l.factionId)?.assetId}])));
  const allocation=view.publicSelection??state.world.publicSelection;
  const options=(allocation?.options??[]).map(o=>{
    const l=leaders.get(o.id),f=factions.get(l?.factionId);if(!l||!f)return o;
    return {...o,factionId:f.id,factionLabel:f.label,leaderLabel:l.label,...(editionLabels[l.edition]?{editionLabel:editionLabels[l.edition]}:{}),...(f.assetId?{flagAssetId:f.assetId}:{}),...(l.assetId?{assetId:l.assetId}:{}),description:l.description,deckCount:l.deckCount,previewCards:l.deck.map(c=>({...c,flagAssetId:f.assetId}))};
  });
  const roster=(view.roster??[]).map(row=>{
    const l=leaders.get(allocation?.participants.find(p=>p.actorId===row.id)?.selected),f=factions.get(l?.factionId);
    return l&&f?{...row,...(f.assetId?{flagAssetId:f.assetId}:{}),...(l.assetId?{assetId:l.assetId}:{})}:row;
  });
  const visible=new Map(Object.values(state.world.cards??{}).flatMap(z=>(z.cards??[]).map(c=>[c.id,c.definitionId])));
  const hand=view.hand?{...view.hand,cards:(view.hand.cards??[]).map(c=>{
    const meta=byCard.get(visible.get(c.id));if(!meta)return c;
    return {...c,label:meta.label,...(meta.description?{description:meta.description}:{}),...(meta.assetId?{assetId:meta.assetId}:{}),...(meta.flagAssetId?{flagAssetId:meta.flagAssetId}:{}),...(meta.habitatAssetId?{habitatAssetId:meta.habitatAssetId}:{})};
  })}:view.hand;
  return {...view,publicSelection:allocation?{...allocation,options}:allocation,roster,hand};
}
const editionLabels={'critter-moon':'Critter Moon'};
const digitalFlowKey='dotwDigitalFlow';
export function bindDotwDigitalFlowView(state,view){
  view=bindDotwRosterView(state,view);
  const solo=!!state?.solo,flow=state?.world?.extra?.[digitalFlowKey],placement=solo?view.setupPlacementView:state?.world?.extra?.dotwSetupPlacement;
  if(placement&&!flow){
    if(placement.stage){
      const roster=(view.roster??[]).map(row=>{const p=placement.participants.find(x=>x.actorId===row.id);return p?{...row,firstPlayerAssetId:undefined,detail:p.remaining?solo?placement.stage==='camp'?'Chưa đặt trại':'':'Đang chọn trại':solo?'Đã đặt trại':'Đã chốt trại',detailTone:p.remaining?'pending':'done'}:row;});
      return {...view,setupPlacement:true,parallelPlacement:placement,phase:placement.stage==='camp'?'Đặt trại khởi đầu':placement.stage==='hand'?'Rút tay bài đầu':'Chọn người đi đầu',roster,instructions:'',hand:view.hand?{...view.hand,viewOnlyAllowed:true}:null};
    }
    const roster=(view.roster??[]).map(row=>{const p=placement.participants.find(x=>x.actorId===row.id);return p?{...row,detail:[row.detail,`Đặt quân: ${p.total-p.remaining}/${p.total}`].filter(Boolean).join(' | '),detailTone:p.remaining?'pending':'done'}:row;});
    const current=placement.current,actor=roster.find(r=>r.id===current?.actorId);
    const prompt=current&&actor?actor.name+': đặt '+current.label+'. Chọn ô hợp lệ và chốt vị trí.':'Chờ hoàn tất thiết lập.';
    return {...view,setupPlacement:true,phase:'Thiết lập bàn cờ',roster,instructions:prompt,hand:view.hand?{...view.hand,actionKind:'SELECT_CARD',viewOnlyAllowed:true}:null};
  }
  if(state?.world?.extra?.nextMachineCard)view={...view,nextMachineCard:view.nextMachineCard??state.world.extra.nextMachineCard};
  if(Array.isArray(state?.world?.resolvingCards))view={...view,resolvingCards:view.resolvingCards??state.world.resolvingCards};
  if(!flow?.selection)return {...view,roster:(view.roster??[]).map(row=>state?.world?.phase?.retired?.includes(row.id)?{...row,finished:true,detail:[row.detail,'Không còn lượt'].filter(Boolean).join(' | '),detailTone:'neutral'}:row)};
  const collecting=flow.selection.phase==='collecting',rows=flow.selection.participants;
  // The public reveal names the card; its printed face comes from the catalog.
  const printed=new Map((state.world.extra.dotwRoster?.leaders??[]).flatMap(l=>l.deck.map(c=>[c.id,c])));
  // While the reveal replays, that card is not on the table yet and carries no definition
  // ID: match its public name and text in the deck of the same player's leader.
  const ownDeck=id=>(state.world.extra.dotwRoster?.leaders??[]).find(l=>l.id===state.world.publicSelection?.participants?.find(p=>p.actorId===id)?.selected)?.deck??[];
  const printedFor=(id,card)=>printed.get(card.definitionId)??ownDeck(id).find(c=>c.label===card.label&&c.description===card.description)??ownDeck(id).find(c=>c.label===card.label);
  const shown=row=>{const card=flow.revealedCards?.find(r=>r.actorId===row.id)?.card;if(!card)return null;const face=printedFor(row.id,card);return {...(row.revealedCard?.id===card.id?row.revealedCard:{}),...face,...card,...(row.revealedCard?.id===card.id&&row.revealedCard.cardFace?.borrowed?{cardFace:row.revealedCard.cardFace,description:row.revealedCard.description}:{}),...(face?{definitionId:face.definitionId??face.id}:{})};};
  const roster=(view.roster??[]).map(row=>{
    const selected=rows.find(p=>p.actorId===row.id);
    const passives=(flow.passives??[]).filter(p=>p.actorId===row.id).map(p=>({
      id:p.id,label:p.label,duration:p.duration,scope:p.scope,assetId:p.assetId??'ability-ongoing'
    }));
    const withPassives=Array.isArray(flow.passives)?{...row,ongoing:[...(row.ongoing??[]).filter(p=>!String(p.id??'').startsWith('passive-')),...passives]}:row;
    if(state.world.phase?.retired?.includes(row.id))return {...withPassives,finished:true,detail:[row.detail,'Không còn lượt'].filter(Boolean).join(' | '),detailTone:'neutral',revealedCard:shown(row)};
    return collecting&&selected&&!solo?{...withPassives,detail:[row.detail,selected.status==='submitted'?'Đã chốt Thủ vệ':'Chưa chọn Thủ vệ'].filter(Boolean).join(' | '),detailTone:selected.status==='submitted'?'done':'pending'}:{...withPassives,revealedCard:shown(row)};
  });
  if(!collecting)return {...view,roster,hand:view.hand?{...view.hand,viewOnlyAllowed:true}:view.hand};
  // The base description supplies owned card art/labels from the redacted view.
  // Both the central action and modal use the same SELECT_CARD authority offer.
  return {...view,roster,instructions:solo?view.handPrompt:'Chọn Thủ vệ cho vòng này từ Tay bài. Lựa chọn giữ kín đến khi tất cả đã chốt.',
    hand:view.hand?{...view.hand,actionKind:'SELECT_CARD',showInGuide:true,viewOnlyAllowed:true,commitInModal:true}:null};
}
export function reduceDotwDigitalFlowPresentation(state,event){
  const extra=state.world?.extra,p=event.payload??{};
  if(event.kind==='ACTOR_RETIRED'&&Array.isArray(state.world?.phase?.retired)&&state.world.roster?.some(r=>r.id===p.actorId)){
    if(!state.world.phase.retired.includes(p.actorId))state.world.phase.retired.push(p.actorId);
    return state;
  }
  // The header, the turn dot and the highlighted player follow the event on screen.
  // The turn bar follows the playback: whoever just finished is the one the Machine now answers.
  if(event.kind==='PHASE_ENTERED'&&Array.isArray(state.world?.phase?.completed)){const w=state.world.phase;if(p.phaseId==='auto'&&w.active)w.completed=[...new Set([...w.completed,w.active])];else if(p.phaseId==='collect')w.completed=[];}
  if(event.kind==='PHASE_ENTERED'&&state.world?.phase&&typeof p.phaseId==='string')Object.assign(state.world.phase,{phaseId:p.phaseId,active:p.actorId??null,...(Number.isSafeInteger(p.round)?{round:p.round}:{})});
  // A client may read the last faction choice and the finished board in one go; the
  // board event names every faction, so pieces never appear without their owner.
  if(event.kind==='SETUP_BOARD_BUILT'&&Array.isArray(p.participants))for(const row of state.world?.publicSelection?.participants??[]){const own=p.participants.find(x=>x.actorId===row.actorId);if(own?.optionId)row.selected=own.optionId;}
  if(!extra)return state;
  if(extra.dotwCompanyBoard){
    const m=extra.dotwCompanyBoard;
    if(event.kind==='DOTW_POLLUTION_RESERVED')m.reservedPollution+=p.count;
    if(event.kind==='DOTW_TOXIC_CHANGED'){m.toxicTrack=p.after;if(p.after>p.before&&m.reservedPollution>0)m.reservedPollution--; }
    if(event.kind==='DOTW_TOXIC_TRIGGERED')m.reservedPollution+=6;
    if(event.kind==='CELL_COUNTER_CHANGED'&&p.counterId==='pollution'&&p.after>p.before&&m.reservedPollution>0)m.reservedPollution-=p.after-p.before;
  }
  if(event.kind==='RESOURCE_CHANGED'&&extra.publicResources?.[p.actorId]&&typeof p.resourceId==='string')extra.publicResources[p.actorId][p.resourceId]=p.after;
  if(event.kind==='DOTW_ABILITY_BORROWED')extra.dotwReflection={actorId:p.actorId,fromActorId:p.fromActorId,cardId:p.cardId,definitionId:p.definitionId};
  if(event.kind==='DIGITAL_SELECTION_OPENED'&&!state.solo&&extra.dotwReflection)extra.dotwReflection=null;
  if(event.kind==='DOTW_DIRECTION_CHANGED'&&extra.dotwCompanyBoard)extra.dotwCompanyBoard.machineDirection=p.direction;
  if(event.kind==='DECK_CARD_REVEALED'&&p.sequenceId==='machine-child')extra.machineChild=structuredClone(p);
  if(event.kind==='DECK_CARD_RESOLVED'&&p.sequenceId==='machine-child')extra.machineChild=null;
  if(event.kind==='DOTW_CORE_RESTORED'&&extra.dotwCompanyBoard)extra.dotwCompanyBoard.coreRestored=true;
  if(event.kind==='MACHINE_CARD_PEEKED'&&p.card?.id)extra.nextMachineCard=structuredClone(p.card);
  if(event.kind==='DIGITAL_SELECTION_OPENED'&&!state.solo||event.kind==='GAME_ENDED'||event.kind==='DECK_CARD_REVEALED'&&p.card?.id===extra.nextMachineCard?.id)extra.nextMachineCard=null;
  if(event.kind==='SETUP_PLACEMENT_OPENED'&&Array.isArray(p.participants))extra.dotwSetupPlacement={current:p.current?structuredClone(p.current):null,participants:structuredClone(p.participants)};
  if(event.kind==='PIECE_PLACED'&&extra.dotwSetupPlacement){const row=extra.dotwSetupPlacement.participants.find(r=>r.actorId===p.ownerId);if(row&&row.remaining>0)row.remaining--;extra.dotwSetupPlacement.current=null;}
  if(event.kind==='SETUP_COMPLETED'&&extra.dotwSetupPlacement)extra.dotwSetupPlacement=null;
  if(event.kind==='DIGITAL_SELECTION_OPENED'&&Array.isArray(p.participants)){
    const kept=state.solo?extra[digitalFlowKey]:null,hadPassives=Array.isArray(extra[digitalFlowKey]?.passives);
    extra[digitalFlowKey]={round:p.round,phase:'collecting',revealedCards:kept?.revealedCards??[],selection:{selectionId:p.selectionId,phase:'collecting',ready:false,participants:structuredClone(p.participants)},...(hadPassives?{passives:kept?.passives??[]}:{})};
    return state;
  }
  const flow=extra[digitalFlowKey],selection=flow?.selection;
  if(!selection||selection.selectionId!==p.selectionId)return state;
  if(event.kind==='DIGITAL_PASSIVES_CHANGED'&&Array.isArray(p.active)){
    flow.passives=structuredClone(p.active);
    return state;
  }
  if(event.kind==='SELECTION_SUBMITTED'){
    const row=selection.participants.find(r=>r.actorId===p.actorId);if(row)row.status='submitted';
  }
  if(event.kind==='SELECTION_OWN_UPDATED'){
    const row=selection.participants.find(r=>r.actorId===p.actorId);if(row)row.selected=p.optionId;
  }
  if(event.kind==='SELECTION_REVEALED'&&Array.isArray(p.participants)){
    selection.phase='revealed';selection.ready=true;selection.participants=p.participants.map(r=>({...r,status:'submitted'}));flow.revealedCards=[...(state.solo?(flow.revealedCards??[]).filter(r=>!p.participants.some(x=>x.actorId===r.actorId)):[]),...(Array.isArray(p.revealedCards)?structuredClone(p.revealedCards):[])];
  }
  return state;
}
export function createDotwViewBindings(pack,base,describe,cardArtPack=null,ruleCards=null){
  if(pack?.packId!=='dotw-approved-ui'||pack.version!=='0.1.0'||pack.approvalVersion!=='shared-assets-damage-die-black-red-r1'||typeof describe!=='function')throw new TypeError('Invalid DOTW release view');
  const shared=createAssetResolver(pack,base);
  if(cardArtPack&&(cardArtPack.packId!=='dotw-card-art-review'||cardArtPack.version!==pack.version||cardArtPack.approvalVersion!=='r10-p3-source-review'))throw new TypeError('Invalid DOTW Defender art pack');
  const art=cardArtPack?createAssetResolver(cardArtPack,base):null,artIds=new Set(art?.ids??[]);
  const resolver=Object.freeze({ids:Object.freeze([...shared.ids,...artIds]),resolve:id=>artIds.has(id)?art.resolve(id):shared.resolve(id)});
  // Linked wording is used only when it says exactly what the live card says.
  const abilityRuns=new Map((ruleCards?.abilities??[]).map(runs=>[runs.map(r=>r.text).join(''),runs])),linked=text=>abilityRuns.get(text)??text;
  function withCardArt(c){if(!c)return c;const id='card-art-'+(c.cardFace?.artCardId??c.definitionId??c.id);if(!c.cardFace)return c;if(art&&!artIds.has(id))throw new TypeError('Missing Defender portrait: '+id);return {...c,...(art?{assetId:id}:{}),cardFace:{...c.cardFace,abilityRuns:linked(c.cardFace.abilityDescription),abilityTypeConcept:c.cardFace.activation?.endsWith('_REVEAL')?'KY_NANG_KHI_LAT':'KY_NANG_DUY_TRI',abilityType:c.cardFace.activation?.endsWith('_REVEAL')?'reveal':'ongoing',abilityAssetId:c.cardFace.activation?.endsWith('_REVEAL')?'ability-reveal':'ability-ongoing'}};}
  // Without the optional art pack a Machine card stays readable as text.
  const withShortLine=(c,apLeft)=>c&&{...c,shortLabel:c.cardFace?.borrowed?c.cardFace.abilityLabel:String(c.label??'').split(/\s[-–—]\s/)[0],habitatLabel:habitatLabels[c.habitatAssetId],apLeft};
  const stepsOf=c=>{const base=ruleCards?.machine?.[c.machineType],own=ruleCards?.factory?.[c.machineType];return base?[...base.base.map(runs=>({runs})),...(c.hard?base.extra.map(runs=>({runs,extra:true})):[])]:own?[...ruleCards.factoryCommon,...own].map(runs=>({runs})):undefined;};
  const withMachineArt=c=>!c?.illustrated?c:{...c,steps:stepsOf(c),...(art?{}:{assetId:undefined,illustrated:false})};
  const withLibrary=library=>library?{...library,...(library.skills?{skills:library.skills.cards.length&&library.skills.cards.every(c=>c.cardFace)?{...library.skills,cards:library.skills.cards.map(withCardArt)}:undefined}:{}),tabs:library.tabs.map(tab=>({...tab,pileAssetId:resolver.ids.includes(tab.pileAssetId)?tab.pileAssetId:undefined,cards:(tab.cards??[]).map(withCardArt)}))}:library;
  for(const id of new Set([...helpAssets,...Object.values(terrainAssets),...Object.values(resourceAssets),...Object.values(faceAssets),...componentAssets]))resolver.resolve(id);
  const checkArt=object=>{for(const key of ['assetId','flagAssetId','habitatAssetId','goalAssetId','firstPlayerAssetId'])if(object?.[key]!=null)resolver.resolve(object[key]);};
  // The example cards of the "Ván đấu" tab have their portraits in the optional art pack.
  const withFlowArt=help=>!help?.game||art?help:{...help,screen:plainArt(help.screen),game:{...help.game,phases:help.game.phases.map(p=>({...p,steps:p.steps.map(s=>s.scene?{...s,scene:{...s.scene,cells:s.scene.cells.map(c=>c.card?.assetId?{...c,card:{...c.card,assetId:undefined}}:c)}}:s.kinds?{...s,kinds:plainArt(s.kinds)}:s)}))}};
  // Without that pack, a picture that names a fallback uses it, and any other is left out.
  const plainArt=x=>Array.isArray(x)?x.map(plainArt):!x||typeof x!=='object'?x:Object.fromEntries(Object.entries(x).map(([k,v])=>[k,k==='assetId'&&v&&!resolver.ids.includes(v)?x.fallbackAssetId:plainArt(v)]));
  const project=(state,id)=>{
    const original=bindDotwDigitalFlowView(state,describe(state,id));
    const view={...original,help:withFlowArt(original.help),machineSide:art?original.machineSide:plainArt(original.machineSide),choiceNote:original.choiceNote?linked(original.choiceNote):original.choiceNote,nextMachineCard:withMachineArt(original.nextMachineCard),resolvingCards:original.resolvingCards?.map(r=>({...r,card:withMachineArt(r.card)})),machineLibrary:original.machineLibrary?{...original.machineLibrary,tabs:original.machineLibrary.tabs.map(t=>({...t,cards:(t.cards??[]).map(withMachineArt)}))}:original.machineLibrary,publicSelection:original.publicSelection?{...original.publicSelection,options:(original.publicSelection.options??[]).map(o=>({...o,previewCards:(o.previewCards??[]).map(withCardArt)}))}:original.publicSelection,hand:original.hand?{...original.hand,cards:(original.hand.cards??[]).map(withCardArt)}:original.hand,roster:(original.roster??[]).map(r=>({...r,revealedCard:withShortLine(withCardArt(r.revealedCard),state.world?.extra?.publicResources?.[r.id]?.ap),library:withLibrary(r.library)}))};
    const board=bindDotwBoard(view.board,{coreRestored:state.world?.extra?.dotwCompanyBoard?.coreRestored===true});
    for(const item of [...(board?.tiles??[]),...(board?.pieces??[]),...(board?.edgeMarkers??[]),...(view.hudCounters??[]),...(view.perimeterHud?.burial??[]),...(view.perimeterHud?.rewild?[view.perimeterHud.rewild]:[]),...(view.perimeterHud?.direction?[view.perimeterHud.direction]:[]),...(view.hand?.cards??[]),...(view.publicSelection?.options??[])])checkArt(item);
    for(const o of view.publicSelection?.options??[])for(const c of o.previewCards??[])checkArt(c);
    checkArt(view.hand);checkArt(view.nextMachineCard);for(const tab of view.machineLibrary?.tabs??[])for(const c of tab.cards??[])checkArt(c);for(const r of view.resolvingCards??[])checkArt(r.card);
    for(const row of view.roster??[]){
      checkArt(row);checkArt(row.revealedCard);for(const tab of row.library?.tabs??[])for(const c of tab.cards??[])checkArt(c);
      if(row.goalAssetId!=null)resolver.resolve(row.goalAssetId);
      if(row.firstPlayerAssetId!=null)resolver.resolve(row.firstPlayerAssetId);
      for(const item of [...(row.metrics??[]),...(row.items??[]),...(row.ongoing??[])])checkArt(item);
    }
    const roster=(view.roster??[]).map(row=>({...row,ongoing:(row.ongoing??[]).map(e=>({...e,groupAssetId:e.scope==='all'?'ability-group':undefined}))}));
    const shown={...view,board,roster,hand:view.hand?{...view.hand,assetId:view.hand.assetId??'pile-hand',cards:(view.hand.cards??[]).map(c=>withShortLine(c))}:view.hand};
    return {...shown,stage:stageModel(shown,state,id,{solo:!!state.solo})};
  };
  const reducePresentation=(state,event,latest)=>{
    const e=event.kind==='SETUP_BOARD_READY'?{...event,payload:{...event.payload,board:bindDotwBoard(event.payload.board)}}:event;
    return reduceDotwDigitalFlowPresentation(reduceProjectedBoard(state,e,latest),e);
  };
  return {describe:project,assetResolver:resolver,resourceAsset:dotwResourceAsset,resourceLabel:dotwResourceLabel,eventAsset:dotwEventAsset,eventLabel:dotwEventLabel,eventRoll:dotwEventRoll,rollFaces:dieFaces,eventNotice:dotwEventNotice,changedAsset:dotwChangedAsset,eventChanges:dotwEventChanges,sound:{...dotwSound,events:dotwEventSounds,tension:dotwTension},chains:dotwChains,sessionOptions:{reducePresentation,durationFor:dotwEventDuration}};
}
// Moving goes on from tile to tile until the player ends it; each step stays one Move action.
const dotwChains=Object.freeze({MOVE:Object.freeze({end:'Kết thúc chuỗi di chuyển',progress:n=>'Đã đi '+n+' bước. Chọn ô tiếp theo hoặc kết thúc.'})});
// What each faction does best, from its item and the abilities of all its leaders.
const factionStrengths={order:'Đi xa, gom ủng hộ nhanh',sect:'Diệt cơ giáp, phá tường',council:'Thêm hành động, nhiều vật phẩm',coven:'Hồi phục, dọn ô nhiễm'};
// UI-02: a local draft never reserves a faction or submits a game command.
// The authority remains the sole source for claims, legal choices and consensus.
export function createDotwSetupRenderer(){
  let draft=null,editing=false;
  const name=(rows,id)=>rows.find(r=>r.id===id)?.name??'Người chơi';
  return ({solo=false,isOffline=()=>false,root,setup,firstPlayer,rows,viewerId,snap,can,actions,el,button,addImage,getAction,refresh,chooseTarget,chooseAction,commit,retry,openPreview,openHelp})=>{
    const options=setup.options??[],participants=setup.participants??[],own=participants.find(p=>p.actorId===viewerId),mine=own?.selected??null;
    if(draft!==null&&draft===mine){draft=null;editing=false;}
    const groups=new Map();for(const o of options){const key=o.factionId??o.factionLabel??o.id;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(o);}
    const selecting=!setup.ready||!firstPlayer||editing;
    const panel=el('section','','dotw-setup-panel');panel.dataset.step=selecting?'faction':'first-player';
    const top=el('div','','dotw-setup-title');top.append(el('h2',solo?'Chọn hai phe và Thủ lĩnh':selecting?'Chọn phe và Thủ lĩnh':'Chọn người đi đầu'),el('p',solo?'Bạn điều khiển cả hai phe, mỗi phe một Thủ lĩnh.':selecting?'Mỗi phe chỉ có một người chơi.':'Cả nhóm cần thống nhất cùng một người đi đầu.'));if(openHelp){const help=button('?','help',()=>openHelp());help.classList.add('gh-help-button');help.title='Cách chơi';help.setAttribute('aria-label','Cách chơi');top.append(help);}panel.append(top);
    const progress=el('div','','dotw-setup-progress');progress.append(el('span',`${participants.filter(p=>p.selected!==null).length}/${participants.length} ${solo?'phe đã chốt':'người đã chốt phe'}`),el('span',selecting?'Chọn phe':'Chọn người đi đầu'));panel.append(progress);
    const people=el('div','','dotw-setup-people');
    for(const p of participants){const row=el('div','','dotw-setup-person'),o=options.find(x=>x.id===p.selected);row.dataset.actor=p.actorId;row.dataset.selected=String(p.selected!==null);addImage(row,o?.flagAssetId,'dotw-setup-flag');addImage(row,o?.assetId,'dotw-setup-avatar');const text=el('div');text.append(el('strong',name(rows,p.actorId)+(p.actorId===viewerId&&!solo?' (Bạn)':'')),el('span',solo&&o?o.leaderLabel:o?`${o.factionLabel} · ${o.leaderLabel}`:'Chưa chọn phe'));if(isOffline(p.actorId))text.append(el('span','Mất kết nối','gh-seat-offline'));row.append(text);people.append(row);}
    panel.append(people);
    // The bar stays in view at the foot of the screen, so messages about the choice go into it.
    let bar;
    if(selecting){
      const offer=getAction(actions.select),legal=new Set((offer?.targets??[]).map(t=>t.id)),grid=el('div','','dotw-setup-factions');
      for(const [factionId,leaders] of groups){
        const box=el('section','','dotw-setup-faction');box.dataset.faction=factionId;
        const first=leaders[0],owner=leaders.find(o=>o.selectedBy)?.selectedBy,ownGroup=leaders.some(o=>o.id===mine),head=el('div','','dotw-setup-faction-head');
        addImage(head,first.flagAssetId,'dotw-setup-flag');const title=el('div');const heading=el('div','','dotw-setup-faction-name');heading.append(el('h3',first.factionLabel??first.label));if(factionStrengths[factionId])heading.append(el('p','Điểm mạnh: '+factionStrengths[factionId],'dotw-setup-strength'));title.append(heading,el('span',owner?solo?'Đã chọn':`${name(rows,owner)} đã chọn`:ownGroup?'Phe của bạn':'Còn trống'));head.append(title);box.append(head);
        const pair=el('div','','dotw-setup-leaders');
        for(const o of leaders){const choice=el('div','','dotw-setup-leader'),selected=o.id===(draft??mine),b=button('',`faction-${o.id}`,()=>{draft=o.id;editing=true;refresh();},!can||!offer?.enabled||!legal.has(o.id)||!o.available);b.classList.add('dotw-setup-leader-button');b.dataset.option=o.id;b.setAttribute('aria-pressed',String(selected));b.setAttribute('aria-label',`${o.factionLabel} · ${o.leaderLabel}`);addImage(b,o.assetId,'dotw-setup-portrait');b.append(el('strong',o.leaderLabel??o.label));if(o.editionLabel)b.append(el('span',o.editionLabel,'dotw-setup-edition'));if(o.id===mine)b.append(el('span','Đã chốt','dotw-setup-chip'));else if(o.id===draft)b.append(el('span','Đang chọn','dotw-setup-chip'));choice.append(b);
          if(Array.isArray(o.previewCards)){const preview=button(`Bộ bài (${o.deckCount})`,`leader-info-${o.id}`,()=>openPreview(o),snap.busy);preview.classList.add('dotw-setup-preview-link');choice.append(preview);}pair.append(choice);}
        box.append(pair);grid.append(box);
      }
      panel.append(grid);
      const footer=el('div','','dotw-setup-footer'),picked=options.find(o=>o.id===(draft??mine)),summary=el('div');summary.append(el('strong',picked?`${picked.factionLabel} · ${picked.leaderLabel}`:'Chọn một Thủ lĩnh'),el('p',draft&&!legal.has(draft)?'Lựa chọn không còn khả dụng. Hãy chọn Thủ lĩnh khác.':draft?'Chốt để giữ lựa chọn này.':mine?solo?'Đã đủ hai phe. Có thể bỏ lựa chọn để chọn lại.':'Bạn đã chốt. Có thể đổi trước khi thiết lập bàn.':'Chưa chốt lựa chọn.'));footer.append(summary);
      const controls=el('div','','dotw-setup-controls');
      const confirm=button('Chốt lựa chọn','setup-confirm-faction',async()=>{if(draft&&await chooseTarget(actions.select,draft)){draft=null;editing=false;refresh();}},!can||!draft||!legal.has(draft));confirm.classList.add('dotw-setup-primary');controls.append(confirm);
      if(mine||solo&&participants.some(p=>p.selected!==null)){const clear=getAction(actions.clear);controls.append(button('Bỏ lựa chọn',actions.clear,async()=>{if(await chooseAction(actions.clear)){draft=null;editing=false;refresh();}},!can||!clear?.enabled));}
      if(setup.ready&&editing&&firstPlayer)controls.append(button('Quay lại chọn người đi đầu','setup-back-vote',()=>{draft=null;editing=false;refresh();},!can));
      if(setup.ready&&!firstPlayer){const start=getAction(actions.finalize);if(start?.enabled){const b=button('Chốt và thiết lập bàn',actions.finalize,async()=>{if(await chooseAction(actions.finalize))await commit();},!can);b.classList.add('dotw-setup-primary');controls.append(b);}else summary.append(el('p','Tất cả đã chọn phe. Chờ chủ phòng thiết lập bàn.'));}
      footer.append(controls);panel.append(footer);bar=footer;
    }else{
      const vote=getAction('VOTE_FIRST_PLAYER'),legal=new Set((vote?.targets??[]).map(t=>t.id)),ownVote=firstPlayer.votes.find(v=>v.actorId===viewerId)?.candidateId,grid=el('div','','dotw-setup-votes');
      for(const p of participants){const o=options.find(x=>x.id===p.selected),voters=firstPlayer.votes.filter(v=>v.candidateId===p.actorId),b=button('',`first-player-${p.actorId}`,()=>chooseTarget('VOTE_FIRST_PLAYER',p.actorId),!can||!vote?.enabled||!legal.has(p.actorId));b.classList.add('dotw-setup-vote');b.setAttribute('aria-pressed',String(ownVote===p.actorId));addImage(b,o?.flagAssetId,'dotw-setup-flag');addImage(b,o?.assetId,'dotw-setup-portrait');b.append(el('strong',name(rows,p.actorId)+(p.actorId===viewerId?' (Bạn)':'')),el('span',o?.factionLabel??''),el('span',`${voters.length}/${participants.length} phiếu`));if(voters.length)b.append(el('small',voters.map(v=>name(rows,v.actorId)).join(', ')));if(firstPlayer.firstActorId===p.actorId){addImage(b,'first-player','dotw-setup-flag');b.append(el('span','Đã thống nhất','dotw-setup-chip'));}grid.append(b);}
      panel.append(grid);
      const footer=el('div','','dotw-setup-footer'),summary=el('div');summary.append(el('strong',firstPlayer.firstActorId?`${name(rows,firstPlayer.firstActorId)} sẽ đi đầu`:'Đang chờ thống nhất'),el('p',firstPlayer.firstActorId?'Chờ chủ phòng chốt và thiết lập bàn.':'Bạn có thể đổi phiếu trước khi thiết lập bàn.'));footer.append(summary);
      const controls=el('div','','dotw-setup-controls');controls.append(button('Đổi phe / Thủ lĩnh','setup-edit-faction',()=>{editing=true;draft=null;refresh();},!can));const start=getAction(actions.finalize);
      if(start?.enabled){const b=button('Chốt và thiết lập bàn',actions.finalize,async()=>{if(await chooseAction(actions.finalize))await commit();},!can);b.classList.add('dotw-setup-primary');controls.append(b);}
      footer.append(controls);panel.append(footer);bar=footer;
    }
    if(snap.error){const messages={STALE_REVISION:'Lựa chọn vừa thay đổi. Hãy kiểm tra lại.',OPTION_TAKEN:solo?'Phe này đã được chọn.':'Phe này đã được người chơi khác chọn.',RECEIPT_UNKNOWN:'Chưa nhận được xác nhận từ phòng. Hãy thử gửi lại.',READ_FAILED:'Mất kết nối. Đang thử kết nối lại…'};const note=el('p',messages[snap.error]??'Chưa thực hiện được lựa chọn. Hãy thử lại.','dotw-setup-feedback');note.setAttribute('role','status');bar.append(note);if(snap.pending&&snap.error==='RECEIPT_UNKNOWN')bar.append(button('Gửi lại lựa chọn','setup-retry',()=>retry(),snap.sending));}
    root.append(panel);
  };
}
// Call only after an authenticated room join, when a real game adapter exists.
// Rule text is optional: without it every rule name stays plain, readable text.
export function createRuleConcepts(data,overviewPack=null,base=null,topics={}){
  if(data===null||data===undefined)return null;
  if(data.packId!=='dotw-rule-concepts'||!Array.isArray(data.concepts))throw new TypeError('Invalid DOTW rule concepts');
  const byId=new Map(data.concepts.map(c=>[c.id,c]));
  if(byId.size!==data.concepts.length||data.concepts.some(c=>typeof c.title!=='string'||!Array.isArray(c.rules)||c.rules.flat().some(r=>typeof r.text!=='string'||r.conceptId!==undefined&&!byId.has(r.conceptId))))throw new TypeError('Invalid DOTW rule concepts');
  const cards=data.cards??null,runs=!cards?[]:[...Object.values(cards.machine).flatMap(m=>[...m.base,...m.extra]),...cards.factoryCommon,...Object.values(cards.factory).flat(),...cards.abilities].flat();
  if(runs.some(r=>typeof r.text!=='string'||r.conceptId!==undefined&&!byId.has(r.conceptId)))throw new TypeError('Invalid DOTW card wording');
  // Pictures are optional: without their pack every rule still has its full text.
  const pictures=new Map();
  if(overviewPack&&Array.isArray(data.overviews)){
    const resolver=createAssetResolver(overviewPack,base);
    for(const o of data.overviews){
      if(![o.width,o.height,o.cropTop].every(Number.isSafeInteger)||o.cropTop<0||o.cropTop>=o.height||!Array.isArray(o.concepts)||o.concepts.some(c=>!byId.has(c.id)||pictures.has(c.id)||!Number.isSafeInteger(c.top)||c.top<o.cropTop||c.top>=o.height))throw new TypeError('Invalid DOTW rule overview');
      const url=resolver.resolve(o.assetId).url,shared=o.concepts.map(c=>c.id);
      for(const c of o.concepts)pictures.set(c.id,Object.freeze({assetId:o.assetId,url,width:o.width,height:o.height,cropTop:o.cropTop,top:c.top,shared,note:o.note??''}));
    }
  }
  // A topic replaces the picture: its own short steps, and one scene for each line of the rule.
  for(const [id,t] of Object.entries(topics))if(!byId.has(id)||t.scenes.length!==byId.get(id).rules.length||[t.lead,...t.overview.flatMap(s=>[s.text,s.key??[]])].flat().some(r=>r.conceptId!==undefined&&!byId.has(r.conceptId)))throw new TypeError('Invalid DOTW rule topic');
  return Object.freeze({topic:id=>topics[id]??null,list:Object.freeze(data.concepts.map(c=>Object.freeze({id:c.id,title:c.title,text:c.rules.flat().map(r=>r.text).join('')}))),get:id=>byId.get(id)??null,overview:id=>pictures.get(id)??null,cards});
}
export function mountDotwView(root,context,{pack,cardArtPack=null,ruleConcepts=null,overviewPack=null,topics={},base,describe,setupActions,sessionOptions={},setupLayout=false,compactGuide=true,history=null}){
  const concepts=createRuleConcepts(ruleConcepts,overviewPack,base,topics),bindings=createDotwViewBindings(pack,base,describe,cardArtPack,concepts?.cards);
  return mountGameView(root,context,{...bindings,concepts,linkTerms,historyView:history?(events,state,viewer)=>history(events,state,{roster:bindings.describe(state,viewer).roster}):null,setupActions,compactGuide,setupRenderer:setupLayout?createDotwSetupRenderer():null,sessionOptions:{...sessionOptions,...bindings.sessionOptions}});
}
