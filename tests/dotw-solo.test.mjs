import test from 'node:test';
import assert from 'node:assert/strict';
import {companySoloDomainForSettings,dotwSoloRelease,DOTW_VERSION} from '../packages/games/dotw/company-release.node.js';
import {createDotwSoloRelease} from '../packages/games/dotw/solo-release.js';
import {companyRosterData} from '../packages/games/dotw/company-roster.js';

const me='seat-1',[A,B]=[me+'-1',me+'-2'];
const last=({upperBound})=>upperBound-1;
// A real solo game. arrange(fn) runs fn once on the authority's state just before the next
// Defender is chosen, so a test can set up the position it is about.
function game({leaders=['burren','guszper'],edition='standard',hand='1-2',random=last,arrange=null}={}){
  const cfg=companySoloDomainForSettings({hardMachineCards:0},last,edition);let next=arrange;
  cfg.definition.programs.programs['dotw-company-round-open'].push({op:'apply',handler:'test-scene'});const old=cfg.policy.handlers;
  cfg.policy.handlers=env=>{const h=old(env);return {...h,effects:{...h.effects,'test-scene':({state:s})=>{const fn=next;next=null;if(!fn)return;
    const zones=a=>s.identity.assignments.find(x=>x.actorId===a).zones,leader=a=>s.board.pieces.find(p=>p.definitionId==='organizer'&&p.ownerId===a);
    fn({s,env,leader,zones,set:(a,r,v)=>{s.accounts[a][r]=v;},
      // The whole hand becomes exactly these cards, given by card definition.
      hold:(...ids)=>{for(const a of [A,B]){const z=zones(a),all=[...s.zones[z.hand],...s.zones[z.deck],...s.zones[z.used]],mine=all.filter(c=>ids.includes(s.identity.cards[c].definitionId));s.zones={...s.zones,[z.hand]:mine,[z.deck]:all.filter(c=>!mine.includes(c)),[z.used]:[]};}},
      toCore:a=>{const f=companyRosterData().factions.find(f=>f.id===s.identity.assignments.find(x=>x.actorId===a).group);
        for(let i=s.board.pieces.filter(p=>p.definitionId==='camp'&&p.ownerId===a).length;i<6;i++){const t=env.topology.tileIds.find(t=>s.board.cells[t].terrainId===f.terrain&&!s.board.pieces.some(p=>p.definitionId==='camp'&&p.tileId===t));s.board=env.boardRules.addPiece(s.board,{id:'test-camp-'+a+'-'+i,definitionId:'camp',ownerId:a,tileId:t,data:{}});}
        for(const t of env.topology.tileIds)if(s.board.cells[t].terrainId!=='core')for(const id of ['mech','pollution'])s.board=env.boardRules.setCounter(s.board,{tileId:t,counterId:id,value:0});
        s.board=env.boardRules.relocate(s.board,{pieceId:leader(a).id,to:s.extra.dotwCompanyBoard.gateLocation}).state;}});
  }}};};
  const build=()=>createDotwSoloRelease({version:DOTW_VERSION,domainForSettings:()=>cfg}).createEngine({members:[{id:me,displayName:'Một mình'}],settings:{hardMachineCards:0},edition,randomIndex:random});
  const g=player(build());
  for(const targetId of leaders)g.send('SELECT_FACTION',{targetId});g.send('START_SETUP');
  if(hand){g.send('DEAL_SOLO_HAND',{targetId:hand});for(let i=0;i<2;i++)g.send('PLACE_INITIAL_CAMP',{targetId:g.offer('PLACE_INITIAL_CAMP').targets[0].id});}
  return {...g,build,plan:fn=>{next=fn;}};
}
function player(e){
  let seq=0;const state=()=>e.view(me).state,raw=(kind,payload={},commandId='solo-'+(++seq))=>e.dispatch(me,{actorId:me,commandId,expectedRevision:e.view(me).revision,kind,payload});
  const send=(kind,payload)=>{const r=raw(kind,payload);assert.equal(r.status,'committed',JSON.stringify({kind,payload,r}));return r;};
  const offer=kind=>state().legalActions.find(x=>x.enabled&&x.kind===kind),world=()=>state().world,flow=()=>world().extra.dotwDigitalFlow;
  const zone=(a,name)=>world().cards[(a===A?'p1-':'p2-')+name];
  const answer=()=>{let guard=0;while(state().pendingChoice&&guard++<30){const p=state().pendingChoice;send('ANSWER_CHOICE',{choiceId:p.choiceId,optionId:(p.options.find(o=>o.id==='skip')??p.options[0]).id});}};
  const settle=()=>{answer();if(offer('SKIP_REVEAL'))send('SKIP_REVEAL');answer();};
  // Play the chosen card and give up everything optional, down to the next choice of a card.
  const pass=()=>{settle();if(offer('END_ACTIONS'))send('END_ACTIONS');answer();};
  const machineCards=()=>e.history(me).filter(x=>x.kind==='DECK_CARD_REVEALED'&&x.payload.sequenceId==='machine').length;
  return {e,state,raw,send,offer,world,flow,zone,answer,settle,pass,machineCards,targets:()=>offer('SELECT_CARD').targets.map(t=>t.id)};
}
const cardsOf=(g,a)=>g.targets().filter(id=>g.zone(a,'hand').cards.some(c=>c.id===id));

