import test from 'node:test';
import assert from 'node:assert/strict';
import { compilePrograms, compileContentCatalog, createCatalogTriggerProvider, createSealedSelectionAction, createProgramGame, createDomainEffects, resolveEffectArgs, createResourceRules, createCardZones, compileTopology, createBoardRules, createPhaseCycle } from '../packages/rule-engine/index.js';
import { createSealedSelection, validateSelection } from '../packages/game-flow/selection.js';
import { createRoomService } from '../server/room-service.mjs';
import { createPreviewServer } from '../scripts/serve.mjs';
import { createRoomClient } from '../src/hub/room-client.js';
const catalog=programs=>({schemaVersion:1,id:'effect-contract',version:'1.0.0',programs});
const apply=(handler,args={})=>({op:'apply',handler,args});
const trigger=(provider,programs,order='snapshot',missing='reject',visibility='public')=>({op:'trigger',provider,programs,order,missing,visibility});
const choice=(provider,program,undo='allow')=>({op:'choose',provider,program,undo,single:'prompt',empty:'reject'});
const ref=x=>({$ref:x});
const publicEvent=(payload)=>[{audience:{type:'public'},payload}];
const privateEvent=(payload,actorId)=>[{audience:{type:'controllers',ids:[actorId]},payload}];
const worldEvents=()=>{const events=[];return {events,hooks:{sample:(_slot,candidates)=>candidates[0],emit:e=>events.push(e)}};};

test('trigger programs pin allowed references, disallow cycles and reject unsafe runtime jobs',()=>{
  const handlers={triggers:{list:()=>[{key:'x:ability',actorId:'a',program:'other'}]}};
  assert.throws(()=>compilePrograms(catalog({start:[trigger('list',['missing'])]}),handlers),{code:'UNKNOWN_PROGRAM'});
  assert.throws(()=>compilePrograms(catalog({start:[trigger('list',['start'])]}),handlers),{code:'PROGRAM_CYCLE'});
  const programs=compilePrograms(catalog({start:[trigger('list',['allowed'])],allowed:[],other:[]}),handlers);
  assert.throws(()=>programs.start({state:{},program:'start',runId:'run',actorId:'a',hooks:worldEvents().hooks}),{code:'INVALID_TRIGGER_JOBS'});
});

test('live trigger batch reorders waiting jobs, freezes membership, preserves active choice and completes each job once',()=>{
  const {hooks,events}=worldEvents();const jobs=state=>state.order.map(actorId=>({key:actorId+':ability',actorId,program:actorId==='a'?'first':actorId==='c'?'pause':'record',data:{secret:'internal-'+actorId}}));
  const programs=compilePrograms(catalog({start:[trigger('jobs',['first','pause','record'],'live','skip')],first:[apply('first')],pause:[choice('options','record')],record:[apply('record')]}),{
    triggers:{jobs:({state})=>jobs(state)},effects:{first:({state,binding})=>{state.log.push(binding.actorId);state.order=['a','c','b','new'];},record:({state,binding})=>{state.log.push(binding.actorId);}},choices:{options:({binding})=>({ownerId:binding.actorId,options:[{id:'x',label:'X',data:'secret-choice'},{id:'y',label:'Y'}]})}
  });
  const state={order:['a','b','c'],log:[]};let r=programs.start({state,program:'start',runId:'job',actorId:'a',hooks});assert.equal(programs.validateFlow(r.flow),true);assert.deepEqual(state.log,['a']);
  const batch=programs.projectTriggers(r.flow,'a')[0];assert.deepEqual(batch.items.map(x=>[x.actorId,x.status]),[['a','done'],['c','processing'],['b','waiting']]);assert.doesNotMatch(JSON.stringify(batch),/internal-|ability|program|secret/);assert.equal(programs.project(r.flow,'b').ownerId,'c');
  assert.throws(()=>programs.answer({state,flow:r.flow,actorId:'b',choiceId:programs.project(r.flow,'b').choiceId,optionId:'x',hooks}),{code:'NOT_CHOICE_OWNER'});
  r=programs.answer({state,flow:r.flow,actorId:'c',choiceId:programs.project(r.flow,'c').choiceId,optionId:'x',hooks});assert.equal(r.flow,null);assert.deepEqual(state.log,['a','c','b']);assert.equal(events.filter(e=>e.kind==='EFFECT_STARTED').length,3);assert.ok(events.some(e=>e.kind==='EFFECT_BATCH_ORDERED'));assert.deepEqual(events.at(-1).payload.items.map(x=>x.status),['done','done','done']);assert.doesNotMatch(JSON.stringify(events),/internal-|secret-choice|:ability/);
});

