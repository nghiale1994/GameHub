import test from 'node:test';
import assert from 'node:assert/strict';
import { compilePrograms } from '../packages/rule-engine/programs.js';
import { compileContentCatalog } from '../packages/rule-engine/content-catalog.js';
import { createResourceRules } from '../packages/rule-engine/resources.js';
import { createCardZones } from '../packages/rule-engine/card-zones.js';
import { createPhaseCycle } from '../packages/rule-engine/phase-cycle.js';
import { createProgramGame } from '../packages/rule-engine/game-adapter.js';
import { createRoomService } from '../server/room-service.mjs';
import { createPreviewServer } from '../scripts/serve.mjs';
import { createRoomClient } from '../src/hub/room-client.js';
const catalog=programs=>({schemaVersion:1,id:'unit-rules',version:'1.0.0',programs});
const hooks={sample:(_slot,x)=>x[0],emit:()=>{}};
const apply=(handler,args={})=>({op:'apply',handler,args});
const choose=(provider,program,undo='allow',single='prompt',empty='reject')=>({op:'choose',provider,program,undo,single,empty});

test('compile fails closed for missing handler, bad reference, recursion, invalid step and non-JSON',()=>{
  assert.throws(()=>compilePrograms(catalog({p:[apply('unknown')]})),{code:'UNKNOWN_EFFECT'});
  assert.throws(()=>compilePrograms(catalog({p:[{op:'call',program:'missing'}]})),{code:'UNKNOWN_PROGRAM'});
  assert.throws(()=>compilePrograms(catalog({p:[{op:'call',program:'q'}],q:[{op:'call',program:'p'}]})),{code:'PROGRAM_CYCLE'});
  assert.throws(()=>compilePrograms(catalog({p:[{op:'code',source:'1'}]})),{code:'UNKNOWN_INSTRUCTION'});
  assert.throws(()=>compilePrograms(catalog({p:[{op:'apply',handler:'x',args:{n:undefined}}]})),{code:'INVALID_RULE_DATA'});
  const raw=catalog({p:[apply('write')]});const effects={write:({state})=>{state.x=1;}};const compiled=compilePrograms(raw,{effects});
  raw.programs.p[0].handler='missing';effects.write=()=>{throw new Error('registry mutated');};const state={};compiled.start({state,program:'p',runId:'r',actorId:'a',hooks});assert.equal(state.x,1);
});

test('ordered choice compilation and continuation validation reject configurable undo, duplicates and fabricated remaining options',()=>{
  const step={op:'choose-order',provider:'tiles',program:'effect',empty:'skip',target:'tile',prompt:'Choose tile',warning:'Cannot undo'};
  const options=[{id:'one',label:'One'},{id:'two',label:'Two'},{id:'three',label:'Three'}];
  const handlers={choices:{tiles:()=>({ownerId:'a',options})}};
  assert.throws(()=>compilePrograms(catalog({start:[{...step,undo:'allow'}],effect:[]}),handlers),{code:'INVALID_ORDERED_CHOICE'});
  assert.throws(()=>compilePrograms(catalog({start:[{...step,target:'arbitrary'}],effect:[]}),handlers),{code:'INVALID_ORDERED_CHOICE'});
  assert.throws(()=>compilePrograms(catalog({start:[{...step,warning:''}],effect:[]}),handlers),{code:'INVALID_ORDERED_CHOICE'});
  assert.throws(()=>compilePrograms(catalog({start:[{...step,program:'start'}],effect:[]}),handlers),{code:'PROGRAM_CYCLE'});
  const c=compilePrograms(catalog({start:[step],effect:[]}),handlers);
  const start=c.start({state:{},program:'start',runId:'ordered',actorId:'a',hooks});
  assert.equal(c.validateFlow(start.flow),true);
  for(const tamper of [f=>{f.frames.at(-1).remaining=[0,0];},f=>{f.waiting.options.push({id:'extra',label:'Extra'});},f=>{f.waiting.undo='allow';},f=>{delete f.waiting.ordered;}]) {
    const flow=structuredClone(start.flow);tamper(flow);assert.equal(c.validateFlow(flow),false);
  }
  const duplicates=compilePrograms(catalog({start:[step],effect:[]}),{choices:{tiles:()=>({ownerId:'a',options:[options[0],options[0]]})}});
  assert.throws(()=>duplicates.start({state:{},program:'start',runId:'bad',actorId:'a',hooks}),{code:'INVALID_CHOICE_OPTIONS'});
});

