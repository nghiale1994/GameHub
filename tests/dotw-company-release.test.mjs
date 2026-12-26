import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {dotwRelease,companyDomainForSettings} from '../packages/games/dotw/company-release.node.js';
import {companyMachineRecipe,companyMachineCatalog} from '../packages/games/dotw/company-machine.js';
import {companyBoardGeometry,deriveCompanyBoard,companyBoardSupply,companyGeometryEdgeId,companyLocationId} from '../packages/games/dotw/company-board-setup.js';
import {planCompanyEngineBeat,companyPollutionRays,companyMechDestinations,companyEnclosures} from '../packages/games/dotw/company-machine-geometry.js';
import {createReferenceRandomIndex} from '../packages/engine/reference-rng.node.js';
import {createProductRoomService} from '../server/game-releases.mjs';
import {createPreviewServer} from '../scripts/serve.mjs';
import {createRoomClient} from '../src/hub/room-client.js';
import {createDotwMultiplayerAuthority} from '../packages/games/dotw/multiplayer-authority.js';
import {companyRosterData} from '../packages/games/dotw/company-roster.js';
import {describeDotw} from '../src/games/dotw/0.1.0/entry.js';
import {createDotwViewBindings,dotwLossText} from '../src/games/dotw/0.1.0/view-bindings.js';
import {dotwHistory} from '../src/games/dotw/0.1.0/history.js';