test('trigger disappearance skip/reject and changed identity, snapshot order, terminal stop, owner and hidden visibility',()=>{
  const make=(order,missing,visibility,mode)=>compilePrograms(catalog({start:[trigger('list',['first','last'],order,missing,visibility)],first:mode==='stop'?[apply('first'),{op:'stop',reason:'terminal'}]:[apply('first')],last:[apply('last')]}),{
    triggers:{list:({state})=>state.jobs},effects:{first:({state})=>{state.log.push('first');if(mode==='gone')state.jobs=state.jobs.slice(0,1);if(mode==='changed')state.jobs[1].actorId='z';},last:({state})=>{state.log.push('last');}}
  });
  const initial=()=>({jobs:[{key:'a:1',actorId:'a',program:'first'},{key:'b:1',actorId:'b',program:'last'}],log:[]});
  let state=initial(),h=worldEvents();make('live','skip','public','gone').start({state,program:'start',runId:'r',actorId:'a',hooks:h.hooks});assert.deepEqual(state.log,['first']);assert.ok(h.events.some(e=>e.kind==='EFFECT_SKIPPED'));assert.equal(h.events.at(-1).payload.items[1].status,'skipped');
  assert.throws(()=>make('live','reject','public','gone').start({state:initial(),program:'start',runId:'r',actorId:'a',hooks:worldEvents().hooks}),{code:'TRIGGER_SOURCE_MISSING'});
  assert.throws(()=>make('live','skip','public','changed').start({state:initial(),program:'start',runId:'r',actorId:'a',hooks:worldEvents().hooks}),{code:'TRIGGER_IDENTITY_CHANGED'});
  state=initial();h=worldEvents();make('snapshot','reject','owner','gone').start({state,program:'start',runId:'r',actorId:'a',hooks:h.hooks});assert.deepEqual(state.log,['first','last']);assert.ok(h.events.every(e=>e.audience.type==='controllers'&&e.audience.ids[0]==='a'));
  state=initial();h=worldEvents();const result=make('snapshot','reject','hidden','stop').start({state,program:'start',runId:'r',actorId:'a',hooks:h.hooks});assert.equal(result.undo,'lock');assert.equal(result.flow,null);assert.deepEqual(state.log,['first']);assert.deepEqual(h.events,[]);
});

test('domain references are safe, explicit and reject absent or prototype paths',()=>{
  assert.deepEqual(resolveEffectArgs({a:ref('binding.actorId'),b:[ref('memory.roll'),2],c:{literal:'x'}},{binding:{actorId:'a'},memory:{roll:3}}),{a:'a',b:[3,2],c:{literal:'x'}});
  assert.throws(()=>resolveEffectArgs(ref('binding.constructor'),{binding:{}}),{code:'INVALID_EFFECT_REFERENCE'});assert.throws(()=>resolveEffectArgs(ref('state.secret'),{binding:{}}),{code:'INVALID_EFFECT_REFERENCE'});assert.throws(()=>resolveEffectArgs(ref('memory.missing'),{binding:{},memory:{}}),{code:'UNKNOWN_EFFECT_REFERENCE'});
});