test('ordered batch snapshots its item list, executes branches and nested continuations with private options',()=>{
  const p=compilePrograms(catalog({start:[{op:'each',list:'batch',program:'item'},{op:'call',program:'last'}],item:[{op:'branch',predicate:'one',then:'pick',else:'write'}],pick:[choose('first','selected')],selected:[apply('pick'),choose('second','second-picked')], 'second-picked':[apply('pick')],write:[apply('record')],last:[apply('finish')] }),{
    lists:{batch:({state})=>state.items},predicates:{one:({state,binding})=>{state.items.length=0;return binding.iteration.value===1;}},
    choices:{first:()=>({ownerId:'a',options:[{id:'x',label:'X',data:'secret-internal'},{id:'y',label:'Y'}]}),second:()=>({ownerId:'b',options:[{id:'z',label:'Only B'}]})},
    effects:{pick:({state,binding})=>{state.log.push(binding.choice.option.id);},record:({state,binding})=>{state.log.push(binding.iteration.value);},finish:({state})=>{state.log.push('done');}}
  });
  const state={items:[1,2,3],log:[]};let r=p.start({state,program:'start',runId:'job',actorId:'a',hooks});assert.equal(p.validateFlow(r.flow),true);assert.deepEqual(state.items,[1,2,3]);
  assert.deepEqual(p.project(r.flow,'b'),{choiceId:'job-1',ownerId:'a',depth:4,undo:'allow'});
  assert.doesNotMatch(JSON.stringify(p.project(r.flow,'a')),/secret-internal|frames|binding/);
  assert.throws(()=>p.answer({state,flow:r.flow,actorId:'b',choiceId:'job-1',optionId:'x',hooks}),{code:'NOT_CHOICE_OWNER'});
  assert.throws(()=>p.answer({state,flow:r.flow,actorId:'a',choiceId:'job-1',optionId:'fake',hooks}),{code:'INVALID_OPTION'});
  r=p.answer({state,flow:r.flow,actorId:'a',choiceId:'job-1',optionId:'x',hooks});assert.equal(p.project(r.flow,'a').ownerId,'b');assert.ok(!Object.hasOwn(p.project(r.flow,'a'),'options'));
  assert.throws(()=>p.answer({state,flow:r.flow,actorId:'b',choiceId:'job-1',optionId:'z',hooks}),{code:'CHOICE_MISMATCH'});
  r=p.answer({state,flow:r.flow,actorId:'b',choiceId:'job-2',optionId:'z',hooks});assert.equal(r.flow,null);assert.deepEqual(state.log,['x','z',2,3,'done']);
});

test('single-option auto choice, empty skip, explicit lock and bounded execution',()=>{
  const def=catalog({start:[{op:'lock',reason:'next-phase'},choose('one','store','lock','auto'),choose('empty','store','allow','auto','skip')],store:[apply('store')]});
  const handlers={choices:{one:()=>({ownerId:'a',options:[{id:'option',label:'Option'}]}),empty:()=>({ownerId:'a',options:[]})},effects:{store:({state,binding})=>{state.x=binding.choice.option.id;}}};
  const runtime=compilePrograms(def,handlers);const state={};const r=runtime.start({state,program:'start',runId:'r',actorId:'a',hooks});assert.deepEqual(state,{x:'option'});assert.equal(r.flow,null);assert.deepEqual(r.locks,['next-phase','choice-commit']);assert.equal(r.undo,'lock');
  const rejecting=compilePrograms(catalog({p:[choose('empty','q')],q:[]}),handlers);assert.throws(()=>rejecting.start({state:{},program:'p',runId:'r',actorId:'a',hooks}),{code:'NO_LEGAL_OPTIONS'});
  const limited=compilePrograms(catalog({p:[{op:'each',list:'many',program:'q'}],q:[apply('store')]}),{lists:{many:()=>[1,2,3]},effects:{store:()=>{}}},{maxSteps:2});assert.throws(()=>limited.start({state:{},program:'p',runId:'r',actorId:'a',hooks}),{code:'PROGRAM_STEP_LIMIT'});
});

