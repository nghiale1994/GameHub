import assert from 'node:assert/strict';
import {companyDomainForSettings} from '../packages/games/dotw/company-release.node.js';
import {createDotwMultiplayerAuthority} from '../packages/games/dotw/multiplayer-authority.js';
import {companyRosterData} from '../packages/games/dotw/company-roster.js';

const data=companyRosterData('critter-moon');
// A real two- to four-seat game whose first round opens on a board arranged for one card of player a,
// and, when named, one card of player b.
export function scene(abilityId,arrange=()=>{},{n=2,face=0,other=null,skip=true}={}){
  const card=data.cards.find(c=>c.abilityId===abilityId),cfg=companyDomainForSettings({hardMachineCards:0},({upperBound})=>upperBound-1,'critter-moon'),actors=['a','b','c','d'].slice(0,n),lent=other&&data.cards.find(c=>c.abilityId===other&&c.factionId!==card.factionId);let cardId,lentId,scenery;
  cfg.definition.programs.programs['dotw-company-round-open'].push({op:'apply',handler:'test-scene'});const old=cfg.policy.handlers;
  cfg.policy.handlers=env=>{const h=old(env);return {...h,effects:{...h.effects,'test-scene':({state:s})=>{
    if(cardId)return;
    const tiles=env.topology.tileIds.filter(t=>s.board.cells[t].terrainId!=='core'),leader=a=>s.board.pieces.find(p=>p.definitionId==='organizer'&&p.ownerId===a),camp=a=>s.board.pieces.find(p=>p.definitionId==='camp'&&p.ownerId===a);
    const put=(id,t,value)=>{s.board=env.boardRules.setCounter(s.board,{tileId:t,counterId:id,value});},near=t=>env.topology.neighbors(t).map(e=>e.to).filter(x=>tiles.includes(x));
    const go=(a,t)=>{if(leader(a).tileId!==t)s.board=env.boardRules.relocate(s.board,{pieceId:leader(a).id,to:t}).state;},set=(a,resourceId,value)=>{s.accounts[a][resourceId]=value;};
    for(const t of tiles){put('mech',t,0);put('pollution',t,0);}
    const free=(terrain,ok=()=>true)=>tiles.find(t=>s.board.cells[t].terrainId===terrain&&!s.board.pieces.some(p=>p.tileId===t)&&ok(t));
    scenery=arrange({s,tiles,put,near,go,set,free,leader,camp,walls:s.edgeMarkers.filter(m=>m.definitionId==='wall'),env})??{};
    const deal=(a,wanted)=>{const zones=s.identity.assignments.find(x=>x.actorId===a).zones,deck=s.zones[zones.deck],hand=s.zones[zones.hand],at=[...deck,...hand].find(x=>s.identity.cards[x].definitionId===wanted.id);
      if(!hand.includes(at)){const out=hand[0];s.zones={...s.zones,[zones.deck]:deck.map(x=>x===at?out:x),[zones.hand]:hand.map(x=>x===out?at:x)};}return at;};
    cardId=deal('a',card);if(lent)lentId=deal('b',lent);
  }}};};
  const e=createDotwMultiplayerAuthority(cfg).createEngine({members:actors.map(id=>({id,displayName:id})),settings:{hardMachineCards:0},randomIndex:({upperBound,slot})=>slot?.includes('damage-die')?(Array.isArray(face)?face[Number(slot.split('-').at(-1))]:face):upperBound-1});let seq=0;
  const send=(a,kind,payload={})=>{const r=e.dispatch(a,{actorId:a,commandId:'m'+(++seq),expectedRevision:e.view(a).revision,kind,payload});assert.equal(r.status,'committed',JSON.stringify({a,kind,payload,r}));},state=(a='a')=>e.view(a).state,offer=(a,kind)=>state(a).legalActions.find(x=>x.enabled&&x.kind===kind);
  const leaderOf=c=>c.group==='core'?data.factions.find(f=>f.id===c.factionId).leaders[0].id:c.group,rest=data.factions.filter(f=>f.id!==card.factionId).sort((x,y)=>(y.id===lent?.factionId)-(x.id===lent?.factionId));actors.forEach((a,i)=>send(a,'SELECT_FACTION',{targetId:!i?leaderOf(card):i===1&&lent?leaderOf(lent):rest[i-1].leaders[0].id}));send('a','START_SETUP');
  for(const a of actors)send(a,'PLACE_INITIAL_CAMP',{targetId:offer(a,'PLACE_INITIAL_CAMP').targets[0].id});for(const a of actors)send(a,'VOTE_INITIAL_PLAYER',{targetId:'a'});
  send('a','SELECT_CARD',{targetId:cardId});for(const a of actors.slice(1))send(a,'SELECT_CARD',{targetId:a==='b'&&lent?lentId:offer(a,'SELECT_CARD').targets[0].id});
  if(skip)for(const a of actors.slice(1))if(offer(a,'SKIP_REVEAL'))send(a,'SKIP_REVEAL');
  const own=(a='a')=>state().world.extra.publicResources[a],tile=t=>state().world.board.tiles.find(x=>x.id===t).counters,at=a=>state().world.board.pieces.find(p=>p.definitionId==='organizer'&&p.ownerId===a).tileId;
  const answer=id=>{const p=state().pendingChoice;assert.ok(p,'a choice is open');send(p.ownerId,'ANSWER_CHOICE',{choiceId:p.choiceId,optionId:id});};
  return {e,card,send,state,offer,own,tile,at,answer,actors,scenery,asked:!!offer('a','USE_REVEAL'),ids:()=>state().pendingChoice?.options.map(o=>o.id)??[],skipped:()=>e.history('b').filter(x=>x.kind==='DOTW_REVEAL_SKIPPED'&&x.payload.actorId==='a')};
}