function domainFixture(){
  const topology=compileTopology({schemaVersion:1,id:'board-contract',version:'1.0.0',tiles:[{id:'a',label:'A',terrainId:'plain',x:0,y:0},{id:'b',label:'B',terrainId:'plain',x:1,y:0}],edges:[]});
  const board=createBoardRules({topology,terrains:{plain:{capacities:{unit:2},moveExtra:0},rough:{capacities:{unit:2},moveExtra:1}},pieceTypes:{unit:{layer:'unit',size:1,terrains:null}},counters:{hazard:{min:0,max:3,visibility:'public'}},validatePieceData:p=>Number.isSafeInteger(p.data.hp)&&p.data.hp>=0&&p.data.hp<=5});
  const resources=createResourceRules({ap:{min:0,max:5}}),cards=createCardZones({cards:['card-1','card-2','card-3'],zones:{hand:{ownerId:'a',visibility:'owner'},grave:{ownerId:null,visibility:'public'}}});
  const phase=createPhaseCycle({roundPhases:[],turnPhases:[{id:'action',undoOnEnter:'allow'},{id:'auto',undoOnEnter:'lock'}],maxRounds:1});
  const effects=createDomainEffects({resources:{key:'balances',rules:resources},board:{key:'board',rules:board},cards:{key:'zones',rules:cards},phases:{key:'phase',rules:phase},random:{key:'rng'},present:({kind,payload,binding})=>kind==='CARD_MOVED'?[...publicEvent({from:payload.from,to:payload.to}),...privateEvent(payload,binding.actorId)]:kind==='RANDOM_RESOLVED'?privateEvent(payload,binding.actorId):publicEvent(payload)});
  const initial={balances:{a:{ap:3},b:{ap:3}},board:board.initial({pieces:[{id:'unit',definitionId:'unit',ownerId:'a',tileId:'a',data:{hp:5}}]}),zones:{hand:['card-1','card-2','card-3'],grave:[]},phase:phase.start(['a','b']).cycle,rng:{ordinal:0,values:{}}};
  return {effects,initial,board,resources,cards,phase};
}

test('domain effect programs change board/resource/piece/phase with typed arguments and automatic event presentation',()=>{
  const {effects,initial,board,phase}=domainFixture(),{events,hooks}=worldEvents();const programs=compilePrograms(catalog({start:[apply('resource-delta',{deltas:[{actorId:ref('binding.actorId'),resourceId:'ap',amount:-1}]}),apply('counter-delta',{tileId:'a',counterId:'hazard',amount:2}),apply('piece-number-delta',{pieceId:'unit',field:'hp',amount:-8,min:0,max:5,mode:'clamp'}),apply('piece-relocate',{pieceId:'unit',to:'b'}),apply('terrain-set',{tileId:'b',terrainId:'rough'}),apply('phase-advance',{expectedPhase:'action'})]}),{effects});
  const result=programs.start({state:initial,program:'start',runId:'r',actorId:'a',hooks});assert.equal(result.undo,'lock');assert.equal(initial.balances.a.ap,2);assert.equal(initial.board.cells.a.counters.hazard,2);assert.equal(initial.board.pieces[0].data.hp,0);assert.equal(initial.board.pieces[0].tileId,'b');assert.equal(initial.board.cells.b.terrainId,'rough');assert.equal(board.validate(initial.board),true);assert.equal(initial.phase.phaseId,'auto');assert.ok(phase.validate(initial.phase));assert.deepEqual(events.map(e=>e.kind),['RESOURCE_CHANGED','CELL_COUNTER_CHANGED','PIECE_STAT_CHANGED','PIECE_RELOCATED','TERRAIN_CHANGED','PHASE_ENTERED']);
});

test('domain random memory, fixed result and one-card eligible do not consume random, card event redaction',()=>{
  const {effects,initial}=domainFixture(),{hooks,events}=worldEvents();let samples=0;hooks.sample=(_slot,list)=>{samples++;return list.at(-1);};
  const programs=compilePrograms(catalog({start:[apply('random-sample',{candidates:[2],store:'fixed'}),apply('random-sample',{candidates:[0,1,2],store:'roll'}),apply('piece-number-delta',{pieceId:'unit',field:'hp',amount:ref('memory.roll'),min:0,max:5,mode:'clamp'}),apply('card-random',{from:'hand',to:'grave',eligible:['card-1'],empty:'reject'}),apply('card-random',{from:'hand',to:'grave',empty:'reject'}),apply('memory-clear')]}),{effects});
  programs.start({state:initial,program:'start',runId:'r',actorId:'a',hooks});assert.equal(samples,2);assert.equal(initial.rng.ordinal,2);assert.deepEqual(initial.rng.values,{});assert.deepEqual(initial.zones.grave,['card-1','card-3']);assert.equal(events[0].kind,'FIXED_RESULT');assert.equal(events[1].kind,'RANDOM_RESOLVED');assert.ok(events.filter(e=>e.kind==='CARD_MOVED'&&e.audience.type==='public').every(e=>!Object.hasOwn(e.payload,'cardId')));assert.deepEqual(events.filter(e=>e.kind==='CARD_MOVED'&&e.audience.type==='controllers').map(e=>e.payload.cardId),['card-1','card-3']);
});