test('resource deltas all-or-nothing, balance caps and duplicate deltas aggregate',()=>{
  const r=createResourceRules({ap:{min:0,max:4},item:{min:0,max:3}}), accounts={a:{ap:3,item:2},b:{ap:4,item:0}};
  const d=(actorId,resourceId,amount)=>({actorId,resourceId,amount});
  assert.equal(r.validate(accounts),true);assert.equal(r.canApply(accounts,[d('a','ap',-4)]),false);
  assert.throws(()=>r.apply(accounts,[d('a','ap',-1),d('b','item',-1)]),{code:'INSUFFICIENT_RESOURCE'});assert.equal(accounts.a.ap,3);
  assert.throws(()=>r.apply(accounts,[d('a','item',2)]),{code:'RESOURCE_CAPACITY'});
  assert.deepEqual(r.apply(accounts,[d('a','ap',-1),d('a','ap',-1),d('b','item',1)]),{accounts:{a:{ap:1,item:2},b:{ap:4,item:1}},changes:[{actorId:'a',resourceId:'ap',before:3,after:1},{actorId:'b',resourceId:'item',before:0,after:1}]});
  assert.throws(()=>r.apply(accounts,[d('missing','ap',-1)]),{code:'INVALID_RESOURCE_DELTA'});
});

test('card zones preserve every instance, source order, top draw, random valid subset and private projection',()=>{
  const z=createCardZones({cards:['c1','c2','c3','c4'],zones:{deck:{visibility:'count',ownerId:null},hand:{visibility:'owner',ownerId:'a'},discard:{visibility:'public',ownerId:null},secret:{visibility:'hidden',ownerId:null}}});
  const state={deck:['c1'],hand:['c3','c2'],discard:[],secret:['c4']};assert.equal(z.validate(state),true);assert.deepEqual(z.project(state,'b'),{deck:{count:1},hand:{count:2},discard:{count:0,cards:[]},secret:{hidden:true}});
  assert.deepEqual(z.project(state,'a').hand.cards,['c3','c2']);const drawn=z.draw(state,{from:'deck',to:'hand'});assert.equal(drawn.cardId,'c1');assert.deepEqual(state.deck,['c1']);
  assert.throws(()=>z.draw(drawn.zones,{from:'deck',to:'hand'}),{code:'EMPTY_ZONE'});
  const removed=z.chooseRandom(drawn.zones,{from:'hand',to:'discard',eligible:['c2','c3'],slot:'discard-1',sample:(slot,list)=>{assert.equal(slot,'discard-1');assert.deepEqual(list,['c3','c2']);return list[1];}});assert.deepEqual(removed.zones.discard,['c2']);assert.equal(z.validate(removed.zones),true);
  assert.throws(()=>z.chooseRandom(drawn.zones,{from:'hand',to:'discard',eligible:['c4'],slot:'x',sample:hooks.sample}),{code:'INVALID_CARD_RANDOM'});
  assert.equal(z.validate({...state,discard:['c1']}),false);
  const shuffled=z.shuffle(drawn.zones,{zone:'hand',slotPrefix:'round-shuffle',sample:hooks.sample});assert.deepEqual(shuffled.hand,['c2','c1','c3']);assert.equal(z.validate(shuffled),true);assert.deepEqual(drawn.zones.hand,['c3','c2','c1']);
});

test('phase schedule locks on phase entry, honors reordered waiting actors, keeps completed actors and terminal',()=>{
  const phases=createPhaseCycle({roundPhases:[{id:'collect',undoOnEnter:'lock'},{id:'reveal',undoOnEnter:'allow'}],turnPhases:[{id:'act',undoOnEnter:'allow'},{id:'auto',undoOnEnter:'lock'}],maxRounds:2});
  let r=phases.start(['a','b','c']);assert.equal(r.cycle.phaseId,'collect');assert.equal(r.undo,'lock');
  r=phases.advance(r.cycle,'collect');r=phases.advance(r.cycle,'reveal');assert.equal(r.cycle.active,'a');
  const reordered=phases.reorder(r.cycle,['c','a','b']);assert.equal(reordered.active,'a');r=phases.advance(reordered,'act');assert.equal(r.undo,'lock');
  r=phases.advance(r.cycle,'auto');assert.equal(r.cycle.active,'c');assert.deepEqual(r.cycle.completed,['a']);r=phases.advance(r.cycle,'act');r=phases.advance(r.cycle,'auto');assert.equal(r.cycle.active,'b');
  r=phases.advance(r.cycle,'act');r=phases.advance(r.cycle,'auto');assert.equal(r.cycle.round,2);assert.equal(r.cycle.phaseId,'collect');assert.deepEqual(r.cycle.completed,[]);
  r=phases.advance(r.cycle,'collect');r=phases.advance(r.cycle,'reveal');for(let i=0;i<3;i++){r=phases.advance(r.cycle,'act');r=phases.advance(r.cycle,'auto');}
  assert.equal(r.cycle.kind,'ended');assert.equal(r.cycle.outcome,'round-limit');assert.equal(r.undo,'lock');assert.equal(r.cycle.completed.length,3);assert.equal(phases.validate(r.cycle),true);assert.throws(()=>phases.advance(r.cycle,'auto'),{code:'PHASE_MISMATCH'});
});