const seed=s=>createReferenceRandomIndex(s.repeat(64).slice(0,64)),leaderIds=['burren','guszper','neztor','zyrinn'];
const sum=(xs)=>xs.reduce((n,x)=>n+x,0);
const world=(e,a='a')=>e.view(a).state.world;
function sender(e){let seq=0;return (a,kind,payload={})=>{const r=e.dispatch(a,{actorId:a,commandId:'release-'+(++seq),expectedRevision:e.view(a).revision,kind,payload});assert.equal(r.status,'committed',JSON.stringify({a,kind,payload,r}));return r;};}
function prepare(e,actors,send){actors.forEach((a,i)=>send(a,'SELECT_FACTION',{targetId:leaderIds[i]}));send(actors[0],'START_SETUP');for(const a of [...actors].reverse()){const p=e.view(a).state.legalActions.find(x=>x.kind==='PLACE_INITIAL_CAMP');assert.ok(p.enabled);send(a,p.kind,{targetId:p.targets[0].id});}actors.forEach(a=>send(a,'VOTE_INITIAL_PLAYER',{targetId:actors[0]}));}
function step(e,actors,send){
  const v=e.view(actors[0]).state,w=v.world;if(v.terminal)return false;
  if(v.pendingChoice){const a=v.pendingChoice.ownerId,p=e.view(a).state.pendingChoice,other=actors.find(b=>b!==a);assert.equal(Object.hasOwn(e.view(other).state.pendingChoice,'options'),false);
    if(p.options[0])send(a,'ANSWER_CHOICE',{choiceId:p.choiceId,optionId:(p.options.find(o=>o.id==='skip')??p.options[0]).id});else assert.fail('empty pending choice');return true;}
  const choosing=actors.find(a=>e.view(a).state.legalActions.some(x=>x.enabled&&x.kind==='SELECT_CARD'));if(choosing){const p=e.view(choosing).state.legalActions.find(x=>x.kind==='SELECT_CARD');send(choosing,'SELECT_CARD',{targetId:p.targets[0].id});return true;}
  const late=actors.find(a=>e.view(a).state.legalActions.some(x=>x.enabled&&x.kind==='SKIP_REVEAL'));if(late){send(late,'SKIP_REVEAL');return true;}
  const a=w.phase.active;assert.ok(e.view(a).state.legalActions.some(x=>x.enabled&&x.kind==='END_ACTIONS'),'real phase has an actionable turn');send(a,'END_ACTIONS');return true;
}
function verifyWorld(e,actors){
  const w=world(e),m=w.extra.dotwCompanyBoard;if(!m)return;
  assert.equal(w.board.tiles.length,37);assert.equal(w.board.edgeMarkers.filter(x=>x.definitionId==='engine').length,2);
  assert.ok(w.board.tiles.every(t=>t.counters.pollution<=3));assert.ok(m.toxicTrack>=0&&m.toxicTrack<=6);
  assert.equal(sum(w.board.tiles.map(t=>t.counters.pollution))+m.toxicTrack+m.reservedPollution+m.supply.pollution,30);
  assert.equal(sum(w.board.tiles.map(t=>t.counters.mech))+m.supply.mech+(m.coreRestored?1:0),20);
  assert.equal(w.board.edgeMarkers.filter(x=>x.definitionId==='wall').length+m.supply.wall,34);
  assert.equal(w.board.pieces.filter(x=>x.definitionId==='factory').length+m.supply.factory,3);
  assert.equal(w.board.pieces.filter(x=>x.definitionId==='furnace').length,m.coreRestored?0:1);
  assert.equal(sum(['machine-deck','machine-active','machine-child','machine-discard'].map(k=>w.cards['shared-'+k].count)),7);
  assert.equal(sum(['factory-deck','factory-active','factory-discard'].map(k=>w.cards['shared-'+k].count)),12);
  for(let i=0;i<actors.length;i++){
    const view=world(e,actors[i]);assert.deepEqual(view.board,w.board);
    for(let j=0;j<actors.length;j++){const p='p'+(j+1)+'-';assert.equal(Object.hasOwn(view.cards[p+'hand'],'cards'),i===j);assert.equal(Object.hasOwn(view.cards[p+'deck'],'cards'),false);}
    assert.equal(Object.hasOwn(view.cards['shared-machine-deck'],'cards'),false);assert.equal(Object.hasOwn(view.cards['shared-factory-deck'],'cards'),false);
  }
}
test('every exact difficulty 0–7 preserves 1/2/2/2 composition and does not duplicate cards',()=>{
  const map=new Map(companyMachineCatalog().machines.map(c=>[c.id,c]));
  for(let n=0;n<=7;n++){const deck=companyMachineRecipe(n,seed('a')),defs=deck.map(id=>map.get(id));assert.equal(new Set(deck).size,7);assert.equal(defs.filter(d=>d.hard).length,n);assert.deepEqual(Object.fromEntries(['reboot','pollution','mechs','construction'].map(k=>[k,defs.filter(d=>d.type===k).length])),{reboot:1,pollution:2,mechs:2,construction:2});}
});
test('actual 6 gate geometries: simultaneous planning is independent of engine marker array order; 222 rays and deploy points',()=>{
  const g=companyBoardGeometry(),tiles=Object.fromEntries(g.slots.map((s,i)=>[s.id,g.tiles[i].id]));
  for(let d=0;d<6;d++){const x=deriveCompanyBoard(tiles,d);for(const machineDirection of ['LEFT','RIGHT']){const s={edgeMarkers:x.markers,extra:{dotwCompanyBoard:{...x.meta,machineDirection}}};const first=planCompanyEngineBeat(s);assert.deepEqual(first,planCompanyEngineBeat({...s,edgeMarkers:[...s.edgeMarkers].reverse()}));assert.equal(companyMechDestinations(s).length,2);}}
  const x=deriveCompanyBoard(tiles,0);for(const id of Object.keys(x.terrainOverrides)){const rays=companyPollutionRays(id);assert.equal(rays.length,6);for(const ray of rays){assert.equal(new Set(ray).size,ray.length);assert.ok(ray.length<=6);}}
});
test('actual design reroute vectors: collision, equal-distance clockwise priority, occupied target, cycle and dead-end',async()=>{
  const vectors=JSON.parse(await readFile(new URL('fixtures/dotw-machine-beats.json',import.meta.url),'utf8')).rows,g=companyBoardGeometry(),vid=new Map(g.vertices.map((v,i)=>[v.id,'vertex-'+(i+1)]));
  for(const row of vectors){const state={edgeMarkers:[...row.wallsBefore.map((edge,i)=>({id:'wall-'+(i+1),definitionId:'wall',edgeId:companyGeometryEdgeId(edge),ownerId:null,data:{breachedBy:null}})),...row.enginesBefore.map(([edge,head],i)=>({id:'engine-'+(i+1),definitionId:'engine',edgeId:companyGeometryEdgeId(edge),ownerId:null,data:{headVertexId:vid.get(head)}}))],extra:{dotwCompanyBoard:{machineDirection:row.direction,gateDirection:row.gateDirection}}};
    const actual=planCompanyEngineBeat(state),expected=row.plans.every(Boolean)?row.plans.map(([edge,head])=>[companyGeometryEdgeId(edge),vid.get(head)]):null;
    assert.deepEqual(actual?.map(m=>[m.edgeId,m.data.headVertexId])??null,expected,row.scenario);
  }
});
for(const [n,hard,s] of [[2,7,'1'],[3,3,'3'],[4,0,'5']])test('production DOTW '+n+' seats: actual setup → machine/factory chain → terminal, conservation and projection',()=>{
  const actors=['a','b','c','d'].slice(0,n),e=dotwRelease.createEngine({members:actors.map(id=>({id,displayName:id})),settings:{hardMachineCards:hard},randomIndex:seed(s)}),send=sender(e);
  prepare(e,actors,send);for(let i=0;i<150&&!e.view('a').state.terminal;i++){step(e,actors,send);verifyWorld(e,actors);}
  assert.equal(e.view('a').state.terminal,true);assert.equal(world(e).phase.outcome,'supply-shortage');
  const h=e.history('a');assert.ok(h.some(x=>x.kind==='DECK_CARD_REVEALED'&&x.payload.sequenceId==='factory'));assert.ok(h.some(x=>x.kind==='DOTW_ENGINE_BEAT'));assert.ok(h.some(x=>x.kind==='DOTW_MACHINE_LOSS'));
  // The group is told which limit was passed and by how much: in the notice, in the ending and in the log.
  const {resource,required,available}=h.find(x=>x.kind==='DOTW_MACHINE_LOSS').payload,[word,max]={mech:['cơ giáp',20],pollution:['ô nhiễm',30],wall:['tường',34],factory:['nhà máy',3]}[resource],said='Đã vượt quá giới hạn '+word+' cho phép: '+(max-available+required)+'/'+max+'.';
  assert.ok(required>available);assert.deepEqual(world(e).extra.machineLoss,{resource,required,available});assert.equal(dotwLossText('supply-shortage',{resource,required,available}),said);
  assert.ok(JSON.stringify(describeDotw(e.view('a').state,'a')).includes(said));assert.ok(dotwHistory(h,e.view('a').state).entries.some(x=>[x.text,...x.details].join(' ').includes(said)));
  if(hard===7)assert.ok(h.some(x=>x.kind==='DECK_CARD_REVEALED'&&x.payload.sequenceId==='machine-child'));
  if(n===4)assert.ok(h.some(x=>x.kind==='DOTW_SURVEILLANCE_EXHAUSTED'));
  assert.equal(world(e).board.pieces.filter(p=>p.definitionId==='furnace').length,1);
});
for(const edition of ['standard','critter-moon'])test('production terminal victory fixture ('+edition+'): last infiltration stops real deck draw; first infiltration resolves a real machine card',()=>{
  const cfg=companyDomainForSettings({hardMachineCards:0},({upperBound})=>upperBound-1,edition);
  const program=cfg.definition.programs.programs[cfg.bindings.beforeActionProgram];program.push({op:'apply',handler:'test-win-position'});
  const old=cfg.policy.handlers;cfg.policy.handlers=env=>{const h=old(env);return {...h,effects:{...h.effects,'test-win-position':({state:s})=>{
    const a=s.phase.active,f=companyRosterData().factions.find(f=>f.id===s.identity.assignments.find(x=>x.actorId===a).group),p=s.board.pieces.find(p=>p.definitionId==='organizer'&&p.ownerId===a);
    const current=s.board.pieces.filter(p=>p.definitionId==='camp'&&p.ownerId===a).length;
    for(let i=current;i<6;i++){const t=env.topology.tileIds.find(t=>s.board.cells[t].terrainId===f.terrain&&!s.board.pieces.some(p=>p.definitionId==='camp'&&p.tileId===t));s.board=env.boardRules.addPiece(s.board,{id:'test-win-camp-'+a+'-'+i,definitionId:'camp',ownerId:a,tileId:t,data:{}});}
    s.board=env.boardRules.relocate(s.board,{pieceId:p.id,to:s.extra.dotwCompanyBoard.gateLocation}).state;
  }}};};
  const actors=['a','b'],e=createDotwMultiplayerAuthority(cfg).createEngine({members:actors.map(id=>({id,displayName:id})),settings:{hardMachineCards:0},randomIndex:({upperBound,slot})=>slot.startsWith('dotw-damage-die-')?0:upperBound-1}),send=sender(e);
  prepare(e,actors,send);for(let i=0;i<30&&!actors.some(a=>e.view(a).state.legalActions.some(x=>x.kind==='INFILTRATE_CORE'&&x.enabled));i++)step(e,actors,send);
  let a=world(e).phase.active;const wasFirst=world(e).phase.order[0],entry=e.view(a).state.legalActions.find(x=>x.kind==='INFILTRATE_CORE');
  assert.equal(entry.undo,'lock');assert.match(entry.description,/không thể quay lại sau khi chốt/);assert.doesNotMatch(entry.description,/nếu quay lại/);
  send(a,'INFILTRATE_CORE');assert.ok(actors.every(x=>e.view(x).state.canUndo===false));assert.equal(world(e).phase.retired.length,1);assert.equal(world(e).phase.order[0],wasFirst===a?actors.find(x=>x!==a):wasFirst);
  while(e.view('a').state.pendingChoice)step(e,actors,send);
  const before=e.history('a').filter(x=>x.kind==='DECK_CARD_REVEALED'&&x.payload.sequenceId==='machine').length;assert.equal(before,1);
  a=world(e).phase.active;send(a,'INFILTRATE_CORE');assert.equal(e.view('a').state.terminal,true);assert.equal(world(e).phase.outcome,'all-in-core');
  assert.equal(e.history('a').filter(x=>x.kind==='DECK_CARD_REVEALED'&&x.payload.sequenceId==='machine').length,before);verifyWorld(e,actors);
});
test('registered product room HTTP: authentic two-seat setup, private hand, real release view, duplicate receipt and reconnect, real machine turn',async t=>{
  const server=createPreviewServer({roomService:await createProductRoomService()});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>{server.close(r);server.closeAllConnections();}));
  const base=new URL('http://127.0.0.1:'+server.address().port+'/'),clients=[0,1].map(()=>createRoomClient({baseUrl:new URL('api/',base)}));
  const host=await clients[0].create({gameId:'dotw',modeId:'multiplayer',capacity:2,displayName:'Host',settings:{hardMachineCards:7}});
  const guest=await clients[1].join({roomId:host.receipt.roomId,inviteSecret:host.inviteSecret,displayName:'Guest'}),seats=[host,guest],ids=seats.map(r=>r.receipt.sessionId);
  const auth=i=>({roomId:host.receipt.roomId,seatToken:seats[i].seatToken});assert.equal(host.receipt.gameVersion,'0.1.0');await clients[0].start(auth(0));
  let serial=0;const read=async i=>(await clients[i].game(auth(i))).view;
  async function send(i,kind,payload={}){const command={commandId:'integration-'+(++serial),expectedRevision:(await read(i)).revision,kind,payload};const r=await clients[i].command({...auth(i),command});assert.equal(r.receipt.status,'committed',JSON.stringify(r.receipt));return {r,command};}
  await send(0,'SELECT_FACTION',{targetId:'burren'});await send(1,'SELECT_FACTION',{targetId:'guszper'});await send(0,'START_SETUP');
  for(let i=0;i<2;i++)assert.ok((await read(i)).state.legalActions.find(a=>a.kind==='PLACE_INITIAL_CAMP')?.enabled);
  for(const i of [1,0]){const p=(await read(i)).state.legalActions.find(a=>a.kind==='PLACE_INITIAL_CAMP');await send(i,p.kind,{targetId:p.targets[0].id});}
  for(const i of [0,1])await send(i,'VOTE_INITIAL_PLAYER',{targetId:ids[0]});
  const pack=JSON.parse(await readFile(new URL('../src/games/dotw/0.1.0/asset-pack.json',import.meta.url),'utf8'));
  const binding=createDotwViewBindings(pack,new URL('games/dotw/0.1.0/',base),describeDotw);for(let i=0;i<2;i++){const s=(await read(i)).state,v=binding.describe(s,ids[i]);assert.equal(v.board.tiles.length,37);assert.equal(v.hand.cards.length,3);assert.equal(v.roster[i].library.tabs[0].label,'Tay bài');assert.equal(v.roster[1-i].library.tabs[0].label,'Đang hoạt động');assert.equal(v.roster[1-i].library.tabs[0].cards.length,0);assert.equal(v.roster[1-i].library.tabs[1].cards.length,12);}
  const choose=(await read(0)).state.legalActions.find(a=>a.kind==='SELECT_CARD');const {command}=await send(0,'SELECT_CARD',{targetId:choose.targets[0].id});
  const replay=await clients[0].command({...auth(0),command});assert.equal(replay.receipt.status,'committed');
  assert.equal((await read(1)).state.world.extra.dotwDigitalFlow.selection.participants.find(p=>p.actorId===ids[0]).selected,undefined);
  await send(1,'SELECT_CARD',{targetId:(await read(1)).state.legalActions.find(a=>a.kind==='SELECT_CARD').targets[0].id});
  for(let i=0;i<20;i++){const s=(await read(0)).state;if(s.pendingChoice){const j=ids.indexOf(s.pendingChoice.ownerId),p=(await read(j)).state.pendingChoice;await send(j,'ANSWER_CHOICE',{choiceId:p.choiceId,optionId:(p.options.find(o=>o.id==='skip')??p.options[0]).id});}else if(s.world.phase.phaseId==='reveal'){for(const j of [0,1])if((await read(j)).state.legalActions.some(a=>a.enabled&&a.kind==='SKIP_REVEAL')){await send(j,'SKIP_REVEAL');break;}}else if(s.world.phase.phaseId==='act'){const j=ids.indexOf(s.world.phase.active);await send(j,'END_ACTIONS');break;}else assert.fail('unexpected phase');}
  const final=await read(0);assert.ok(final.state.world.cards['shared-machine-deck'].count<7);assert.deepEqual(final.state.world.board,(await read(1)).state.world.board);
  // A new HTTP client holding the existing seat token reads the same committed revision.
  const reconnect=createRoomClient({baseUrl:new URL('api/',base)});assert.equal((await reconnect.game(auth(0))).view.revision,final.revision);
  assert.equal((await fetch(new URL('games/dotw/0.1.0/entry.js',base))).status,200);
});