test('domain effects are atomic and retain logical random sample across undo; invalid later effect rolls back all earlier state/events',()=>{
  const {effects,initial,board,resources,cards,phase}=domainFixture();let samples=0;
  const p=compilePrograms(catalog({action:[apply('random-sample',{candidates:[-1,-2,-3],store:'roll'}),apply('piece-number-delta',{pieceId:'unit',field:'hp',amount:ref('memory.roll'),min:0,max:5,mode:'clamp'})],bad:[apply('counter-delta',{tileId:'a',counterId:'hazard',amount:1}),apply('counter-delta',{tileId:'a',counterId:'hazard',amount:4})]}),{effects});
  const actions=['USE','BAD'].map((kind,i)=>({kind,label:kind,description:'Test',program:i?'bad':'action',offer:'offer',target:'none',undo:'allow'}));const engine=createProgramGame({actors:['a','b'],initialState:initial,programs:p,actions,offers:{offer:()=>({enabled:true,costs:[],targets:[]})},validate:s=>board.validate(s.board)&&resources.validate(s.balances)&&cards.validate(s.zones)&&phase.validate(s.phase),project:(s,id)=>({board:board.project(s.board,id,{pieceData:x=>x.data}),zones:cards.project(s.zones,id)}),terminal:()=>false,authorizeAction:({actorId})=>actorId==='a',allowUndo:()=>true,randomIndex:()=>{samples++;return 1;}});
  let n=0;const send=kind=>engine.dispatch('a',{kind,payload:{},actorId:'a',commandId:'test-'+(++n),expectedRevision:engine.view('a').revision});const hp=()=>engine.view('a').state.world.board.pieces[0].data.hp;
  assert.equal(send('USE').status,'committed');assert.equal(hp(),3);assert.equal(send('UNDO').status,'committed');assert.equal(hp(),5);assert.equal(send('USE').status,'committed');assert.equal(hp(),3);assert.equal(samples,1);
  const before=engine.checkpoint();assert.equal(send('BAD').code,'INVALID_COUNTER_CHANGE');assert.deepEqual(engine.checkpoint(),before);
});