function authorityFixture(){
  const resourceRules=createResourceRules({ap:{min:0,max:4},item:{min:0,max:2}});
  const phases=createPhaseCycle({roundPhases:[],turnPhases:[{id:'act',undoOnEnter:'allow'},{id:'auto',undoOnEnter:'lock'}],maxRounds:2});
  const zoneRules=createCardZones({cards:['card-a','card-b','card-c'],zones:{hand:{visibility:'owner',ownerId:'a'},discard:{visibility:'public',ownerId:null}}});
  const program=compilePrograms(catalog({roll:[apply('roll')],adjust:[choose('adjust','adjust-selected')],'adjust-selected':[apply('adjust'),choose('child','child-selected')],'child-selected':[apply('child')],finish:[apply('next'),choose('build','build-selected','lock')],'build-selected':[apply('build'),apply('next')],discard:[apply('discard')],plain:[apply('plain')],fault:[apply('fault')] }),{
    choices:{adjust:({binding})=>({ownerId:binding.actorId,options:[{id:'x',label:'X',data:'private'},{id:'y',label:'Y'}]}),child:({binding})=>({ownerId:binding.actorId,options:[{id:'z',label:'Z'}]}),build:({binding,state})=>({ownerId:binding.actorId,options:state.targets.map(id=>({id,label:id}))})},
    effects:{
      roll:({state,binding,sample,emit})=>{const result=sample('roll-'+state.ordinal++,[0,1,2,3]);state.log.push({target:binding.input.targetId,result});emit({kind:'ROLLED',audience:{type:'public'},payload:{result}});},
      adjust:({state,binding})=>{state.log.push(binding.choice.option.id);},child:({state,binding})=>{state.log.push(binding.choice.option.id);},
      next:({state,emit,lock})=>{const r=phases.advance(state.cycle,state.cycle.phaseId);state.cycle=r.cycle;if(r.undo==='lock')lock('phase-boundary');emit({...r.event,audience:{type:'public'}});if(state.cycle.phaseId==='act')state.ordinal=0;},
      build:({state,binding})=>{state.built.push(binding.choice.option.id);},
      discard:({state,sample,emit})=>{const r=zoneRules.chooseRandom(state.zones,{from:'hand',to:'discard',slot:'discard-'+state.ordinal++,sample});state.zones=r.zones;emit({kind:'CARD_DISCARDED',audience:{type:'public'},payload:{cardId:r.cardId}});},
      plain:({state})=>{state.log.push('plain');},fault:({state,sample,emit,reject})=>{state.log.push('bad');sample('bad',[1,2]);emit({kind:'BAD',audience:{type:'public'},payload:{}});reject('EFFECT_FAILED');}
    }
  });
  const methods=['ROLL','ADJUST','FINISH','DISCARD','PLAIN','FAULT'];const programNames=['roll','adjust','finish','discard','plain','fault'];
  const actions=methods.map((kind,i)=>({kind,program:programNames[i],label:kind,description:'Contract test',offer:kind,target:kind==='ROLL'?'id':'none',undo:'allow'}));
  let samples=0;
  const e=createProgramGame({actors:['a','b'],initialState:{cycle:phases.start(['a','b']).cycle,ordinal:0,log:[],built:[],targets:['first','second'],zones:{hand:['card-a','card-b','card-c'],discard:[]},balances:{a:{ap:4,item:2},b:{ap:4,item:2}}},programs:program,actions,
    offers:Object.fromEntries(methods.map(kind=>[kind,({actorId})=>({enabled:true,targets:kind==='ROLL'?[{id:'x',label:'X'},{id:'y',label:'Y'}]:[],costs:['ROLL','ADJUST','PLAIN','FAULT'].includes(kind)?[{actorId,resourceId:'ap',amount:-1}]:[]})])),
    validate:s=>phases.validate(s.cycle)&&zoneRules.validate(s.zones)&&Number.isSafeInteger(s.ordinal),terminal:s=>s.cycle.kind==='ended',authorizeAction:({state,actorId})=>state.cycle.phaseId==='act'&&state.cycle.active===actorId,allowUndo:()=>true,resources:{key:'balances',rules:resourceRules},project:(state,actorId)=>({cycle:state.cycle,log:state.log,built:state.built,zones:zoneRules.project(state.zones,actorId),balance:state.balances[actorId]}),randomIndex:({upperBound})=>(samples++,Math.min(1,upperBound-1))});
  let n=0;
  const run=(actorId,kind,payload={})=>e.dispatch(actorId,{actorId,kind,payload,commandId:'cmd-'+(++n),expectedRevision:e.view(actorId).revision});
  const ok=(...args)=>{const r=run(...args);assert.equal(r.status,'committed',JSON.stringify(r));return r;};
  const s=(actor='a')=>e.view(actor).state;
  return {e,run,ok,s,samples:()=>samples};
}