test('real Construction batch: order selection is locked, Furnace moves #8 then #3 and returns to #8; no new draw on invalid option',()=>{
  const g=companyBoardGeometry(),edges=new Map(g.edges.map(e=>[e.id,e])),cfg=companyDomainForSettings({hardMachineCards:0},({upperBound})=>upperBound-1);
  const program=cfg.definition.programs.programs[cfg.bindings.beforeActionProgram];program.push({op:'apply',handler:'test-two-enclosures'});
  const old=cfg.policy.handlers;cfg.policy.handlers=env=>{const h=old(env);return {...h,effects:{...h.effects,'test-two-enclosures':({state:s})=>{
    if(s.phase.round!==1||s.phase.active!=='a')return;
    const candidates=g.cells.filter(c=>c.id!=='core'&&c.neighbors.filter(Boolean).length===3);
    let chosen=null;
    // Find an actual two-enclosure snapshot with successful construction beats.
    for(let i=0;i<candidates.length&&!chosen;i++)for(let j=i+1;j<candidates.length&&!chosen;j++){
      const ids=[...new Set([candidates[i],candidates[j]].flatMap(c=>c.edges.filter(id=>edges.get(id).kind==='LOCATION').map(companyGeometryEdgeId)))];
      if(ids.some(id=>s.edgeMarkers.some(m=>m.edgeId===id&&m.definitionId!=='wall')))continue;
      const add=ids.filter(id=>!s.edgeMarkers.some(m=>m.edgeId===id)).map((edgeId,i)=>({id:'wall-'+(5+i),definitionId:'wall',edgeId,ownerId:null,data:{breachedBy:null}}));
      let probe={...s,edgeMarkers:[...s.edgeMarkers,...add]};
      for(let k=0;k<2;k++){const moves=planCompanyEngineBeat(probe);if(!moves){probe=null;break;}const eng=probe.edgeMarkers.filter(m=>m.definitionId==='engine'),last=probe.edgeMarkers.filter(m=>m.definitionId==='wall').length;probe={...probe,edgeMarkers:[...probe.edgeMarkers.filter(m=>m.definitionId!=='engine'),...eng.map((m,i)=>({id:'wall-'+(last+i+1),definitionId:'wall',edgeId:m.edgeId,ownerId:null,data:{breachedBy:null}})),...moves]};}
      if(probe&&companyEnclosures(probe).length===2)chosen=add;
    }
    assert.ok(chosen,'actual geometry must provide a two-factory fixture');s.edgeMarkers=env.edgeRules.initial([...s.edgeMarkers,...chosen]);
    const prioritize=(zone,defs)=>{const ids=s.zones[zone],first=defs.map(def=>ids.find(id=>s.identity.cards[id].definitionId===def));assert.ok(first.every(Boolean));s.zones[zone]=[...first,...ids.filter(id=>!first.includes(id))];};
    prioritize(s.identity.sharedZones['machine-deck'],['machine-6-base']);prioritize(s.identity.sharedZones['factory-deck'],['factory-8','factory-3']);
  }}};};
  const actors=['a','b'],e=createDotwMultiplayerAuthority(cfg).createEngine({members:actors.map(id=>({id,displayName:id})),settings:{hardMachineCards:0},randomIndex:({upperBound})=>upperBound-1}),send=sender(e);
  prepare(e,actors,send);
  for(let i=0;i<30&&world(e).phase?.phaseId!=='act';i++)step(e,actors,send);
  assert.equal(world(e).phase.active,'a');send('a','END_ACTIONS');
  const order=e.view('a').state.pendingChoice;assert.equal(order.ownerId,'a');assert.equal(order.options.length,2);assert.equal(order.undo,'lock');
  assert.equal(world(e).cards['shared-factory-deck'].count,12);
  const first=order.options[0].id,second=order.options[1].id;
  const reject=e.dispatch('a',{actorId:'a',commandId:'bad-order-target',expectedRevision:e.view('a').revision,kind:'ANSWER_CHOICE',payload:{choiceId:order.choiceId,optionId:'core'}});assert.equal(reject.status,'rejected');assert.equal(world(e).cards['shared-factory-deck'].count,12);
  send('a','ANSWER_CHOICE',{choiceId:order.choiceId,optionId:first});
  assert.equal(world(e).board.pieces.find(p=>p.definitionId==='furnace').tileId,first);
  const history=()=>e.history('a').filter(x=>x.kind==='DECK_CARD_REVEALED'&&x.payload.sequenceId==='factory').map(e=>e.payload.card.definitionId);
  assert.deepEqual(history(),['factory-8']);
  for(let i=0;i<20&&world(e).phase.phaseId==='auto'&&!e.view('a').state.terminal;i++){const p=e.view('a').state.pendingChoice;assert.ok(p);if(history().length===2)assert.equal(world(e).board.pieces.find(p=>p.definitionId==='furnace').tileId,second);step(e,actors,send);}
  assert.deepEqual(history(),['factory-8','factory-3']);assert.equal(world(e).board.pieces.find(p=>p.definitionId==='furnace').tileId,first);assert.equal(world(e).cards['shared-factory-discard'].count,2);assert.equal(world(e).board.pieces.filter(p=>p.definitionId==='factory').length,2);verifyWorld(e,actors);
});