function selectionAuthority(actors){
  const [a,b,c]=actors,selection=createSealedSelectionAction({key:'selection'}),phase=createPhaseCycle({roundPhases:[{id:'select',undoOnEnter:'lock'},{id:'reveal',undoOnEnter:'lock'}],turnPhases:[{id:'action',undoOnEnter:'allow'},{id:'automatic',undoOnEnter:'lock'}],maxRounds:1});
  const cards=createCardZones({cards:['b-card-1','b-card-2','b-card-3'],zones:{hand:{ownerId:b,visibility:'owner'},grave:{ownerId:null,visibility:'public'}}});const resources=createResourceRules({item:{min:0,max:5}});
  const effects=createDomainEffects({phases:{key:'phase',rules:phase},cards:{key:'zones',rules:cards},resources:{key:'balances',rules:resources},random:{key:'rng'},present:({kind,payload})=>publicEvent(payload)});
  let provider;const p=compilePrograms(catalog({select:[apply('submit'),{op:'branch',predicate:'ready',then:'reveal'}],reveal:[apply('reveal'),apply('phase-advance',{expectedPhase:'select'}),trigger('reveal-jobs',['reorder','choose','discard'],'live','reject'),apply('phase-advance',{expectedPhase:'reveal'})],reorder:[apply('phase-reorder',{order:[a,c,b]})],choose:[choice('skill-options','reward')],reward:[apply('resource-delta',{deltas:[{actorId:ref('binding.actorId'),resourceId:'item',amount:ref('binding.choice.option.data.amount')} ]})],discard:[apply('card-random',{from:'hand',to:'grave',empty:'reject'})],end:[apply('phase-advance',{expectedPhase:'action'}),apply('resource-delta',{deltas:[{actorId:ref('binding.actorId'),resourceId:'item',amount:1}]}),apply('phase-advance',{expectedPhase:'automatic'})]}),{
    effects:{...effects,submit:selection.submit,reveal:selection.reveal},predicates:{ready:selection.ready},triggers:{'reveal-jobs':x=>provider(x)},choices:{'skill-options':({binding})=>({ownerId:binding.actorId,options:[{id:'one',label:'One',data:{amount:1}},{id:'two',label:'Two',data:{amount:2}}]})}
  });
  const definitions=actors.flatMap((_actor,i)=>['x','y'].map(suffix=>({id:'option-'+i+'-'+suffix,label:'Contract option',abilities:[{id:'reveal-effect',trigger:'reveal',program:['reorder','discard','choose'][i]}]})));
  const content=compileContentCatalog({schemaVersion:1,gameId:'selection-contract',version:'1.0.0',collections:{cards:definitions}},{programs:p,triggerIds:['reveal'],assetIds:[]});
  provider=createCatalogTriggerProvider({content,trigger:'reveal',instances:({state})=>state.phase.order.map(actorId=>{const selected=state.selection.participants.find(x=>x.actorId===actorId).selected;return {collection:'cards',id:selected,instanceId:selected,actorId};})});
  const init={phase:phase.start(actors).cycle,selection:createSealedSelection({selectionId:'round-selection',participants:actors.map((actorId,i)=>({actorId,options:['option-'+i+'-x','option-'+i+'-y']})),allowRevisions:true}),zones:{hand:['b-card-1','b-card-2','b-card-3'],grave:[]},balances:Object.fromEntries(actors.map(id=>[id,{item:0}])),rng:{ordinal:0,values:{}}};
  const actions=[{kind:'SELECT',label:'Select',description:'Private selection',offer:'select',program:'select',target:'id',undo:'allow'},{kind:'END',label:'End',description:'Automatic phase',offer:'end',program:'end',target:'none',undo:'lock'}];
  return createProgramGame({actors,initialState:init,programs:p,actions,offers:{select:selection.offer,end:()=>({enabled:true,costs:[],targets:[],randomness:'none'})},validate:s=>phase.validate(s.phase)&&validateSelection(s.selection)&&cards.validate(s.zones)&&resources.validate(s.balances),project:(s,id)=>({phase:s.phase,selection:selection.project(s,id),zones:cards.project(s.zones,id),balance:s.balances[id]}),terminal:s=>s.phase.kind==='ended',authorizeAction:({state,kind,actorId})=>kind==='SELECT'?state.phase.phaseId==='select':state.phase.phaseId==='action'&&state.phase.active===actorId,allowUndo:()=>true,randomIndex:()=>1});
}

test('sealed selection one command supports revisions, reveal locks, live content effects and cross-seat choice, automatic card move',()=>{
  const actors=['a','b','c'],e=selectionAuthority(actors);let n=0;const send=(actorId,kind,payload={})=>e.dispatch(actorId,{actorId,kind,payload,commandId:'selection-'+(++n),expectedRevision:e.view(actorId).revision});
  assert.equal(send('a','SELECT',{targetId:'option-0-x'}).status,'committed');assert.equal(send('a','UNDO').status,'committed');assert.equal(e.view('a').state.world.selection.participants[0].selected,null);
  assert.equal(send('a','SELECT',{targetId:'option-0-x'}).status,'committed');assert.equal(send('a','SELECT',{targetId:'option-0-y'}).status,'committed');assert.equal(send('b','SELECT',{targetId:'option-1-x'}).status,'committed');
  const hidden=e.view('c').state;assert.equal(hidden.world.selection.participants[0].status,'submitted');assert.doesNotMatch(JSON.stringify(hidden),/option-0-y|option-1-x|b-card-1/);assert.doesNotMatch(JSON.stringify(e.history('c')),/option-0-y|option-1-x/);
  assert.equal(send('c','SELECT',{targetId:'option-2-x'}).status,'committed');const a=e.view('a').state,cv=e.view('c').state,b=e.view('b').state;assert.equal(a.world.phase.phaseId,'reveal');assert.deepEqual(a.world.phase.order,['a','c','b']);assert.deepEqual(a.effectBatches[0].actorStatuses.map(x=>[x.actorId,x.status]),[['a','done'],['c','processing'],['b','waiting']]);assert.equal(a.pendingChoice.ownerId,'c');assert.ok(!Object.hasOwn(b.pendingChoice,'options'));assert.equal(cv.pendingChoice.options.length,2);assert.doesNotMatch(JSON.stringify(a.effectBatches),/option-|reveal-effect|program/);
  assert.equal(send('c','UNDO').code,'NOT_AUTHORIZED');assert.equal(send('b','ANSWER_CHOICE',{choiceId:cv.pendingChoice.choiceId,optionId:'two'}).code,'NOT_AUTHORIZED');assert.equal(send('c','ANSWER_CHOICE',{choiceId:cv.pendingChoice.choiceId,optionId:'two'}).status,'committed');
  assert.equal(e.view('a').state.world.phase.active,'a');assert.equal(e.view('a').state.world.phase.phaseId,'action');assert.equal(e.view('c').state.world.balance.item,2);assert.deepEqual(e.view('a').state.world.zones.grave.cards,['b-card-2']);assert.equal(e.view('a').state.effectBatches.length,0);assert.equal(e.history('a').filter(x=>x.kind==='EFFECT_STARTED').length,3);
  for(const actor of ['a','c','b'])assert.equal(send(actor,'END').status,'committed');assert.equal(e.view('a').state.terminal,true);assert.equal(send('b','UNDO').code,'NOT_AUTHORIZED');
});