test('program adapter checks actor and target, spends cost atomically, preserves RNG across undo and alternate target',()=>{
  const {run,ok,s,samples,e}=authorityFixture();assert.equal(s('b').legalActions.length,0);assert.equal(run('b','ROLL',{targetId:'x'}).code,'NOT_AUTHORIZED');assert.equal(run('a','ROLL',{targetId:'bad'}).code,'INVALID_TARGET');
  ok('a','ROLL',{targetId:'x'});assert.equal(s().world.balance.ap,3);assert.deepEqual(s().world.log,[{target:'x',result:1}]);assert.equal(samples(),1);assert.equal(s().canUndo,true);assert.equal(s('b').canUndo,false);
  assert.ok(!e.history('b').some(x=>x.kind==='RESOURCE_CHANGED'));assert.ok(e.history('a').some(x=>x.kind==='RESOURCE_CHANGED'));
  ok('a','UNDO');assert.equal(s().world.balance.ap,4);ok('a','PLAIN');ok('a','ROLL',{targetId:'y'});assert.deepEqual(s().world.log,['plain',{target:'y',result:1}]);assert.equal(samples(),1);
  ok('a','UNDO');ok('a','UNDO');assert.equal(s().world.balance.ap,4);const before=e.checkpoint();assert.equal(run('a','FAULT').code,'EFFECT_FAILED');assert.deepEqual(e.checkpoint(),before);
});

test('program adapter resumes private choice, undoes child then parent, locks before automatic phase and at committed choice',()=>{
  const {run,ok,s,e}=authorityFixture();ok('a','ADJUST');assert.equal(s().world.balance.ap,3);const first=s().pendingChoice.choiceId;assert.deepEqual(s('b').pendingChoice,{choiceId:first,depth:1,ownerId:'a',undo:'allow'});assert.doesNotMatch(JSON.stringify(s()),/private|frames|binding/);assert.equal(run('b','ANSWER_CHOICE',{choiceId:first,optionId:'x'}).code,'NOT_AUTHORIZED');
  assert.equal(run('a','ROLL',{targetId:'x'}).code,'NOT_AUTHORIZED');ok('a','ANSWER_CHOICE',{choiceId:first,optionId:'x'});const child=s().pendingChoice.choiceId;assert.notEqual(child,first);ok('a','ANSWER_CHOICE',{choiceId:child,optionId:'z'});assert.deepEqual(s().world.log,['x','z']);
  ok('a','UNDO');assert.equal(s().pendingChoice.choiceId,child);ok('a','UNDO');assert.equal(s().pendingChoice.choiceId,first);ok('a','UNDO');assert.equal(s().pendingChoice,null);assert.equal(s().world.balance.ap,4);
  ok('a','PLAIN');ok('a','FINISH');assert.equal(s().world.cycle.phaseId,'auto');assert.equal(s().canUndo,false);assert.equal(run('a','UNDO').code,'NOT_AUTHORIZED');const pending=s().pendingChoice;assert.equal(pending.undo,'lock');assert.equal(run('b','ANSWER_CHOICE',{choiceId:pending.choiceId,optionId:'second'}).code,'NOT_AUTHORIZED');ok('a','ANSWER_CHOICE',{choiceId:pending.choiceId,optionId:'second'});assert.deepEqual(s().world.built,['second']);assert.equal(s().world.cycle.active,'b');assert.equal(s().pendingChoice,null);assert.equal(run('b','UNDO').code,'NOT_AUTHORIZED');assert.ok(e.history('a').some(x=>x.kind==='PHASE_ENTERED'&&x.payload.phaseId==='auto'));
});