test('simultaneous camps: all four seats can confirm independently; public progress, stale/invalid rejection and consensus gate',()=>{
  const actors=['a','b','c','d'],e=dotwRelease.createEngine({members:actors.map(id=>({id,displayName:id})),settings:{hardMachineCards:0},randomIndex:({upperBound})=>upperBound-1}),send=sender(e);
  const status=a=>world(e,a).extra.dotwSetupPlacement;
  const offer=(a,k)=>e.view(a).state.legalActions.find(x=>x.kind===k&&x.enabled);
  let serial=0;
  const reject=(a,kind,payload,revision=e.view(a).revision)=>assert.equal(e.dispatch(a,{actorId:a,kind,payload,expectedRevision:revision,commandId:'reject-camp-'+(++serial)}).status,'rejected');
  actors.forEach((a,i)=>send(a,'SELECT_FACTION',{targetId:leaderIds[i]}));send('a','START_SETUP');
  assert.equal(status('a').stage,'camp');for(const a of actors){assert.ok(offer(a,'PLACE_INITIAL_CAMP'));assert.equal(offer(a,'VOTE_INITIAL_PLAYER'),undefined);assert.equal(offer(a,'SELECT_CARD'),undefined);}
  reject('a','VOTE_INITIAL_PLAYER',{targetId:'d'});reject('a','PLACE_INITIAL_CAMP',{targetId:'core'});
  const rev=e.view('a').revision,ownTarget=offer('a','PLACE_INITIAL_CAMP').targets[0].id;
  for(const a of ['c','d','b','a']){
    const target=offer(a,'PLACE_INITIAL_CAMP').targets[0].id;
    if(a==='a')reject(a,'PLACE_INITIAL_CAMP',{targetId:ownTarget},rev);
    send(a,'PLACE_INITIAL_CAMP',{targetId:target});
    const placed=world(e).board.pieces.filter(p=>p.ownerId===a&&['camp','organizer'].includes(p.definitionId));assert.equal(placed.length,2);assert.ok(placed.every(p=>p.tileId===target));
    for(const b of actors){assert.deepEqual(status(b),status('a'));assert.equal(status(b).participants.find(p=>p.actorId===a).status,'confirmed');}
    reject(a,'PLACE_INITIAL_CAMP',{targetId:target});
    if(a!=='a'){assert.equal(status('a').stage,'camp');assert.equal(offer('a','VOTE_INITIAL_PLAYER'),undefined);assert.ok(offer('a','PLACE_INITIAL_CAMP'));}
  }
  assert.equal(status('a').stage,'first-player');for(const a of actors){assert.ok(offer(a,'VOTE_INITIAL_PLAYER'));assert.equal(offer(a,'SELECT_CARD'),undefined);}
  for(const a of actors)send(a,'VOTE_INITIAL_PLAYER',{targetId:'d'});
  assert.deepEqual(world(e).phase.order,['d','a','b','c']);assert.equal(status('a'),null);for(const a of actors)assert.ok(offer(a,'SELECT_CARD'));
});
test('rewild reward and wall targets use player-facing names, never internal IDs',()=>{
  const cfg=companyDomainForSettings({hardMachineCards:0},({upperBound})=>upperBound-1);
  cfg.definition.programs.programs[cfg.bindings.beforeActionProgram].push({op:'apply',handler:'test-factory-and-walls'});
  const old=cfg.policy.handlers;let expected=[];cfg.policy.handlers=env=>{const h=old(env);return {...h,effects:{...h.effects,'test-factory-and-walls':({state:s})=>{
    const a=s.phase.active,p=s.board.pieces.find(p=>p.definitionId==='organizer'&&p.ownerId===a);
    if(!s.board.pieces.some(x=>x.id==='test-factory'))s.board=env.boardRules.addPiece(s.board,{id:'test-factory',definitionId:'factory',ownerId:null,tileId:p.tileId,data:{}});
    const edges=env.topology.neighbors(p.tileId),names=[[1,0,'đông'],[0,1,'đông nam'],[-1,1,'tây nam'],[-1,0,'tây'],[0,-1,'tây bắc'],[1,-1,'đông bắc']],at=env.topology.tile(p.tileId);
    s.edgeMarkers=s.edgeMarkers.map((m,i)=>{const e=m.definitionId==='wall'?edges[i]:null;return e&&!s.edgeMarkers.some(x=>x.edgeId===e.id)?{...m,edgeId:e.id}:m;});
    expected=edges.filter(e=>s.edgeMarkers.some(m=>m.definitionId==='wall'&&m.edgeId===e.id)).map(e=>{const b=env.topology.tile(e.to);return 'Tường phía '+names.find(n=>n[0]===b.x-at.x&&n[1]===b.y-at.y)[2];}).sort();
  }}};};
  const actors=['a','b'],e=createDotwMultiplayerAuthority(cfg).createEngine({members:actors.map(id=>({id,displayName:id})),settings:{hardMachineCards:0},randomIndex:({upperBound,slot})=>slot.startsWith('dotw-damage-die-')?0:upperBound-1}),send=sender(e);
  prepare(e,actors,send);for(let i=0;i<30&&world(e).phase.phaseId!=='act';i++)step(e,actors,send);
  const a=world(e).phase.active,offer=k=>e.view(a).state.legalActions.find(x=>x.kind===k);
  assert.ok(expected.length>=2);assert.deepEqual(offer('BREACH_WALL').targets.map(t=>t.label).sort(),expected);assert.equal(new Set(expected).size,expected.length);
  assert.equal(offer('REWILD_FACTORY').undo,'allow');send(a,'REWILD_FACTORY');
  const labels=e.view(a).state.pendingChoice.options.map(o=>o.label);assert.match(labels[0],/^Nhận (Bản đồ|Tên lửa|Bánh mì|Thuốc)$/);assert.equal(labels[1],'Rút 1 Thủ vệ');
  assert.ok(!/Dấu phục hồi: item-/.test(JSON.stringify(e.history(a))));
});