test('solo setup: two factions, a blind split of three cards, both camps, no first player',()=>{
  const g=game({hand:null}),w=g.world();
  assert.deepEqual(w.roster.map(r=>r.name),['The Order','The Sect']);
  assert.equal(w.extra.dotwSetupPlacement.stage,'hand');assert.deepEqual(g.offer('DEAL_SOLO_HAND').targets.map(t=>t.id),['0-3','1-2','2-1','3-0']);
  assert.equal(g.offer('PLACE_INITIAL_CAMP'),undefined);assert.equal(g.zone(A,'hand').count,0);assert.equal(g.zone(B,'hand').count,0);assert.equal(Object.hasOwn(g.zone(A,'deck'),'cards'),false,'deck order stays hidden');
  assert.equal(g.raw('DEAL_SOLO_HAND',{targetId:'2-2'}).status,'rejected');
  g.send('DEAL_SOLO_HAND',{targetId:'2-1'});assert.equal(g.zone(A,'hand').cards.length,2);assert.equal(g.zone(B,'hand').cards.length,1);assert.equal(g.offer('DEAL_SOLO_HAND'),undefined);
  assert.equal(g.state().solo.viewerId,A);g.send('PLACE_INITIAL_CAMP',{targetId:g.offer('PLACE_INITIAL_CAMP').targets[0].id});
  assert.equal(g.state().solo.viewerId,B);g.send('PLACE_INITIAL_CAMP',{targetId:g.offer('PLACE_INITIAL_CAMP').targets[0].id});
  assert.equal(g.offer('VOTE_INITIAL_PLAYER'),undefined);assert.equal(g.world().phase.phaseId,'collect');assert.equal(g.targets().length,3,'both factions form one hand');
});
test('solo picking factions: undo a pick, never the same faction twice',()=>{
  const e=dotwSoloRelease.createEngine({members:[{id:me,displayName:'x'}],settings:{hardMachineCards:0},edition:'standard',randomIndex:last}),g=player(e);
  g.send('SELECT_FACTION',{targetId:'burren'});assert.equal(g.raw('SELECT_FACTION',{targetId:'skarwen'}).status,'rejected');
  g.send('SELECT_FACTION',{targetId:'zyrinn'});assert.ok(g.offer('START_SETUP'));g.send('CLEAR_FACTION');assert.equal(g.offer('START_SETUP'),undefined);
  g.send('CLEAR_FACTION');assert.ok(g.world().publicSelection.participants.every(p=>p.selected===null));
  assert.throws(()=>dotwSoloRelease.createEngine({members:[{id:'a',displayName:'a'},{id:'b',displayName:'b'}],settings:{hardMachineCards:0}}),/INVALID_DOTW_ROOM_SETTINGS/);
});
test('solo turns: any faction in any order, one machine card each, the other active card stays',()=>{
  const g=game({hand:'0-3'});assert.deepEqual(g.targets().filter(id=>id.startsWith('deck-top')),['deck-top-0']);
  const first=cardsOf(g,B)[0];g.send('SELECT_CARD',{targetId:first});assert.equal(g.state().solo.viewerId,B);assert.equal(g.flow().selection.participants.length,1);
  g.pass();assert.equal(g.machineCards(),1);assert.equal(g.world().phase.turnNumber,1);assert.deepEqual(g.zone(B,'active').cards.map(c=>c.id),[first]);
  const second=cardsOf(g,B)[0];g.send('SELECT_CARD',{targetId:second});g.pass();
  assert.deepEqual(g.zone(B,'active').cards.map(c=>c.id),[second],'the same faction goes again and replaces its own card');assert.ok(g.world().extra.usedCards[B].some(c=>c.id===first));assert.equal(g.machineCards(),2);
  g.send('SELECT_CARD',{targetId:'deck-top-0'});g.pass();
  assert.deepEqual(g.zone(B,'active').cards.map(c=>c.id),[second]);assert.equal(g.zone(A,'active').cards.length,1);assert.deepEqual(g.flow().revealedCards.map(r=>r.actorId).sort(),[A,B]);assert.equal(g.world().phase.round,4);assert.equal(g.machineCards(),3);
});
test('solo deck top is only a source while the hand has no card of that faction',()=>{
  const g=game({hand:'1-2'});assert.ok(g.targets().every(id=>!id.startsWith('deck-top')));
  assert.equal(g.raw('SELECT_CARD',{targetId:'deck-top-0'}).status,'rejected');
  const only=cardsOf(g,A)[0],deck=g.zone(A,'deck').count;g.send('SELECT_CARD',{targetId:only});g.pass();
  if(!cardsOf(g,A).length){assert.ok(g.targets().includes('deck-top-0'));assert.ok(g.zone(A,'deck').count<=deck);}
});
test('solo ongoing: each faction keeps its own until it plays a new card',()=>{
  const g=game({leaders:['zyrinn','guszper'],arrange:({hold})=>hold('defender-p32-home','defender-p13-home','defender-p14-home')});
  const id=def=>[...g.zone(A,'hand').cards,...g.zone(B,'hand').cards].find(c=>c.definitionId===def).id,live=()=>g.flow().passives.map(p=>p.label.split(':')[0]).sort();
  g.send('SELECT_CARD',{targetId:id('defender-p32-home')});g.pass();const evasion=live();assert.equal(evasion.length,1);assert.match(g.flow().passives[0].duration,/tới khi phe này dùng Thủ vệ mới/);
  let cards=g.machineCards();g.send('SELECT_CARD',{targetId:id('defender-p13-home')});assert.equal(live().length,2,'two ongoing abilities at most, one per faction');
  g.pass();assert.equal(g.machineCards(),cards,'Hack Attack skips the machine card of its own turn');
  g.plan(({s,zones})=>{const z=zones(A);const [top,...rest]=s.zones[z.deck];s.zones={...s.zones,[z.hand]:[...s.zones[z.hand],top],[z.deck]:rest};});
  g.send('SELECT_CARD',{targetId:id('defender-p14-home')});assert.ok(live().includes(evasion[0]));assert.equal(live().length,2);assert.ok(g.world().extra.nextMachineCard,'Punch Card Reader looks before the actions');
  cards=g.machineCards();g.pass();assert.equal(g.machineCards(),cards+1,'Hack Attack left with its card');
  g.send('SELECT_CARD',{targetId:cardsOf(g,A)[0]});g.settle();assert.ok(!live().includes(evasion[0])||g.zone(A,'active').cards[0].definitionId.startsWith('defender-p32'));assert.ok(g.world().extra.nextMachineCard,'the reader also helps the other faction');
});
test('solo death: a random card of the whole shared hand, else the top of the damaged faction\'s deck',()=>{
  const pyro='defender-p06-home';
  for(const [pick,owner] of [[0,A],[1,B]]){
    const g=game({random:({slot,upperBound})=>slot.startsWith('company-fallen')?pick:upperBound-1,arrange:({hold,set})=>{hold(pyro,'defender-p01-home','defender-p14-home');set(A,'damage',3);}});
    g.send('SELECT_CARD',{targetId:g.zone(A,'hand').cards.find(c=>c.definitionId===pyro).id});
    const fallen=g.world().cards['shared-burial'].cards;assert.equal(fallen.length,1);const moved=g.e.history(me).find(x=>x.kind==='CARD_MOVED'&&x.payload.displayDestination==='fallen');
    assert.equal(g.e.history(me).find(x=>x.kind==='CARD_RANDOM_SELECTED').payload.count,2);assert.ok([A,B].includes(moved.payload.actorId));if(pick===1)assert.notEqual(moved.payload.actorId,undefined);
    assert.equal(g.world().extra.publicResources[A].damage,0);assert.equal(g.zone(A,'hand').cards.length+g.zone(B,'hand').cards.length,1);
    game.seen=(game.seen??new Set()).add(moved.payload.actorId);
  }
  assert.deepEqual([...game.seen].sort(),[A,B],'either faction\'s card may fall');
  const g=game({arrange:({hold,set})=>{hold(pyro);set(A,'damage',3);}}),deckA=g.zone(A,'deck').count,deckB=g.zone(B,'deck').count;
  g.send('SELECT_CARD',{targetId:g.zone(A,'hand').cards[0].id});assert.equal(g.zone(A,'deck').count,deckA-1);assert.equal(g.zone(B,'deck').count,deckB);assert.equal(g.world().cards['shared-burial'].cards.length,1);
});
test('solo death: one draw decides, however many cards the shared hand holds',()=>{
  // Every draw gives another answer: asking once per card could match none of them.
  let draws=0;const pyro='defender-p06-home';
  const g=game({random:({slot,upperBound})=>slot.startsWith('company-fallen')?++draws%upperBound:upperBound-1,arrange:({hold,set})=>{hold(pyro,'defender-p01-home','defender-p02-home','defender-p14-home','defender-p13-home');set(A,'damage',3);}});
  g.send('SELECT_CARD',{targetId:g.zone(A,'hand').cards.find(c=>c.definitionId===pyro).id});
  assert.equal(draws,1);assert.equal(g.world().cards['shared-burial'].cards.length,1);assert.equal(g.zone(A,'hand').cards.length+g.zone(B,'hand').cards.length,3);
});
test('solo infiltration: the faction leaves with its hand, its ongoing card stays, the other plays on and wins',()=>{
  const g=game({leaders:['zyrinn','guszper'],arrange:({hold,toCore})=>{hold('defender-p32-home','defender-p29-home','defender-p14-home');toCore(A);}});
  const card=def=>[...g.zone(A,'hand').cards,...g.zone(B,'hand').cards].find(c=>c.definitionId===def).id,evasion=card('defender-p32-home');
  g.send('SELECT_CARD',{targetId:evasion});assert.ok(g.offer('INFILTRATE_CORE'));g.send('INFILTRATE_CORE');g.answer();
  assert.deepEqual(g.world().phase.retired,[A]);assert.equal(g.machineCards(),1,'the first to enter still resolves the machine card');assert.equal(g.zone(A,'hand').cards.length,0);assert.deepEqual(g.zone(A,'active').cards.map(c=>c.id),[evasion]);
  assert.equal(g.flow().passives.length,1);assert.equal(g.state().solo.viewerId,B);assert.ok(g.targets().every(id=>!g.zone(A,'hand').cards.some(c=>c.id===id)&&id!=='deck-top-0'));
  g.plan(({toCore})=>toCore(B));g.send('SELECT_CARD',{targetId:card('defender-p14-home')});g.pass();
  assert.equal(g.flow().passives.length,2,'an ability of the faction in the Core lasts to the end of the game');g.send('SELECT_CARD',{targetId:g.targets()[0]});g.settle();
  const cards=g.machineCards();g.send('INFILTRATE_CORE');assert.equal(g.state().terminal,true);assert.equal(g.world().phase.outcome,'all-in-core');assert.equal(g.machineCards(),cards);
});
test('solo undo, retries and reload: one seat, whichever faction is acting',()=>{
  const g=game({hand:'1-2'}),id='pick-1',targetId=cardsOf(g,B)[0],command={actorId:me,commandId:id,expectedRevision:g.e.view(me).revision,kind:'SELECT_CARD',payload:{targetId}};
  const receipt=g.e.dispatch(me,command);assert.equal(receipt.status,'committed');assert.equal(g.state().canUndo,false,'a chosen card is final');
  assert.deepEqual(g.e.dispatch(me,command),receipt);g.answer();if(g.offer('SKIP_REVEAL'))g.send('SKIP_REVEAL');g.answer();
  const before=JSON.stringify(g.world().board),move=g.offer('MOVE');g.send('MOVE',{targetId:move.targets[0].id});assert.notEqual(JSON.stringify(g.world().board),before);assert.equal(g.state().canUndo,true);g.send('UNDO');assert.equal(JSON.stringify(g.world().board),before);
  const again=g.build();again.restore(structuredClone(g.e.checkpoint()));assert.deepEqual(again.view(me),g.e.view(me));assert.deepEqual(again.dispatch(me,command),receipt,'a retry after a reload still finds its faction');assert.deepEqual(again.history(me),g.e.history(me));
  assert.throws(()=>g.e.view(A));assert.equal(g.e.dispatch(A,{...command,actorId:A,commandId:'x'}).status==='committed',false);
});
test('solo Critter Moon: the acting faction uses its own critter; a borrowed ability stays with the borrower\'s card',()=>{
  const g=game({edition:'critter-moon',leaders:['darxa','guszper'],arrange:({s,env,hold,set})=>{hold('defender-cm38-home','defender-p14-home','defender-p11-home');set(A,'critter',1);set(B,'critter',1);const t=env.topology.tileIds.find(t=>s.board.cells[t].terrainId!=='core');for(const id of ['mech','pollution'])s.board=env.boardRules.setCounter(s.board,{tileId:t,counterId:id,value:1});}});
  const card=def=>[...g.zone(A,'hand').cards,...g.zone(B,'hand').cards].find(c=>c.definitionId===def).id;
  assert.equal(g.offer('USE_CRITTER'),undefined,'not before a card is chosen');g.send('SELECT_CARD',{targetId:card('defender-p14-home')});g.settle();
  assert.equal(g.offer('SKIP_REVEAL_ACTIONS'),undefined);assert.equal(g.world().phase.phaseId,'act','an unused critter never holds up the turn');g.send('USE_CRITTER');assert.equal(g.state().pendingChoice.ownerId,B);g.answer();
  assert.equal(g.world().extra.publicResources[B].critter,0);assert.equal(g.world().extra.publicResources[A].critter,1);g.send('END_ACTIONS');g.answer();
  g.send('SELECT_CARD',{targetId:card('defender-cm38-home')});g.send('USE_REVEAL');g.answer();assert.equal(g.world().extra.dotwReflection.actorId,A);assert.equal(g.flow().passives.length,2,'both factions now have the ability');
  g.settle();g.send('END_ACTIONS');g.answer();g.send('SELECT_CARD',{targetId:card('defender-p11-home')});assert.equal(g.world().extra.dotwReflection?.actorId,A,'the lender\'s new card changes nothing');assert.equal(g.flow().passives.length,1);
});