test('random card move uses engine ledger, no opponent hand leak and no reroll after undo',()=>{
  const {ok,s,samples,e}=authorityFixture();assert.deepEqual(s('b').world.zones.hand,{count:3});ok('a','DISCARD');assert.deepEqual(s().world.zones.discard.cards,['card-b']);ok('a','UNDO');assert.deepEqual(s().world.zones.hand.cards,['card-a','card-b','card-c']);ok('a','DISCARD');assert.deepEqual(s().world.zones.discard.cards,['card-b']);assert.equal(samples(),1);assert.deepEqual(e.history('b').filter(e=>e.kind==='CARD_DISCARDED').map(e=>e.payload.cardId),['card-b','card-b']);
});

test('content registry rejects unresolved skill/program/asset references and derives ongoing effects in authority order',()=>{
  const programs=compilePrograms(catalog({passive:[],reveal:[]}));
  const base={schemaVersion:1,gameId:'unit-content',version:'1.0.0',collections:{units:[{id:'u',label:'Unit',assetId:'a',abilities:[{id:'effect',trigger:'ongoing',program:'passive'}],references:[{collection:'items',id:'i'}]}],items:[{id:'i',label:'Item',abilities:[{id:'effect',trigger:'reveal',program:'reveal'}]}]}};
  const options={programs,assetIds:['a'],triggerIds:['ongoing','reveal'],validators:{units:x=>x.references.length===1}};
  const content=compileContentCatalog(base,options);assert.equal(content.lookup('units','u').assetId,'a');
  const instances=[{collection:'units',id:'u',instanceId:'second',actorId:'b'},{collection:'units',id:'u',instanceId:'first',actorId:'a'}];
  assert.deepEqual(content.triggered('ongoing',instances).map(x=>[x.actorId,x.instanceId,x.program]),[['b','second','passive'],['a','first','passive']]);
  const missing=structuredClone(base);missing.collections.units[0].abilities[0].program='not-found';assert.throws(()=>compileContentCatalog(missing,options),{code:'UNKNOWN_ABILITY_REFERENCE'});
  assert.throws(()=>compileContentCatalog(base,{...options,assetIds:[]}),{code:'UNKNOWN_ASSET'});
  const broken=structuredClone(base);broken.collections.items=[];assert.throws(()=>compileContentCatalog(broken,options),{code:'UNKNOWN_CONTENT_REFERENCE'});
  const duplicate=structuredClone(base);duplicate.collections.units.push(duplicate.collections.units[0]);assert.throws(()=>compileContentCatalog(duplicate,options),{code:'INVALID_CONTENT_DEFINITION'});
  const returned=content.lookup('units','u');returned.abilities.length=0;assert.equal(content.lookup('units','u').abilities.length,1);
  assert.throws(()=>content.triggered('ongoing',[instances[0],instances[0]]),{code:'INVALID_TRIGGER_INPUT'});
});

test('generic program authority completes every configured turn and refuses post-terminal commands',()=>{
  const {ok,run,s,e}=authorityFixture();for(let round=1;round<=2;round++)for(const actor of ['a','b']){
    assert.equal(s(actor).world.cycle.active,actor);assert.equal(s(actor).world.cycle.round,round);ok(actor,'FINISH');const pending=s(actor).pendingChoice;ok(actor,'ANSWER_CHOICE',{choiceId:pending.choiceId,optionId:'first'});
  }
  assert.equal(s().terminal,true);assert.equal(s('b').terminal,true);assert.equal(s().world.cycle.outcome,'round-limit');assert.deepEqual(s().legalActions,[]);assert.equal(s('b').canUndo,false);assert.equal(run('b','UNDO').code,'NOT_AUTHORIZED');assert.equal(run('a','FINISH').code,'NOT_AUTHORIZED');assert.equal(e.history('a').filter(x=>x.kind==='GAME_ENDED').length,1);
});