// One real reveal per ability, once with nothing to act on and once with a target.
for(const ready of [false,true])test('reveal abilities '+(ready?'with a target are asked':'without a target are passed over with a public reason'),()=>{
  const {cards}=companyRosterData(),abilities=['give-item','kitchen-duty','mech-meltdown','ballistic-breach','mining-blast','tunnels','sharp-shooter','ambush','witch-s-whirlpool','write-manifesto','friendly-fungi','comrade','tempered-by-flames'];
  for(const id of abilities){
    const card=cards.find(c=>c.abilityId===id),cfg=companyDomainForSettings({hardMachineCards:0},({upperBound})=>upperBound-1),leader=card.group==='core'?({order:'burren',sect:'guszper',council:'neztor',coven:'zyrinn'})[card.factionId]:card.group;
    cfg.definition.programs.programs['dotw-company-round-open'].push({op:'apply',handler:'test-reveal'});const old=cfg.policy.handlers;let cardId;
    cfg.policy.handlers=env=>{const h=old(env);return {...h,effects:{...h.effects,'test-reveal':({state:s})=>{
      const mine=s.identity.assignments.find(x=>x.actorId==='a'),camp=s.board.pieces.find(p=>p.definitionId==='camp'&&p.ownerId==='a'),leaderPiece=s.board.pieces.find(p=>p.definitionId==='organizer'&&p.ownerId==='a'),tiles=env.topology.tileIds.filter(t=>t!=='core'&&s.board.cells[t].terrainId!=='core');
      const home=tiles.find(t=>s.board.cells[t].terrainId===(id==='friendly-fungi'?ready?'DL':'DB':id==='tunnels'&&ready?'N':'DB')&&!s.board.pieces.some(p=>p.definitionId==='camp'&&p.tileId===t)),to=id==='write-manifesto'&&ready?camp.tileId:home;
      if(leaderPiece.tileId!==to)s.board=env.boardRules.relocate(s.board,{pieceId:leaderPiece.id,to}).state;
      const near=env.topology.neighbors(to).map(e=>e.to).find(t=>tiles.includes(t)),spot={'mech-meltdown':tiles[0],'mining-blast':tiles.find(t=>s.board.cells[t].terrainId==='N'),'witch-s-whirlpool':tiles.find(t=>s.board.cells[t].terrainId==='DL'),'sharp-shooter':near,ambush:to}[id];
      for(const t of tiles)s.board=env.boardRules.setCounter(s.board,{tileId:t,counterId:'mech',value:!spot||!ready?id==='mech-meltdown'&&t===tiles[0]?1:0:t===spot?2:0});
      if(id==='ballistic-breach'&&!ready)s.edgeMarkers=s.edgeMarkers.map(m=>m.definitionId==='wall'?{...m,data:{...m.data,breachedBy:'b'}}:m);
      if(id==='kitchen-duty'&&!ready)return;
      const zones=mine.zones,deck=s.zones[zones.deck],hand=s.zones[zones.hand],at=[...deck,...hand].find(x=>s.identity.cards[x].definitionId===card.id);assert.ok(at,card.id);
      if(!hand.includes(at)){const out=hand[0];s.zones={...s.zones,[zones.deck]:deck.map(x=>x===at?out:x),[zones.hand]:hand.map(x=>x===out?at:x)};}cardId=at;
    }}};};
    if(id==='kitchen-duty'&&!ready||id==='give-item'&&!ready||['comrade','tempered-by-flames'].includes(id)&&!ready)continue;
    const actors=['a','b'],e=createDotwMultiplayerAuthority(cfg).createEngine({members:actors.map(x=>({id:x,displayName:x})),settings:{hardMachineCards:0},randomIndex:({upperBound})=>upperBound-1}),send=sender(e);
    send('a','SELECT_FACTION',{targetId:leader});send('b','SELECT_FACTION',{targetId:card.factionId==='order'?'guszper':'burren'});send('a','START_SETUP');
    for(const a of ['b','a'])send(a,'PLACE_INITIAL_CAMP',{targetId:e.view(a).state.legalActions.find(x=>x.kind==='PLACE_INITIAL_CAMP').targets[0].id});for(const a of actors)send(a,'VOTE_INITIAL_PLAYER',{targetId:'a'});
    send('a','SELECT_CARD',{targetId:cardId});send('b','SELECT_CARD',{targetId:e.view('b').state.legalActions.find(x=>x.kind==='SELECT_CARD').targets[0].id});
    if(e.view('b').state.legalActions.some(x=>x.enabled&&x.kind==='SKIP_REVEAL'))send('b','SKIP_REVEAL');
    const skips=e.history('b').filter(x=>x.kind==='DOTW_REVEAL_SKIPPED'&&x.payload.actorId==='a'),asked=['USE_REVEAL','SKIP_REVEAL'].every(k=>e.view('a').state.legalActions.some(x=>x.enabled&&x.kind===k));
    assert.equal(asked,ready,id+' asked');assert.equal(skips.length,ready?0:1,id+' skipped');
    if(!ready){assert.equal(skips[0].payload.label,card.abilityLabel);assert.match(skips[0].payload.reason,/^(không|thủ lĩnh không).+\.$/);assert.equal(e.view('a').state.world.extra.publicResources.a.ap,card.ap);}
  }
});
test('public damage forecast equals the authority roll for every paid action',()=>{
  const actors=['a','b'],rolls=new Set();
  const e=createDotwMultiplayerAuthority(companyDomainForSettings({hardMachineCards:0},seed('3'))).createEngine({members:actors.map(id=>({id,displayName:id})),settings:{hardMachineCards:0},randomIndex:seed('3')}),send=sender(e);prepare(e,actors,send);
  assert.equal(world(e).extra.dotwActionRisk,null);
  for(let i=0;i<34&&!e.view('a').state.terminal;i++){
    const v=e.view('a').state,a=v.world.phase.active,offers=a&&!v.pendingChoice?e.view(a).state.legalActions:[],go=offers.find(x=>x.enabled&&!x.kind.startsWith('USE_')&&!['END_ACTIONS','INFILTRATE_CORE','SELECT_CARD'].includes(x.kind));
    if(!go){step(e,actors,send);continue;}
    const risk=v.world.extra.dotwActionRisk;assert.equal(risk.actorId,a);assert.deepEqual(e.view('b').state.world.extra.dotwActionRisk,risk);assert.equal(go.randomness==='roll',risk.roll);
    assert.deepEqual([risk.min,risk.max>=1],[0,risk.roll]);const before=e.view(a).revision;send(a,go.kind,go.target==='id'?{targetId:go.targets[0].id}:{});
    const rolled=e.history(a,before).filter(x=>x.kind==='RANDOM_RESOLVED');assert.equal(rolled.length,risk.roll?1:0);for(const r of rolled){assert.equal(r.payload.threat,risk.threat);assert.ok(r.payload.damage<=risk.max);rolls.add(risk.threat);}
  }
  assert.ok(rolls.size>=1);
});