test('real three-seat HTTP room shares selection and reveal statuses, pauses for correct seat, automatic stage then terminal',async t=>{
  const gameId='effect-room-contract',release={gameId,modeId:'multiplayer',version:'1.0.0',createEngine:({members})=>selectionAuthority(members.map(m=>m.id))};
  // Test-only metadata. Never registered in the product catalog or static artifact.
  const roomService=createRoomService({catalog:{schemaVersion:1,games:[{id:gameId,title:'Effect contract',description:'Contract test only',status:'available',modes:[{id:'multiplayer',label:'Multiplayer',availability:'available',minPlayers:3,maxPlayers:3}]}]},policies:[{gameId,modeId:'multiplayer',settings:[]}],releases:[release]});
  const server=createPreviewServer({roomService});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const baseUrl=new URL('http://127.0.0.1:'+server.address().port+'/api/'),clients=Array.from({length:3},()=>createRoomClient({baseUrl}));const host=await clients[0].create({gameId,modeId:'multiplayer',capacity:3,displayName:'Host',settings:{}}),seats=[host];for(let i=1;i<3;i++)seats.push(await clients[i].join({roomId:host.receipt.roomId,inviteSecret:host.inviteSecret,displayName:'Seat '+i}));
  const auth=i=>({roomId:seats[i].receipt.roomId,seatToken:seats[i].seatToken});await clients[0].start(auth(0));let n=0;const read=i=>clients[i].game({...auth(i),afterRevision:0});const send=async(i,kind,payload={})=>clients[i].command({...auth(i),command:{kind,payload,expectedRevision:(await read(i)).view.revision,commandId:'effect-http-'+(++n)}});
  await send(0,'SELECT',{targetId:'option-0-y'});assert.doesNotMatch(JSON.stringify((await read(1)).view.state.world.selection),/option-0-y/);assert.equal((await send(1,'SELECT',{targetId:'option-1-x'})).receipt.status,'committed');assert.equal((await send(2,'SELECT',{targetId:'option-2-x'})).receipt.status,'committed');
  const pending=(await read(2)).view.state.pendingChoice;assert.equal(pending.ownerId,seats[2].receipt.sessionId);assert.equal((await read(0)).view.state.effectBatches[0].actorStatuses[1].status,'processing');assert.equal((await send(1,'ANSWER_CHOICE',{choiceId:pending.choiceId,optionId:'one'})).receipt.code,'NOT_AUTHORIZED');assert.equal((await send(2,'ANSWER_CHOICE',{choiceId:pending.choiceId,optionId:'two'})).receipt.status,'committed');
  assert.deepEqual((await read(0)).view.state.world.phase.order,[0,2,1].map(i=>seats[i].receipt.sessionId));assert.equal((await read(2)).view.state.world.balance.item,2);assert.deepEqual((await read(0)).view.state.world.zones.grave.cards,['b-card-2']);
  for(const i of [0,2,1])assert.equal((await send(i,'END')).receipt.status,'committed');for(let i=0;i<3;i++){const result=await read(i);assert.equal(result.view.state.terminal,true);assert.equal(result.events.filter(e=>e.kind==='EFFECT_STARTED').length,3);assert.equal(result.events.filter(e=>e.kind==='PHASE_ENTERED'&&e.payload.phaseId==='automatic').length,3);assert.equal(result.events.filter(e=>e.kind==='GAME_ENDED').length,1);}
});
