// Early DOTW adapter, kept only so the shared engine and room tests can drive a small view. The game itself never loads it.
import { createAssetResolver } from '../../../src/runtime/asset-pack.js';
import { axialBoardLayout } from '../../../src/runtime/board-layout.js';
import { mountGameView, reduceProjectedBoard } from '../../../src/runtime/game-view.js';

// This adapter binds original approved artwork to viewer-safe presentation
// data. It never computes occupancy, quantities, faction rules or outcomes.
const terrainAssets=Object.freeze({R:'terrain-forest',DB:'terrain-plains',DL:'terrain-wetland',N:'terrain-mountain',core:'core-active'});
const resourceAssets=Object.freeze({ap:'hud-ap',hp:'hud-hp',damage:'hud-damage',toxic:'hud-toxic',pollution:'pollution',robot:'mech',mech:'mech',breach:'hud-breach',support:'hud-support',factory:'factory','item-maps':'item-maps','item-bread':'item-bread','item-potions':'item-potions','item-rockets':'item-rockets'});
const resourceLabels=Object.freeze({guard:'Bảo hộ',supply:'Tiếp tế',focus:'Tập trung',ap:'AP',hp:'Sinh lực',damage:'Sát thương',toxic:'Thang độc tố',pollution:'Ô nhiễm',robot:'Robot',breach:'Đục tường',support:'Ủng hộ',factory:'Nhà máy'});
const faceAssets=Object.freeze({target:'die-face-target','double-slash':'die-face-double-slash',blank:'die-face-blank'});
const componentAssets=['wall','breach-orange','breach-purple','breach-gold','breach-blue','engine-board','engine-profile','factory','furnace','rewild','core-active','core-gate','core-restored','camp-orange','camp-purple','camp-gold','camp-blue','pile-deck','pile-hand','pile-used','pile-discard','pile-fallen','ability-ongoing','ability-reveal','ability-group','first-player','status-goal','item-maps','item-rockets','item-bread','item-potions','hud-random-damage-r1','portrait-boar','portrait-squirrel','portrait-owl','portrait-fox','portrait-bear','portrait-lizard','portrait-turtle','portrait-egret','faction-flag-order','faction-flag-sect','faction-flag-council','faction-flag-coven','habitat-forest-maple-r6','habitat-plains-rice-r6','habitat-wetland','habitat-mountain'];
export const dotwResourceAsset=id=>Object.hasOwn(resourceAssets,id)?resourceAssets[id]:null;
const itemResourceLabels=Object.freeze({'item-maps':'Ban do','item-bread':'Banh mi','item-potions':'Thuoc','item-rockets':'Ten lua'});
export const dotwResourceLabel=id=>Object.hasOwn(itemResourceLabels,id)?itemResourceLabels[id]:Object.hasOwn(resourceLabels,id)?resourceLabels[id]:id;
export const dotwEventAsset=event=>{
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
  return {...board,layout:'axial',compact:true,tiles,pieces:board.pieces.map(p=>({...p})),edgeMarkers};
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
    return {...o,factionLabel:f.label,leaderLabel:l.label,...(f.assetId?{flagAssetId:f.assetId}:{}),...(l.assetId?{assetId:l.assetId}:{}),description:l.description,deckCount:l.deckCount,previewCards:l.deck.map(c=>({...c,flagAssetId:f.assetId}))};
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
const digitalFlowKey='dotwDigitalFlow';
export function bindDotwDigitalFlowView(state,view){
  view=bindDotwRosterView(state,view);
  const flow=state?.world?.extra?.[digitalFlowKey],placement=state?.world?.extra?.dotwSetupPlacement;
  if(placement&&!flow){
    const roster=(view.roster??[]).map(row=>{const p=placement.participants.find(x=>x.actorId===row.id);return p?{...row,detail:[row.detail,`Dat quan: ${p.total-p.remaining}/${p.total}`].filter(Boolean).join(' | ')}:row;});
    const current=placement.current,actor=roster.find(r=>r.id===current?.actorId);
    const prompt=current&&actor?actor.name+': dat '+current.label+'. Chon o hop le va chot vi tri.':'Cho hoan tat thiet lap.';
    return {...view,setupPlacement:true,phase:'Thiet lap ban co',roster,instructions:prompt,hand:view.hand?{...view.hand,actionKind:'SELECT_CARD',viewOnlyAllowed:true}:null};
  }
  if(state?.world?.extra?.nextMachineCard)view={...view,nextMachineCard:state.world.extra.nextMachineCard};
  if(Array.isArray(state?.world?.resolvingCards))view={...view,resolvingCards:state.world.resolvingCards};
  if(!flow?.selection)return {...view,roster:(view.roster??[]).map(row=>state?.world?.phase?.retired?.includes(row.id)?{...row,finished:true,detail:[row.detail,'Khong con luot'].filter(Boolean).join(' | ')}:row)};
  const collecting=flow.selection.phase==='collecting',rows=flow.selection.participants;
  const roster=(view.roster??[]).map(row=>{
    const selected=rows.find(p=>p.actorId===row.id);
    const passives=(flow.passives??[]).filter(p=>p.actorId===row.id).map(p=>({
      id:p.id,label:p.label,duration:p.duration,scope:p.scope,assetId:p.assetId??'ability-ongoing'
    }));
    const withPassives=Array.isArray(flow.passives)?{...row,ongoing:[...(row.ongoing??[]).filter(p=>!String(p.id??'').startsWith('passive-')),...passives]}:row;
    if(state.world.phase?.retired?.includes(row.id))return {...withPassives,finished:true,detail:[row.detail,'Khong con luot'].filter(Boolean).join(' | '),revealedCard:flow.revealedCards?.find(r=>r.actorId===row.id)?.card??null};
    return collecting&&selected?{...withPassives,detail:[row.detail,selected.status==='submitted'?'Da chon bai':'Chua chon bai'].filter(Boolean).join(' | ')}:{...withPassives,revealedCard:flow.revealedCards?.find(r=>r.actorId===row.id)?.card??null};
  });
  if(!collecting)return {...view,roster,hand:view.hand?{...view.hand,viewOnlyAllowed:true}:view.hand};
  // The base description supplies owned card art/labels from the redacted view.
  // Both the central action and modal use the same SELECT_CARD authority offer.
  return {...view,roster,instructions:'Chon thu ve tu tay bai. Lua chon giu kin den khi tat ca da chot.',
    hand:view.hand?{...view.hand,actionKind:'SELECT_CARD',showInGuide:true,viewOnlyAllowed:true,commitInModal:true}:null};
}
export function reduceDotwDigitalFlowPresentation(state,event){
  const extra=state.world?.extra,p=event.payload??{};
  if(event.kind==='ACTOR_RETIRED'&&Array.isArray(state.world?.phase?.retired)&&state.world.roster?.some(r=>r.id===p.actorId)){
    if(!state.world.phase.retired.includes(p.actorId))state.world.phase.retired.push(p.actorId);
    return state;
  }
  if(!extra)return state;
  if(event.kind==='DOTW_CORE_RESTORED'&&extra.dotwCompanyBoard)extra.dotwCompanyBoard.coreRestored=true;
  if(event.kind==='MACHINE_CARD_PEEKED'&&p.card?.id)extra.nextMachineCard=structuredClone(p.card);
  if(event.kind==='DIGITAL_SELECTION_OPENED'||event.kind==='GAME_ENDED'||event.kind==='DECK_CARD_REVEALED'&&p.card?.id===extra.nextMachineCard?.id)extra.nextMachineCard=null;
  if(event.kind==='SETUP_PLACEMENT_OPENED'&&Array.isArray(p.participants))extra.dotwSetupPlacement={current:p.current?structuredClone(p.current):null,participants:structuredClone(p.participants)};
  if(event.kind==='PIECE_PLACED'&&extra.dotwSetupPlacement){const row=extra.dotwSetupPlacement.participants.find(r=>r.actorId===p.ownerId);if(row&&row.remaining>0)row.remaining--;extra.dotwSetupPlacement.current=null;}
  if(event.kind==='SETUP_COMPLETED'&&extra.dotwSetupPlacement)extra.dotwSetupPlacement=null;
  if(event.kind==='DIGITAL_SELECTION_OPENED'&&Array.isArray(p.participants)){
    const hadPassives=Array.isArray(extra[digitalFlowKey]?.passives);
    extra[digitalFlowKey]={round:p.round,phase:'collecting',revealedCards:[],selection:{selectionId:p.selectionId,phase:'collecting',ready:false,participants:structuredClone(p.participants)},...(hadPassives?{passives:[]}:{})};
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
    selection.phase='revealed';selection.ready=true;selection.participants=p.participants.map(r=>({...r,status:'submitted'}));flow.revealedCards=Array.isArray(p.revealedCards)?structuredClone(p.revealedCards):[];
  }
  return state;
}
export function createDotwViewBindings(pack,base,describe){
  if(pack?.packId!=='dotw-approved-ui'||pack.version!=='0.1.0'||pack.approvalVersion!=='shared-assets-damage-die-black-red-r1'||typeof describe!=='function')throw new TypeError('Invalid DOTW development view');
  const resolver=createAssetResolver(pack,base);
  for(const id of new Set([...Object.values(terrainAssets),...Object.values(resourceAssets),...Object.values(faceAssets),...componentAssets]))resolver.resolve(id);
  const checkArt=object=>{for(const key of ['assetId','flagAssetId','habitatAssetId','goalAssetId'])if(object?.[key]!=null)resolver.resolve(object[key]);};
  const project=(state,id)=>{
    const view=bindDotwDigitalFlowView(state,describe(state,id)),board=bindDotwBoard(view.board,{coreRestored:state.world?.extra?.dotwCompanyBoard?.coreRestored===true});
    for(const item of [...(board?.tiles??[]),...(board?.pieces??[]),...(board?.edgeMarkers??[]),...(view.hudCounters??[]),...(view.hand?.cards??[]),...(view.publicSelection?.options??[])])checkArt(item);
    for(const o of view.publicSelection?.options??[])for(const c of o.previewCards??[])checkArt(c);
    checkArt(view.hand);for(const r of view.resolvingCards??[])checkArt(r.card);
    for(const row of view.roster??[]){
      checkArt(row);checkArt(row.revealedCard);
      if(row.goalAssetId!=null)resolver.resolve(row.goalAssetId);
      for(const item of [...(row.metrics??[]),...(row.items??[]),...(row.ongoing??[])])checkArt(item);
    }
    const roster=(view.roster??[]).map(row=>({...row,ongoing:(row.ongoing??[]).map(e=>({...e,groupAssetId:e.scope==='all'?'ability-group':undefined}))}));
    return {...view,board,roster,hand:view.hand?{...view.hand,assetId:view.hand.assetId??'pile-hand'}:view.hand};
  };
  const reducePresentation=(state,event,latest)=>{
    const e=event.kind==='SETUP_BOARD_READY'?{...event,payload:{...event.payload,board:bindDotwBoard(event.payload.board)}}:event;
    return reduceDotwDigitalFlowPresentation(reduceProjectedBoard(state,e,latest),e);
  };
  return {describe:project,assetResolver:resolver,resourceAsset:dotwResourceAsset,resourceLabel:dotwResourceLabel,eventAsset:dotwEventAsset,sessionOptions:{reducePresentation}};
}
// Call only after an authenticated room join, when a real game adapter exists.
export function mountDotwView(root,context,{pack,base,describe,setupActions,sessionOptions={}}){
  const bindings=createDotwViewBindings(pack,base,describe);
  return mountGameView(root,context,{...bindings,setupActions,sessionOptions:{...sessionOptions,...bindings.sessionOptions}});
}