// A table standing right after the flip, everyone with the ability asked for in hand.
const lcg=x=>({upperBound})=>(x=(x*48271)%2147483647)%upperBound;
function organized(wanted){
  const cards=new Map(companyRosterData().cards.map(c=>[c.id,c.abilityId])),actors=wanted.map((_,i)=>['a','b','c','d'][i]);
  for(let deal=1;deal<4000;deal++){
    const e=dotwRelease.createEngine({members:actors.map(id=>({id,displayName:id})),settings:{hardMachineCards:0},randomIndex:lcg(deal*7919)}),send=sender(e);prepare(e,actors,send);
    const own=(a,i)=>{const hand=world(e,a).cards['p'+(i+1)+'-hand'].cards;return hand.find(c=>wanted[i].includes(cards.get(c.definitionId)))?.id;},picks=actors.map(own);
    if(picks.some(x=>!x))continue;actors.forEach((a,i)=>send(a,'SELECT_CARD',{targetId:picks[i]}));
    if(actors.every(a=>can(e,a,'USE_REVEAL')))return {e,send,actors};
  }
  assert.fail('no such deal');
}
const can=(e,a,kind)=>e.view(a).state.legalActions.some(x=>x.enabled&&x.kind===kind),pendingOf=e=>e.view('a').state.world.extra.dotwDigitalFlow.pending;
const giving=['almanac-printing','storehouse','gain-items','give-item','apothecary'];
const settle=(e,send)=>{for(let i=0;i<20;i++){const p=e.view('a').state.pendingChoice;if(!p)return;const own=e.view(p.ownerId).state.pendingChoice;send(p.ownerId,'ANSWER_CHOICE',{choiceId:own.choiceId,optionId:own.options[0].id});}assert.fail('choice loop');};
test('reveal abilities resolve in the order they are pressed, for 2 and 3 seats, then the round goes on by itself',()=>{
  for(const n of [2,3]){
    const {e,send,actors}=organized([giving,giving,giving].slice(0,n));
    assert.equal(world(e).phase.phaseId,'reveal');assert.deepEqual([...pendingOf(e)].sort(),actors);assert.ok(actors.every(a=>!e.view(a).state.canUndo),'nothing goes back past the flip');
    for(const [i,a] of [...actors].reverse().entries()){assert.equal(world(e).phase.phaseId,'reveal');send(a,'USE_REVEAL');settle(e,send);assert.equal(can(e,a,'USE_REVEAL'),false);assert.equal(i===n-1,world(e).phase.phaseId==='act');}
    assert.deepEqual(e.history('b').filter(x=>x.kind==='DIGITAL_REVEAL_USED').map(x=>x.payload.actorId),[...actors].reverse());assert.deepEqual(pendingOf(e),[]);
  }
});
test('anyone can take back the newest organize step of the table; a late press is refused and later turns keep their own steps',()=>{
  const {e,send}=organized([giving,giving]),before=structuredClone(e.view('a').state.world);
  send('b','USE_REVEAL');settle(e,send);send('a','SKIP_REVEAL');assert.equal(world(e).phase.phaseId,'act');
  // The last organize step stays shared until somebody acts.
  for(const a of ['a','b']){assert.equal(e.view(a).state.canUndo,true);assert.deepEqual(e.view(a).state.undoStep,{actorId:'a',kind:'SKIP_REVEAL'});}
  const late=e.view('a').revision;send('b','UNDO');assert.equal(world(e).phase.phaseId,'reveal');assert.deepEqual(pendingOf(e),['a']);
  assert.deepEqual(e.history('a').findLast(x=>x.kind==='UNDONE').payload.actorId,'b');
  assert.equal(e.dispatch('a',{actorId:'a',commandId:'late',expectedRevision:late,kind:'UNDO',payload:{}}).code,'STALE_REVISION');assert.equal(e.view('a').state.undoStep.actorId,'b');
  while(e.view('a').state.canUndo)send('a','UNDO');assert.deepEqual(e.view('a').state.world,before,'back to the flip, not past it');
  // Another order afterwards works, and a normal action belongs to its owner again.
  send('a','SKIP_REVEAL');send('b','SKIP_REVEAL');const active=world(e).phase.active,other=active==='a'?'b':'a',go=e.view(active).state.legalActions.find(x=>x.enabled&&x.undo==='allow'&&x.target==='id');
  send(active,go.kind,{targetId:go.targets[0].id});assert.equal(e.view(active).state.canUndo,true);assert.equal(e.view(other).state.canUndo,false);assert.equal(e.view(active).state.undoStep,undefined);
});
test('while a teammate picks a target the others wait, and may take the ability back; a drawn card cannot be taken back',()=>{
  const {e,send}=organized([giving,['gain-items']]);
  send('b','USE_REVEAL');assert.equal(e.view('a').state.pendingChoice.ownerId,'b');assert.equal(can(e,'a','USE_REVEAL'),false);assert.equal(can(e,'a','SKIP_REVEAL'),false);
  send('a','UNDO');assert.equal(e.view('b').state.pendingChoice,null);assert.ok(can(e,'b','USE_REVEAL')&&can(e,'a','USE_REVEAL'));
  const {e:f,send:sendF,actors}=organized([giving,['comrade']]);
  assert.equal(f.view('b').state.legalActions.find(x=>x.kind==='USE_REVEAL').undo,'lock');sendF('a','SKIP_REVEAL');assert.equal(f.view('b').state.canUndo,true);
  sendF('b','USE_REVEAL');assert.ok(actors.every(a=>!f.view(a).state.canUndo));assert.equal(world(f).phase.order[0],'b');assert.equal(world(f).phase.phaseId,'act');
});