test('new generic adapter uses actual authenticated room protocol through final choice and terminal',async t=>{
  // Test-only metadata and handlers exist only in memory; no production game/catalog added.
  const phases=createPhaseCycle({roundPhases:[],turnPhases:[{id:'decision',undoOnEnter:'lock'}],maxRounds:1});
  const programs=compilePrograms(catalog({decision:[choose('options','complete')],complete:[apply('complete')]}),{
    choices:{options:({binding})=>({ownerId:binding.actorId,options:[{id:'one',label:'One',data:'private-value'},{id:'two',label:'Two'}]})},
    effects:{complete:({state,binding,lock,emit})=>{state.answers.push({actorId:binding.actorId,optionId:binding.choice.option.id});const step=phases.advance(state.cycle,'decision');state.cycle=step.cycle;if(step.undo==='lock')lock('phase-boundary');emit({...step.event,audience:{type:'public'}});}}
  });
  const release={gameId:'unit-rules',modeId:'multiplayer',version:'1.0.0',createEngine:({members})=>{
    const actors=members.map(x=>x.id);return createProgramGame({actors,initialState:{cycle:phases.start(actors).cycle,answers:[]},programs,actions:[{kind:'DECIDE',label:'Decide',description:'Contract test only',offer:'decision',program:'decision',target:'none',undo:'allow'}],offers:{decision:()=>({enabled:true,targets:[],costs:[]})},validate:s=>phases.validate(s.cycle)&&Array.isArray(s.answers),project:(s,id)=>({cycle:s.cycle,answers:s.answers.filter(a=>a.actorId===id)}),terminal:s=>s.cycle.kind==='ended',authorizeAction:({state,actorId})=>state.cycle.active===actorId,allowUndo:()=>true,randomIndex:()=>0});
  }};
  const service=createRoomService({catalog:{schemaVersion:1,games:[{id:'unit-rules',title:'Unit rules',description:'Contract test only',status:'available',modes:[{id:'multiplayer',label:'Multiplayer',availability:'available',minPlayers:2,maxPlayers:2}]}]},policies:[{gameId:'unit-rules',modeId:'multiplayer',settings:[]}],releases:[release]});
  const server=createPreviewServer({roomService:service});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const baseUrl=new URL('http://127.0.0.1:'+server.address().port+'/api/'),a=createRoomClient({baseUrl}),b=createRoomClient({baseUrl});
  const host=await a.create({gameId:'unit-rules',modeId:'multiplayer',capacity:2,displayName:'Host',settings:{}}),guest=await b.join({roomId:host.receipt.roomId,inviteSecret:host.inviteSecret,displayName:'Guest'});
  const auth=x=>({roomId:x.receipt.roomId,seatToken:x.seatToken});await assert.rejects(b.start(auth(guest)),{code:'HOST_ONLY'});await a.start(auth(host));
  let n=0;const read=(client,seat)=>client.game({...auth(seat),afterRevision:0});
  async function send(client,seat,kind,payload={}){const v=(await read(client,seat)).view.revision;return client.command({...auth(seat),command:{kind,payload,expectedRevision:v,commandId:'http-'+(++n)}});}
  for(const [client,seat,other,otherSeat] of [[a,host,b,guest],[b,guest,a,host]]){
    assert.equal((await send(client,seat,'DECIDE')).receipt.status,'committed');const pending=(await read(client,seat)).view.state.pendingChoice;
    assert.equal(pending.ownerId,seat.receipt.sessionId);const otherView=(await read(other,otherSeat)).view.state;assert.ok(!Object.hasOwn(otherView.pendingChoice,'options'));assert.doesNotMatch(JSON.stringify(otherView),/private-value|frames|binding/);
    assert.equal((await send(other,otherSeat,'ANSWER_CHOICE',{choiceId:pending.choiceId,optionId:'one'})).receipt.code,'NOT_AUTHORIZED');
    assert.equal((await send(client,seat,'ANSWER_CHOICE',{choiceId:pending.choiceId,optionId:'two'})).receipt.status,'committed');
  }
  const av=(await read(a,host)).view,bv=(await read(b,guest)).view;assert.equal(av.state.terminal,true);assert.equal(bv.state.terminal,true);assert.equal(av.revision,bv.revision);assert.equal(av.state.world.answers.length,1);assert.equal(bv.state.world.answers.length,1);assert.equal((await send(b,guest,'UNDO')).receipt.code,'NOT_AUTHORIZED');
});
