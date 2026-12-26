import { copyJson } from '../engine/codec.js';
import { validatePublicSelection } from '../game-flow/public-selection.js';
import { createCardZones } from './card-zones.js';
import { RuleError } from './programs.js';

const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(x)&&!['__proto__','prototype','constructor'].includes(x);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>obj(x)&&Object.keys(x).sort().join(',')===keys;
const count=x=>Number.isSafeInteger(x)&&x>=0&&x<=4096;
const need=(ok,code)=>{if(!ok)throw new RuleError(code);};
const fail=code=>{throw new RuleError(code);};

/** Compile a game-supplied setup plan. Only approved, original game data should
 * be supplied by the game adapter; this module contains no roster/map/deck. */
export function createSetupBuilder({plan,content,boardRules,resourceRules,phaseRules,presentBoard=()=>[]}){
  const p=copyJson(plan);
  need((exact(p,'id,profiles,schemaVersion,shared,turnOrder,version')||exact(p,'deferCompletion,id,profiles,schemaVersion,shared,turnOrder,version')&&p.deferCompletion===true)&&p.schemaVersion===1&&id(p.id)&&typeof p.version==='string'&&/^\d+\.\d+\.\d+$/.test(p.version)&&['seat','random-first','consensus-first'].includes(p.turnOrder)&&Array.isArray(p.profiles)&&p.profiles.length>0&&p.profiles.length<=512,'INVALID_SETUP_PLAN');
  need(content&&typeof content.lookup==='function'&&boardRules&&typeof boardRules.initial==='function'&&resourceRules&&typeof resourceRules.validate==='function'&&phaseRules&&typeof phaseRules.start==='function'&&typeof phaseRules.validate==='function'&&typeof presentBoard==='function','INVALID_SETUP_RULES');
  const distinct=a=>new Set(a).size===a.length;
  function validateScope(scope,shared){
    need(exact(scope,shared?'counterOverrides,deals,pieces,terrainOverrides,zones':'balances,deals,group,optionId,pieces,zones')&&Array.isArray(scope.pieces)&&Array.isArray(scope.zones)&&Array.isArray(scope.deals),'INVALID_SETUP_SCOPE');
    need(scope.pieces.length<=4096&&scope.pieces.every(x=>exact(x,'data,definitionId,tileId')&&id(x.definitionId)&&(x.tileId===null||id(x.tileId))&&obj(x.data)),'INVALID_SETUP_PIECE');
    for(const piece of scope.pieces)content.lookup('pieces',piece.definitionId);
    need(scope.zones.length<=100&&distinct(scope.zones.map(x=>x?.id))&&scope.zones.every(z=>exact(z,'cards,id,shuffle,visibility')&&id(z.id)&&typeof z.shuffle==='boolean'&&['public','owner','count','hidden'].includes(z.visibility)&&(!shared||z.visibility!=='owner')&&Array.isArray(z.cards)&&z.cards.every(c=>exact(c,'count,definitionId')&&id(c.definitionId)&&count(c.count)&&c.count>0)),'INVALID_SETUP_ZONE');
    for(const z of scope.zones)for(const c of z.cards)content.lookup('cards',c.definitionId);
    const sizes=Object.fromEntries(scope.zones.map(z=>[z.id,z.cards.reduce((n,c)=>n+c.count,0)]));
    need(Object.values(sizes).every(n=>count(n)),'SETUP_CARD_LIMIT');
    for(const d of scope.deals){need(exact(d,'count,from,to')&&count(d.count)&&d.count>0&&id(d.from)&&id(d.to)&&d.from!==d.to&&Object.hasOwn(sizes,d.from)&&Object.hasOwn(sizes,d.to)&&sizes[d.from]>=d.count,'INVALID_SETUP_DEAL');sizes[d.from]-=d.count;sizes[d.to]+=d.count;}
    if(shared)need(obj(scope.terrainOverrides)&&obj(scope.counterOverrides),'INVALID_SETUP_BOARD');
    else need(id(scope.optionId)&&id(scope.group)&&resourceRules.validate({owner:scope.balances}),'INVALID_SETUP_PROFILE');
  }
  validateScope(p.shared,true);const profiles=new Map();for(const profile of p.profiles){validateScope(profile,false);need(!profiles.has(profile.optionId),'DUPLICATE_SETUP_PROFILE');profiles.set(profile.optionId,profile);}
  function prepare(allocation,seatOrder){
    need(validatePublicSelection(allocation)&&allocation.phase==='finalized'&&Array.isArray(seatOrder)&&seatOrder.length===allocation.participants.length&&seatOrder.length<=32&&distinct(seatOrder)&&seatOrder.every(a=>allocation.participants.some(x=>x.actorId===a)),'SETUP_NOT_FINALIZED');
    const pieces=[],zones={},zoneSpecs={},cards={},accounts={},deals=[],shuffles=[],assignments=[];let pieceSerial=0,cardSerial=0;
    function addScope(scope,prefix,actorId){
      for(const t of scope.pieces){need(pieceSerial<8192,'SETUP_PIECE_LIMIT');pieces.push({id:'piece-'+(++pieceSerial),definitionId:t.definitionId,ownerId:actorId,tileId:t.tileId,data:copyJson(t.data)});}
      const zoneIds={};for(const z of scope.zones){const zoneId=prefix+'-'+z.id;need(zoneId.length<=100,'SETUP_ZONE_ID_LIMIT');zoneIds[z.id]=zoneId;zoneSpecs[zoneId]={ownerId:actorId,visibility:z.visibility};zones[zoneId]=[];
        for(const c of z.cards)for(let i=0;i<c.count;i++){need(cardSerial<8192,'SETUP_CARD_LIMIT');const cardId='card-'+(++cardSerial);cards[cardId]={definitionId:c.definitionId,ownerId:actorId};zones[zoneId].push(cardId);}if(z.shuffle&&zones[zoneId].length>1)shuffles.push(zoneId);
      }
      for(const d of scope.deals)deals.push({from:zoneIds[d.from],to:zoneIds[d.to],count:d.count});return zoneIds;
    }
    const sharedZones=addScope(p.shared,'shared',null);
    seatOrder.forEach((actorId,i)=>{const picked=allocation.participants.find(x=>x.actorId===actorId).selected,profile=profiles.get(picked);need(profile&&profile.group===allocation.groupByOption[picked],'UNKNOWN_SETUP_PROFILE');accounts[actorId]=copyJson(profile.balances);assignments.push({actorId,optionId:picked,group:profile.group,zones:addScope(profile,'p'+(i+1),actorId)});});
    need(cardSerial>0,'EMPTY_SETUP_CARDS');need(resourceRules.validate(accounts),'INVALID_SETUP_ACCOUNTS');
    const board=boardRules.initial({pieces,terrainOverrides:p.shared.terrainOverrides,counterOverrides:p.shared.counterOverrides}),cardRules=createCardZones({cards:Object.keys(cards),zones:zoneSpecs});need(cardRules.validate(zones),'INVALID_SETUP_ZONES');
    const identity={planId:p.id,planVersion:p.version,assignments,sharedZones,cards};
    function build({sample,emit,firstActorId}){
      need(typeof sample==='function'&&typeof emit==='function','INVALID_SETUP_HOOKS');
      need(p.turnOrder==='consensus-first'?seatOrder.includes(firstActorId):firstActorId===undefined,'INVALID_SETUP_FIRST_PLAYER');let next=copyJson(zones);
      // Presentation policy is explicit; the generic builder never publishes a
      // raw board or infers which pieces/counters are visible. Game adapter may
      // supply a redacted board-ready event followed by visible placement deltas.
      const boardEvents=copyJson(presentBoard({board:copyJson(board),assignments:copyJson(assignments)}));
      need(Array.isArray(boardEvents)&&boardEvents.length<=8193&&boardEvents.every(e=>exact(e,'audience,kind,payload')&&['SETUP_BOARD_READY','PIECE_PLACED','CELL_COUNTER_CHANGED','TERRAIN_CHANGED'].includes(e.kind)&&obj(e.payload)),'INVALID_SETUP_PRESENTATION');
      for(const e of boardEvents)emit(e);
      // Setup slots are independent from normal turn effects. No draw results or
      // hidden deck order are emitted; only public setup counters are emitted.
      for(let i=0;i<shuffles.length;i++){const zone=shuffles[i];next=cardRules.shuffle(next,{zone,slotPrefix:'setup-shuffle-'+i,sample});if(zoneSpecs[zone].visibility!=='hidden')emit({kind:'SETUP_SHUFFLED',audience:{type:'public'},payload:{count:next[zone].length}});}
      for(const d of deals){for(let i=0;i<d.count;i++)next=cardRules.draw(next,d).zones;if(zoneSpecs[d.from].visibility!=='hidden'&&zoneSpecs[d.to].visibility!=='hidden')emit({kind:'SETUP_DEALT',audience:{type:'public'},payload:{count:d.count}});}
      let order=[...seatOrder];if(p.turnOrder==='consensus-first'||p.turnOrder==='random-first'&&order.length>1){const first=p.turnOrder==='consensus-first'?firstActorId:sample('setup-first-player',order);need(order.includes(first),'INVALID_RANDOM_RESULT');const index=order.indexOf(first);order=[...order.slice(index),...order.slice(0,index)];}
      const started=phaseRules.start(order);emit({kind:p.deferCompletion?'SETUP_BOARD_BUILT':'SETUP_COMPLETED',audience:{type:'public'},payload:{order,participants:assignments.map(a=>({actorId:a.actorId,optionId:a.optionId,group:a.group}))}});if(!p.deferCompletion)emit({kind:started.event.kind,audience:{type:'public'},payload:started.event.payload});
      return {...copyJson(identity),board:copyJson(board),zones:next,accounts:copyJson(accounts),phase:started.cycle};
    }
    function validate(world){try{return !!world&&world.planId===identity.planId&&world.planVersion===identity.planVersion&&JSON.stringify(copyJson(world.assignments))===JSON.stringify(copyJson(identity.assignments))&&JSON.stringify(copyJson(world.sharedZones))===JSON.stringify(copyJson(identity.sharedZones))&&JSON.stringify(copyJson(world.cards))===JSON.stringify(copyJson(identity.cards))&&boardRules.validate(world.board)&&cardRules.validate(world.zones)&&resourceRules.validate(world.accounts)&&Object.keys(world.accounts).length===seatOrder.length&&seatOrder.every(a=>Object.hasOwn(world.accounts,a))&&phaseRules.validate(world.phase)&&world.phase.order.length===seatOrder.length&&seatOrder.every(a=>world.phase.order.includes(a));}catch{return false;}}
    // Do not return card definitions for hidden zones. The adapter can customize
    // projection of board counters, pieces and resources explicitly elsewhere.
    function projectCards(world,viewerId){need(validate(world),'INVALID_SETUP_WORLD');const visible=cardRules.project(world.zones,viewerId);return Object.fromEntries(Object.entries(visible).map(([z,v])=>[z,{...v,...(Array.isArray(v.cards)?{cards:v.cards.map(cardId=>({id:cardId,definitionId:cards[cardId].definitionId}))}:{})}]));}
    return Object.freeze({build,validate,projectCards,cardRules});
  }
  return Object.freeze({id:p.id,version:p.version,prepare});
}

/** Program effect to execute immediately after the public finalize step. A
 * second invocation is rejected; incomplete setup can't publish a partial world. */
export function createSetupFinalizeEffect({builder,selectionKey,worldKey,seatOrder}){
  need(builder&&typeof builder.prepare==='function'&&id(selectionKey)&&id(worldKey)&&selectionKey!==worldKey&&typeof seatOrder==='function','INVALID_SETUP_EFFECT');
  return ({state,sample,emit,lock,reject})=>{
    try{need(Object.hasOwn(state,worldKey)&&state[worldKey]===null,'SETUP_ALREADY_BUILT');const prepared=builder.prepare(state[selectionKey],seatOrder(copyJson(state)));state[worldKey]=prepared.build({sample,emit});need(prepared.validate(state[worldKey]),'INVALID_SETUP_WORLD');lock('setup-complete');}
    catch(e){if(e instanceof RuleError)reject(e.code);throw e;}
  };
}
