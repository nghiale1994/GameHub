import test from 'node:test';
import assert from 'node:assert/strict';
import { createSetupBuilder,compilePrograms,compileContentCatalog,compileTopology,createBoardRules,createResourceRules,createPhaseCycle,createGameAssembly } from '../packages/rule-engine/index.js';
import { createPublicSelection,submitPublicSelection,finalizePublicSelection } from '../packages/game-flow/public-selection.js';
import { createRoomService } from '../server/room-service.mjs';
import { createPreviewServer } from '../scripts/serve.mjs';
import { createRoomClient } from '../src/hub/room-client.js';
import { mountGameView } from '../src/runtime/game-view.js';
import { createAssetResolver } from '../src/runtime/asset-pack.js';
import { mountDotwView,reduceDotwDigitalFlowPresentation } from '../src/games/dotw/0.1.0-dev.1/view-bindings.js';
import { createDotwMultiplayerAuthority } from '../packages/games/dotw/multiplayer-authority.js';
import { createDotwMultiplayerRelease } from '../packages/games/dotw/multiplayer-release.node.js';
import { createDotwDigitalAuthority,dotwDigitalFlowKey } from '../packages/games/dotw/digital-authority.js';
import { dotwBuildOrder,dotwRandomHandTransfer,dotwMandatoryPassiveTrigger } from '../packages/games/dotw/digital-instructions.js';
import { compileDotwPassiveSources } from '../packages/games/dotw/passive-sources.js';
import { readFile } from 'node:fs/promises';

// Neutral, in-memory setup-contract data only. No product scenario or game data.
const tiles=['left','right','third','fourth'].map((id,x)=>({id,x,y:0,label:id,terrainId:'ground'}));
const topologyData={schemaVersion:1,id:'setup-grid',version:'1.0.0',tiles,edges:[{id:'link',from:'left',to:'right',kind:'adjacent',cost:1,bidirectional:true}]};
const topology=compileTopology(topologyData);
const boardSpec={terrains:{ground:{moveExtra:0,capacities:{token:1}}},pieceTypes:{token:{layer:'token',size:1,terrains:null}},counters:{marker:{min:0,max:3,visibility:'public'},secret:{min:0,max:3,visibility:'private'}}};
const boardRules=createBoardRules({topology,...boardSpec});
const resourceRules=createResourceRules({ap:{min:0,max:5}}),phaseRules=createPhaseCycle({roundPhases:[],turnPhases:[{id:'act',undoOnEnter:'lock'}],maxRounds:2});
const stub=compilePrograms({schemaVersion:1,id:'defs',version:'1.0.0',programs:{noop:[]}},{}),contentData={schemaVersion:1,gameId:'setup-contract',version:'1.0.0',collections:{pieces:[{id:'token',label:'Token',abilities:[]}],cards:['alpha','beta','gamma'].map(id=>({id,label:id,abilities:[]}))}},content=compileContentCatalog(contentData,{programs:stub,assetIds:[],triggerIds:[]});
const zone=(id,visibility,shuffle,cards)=>({id,visibility,shuffle,cards}),card=(definitionId,count)=>({definitionId,count});
const profile=(optionId,group,tileId)=>({optionId,group,pieces:[{definitionId:'token',tileId,data:{}}],balances:{ap:3},zones:[zone('deck','count',true,[card('alpha',2),card('beta',1)]),zone('hand','owner',false,[])],deals:[{from:'deck',to:'hand',count:2}]});
const plan={schemaVersion:1,id:'setup-plan',version:'1.0.0',turnOrder:'random-first',shared:{pieces:[],terrainOverrides:{},counterOverrides:{left:{marker:1}},zones:[zone('hidden','hidden',true,[card('gamma',2)]),zone('pool','public',false,[card('gamma',1)])],deals:[]},profiles:[profile('one','g1','left'),profile('two','g2','right'),profile('conflict','g3','left'),profile('three','g3','third'),profile('four','g4','fourth')]};
const compile=(p=plan,presentBoard)=>createSetupBuilder({plan:p,content,boardRules,resourceRules,phaseRules,...(presentBoard?{presentBoard}:{})});
const allocation=(actors)=>createPublicSelection({selectionId:'setup',participants:actors.map(actorId=>({actorId,options:['one','two','conflict','three','four']})),groupByOption:{one:'g1',two:'g2',conflict:'g3',three:'g3',four:'g4'}});
function choose(s,actorId,optionId){return submitPublicSelection(s,{selectionId:'setup',actorId,optionId});}
function ready(actors=['a','b'],second='two'){return finalizePublicSelection(choose(choose(allocation(actors),actors[0],'one'),actors[1],second));}

test('setup builder validates content refs, allocates unique instances, initial board/resources and private cards, samples deterministic setup order',()=>{
  const builder=compile(),prepared=builder.prepare(ready(),['a','b']),events=[],slots=[];
  const world=prepared.build({sample:(slot,domain)=>{slots.push(slot);return domain.at(-1);},emit:e=>events.push(e)});
  assert.ok(prepared.validate(world));assert.deepEqual(world.board.pieces.map(p=>[p.ownerId,p.tileId]),[['a','left'],['b','right']]);assert.equal(world.board.cells.left.counters.marker,1);assert.deepEqual(world.phase.order,['b','a']);assert.equal(world.phase.active,'b');assert.equal(world.accounts.a.ap,3);
  assert.deepEqual(Object.values(world.zones).map(x=>x.length).sort(),[1,1,1,2,2,2]);assert.equal(Object.keys(world.cards).length,9);assert.equal(new Set(Object.values(world.zones).flat()).size,9);
  const projected=prepared.projectCards(world,'b');assert.deepEqual(projected['p1-hand'],{count:2});assert.equal(projected['p2-hand'].cards.length,2);assert.deepEqual(projected['shared-hidden'],{hidden:true});assert.equal(projected['shared-pool'].cards[0].definitionId,'gamma');
  assert.equal(events.filter(e=>e.kind==='SETUP_SHUFFLED').length,2);assert.equal(events.filter(e=>e.kind==='SETUP_DEALT').length,2);assert.ok(!JSON.stringify(events).includes('card-'));assert.ok(slots.includes('setup-first-player'));
  assert.deepEqual(prepared.build({sample:(_slot,d)=>d.at(-1),emit:()=>{}}),world);
  const corrupt=structuredClone(world);corrupt.cards['card-1'].definitionId='alpha';assert.equal(prepared.validate(corrupt),false);
});

test('setup compiler rejects unknown definitions, invalid deals, incomplete allocation and conflicting placement before RNG',()=>{
  const bad=structuredClone(plan);bad.profiles[0].zones[0].cards[0].definitionId='unknown';assert.throws(()=>compile(bad),{code:'UNKNOWN_CONTENT_DEFINITION'});
  const badDeal=structuredClone(plan);badDeal.profiles[0].deals[0].count=4;assert.throws(()=>compile(badDeal),{code:'INVALID_SETUP_DEAL'});
  const builder=compile();assert.throws(()=>builder.prepare(allocation(['a','b']),['a','b']),{code:'SETUP_NOT_FINALIZED'});assert.throws(()=>builder.prepare(ready(['a','b'],'conflict'),['a','b']),{code:'INVALID_BOARD_STATE'});
});

test('setup presentation explicitly projects empty layout and visible placement steps; no implicit raw board publication',()=>{
  const events=[],builder=compile(plan,({board})=>{const projected=boardRules.project(board,'public');return [{kind:'SETUP_BOARD_READY',audience:{type:'public'},payload:{board:{...projected,pieces:[]}}},...projected.pieces.map(p=>({kind:'PIECE_PLACED',audience:{type:'public'},payload:{pieceId:p.id,definitionId:p.definitionId,tileId:p.tileId,ownerId:p.ownerId}}))];});
  builder.prepare(ready(),['a','b']).build({sample:(_s,d)=>d[0],emit:e=>events.push(e)});assert.equal(events[0].kind,'SETUP_BOARD_READY');assert.equal(events[0].payload.board.pieces.length,0);assert.deepEqual(events.slice(1,3).map(e=>e.kind),['PIECE_PLACED','PIECE_PLACED']);assert.equal(events[3].kind,'SETUP_SHUFFLED');assert.ok(!JSON.stringify(events).includes('card-'));
  const invalid=compile(plan,()=>[{kind:'UNSAFE',audience:{type:'public'},payload:{}}]);assert.throws(()=>invalid.prepare(ready(),['a','b']).build({sample:(_s,d)=>d[0],emit:()=>{}}),{code:'INVALID_SETUP_PRESENTATION'});
});

test('same setup data scales to three and four seats with isolated hands and full order',()=>{
  for(const n of [3,4]){const actors=['a','b','c','d'].slice(0,n),ids=['one','two','three','four'];let s=allocation(actors);for(let i=0;i<n;i++)s=choose(s,actors[i],ids[i]);const prepared=compile().prepare(finalizePublicSelection(s),actors),world=prepared.build({sample:(_slot,d)=>d[0],emit:()=>{}});assert.ok(prepared.validate(world));assert.equal(world.board.pieces.length,n);assert.equal(Object.keys(world.cards).length,3+3*n);assert.deepEqual(world.phase.order,actors);for(let i=0;i<n;i++){const v=prepared.projectCards(world,actors[i]);for(let j=0;j<n;j++)assert.equal(Object.hasOwn(v['p'+(j+1)+'-hand'],'cards'),i===j);}}
});

// Test-only data and trusted callbacks; the authority is the shared production
// assembly, not a second implementation of setup, terminal or projection.
const presentMap=p=>({...p,layout:'axial',tiles:p.tiles.map(t=>({...t,terrainId:'R',assetId:'terrain-forest'}))});
const visibility={visiblePiece:()=>true,pieceData:()=>null,visibleCounter:()=>false};
const publicEvent=payload=>[{audience:{type:'public'},payload}];
const action=(kind,program,target='none',undo='allow')=>({kind,label:kind,description:'Contract',offer:program,program,target,undo});
const apply=(handler,args)=>({op:'apply',handler,...(args===undefined?{}:{args})});
function definition(n){
  return {schemaVersion:1,gameId:'setup-contract',version:'1.0.0',board:{topology:topologyData,...boardSpec},resources:{ap:{min:0,max:5}},phases:{roundPhases:[],turnPhases:[{id:'act',undoOnEnter:'lock'}],maxRounds:2},setup:plan,content:contentData,assetIds:[],triggerIds:[],edgeDefinitions:[{id:'seal',slot:'test',visibility:'owner'}],
    programs:{schemaVersion:1,id:'setup-programs',version:'1.0.0',programs:{play:[apply('play')],finish:[apply('phase-finish',{outcome:'complete'})],advance:[apply('phase-advance',{expectedPhase:'act'})],random:[apply('card-random',{from:'p'+n+'-hand',to:'shared-pool',empty:'reject'})],mark:[apply('edge-marker-upsert',{marker:{id:'mark',edgeId:'link',definitionId:'seal',ownerId:{$ref:'binding.actorId'},data:{secret:'private'}}})]}},
    actions:[action('PLAY_CARD','play','id'),action('END','finish','none','lock'),action('ADVANCE','advance'),action('RANDOM_CARD','random'),action('MARK','mark')]};
}
function policy(){
  const ownHand=(state,actorId)=>state.identity?.assignments.find(a=>a.actorId===actorId)?.zones.hand;
  const basic=(enabled=true,costs=[],randomness='none')=>({enabled,costs,targets:[],randomness});
  return {
    selectionOptions:({profiles})=>profiles.map(p=>p.optionId),optionLabel:x=>x,
    handlers:env=>({effects:{play:({state,binding,emit})=>{
      const from=ownHand(state,binding.actorId),to=state.identity.sharedZones.pool,cardId=binding.input.targetId;
      state.zones=env.getPrepared(state).cardRules.move(state.zones,{from,to,cardId}).zones;
      emit({kind:'CARD_MOVED',audience:{type:'public'},payload:{from,to,cardId}});
    }},offers:{
      play:({state,actorId})=>{const targets=state.zones[ownHand(state,actorId)].map(id=>({id,label:id}));return {...basic(targets.length>0),targets};},
      finish:()=>basic(),advance:()=>basic(),
      random:({state,actorId})=>basic(actorId===env.actors.at(-1)&&state.zones[ownHand(state,actorId)].length>0,[{actorId,resourceId:'ap',amount:-1}],'sample'),
      mark:()=>basic()
    }}),
    authorizeAction:({state,actorId})=>state.phase.active===actorId,
    allowUndo:()=>true,initialExtra:()=>({}),validateExtra:({state})=>Object.keys(state.extra).length===0,
    boardVisibility:()=>visibility,presentMarker:({marker})=>({label:marker.definitionId}),initialEdgeMarkers:()=>[],
    projectExtra:({state})=>({publicAp:Object.fromEntries(Object.entries(state.accounts).map(([id,x])=>[id,x.ap]))}),
    present:({kind,payload})=>kind==='EDGE_MARKER_CHANGED'?[]:publicEvent(payload),
    presentBoard:({board})=>{const b=presentMap(boardRules.project(board,'public',visibility));return [{kind:'SETUP_BOARD_READY',audience:{type:'public'},payload:{board:{...b,pieces:[]}}},...b.pieces.map(p=>({kind:'PIECE_PLACED',audience:{type:'public'},payload:{pieceId:p.id,definitionId:p.definitionId,tileId:p.tileId,ownerId:p.ownerId}}))];}
  };
}
function authority(members){
  return createGameAssembly({definition:definition(members.length),policy:policy()}).createEngine({members,settings:{},randomIndex:({upperBound})=>upperBound-1});
}
const members=[{id:'a',displayName:'A'},{id:'b',displayName:'B'}];
function assembled(d=definition(2),p=policy(),randomIndex=({upperBound})=>upperBound-1){
  return createGameAssembly({definition:d,policy:p}).createEngine({members,settings:{},randomIndex});
}
function dispatch(engine){
  let serial=0;
  return (actorId,kind,payload={})=>engine.dispatch(actorId,{actorId,kind,payload,commandId:'assembly-'+(++serial),expectedRevision:engine.view(actorId).revision});
}
const world=(e,id)=>e.view(id).state.world;
const pickBoth=send=>{assert.equal(send('a','SELECT_FACTION',{targetId:'one'}).status,'committed');assert.equal(send('b','SELECT_FACTION',{targetId:'two'}).status,'committed');assert.equal(send('a','START_SETUP').status,'committed');};

test('assembly rejects version skew, missing privacy policy, reserved instructions and bad content references',()=>{
  const skew=definition(2);skew.content={...skew.content,version:'1.0.1'};assert.throws(()=>assembled(skew),{code:'INVALID_ASSEMBLY_VERSION'});
  const missing=policy();delete missing.boardVisibility;assert.throws(()=>assembled(definition(2),missing),{code:'MISSING_GAME_POLICY'});
  const program=definition(2);program.programs.programs.play=[{op:'call',program:'assembly-start'}];assert.throws(()=>assembled(program),{code:'RESERVED_ASSEMBLY_PROGRAM'});
  const handler=policy();handler.handlers=()=>({effects:{'card-move':()=>{}}});assert.throws(()=>assembled(definition(2),handler),{code:'ASSEMBLY_HANDLER_COLLISION'});
  const asset=structuredClone(definition(2));asset.content.collections.cards[0].assetId='not-approved';assert.throws(()=>assembled(asset),{code:'UNKNOWN_ASSET'});
  const ability=structuredClone(definition(2));ability.triggerIds=['reveal'];ability.content.collections.cards[0].abilities=[{id:'bad',trigger:'reveal',program:'assembly-start'}];assert.throws(()=>assembled(ability),{code:'UNKNOWN_ABILITY_REFERENCE'});
  const badCard=structuredClone(definition(2));badCard.setup.profiles[0].zones[0].cards[0].definitionId='unknown';assert.throws(()=>assembled(badCard),{code:'UNKNOWN_CONTENT_DEFINITION'});
});

test('assembly public selections may change and clear, enforce group exclusivity and host-only setup; private projection is explicit',()=>{
  const p=policy();p.boardVisibility=({viewerId})=>({visiblePiece:piece=>piece.ownerId===viewerId,pieceData:()=>null,visibleCounter:()=>false});
  p.presentBoard=()=>[];
  const e=assembled(definition(2),p),send=dispatch(e);
  assert.equal(send('a','SELECT_FACTION',{targetId:'three'}).status,'committed');
  assert.equal(world(e,'b').publicSelection.participants.find(x=>x.actorId==='a').selected,'three');
  assert.equal(send('b','SELECT_FACTION',{targetId:'conflict'}).status,'rejected');
  assert.equal(send('a','CLEAR_FACTION').status,'committed');
  assert.equal(world(e,'b').publicSelection.participants.find(x=>x.actorId==='a').selected,null);
  assert.equal(send('a','SELECT_FACTION',{targetId:'one'}).status,'committed');
  assert.equal(send('b','SELECT_FACTION',{targetId:'two'}).status,'committed');
  assert.equal(send('b','START_SETUP').status,'rejected');
  assert.equal(send('a','START_SETUP').status,'committed');
  for(const id of ['a','b']){
    const v=world(e,id);assert.deepEqual(v.board.pieces.map(x=>x.ownerId),[id]);assert.ok(v.board.tiles.every(t=>!Object.hasOwn(t.counters,'secret')));
    assert.deepEqual(v.resources,{ap:3});assert.ok(!Object.hasOwn(v,'identity'));assert.ok(!Object.hasOwn(v,'rng'));assert.ok(!Object.hasOwn(v,'zones'));assert.ok(!Object.hasOwn(v,'accounts'));
    assert.equal(v.cards[id==='a'?'p2-hand':'p1-hand'].count,2);assert.ok(!Object.hasOwn(v.cards[id==='a'?'p2-hand':'p1-hand'],'cards'));
  }
  assert.equal(send('a','CLEAR_FACTION').status,'rejected');
  assert.equal(send('a','UNDO').status,'rejected');
});

test('assembly consumes AP and samples a card once across undo; edge projection is owner-only; next phase blocks earlier undo',()=>{
  let calls=0;
  const e=assembled(definition(2),policy(),({upperBound})=>{calls++;return upperBound-1;}),send=dispatch(e);pickBoth(send);
  const before=calls,initial=world(e,'b').cards['p2-hand'].cards;
  assert.equal(send('a','RANDOM_CARD').status,'rejected');
  assert.equal(send('b','RANDOM_CARD').status,'committed');const chosen=world(e,'b').cards['shared-pool'].cards.at(-1).id;
  assert.equal(calls,before+1);assert.equal(world(e,'b').resources.ap,2);assert.ok(initial.some(c=>c.id===chosen));
  assert.equal(send('b','UNDO').status,'committed');assert.equal(world(e,'b').resources.ap,3);assert.deepEqual(world(e,'b').cards['p2-hand'].cards,initial);
  assert.equal(send('b','RANDOM_CARD').status,'committed');assert.equal(calls,before+1);assert.equal(world(e,'a').cards['shared-pool'].cards.at(-1).id,chosen);
  assert.equal(send('b','MARK').status,'committed');assert.deepEqual(world(e,'a').board.edgeMarkers,[]);assert.equal(world(e,'b').board.edgeMarkers[0].label,'seal');assert.ok(!Object.hasOwn(world(e,'b').board.edgeMarkers[0],'data'));
  assert.equal(send('b','ADVANCE').status,'committed');assert.equal(world(e,'a').phase.active,'a');assert.equal(send('b','UNDO').status,'rejected');assert.equal(send('a','UNDO').status,'rejected');
  assert.equal(send('a','END').status,'committed');assert.equal(e.view('b').state.terminal,true);
});
test('real HTTP setup: failed board allocation rolls back public finalization; corrected selection atomically builds board/decks and enters turn, terminal lock',async t=>{
  const gameId='setup-contract',roomService=createRoomService({catalog:{schemaVersion:1,games:[{id:gameId,title:'Contract',description:'Contract only',status:'available',modes:[{id:'multiplayer',label:'Multiplayer',availability:'available',minPlayers:2,maxPlayers:2}]}]},policies:[{gameId,modeId:'multiplayer',settings:[]}],releases:[{gameId,modeId:'multiplayer',version:'1.0.0',createEngine:({members})=>authority(members)}]});
  const server=createPreviewServer({roomService});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));const baseUrl=new URL('http://127.0.0.1:'+server.address().port+'/api/'),clients=[createRoomClient({baseUrl}),createRoomClient({baseUrl})];
  const host=await clients[0].create({gameId,modeId:'multiplayer',capacity:2,displayName:'Host',settings:{}}),guest=await clients[1].join({roomId:host.receipt.roomId,inviteSecret:host.inviteSecret,displayName:'Guest'}),seats=[host,guest];const auth=i=>({roomId:host.receipt.roomId,seatToken:seats[i].seatToken});await clients[0].start(auth(0));
  let n=0;const read=i=>clients[i].game({...auth(i),afterRevision:0});const send=async(i,kind,payload={})=>clients[i].command({...auth(i),command:{kind,payload,expectedRevision:(await read(i)).view.revision,commandId:'setup-'+(++n)}});
  assert.equal((await send(0,'SELECT_FACTION',{targetId:'one'})).receipt.status,'committed');assert.equal((await send(1,'SELECT_FACTION',{targetId:'conflict'})).receipt.status,'committed');
  assert.equal((await send(0,'START_SETUP')).receipt.code,'INVALID_BOARD_STATE');const rejected=await read(0);assert.equal(rejected.view.revision,2);assert.equal(rejected.view.state.world.board,null);assert.equal(rejected.view.state.world.publicSelection.phase,'collecting');assert.ok(!rejected.events.some(e=>e.kind==='PUBLIC_SELECTION_FINALIZED'));
  assert.equal((await send(1,'SELECT_FACTION',{targetId:'two'})).receipt.status,'committed');assert.equal((await send(0,'START_SETUP')).receipt.status,'committed');const h=await read(0),g=await read(1);assert.equal(h.view.state.world.publicSelection.phase,'finalized');assert.equal(h.view.state.world.board.pieces.length,2);assert.equal(h.view.state.world.phase.active,guest.receipt.sessionId);assert.equal(h.view.state.world.cards['p1-hand'].cards.length,2);assert.deepEqual(g.view.state.world.cards['p1-hand'],{count:2});assert.equal(g.events.filter(e=>e.kind==='SETUP_COMPLETED').length,1);assert.equal((await send(0,'UNDO')).receipt.status,'rejected');
  assert.equal((await send(1,'END')).receipt.status,'committed');assert.equal((await read(0)).view.state.terminal,true);assert.equal((await send(1,'UNDO')).receipt.status,'rejected');
});

class Element {
  constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.style={setProperty(){}};this.hidden=false;this.disabled=false;this.open=false;this.className='';this.listeners=new Map();this._text='';this.classList={add:n=>{this.className=[...new Set([...this.className.split(/\s+/),n])].join(' ');},remove:n=>{this.className=this.className.split(/\s+/).filter(x=>x!==n).join(' ');}};}
  get textContent(){return this._text+this.children.map(x=>x.textContent).join('');}set textContent(x){this._text=String(x);this.children=[];}
  append(...x){for(const n of x){n.parent=this;this.children.push(n);}}replaceChildren(...x){this._text='';this.children=[];this.append(...x);}remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);}setAttribute(k,v){this.attributes[k]=String(v);}addEventListener(k,v){this.listeners.set(k,v);}click(){assert.equal(this.disabled,false);this.listeners.get('click')?.();}showModal(){this.open=true;}close(){this.open=false;}
}
function find(node,fn){if(fn(node))return node;for(const n of node.children){const result=find(n,fn);if(result)return result;}return null;}
const byAction=(p,id)=>find(p.root,n=>n.dataset.action===id);
const byActor=(p,id)=>find(p.root,n=>n.dataset.actor===id);
const wait=async(fn,label)=>{for(let i=0;i<300;i++){if(fn())return;await new Promise(r=>setTimeout(r,10));}throw Error('Timeout '+label);};

// A deterministic scheduler makes every intermediate render observable, rather
// than racing a real animation timer. Real commands still go over loopback HTTP.
function scheduler(){
  let serial=0;const jobs=new Map();
  return {
    schedule(fn){const id=++serial;jobs.set(id,fn);return id;},
    cancel(id){jobs.delete(id);},
    step(){assert.equal(jobs.size,1);const [id,fn]=jobs.entries().next().value;jobs.delete(id);fn();}
  };
}
function findAll(node,fn){return [...(fn(node)?[node]:[]),...node.children.flatMap(n=>findAll(n,fn))];}
const describeSetup=(s,id)=>{
  const w=s.world,seat=w.roster.findIndex(r=>r.id===id)+1,own=w.cards?.['p'+seat+'-hand'];
  return {phase:w.phase?.phaseId??'setup',publicSelection:w.publicSelection,roster:w.roster.map(r=>({...r,detail:w.phase?'AP '+w.extra.publicAp[r.id]:''})),board:w.board?presentMap(w.board):null,hand:own?{actionKind:'PLAY_CARD',label:'Tay bài',cards:own.cards.map(c=>({id:c.id,label:c.id}))}:null,result:'Complete'};
};

for(const dotw of [false,true])for(const capacity of [2,3,4])test((dotw?'DOTW development adapter: ':'shared view: ')+'real '+capacity+'-seat HTTP setup and DOM presentation: staged board, private hands, play/undo and terminal',async t=>{
  const gameId='setup-contract',roomService=createRoomService({catalog:{schemaVersion:1,games:[{id:gameId,title:'Contract',description:'Test only',status:'available',modes:[{id:'multiplayer',label:'Multiplayer',availability:'available',minPlayers:2,maxPlayers:4}]}]},policies:[{gameId,modeId:'multiplayer',settings:[]}],releases:[{gameId,modeId:'multiplayer',version:'1.0.0',createEngine:({members})=>authority(members)}]});
  const server=createPreviewServer({roomService});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const baseUrl=new URL('http://127.0.0.1:'+server.address().port+'/api/'),clients=Array.from({length:capacity},()=>createRoomClient({baseUrl}));
  const host=await clients[0].create({gameId,modeId:'multiplayer',capacity,displayName:'Host',settings:{}}),seats=[host];
  for(let i=1;i<capacity;i++)seats.push(await clients[i].join({roomId:host.receipt.roomId,inviteSecret:host.inviteSecret,displayName:'Guest '+i}));
  const auth=i=>({roomId:host.receipt.roomId,seatToken:seats[i].seatToken});await clients[0].start(auth(0));
  const packBase=new URL('../src/games/dotw/0.1.0-dev.1/',import.meta.url),pack=JSON.parse(await readFile(new URL('asset-pack.json',packBase),'utf8')),resolver=createAssetResolver(pack,packBase);
  const mountView=(root,context,options)=>dotw?mountDotwView(root,context,{...options,pack,base:packBase}):mountGameView(root,context,options);
  const old=globalThis.document;globalThis.document={createElement:tag=>new Element(tag),head:new Element('head')};const players=[],renderErrors=[];
  t.after(()=>{for(const p of players){p.abort.abort();p.instance.dispose();}globalThis.document=old;});
  for(let i=0;i<capacity;i++){
    const root=new Element('section'),abort=new AbortController(),timer=scheduler();let serial=0;
    const instance=mountView(root,{sessionId:seats[i].receipt.sessionId,signal:abort.signal,read:cursor=>clients[i].game({...auth(i),afterRevision:cursor}),submit:command=>clients[i].command({...auth(i),command})},{describe:describeSetup,setupActions:{select:'SELECT_FACTION',clear:'CLEAR_FACTION',finalize:'START_SETUP'},assetResolver:resolver,eventLabel:e=>e.kind,sessionOptions:{pollSchedule:()=>1,pollCancel:()=>{},presentationSchedule:timer.schedule,presentationCancel:timer.cancel,makeCommandId:()=> 'ui-'+i+'-'+(++serial),onError:e=>renderErrors.push(e)}});
    players.push({root,abort,instance,timer});
  }
  const snapshot=p=>p.instance.snapshot(),active=players.at(-1),actorId=i=>seats[i].receipt.sessionId;
  const sync=async rev=>{
    await Promise.all(players.map(p=>p.instance.refresh()));
    await wait(()=>players.every(p=>p.root.dataset.revision===String(rev)&&!snapshot(p).sending),'rev '+rev);
    assert.deepEqual(renderErrors,[]);
  };
  const drain=p=>{let i=0;while(snapshot(p).busy){assert.ok(++i<100);p.timer.step();}};
  const settle=async rev=>{await sync(rev);players.forEach(drain);assert.ok(players.every(p=>snapshot(p).canInteract));};
  const click=(p,id)=>{const e=byAction(p,id);assert.ok(e,'missing '+id);e.click();};
  const command=async(p,id,rev)=>{click(p,id);await wait(()=>p.root.dataset.revision===String(rev),'command '+id);await sync(rev);};
  await settle(0);
  for(let i=0;i<capacity;i++){
    await command(players[i],'faction-'+['one','two','three','four'][i],i+1);players.forEach(drain);
  }
  assert.equal(byAction(players[0],'START_SETUP').disabled,false);
  assert.ok(players.slice(1).every(p=>byAction(p,'START_SETUP').disabled));
  click(players[0],'START_SETUP');assert.equal(players[0].root.dataset.revision,String(capacity));
  await command(players[0],'commit',capacity+1);
  for(let i=0;i<capacity;i++){
    const p=players[i],w=snapshot(p).authoritative.state.world;
    assert.equal(w.board.pieces.length,capacity);
    assert.equal(w.phase.active,actorId(capacity-1));
    assert.deepEqual(w.phase.order,[actorId(capacity-1),...seats.slice(0,-1).map(x=>x.receipt.sessionId)]);
    assert.deepEqual(w.cards['shared-hidden'],{hidden:true});
    assert.equal(w.cards['shared-pool'].count,1);
    for(let j=0;j<capacity;j++){
      assert.deepEqual(w.cards['p'+(j+1)+'-deck'],{count:1});
      assert.equal(w.cards['p'+(j+1)+'-hand'].count,2);
      assert.equal(Object.hasOwn(w.cards['p'+(j+1)+'-hand'],'cards'),i===j);
    }
    const read=await clients[i].game({...auth(i),afterRevision:capacity});
    assert.ok(!JSON.stringify(read.events).includes('card-'));
    let placed=0,readySeen=false,deals=0,steps=0;
    while(snapshot(p).busy){
      assert.ok(++steps<100);const kind=snapshot(p).currentEvent.kind;
      assert.equal(p.root.dataset.phase,'resolving');assert.equal(snapshot(p).canInteract,false);
      assert.equal(byAction(p,'open-hand'),null);assert.equal(byAction(p,'END'),null);
      assert.equal(byAction(p,'undo'),null);assert.doesNotMatch(p.root.textContent,/AP 3/);
      assert.equal(findAll(p.root,n=>n.className==='gh-hand-card').length,0);
      if(kind==='SETUP_BOARD_READY'){readySeen=true;assert.ok(find(p.root,n=>n.className.split(/\s+/).includes('gh-hex-stage')));assert.equal(findAll(p.root,n=>n.dataset.asset==='terrain-forest').length,4);}
      if(kind==='PIECE_PLACED')placed++;
      if(kind==='SETUP_DEALT')deals++;
      assert.equal(findAll(p.root,n=>n.dataset.action?.startsWith('piece-')).length,placed);
      p.timer.step();
    }
    assert.ok(readySeen);assert.equal(placed,capacity);assert.equal(deals,capacity);
    assert.equal(p.root.dataset.phase,'play');assert.match(p.root.textContent,/AP 3/);
    assert.equal(findAll(p.root,n=>n.className==='gh-hand-card').length,2);
    const own=w.cards['p'+(i+1)+'-hand'].cards;
    assert.deepEqual(findAll(p.root,n=>n.dataset.action?.startsWith('hand-')).map(n=>n.dataset.action),own.map(c=>'hand-'+c.id));
    assert.equal(byAction(p,'open-hand').disabled,i!==capacity-1);
    assert.equal(byAction(p,'undo').disabled,true);
  }
  // Reload gets current private projection, not old setup events.
  const reloadRoot=new Element('section'),reloadAbort=new AbortController(),reloadTimer=scheduler();
  const reload=mountView(reloadRoot,{sessionId:actorId(0),signal:reloadAbort.signal,read:cursor=>clients[0].game({...auth(0),afterRevision:cursor}),submit:()=>{throw Error('Unexpected command');}},{describe:describeSetup,setupActions:{select:'SELECT_FACTION',clear:'CLEAR_FACTION',finalize:'START_SETUP'},assetResolver:resolver,sessionOptions:{pollSchedule:()=>1,pollCancel:()=>{},presentationSchedule:reloadTimer.schedule,presentationCancel:reloadTimer.cancel,onError:e=>renderErrors.push(e)}});
  t.after(()=>{reloadAbort.abort();reload.dispose();});await reload.refresh();assert.equal(reloadRoot.dataset.phase,'play');assert.equal(reload.snapshot().busy,false);reloadAbort.abort();
  const card=snapshot(active).authoritative.state.world.cards['p'+capacity+'-hand'].cards[0].id;
  click(active,'open-hand');assert.equal(find(active.root,n=>n.tagName==='dialog').open,true);
  await command(active,'hand-'+card,capacity+2);
  for(const p of players){
    assert.equal(byAction(p,'open-hand'),null);assert.equal(find(p.root,n=>n.tagName==='dialog').open,false);drain(p);
    assert.ok(snapshot(p).authoritative.state.world.cards['shared-pool'].cards.some(c=>c.id===card));
  }
  assert.equal(snapshot(active).authoritative.state.world.cards['p'+capacity+'-hand'].count,1);
  await command(active,'undo',capacity+3);players.forEach(drain);
  assert.ok(snapshot(active).authoritative.state.world.cards['p'+capacity+'-hand'].cards.some(c=>c.id===card));
  assert.ok(players.every(p=>!snapshot(p).authoritative.state.world.cards['shared-pool'].cards.some(c=>c.id===card)));
  click(active,'END');await command(active,'commit',capacity+4);
  for(const p of players){
    assert.equal(p.root.dataset.phase,'resolving');assert.equal(find(p.root,n=>n.className==='gh-result').hidden,true);
    assert.equal(byAction(p,'open-hand'),null);drain(p);
    assert.equal(p.root.dataset.phase,'terminal');assert.equal(find(p.root,n=>n.className==='gh-result').hidden,false);
    assert.equal(byAction(p,'undo').disabled,true);
  }
  assert.deepEqual(renderErrors,[]);
});

test('assembly: live passive changes legal quote and fixed/random outcome; undo restores the source, cost, board and sampled result',()=>{
  const d=definition(2),p=policy();
  d.ruleQueries={schemaVersion:1,queries:[
    {id:'cost',type:'integer',bounds:{min:0,max:5,mode:'clamp'},layers:[{id:'adjust',operations:['add']}],groups:[]},
    {id:'impact',type:'integer',bounds:{min:0,max:3,mode:'clamp'},layers:[{id:'prevent',operations:['set']}],groups:[]}
  ],modifiers:[
    {id:'discount',query:'cost',layer:'adjust',priority:0,operation:'add',value:-1},
    {id:'fixed-zero',query:'impact',layer:'prevent',priority:0,operation:'set',value:0}
  ]};
  p.ruleQueries={sources:({state,query,context})=>state.edgeMarkers.filter(m=>m.ownerId===context.actorId).map(m=>({id:m.id,modifierId:query==='cost'?'discount':'fixed-zero'}))};
  d.programs.programs.measure=[
    apply('rule-query',{query:'impact',base:2,context:{actorId:{$ref:'binding.actorId'}},store:'impact'}),
    {op:'branch',predicate:'zero-impact',then:'fixed-impact',else:'random-impact'},
    apply('counter-delta',{tileId:'right',counterId:'marker',amount:{$ref:'memory.result'}})
  ];
  d.programs.programs['fixed-impact']=[apply('random-sample',{candidates:[0],store:'result'})];
  d.programs.programs['random-impact']=[apply('random-sample',{candidates:[1,2],store:'result'})];
  d.actions.push(action('MEASURE','measure'));
  const baseHandlers=p.handlers;
  p.handlers=env=>{const h=baseHandlers(env);return {...h,predicates:{'zero-impact':({state})=>state.rng.values.impact===0},offers:{...h.offers,measure:({state,actorId})=>{
    const context={actorId},cost=env.resolveRuleQuery({query:'cost',state,base:2,context}).value,impact=env.resolveRuleQuery({query:'impact',state,base:2,context}).value;
    return {enabled:true,costs:[{actorId,resourceId:'ap',amount:-cost}],targets:[],randomness:impact===0?'none':'roll'};
  }}};};
  const basePresent=p.present;
  p.present=({kind,payload,binding,...rest})=>kind==='RULE_QUERY_RESOLVED'?[{audience:{type:'controllers',ids:[binding.actorId]},payload:{query:payload.query,result:payload.result}}]:basePresent({kind,payload,binding,...rest});
  let draws=0;const e=assembled(d,p,({upperBound})=>{draws++;return upperBound-1;}),send=dispatch(e);pickBoth(send);const setupDraws=draws;
  const offer=()=>e.view('b').state.legalActions.find(a=>a.kind==='MEASURE'),counter=()=>world(e,'b').board.tiles.find(t=>t.id==='right').counters.marker;
  assert.equal(offer().costs[0].amount,-2);assert.equal(offer().randomness,'roll');
  assert.equal(send('b','MARK').status,'committed');assert.equal(offer().costs[0].amount,-1);assert.equal(offer().randomness,'none');
  assert.equal(send('b','MEASURE').status,'committed');assert.equal(draws,setupDraws);assert.equal(counter(),0);assert.equal(world(e,'b').resources.ap,2);
  assert.ok(e.history('b').some(x=>x.kind==='FIXED_RESULT'));assert.ok(!e.history('a').some(x=>x.kind==='RULE_QUERY_RESOLVED'));assert.ok(!JSON.stringify(e.history('b')).includes('modifierId'));
  assert.equal(send('b','UNDO').status,'committed');assert.equal(world(e,'b').resources.ap,3);
  assert.equal(send('b','UNDO').status,'committed');assert.equal(offer().costs[0].amount,-2);
  assert.equal(send('b','MEASURE').status,'committed');assert.equal(counter(),2);assert.equal(world(e,'b').resources.ap,1);assert.equal(draws,setupDraws+1);
  assert.equal(send('b','UNDO').status,'committed');assert.equal(counter(),0);assert.equal(send('b','MEASURE').status,'committed');assert.equal(counter(),2);assert.equal(draws,setupDraws+1);
  const bad=structuredClone(d);bad.programs.programs.measure[0].args.query='missing';assert.throws(()=>assembled(bad,p),{code:'UNKNOWN_RULE_QUERY'});
});

test('assembly query conflict after cost debit rolls back all state, events, and memory atomically',()=>{
  const d=definition(2),p=policy();
  d.ruleQueries={schemaVersion:1,queries:[{id:'test',type:'integer',bounds:{min:0,max:5,mode:'reject'},layers:[{id:'replace',operations:['set']}],groups:[]}],modifiers:[{id:'replace',query:'test',layer:'replace',priority:0,operation:'set',value:1}]};
  p.ruleQueries={sources:()=>[{id:'one',modifierId:'replace'},{id:'two',modifierId:'replace'}]};
  d.programs.programs.random=[apply('counter-delta',{tileId:'right',counterId:'marker',amount:1}),apply('rule-query',{query:'test',base:2,context:{},store:'result'})];
  const e=assembled(d,p),send=dispatch(e);pickBoth(send);const before=e.checkpoint();
  assert.equal(send('b','RANDOM_CARD').code,'AMBIGUOUS_MODIFIER_ORDER');
  assert.deepEqual(e.checkpoint(),before);
});

function digitalDefinition(n){
  const d=structuredClone(definition(n));
  d.phases={roundPhases:[{id:'collect',undoOnEnter:'lock'},{id:'reveal',undoOnEnter:'lock'}],turnPhases:[{id:'act',undoOnEnter:'allow'},{id:'auto',undoOnEnter:'lock'}],maxRounds:2};
  delete d.programs.programs.advance;d.actions=d.actions.filter(a=>a.kind!=='ADVANCE');
  d.programs.programs['reveal-first']=[{op:'choose',provider:'reveal-choice',program:'reorder-live',single:'prompt',empty:'reject',undo:'allow'}];
  d.programs.programs['reorder-live']=[apply('reorder-test')];
  d.programs.programs['reveal-other']=[apply('counter-delta',{tileId:'right',counterId:'marker',amount:1})];
  d.programs.programs['automatic-test']=[{op:'choose',provider:'auto-choice',program:'auto-result',single:'prompt',empty:'reject',undo:'allow'}];
  d.programs.programs['auto-result']=[apply('counter-delta',{tileId:'left',counterId:'marker',amount:0})];
  return d;
}
const digitalFlow={collectPhase:'collect',revealPhase:'reveal',actionPhase:'act',automaticPhase:'auto',revealPrograms:['reveal-first','reveal-other'],automaticProgram:'automatic-test'};
function digitalPolicy(){
  const p=policy(),handlers=p.handlers;
  p.digitalCardOptions=({state,actorId})=>state.zones[state.identity.assignments.find(a=>a.actorId===actorId).zones.hand];
  p.digitalCardLabel=({cardId})=>'Card '+cardId;
  p.digitalCardPublicView=({cardId})=>({id:cardId,label:'Card '+cardId});
  p.digitalRevealProgram=({actors,actorId})=>actorId===actors.at(-1)?'reveal-first':actorId===actors[0]?'reveal-other':null;
  p.digitalCanEndActions=()=>true;
  const choices=({binding})=>({ownerId:binding.actorId,options:[{id:'go',label:'Continue'}]});
  p.handlers=env=>{const h=handlers(env);return {...h,effects:{...h.effects,'reorder-test':({state,emit})=>{
    const order=[env.actors[1],...env.actors.filter(a=>a!==env.actors[1])];
    state.phase=env.phaseRules.reorder(state.phase,order);
    emit({kind:'TURN_ORDER_CHANGED',audience:{type:'public'},payload:{order}});
  }},choices:{'reveal-choice':choices,'auto-choice':choices}};};
  return p;
}
const digitalAuthority=(seats,d=digitalDefinition(seats.length),p=digitalPolicy())=>createDotwDigitalAuthority({definition:d,policy:p,flow:digitalFlow}).createEngine({members:seats,settings:{},randomIndex:({upperBound})=>upperBound-1});

// Existing neutral test setup, not game content. Independent test modifier
// definitions exercise the user-approved digital lifetime/scope contract.
function passiveDigitalDefinition(n){
  const d=digitalDefinition(n);
  for(const p of d.setup.profiles){
    const definitionId=p.optionId==='one'?'beta':p.optionId==='two'?'alpha':'gamma';
    p.zones.find(z=>z.id==='deck').cards=[card(definitionId,3)];
    p.zones.push(zone('active','public',false,[]));
  }
  d.setup.shared.zones.push(zone('grave','public',false,[]));
  d.assetIds=['ability-ongoing'];
  d.ruleQueries={schemaVersion:1,queries:[
    {id:'cost',type:'integer',bounds:{min:0,max:5,mode:'clamp'},layers:[{id:'discount',operations:['add']}],groups:[]},
    {id:'needs-roll',type:'boolean',layers:[{id:'prevention',operations:['and']}],groups:[]}
  ],modifiers:[
    {id:'own-discount',query:'cost',layer:'discount',priority:0,operation:'add',value:-1},
    {id:'group-discount',query:'cost',layer:'discount',priority:0,operation:'add',value:-1},
    {id:'fixed',query:'needs-roll',layer:'prevention',priority:0,operation:'and',value:false}
  ]};
  const flow={...digitalFlow,afterRevealProgram:'move-revealed',passiveBindings:[
    {id:'own-test',cardDefinitionId:'alpha',modifierIds:['own-discount','fixed'],scope:'owner',liveZones:['hand','active'],label:'Owner test passive',assetId:'ability-ongoing'},
    {id:'group-test',cardDefinitionId:'beta',modifierIds:['group-discount'],scope:'all',liveZones:['hand','active'],label:'Group test passive',assetId:'ability-ongoing'}
  ]};
  d.programs.programs['move-revealed']=[apply('move-selected')];
  d.programs.programs['reveal-first'].unshift(apply('probe-passives'));
  d.programs.programs.measure=[
    apply('rule-query',{query:'needs-roll',base:true,context:{actorId:{$ref:'binding.actorId'}},store:'roll'}),
    {op:'branch',predicate:'needs-roll',then:'random-measure',else:'fixed-measure'},
    apply('counter-delta',{tileId:'left',counterId:'marker',amount:{$ref:'memory.measure'}})
  ];
  d.programs.programs['random-measure']=[apply('random-sample',{candidates:[0,1],store:'measure'})];
  d.programs.programs['fixed-measure']=[apply('random-sample',{candidates:[0],store:'measure'})];
  d.programs.programs['remove-source']=[apply('remove-passive-source'),apply('probe-passives')];
  d.actions.push(action('MEASURE','measure'),action('REMOVE_SOURCE','remove-source'));
  return {d,flow};
}
function passiveDigitalPolicy(){
  const p=digitalPolicy(),old=p.handlers,show=p.present;
  p.present=ctx=>ctx.kind==='RULE_QUERY_RESOLVED'?[]:show(ctx);
  p.handlers=env=>{
    const h=old(env);
    const measure=(state,actorId)=>{
      const context={actorId},cost=env.resolveRuleQuery({query:'cost',state,base:3,context}).value,roll=env.resolveRuleQuery({query:'needs-roll',state,base:true,context}).value;
      return {enabled:true,costs:[{actorId,resourceId:'ap',amount:-cost}],targets:[],randomness:roll?'roll':'none'};
    };
    const selected=(state,id)=>state.extra[dotwDigitalFlowKey].selection.participants.find(p=>p.actorId===id).selected;
    const move=(state,emit,from,to,cardId)=>{
      state.zones=env.getPrepared(state).cardRules.move(state.zones,{from,to,cardId}).zones;
      emit({kind:'CARD_MOVED',audience:{type:'public'},payload:{from,to,cardId}});
    };
    return {...h,effects:{...h.effects,
      'move-selected':({state,emit})=>{for(const a of state.identity.assignments)move(state,emit,a.zones.hand,a.zones.active,selected(state,a.actorId));},
      'remove-passive-source':({state,binding,emit})=>{
        const a=state.identity.assignments.find(a=>a.actorId===binding.actorId);
        move(state,emit,a.zones.active,state.identity.sharedZones.grave,selected(state,a.actorId));
      },
      'probe-passives':({state,emit})=>emit({kind:'PASSIVE_PROBE',audience:{type:'public'},payload:{values:env.actors.map(actorId=>{
        const q=measure(state,actorId);return {actorId,cost:-q.costs[0].amount,randomness:q.randomness};
      })}})
    },predicates:{...h.predicates,'needs-roll':({state})=>state.rng.values.roll===true},
      offers:{...h.offers,measure:({state,actorId})=>measure(state,actorId),'remove-source':({state,actorId})=>{
        const a=state.identity.assignments.find(a=>a.actorId===actorId);
        return {enabled:state.zones[a.zones.active].includes(selected(state,actorId)),costs:[],targets:[],randomness:'none'};
      }}};
  };
  return p;
}
function passiveDigitalAuthority(seats,config=passiveDigitalDefinition(seats.length),p=passiveDigitalPolicy(),randomIndex=({upperBound})=>upperBound-1){
  return createDotwDigitalAuthority({definition:config.d,policy:p,flow:config.flow}).createEngine({members:seats,settings:{},randomIndex});
}
function orderedDigitalDefinition(n){
  const d=digitalDefinition(n);
  d.setup.shared.zones.push(zone('grave','public',false,[]));
  // Existing neutral fixture assigns its active test actor to p2.
  d.programs.programs.random=[dotwRandomHandTransfer({from:'p2-hand',to:'shared-grave',empty:'reject'})];
  d.programs.programs['automatic-test']=[dotwBuildOrder({provider:'ordered-tiles',program:'ordered-tile'}),apply('counter-delta',{tileId:'fourth',counterId:'marker',amount:1})];
  d.programs.programs['ordered-tile']=[
    apply('counter-delta',{tileId:{$ref:'binding.choice.option.id'},counterId:'marker',amount:1}),
    {op:'branch',predicate:'need-child',then:'ordered-child'}
  ];
  d.programs.programs['ordered-child']=[{op:'choose',provider:'auto-choice',program:'auto-result',single:'prompt',empty:'reject',undo:'allow'}];
  return d;
}
function orderedDigitalPolicy(){
  const p=digitalPolicy(),handlers=p.handlers,present=p.present;
  p.present=ctx=>{
    if(ctx.kind==='CARD_RANDOM_SELECTED')return publicEvent({count:ctx.payload.count,method:ctx.payload.method,displaySource:'hand'});
    if(ctx.kind==='CARD_MOVED'&&ctx.payload.to==='shared-grave')return publicEvent({...ctx.payload,displayDestination:'fallen'});
    return present(ctx);
  };
  p.handlers=env=>{
    const h=handlers(env);
    return {...h,offers:{...h.offers,random:({state,actorId})=>({enabled:actorId===env.actors[1]&&state.zones['p2-hand'].length>0,costs:[{actorId,resourceId:'ap',amount:-1}],targets:[],randomness:'sample'})},predicates:{...h.predicates,'need-child':({binding})=>binding.choice.option.id==='right'},
      choices:{...h.choices,'ordered-tiles':({state,binding})=>({
        ownerId:binding.actorId,
        // A later board change would produce a different set. The engine must
        // freeze these candidates before the first commit, not call again.
        options:(state.board.cells.right.counters.marker<=1?['left','right','third']:['fourth']).map(id=>({id,label:id,data:'private-order-metadata'}))
      })}};
  };
  return p;
}
const flowView=(e,id)=>world(e,id).extra[dotwDigitalFlowKey];
function digitalPick(e,actors,send){
  for(let i=0;i<actors.length;i++)assert.equal(send(actors[i],'SELECT_FACTION',{targetId:['one','two','three','four'][i]}).status,'committed');
  assert.equal(send(actors[0],'START_SETUP').status,'committed');
}
const legal=(e,id,kind)=>e.view(id).state.legalActions.find(a=>a.kind===kind);
const answer=(e,id,send)=>{const c=e.view(id).state.pendingChoice;return send(id,'ANSWER_CHOICE',{choiceId:c.choiceId,optionId:'go'});};

test('DOTW digital authority: private simultaneous choice, live ordered reveal, per-seat status and automatic undo boundary',()=>{
  const actors=['a','b','c'],e=digitalAuthority(actors.map(id=>({id,displayName:id}))),send=dispatch(e);digitalPick(e,actors,send);
  const options=actors.map(id=>legal(e,id,'SELECT_CARD').targets[0].id);
  assert.equal(send('a','SELECT_CARD',{targetId:options[1]}).status,'rejected');
  assert.equal(send('a','SELECT_CARD',{targetId:options[0]}).status,'committed');
  const guest=flowView(e,'b').selection;
  assert.equal(guest.participants[0].status,'submitted');assert.ok(!Object.hasOwn(guest.participants[0],'selected'));assert.ok(!Object.hasOwn(guest.participants[0],'options'));
  assert.ok(!JSON.stringify(e.history('b')).includes(options[0]));assert.equal(send('a','SELECT_CARD',{targetId:options[0]}).status,'rejected');
  assert.equal(send('a','UNDO').status,'rejected');assert.equal(send('b','PLAY_CARD',{targetId:options[1]}).status,'rejected');
  assert.equal(send('b','SELECT_CARD',{targetId:options[1]}).status,'committed');
  assert.equal(send('c','SELECT_CARD',{targetId:options[2]}).status,'committed');
  assert.deepEqual(flowView(e,'a').selection.participants.map(p=>p.selected),options);assert.deepEqual(flowView(e,'a').revealedCards.map(r=>r.card.id),options);
  const pending=e.view('a').state.pendingChoice;assert.equal(pending.ownerId,'c');assert.ok(!Object.hasOwn(pending,'options'));
  assert.deepEqual(e.view('a').state.effectBatches[0].actorStatuses.map(s=>[s.actorId,s.status]),[['c','processing'],['a','waiting'],['b','waiting']]);
  assert.equal(answer(e,'a',send).status,'rejected');assert.equal(answer(e,'c',send).status,'committed');
  assert.deepEqual(world(e,'a').phase.order,['b','a','c']);assert.equal(world(e,'a').phase.active,'b');
  const starts=e.history('a').filter(x=>x.kind==='EFFECT_STARTED').map(x=>x.payload.actorStatuses.find(s=>s.status==='processing').actorId);
  assert.deepEqual(starts,['c','b','a']);assert.ok(e.history('a').some(x=>x.kind==='EFFECT_BATCH_ORDERED'));assert.equal(world(e,'a').board.tiles.find(t=>t.id==='right').counters.marker,1);
  const target=legal(e,'b','PLAY_CARD').targets[0].id;assert.equal(send('b','PLAY_CARD',{targetId:target}).status,'committed');assert.equal(e.view('b').state.canUndo,true);
  assert.equal(send('b','END_ACTIONS').status,'committed');assert.equal(world(e,'a').phase.phaseId,'auto');assert.equal(send('b','UNDO').status,'rejected');
  assert.equal(answer(e,'b',send).status,'committed');assert.equal(world(e,'a').phase.active,'a');assert.equal(send('b','UNDO').status,'rejected');
  assert.equal(send('a','END_ACTIONS').status,'committed');assert.equal(answer(e,'a',send).status,'committed');
  assert.equal(send('c','END_ACTIONS').status,'committed');assert.equal(answer(e,'c',send).status,'committed');
  assert.equal(world(e,'a').phase.round,2);assert.equal(world(e,'a').phase.phaseId,'collect');assert.ok(flowView(e,'a').selection.participants.every(p=>p.status==='waiting'));
});

test('DOTW digital authority rejects phase bypass, missing automatic lock and hidden card options',()=>{
  const seats=members,d=digitalDefinition(2);d.programs.programs.play.push(apply('phase-advance',{expectedPhase:'act'}));assert.throws(()=>digitalAuthority(seats,d),{code:'RESERVED_DIGITAL_FLOW'});
  const bad=digitalDefinition(2);bad.phases.turnPhases[1].undoOnEnter='allow';assert.throws(()=>digitalAuthority(seats,bad),{code:'INVALID_DIGITAL_PHASES'});
  const p=digitalPolicy();p.digitalCardOptions=({state})=>state.zones['shared-hidden'];
  const e=digitalAuthority(seats,digitalDefinition(2),p),send=dispatch(e);
  assert.equal(send('a','SELECT_FACTION',{targetId:'one'}).status,'committed');assert.equal(send('b','SELECT_FACTION',{targetId:'two'}).status,'committed');
  const before=e.checkpoint();assert.equal(send('a','START_SETUP').code,'INVALID_DIGITAL_CARD_OPTIONS');assert.deepEqual(e.checkpoint(),before);
});

for(const mode of ['base','ordered','passive','retirement','quotes','deck'])test('DOTW digital flow integrates real HTTP room, guide and hand modal, private commit and timed reveal statuses'+(mode==='ordered'?' and locked ordered map choices':mode==='passive'?' and passive scope/lifetime UI':mode==='retirement'?' and timed retirement UI':mode==='quotes'?' and action quote UI':mode==='deck'?' and automatic deck presentation':''),async t=>{
  const ordered=mode==='ordered',passive=mode==='passive',retirement=mode==='retirement',quotes=mode==='quotes',deck=mode==='deck';
  const gameId='setup-contract',capacity=3,roomService=createRoomService({catalog:{schemaVersion:1,games:[{id:gameId,title:'Contract',description:'Test only',status:'available',modes:[{id:'multiplayer',label:'Multiplayer',availability:'available',minPlayers:2,maxPlayers:4}]}]},policies:[{gameId,modeId:'multiplayer',settings:[]}],releases:[{gameId,modeId:'multiplayer',version:'1.0.0',createEngine:({members})=>ordered?digitalAuthority(members,orderedDigitalDefinition(capacity),orderedDigitalPolicy()):passive?passiveDigitalAuthority(members):retirement?digitalAuthority(members,retirementDefinition(capacity),retirementPolicy()):quotes?quotedAuthority(members):deck?deckAuthority(members):digitalAuthority(members)}]});
  const server=createPreviewServer({roomService});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const baseUrl=new URL('http://127.0.0.1:'+server.address().port+'/api/'),clients=Array.from({length:capacity},()=>createRoomClient({baseUrl}));
  const host=await clients[0].create({gameId,modeId:'multiplayer',capacity,displayName:'Host',settings:{}}),seats=[host];
  for(let i=1;i<capacity;i++)seats.push(await clients[i].join({roomId:host.receipt.roomId,inviteSecret:host.inviteSecret,displayName:'Guest '+i}));
  const auth=i=>({roomId:host.receipt.roomId,seatToken:seats[i].seatToken});await clients[0].start(auth(0));
  const packBase=new URL('../src/games/dotw/0.1.0-dev.1/',import.meta.url),pack=JSON.parse(await readFile(new URL('asset-pack.json',packBase),'utf8'));
  const old=globalThis.document;globalThis.document={createElement:tag=>new Element(tag),head:new Element('head')};const players=[],errors=[];
  t.after(()=>{for(const p of players){p.abort.abort();p.instance.dispose();}globalThis.document=old;});
  for(let i=0;i<capacity;i++){
    const root=new Element('section'),abort=new AbortController(),timer=scheduler();let serial=0;
    const instance=mountDotwView(root,{sessionId:seats[i].receipt.sessionId,signal:abort.signal,read:cursor=>clients[i].game({...auth(i),afterRevision:cursor}),submit:command=>clients[i].command({...auth(i),command})},{pack,base:packBase,describe:describeSetup,setupActions:{select:'SELECT_FACTION',clear:'CLEAR_FACTION',finalize:'START_SETUP'},sessionOptions:{pollSchedule:()=>1,pollCancel:()=>{},presentationSchedule:timer.schedule,presentationCancel:timer.cancel,makeCommandId:()=> 'digital-ui-'+i+'-'+(++serial),onError:e=>errors.push(e)}});
    players.push({root,abort,instance,timer});
  }
  const snap=p=>p.instance.snapshot(),person=i=>seats[i].receipt.sessionId;
  const sync=async rev=>{await Promise.all(players.map(p=>p.instance.refresh()));await wait(()=>players.every(p=>p.root.dataset.revision===String(rev)&&!snap(p).sending),'digital rev '+rev);assert.deepEqual(errors,[]);};
  const drain=p=>{let n=0;while(snap(p).busy){assert.ok(++n<100);p.timer.step();}};
  const settle=async rev=>{await sync(rev);players.forEach(drain);assert.ok(players.every(p=>snap(p).canInteract));};
  const click=(p,id)=>{const el=byAction(p,id);assert.ok(el,'Missing '+id);el.click();};
  const command=async(p,id,rev)=>{click(p,id);await wait(()=>p.root.dataset.revision===String(rev),'digital command '+id);await sync(rev);};
  await settle(0);
  for(let i=0;i<capacity;i++){await command(players[i],'faction-'+['one','two','three'][i],i+1);players.forEach(drain);}
  click(players[0],'START_SETUP');await command(players[0],'commit',4);players.forEach(drain);
  const ownCards=players.map((p,i)=>snap(p).authoritative.state.world.cards['p'+(i+1)+'-hand'].cards);
  const before=snap(players[0]).authoritative.revision;
  click(players[0],'open-hand');click(players[0],'hand-'+ownCards[0][0].id);
  await wait(()=>byAction(players[0],'hand-commit')!==null,'staged modal commit');
  assert.equal(snap(players[0]).authoritative.revision,before);
  assert.equal(find(players[0].root,n=>n.tagName==='dialog').open,true);
  click(players[0],'hand-cancel-stage');assert.equal(snap(players[0]).staged,null);
  click(players[0],'hand-'+ownCards[0][1].id);await wait(()=>byAction(players[0],'hand-commit')!==null,'changed in modal');
  await command(players[0],'hand-commit',5);players.forEach(drain);
  assert.match(byActor(players[1],person(0)).textContent,/Da chon bai/);
  const seen=snap(players[1]).authoritative.state.world.extra[dotwDigitalFlowKey].selection.participants.find(p=>p.actorId===person(0));
  assert.ok(!Object.hasOwn(seen,'selected'));assert.ok(!Object.hasOwn(seen,'options'));assert.deepEqual(snap(players[1]).authoritative.state.world.extra[dotwDigitalFlowKey].revealedCards,[]);
  if(passive)assert.equal(findAll(players[1].root,node=>node.className==='gh-ongoing-item').length,0);
  click(players[1],'SELECT_CARD');click(players[1],'target-'+ownCards[1][0].id);await wait(()=>byAction(players[1],'commit')!==null,'guide commit');await command(players[1],'commit',6);players.forEach(drain);
  click(players[2],'open-hand');click(players[2],'hand-'+ownCards[2][0].id);await wait(()=>byAction(players[2],'hand-commit')!==null,'last choice');await command(players[2],'hand-commit',7);
  for(const p of players){
    let didReveal=false,didStart=false,didPassive=false,n=0;
    while(snap(p).busy){
      assert.ok(++n<100);assert.equal(byAction(p,'open-hand'),null);assert.equal(byAction(p,'choice-go'),null);
      const event=snap(p).currentEvent;
      if(event.kind==='SELECTION_REVEALED'){didReveal=true;assert.equal(findAll(p.root,node=>node.className==='gh-revealed-card').length,capacity);if(passive)assert.equal(findAll(p.root,node=>node.className==='gh-ongoing-item').length,0);}
      if(event.kind==='DIGITAL_PASSIVES_CHANGED'){
        didPassive=true;
        assert.equal(findAll(p.root,node=>node.className==='gh-ongoing-item').length,2);
        assert.ok(find(byActor(p,person(0)),node=>node.dataset.asset==='ability-group'));
        assert.equal(find(byActor(p,person(1)),node=>node.dataset.asset==='ability-group'),null);
        assert.ok(find(byActor(p,person(1)),node=>node.dataset.asset==='ability-ongoing'));
      }
      if(event.kind==='EFFECT_STARTED'){didStart=true;assert.equal(snap(p).display.state.effectBatches[0].actorStatuses.find(r=>r.actorId===person(2)).status,'processing');assert.ok(find(byActor(p,person(2)),node=>node.className==='gh-effect-status'));}
      p.timer.step();
    }
    assert.ok(didReveal&&didStart);if(passive)assert.ok(didPassive);
  }
  assert.equal(byAction(players[0],'choice-go'),null);assert.ok(byAction(players[2],'choice-go'));
  await command(players[2],'choice-go',8);
  for(const p of players){
    const started=[];while(snap(p).busy){const ev=snap(p).currentEvent;if(ev.kind==='EFFECT_STARTED')started.push(ev.payload.actorStatuses.find(r=>r.status==='processing').actorId);p.timer.step();}
    assert.deepEqual(started,[person(1),person(0)]);assert.equal(snap(p).authoritative.state.world.phase.active,person(1));
  }
  let rev=8;
  if(quotes){
    const p=players[1],other=players[0];
    assert.equal(byAction(other,'USE_TOOL'),null);
    click(p,'USE_TOOL');
    const left=byAction(p,'target-left'),right=byAction(p,'target-right');
    assert.ok(left&&right);assert.match(left.textContent,/1 AP/);assert.match(right.textContent,/2 AP/);
    assert.ok(find(left,n=>n.dataset.asset==='item-maps'));assert.match(right.textContent,/Tung xuc xac test/);
    assert.doesNotMatch(left.textContent,/Tung xuc xac test/);
    assert.match(right.textContent,/quay l.* sau h/);
    assert.equal(byAction(p,'target-third'),null);assert.equal(byAction(p,'target-fourth'),null);
    click(p,'target-right');assert.ok(byAction(p,'commit'));assert.equal(snap(p).authoritative.revision,rev);
    click(p,'cancel-stage');click(p,'USE_TOOL');
    await command(p,'target-left',++rev);
    for(const player of players){
      let fixed=false;
      while(snap(player).busy){
        if(snap(player).currentEvent.kind==='FIXED_RESULT')fixed=true;
        assert.equal(byAction(player,'USE_TOOL'),null);player.timer.step();
      }
      assert.ok(fixed);
    }
    assert.equal(snap(p).authoritative.state.world.resources['item-maps'],0);
    assert.equal(snap(p).authoritative.state.world.resources.ap,2);
    await command(p,'undo',++rev);players.forEach(drain);
    assert.equal(snap(p).authoritative.state.world.resources['item-maps'],1);
    click(p,'USE_TOOL');click(p,'target-right');await command(p,'commit',++rev);
    players.forEach(drain);assert.equal(byAction(p,'undo').disabled,true);
    assert.equal(snap(p).authoritative.state.world.resources.ap,1);
  }
  if(retirement){
    const p=players[1],finished=player=>byActor(player,person(1)).className.split(/\s+/).includes('gh-finished');
    assert.ok(players.every(player=>!finished(player)));
    await command(p,'RETIRE_SELF',++rev);
    for(const player of players){
      let retired=false;while(snap(player).busy){
        if(snap(player).currentEvent.kind==='ACTOR_RETIRED'){
          retired=true;assert.ok(finished(player));assert.match(byActor(player,person(1)).textContent,/Khong con luot/);
          assert.equal(find(byActor(player,person(1)),node=>node.dataset.asset==='status-goal'),null);
        }
        assert.equal(byAction(player,'RETIRE_SELF'),null);player.timer.step();
      }
      assert.ok(retired&&finished(player));
    }
    assert.equal(byAction(p,'PLAY_CARD'),null);assert.ok(byAction(p,'END_ACTIONS'));assert.equal(byAction(p,'undo').disabled,false);
    await command(p,'undo',++rev);players.forEach(drain);assert.ok(players.every(player=>!finished(player)));
    await command(p,'RETIRE_SELF',++rev);players.forEach(drain);assert.ok(players.every(finished));
  }
  if(passive){
    const p=players[1];
    assert.match(byAction(p,'MEASURE').textContent,/1 AP/);
    assert.equal(snap(p).authoritative.state.legalActions.find(a=>a.kind==='MEASURE').randomness,'none');
    await command(p,'REMOVE_SOURCE',++rev);
    for(const player of players){
      let removed=false;
      while(snap(player).busy){
        const event=snap(player).currentEvent;
        if(event.kind==='CARD_MOVED')assert.equal(findAll(player.root,node=>node.className==='gh-ongoing-item').length,2);
        if(event.kind==='DIGITAL_PASSIVES_CHANGED'){
          removed=true;assert.equal(findAll(player.root,node=>node.className==='gh-ongoing-item').length,1);
          assert.equal(find(byActor(player,person(1)),node=>node.dataset.asset==='ability-ongoing'),null);
        }
        assert.equal(byAction(player,'MEASURE'),null);
        player.timer.step();
      }
      assert.ok(removed);
    }
    assert.match(byAction(p,'MEASURE').textContent,/2 AP/);
    assert.equal(snap(p).authoritative.state.legalActions.find(a=>a.kind==='MEASURE').randomness,'roll');
    await command(p,'undo',++rev);players.forEach(drain);
    assert.match(byAction(p,'MEASURE').textContent,/1 AP/);
    for(const player of players)assert.equal(findAll(player.root,node=>node.className==='gh-ongoing-item').length,2);
  }
  if(ordered){
    const p=players[1],other=players[0];
    const hand=snap(p).authoritative.state.world.cards['p2-hand'].cards.map(c=>c.id);
    assert.match(byAction(p,'RANDOM_CARD').textContent,/1 AP/);
    assert.match(byAction(p,'RANDOM_CARD').textContent,/Giữ kết quả ngẫu nhiên/);
    await command(p,'RANDOM_CARD',++rev);
    for(const player of players){
      const steps=[];
      while(snap(player).busy){
        const event=snap(player).currentEvent;
        if(event.kind==='CARD_RANDOM_SELECTED'){
          steps.push(event.kind);
          assert.ok(find(player.root,node=>node.dataset.asset==='pile-hand'&&node.className==='gh-event-art'));
          assert.equal(byAction(player,'RANDOM_CARD'),null);
          assert.match(player.root.textContent,/Game đang chọn lá ngẫu nhiên/);
        }
        if(event.kind==='CARD_MOVED'){
          steps.push(event.kind);
          assert.ok(find(player.root,node=>node.dataset.asset==='pile-fallen'&&node.className==='gh-event-art'));
          assert.match(player.root.textContent,/Đưa lá bài vào mộ/);
        }
        player.timer.step();
      }
      assert.deepEqual(steps,['CARD_RANDOM_SELECTED','CARD_MOVED']);
    }
    assert.equal(snap(p).authoritative.state.world.cards['p2-hand'].count,hand.length-1);
    assert.equal(snap(other).authoritative.state.world.cards['shared-grave'].count,1);
    await command(p,'undo',++rev);players.forEach(drain);
    assert.deepEqual(snap(p).authoritative.state.world.cards['p2-hand'].cards.map(c=>c.id),hand);
  }
  click(players[1],'END_ACTIONS');await command(players[1],'commit',++rev);
  if(deck){
    const p=players[1],other=players[0],card=player=>find(player.root,node=>node.className==='gh-resolving-card');
    for(const player of players){
      const stages=[];while(snap(player).busy){
        const ev=snap(player).currentEvent;
        if(ev.kind==='DECK_DRAW_STARTED'){stages.push(ev.kind);assert.equal(card(player),null);assert.ok(find(player.root,n=>n.dataset.asset==='pile-deck'&&n.className==='gh-event-art'));}
        if(ev.kind==='DECK_CARD_REVEALED'){stages.push(ev.kind);assert.match(card(player).textContent,/Test automatic one/);assert.ok(!player.root.textContent.includes('Test automatic two'));}
        assert.equal(byAction(player,'choice-third'),null);player.timer.step();
      }
      assert.deepEqual(stages,['DECK_DRAW_STARTED','DECK_CARD_REVEALED']);assert.ok(card(player));
    }
    assert.ok(byAction(p,'choice-third'));assert.equal(byAction(other,'choice-third'),null);assert.equal(byAction(p,'undo').disabled,true);
    await command(p,'choice-third',++rev);
    for(const player of players){
      const stages=[];while(snap(player).busy){
        const ev=snap(player).currentEvent;
        if(ev.kind==='CELL_COUNTER_CHANGED'){stages.push(ev.payload.tileId);assert.ok(card(player));}
        if(ev.kind==='DECK_CARD_RESOLVED'){stages.push('resolved');assert.equal(card(player),null);assert.ok(find(player.root,n=>n.dataset.asset==='pile-discard'&&n.className==='gh-event-art'));}
        assert.equal(byAction(player,'END_ACTIONS'),null);player.timer.step();
      }
      assert.deepEqual(stages,['third','fourth','resolved']);
    }
    assert.equal(snap(other).authoritative.state.world.phase.active,person(0));assert.equal(byAction(p,'undo').disabled,true);assert.deepEqual(errors,[]);return;
  }
  players.forEach(drain);
  if(ordered){
    const p=players[1],other=players[0];
    assert.equal(byAction(p,'undo').disabled,true);
    assert.ok(byAction(p,'tile-right')&&!byAction(p,'tile-right').disabled);
    assert.equal(byAction(other,'tile-right').disabled,true);
    assert.equal(byAction(p,'tile-fourth').disabled,true);
    assert.match(p.root.textContent,/Không thể quay lại sau khi chốt ô xây nhà máy/);
    const choice=snap(p).authoritative.state.pendingChoice;
    assert.deepEqual(choice.options.map(o=>o.id),['left','right','third']);
    assert.ok(!Object.hasOwn(snap(other).authoritative.state.pendingChoice,'options'));
    assert.ok(!Object.hasOwn(snap(other).authoritative.state.pendingChoice,'ordered'));
    click(p,'tile-left');assert.equal(snap(p).staged.optionId,'left');
    assert.equal(snap(p).authoritative.revision,rev);
    click(p,'cancel-stage');assert.equal(snap(p).staged,null);
    click(p,'tile-right');assert.equal(byAction(p,'tile-right').attributes['aria-pressed'],'true');
    await command(p,'commit',++rev);
    while(snap(p).busy){
      assert.equal(byAction(p,'choice-go'),null);
      assert.equal(byAction(p,'tile-left').disabled,true);
      p.timer.step();
    }
    players.filter(x=>x!==p).forEach(drain);
    assert.equal(byAction(p,'undo').disabled,true);
    assert.ok(byAction(p,'choice-go'));assert.equal(byAction(p,'tile-left').disabled,true);
    await command(p,'choice-go',++rev);players.forEach(drain);
    assert.deepEqual(snap(p).authoritative.state.pendingChoice.options.map(o=>o.id),['left','third']);
    assert.equal(byAction(p,'tile-right').disabled,true);assert.equal(byAction(p,'tile-fourth').disabled,true);
    click(p,'choice-left');assert.equal(byAction(p,'tile-left').attributes['aria-pressed'],'true');
    await command(p,'commit',++rev);
    const commits=[],increments=[];
    while(snap(p).busy){
      const event=snap(p).currentEvent;
      if(event.kind==='ORDER_CHOICE_COMMITTED')commits.push(event.payload.optionId);
      if(event.kind==='CELL_COUNTER_CHANGED')increments.push(event.payload.tileId);
      assert.equal(byAction(p,'choice-left'),null);p.timer.step();
    }
    assert.deepEqual(commits,['left','third']);assert.deepEqual(increments,['left','third','fourth']);
    players.filter(x=>x!==p).forEach(drain);
    assert.equal(snap(other).authoritative.state.world.phase.active,person(0));
    assert.equal(byAction(p,'undo').disabled,true);assert.deepEqual(errors,[]);
    return;
  }
  assert.equal(byAction(players[1],'undo').disabled,true);assert.ok(byAction(players[1],'choice-go'));assert.equal(byAction(players[0],'choice-go'),null);
  await command(players[1],'choice-go',++rev);players.forEach(drain);
  assert.equal(snap(players[0]).authoritative.state.world.phase.active,person(0));assert.equal(byAction(players[1],'undo').disabled,true);assert.deepEqual(errors,[]);
});

test('digital authority rejects reserved flow refs, private reveal metadata and non-terminal interrupted automatic phase',()=>{
  const d=digitalDefinition(2);d.programs.programs.play.push({op:'call',program:'dotw-flow-end-actions'});
  assert.throws(()=>digitalAuthority(members,d),{code:'RESERVED_DIGITAL_FLOW'});
  const c=digitalDefinition(2);c.triggerIds=['test'];c.content.collections.cards[0].abilities=[{id:'bypass',trigger:'test',program:'dotw-flow-open'}];
  assert.throws(()=>digitalAuthority(members,c),{code:'RESERVED_DIGITAL_FLOW'});
  const p=digitalPolicy();p.digitalCardPublicView=({cardId})=>({id:cardId,label:'Card',secret:'never publish'});
  const e=digitalAuthority(members,digitalDefinition(2),p),send=dispatch(e);digitalPick(e,['a','b'],send);
  assert.equal(send('a','SELECT_CARD',{targetId:legal(e,'a','SELECT_CARD').targets[0].id}).status,'committed');const before=e.checkpoint();
  assert.equal(send('b','SELECT_CARD',{targetId:legal(e,'b','SELECT_CARD').targets[0].id}).code,'INVALID_DIGITAL_REVEAL_VIEW');assert.deepEqual(e.checkpoint(),before);
  const stopped=digitalDefinition(2);stopped.programs.programs['automatic-test']=[{op:'stop',reason:'invalid-nonterminal-stop'}];
  const e2=digitalAuthority(members,stopped),send2=dispatch(e2);digitalPick(e2,['a','b'],send2);
  for(const actor of ['a','b'])assert.equal(send2(actor,'SELECT_CARD',{targetId:legal(e2,actor,'SELECT_CARD').targets[0].id}).status,'committed');
  assert.equal(answer(e2,'b',send2).status,'committed');const checkpoint=e2.checkpoint();
  assert.equal(send2('b','END_ACTIONS').code,'INVARIANT_FAILED');assert.deepEqual(e2.checkpoint(),checkpoint);
});

function enterDigitalAction(e,send){
  digitalPick(e,['a','b'],send);
  for(const id of ['a','b'])assert.equal(send(id,'SELECT_CARD',{targetId:legal(e,id,'SELECT_CARD').targets[0].id}).status,'committed');
  assert.equal(answer(e,'b',send).status,'committed');
  assert.equal(world(e,'a').phase.active,'b');
}

test('DOTW revealed passives apply immediately, owner/all scope, source loss and undo restore quote and sampling; next round expires',()=>{
  let samples=0;
  const e=passiveDigitalAuthority(members,passiveDigitalDefinition(2),passiveDigitalPolicy(),({upperBound})=>(samples++,upperBound-1)),send=dispatch(e);
  digitalPick(e,['a','b'],send);
  assert.deepEqual(flowView(e,'a').passives,[]);
  const bCard=legal(e,'b','SELECT_CARD').targets[0].id;
  assert.equal(send('b','SELECT_CARD',{targetId:bCard}).status,'committed');
  assert.deepEqual(flowView(e,'a').passives,[]);
  assert.equal(e.history('a').filter(x=>x.kind==='DIGITAL_PASSIVES_CHANGED').length,0);
  assert.ok(!JSON.stringify(e.view('a').state.world.extra).includes(bCard));
  assert.equal(send('a','SELECT_CARD',{targetId:legal(e,'a','SELECT_CARD').targets[0].id}).status,'committed');
  assert.equal(flowView(e,'a').passives.length,2);
  assert.deepEqual(flowView(e,'a').passives,flowView(e,'b').passives);
  assert.ok(flowView(e,'b').passives.every(p=>!Object.hasOwn(p,'modifierIds')&&!Object.hasOwn(p,'liveZones')));
  const history=e.history('a'),kinds=history.map(e=>e.kind);
  assert.ok(kinds.indexOf('SELECTION_REVEALED')<kinds.indexOf('DIGITAL_PASSIVES_CHANGED'));
  assert.ok(kinds.indexOf('DIGITAL_PASSIVES_CHANGED')<kinds.indexOf('EFFECT_STARTED'));
  assert.deepEqual(history.find(e=>e.kind==='PASSIVE_PROBE').payload.values,[{actorId:'a',cost:2,randomness:'roll'},{actorId:'b',cost:1,randomness:'none'}]);
  assert.equal(answer(e,'b',send).status,'committed');
  const quote=()=>legal(e,'b','MEASURE');
  assert.equal(quote().costs[0].amount,-1);assert.equal(quote().randomness,'none');
  assert.ok(e.view('b').state.legalActions.every(a=>!a.kind.includes('PASSIVE')));
  const sampledBefore=samples;
  assert.equal(send('b','MEASURE').status,'committed');
  assert.equal(world(e,'b').resources.ap,2);assert.equal(samples,sampledBefore);
  assert.equal(e.history('b').filter(e=>e.kind==='FIXED_RESULT').at(-1).payload.result,0);
  assert.equal(send('b','UNDO').status,'committed');
  assert.equal(world(e,'b').resources.ap,3);
  assert.equal(send('b','REMOVE_SOURCE').status,'committed');
  assert.deepEqual(flowView(e,'b').passives.map(p=>p.scope),['all']);
  assert.equal(quote().costs[0].amount,-2);assert.equal(quote().randomness,'roll');
  const removal=e.history('a').filter(x=>x.kind==='DIGITAL_PASSIVES_CHANGED').at(-1);
  assert.equal(removal.payload.removed.length,1);assert.equal(removal.payload.active.length,1);
  assert.equal(send('b','MEASURE').status,'committed');assert.equal(samples,sampledBefore+1);
  const sampled=e.history('b').filter(e=>e.kind==='RANDOM_RESOLVED').at(-1).payload.result;
  assert.equal(send('b','UNDO').status,'committed');
  assert.equal(send('b','UNDO').status,'committed');
  assert.equal(flowView(e,'b').passives.length,2);assert.equal(quote().costs[0].amount,-1);
  assert.equal(send('b','MEASURE').status,'committed');assert.equal(samples,sampledBefore+1);
  assert.equal(send('b','UNDO').status,'committed');
  assert.equal(send('b','REMOVE_SOURCE').status,'committed');
  assert.equal(send('b','MEASURE').status,'committed');assert.equal(samples,sampledBefore+1);
  assert.equal(e.history('b').filter(e=>e.kind==='RANDOM_RESOLVED').at(-1).payload.result,sampled);
  assert.equal(send('b','END_ACTIONS').status,'committed');assert.equal(answer(e,'b',send).status,'committed');
  assert.equal(send('a','END_ACTIONS').status,'committed');assert.equal(answer(e,'a',send).status,'committed');
  assert.equal(world(e,'a').phase.round,2);
  assert.deepEqual(flowView(e,'a').passives,[]);
  assert.equal(world(e,'a').cards['p1-active'].count,1); // no implicit zone changes
  assert.equal(send('a','UNDO').status,'rejected');
  assert.deepEqual(e.history('a').filter(x=>x.kind==='DIGITAL_PASSIVES_CHANGED').at(-1).payload.active,[]);
});

test('DOTW passive catalog fails closed on unknown sources, duplicate modifiers, invalid scope and manual source injection',()=>{
  for(const [change,code] of [
    [r=>{r[0].cardDefinitionId='missing';},'INVALID_DIGITAL_PASSIVE_BINDING'],
    [r=>{r[0].scope='everyone-except-owner';},'INVALID_DIGITAL_PASSIVE_BINDING'],
    [r=>{r[0].liveZones=['missing'];},'UNKNOWN_PASSIVE_ZONE'],
    [r=>{r[0].modifierIds=['missing'];},'UNKNOWN_PASSIVE_MODIFIER'],
    [r=>{r[0].assetId='missing';},'UNKNOWN_PASSIVE_ASSET'],
    [r=>{r.push({...r[0],id:'duplicate'});},'DUPLICATE_PASSIVE_MODIFIER']
  ]){
    const config=passiveDigitalDefinition(2);change(config.flow.passiveBindings);
    assert.throws(()=>passiveDigitalAuthority(members,config),{code});
  }
  const {d,flow}=passiveDigitalDefinition(2);
  const p=compileDotwPassiveSources({definition:d,flowKey:dotwDigitalFlowKey,bindings:flow.passiveBindings,baseQueries:{sources:()=>[{id:'fake',modifierId:'own-discount'}]}});
  assert.throws(()=>p.queryPolicy.sources({query:'cost',state:{},context:{actorId:'a'}}),{code:'RESERVED_PASSIVE_SOURCE'});
  const q=compileDotwPassiveSources({definition:d,flowKey:dotwDigitalFlowKey,bindings:flow.passiveBindings});
  assert.throws(()=>q.queryPolicy.sources({query:'cost',state:{identity:{assignments:[{actorId:'a'}]}},context:{}}),{code:'PASSIVE_QUERY_ACTOR_REQUIRED'});
});

test('DOTW passive effect failure rolls back card transfer, announcements and source changes',()=>{
  const cfg=passiveDigitalDefinition(2);
  cfg.d.programs.programs['remove-source'].push(apply('counter-delta',{tileId:'left',counterId:'marker',amount:99}));
  const e=passiveDigitalAuthority(members,cfg),send=dispatch(e);enterDigitalAction(e,send);
  const before=e.checkpoint();
  assert.equal(send('b','REMOVE_SOURCE').status,'rejected');
  assert.deepEqual(e.checkpoint(),before);
  assert.equal(flowView(e,'b').passives.length,2);
  assert.equal(legal(e,'b','MEASURE').costs[0].amount,-1);
});

function reactivePassiveConfig(){
  const config=passiveDigitalDefinition(2),{d,flow}=config;
  d.triggerIds=['react-test'];
  flow.passiveBindings[0].triggers=[{event:'react-test',program:'own-react'}];
  flow.passiveBindings[1].triggers=[{event:'react-test',program:'group-react'}];
  d.programs.programs.measure.push(dotwMandatoryPassiveTrigger({event:'react-test',programs:['own-react','group-react']}));
  d.programs.programs['own-react']=[apply('react-record'),{op:'choose',provider:'react-target',program:'react-resolve',undo:'allow',single:'prompt',empty:'reject'}];
  d.programs.programs['group-react']=[apply('react-record')];
  d.programs.programs['react-resolve']=[apply('counter-delta',{tileId:{$ref:'binding.choice.option.id'},counterId:'marker',amount:1}),apply('react-target-consequence')];
  return config;
}
test('DOTW mandatory passive triggers resolve in live order, genuine nested targets, skip lost waiting source and restore on undo',()=>{
  const config=reactivePassiveConfig(),p=passiveDigitalPolicy(),old=p.handlers;
  p.handlers=env=>{
    const h=old(env);
    return {...h,choices:{...h.choices,'react-target':({binding})=>({ownerId:binding.actorId,options:[{id:'left',label:'Left'},{id:'right',label:'Right'}]})},
      effects:{...h.effects,'react-record':({binding,emit})=>emit({kind:'REACT_EXECUTED',audience:{type:'public'},payload:{actorId:binding.actorId,affectedActorId:binding.trigger.data.affectedActorId}}),
        'react-target-consequence':({state,binding,emit})=>{
          if(binding.choice.option.id!=='left')return;
          // One actual target's neutral test consequence removes the waiting
          // source, not a request to opt out of a passive.
          const a=state.identity.assignments.find(a=>a.actorId==='a'),cardId=state.zones[a.zones.active][0];
          state.zones=env.getPrepared(state).cardRules.move(state.zones,{from:a.zones.active,to:'shared-grave',cardId}).zones;
          emit({kind:'CARD_MOVED',audience:{type:'public'},payload:{cardId,from:a.zones.active,to:'shared-grave'}});
        }
      }};
  };
  const e=passiveDigitalAuthority(members,config,p),send=dispatch(e);enterDigitalAction(e,send);
  assert.equal(send('b','MEASURE').status,'committed');
  const first=e.view('b').state.pendingChoice;
  assert.equal(first.ownerId,'b');assert.deepEqual(first.options.map(o=>o.id),['left','right']);
  assert.equal(e.view('a').state.effectBatches[0].actorStatuses.find(r=>r.actorId==='a').status,'waiting');
  assert.deepEqual(e.history('a').filter(x=>x.kind==='REACT_EXECUTED').map(x=>x.payload.actorId),['b']);
  assert.equal(send('a','ANSWER_CHOICE',{choiceId:first.choiceId,optionId:'left'}).status,'rejected');
  assert.equal(send('b','ANSWER_CHOICE',{choiceId:first.choiceId,optionId:'skip'}).status,'rejected');
  assert.equal(send('b','ANSWER_CHOICE',{choiceId:first.choiceId,optionId:'left'}).status,'committed');
  assert.equal(flowView(e,'a').passives.length,1);
  assert.ok(e.history('a').some(x=>x.kind==='EFFECT_SKIPPED'));
  assert.deepEqual(e.history('a').filter(x=>x.kind==='REACT_EXECUTED').map(x=>x.payload.actorId),['b']);
  assert.equal(send('b','UNDO').status,'committed');
  assert.equal(flowView(e,'a').passives.length,2);
  assert.equal(e.view('b').state.pendingChoice.choiceId,first.choiceId);
  assert.equal(send('b','ANSWER_CHOICE',{choiceId:first.choiceId,optionId:'right'}).status,'committed');
  assert.deepEqual(e.history('a').filter(x=>x.kind==='REACT_EXECUTED').map(x=>x.payload.actorId),['b','a']);
  assert.ok(e.history('a').filter(x=>x.kind==='REACT_EXECUTED').every(x=>x.payload.affectedActorId==='b'));
  assert.equal(e.view('b').state.pendingChoice,null);assert.equal(flowView(e,'a').passives.length,2);
});

test('DOTW mandatory passive trigger references cannot be silently omitted or bypassed',()=>{
  const partial=reactivePassiveConfig();
  partial.d.programs.programs.measure.at(-1).programs=['own-react'];
  assert.throws(()=>passiveDigitalAuthority(members,partial),{code:'INVALID_PASSIVE_TRIGGER_CALL'});
  const absent=reactivePassiveConfig();absent.d.programs.programs.measure.pop();
  assert.throws(()=>passiveDigitalAuthority(members,absent),{code:'UNWIRED_PASSIVE_TRIGGER'});
  const invalid=reactivePassiveConfig();invalid.flow.passiveBindings[0].triggers[0].program='missing';
  assert.throws(()=>passiveDigitalAuthority(members,invalid),{code:'INVALID_PASSIVE_TRIGGER'});
  const badActor=reactivePassiveConfig();badActor.d.programs.programs.measure.at(-1).args.affectedActorId={$ref:'state.identity.cards'};
  assert.throws(()=>passiveDigitalAuthority(members,badActor),{code:'INVALID_PASSIVE_TRIGGER_CALL'});
});

test('DOTW passive sources expire at terminal without changing the actual card zones',()=>{
  const e=passiveDigitalAuthority(members),send=dispatch(e);enterDigitalAction(e,send);
  assert.equal(flowView(e,'a').passives.length,2);
  assert.equal(send('b','END').status,'committed');
  assert.equal(e.view('b').state.terminal,true);
  assert.deepEqual(flowView(e,'a').passives,[]);
  assert.equal(world(e,'a').cards['p1-active'].count,1);
  assert.equal(world(e,'a').cards['p2-active'].count,1);
  assert.equal(e.view('b').state.legalActions.length,0);assert.equal(send('b','UNDO').status,'rejected');
});

test('DOTW ordered selection rejects other actors, stale and new candidates, terminal stops remaining work',()=>{
  const e=digitalAuthority(members,orderedDigitalDefinition(2),orderedDigitalPolicy()),send=dispatch(e);
  enterDigitalAction(e,send);
  assert.equal(send('b','END_ACTIONS').status,'committed');
  const pending=e.view('b').state.pendingChoice;
  assert.equal(pending.undo,'lock');assert.equal(pending.ordered.remaining,3);
  assert.doesNotMatch(JSON.stringify(e.view('b')),/private-order-metadata/);
  assert.equal(send('a','ANSWER_CHOICE',{choiceId:pending.choiceId,optionId:'right'}).code,'NOT_AUTHORIZED');
  assert.equal(send('b','ANSWER_CHOICE',{choiceId:pending.choiceId,optionId:'fourth'}).code,'INVALID_OPTION');
  assert.equal(send('b','ANSWER_CHOICE',{choiceId:pending.choiceId,optionId:'right'}).status,'committed');
  assert.equal(send('b','UNDO').status,'rejected');
  assert.equal(answer(e,'b',send).status,'committed');
  const next=e.view('b').state.pendingChoice;
  assert.equal(next.ordered.remaining,2);
  assert.deepEqual(next.options.map(o=>o.id),['left','third']);
  assert.equal(send('b','ANSWER_CHOICE',{choiceId:pending.choiceId,optionId:'left'}).code,'CHOICE_MISMATCH');
  assert.equal(send('b','ANSWER_CHOICE',{choiceId:next.choiceId,optionId:'right'}).code,'INVALID_OPTION');
  assert.equal(send('b','ANSWER_CHOICE',{choiceId:next.choiceId,optionId:'third'}).status,'committed');
  assert.deepEqual(e.history('b').filter(x=>x.kind==='ORDER_CHOICE_COMMITTED').map(x=>x.payload.optionId),['right','third','left']);
  assert.equal(e.history('a').filter(x=>x.kind==='ORDER_CHOICE_COMMITTED').length,0);
  assert.equal(world(e,'a').phase.active,'a');
  assert.equal(send('b','UNDO').status,'rejected');

  const d=orderedDigitalDefinition(2);
  d.programs.programs['ordered-tile']=[apply('phase-finish',{outcome:'complete'}),apply('counter-delta',{tileId:'fourth',counterId:'marker',amount:100})];
  const last=digitalAuthority(members,d,orderedDigitalPolicy()),run=dispatch(last);enterDigitalAction(last,run);
  assert.equal(run('b','END_ACTIONS').status,'committed');
  const c=last.view('b').state.pendingChoice;
  assert.equal(run('b','ANSWER_CHOICE',{choiceId:c.choiceId,optionId:'right'}).status,'committed');
  assert.equal(last.view('b').state.terminal,true);
  assert.equal(last.view('b').state.pendingChoice,null);
  assert.deepEqual(last.history('b').filter(x=>x.kind==='ORDER_CHOICE_COMMITTED').map(x=>x.payload.optionId),['right']);
  assert.equal(world(last,'a').board.tiles.find(t=>t.id==='fourth').counters.marker,0);

  const faulty=orderedDigitalDefinition(2);
  faulty.programs.programs['ordered-tile'].push(apply('counter-delta',{tileId:'third',counterId:'marker',amount:100}));
  const atomic=digitalAuthority(members,faulty,orderedDigitalPolicy()),bad=dispatch(atomic);enterDigitalAction(atomic,bad);
  assert.equal(bad('b','END_ACTIONS').status,'committed');
  const before=atomic.checkpoint(),choice=atomic.view('b').state.pendingChoice;
  const rejected=bad('b','ANSWER_CHOICE',{choiceId:choice.choiceId,optionId:'left'});
  assert.equal(rejected.status,'rejected');
  assert.deepEqual(atomic.checkpoint(),before);
  assert.equal(atomic.history('b').filter(e=>e.kind==='ORDER_CHOICE_COMMITTED').length,0);
});

test('DOTW ordered selection skips empty sets and automatically commits sole candidate',()=>{
  for(const ids of [[],['left']]){
    const d=orderedDigitalDefinition(2),p=orderedDigitalPolicy(),base=p.handlers;
    p.handlers=env=>{const h=base(env);return {...h,choices:{...h.choices,'ordered-tiles':({binding})=>({ownerId:binding.actorId,options:ids.map(id=>({id,label:id}))})}};};
    const e=digitalAuthority(members,d,p),send=dispatch(e);enterDigitalAction(e,send);
    assert.equal(send('b','END_ACTIONS').status,'committed');
    assert.equal(e.view('b').state.pendingChoice,null);
    assert.deepEqual(e.history('b').filter(x=>x.kind==='ORDER_CHOICE_COMMITTED').map(x=>x.payload.optionId),ids);
    assert.equal(world(e,'a').phase.active,'a');
    assert.equal(send('b','UNDO').status,'rejected');
  }
});

test('DOTW random hand transfer announces process separately, never selects by user and preserves original sample across undo',()=>{
  const d=digitalDefinition(2),p=digitalPolicy(),base=p.present;
  d.programs.programs.random=[dotwRandomHandTransfer({from:'p2-hand',to:'shared-pool',empty:'skip'})];
  // Test policy redacts hidden-source IDs; only the eventual public-zone move
  // names the chosen card. Announced process never contains other hand cards.
  p.present=ctx=>ctx.kind==='CARD_RANDOM_SELECTED'?publicEvent({count:ctx.payload.count,method:ctx.payload.method}):base(ctx);
  let draws=0;
  const e=createDotwDigitalAuthority({definition:d,policy:p,flow:digitalFlow}).createEngine({members,settings:{},randomIndex:({upperBound})=>(draws++,upperBound-1)}),send=dispatch(e);
  enterDigitalAction(e,send);
  const original=world(e,'b').cards['p2-hand'].cards.map(c=>c.id),before=draws;
  assert.equal(send('b','RANDOM_CARD',{targetId:original[0]}).code,'INVALID_PAYLOAD');
  assert.equal(send('b','RANDOM_CARD').status,'committed');
  const events=e.history('a').filter(x=>['CARD_RANDOM_SELECTED','CARD_MOVED'].includes(x.kind));
  assert.deepEqual(events.map(x=>x.kind),['CARD_RANDOM_SELECTED','CARD_MOVED']);
  assert.deepEqual(events[0].payload,{count:2,method:'random'});
  assert.equal(events[1].payload.cardId,original[1]);
  assert.equal(e.view('b').state.pendingChoice,null);assert.equal(draws,before+1);
  assert.equal(send('b','UNDO').status,'committed');
  assert.deepEqual(world(e,'b').cards['p2-hand'].cards.map(c=>c.id),original);
  assert.equal(send('b','RANDOM_CARD').status,'committed');
  assert.equal(draws,before+1);
  assert.equal(e.history('a').filter(x=>x.kind==='CARD_MOVED').at(-1).payload.cardId,original[1]);
  assert.equal(send('b','RANDOM_CARD').status,'committed');
  assert.equal(draws,before+1);
  assert.deepEqual(e.history('a').filter(x=>x.kind==='CARD_RANDOM_SELECTED').at(-1).payload,{count:1,method:'only'});
  assert.equal(world(e,'b').cards['p2-hand'].count,0);
});

test('optional participant retirement preserves seats, counts actual scheduled turns, and cannot infer final outcome',()=>{
  const rules=createPhaseCycle({roundPhases:[{id:'collect',undoOnEnter:'lock'}],turnPhases:[{id:'act',undoOnEnter:'allow'},{id:'auto',undoOnEnter:'lock'}],maxRounds:2,participation:true});
  let c=rules.start(['a','b','c','d']).cycle;
  c=rules.retire(c,'b').cycle;assert.deepEqual(c.order,['a','b','c','d']);
  c=rules.advance(c,'collect').cycle;assert.equal(c.active,'a');assert.equal(c.turnNumber,1);
  c=rules.retire(c,'a').cycle;assert.throws(()=>rules.retire(c,'a'),{code:'INVALID_RETIREMENT'});
  c=rules.advance(c,'act').cycle;assert.equal(c.active,'a');
  c=rules.advance(c,'auto').cycle;assert.equal(c.active,'c');assert.equal(c.turnNumber,2);
  c=rules.retire(c,'d').cycle;c=rules.advance(c,'act').cycle;c=rules.advance(c,'auto').cycle;
  assert.equal(c.round,2);assert.equal(c.turnNumber,2);assert.equal(c.roundStartTurnNumber,2);
  c=rules.advance(c,'collect').cycle;assert.equal(c.active,'c');assert.equal(c.turnNumber,3);
  const all=rules.retire(c,'c').cycle;assert.throws(()=>rules.advance(all,'act'),{code:'NO_ELIGIBLE_ACTORS'});
  const ended=rules.finish(all,'authored-outcome').cycle;assert.equal(rules.validate(ended),true);
  assert.equal(ended.outcome,'authored-outcome');assert.equal(ended.turnNumber,3);
  c=rules.advance(c,'act').cycle;c=rules.advance(c,'auto').cycle;
  assert.equal(c.outcome,'round-limit');assert.equal(rules.validate(c),true);
  assert.equal(c.turnNumber,3);assert.equal(rules.validate({...c,roundStartTurnNumber:9}),false);
  assert.throws(()=>createPhaseCycle({roundPhases:[],turnPhases:[{id:'act',undoOnEnter:'allow'}],maxRounds:2,participation:'yes'}),{code:'INVALID_PHASE_SCHEMA'});
});

function retirementDefinition(n){
  const d=digitalDefinition(n);
  d.phases.participation=true;
  d.programs.programs['retire-self']=[apply('phase-retire',{actorId:{$ref:'binding.actorId'}})];
  d.programs.programs['retire-and-end']=[apply('phase-retire',{actorId:{$ref:'binding.actorId'}}),apply('phase-finish',{outcome:'authored-complete'}),apply('counter-delta',{tileId:'left',counterId:'marker',amount:100})];
  d.actions.push(action('RETIRE_SELF','retire-self'),action('RETIRE_AND_END','retire-and-end'));
  return d;
}
function retirementPolicy(){
  const p=digitalPolicy(),old=p.handlers,options=p.digitalCardOptions;
  p.digitalCanEndActions=({state,actorId})=>!state.phase.retired.includes(actorId);
  p.digitalCardOptions=ctx=>{assert.ok(!ctx.state.phase.retired.includes(ctx.actorId),'retired seat must never be asked for a hand choice');return options(ctx);};
  p.handlers=env=>{const h=old(env),offer=()=>({enabled:true,costs:[],targets:[]});return {...h,offers:{...h.offers,'retire-self':offer,'retire-and-end':offer}};};
  return p;
}
test('DOTW active retirement is reversible until automatic entry; next round excludes retired seat, all-retired requires outcome',()=>{
  const e=digitalAuthority(members,retirementDefinition(2),retirementPolicy()),send=dispatch(e);enterDigitalAction(e,send);
  const original=world(e,'a').phase;
  assert.equal(send('b','RETIRE_SELF').status,'committed');
  assert.deepEqual(world(e,'a').phase.retired,['b']);assert.deepEqual(world(e,'a').phase.order,original.order);
  assert.deepEqual(e.view('b').state.legalActions.map(a=>a.kind),['END_ACTIONS']);
  assert.equal(e.view('b').state.canUndo,true);assert.equal(send('b','UNDO').status,'committed');
  assert.deepEqual(world(e,'a').phase.retired,[]);assert.ok(legal(e,'b','RETIRE_SELF'));
  assert.equal(send('b','RETIRE_SELF').status,'committed');assert.equal(send('b','END_ACTIONS').status,'committed');
  assert.equal(send('b','UNDO').status,'rejected');assert.equal(answer(e,'b',send).status,'committed');
  assert.equal(world(e,'a').phase.active,'a');
  assert.equal(send('a','END_ACTIONS').status,'committed');assert.equal(answer(e,'a',send).status,'committed');
  assert.equal(world(e,'a').phase.round,2);assert.deepEqual(flowView(e,'a').selection.participants.map(p=>p.actorId),['a']);
  assert.equal(e.view('b').state.legalActions.length,0);assert.equal(world(e,'b').roster.length,2);
  assert.equal(send('a','SELECT_CARD',{targetId:legal(e,'a','SELECT_CARD').targets[0].id}).status,'committed');
  assert.equal(world(e,'a').phase.active,'a');assert.equal(world(e,'a').phase.turnNumber,3);
  const before=e.checkpoint();assert.equal(send('a','RETIRE_SELF').status,'rejected');assert.deepEqual(e.checkpoint(),before);
  assert.equal(send('a','RETIRE_AND_END').status,'committed');
  assert.equal(e.view('a').state.terminal,true);assert.equal(world(e,'a').phase.outcome,'authored-complete');
  assert.equal(e.view('a').state.pendingChoice,null);assert.equal(e.view('a').state.canUndo,false);assert.equal(e.view('b').state.terminal,true);
  assert.equal(e.history('a').filter(x=>x.kind==='GAME_ENDED').length,1);
  assert.equal(send('a','UNDO').status,'rejected');
});

test('DOTW live reveal skips retired waiting seat, terminal closes every pending outer batch without explicit stop',()=>{
  const actors=['a','b','c'],seats=actors.map(id=>({id,displayName:id}));
  const d=retirementDefinition(3);d.programs.programs['reorder-live'].push(apply('phase-retire',{actorId:'a'}));
  const e=digitalAuthority(seats,d,retirementPolicy()),send=dispatch(e);digitalPick(e,actors,send);
  for(const id of actors)assert.equal(send(id,'SELECT_CARD',{targetId:legal(e,id,'SELECT_CARD').targets[0].id}).status,'committed');
  assert.equal(answer(e,'c',send).status,'committed');assert.deepEqual(world(e,'a').phase.retired,['a']);
  assert.equal(world(e,'a').phase.active,'b');
  assert.equal(world(e,'a').board.tiles.find(t=>t.id==='right').counters.marker,0);
  assert.ok(e.history('a').some(x=>x.kind==='EFFECT_SKIPPED'&&x.payload.items.some(i=>i.actorId==='a'&&i.status==='skipped')));
  const ending=retirementDefinition(3);ending.programs.programs['reorder-live']=[apply('phase-finish',{outcome:'authored-complete'}),apply('counter-delta',{tileId:'left',counterId:'marker',amount:100})];
  const t=digitalAuthority(seats,ending,retirementPolicy()),run=dispatch(t);digitalPick(t,actors,run);
  for(const id of actors)assert.equal(run(id,'SELECT_CARD',{targetId:legal(t,id,'SELECT_CARD').targets[0].id}).status,'committed');
  assert.equal(answer(t,'c',run).status,'committed');assert.equal(t.view('a').state.terminal,true);
  assert.deepEqual(t.view('a').state.effectBatches,[]);assert.equal(t.view('c').state.pendingChoice,null);
  const closed=t.history('a').filter(x=>x.kind==='EFFECT_BATCH_COMPLETED').at(-1);
  assert.deepEqual(closed.payload.items.map(i=>[i.actorId,i.status]),[['c','done'],['a','skipped'],['b','skipped']]);
  assert.equal(t.history('a').filter(x=>x.kind==='EFFECT_STARTED').length,1);
});

test('DOTW retirement retains live passives for their authored duration, without moving card',()=>{
  const spec=passiveDigitalDefinition(2),d=spec.d,p=passiveDigitalPolicy(),old=p.handlers;
  d.phases.participation=true;
  d.programs.programs['retire-self']=[apply('phase-retire',{actorId:{$ref:'binding.actorId'}})];
  d.actions.push(action('RETIRE_SELF','retire-self'));
  p.handlers=env=>{const h=old(env);return {...h,offers:{...h.offers,'retire-self':()=>({enabled:true,costs:[],targets:[]})}};};
  const e=passiveDigitalAuthority(members,spec,p),send=dispatch(e);enterDigitalAction(e,send);
  const original=flowView(e,'a').passives;
  assert.equal(original.length,2);const count=world(e,'a').cards['p2-active'].count;
  assert.equal(send('b','RETIRE_SELF').status,'committed');
  assert.deepEqual(flowView(e,'a').passives,original);
  assert.equal(world(e,'a').cards['p2-active'].count,count);
  const event=e.history('a').filter(x=>x.kind==='DIGITAL_PASSIVES_CHANGED').at(-1);
  assert.deepEqual(event.payload.active,original);
  assert.equal(send('b','UNDO').status,'committed');assert.deepEqual(flowView(e,'a').passives,original);
});

test('DOTW authored terminal during setup or before next selection never opens a new hand choice',()=>{
  const d=retirementDefinition(2);
  d.programs.programs['early-terminal']=[apply('phase-finish',{outcome:'authored-initial-end'}),apply('counter-delta',{tileId:'left',counterId:'marker',amount:100})];
  d.afterSetupProgram='early-terminal';
  const e=digitalAuthority(members,d,retirementPolicy()),send=dispatch(e);digitalPick(e,['a','b'],send);
  assert.equal(e.view('a').state.terminal,true);assert.equal(flowView(e,'a'),null);
  assert.equal(e.view('b').state.legalActions.length,0);assert.equal(e.history('a').some(x=>x.kind==='DIGITAL_SELECTION_OPENED'),false);

  const later=retirementDefinition(2),p=retirementPolicy(),old=p.handlers;
  later.programs.programs['before-select']=[{op:'branch',predicate:'second-round',then:'early-terminal'}];
  later.programs.programs['early-terminal']=[apply('phase-finish',{outcome:'authored-next-round-end'})];
  p.handlers=env=>{const h=old(env);return {...h,predicates:{...h.predicates,'second-round':({state})=>state.phase.round===2}};};
  const t=createDotwDigitalAuthority({definition:later,policy:p,flow:{...digitalFlow,beforeSelectionProgram:'before-select'}}).createEngine({members,settings:{},randomIndex:({upperBound})=>upperBound-1}),run=dispatch(t);enterDigitalAction(t,run);
  for(const id of ['b','a']){assert.equal(run(id,'END_ACTIONS').status,'committed');assert.equal(answer(t,id,run).status,'committed');}
  assert.equal(t.view('a').state.terminal,true);assert.equal(world(t,'a').phase.round,2);
  assert.equal(flowView(t,'a').round,1);assert.equal(t.history('a').filter(x=>x.kind==='DIGITAL_SELECTION_OPENED').length,1);
});

function quotedDigitalDefinition(n){
  const d=digitalDefinition(n);
  d.resources['item-maps']={min:0,max:1};
  for(const profile of d.setup.profiles)profile.balances['item-maps']=1;
  d.ruleQueries={schemaVersion:1,queries:[
    {id:'quote-cost',type:'integer',bounds:{min:0,max:5,mode:'reject'},layers:[{id:'adjust',operations:['set']}],groups:[]},
    {id:'quote-roll',type:'boolean',layers:[{id:'adjust',operations:['set']}],groups:[]},
    {id:'quote-legal',type:'boolean',layers:[{id:'adjust',operations:['set']}],groups:[]}
  ],modifiers:[
    {id:'discount',query:'quote-cost',layer:'adjust',priority:0,operation:'set',value:1},
    {id:'expensive',query:'quote-cost',layer:'adjust',priority:1,operation:'set',value:5},
    {id:'fixed',query:'quote-roll',layer:'adjust',priority:0,operation:'set',value:false},
    {id:'blocked',query:'quote-legal',layer:'adjust',priority:0,operation:'set',value:false}
  ]};
  d.actionQuotes=[{kind:'USE_TOOL',values:[
    {id:'ap-cost',base:2,query:'quote-cost'},{id:'item-cost',base:1},
    {id:'roll',base:true,query:'quote-roll'},{id:'legal',base:true,query:'quote-legal'},{id:'fixed-result',base:1}
  ],costs:[{resourceId:'ap',value:'ap-cost'},{resourceId:'item-maps',value:'item-cost'}],require:['legal'],randomness:{value:'roll',whenTrue:'roll',undoOnTrue:'lock',labelWhenTrue:'Tung xuc xac test'}}];
  d.programs.programs['use-tool']=[
    {op:'branch',predicate:'action-quote-flag',args:{value:'roll'},then:'sample-tool',else:'fixed-tool'},
    apply('counter-delta',{tileId:{$ref:'binding.input.targetId'},counterId:'marker',amount:{$ref:'memory.tool-result'}})
  ];
  d.programs.programs['sample-tool']=[apply('random-sample',{candidates:[0,1],store:'tool-result'})];
  d.programs.programs['fixed-tool']=[apply('random-sample',{candidates:[{$ref:'binding.input.authority.values.fixed-result'}],store:'tool-result'})];
  d.programs.programs['auto-result'].push(apply('resource-set',{values:[
    {actorId:{$ref:'binding.actorId'},resourceId:'ap',value:3},{actorId:{$ref:'binding.actorId'},resourceId:'item-maps',value:1}
  ]}));
  d.actions.push(action('USE_TOOL','use-tool','id'));
  return d;
}
function quotedDigitalPolicy(){
  const p=digitalPolicy(),old=p.handlers;
  p.ruleQueries={sources:({state,query,context})=>{
    const full=state.accounts[context.actorId].ap===3;
    if(query==='quote-cost'&&context.targetId==='left'&&full)return [{id:'discount-instance',modifierId:'discount'}];
    if(query==='quote-cost'&&context.targetId==='fourth')return [{id:'expensive-instance',modifierId:'expensive'}];
    if(query==='quote-roll'&&context.targetId==='left'&&full)return [{id:'fixed-instance',modifierId:'fixed'}];
    if(query==='quote-legal'&&context.targetId==='third')return [{id:'blocked-instance',modifierId:'blocked'}];
    return [];
  }};
  p.handlers=env=>{const h=old(env);return {...h,offers:{...h.offers,'use-tool':()=>({enabled:true,costs:[],targets:['left','right','third','fourth'].map(id=>({id,label:id}))})}};};
  return p;
}
const quotedAuthority=(seats,d=quotedDigitalDefinition(seats.length),p=quotedDigitalPolicy(),randomIndex=({upperBound})=>upperBound-1)=>createDotwDigitalAuthority({definition:d,policy:p,flow:digitalFlow}).createEngine({members:seats,settings:{},randomIndex});

test('DOTW action quote freezes pre-payment cost/roll facts, combines AP and item, filters guards and affordability, restores on undo',()=>{
  let samples=0;
  const e=quotedAuthority(members,quotedDigitalDefinition(2),quotedDigitalPolicy(),({upperBound})=>(samples++,upperBound-1)),send=dispatch(e);enterDigitalAction(e,send);
  const a=legal(e,'b','USE_TOOL');
  assert.deepEqual(a.targets.map(t=>[t.id,t.randomness,t.undo,t.costs.map(c=>[c.resourceId,c.amount])]),[
    ['left','none','allow',[['ap',-1],['item-maps',-1]]],['right','roll','lock',[['ap',-2],['item-maps',-1]]]
  ]);
  assert.doesNotMatch(JSON.stringify(a),/quoteValues|fixed-result|discount-instance/);
  assert.equal(legal(e,'a','USE_TOOL'),undefined);
  for(const targetId of ['third','fourth'])assert.equal(send('b','USE_TOOL',{targetId}).status,'rejected');
  const before=e.checkpoint();assert.equal(send('b','USE_TOOL',{targetId:'left',costs:[]}).status,'rejected');assert.deepEqual(e.checkpoint(),before);
  const count=samples;
  assert.equal(send('b','USE_TOOL',{targetId:'left'}).status,'committed');
  // Paying AP changes the live roll query, but the committed action uses the
  // pre-payment false value and does not ask the random ledger for a sample.
  assert.equal(samples,count);assert.equal(world(e,'b').resources.ap,2);assert.equal(world(e,'b').resources['item-maps'],0);
  assert.equal(world(e,'a').board.tiles.find(t=>t.id==='left').counters.marker,2);
  assert.equal(legal(e,'b','USE_TOOL').enabled,false);assert.equal(e.view('b').state.canUndo,true);
  assert.equal(send('b','UNDO').status,'committed');assert.deepEqual(legal(e,'b','USE_TOOL'),a);assert.equal(world(e,'b').resources['item-maps'],1);
  assert.equal(send('b','USE_TOOL',{targetId:'right'}).status,'committed');assert.equal(samples,count+1);assert.equal(e.view('b').state.canUndo,false);
  assert.equal(send('b','UNDO').status,'rejected');assert.equal(world(e,'b').resources.ap,1);
  assert.equal(send('b','END_ACTIONS').status,'committed');assert.equal(answer(e,'b',send).status,'committed');
  assert.deepEqual(world(e,'b').resources,{ap:3,'item-maps':1});assert.equal(world(e,'a').phase.active,'a');
  assert.equal(send('b','UNDO').status,'rejected');
});

test('DOTW explicitly reversible random quote reuses original sample, restores item and respects fixed action lock',()=>{
  const d=quotedDigitalDefinition(2);d.actionQuotes[0].randomness.undoOnTrue='allow';
  let samples=0;const e=quotedAuthority(members,d,quotedDigitalPolicy(),({upperBound})=>(samples++,upperBound-1)),send=dispatch(e);enterDigitalAction(e,send);
  const count=samples;assert.equal(legal(e,'b','USE_TOOL').targets.find(t=>t.id==='right').undo,'allow');
  assert.equal(send('b','USE_TOOL',{targetId:'right'}).status,'committed');assert.equal(send('b','UNDO').status,'committed');
  assert.equal(world(e,'b').resources['item-maps'],1);
  assert.equal(send('b','USE_TOOL',{targetId:'right'}).status,'committed');assert.equal(samples,count+1);
  const fixed=quotedDigitalDefinition(2);fixed.actions.find(a=>a.kind==='USE_TOOL').undo='lock';
  const f=quotedAuthority(members,fixed),run=dispatch(f);enterDigitalAction(f,run);
  assert.equal(legal(f,'b','USE_TOOL').targets.find(t=>t.id==='left').undo,'lock');
  assert.equal(run('b','USE_TOOL',{targetId:'left'}).status,'committed');assert.equal(run('b','UNDO').status,'rejected');
});

test('DOTW action quote plans reject bad release refs, protected digital commands, double-charging and invalid refresh atomically',()=>{
  const cases=[
    [d=>d.actionQuotes[0].values[0].query='missing','INVALID_ACTION_QUOTE_PLAN'],
    [d=>d.actionQuotes[0].values[0].query='quote-roll','INVALID_ACTION_QUOTE_PLAN'],
    [d=>d.actionQuotes[0].costs[0].resourceId='missing','INVALID_ACTION_QUOTE_COST'],
    [d=>d.actionQuotes[0].require=['ap-cost'],'INVALID_ACTION_QUOTE_GUARD'],
    [d=>d.actionQuotes[0].randomness.value='ap-cost','INVALID_ACTION_QUOTE_RANDOMNESS'],
    [d=>d.actionQuotes[0].kind='END_ACTIONS','RESERVED_DIGITAL_FLOW']
  ];
  for(const [mutate,code] of cases){const d=quotedDigitalDefinition(2);mutate(d);assert.throws(()=>quotedAuthority(members,d),{code});}
  const p=quotedDigitalPolicy(),old=p.handlers;p.handlers=env=>{const h=old(env);const offer=h.offers['use-tool'];return {...h,offers:{...h.offers,'use-tool':ctx=>({...offer(ctx),costs:[{actorId:ctx.actorId,resourceId:'ap',amount:-1}]})}};};
  const d=quotedDigitalDefinition(2),e=quotedAuthority(members,d,p),send=dispatch(e);
  digitalPick(e,['a','b'],send);for(const id of ['a','b'])assert.equal(send(id,'SELECT_CARD',{targetId:legal(e,id,'SELECT_CARD').targets[0].id}).status,'committed');
  // A malformed authored offer is rejected when the action phase is projected.
  assert.equal(answer(e,'b',send).status,'committed');assert.throws(()=>e.view('b'),{code:'ACTION_QUOTE_COST_COLLISION'});
  const invalid=quotedDigitalDefinition(2);invalid.programs.programs['use-tool'].push(apply('resource-set',{values:[{actorId:{$ref:'binding.actorId'},resourceId:'ap',value:3},{actorId:{$ref:'binding.actorId'},resourceId:'item-maps',value:2}]}));
  const f=quotedAuthority(members,invalid),run=dispatch(f);enterDigitalAction(f,run);const before=f.checkpoint();
  assert.equal(run('b','USE_TOOL',{targetId:'left'}).code,'RESOURCE_CAPACITY');assert.deepEqual(f.checkpoint(),before);
});

test('DOTW targetless quote is bound through an owner-only nested choice, no recomputation after resource payment',()=>{
  const d=quotedDigitalDefinition(2),p=quotedDigitalPolicy(),old=p.handlers,query=p.ruleQueries.sources;
  d.actions.find(a=>a.kind==='USE_TOOL').target='none';
  d.programs.programs['use-tool']=[{op:'choose',provider:'tool-destination',program:'complete-tool',single:'prompt',empty:'reject',undo:'allow'}];
  d.programs.programs['complete-tool']=[
    {op:'branch',predicate:'action-quote-flag',args:{value:'roll'},then:'sample-tool',else:'fixed-tool'},
    apply('counter-delta',{tileId:{$ref:'binding.choice.option.id'},counterId:'marker',amount:{$ref:'memory.tool-result'}})
  ];
  p.ruleQueries.sources=ctx=>ctx.context.targetId===null&&ctx.state.accounts[ctx.context.actorId].ap===3&&ctx.query==='quote-roll'?[{id:'fixed-instance',modifierId:'fixed'}]:query(ctx);
  p.handlers=env=>{const h=old(env);return {...h,choices:{...h.choices,'tool-destination':({binding})=>({ownerId:binding.actorId,options:[{id:'left',label:'Left'},{id:'right',label:'Right'}]})},offers:{...h.offers,'use-tool':()=>({enabled:true,costs:[],targets:[]})}};};
  let samples=0;const e=quotedAuthority(members,d,p,({upperBound})=>(samples++,upperBound-1)),send=dispatch(e);enterDigitalAction(e,send);
  const q=legal(e,'b','USE_TOOL');assert.equal(q.randomness,'none');assert.equal(q.undo,'allow');assert.equal(q.costs.length,2);
  const count=samples;assert.equal(send('b','USE_TOOL').status,'committed');assert.equal(world(e,'b').resources.ap,1);
  const choice=e.view('b').state.pendingChoice;
  assert.doesNotMatch(JSON.stringify(e.view('b')),/quoteValues|fixed-result|fixed-instance/);
  assert.ok(!Object.hasOwn(e.view('a').state.pendingChoice,'options'));
  assert.equal(send('a','ANSWER_CHOICE',{choiceId:choice.choiceId,optionId:'left'}).status,'rejected');
  assert.equal(send('b','ANSWER_CHOICE',{choiceId:choice.choiceId,optionId:'left'}).status,'committed');
  assert.equal(samples,count);assert.equal(world(e,'a').board.tiles.find(t=>t.id==='left').counters.marker,2);
  assert.equal(send('b','UNDO').status,'committed');assert.equal(e.view('b').state.pendingChoice.choiceId,choice.choiceId);
  assert.equal(world(e,'b').resources['item-maps'],0);
  assert.equal(send('b','UNDO').status,'committed');assert.deepEqual(legal(e,'b','USE_TOOL'),q);assert.equal(world(e,'b').resources['item-maps'],1);
});

test('bounded resource set is atomic, exact and rejects duplicate accounts',()=>{
  const r=createResourceRules({ap:{min:0,max:5},item:{min:0,max:1}});
  const before={a:{ap:1,item:0},b:{ap:4,item:1}};
  const values=[{actorId:'a',resourceId:'ap',value:3},{actorId:'a',resourceId:'item',value:1}];
  assert.deepEqual(r.set(before,values),{accounts:{a:{ap:3,item:1},b:{ap:4,item:1}},changes:[{actorId:'a',resourceId:'ap',before:1,after:3},{actorId:'a',resourceId:'item',before:0,after:1}]});
  assert.throws(()=>r.set(before,[...values,values[0]]),{code:'DUPLICATE_RESOURCE_VALUE'});
  assert.throws(()=>r.set(before,[...values,{actorId:'b',resourceId:'item',value:2}]),{code:'RESOURCE_CAPACITY'});
  assert.deepEqual(before,{a:{ap:1,item:0},b:{ap:4,item:1}});
});

test('DOTW declarative action quotes consume mandatory live owner/all modifiers without custom pricing callback',()=>{
  const config=passiveDigitalDefinition(2),d=config.d,p=passiveDigitalPolicy(),old=p.handlers;
  d.actionQuotes=[{kind:'MEASURE',values:[{id:'cost',base:3,query:'cost'},{id:'roll',base:true,query:'needs-roll'}],costs:[{resourceId:'ap',value:'cost'}],require:[],randomness:{value:'roll',whenTrue:'roll',undoOnTrue:'allow'}}];
  d.programs.programs.measure=[
    {op:'branch',predicate:'action-quote-flag',args:{value:'roll'},then:'random-measure',else:'fixed-measure'},
    apply('counter-delta',{tileId:'left',counterId:'marker',amount:{$ref:'memory.measure'}})
  ];
  p.handlers=env=>{const h=old(env);return {...h,offers:{...h.offers,measure:()=>({enabled:true,costs:[],targets:[]})}};};
  let samples=0;const e=passiveDigitalAuthority(members,config,p,({upperBound})=>(samples++,upperBound-1)),send=dispatch(e);enterDigitalAction(e,send);
  const before=legal(e,'b','MEASURE');assert.equal(before.costs[0].amount,-1);assert.equal(before.randomness,'none');
  const count=samples;assert.equal(send('b','MEASURE').status,'committed');assert.equal(samples,count);
  assert.equal(send('b','UNDO').status,'committed');assert.deepEqual(legal(e,'b','MEASURE'),before);
  assert.equal(send('b','REMOVE_SOURCE').status,'committed');
  const changed=legal(e,'b','MEASURE');assert.equal(changed.costs[0].amount,-2);assert.equal(changed.randomness,'roll');
  assert.equal(send('b','UNDO').status,'committed');assert.deepEqual(legal(e,'b','MEASURE'),before);
});

function automaticDeckDefinition(n,{count=2,refill='shuffle',empty='skip',outcomes=false}={}){
  const d=digitalDefinition(n);
  d.setup.shared.zones.push(zone('auto-deck','count',false,count===0?[]:count===1?[card('auto-one',1)]:[card('auto-one',1),card('auto-two',1)]),zone('auto-active','public',false,[]),zone('auto-discard','public',false,[]));
  d.triggerIds=['automatic'];
  d.content.collections.cards.push(
    {id:'auto-one',label:'Test automatic one',assetId:'pile-deck',abilities:[{id:'pick',trigger:'automatic',program:'deck-first'},{id:'extra',trigger:'automatic',program:'deck-extra'}]},
    {id:'auto-two',label:'Test automatic two',abilities:[{id:'simple',trigger:'automatic',program:'deck-second'}]}
  );
  d.assetIds.push('pile-deck');
  d.deckSequences=[{id:'automatic',source:'auto-deck',active:'auto-active',discard:'auto-discard',cardDefinitions:['auto-one','auto-two'],trigger:'automatic',refill,empty}];
  d.programs.programs['automatic-test']=[{op:'call',program:'deck-run-automatic'},apply('resource-set',{values:[{actorId:{$ref:'binding.actorId'},resourceId:'ap',value:3}]})];
  d.programs.programs['deck-first']=[{op:'choose',provider:'deck-target',program:'deck-target-result',undo:'allow',empty:'reject',single:'prompt'}];
  d.programs.programs['deck-target-result']=[apply('counter-delta',{tileId:{$ref:'binding.choice.option.id'},counterId:'marker',amount:1})];
  d.programs.programs['deck-extra']=[apply('counter-delta',{tileId:'fourth',counterId:'marker',amount:1})];
  d.programs.programs['deck-second']=[apply('counter-delta',{tileId:'left',counterId:'marker',amount:1})];
  if(outcomes)d.outcomeChecks=[{outcome:'lower-priority',predicate:'deck-goal',priority:0,after:['counter-delta']},{outcome:'authored-complete',predicate:'deck-goal',priority:10,after:['counter-delta']}];
  return d;
}
function automaticDeckPolicy(){
  const p=digitalPolicy(),old=p.handlers;
  p.handlers=env=>{const h=old(env);return {...h,predicates:{...h.predicates,'deck-goal':({state})=>state.phase.phaseId==='auto'&&state.board.cells.third.counters.marker>=1},choices:{...h.choices,'deck-target':({binding})=>({ownerId:binding.actorId,options:[{id:'third',label:'Third'},{id:'left',label:'Left'}]})}};};
  return p;
}
const deckAuthority=(seats,d=automaticDeckDefinition(seats.length),p=automaticDeckPolicy(),randomIndex=({upperBound})=>upperBound-1)=>createDotwDigitalAuthority({definition:d,policy:p,flow:digitalFlow}).createEngine({members:seats,settings:{},randomIndex});
const revealNext=(e,send,actors=['a','b'])=>{
  for(const id of actors)assert.equal(send(id,'SELECT_CARD',{targetId:legal(e,id,'SELECT_CARD').targets[0].id}).status,'committed');
  assert.equal(answer(e,actors.at(-1),send).status,'committed');
};
const chooseDeckTarget=(e,send,id,target='third')=>{const c=e.view(id).state.pendingChoice;return send(id,'ANSWER_CHOICE',{choiceId:c.choiceId,optionId:target});};

test('automatic deck sequence reveals only drawn card, pauses for real choice, completes all abilities and refills only on empty deck',()=>{
  let samples=0;const e=deckAuthority(members,automaticDeckDefinition(2),automaticDeckPolicy(),({upperBound})=>(samples++,upperBound-1)),send=dispatch(e);enterDigitalAction(e,send);
  assert.deepEqual(world(e,'a').cards['shared-auto-deck'],{count:2});assert.deepEqual(world(e,'a').resolvingCards,[]);
  assert.doesNotMatch(JSON.stringify(e.view('a')),/auto-two|Test automatic two/);
  const initialSamples=samples;
  assert.equal(send('b','END_ACTIONS').status,'committed');assert.equal(world(e,'a').phase.phaseId,'auto');
  const shown=world(e,'a').resolvingCards[0];assert.equal(shown.card.definitionId,'auto-one');assert.equal(shown.actorId,'b');
  assert.deepEqual(world(e,'a').cards['shared-auto-deck'],{count:1});assert.doesNotMatch(JSON.stringify(e.view('a')),/auto-two|Test automatic two/);
  assert.equal(world(e,'a').cards['shared-auto-discard'].count,0);
  assert.equal(send('b','UNDO').status,'rejected');assert.equal(e.view('a').state.pendingChoice.ownerId,'b');assert.ok(!Object.hasOwn(e.view('a').state.pendingChoice,'options'));
  assert.equal(chooseDeckTarget(e,send,'a').status,'rejected');
  const before=e.checkpoint();assert.equal(chooseDeckTarget(e,send,'b','bad').status,'rejected');assert.deepEqual(e.checkpoint(),before);
  assert.equal(chooseDeckTarget(e,send,'b').status,'committed');
  assert.equal(world(e,'a').phase.active,'a');assert.deepEqual(world(e,'a').resolvingCards,[]);
  assert.equal(world(e,'a').cards['shared-auto-discard'].cards[0].id,shown.card.id);
  assert.equal(world(e,'a').board.tiles.find(t=>t.id==='third').counters.marker,1);
  assert.equal(world(e,'a').board.tiles.find(t=>t.id==='fourth').counters.marker,1);
  assert.equal(send('a','END_ACTIONS').status,'committed');assert.equal(world(e,'a').phase.round,2);
  assert.equal(world(e,'a').cards['shared-auto-deck'].count,0);assert.equal(world(e,'a').cards['shared-auto-discard'].count,2);assert.equal(samples,initialSamples);
  revealNext(e,send);
  assert.equal(send('b','END_ACTIONS').status,'committed');
  assert.equal(samples,initialSamples+1);assert.equal(world(e,'a').resolvingCards[0].card.id,shown.card.id);
  assert.equal(world(e,'a').cards['shared-auto-discard'].count,0);
  assert.ok(e.history('a').some(x=>x.kind==='DECK_REFILLED'&&x.payload.count===2&&x.payload.shuffled));
  assert.equal(chooseDeckTarget(e,send,'b').status,'committed');
  const events=e.history('a').filter(x=>x.kind.startsWith('DECK_')).map(x=>x.kind);
  assert.deepEqual(events,['DECK_DRAW_STARTED','DECK_CARD_REVEALED','DECK_CARD_RESOLVED','DECK_DRAW_STARTED','DECK_CARD_REVEALED','DECK_CARD_RESOLVED','DECK_REFILLED','DECK_DRAW_STARTED','DECK_CARD_REVEALED','DECK_CARD_RESOLVED']);
  assert.equal(send('a','END_ACTIONS').status,'committed');assert.equal(e.view('a').state.terminal,true);assert.equal(world(e,'a').phase.outcome,'round-limit');
});

test('automatic deck check terminates during selected child before remaining abilities, discard, refill or turn transfer',()=>{
  const e=deckAuthority(members,automaticDeckDefinition(2,{outcomes:true})),send=dispatch(e);enterDigitalAction(e,send);
  assert.equal(send('b','END_ACTIONS').status,'committed');assert.equal(chooseDeckTarget(e,send,'b').status,'committed');
  assert.equal(e.view('a').state.terminal,true);assert.equal(world(e,'a').phase.outcome,'authored-complete');
  assert.equal(world(e,'a').board.tiles.find(t=>t.id==='third').counters.marker,1);
  assert.equal(world(e,'a').board.tiles.find(t=>t.id==='fourth').counters.marker,0);
  assert.equal(world(e,'a').resolvingCards[0].card.definitionId,'auto-one');
  assert.equal(world(e,'a').cards['shared-auto-discard'].count,0);
  const history=e.history('a');assert.equal(history.filter(x=>x.kind==='GAME_ENDED').length,1);assert.equal(history.filter(x=>x.kind==='DECK_CARD_RESOLVED').length,0);
  const batch=history.filter(x=>x.kind==='EFFECT_BATCH_COMPLETED').at(-1);assert.deepEqual(batch.payload.items.map(x=>x.status),['done','skipped']);
  assert.equal(e.view('b').state.pendingChoice,null);assert.deepEqual(e.view('b').state.effectBatches,[]);assert.equal(send('b','UNDO').status,'rejected');
});

test('automatic deck empty policy is explicit; skip advances without effects, reject rolls back, singleton refill never draws RNG',()=>{
  for(const empty of ['skip','reject']){
    const e=deckAuthority(members,automaticDeckDefinition(2,{count:0,refill:'none',empty})),send=dispatch(e);enterDigitalAction(e,send);const before=e.checkpoint(),r=send('b','END_ACTIONS');
    if(empty==='reject'){assert.equal(r.code,'EMPTY_AUTOMATIC_DECK');assert.deepEqual(e.checkpoint(),before);}
    else{assert.equal(r.status,'committed');assert.equal(world(e,'a').phase.active,'a');assert.ok(e.history('a').some(x=>x.kind==='DECK_DRAW_SKIPPED'));assert.equal(world(e,'a').resolvingCards.length,0);}
  }
  let count=0;const e=deckAuthority(members,automaticDeckDefinition(2,{count:1}),automaticDeckPolicy(),({upperBound})=>(count++,upperBound-1)),send=dispatch(e);enterDigitalAction(e,send);const samples=count;
  for(const id of ['b','a']){assert.equal(send(id,'END_ACTIONS').status,'committed');assert.equal(chooseDeckTarget(e,send,id).status,'committed');}
  assert.equal(count,samples);assert.ok(e.history('a').some(x=>x.kind==='DECK_REFILLED'&&x.payload.count===1&&!x.payload.shuffled));assert.equal(world(e,'a').phase.round,2);
});

test('automatic deck declarations and malformed child effects fail closed without publishing partial draws',()=>{
  const cases=[
    [d=>d.deckSequences[0].active='auto-deck','INVALID_DECK_SEQUENCE'],
    [d=>d.setup.shared.zones.find(z=>z.id==='auto-active').visibility='count','INVALID_DECK_SEQUENCE_ZONES'],
    [d=>d.deckSequences[0].cardDefinitions=['missing'],'INVALID_DECK_SEQUENCE'],
    [d=>d.content.collections.cards.find(c=>c.id==='auto-one').abilities=[],'MISSING_DECK_CARD_PROGRAM'],
    [d=>d.programs.programs['deck-run-automatic']=[],'RESERVED_DECK_SEQUENCE'],
    [d=>d.programs.programs['deck-extra']=[{op:'call',program:'deck-run-automatic'}],'PROGRAM_CYCLE'],
    [d=>d.outcomeChecks=[{outcome:'bad',predicate:'missing',priority:1,after:'all'}],'INVALID_OUTCOME_CHECK']
  ];
  for(const [mutate,code] of cases){const d=automaticDeckDefinition(2);mutate(d);assert.throws(()=>deckAuthority(members,d),{code});}
  const d=automaticDeckDefinition(2);d.programs.programs['deck-extra']=[apply('counter-delta',{tileId:'fourth',counterId:'marker',amount:100})];
  const e=deckAuthority(members,d),send=dispatch(e);enterDigitalAction(e,send);assert.equal(send('b','END_ACTIONS').status,'committed');const before=e.checkpoint();
  assert.equal(chooseDeckTarget(e,send,'b').status,'rejected');assert.deepEqual(e.checkpoint(),before);
  assert.equal(world(e,'a').resolvingCards[0].card.definitionId,'auto-one');
  const corrupt=automaticDeckDefinition(2);corrupt.programs.programs['deck-extra']=[apply('card-move',{from:'shared-auto-active',to:'shared-auto-discard',cardId:{$ref:'binding.trigger.data.instanceId'}})];
  const f=deckAuthority(members,corrupt),run=dispatch(f);enterDigitalAction(f,run);assert.equal(run('b','END_ACTIONS').status,'committed');const stable=f.checkpoint();
  assert.equal(chooseDeckTarget(f,run,'b').code,'INVALID_DECK_SEQUENCE_STATE');assert.deepEqual(f.checkpoint(),stable);
});

test('authored outcome on atomic action payment stops even the first program instruction and locks undo',()=>{
  const d=quotedDigitalDefinition(2),p=quotedDigitalPolicy(),old=p.handlers;
  d.outcomeChecks=[{outcome:'payment-terminal',predicate:'payment-goal',priority:1,after:['action-payment']}];
  p.handlers=env=>{const h=old(env);return {...h,predicates:{...h.predicates,'payment-goal':({state,binding})=>state.accounts[binding.actorId]['item-maps']===0}};};
  let samples=0;const e=quotedAuthority(members,d,p,({upperBound})=>(samples++,upperBound-1)),send=dispatch(e);enterDigitalAction(e,send);const count=samples;
  assert.equal(send('b','USE_TOOL',{targetId:'right'}).status,'committed');assert.equal(samples,count);
  assert.equal(e.view('a').state.terminal,true);assert.equal(world(e,'a').phase.outcome,'payment-terminal');
  assert.equal(world(e,'b').resources['item-maps'],0);assert.equal(world(e,'b').resources.ap,1);
  assert.equal(e.history('a').filter(x=>x.kind==='RANDOM_RESOLVED').length,0);assert.equal(send('b','UNDO').status,'rejected');
});

test('independent nested automatic decks wait in one continuation without losing outer card binding',()=>{
  const d=automaticDeckDefinition(2);
  d.setup.shared.zones.push(zone('second-deck','count',false,[card('nested-auto',1)]),zone('second-active','public',false,[]),zone('second-discard','public',false,[]));
  d.content.collections.cards.push({id:'nested-auto',label:'Nested test',abilities:[{id:'nested',trigger:'automatic',program:'nested-effect'}]});
  d.deckSequences.push({id:'nested',source:'second-deck',active:'second-active',discard:'second-discard',cardDefinitions:['nested-auto'],trigger:'automatic',refill:'none',empty:'reject'});
  d.programs.programs['deck-first']=[{op:'call',program:'deck-run-nested'},apply('counter-delta',{tileId:'fourth',counterId:'marker',amount:1})];
  d.programs.programs['nested-effect']=[{op:'choose',provider:'deck-target',program:'deck-target-result',undo:'allow',empty:'reject',single:'prompt'}];
  const e=deckAuthority(members,d),send=dispatch(e);enterDigitalAction(e,send);assert.equal(send('b','END_ACTIONS').status,'committed');
  assert.deepEqual(world(e,'a').resolvingCards.map(r=>r.sequenceId),['automatic','nested']);
  assert.equal(e.view('a').state.effectBatches.length,2);
  assert.equal(chooseDeckTarget(e,send,'b').status,'committed');assert.deepEqual(world(e,'a').resolvingCards,[]);
  assert.deepEqual(e.history('a').filter(x=>x.kind==='DECK_CARD_RESOLVED').map(x=>x.payload.sequenceId),['nested','automatic']);
  assert.equal(world(e,'a').board.tiles.find(x=>x.id==='fourth').counters.marker,2);assert.equal(world(e,'a').phase.active,'a');
});

test('outcome check scope and priority validate and bad predicate rolls back the current mutation',()=>{
  const invalid=automaticDeckDefinition(2,{outcomes:true});invalid.outcomeChecks[1].priority=0;assert.throws(()=>deckAuthority(members,invalid),{code:'INVALID_OUTCOME_CHECK'});
  const unknown=automaticDeckDefinition(2,{outcomes:true});unknown.outcomeChecks[0].after=['unknown-effect'];assert.throws(()=>deckAuthority(members,unknown),{code:'INVALID_OUTCOME_CHECK'});
  const d=automaticDeckDefinition(2,{outcomes:true}),p=automaticDeckPolicy(),old=p.handlers;
  p.handlers=env=>{const h=old(env);return {...h,predicates:{...h.predicates,'deck-goal':({state})=>state.phase.phaseId==='auto'?'not-a-boolean':false}};};
  const e=deckAuthority(members,d,p),send=dispatch(e);enterDigitalAction(e,send);assert.equal(send('b','END_ACTIONS').status,'committed');const before=e.checkpoint();
  assert.equal(chooseDeckTarget(e,send,'b').code,'INVALID_OUTCOME_PREDICATE');assert.deepEqual(e.checkpoint(),before);
});

// The production DOTW composition boundary uses catalog definitions instead of
// the old neutral fixture's actor-index reveal callbacks. These definitions
// are deliberately neutral contract data, not the actual game catalog.
function boundDotwDomain({refill=true,exhausted=false,terminal=false}={}){
  const d=automaticDeckDefinition(2,{outcomes:terminal});
  d.gameId=d.content.gameId='dotw';d.setup.turnOrder='seat';d.triggerIds.push('reveal');
  const alpha=d.content.collections.cards.find(c=>c.id==='alpha');
  alpha.label='Catalog Alpha';alpha.description='Neutral integration ability';
  alpha.abilities=[{id:'choice',trigger:'reveal',program:'reveal-first'},{id:'increment',trigger:'reveal',program:'reveal-other'}];
  for(const p of d.setup.profiles){
    const a=p.optionId==='one',deck=p.zones.find(z=>z.id==='deck');
    deck.shuffle=false;deck.cards=a?(refill||exhausted?[]:[card('alpha',2)]):[card('beta',2)];
    p.deals=a?[]:[{from:'deck',to:'hand',count:1}];
    p.zones.push(zone('used','count',false,a&&refill&&!exhausted?[card('alpha',2)]:[]),zone('parking','owner',false,[card('alpha',1)]));
  }
  const p=automaticDeckPolicy();for(const k of ['digitalCardOptions','digitalCardLabel','digitalCardPublicView','digitalRevealProgram'])delete p[k];
  const bindings={handZone:'hand',selectableCards:['alpha','beta'],revealTrigger:'reveal',automaticProgram:'automatic-test',emptyHand:{drawZone:'deck',refill:{zone:'used',shuffle:true}}};
  return {definition:d,policy:p,bindings};
}
const boundEngine=(config=boundDotwDomain(),randomIndex=({upperBound})=>upperBound-1)=>createDotwMultiplayerAuthority(config).createEngine({members,settings:{hardMachineCards:0},randomIndex});

test('DOTW catalog binding: only the owned hand, empty-hand refill/draw, private identities, catalog labels and multiple ordered reveal abilities',()=>{
  const e=boundEngine(),send=dispatch(e);pickBoth(send);
  const a=legal(e,'a','SELECT_CARD'),b=legal(e,'b','SELECT_CARD');
  assert.deepEqual(a.targets.map(x=>x.label),['Catalog Alpha']);assert.deepEqual(b.targets.map(x=>x.label),['beta']);
  assert.equal(world(e,'a').cards['p1-hand'].count,1);assert.equal(world(e,'a').cards['p1-deck'].count,1);assert.equal(world(e,'a').cards['p1-used'].count,0);
  assert.equal(world(e,'b').cards['p2-deck'].count,1);assert.equal(world(e,'b').cards['p2-used'].count,0);assert.deepEqual(world(e,'b').cards['p1-hand'],{count:1});
  const events=e.history('b').filter(x=>x.kind.startsWith('DIGITAL_HAND_'));
  assert.deepEqual(events.map(x=>[x.kind,x.payload]),[['DIGITAL_HAND_REFILLED',{actorId:'a',count:2}],['DIGITAL_HAND_FALLBACK',{actorId:'a',count:1}]]);
  assert.ok(!JSON.stringify(events).includes(a.targets[0].id));
  const parked=world(e,'a').cards['p1-parking'].cards[0].id;assert.equal(send('a','SELECT_CARD',{targetId:parked}).status,'rejected');
  assert.equal(send('a','SELECT_CARD',{targetId:b.targets[0].id}).status,'rejected');
  assert.equal(send('a','SELECT_CARD',{targetId:a.targets[0].id}).status,'committed');assert.ok(!JSON.stringify(flowView(e,'b')).includes(a.targets[0].id));
  assert.equal(send('b','SELECT_CARD',{targetId:b.targets[0].id}).status,'committed');
  assert.equal(e.view('b').state.pendingChoice.ownerId,'a');assert.equal(world(e,'a').board.tiles.find(t=>t.id==='right').counters.marker,0);
  assert.deepEqual(flowView(e,'b').revealedCards[0].card,{id:a.targets[0].id,label:'Catalog Alpha',description:'Neutral integration ability'});
  assert.equal(answer(e,'a',send).status,'committed');assert.equal(world(e,'a').board.tiles.find(t=>t.id==='right').counters.marker,1);
  assert.equal(world(e,'a').phase.active,'b');assert.equal(world(e,'a').phase.phaseId,'act');
  assert.deepEqual(e.history('a').filter(x=>x.kind==='EFFECT_STARTED').map(x=>x.payload.actorStatuses.find(s=>s.status==='processing').actorId),['a','b']);
});

test('DOTW domain composition runs authored machine deck and outcome from the same catalog-bound controller',()=>{
  const e=boundEngine(boundDotwDomain({refill:false,terminal:true})),send=dispatch(e);pickBoth(send);
  assert.deepEqual(e.history('a').filter(x=>x.kind.startsWith('DIGITAL_HAND_')).map(x=>x.kind),['DIGITAL_HAND_FALLBACK']);
  for(const id of ['a','b'])assert.equal(send(id,'SELECT_CARD',{targetId:legal(e,id,'SELECT_CARD').targets[0].id}).status,'committed');
  assert.equal(answer(e,'a',send).status,'committed');
  assert.equal(send('b','END_ACTIONS').status,'committed');assert.equal(world(e,'a').phase.phaseId,'auto');
  assert.equal(world(e,'a').resolvingCards[0].card.label,'Test automatic one');assert.equal(send('b','UNDO').status,'rejected');
  assert.equal(chooseDeckTarget(e,send,'b').status,'committed');assert.equal(e.view('a').state.terminal,true);
  assert.equal(world(e,'a').phase.outcome,'authored-complete');assert.equal(world(e,'a').board.tiles.find(t=>t.id==='fourth').counters.marker,0);
  assert.equal(send('b','UNDO').status,'rejected');assert.equal(e.view('a').state.pendingChoice,null);
});

test('DOTW content binding rejects invalid declarations, reserved programs, visibility and callback overrides',()=>{
  const bad=(edit,code)=>{const x=boundDotwDomain();edit(x);assert.throws(()=>boundEngine(x),{code});};
  bad(x=>x.bindings.selectableCards.push('missing'),'UNKNOWN_DOTW_SELECTION_CARD');
  bad(x=>x.bindings.selectableCards.push('alpha'),'INVALID_DOTW_CONTENT_BINDINGS');
  bad(x=>x.definition.setup.profiles[0].zones.find(z=>z.id==='hand').visibility='public','INVALID_DOTW_HAND_ZONE');
  bad(x=>x.definition.setup.profiles[0].zones.find(z=>z.id==='deck').visibility='hidden','INVALID_DOTW_HAND_FALLBACK_ZONE');
  bad(x=>x.definition.setup.profiles[0].zones.find(z=>z.id==='used').cards.push(card('gamma',1)),'INVALID_DOTW_HAND_FALLBACK_CARD');
  bad(x=>x.definition.content.collections.cards[0].abilities.push({id:'unknown',trigger:'reveal',program:'missing'}),'UNKNOWN_DOTW_CONTENT_PROGRAM');
  bad(x=>x.definition.programs.programs['dotw-content-reveal-0']=[],'RESERVED_DOTW_CONTENT_PROGRAM');
  bad(x=>x.definition.phases.turnPhases[0].undoOnEnter='lock','INVALID_DOTW_MULTIPLAYER_PHASES');
  bad(x=>x.policy.digitalCardOptions=()=>[],'DOTW_CONTENT_POLICY_COLLISION');
  bad(x=>x.bindings.emptyHand.refill.zone='hand','INVALID_DOTW_HAND_FALLBACK');
});

test('DOTW exhausted hand fails closed without partial setup, events or fabricated cards',()=>{
  const e=boundEngine(boundDotwDomain({exhausted:true})),send=dispatch(e);
  assert.equal(send('a','SELECT_FACTION',{targetId:'one'}).status,'committed');assert.equal(send('b','SELECT_FACTION',{targetId:'two'}).status,'committed');
  const checkpoint=e.checkpoint(),events=e.history('a');
  assert.equal(send('a','START_SETUP').code,'DOTW_HAND_EXHAUSTED');assert.deepEqual(e.checkpoint(),checkpoint);assert.deepEqual(e.history('a'),events);
});

test('DOTW multiplayer release forwards explicit room difficulty and exact version; authenticated room reaches authored terminal',async t=>{
  const calls=[];
  const configured=settings=>{const config=boundDotwDomain({terminal:true}),source=config.definition.setup.shared.zones.find(z=>z.id==='auto-deck');source.cards=[card('auto-one',1),...(settings.hardMachineCards?[card('auto-two',settings.hardMachineCards)]:[])];return {...config,difficulty:{zone:'auto-deck',hardCards:['auto-two']}};};
  const release=createDotwMultiplayerRelease({version:'1.0.0',domainForSettings:settings=>{calls.push(settings.hardMachineCards);return configured(settings);}});
  const mismatch=createDotwMultiplayerRelease({version:'1.0.0',domainForSettings:()=>configured({hardMachineCards:1})});assert.throws(()=>mismatch.createEngine({members,settings:{hardMachineCards:7}}),{code:'DOTW_DIFFICULTY_MISMATCH'});
  const malformed=createDotwMultiplayerRelease({version:'1.0.0',domainForSettings:()=>({...configured({hardMachineCards:0}),difficulty:{zone:'auto-deck',hardCards:['unknown']}})});assert.throws(()=>malformed.createEngine({members,settings:{hardMachineCards:0}}),{code:'INVALID_DOTW_DIFFICULTY_BINDING'});
  assert.throws(()=>release.createEngine({members,settings:{hardMachineCards:8}}),{code:'INVALID_DOTW_ROOM_SETTINGS'});
  assert.throws(()=>release.createEngine({members,settings:{}}),{code:'INVALID_DOTW_ROOM_SETTINGS'});
  const wrong=createDotwMultiplayerRelease({version:'1.0.1',domainForSettings:()=>boundDotwDomain()});assert.throws(()=>wrong.createEngine({members,settings:{hardMachineCards:0}}),{code:'INVALID_DOTW_RELEASE_VERSION'});
  const roomService=createRoomService({catalog:{schemaVersion:1,games:[{id:'dotw',title:'Contract',description:'Test only',status:'available',modes:[{id:'multiplayer',label:'Multiplayer',availability:'available',minPlayers:2,maxPlayers:4}]}]},policies:[{gameId:'dotw',modeId:'multiplayer',settings:[{id:'hardMachineCards',label:'Test difficulty',min:0,max:7}]}],releases:[release]});
  const server=createPreviewServer({roomService});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const baseUrl=new URL('http://127.0.0.1:'+server.address().port+'/api/'),clients=[createRoomClient({baseUrl}),createRoomClient({baseUrl})];
  const host=await clients[0].create({gameId:'dotw',modeId:'multiplayer',capacity:2,displayName:'Host',settings:{hardMachineCards:7}});
  const guest=await clients[1].join({roomId:host.receipt.roomId,inviteSecret:host.inviteSecret,displayName:'Guest'}),seats=[host,guest],auth=i=>({roomId:host.receipt.roomId,seatToken:seats[i].seatToken});
  await clients[0].start(auth(0));assert.deepEqual(calls,[7]);
  const read=async i=>(await clients[i].game(auth(i))).view;let serial=0;
  const run=async(i,kind,payload={})=>{const current=await read(i);const result=await clients[i].command({...auth(i),command:{kind,payload,commandId:'bound-'+(++serial),expectedRevision:current.revision}});assert.equal(result.receipt.status,'committed');return result;};
  await run(0,'SELECT_FACTION',{targetId:'one'});await run(1,'SELECT_FACTION',{targetId:'two'});await run(0,'START_SETUP');
  assert.deepEqual((await read(0)).state.world.cards['shared-auto-deck'],{count:8});
  for(const i of [0,1]){const v=await read(i);await run(i,'SELECT_CARD',{targetId:v.state.legalActions.find(a=>a.kind==='SELECT_CARD').targets[0].id});}
  const c=(await read(0)).state.pendingChoice;await run(0,'ANSWER_CHOICE',{choiceId:c.choiceId,optionId:'go'});
  await run(1,'END_ACTIONS');const deck=(await read(1)).state.pendingChoice;await run(1,'ANSWER_CHOICE',{choiceId:deck.choiceId,optionId:'third'});
  for(const i of [0,1]){const v=await read(i);assert.equal(v.state.terminal,true);assert.equal(v.state.world.phase.outcome,'authored-complete');}
});

test('DOTW empty-hand fallback rechecks the next round and never undoes across prior machine processing',()=>{
  const e=boundEngine(boundDotwDomain({refill:false})),send=dispatch(e);pickBoth(send);
  const previous=legal(e,'a','SELECT_CARD').targets[0].id;
  for(const id of ['a','b'])assert.equal(send(id,'SELECT_CARD',{targetId:legal(e,id,'SELECT_CARD').targets[0].id}).status,'committed');
  assert.equal(answer(e,'a',send).status,'committed');assert.equal(send('b','END_ACTIONS').status,'committed');assert.equal(chooseDeckTarget(e,send,'b').status,'committed');
  assert.equal(world(e,'a').phase.active,'a');assert.equal(send('a','PLAY_CARD',{targetId:previous}).status,'committed');assert.equal(world(e,'a').cards['p1-hand'].count,0);assert.equal(send('a','UNDO').status,'committed');
  assert.equal(send('a','PLAY_CARD',{targetId:previous}).status,'committed');assert.equal(send('a','END_ACTIONS').status,'committed');
  assert.equal(world(e,'a').phase.round,2);assert.equal(world(e,'a').phase.phaseId,'collect');assert.equal(send('a','UNDO').status,'rejected');
  assert.notEqual(legal(e,'a','SELECT_CARD').targets[0].id,previous);assert.equal(world(e,'a').cards['p1-deck'].count,0);
  assert.deepEqual(e.history('b').filter(x=>x.kind==='DIGITAL_HAND_FALLBACK').map(x=>x.payload.actorId),['a','a']);
});

// Neutral original contract data only. No actual game map/piece data.
function placementDomain({impossible=false,order='seat',terminal=false}={}){
  const config=boundDotwDomain({refill:false,terminal}),d=config.definition;
  d.setup.turnOrder='consensus-first';
  for(const p of d.setup.profiles)p.pieces[0].tileId=null;
  config.bindings.initialPlacement={order,profiles:d.setup.profiles.map(p=>({optionId:p.optionId,placements:[{pieceDefinitionId:'token',tiles:p.optionId==='one'?(impossible?['left']:['left','right','third']):p.optionId==='two'?['left']:['fourth','third'] }]}))};
  return config;
}
function voteBoth(send,a='a',b='b',candidate=b){
  assert.equal(send(a,'VOTE_FIRST_PLAYER',{targetId:candidate}).status,'committed');assert.equal(send(b,'VOTE_FIRST_PLAYER',{targetId:candidate}).status,'committed');
}
const choosePlacement=(e,send,actorId,optionId)=>send(actorId,'ANSWER_CHOICE',{choiceId:e.view(actorId).state.pendingChoice.choiceId,optionId});

test('public first-player consensus: visible disagreement, change vote, changing faction resets, host cannot bypass, no RNG or seat reassign',()=>{
  const config=boundDotwDomain();config.definition.setup.turnOrder='consensus-first';
  const samples=[],e=boundEngine(config,ctx=>(samples.push(ctx.slot),ctx.upperBound-1)),send=dispatch(e);
  assert.equal(send('a','VOTE_FIRST_PLAYER',{targetId:'b'}).status,'rejected');
  assert.equal(send('a','SELECT_FACTION',{targetId:'one'}).status,'committed');assert.equal(send('b','SELECT_FACTION',{targetId:'two'}).status,'committed');
  assert.equal(send('a','START_SETUP').status,'rejected');assert.equal(send('a','VOTE_FIRST_PLAYER',{targetId:'b'}).status,'committed');
  assert.equal(send('b','VOTE_FIRST_PLAYER',{targetId:'a'}).status,'committed');
  assert.deepEqual(world(e,'a').firstPlayerSelection.votes,[{actorId:'a',candidateId:'b'},{actorId:'b',candidateId:'a'}]);assert.equal(world(e,'b').firstPlayerSelection.firstActorId,null);
  assert.equal(send('a','START_SETUP').status,'rejected');assert.equal(send('b','VOTE_FIRST_PLAYER',{targetId:'b'}).status,'committed');assert.equal(world(e,'a').firstPlayerSelection.firstActorId,'b');
  assert.equal(send('b','CLEAR_FACTION').status,'committed');assert.ok(world(e,'a').firstPlayerSelection.votes.every(v=>v.candidateId===null));
  assert.equal(send('b','SELECT_FACTION',{targetId:'two'}).status,'committed');voteBoth(send);assert.equal(send('b','START_SETUP').status,'rejected');assert.equal(send('a','START_SETUP').status,'committed');
  assert.deepEqual(world(e,'a').phase.order,['b','a']);assert.equal(world(e,'b').firstPlayerSelection.locked,true);assert.equal(world(e,'a').cards['p1-hand'].cards[0].definitionId,'alpha');assert.equal(world(e,'b').cards['p2-hand'].cards[0].definitionId,'beta');
  assert.ok(!samples.includes('setup-first-player'));assert.equal(send('a','VOTE_FIRST_PLAYER',{targetId:'a'}).status,'rejected');assert.equal(send('a','UNDO').status,'rejected');
});

test('DOTW setup placement waits for owned map choices, prevents a dead-end, shows each piece and only then opens round',()=>{
  const e=boundEngine(placementDomain()),send=dispatch(e);
  assert.equal(send('a','SELECT_FACTION',{targetId:'one'}).status,'committed');assert.equal(send('b','SELECT_FACTION',{targetId:'two'}).status,'committed');voteBoth(send);
  assert.equal(send('a','START_SETUP').status,'committed');assert.equal(flowView(e,'a'),null);assert.equal(world(e,'a').board.pieces.length,0);assert.deepEqual(world(e,'a').extra.dotwSetupPlacement.current,{actorId:'a',label:'Token'});
  const before=e.view('a').state.pendingChoice;assert.equal(before.ownerId,'a');assert.deepEqual(before.options.map(o=>o.id),['right','third']);assert.deepEqual(before.presentation,{target:'tile',prompt:'Chọn ô đặt quân khởi đầu'});
  assert.ok(!Object.hasOwn(e.view('b').state.pendingChoice,'options'));assert.equal(legal(e,'a','SELECT_CARD'),undefined);
  assert.equal(send('b','ANSWER_CHOICE',{choiceId:before.choiceId,optionId:'right'}).status,'rejected');assert.equal(choosePlacement(e,send,'a','left').status,'rejected');
  assert.equal(choosePlacement(e,send,'a','right').status,'committed');assert.equal(send('a','UNDO').status,'rejected');assert.deepEqual(world(e,'b').board.pieces.map(p=>[p.ownerId,p.tileId]),[['a','right']]);
  assert.equal(e.view('b').state.pendingChoice.ownerId,'b');assert.deepEqual(e.view('b').state.pendingChoice.options.map(o=>o.id),['left']);assert.equal(flowView(e,'b'),null);
  assert.deepEqual(world(e,'a').extra.dotwSetupPlacement.participants,[{actorId:'a',total:1,remaining:0},{actorId:'b',total:1,remaining:1}]);
  assert.equal(choosePlacement(e,send,'b','left').status,'committed');assert.deepEqual(world(e,'a').board.pieces.map(p=>[p.ownerId,p.tileId]),[['a','right'],['b','left']]);assert.equal(world(e,'a').extra.dotwSetupPlacement,null);
  assert.equal(e.view('a').state.pendingChoice,null);assert.ok(legal(e,'a','SELECT_CARD').enabled);assert.ok(legal(e,'b','SELECT_CARD').enabled);assert.deepEqual(world(e,'a').phase.order,['b','a']);
  const kinds=e.history('b').map(x=>x.kind);assert.equal(kinds.filter(x=>x==='SETUP_COMPLETED').length,1);assert.ok(kinds.indexOf('SETUP_BOARD_BUILT')<kinds.indexOf('PIECE_PLACED'));assert.ok(kinds.lastIndexOf('PIECE_PLACED')<kinds.indexOf('SETUP_COMPLETED'));assert.ok(kinds.indexOf('SETUP_COMPLETED')<kinds.indexOf('DIGITAL_SELECTION_OPENED'));
});

test('DOTW impossible initial placement rejects atomic setup and invalid authored profile/target declarations',()=>{
  const e=boundEngine(placementDomain({impossible:true})),send=dispatch(e);assert.equal(send('a','SELECT_FACTION',{targetId:'one'}).status,'committed');assert.equal(send('b','SELECT_FACTION',{targetId:'two'}).status,'committed');voteBoth(send);
  const cp=e.checkpoint(),history=e.history('b');assert.equal(send('a','START_SETUP').code,'NO_LEGAL_OPTIONS');assert.deepEqual(e.checkpoint(),cp);assert.deepEqual(e.history('b'),history);
  const bad=(edit,code)=>{const x=placementDomain();edit(x);assert.throws(()=>boundEngine(x),{code});};
  bad(x=>x.bindings.initialPlacement.profiles.pop(),'INVALID_DOTW_PLACEMENT');
  bad(x=>x.bindings.initialPlacement.profiles[0].placements[0].tiles.push('unknown'),'INVALID_DOTW_PLACEMENT_PIECE');
  bad(x=>x.definition.setup.profiles[0].pieces[0].tileId='left','INVALID_DOTW_PLACEMENT_PIECE');
  bad(x=>x.bindings.initialPlacement.profiles[0].placements.push({...x.bindings.initialPlacement.profiles[0].placements[0]}),'INVALID_DOTW_PLACEMENT_PROFILE');
});

test('DOTW interactive setup through authenticated multiplayer DOM: public vote, map staging/commit and authored terminal',async t=>{
  const release=createDotwMultiplayerRelease({version:'1.0.0',domainForSettings:()=>({...placementDomain({terminal:true}),difficulty:{zone:'auto-deck',hardCards:['auto-two']}})});
  const roomService=createRoomService({catalog:{schemaVersion:1,games:[{id:'dotw',title:'Contract',description:'Test only',status:'available',modes:[{id:'multiplayer',label:'Multiplayer',availability:'available',minPlayers:2,maxPlayers:4}]}]},policies:[{gameId:'dotw',modeId:'multiplayer',settings:[{id:'hardMachineCards',label:'Test difficulty',min:0,max:7}]}],releases:[release]});
  const server=createPreviewServer({roomService});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const baseUrl=new URL('http://127.0.0.1:'+server.address().port+'/api/'),clients=[createRoomClient({baseUrl}),createRoomClient({baseUrl})];
  const host=await clients[0].create({gameId:'dotw',modeId:'multiplayer',capacity:2,displayName:'Host',settings:{hardMachineCards:1}});
  const guest=await clients[1].join({roomId:host.receipt.roomId,inviteSecret:host.inviteSecret,displayName:'Guest'}),seats=[host,guest],auth=i=>({roomId:host.receipt.roomId,seatToken:seats[i].seatToken});await clients[0].start(auth(0));
  const packBase=new URL('../src/games/dotw/0.1.0-dev.1/',import.meta.url),pack=JSON.parse(await readFile(new URL('asset-pack.json',packBase),'utf8'));
  const old=globalThis.document;globalThis.document={createElement:tag=>new Element(tag),head:new Element('head')};const players=[],errors=[];
  t.after(()=>{for(const p of players){p.abort.abort();p.instance.dispose();}globalThis.document=old;});
  for(let i=0;i<2;i++){
    const root=new Element('section'),abort=new AbortController(),timer=scheduler();let serial=0;
    const instance=mountDotwView(root,{sessionId:seats[i].receipt.sessionId,signal:abort.signal,read:cursor=>clients[i].game({...auth(i),afterRevision:cursor}),submit:command=>clients[i].command({...auth(i),command})},{pack,base:packBase,describe:describeSetup,setupActions:{select:'SELECT_FACTION',clear:'CLEAR_FACTION',finalize:'START_SETUP'},sessionOptions:{pollSchedule:()=>1,pollCancel:()=>{},presentationSchedule:timer.schedule,presentationCancel:timer.cancel,makeCommandId:()=> 'placement-ui-'+i+'-'+(++serial),onError:e=>errors.push(e)}});
    players.push({root,abort,instance,timer});
  }
  const snap=p=>p.instance.snapshot(),person=i=>seats[i].receipt.sessionId;
  const sync=async rev=>{await Promise.all(players.map(p=>p.instance.refresh()));await wait(()=>players.every(p=>p.root.dataset.revision===String(rev)&&!snap(p).sending),'placement revision '+rev);assert.deepEqual(errors,[]);};
  const drain=p=>{let n=0;while(snap(p).busy){assert.ok(++n<100);p.timer.step();}};
  const settle=async rev=>{await sync(rev);players.forEach(drain);assert.ok(players.every(p=>snap(p).canInteract));};
  const click=(i,id)=>{const b=byAction(players[i],id);assert.ok(b,'Missing '+id);b.click();};
  const command=async(i,id,rev)=>{click(i,id);await wait(()=>players[i].root.dataset.revision===String(rev),'placement command '+id);await sync(rev);};
  await settle(0);await command(0,'faction-one',1);players.forEach(drain);await command(1,'faction-two',2);players.forEach(drain);
  assert.equal(byAction(players[0],'START_SETUP').disabled,true);
  await command(0,'first-player-'+person(1),3);players.forEach(drain);assert.match(byActor(players[1],person(0)).textContent,/Đi đầu: Guest/);
  await command(1,'first-player-'+person(1),4);players.forEach(drain);assert.equal(byAction(players[0],'START_SETUP').disabled,false);
  click(0,'START_SETUP');await command(0,'commit',5);assert.ok(players.every(p=>snap(p).busy));players.forEach(drain);
  assert.equal(players[0].root.dataset.phase,'setup-placement');assert.equal(byAction(players[0],'tile-left').disabled,true);assert.equal(byAction(players[0],'tile-third').disabled,false);assert.equal(byAction(players[1],'tile-right').disabled,true);
  click(0,'tile-third');await wait(()=>byAction(players[0],'commit')!==null,'map staged');assert.equal(snap(players[0]).authoritative.revision,5);assert.equal(byAction(players[0],'tile-third').attributes['aria-pressed'],'true');
  click(0,'cancel-stage');click(0,'tile-right');await command(0,'commit',6);assert.ok(players.every(p=>snap(p).busy));players.forEach(drain);
  assert.match(byActor(players[1],person(0)).textContent,/Dat quan: 1\/1/);assert.equal(byAction(players[1],'tile-left').disabled,false);assert.equal(byAction(players[0],'tile-left').disabled,true);
  click(1,'tile-left');await command(1,'commit',7);players.forEach(drain);
  assert.equal(players[0].root.dataset.phase,'play');assert.equal(snap(players[0]).authoritative.state.world.board.pieces.length,2);assert.equal(snap(players[1]).authoritative.state.world.extra.dotwSetupPlacement,null);
  // Continue the same authority through sealed selection, live reveal and machine outcome.
  for(let i=0;i<2;i++){
    const cardId=snap(players[i]).authoritative.state.legalActions.find(a=>a.kind==='SELECT_CARD').targets[0].id;
    click(i,'SELECT_CARD');click(i,'target-'+cardId);await command(i,'commit',8+i);players.forEach(drain);
  }
  await command(0,'choice-go',10);players.forEach(drain);click(1,'END_ACTIONS');await command(1,'commit',11);players.forEach(drain);
  await command(1,'choice-third',12);players.forEach(drain);assert.ok(players.every(p=>p.root.dataset.phase==='terminal'));assert.ok(players.every(p=>snap(p).authoritative.state.world.phase.outcome==='authored-complete'));
});

test('consensus rotates the stable seat order for 3 and 4 players, not the setup identities',()=>{
  for(const n of [3,4]){
    const ids=['a','b','c','d'].slice(0,n),seats=ids.map(id=>({id,displayName:id})),d=digitalDefinition(n);d.setup.turnOrder='consensus-first';
    const slots=[],e=createDotwDigitalAuthority({definition:d,policy:digitalPolicy(),flow:digitalFlow}).createEngine({members:seats,settings:{},randomIndex:ctx=>(slots.push(ctx.slot),ctx.upperBound-1)}),send=dispatch(e);
    for(let i=0;i<n;i++)assert.equal(send(ids[i],'SELECT_FACTION',{targetId:['one','two','three','four'][i]}).status,'committed');
    for(const id of ids.slice(0,-1))assert.equal(send(id,'VOTE_FIRST_PLAYER',{targetId:ids[2]}).status,'committed');assert.equal(send(ids[0],'START_SETUP').status,'rejected');
    assert.equal(send(ids.at(-1),'VOTE_FIRST_PLAYER',{targetId:ids[2]}).status,'committed');assert.equal(send(ids[0],'START_SETUP').status,'committed');
    assert.deepEqual(world(e,ids[0]).phase.order,[...ids.slice(2),...ids.slice(0,2)]);assert.equal(world(e,ids[0]).firstPlayerSelection.firstActorId,ids[2]);
    for(let i=0;i<n;i++)assert.deepEqual(world(e,ids[i]).cards['p'+(i+1)+'-hand'].cards.length,2);
    assert.ok(!slots.includes('setup-first-player'));
  }
});

test('DOTW placement may follow agreed turn order and rejects nonpublic pieces transactionally',()=>{
  const config=placementDomain({order:'turn'}),e=boundEngine(config),send=dispatch(e);
  assert.equal(send('a','SELECT_FACTION',{targetId:'one'}).status,'committed');assert.equal(send('b','SELECT_FACTION',{targetId:'two'}).status,'committed');voteBoth(send);assert.equal(send('a','START_SETUP').status,'committed');
  assert.equal(e.view('a').state.pendingChoice.ownerId,'b');assert.equal(choosePlacement(e,send,'b','left').status,'committed');assert.deepEqual(e.view('a').state.pendingChoice.options.map(o=>o.id),['right','third']);
  const hidden=placementDomain();hidden.policy.boardVisibility=()=>({...visibility,visiblePiece:()=>false});const h=boundEngine(hidden),run=dispatch(h);
  assert.equal(run('a','SELECT_FACTION',{targetId:'one'}).status,'committed');assert.equal(run('b','SELECT_FACTION',{targetId:'two'}).status,'committed');voteBoth(run);assert.equal(run('a','START_SETUP').status,'committed');
  const cp=h.checkpoint(),events=h.history('b');assert.equal(choosePlacement(h,run,'a','right').code,'DOTW_PLACEMENT_NOT_PUBLIC');assert.deepEqual(h.checkpoint(),cp);assert.deepEqual(h.history('b'),events);
});

// Neutral in-memory roster contract definitions: not a proposed or approved
// product roster, no commercial names, illustrations or card effects.
function rosterDomain({placement=false,setupSkills=false,terminal=false}={}){
  const x=placement?placementDomain({terminal}):boundDotwDomain({refill:false,terminal}),d=x.definition;
  const factions=['g1','g2','g3','g4'],base=['alpha','beta','third-base','fourth-base'];
  const additions={one:'one-extra',two:'two-extra',three:'three-extra',conflict:'alternate-extra',four:'four-extra'};
  for(let i=0;i<factions.length;i++){
    const cardId=base[i],existing=d.content.collections.cards.find(c=>c.id===cardId);
    if(existing)existing.data={factionId:factions[i]};else d.content.collections.cards.push({id:cardId,label:'Test '+cardId,abilities:[],data:{factionId:factions[i]}});
  }
  for(const p of d.setup.profiles)d.content.collections.cards.push({id:additions[p.optionId],label:'Test '+additions[p.optionId],description:'Neutral catalog description',abilities:[],data:{factionId:p.group}});
  d.content.collections.factions=factions.map((f,i)=>({id:f,label:'Test faction '+i,abilities:[],data:{baseDeck:[card(base[i],1)]}}));
  d.content.collections.leaders=d.setup.profiles.map(p=>({id:p.optionId,label:'Test leader '+p.optionId,description:'Neutral leader preview',abilities:[],data:{factionId:p.group,deck:[card(additions[p.optionId],1)]}}));
  for(const p of d.setup.profiles){for(const z of p.zones)z.cards=[];p.deals=[{from:'deck',to:'hand',count:1}];}
  x.bindings.selectableCards=[...base,...Object.values(additions)];x.bindings.roster={deckZone:'deck'};
  if(setupSkills){
    d.triggerIds.push('roster-setup');x.bindings.roster.setupTrigger='roster-setup';
    d.content.collections.factions[0].abilities=[{id:'faction-setup',trigger:'roster-setup',program:'start-faction'}];
    d.content.collections.leaders.find(l=>l.id==='one').abilities=[{id:'leader-setup',trigger:'roster-setup',program:'start-leader'}];
    d.programs.programs['start-faction']=[apply('resource-set',{values:[{actorId:{$ref:'binding.actorId'},resourceId:'ap',value:4}]})];
    d.programs.programs['start-leader']=[apply('resource-delta',{deltas:[{actorId:{$ref:'binding.actorId'},resourceId:'ap',amount:1}]})];
  }
  return x;
}

test('DOTW roster catalog derives leader options, exclusive faction and exact own deck with selected additions only',()=>{
  const e=boundEngine(rosterDomain()),send=dispatch(e);
  const proj=world(e,'a').extra.dotwRoster;
  assert.equal(proj.factions.length,4);assert.equal(proj.leaders.length,5);
  assert.deepEqual(proj.leaders.find(l=>l.id==='one').deck.map(c=>[c.id,c.count]),[['alpha',1],['one-extra',1]]);
  assert.deepEqual(proj.leaders.find(l=>l.id==='three').deck.map(c=>c.id),['third-base','three-extra']);
  assert.equal(send('a','SELECT_FACTION',{targetId:'three'}).status,'committed');assert.equal(send('b','SELECT_FACTION',{targetId:'conflict'}).status,'rejected');
  assert.equal(send('a','SELECT_FACTION',{targetId:'one'}).status,'committed');assert.equal(send('b','SELECT_FACTION',{targetId:'two'}).status,'committed');
  assert.equal(world(e,'b').publicSelection.participants[0].label,'Test faction 0 / Test leader one');assert.equal(send('a','START_SETUP').status,'committed');
  assert.equal(world(e,'a').cards['p1-hand'].cards[0].definitionId,'alpha');assert.deepEqual(world(e,'b').cards['p1-hand'],{count:1});assert.deepEqual(world(e,'a').cards['p1-deck'],{count:1});
  assert.equal(world(e,'b').cards['p2-hand'].cards[0].definitionId,'beta');assert.deepEqual(legal(e,'a','SELECT_CARD').targets.map(t=>t.label),['Catalog Alpha']);
  const cp=e.checkpoint(),w=cp.state.world; // inspect authority in test only
  const p1=w.identity.assignments.find(a=>a.actorId==='a');assert.deepEqual([...w.zones[p1.zones.hand],...w.zones[p1.zones.deck]].map(c=>w.identity.cards[c].definitionId).sort(),['alpha','one-extra']);
  assert.ok(!JSON.stringify(proj).includes('card-'));
});

test('DOTW roster catalog rejects cross-faction, duplicate deck sources, unbound leader abilities and orphan cards',()=>{
  const bad=(edit,code)=>{const x=rosterDomain();edit(x);assert.throws(()=>boundEngine(x),{code});};
  bad(x=>x.definition.content.collections.leaders[0].data.deck=[card('beta',1)],'INVALID_DOTW_ROSTER_DECK');
  bad(x=>x.definition.setup.profiles[0].zones.find(z=>z.id==='deck').cards=[card('alpha',1)],'DOTW_ROSTER_DUPLICATE_DECK_SOURCE');
  bad(x=>x.definition.setup.profiles[0].zones.find(z=>z.id==='hand').cards=[card('alpha',1)],'DOTW_ROSTER_DUPLICATE_DECK_SOURCE');
  bad(x=>x.definition.setup.shared.zones.find(z=>z.id==='pool').cards.push(card('alpha',1)),'DOTW_ROSTER_SHARED_DEFENDER');
  bad(x=>x.definition.content.collections.leaders.pop(),'UNUSED_DOTW_ROSTER_CONTENT');
  bad(x=>x.definition.content.collections.cards.find(c=>c.id==='alpha').data.factionId='unknown','INVALID_DOTW_ROSTER_DECK');
  bad(x=>x.definition.content.collections.factions[0].abilities=[{id:'bad',trigger:'reveal',program:'reveal-other'}],'INVALID_DOTW_ROSTER_ENTRY');
  bad(x=>x.bindings.roster.deckZone='used','DOTW_ROSTER_DRAW_ZONE_MISMATCH');
});

test('DOTW roster setup abilities execute for correct actor and precede interactive placement',()=>{
  const e=boundEngine(rosterDomain({placement:true,setupSkills:true})),send=dispatch(e);
  assert.equal(send('a','SELECT_FACTION',{targetId:'two'}).status,'committed');assert.equal(send('b','SELECT_FACTION',{targetId:'one'}).status,'committed');voteBoth(send);
  const setupReceipt=send('a','START_SETUP');assert.equal(setupReceipt.status,'committed',JSON.stringify(setupReceipt));assert.equal(world(e,'a').resources.ap,3);assert.equal(world(e,'b').resources.ap,5);
  assert.equal(flowView(e,'a'),null);assert.equal(e.view('a').state.pendingChoice.ownerId,'a');assert.equal(choosePlacement(e,send,'a','left').status,'committed');assert.equal(choosePlacement(e,send,'b','right').status,'committed');
  assert.equal(world(e,'b').resources.ap,5);assert.ok(legal(e,'a','SELECT_CARD').enabled);assert.equal(world(e,'a').extra.dotwRoster.leaders.length,5);
});

test('DOTW roster setup abilities without placement finish before sealed selection and never repeat',()=>{
  const e=boundEngine(rosterDomain({setupSkills:true})),send=dispatch(e);
  assert.equal(send('a','SELECT_FACTION',{targetId:'two'}).status,'committed');assert.equal(send('b','SELECT_FACTION',{targetId:'one'}).status,'committed');assert.equal(send('a','START_SETUP').status,'committed');
  assert.equal(world(e,'a').resources.ap,3);assert.equal(world(e,'b').resources.ap,5);assert.ok(legal(e,'a','SELECT_CARD').enabled);
  const kinds=e.history('a').map(x=>x.kind);assert.ok(kinds.indexOf('SETUP_BOARD_BUILT')<kinds.indexOf('EFFECT_STARTED'));assert.ok(kinds.indexOf('EFFECT_BATCH_COMPLETED')<kinds.indexOf('SETUP_COMPLETED'));assert.ok(kinds.indexOf('SETUP_COMPLETED')<kinds.indexOf('DIGITAL_SELECTION_OPENED'));assert.equal(kinds.filter(k=>k==='SETUP_COMPLETED').length,1);
});

test('DOTW roster deck recipe scales to four distinct faction seats and alternative leader without unselected cards',()=>{
  const x=rosterDomain(),ids=['a','b','c','d'],seats=ids.map(id=>({id,displayName:id}));
  // Choose the other leader from g3; its authored setup tile remains legal.
  x.definition.setup.profiles.find(p=>p.optionId==='conflict').pieces[0].tileId='third';
  const e=createDotwMultiplayerAuthority(x).createEngine({members:seats,settings:{hardMachineCards:1},randomIndex:({upperBound})=>upperBound-1}),send=dispatch(e);
  for(const [i,option] of ['one','two','conflict','four'].entries())assert.equal(send(ids[i],'SELECT_FACTION',{targetId:option}).status,'committed');assert.equal(send('a','START_SETUP').status,'committed');
  const w=e.checkpoint().state.world;
  assert.deepEqual(w.identity.assignments.map(a=>a.group),['g1','g2','g3','g4']);
  const third=w.identity.assignments.find(a=>a.actorId==='c');assert.deepEqual([...w.zones[third.zones.hand],...w.zones[third.zones.deck]].map(c=>w.identity.cards[c].definitionId).sort(),['alternate-extra','third-base']);
  assert.ok(Object.values(w.identity.cards).every(c=>c.definitionId!=='three-extra'));
  for(const [i,id] of ids.entries())for(const j of [0,1,2,3])assert.equal(Object.hasOwn(world(e,id).cards['p'+(j+1)+'-hand'],'cards'),i===j);
});

test('DOTW authored roster in authenticated room: public leader preview, exclusive faction and exact own hand through DOM',async t=>{
  const release=createDotwMultiplayerRelease({version:'1.0.0',domainForSettings:()=>({...rosterDomain({placement:true}),difficulty:{zone:'auto-deck',hardCards:['auto-two']}})});
  const roomService=createRoomService({catalog:{schemaVersion:1,games:[{id:'dotw',title:'Contract',description:'Test only',status:'available',modes:[{id:'multiplayer',label:'Multiplayer',availability:'available',minPlayers:2,maxPlayers:4}]}]},policies:[{gameId:'dotw',modeId:'multiplayer',settings:[{id:'hardMachineCards',label:'Test difficulty',min:0,max:7}]}],releases:[release]});
  const server=createPreviewServer({roomService});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const baseUrl=new URL('http://127.0.0.1:'+server.address().port+'/api/'),clients=[createRoomClient({baseUrl}),createRoomClient({baseUrl})];
  const host=await clients[0].create({gameId:'dotw',modeId:'multiplayer',capacity:2,displayName:'Host',settings:{hardMachineCards:1}});
  const guest=await clients[1].join({roomId:host.receipt.roomId,inviteSecret:host.inviteSecret,displayName:'Guest'}),seats=[host,guest],auth=i=>({roomId:host.receipt.roomId,seatToken:seats[i].seatToken});await clients[0].start(auth(0));
  const packBase=new URL('../src/games/dotw/0.1.0-dev.1/',import.meta.url),pack=JSON.parse(await readFile(new URL('asset-pack.json',packBase),'utf8'));
  const old=globalThis.document;globalThis.document={createElement:tag=>new Element(tag),head:new Element('head')};const players=[],errors=[];
  t.after(()=>{for(const p of players){p.abort.abort();p.instance.dispose();}globalThis.document=old;});
  for(let i=0;i<2;i++){
    const root=new Element('section'),abort=new AbortController(),timer=scheduler();let serial=0;
    const instance=mountDotwView(root,{sessionId:seats[i].receipt.sessionId,signal:abort.signal,read:cursor=>clients[i].game({...auth(i),afterRevision:cursor}),submit:command=>clients[i].command({...auth(i),command})},{pack,base:packBase,describe:describeSetup,setupActions:{select:'SELECT_FACTION',clear:'CLEAR_FACTION',finalize:'START_SETUP'},sessionOptions:{pollSchedule:()=>1,pollCancel:()=>{},presentationSchedule:timer.schedule,presentationCancel:timer.cancel,makeCommandId:()=> 'roster-ui-'+i+'-'+(++serial),onError:e=>errors.push(e)}});players.push({root,abort,instance,timer});
  }
  const snap=p=>p.instance.snapshot(),person=i=>seats[i].receipt.sessionId,dialog=i=>find(players[i].root,n=>n.tagName==='dialog');
  const sync=async rev=>{await Promise.all(players.map(p=>p.instance.refresh()));await wait(()=>players.every(p=>p.root.dataset.revision===String(rev)&&!snap(p).sending),'roster revision '+rev);assert.deepEqual(errors,[]);};
  const drain=p=>{let n=0;while(snap(p).busy){assert.ok(++n<100);p.timer.step();}};
  const click=(i,id)=>{const el=byAction(players[i],id);assert.ok(el,'Missing '+id);el.click();};
  const command=async(i,id,rev)=>{click(i,id);await wait(()=>players[i].root.dataset.revision===String(rev),'roster command '+id);await sync(rev);players.forEach(drain);};
  await sync(0);players.forEach(drain);click(0,'leader-info-three');assert.equal(dialog(0).open,true);assert.match(dialog(0).textContent,/Test three-extra/);assert.doesNotMatch(dialog(0).textContent,/alternate-extra/);assert.equal(snap(players[0]).authoritative.revision,0);click(0,'close-modal');
  await command(0,'faction-three',1);assert.equal(byAction(players[1],'faction-conflict').disabled,true);assert.match(byActor(players[1],person(0)).textContent,/Test faction 2 \/ Test leader three/);
  await command(0,'faction-one',2);await command(1,'faction-two',3);await command(0,'first-player-'+person(1),4);await command(1,'first-player-'+person(1),5);
  click(0,'START_SETUP');await command(0,'commit',6);click(0,'tile-right');await command(0,'commit',7);click(1,'tile-left');await command(1,'commit',8);
  click(0,'open-hand');assert.match(dialog(0).textContent,/Catalog Alpha/);assert.doesNotMatch(dialog(0).textContent,/Test one-extra/);const own=snap(players[0]).authoritative.state.world.cards['p1-hand'].cards[0].id;
  assert.deepEqual(snap(players[1]).authoritative.state.world.cards['p1-hand'],{count:1});assert.equal(byAction(players[0],'hand-'+own).disabled,false);assert.equal(snap(players[0]).authoritative.revision,8);
});

// Synthetic roster integration fixture: no approved product data.
import {bindTestDotwRoster} from './fixtures/dotw-roster/bind-roster.js';
import {originalRoster,rosterResources} from './fixtures/dotw-roster/roster-v1.js';
function independentRosterDomain(){
  const x=boundDotwDomain({refill:false}),d=x.definition;
  // This is a test harness, not the final machine/board/outcome domain.
  d.phases.maxRounds=8;
  d.actions=[];
  d.programs.programs['automatic-test']=[];
  d.programs.programs['test-low-hp']=[apply('resource-set',{values:[{actorId:{$ref:'binding.actorId'},resourceId:'hp',value:1}]})];
  d.afterSetupProgram='test-low-hp';
  return bindTestDotwRoster({definition:d,policy:x.policy,bindings:{automaticProgram:'automatic-test'},
    piecesForLeader:({factionId})=>[{definitionId:'token',tileId:{'mist-arch':'left','lumen-works':'right','red-cloud':'third','far-relay':'fourth'}[factionId],data:{}}]});
}
const rosterWorld=e=>e.checkpoint().state.world;
const rosterCard=(e,actorId,definitionId)=>{
  const w=rosterWorld(e),z=w.identity.assignments.find(a=>a.actorId===actorId).zones;
  return w.zones[z.hand].find(id=>w.identity.cards[id].definitionId===definitionId);
};
const assertCommit=r=>assert.equal(r.status,'committed',JSON.stringify(r));
const answerRoster=(e,send)=>{
  for(let i=0;i<20;i++){
    const pending=e.view('a').state.pendingChoice;
    if(!pending)return;
    const owned=e.view(pending.ownerId).state.pendingChoice;
    const option=owned.options.find(o=>o.id==='trade')??owned.options.find(o=>o.id==='b')??owned.options[0];
    assertCommit(send(pending.ownerId,'ANSWER_CHOICE',{choiceId:owned.choiceId,optionId:option.id}));
  }
  assert.fail('Roster choice loop did not finish');
};
function startRoster(e,send,faction,leader,other,otherLeader){
  assertCommit(send('a','SELECT_FACTION',{targetId:leader.id}));
  assert.equal(send('b','SELECT_FACTION',{targetId:faction.leaders.find(l=>l.id!==leader.id).id}).status,'rejected');
  assertCommit(send('b','SELECT_FACTION',{targetId:otherLeader.id}));
  assertCommit(send('a','START_SETUP'));
}
test('DOTW original roster has 4 distinct factions, 8 leaders, 36 executable card definitions, six cards per leader',()=>{
  const cfg=independentRosterDomain(),e=boundEngine(cfg),view=world(e,'a').extra.dotwRoster;
  assert.equal(view.factions.length,4);assert.equal(view.leaders.length,8);assert.equal(cfg.bindings.selectableCards.length,36);
  assert.ok(view.leaders.every(l=>l.deckCount===6&&l.deck.length===6&&l.deck.every(c=>c.count===1&&c.description)));
  assert.equal(cfg.definition.setup.profiles.length,8);
});
for(const [fi,f] of originalRoster().entries()){
  for(const [li,l] of f.leaders.entries()){
    // The shared three are tested once; the leader-specific three are all tested.
    for(const [index,c] of [...f.base,...l.cards].entries()){
      if(li===1&&index<3)continue;
      test('DOTW original ability resolves through authority: '+c.id,()=>{
        const other=originalRoster()[fi===0?1:0],cfg=independentRosterDomain();
        const e=boundEngine(cfg,({upperBound,slot})=>index>=3&&upperBound===index+1&&slot.includes('setup-shuffle-1-')?0:upperBound-1),send=dispatch(e);
        startRoster(e,send,f,l,other,other.leaders[0]);
        const preview=world(e,'a').extra.dotwRoster.leaders.find(x=>x.id===l.id);
        assert.equal(preview.deck.length,6);
        const before=structuredClone(rosterWorld(e).accounts),target=rosterCard(e,'a',c.id);
        assert.ok(target,c.id+' not in initial hand');
        const simple=other.base.find(card=>card.effects.every(e=>e.kind==='gain')&&rosterCard(e,'b',card.id));
        assert.ok(simple);
        const otherCard=rosterCard(e,'b',simple.id);
        assertCommit(send('a','SELECT_CARD',{targetId:target}));
        assert.ok(!JSON.stringify(flowView(e,'b')).includes(target));
        assertCommit(send('b','SELECT_CARD',{targetId:otherCard}));
        answerRoster(e,send);
        const w=rosterWorld(e);
        assert.equal(w.phase.phaseId,'act');
        assert.equal(w.accounts.a.ap,c.ap);
        assert.equal(w.accounts.b.ap,simple.ap);
        const expected=structuredClone(before);
        expected.a.ap=c.ap;expected.b.ap=simple.ap;
        const inc=(a,r,n)=>{expected[a][r]=Math.max(0,Math.min(rosterResources[r].max,expected[a][r]+n));};
        for(const effect of simple.effects)inc('b',effect.resource,effect.amount);
        for(const effect of c.effects){
          switch(effect.kind){
            case 'gain':inc('a',effect.resource,effect.amount);break;
            case 'low-health':if(expected.a.hp<=3)inc('a',effect.resource,effect.amount);break;
            case 'choice':inc('a',effect.resources[0],effect.amount);break;
            case 'aid':inc('b',effect.resource,effect.amount);break;
            case 'trade':inc('a','supply',-1);inc('a',effect.resource,effect.amount);break;
            case 'initiative':assert.equal(w.phase.order[0],'b');break;
            case 'passive':assert.equal(flowView(e,'a').passives.length,1);break;
            default:assert.fail(effect.kind);
          }
        }
        assert.deepEqual(w.accounts,expected);
        assert.equal(world(e,'a').cards['p1-active'].cards[0].id,target);
        assert.equal(world(e,'a').cards['p1-hand'].count,2);
        for(let i=0;i<2;i++){
          const actor=rosterWorld(e).phase.active;
          assertCommit(send(actor,'END_ACTIONS'));
          assert.equal(send(actor,'UNDO').status,'rejected');
          for(const effect of c.effects.filter(x=>x.kind==='passive'&&(actor==='a'||x.scope==='all')))inc(actor,effect.resource,effect.amount);
        }
        assert.deepEqual(rosterWorld(e).accounts,expected);
        assert.equal(world(e,'a').phase.round,2);
        assert.equal(world(e,'a').cards['p1-active'].count,0);
        assert.equal(world(e,'a').cards['p1-hand'].count,3);
        assert.equal(world(e,'a').cards['p1-used'].count,1);
        const draw=e.history('b').filter(x=>x.kind==='ROSTER_HAND_DRAWN');
        assert.ok(draw.length===2&&draw.every(x=>Object.keys(x.payload).sort().join(',')==='actorId,count'));
      });
    }
  }
}
test('DOTW original roster four-seat lifecycle conserves exact deck, hides draws, recycles only after exhausted',()=>{
  const cfg=independentRosterDomain(),actors=['a','b','c','d'],seats=actors.map(id=>({id,displayName:id}));
  const e=createDotwMultiplayerAuthority(cfg).createEngine({members:seats,settings:{},randomIndex:({upperBound})=>upperBound-1}),send=dispatch(e);
  const fs=originalRoster();
  fs.forEach((f,i)=>assertCommit(send(actors[i],'SELECT_FACTION',{targetId:f.leaders[1].id})));
  assertCommit(send('a','START_SETUP'));
  for(let round=1;round<=5;round++){
    assert.equal(world(e,'a').phase.round,round);
    for(const actor of actors)assertCommit(send(actor,'SELECT_CARD',{targetId:legal(e,actor,'SELECT_CARD').targets[0].id}));
    answerRoster(e,send);
    for(let i=0;i<4;i++)assertCommit(send(rosterWorld(e).phase.active,'END_ACTIONS'));
    const w=rosterWorld(e);
    for(const [i,a] of w.identity.assignments.entries()){
      const all=Object.values(a.zones).flatMap(z=>w.zones[z]);
      assert.equal(all.length,6);assert.equal(new Set(all).size,6);
      assert.equal(w.zones[a.zones.hand].length,3);
      assert.deepEqual(all.map(id=>w.identity.cards[id].definitionId).sort(),[...fs[i].base,...fs[i].leaders[1].cards].map(c=>c.id).sort());
      for(const actor of actors.filter(b=>b!==a.actorId))assert.deepEqual(world(e,actor).cards[a.zones.hand],{count:3});
    }
  }
  assert.equal(e.history('a').filter(x=>x.kind==='DIGITAL_HAND_REFILLED').length,4);
});

test('DOTW original roster fallen zone is excluded from recycling, random transfer is publicly sequenced',()=>{
  const cfg=independentRosterDomain(),d=cfg.definition,base=cfg.policy.present;
  d.programs.programs['automatic-test']=[dotwRandomHandTransfer({from:'p1-hand',to:'p1-fallen',empty:'skip'})];
  cfg.policy.present=ctx=>ctx.kind==='CARD_RANDOM_SELECTED'?publicEvent({count:ctx.payload.count,method:ctx.payload.method,displaySource:'hand'}):ctx.kind==='CARD_MOVED'?publicEvent({...ctx.payload,displayDestination:'fallen'}):base(ctx);
  const e=boundEngine(cfg),send=dispatch(e),fs=originalRoster();
  startRoster(e,send,fs[0],fs[0].leaders[0],fs[1],fs[1].leaders[0]);
  for(let round=1;round<=2;round++){
    for(const actor of ['a','b'])assertCommit(send(actor,'SELECT_CARD',{targetId:legal(e,actor,'SELECT_CARD').targets[0].id}));
    answerRoster(e,send);
    for(let i=0;i<2;i++)assertCommit(send(rosterWorld(e).phase.active,'END_ACTIONS'));
  }
  const a=rosterWorld(e).identity.assignments[0],z=a.zones,w=rosterWorld(e);
  assert.equal(w.zones[z.fallen].length,4);assert.equal(w.zones[z.hand].length,2);
  assert.equal(w.zones[z.deck].length+w.zones[z.used].length+w.zones[z.active].length,0);
  const events=e.history('b').filter(x=>x.kind==='CARD_RANDOM_SELECTED');
  assert.equal(events.length,4);
  assert.ok(events.every(x=>!Object.hasOwn(x.payload,'cardId')));
});

test('DOTW original roster is compiled by authenticated room release with actual public previews and private hands',async t=>{
  const release=createDotwMultiplayerRelease({version:'1.0.0',domainForSettings:settings=>{
    const cfg=independentRosterDomain();
    cfg.definition.setup.shared.zones.find(z=>z.id==='auto-deck').cards=[card('auto-one',1),...(settings.hardMachineCards?[card('auto-two',settings.hardMachineCards)]:[])];
    // Neutral terminal only: demonstrate integration, not actual victory design.
    cfg.definition.phases.maxRounds=1;
    return {...cfg,difficulty:{zone:'auto-deck',hardCards:['auto-two']}};
  }});
  const service=createRoomService({catalog:{schemaVersion:1,games:[{id:'dotw',title:'DOTW contract',description:'Private test only',status:'available',modes:[{id:'multiplayer',label:'Multiplayer',availability:'available',minPlayers:2,maxPlayers:4}]}]},policies:[{gameId:'dotw',modeId:'multiplayer',settings:[{id:'hardMachineCards',label:'Test difficulty',min:0,max:7}]}],releases:[release]});
  const server=createPreviewServer({roomService:service});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const baseUrl=new URL('http://127.0.0.1:'+server.address().port+'/api/'),clients=[createRoomClient({baseUrl}),createRoomClient({baseUrl})];
  const host=await clients[0].create({gameId:'dotw',modeId:'multiplayer',capacity:2,displayName:'Host',settings:{hardMachineCards:1}});
  const guest=await clients[1].join({roomId:host.receipt.roomId,inviteSecret:host.inviteSecret,displayName:'Guest'}),seats=[host,guest],auth=i=>({roomId:host.receipt.roomId,seatToken:seats[i].seatToken});
  await clients[0].start(auth(0));
  const read=async i=>(await clients[i].game(auth(i))).view;let serial=0;
  const run=async(i,kind,payload={})=>{const current=await read(i);const result=await clients[i].command({...auth(i),command:{kind,payload,commandId:'original-roster-'+(++serial),expectedRevision:current.revision}});assert.equal(result.receipt.status,'committed',JSON.stringify(result.receipt));};
  await run(0,'SELECT_FACTION',{targetId:'mist-van'});
  assert.equal((await read(1)).state.world.publicSelection.participants[0].label,'Vòm Sương / Vân Mộc');
  await run(1,'SELECT_FACTION',{targetId:'lumen-khoi'});await run(0,'START_SETUP');
  assert.equal((await read(0)).state.world.extra.dotwRoster.leaders.length,8);
  for(const i of [0,1]){
    const v=await read(i);assert.equal(v.state.world.cards['p'+(i+1)+'-hand'].count,3);
    assert.deepEqual(v.state.world.cards['p'+(2-i)+'-hand'],{count:3});
    await run(i,'SELECT_CARD',{targetId:v.state.legalActions.find(a=>a.kind==='SELECT_CARD').targets[0].id});
  }
  // The actual shuffled cards may produce any of the independent roster choices.
  for(let n=0;n<10;n++){
    const v=await read(0);if(!v.state.pendingChoice)break;
    const a=await read(0),b=await read(1),i=Object.hasOwn(a.state.pendingChoice,'options')?0:1;
    const c=[a,b][i].state.pendingChoice;await run(i,'ANSWER_CHOICE',{choiceId:c.choiceId,optionId:c.options[0].id});
  }
  for(let n=0;n<2;n++){
    const a=await read(0),i=a.state.legalActions.some(x=>x.kind==='END_ACTIONS'&&x.enabled)?0:1;
    await run(i,'END_ACTIONS');
  }
  for(const i of [0,1])assert.equal((await read(i)).state.terminal,true);
});

import {bindCompanyDotwRoster,companyRosterData,companyRosterStatus,companyBoardRevealAbilities,companyAbilityQuery,companyNeedsDamageRoll,companyRolledDamage} from '../packages/games/dotw/company-roster.js';
import {RuleError} from '../packages/rule-engine/programs.js';
import {bindCompanyBoardAbilities,companyAfterCampBuiltInstruction} from '../packages/games/dotw/company-board-abilities.js';

function companyTestDomain({overflow=false,board=false,item=null,machine=false,probe=false,camp=false}={}){
  const x=boundDotwDomain({refill:false}),d=x.definition;
  // Harness only: no invented successful board abilities or final game outcomes.
  d.actions=[];d.phases.maxRounds=4;
  d.programs.programs['automatic-test']=machine?[{op:'call',program:'deck-run-automatic'}]:[];
  d.programs.programs['company-test-board-unavailable']=[apply('company-test-unavailable')];
  const old=x.policy.handlers;
  x.policy.handlers=env=>{const h=old(env);return {...h,effects:{...h.effects,'company-test-unavailable':()=>{throw new RuleError('TEST_BOARD_NOT_IMPLEMENTED');}}};};
  if(overflow){d.programs.programs['test-overflow']=[apply('resource-set',{values:[{actorId:{$ref:'binding.actorId'},resourceId:'damage',value:3}]})];d.afterSetupProgram='test-overflow';}
  if(probe){
    d.programs.programs['test-combat-modifier']=[apply('test-combat-modifier')];
    d.actions.push({kind:'TEST_COMBAT_MODIFIER',label:'Test only',description:'Test only',target:'none',undo:'allow',offer:'test-combat-modifier',program:'test-combat-modifier'});
    const base=x.policy.handlers;
    x.policy.handlers=env=>{const h=base(env);return {...h,offers:{...h.offers,'test-combat-modifier':()=>({enabled:true,costs:[],targets:[]})},effects:{...h.effects,'test-combat-modifier':({state,binding,emit})=>{
      const actorId=binding.actorId,resolve=env.resolveRuleQuery;
      emit({kind:'TEST_COMPANY_COMBAT_MODIFIERS',audience:{type:'public'},payload:{ranged:companyNeedsDamageRoll({state,actorId,threat:'ranged',resolve}),melee:companyNeedsDamageRoll({state,actorId,threat:'melee',resolve}),two:companyRolledDamage({state,actorId,damage:2,resolve}),one:companyRolledDamage({state,actorId,damage:1,resolve})}});
    }}};};
  }
  if(board){
    // Only the actual board-ability code is under test; this small layout is not the final map.
    const ts=['left','right','third','fourth','core','forest'].map((id,i)=>({id,x:i,y:0,label:id,terrainId:['R','N','DB','DL','core','R'][i]}));
    d.board={topology:{schemaVersion:1,id:'company-board-test',version:'1.0.0',tiles:ts,edges:ts.slice(1).map((t,i)=>({id:'company-edge-'+i,from:ts[i].id,to:t.id,cost:1,kind:'adjacent',bidirectional:true}))},
      terrains:Object.fromEntries(['R','N','DB','DL','core'].map(k=>[k,{moveExtra:0,capacities:{organizer:4,camp:1}}])),
      pieceTypes:{organizer:{layer:'organizer',size:1,terrains:null},camp:{layer:'camp',size:1,terrains:['R','N','DB','DL']}},
      counters:{mech:{min:0,max:6,visibility:'public'}}};
    d.content.collections.pieces=[{id:'organizer',label:'Thủ lĩnh',abilities:[]},{id:'camp',label:'Trại',abilities:[]}];
    d.setup.shared.counterOverrides={left:{mech:1},right:{mech:2},third:{mech:1},fourth:{mech:1},core:{mech:5}};
    d.edgeDefinitions=[{id:'wall',slot:'wall',visibility:'public'}];
    x.policy.initialEdgeMarkers=()=>[{id:'wall-1',definitionId:'wall',edgeId:'company-edge-0',ownerId:null,data:{breachedBy:null}}];
    x.policy.presentMarker=({marker})=>({label:marker.data.breachedBy?'Breached':'Wall'});
    x.policy.presentBoard=({board,boardRules})=>[{kind:'SETUP_BOARD_READY',audience:{type:'public'},payload:{board:boardRules.project(board,'public',{visiblePiece:()=>true,pieceData:p=>p.data,visibleCounter:()=>true})}}];
    if(item){d.programs.programs['test-item']=[apply('resource-set',{values:[{actorId:{$ref:'binding.actorId'},resourceId:item,value:1}]})];d.afterSetupProgram='test-item';}
    const bound=bindCompanyBoardAbilities({definition:d,policy:x.policy});
    if(camp){
      bound.definition.programs.programs['test-build-camp']=[apply('piece-place',{piece:{id:'test-new-camp',definitionId:'camp',tileId:'forest',ownerId:{$ref:'binding.actorId'},data:{}}}),companyAfterCampBuiltInstruction()];
      bound.definition.actions.push({kind:'TEST_BUILD_CAMP',label:'Test only',description:'Test only',target:'none',undo:'allow',offer:'test-build-camp',program:'test-build-camp'});
      const original=bound.policy.handlers;bound.policy.handlers=env=>{const h=original(env);return {...h,offers:{...h.offers,'test-build-camp':()=>({enabled:true,costs:[],targets:[]})}};};
    }
    return bindCompanyDotwRoster({...bound,bindings:{automaticProgram:'automatic-test'},
      piecesForLeader:({factionId})=>['organizer','camp'].map(definitionId=>({definitionId,tileId:{order:'left',sect:'right',council:'third',coven:'fourth'}[factionId],data:{}}))});
  }
  return bindCompanyDotwRoster({definition:d,policy:x.policy,bindings:{automaticProgram:'automatic-test'},...(machine?{machineDeckSequence:'automatic'}:{}),boardRevealPrograms:Object.fromEntries(companyBoardRevealAbilities.map(id=>[id,'company-test-board-unavailable'])),
    piecesForLeader:({factionId})=>[{definitionId:'token',tileId:{order:'left',sect:'right',council:'third',coven:'fourth'}[factionId],data:{}}]});
}
const companyDeck=(f,l)=>companyRosterData().cards.filter(c=>c.factionId===f&&(c.group==='core'||c.group===l));
function companyFixture(ability,opts={}){
  const data=companyRosterData(),card=data.cards.find(c=>c.abilityId===ability),f=data.factions.find(f=>f.id===card.factionId),l=card.group==='core'?f.leaders[0].id:card.group;
  const deck=companyDeck(f.id,l),index=deck.findIndex(c=>c.id===card.id);
  const other=data.factions.find(x=>x.id!==f.id),config=companyTestDomain(opts);
  const e=boundEngine(config,({upperBound,slot})=>index>=3&&upperBound===index+1&&slot.includes('setup-shuffle-1-')?0:upperBound-1),send=dispatch(e);
  assertCommit(send('a','SELECT_FACTION',{targetId:l}));assertCommit(send('b','SELECT_FACTION',{targetId:other.leaders[0].id}));assertCommit(send('a','START_SETUP'));
  assert.ok(rosterCard(e,'a',card.id),card.id+' not dealt');
  return {e,send,card,other};
}
// One player with an undecided reveal ability declines it, or uses it when asked to.
const declineReveal=(e,send,use=()=>false)=>{for(const {id} of e.view('a').state.world.roster){const kind=use(id)?'USE_REVEAL':'SKIP_REVEAL';if(e.view(id).state.legalActions.some(a=>a.kind===kind&&a.enabled)){assertCommit(send(id,kind));return true;}}return false;};
function companyReveal(fixture,{use=true}={}){
  const {e,send,card}=fixture;
  assertCommit(send('a','SELECT_CARD',{targetId:rosterCard(e,'a',card.id)}));
  assertCommit(send('b','SELECT_CARD',{targetId:legal(e,'b','SELECT_CARD').targets[0].id}));
  for(let n=0;n<16;n++){
    const pending=e.view('a').state.pendingChoice;if(!pending){if(declineReveal(e,send,id=>id==='a'&&use))continue;return;}
    const owned=e.view(pending.ownerId).state.pendingChoice;
    const option=owned.options.find(o=>o.id===(pending.ownerId==='a'&&use?'use':'skip'))??owned.options[0];
    assertCommit(send(pending.ownerId,'ANSWER_CHOICE',{choiceId:owned.choiceId,optionId:option.id}));
  }
  assert.fail('Company reveal did not complete');
}
test('company DOTW roster: actual 72 stable IDs, 27 abilities, 4 factions, 8 twelve-card leader decks',()=>{
  const data=companyRosterData(),status=companyRosterStatus(),cfg=companyTestDomain(),e=boundEngine(cfg);
  assert.equal(status.cards,72);assert.equal(status.abilities,27);assert.equal(data.factions.length,4);
  assert.equal(new Set(data.cards.map(c=>c.id)).size,72);
  const roster=world(e,'a').extra.dotwRoster;
  assert.equal(roster.leaders.length,8);assert.ok(roster.leaders.every(l=>l.deckCount===12&&l.deck.length===12));
  assert.ok(roster.leaders.find(l=>l.id==='burren').deck.some(c=>c.id==='defender-p01-home'));
  assert.ok(!roster.leaders.find(l=>l.id==='burren').deck.some(c=>c.id==='defender-p07-home'));
  const full=cfg.definition.content.collections.cards.filter(c=>data.cards.some(x=>x.id===c.id));
  for(const c of full){const original=data.cards.find(x=>x.id===c.id);assert.equal(c.data.ap,original.ap);assert.equal(c.data.habitat,original.habitat);assert.equal(c.label,original.label);}
});
for(const id of ['comrade','give-item','gain-items','pyromancy','almanac-printing','kitchen-duty','storehouse','apothecary']){
  test('company DOTW actual reveal: '+id,()=>{
    const x=companyFixture(id);companyReveal(x);const w=rosterWorld(x.e);
    assert.equal(w.phase.phaseId,'act');assert.equal(w.accounts.a.ap,x.card.ap);
    const faction=companyRosterData().factions.find(f=>f.id===x.card.factionId);
    if(id==='comrade')assert.equal(world(x.e,'a').cards['p1-hand'].count,3);
    if(id==='give-item')assert.equal(w.accounts.b[faction.item],1);
    if(id==='gain-items'){assert.equal(w.accounts.a[faction.item],1);assert.equal(Object.entries(w.accounts.a).filter(([k,v])=>k.startsWith('item-')&&v===1).length,2);}
    if(id==='pyromancy')assert.equal(w.accounts.a.damage,1);
    if(id==='almanac-printing')assert.ok(['a','b'].every(a=>w.accounts[a]['item-maps']===1));
    if(id==='kitchen-duty'){assert.equal(w.accounts.a['item-bread'],1);assert.equal(world(x.e,'a').cards['p1-used'].count,1);assert.equal(world(x.e,'a').cards['p1-hand'].count,1);}
    if(id==='storehouse')assert.ok(['item-maps','item-rockets','item-potions'].every(k=>w.accounts.a[k]===1));
    if(id==='apothecary')assert.ok(['a','b'].every(a=>w.accounts[a]['item-potions']===1));
  });
}
test('company DOTW mandatory Pyromancy overflow chooses random hand card, public burial, damage reset',()=>{
  const x=companyFixture('pyromancy',{overflow:true});companyReveal(x,{use:false});
  const w=rosterWorld(x.e);assert.equal(w.accounts.a.damage,0);assert.equal(w.zones[w.identity.sharedZones.burial].length,1);
  assert.equal(world(x.e,'b').cards['p1-hand'].count,1);const h=x.e.history('b');
  assert.ok(h.some(v=>v.kind==='CARD_RANDOM_SELECTED'&&v.payload.count===2&&!Object.hasOwn(v.payload,'cardId')));
  assert.ok(h.some(v=>v.kind==='CARD_MOVED'&&v.payload.displayDestination==='fallen'&&v.payload.habitat));
});
test('company DOTW actual Hack Attack skips its machine program, no automatic hand refill to 3',()=>{
  const x=companyFixture('hack-attack');companyReveal(x);
  const w=rosterWorld(x.e);assert.equal(w.phase.phaseId,'act');assert.ok(flowView(x.e,'a').passives.some(p=>p.actorId==='a'&&p.label.includes('Xâm nhập')));
  for(let n=0;n<2;n++)assertCommit(x.send(rosterWorld(x.e).phase.active,'END_ACTIONS'));
  assert.equal(world(x.e,'a').phase.round,2);assert.equal(world(x.e,'a').cards['p1-hand'].count,2);
  assert.equal(world(x.e,'a').cards['p1-used'].count,1);
  assert.equal(x.send('a','UNDO').status,'rejected');
});

for(const id of companyBoardRevealAbilities){
  test('company DOTW real board reveal program: '+id,()=>{
    const x=companyFixture(id,{board:true}),before=structuredClone(rosterWorld(x.e));
    companyReveal(x);
    const w=rosterWorld(x.e);
    assert.equal(w.phase.phaseId,'act');assert.equal(w.accounts.a.ap,x.card.ap);
    if(['mech-meltdown','mining-blast','sharp-shooter','ambush','witch-s-whirlpool'].includes(id)){
      const total=s=>Object.values(s.board.cells).reduce((n,t)=>n+t.counters.mech,0);
      assert.equal(total(w),total(before)-1);
      assert.equal(w.board.cells.core.counters.mech,before.board.cells.core.counters.mech);
      assert.equal(w.accounts.a.support,1);
    }else if(id==='ballistic-breach'){
      assert.equal(w.edgeMarkers[0].data.breachedBy,'a');assert.equal(w.accounts.a.support,1);
    }else if(id==='tunnels'){
      const p=s=>s.board.pieces.find(p=>p.ownerId==='a'&&p.definitionId==='organizer');
      assert.notEqual(p(w).tileId,p(before).tileId);assert.notEqual(p(w).tileId,'core');
    }else if(id==='write-manifesto'||id==='friendly-fungi')assert.equal(w.accounts.a.support,2);
    else if(id==='tempered-by-flames'){assert.equal(w.accounts.a.damage,1);assert.equal(w.accounts.a.support,1);assert.equal(w.accounts.b.damage,0);}
  });
}

for(const [ability,kind,item] of [['fire-scroll','USE_FIRE_SCROLL','item-maps'],['travelling-library','USE_TRAVELLING_LIBRARY','item-maps'],['feint','USE_FEINT','item-bread']]){
  test('company DOTW actual ongoing item variant '+ability,()=>{
    const x=companyFixture(ability,{board:true,item});companyReveal(x);
    const a=rosterWorld(x.e).phase.active;assert.equal(a,'a');
    const offer=legal(x.e,'a',kind);assert.equal(offer.enabled,true);
    assert.ok([...(offer.costs??[]),...(offer.targets[0]?.costs??[])].some(c=>c.resourceId===item&&c.amount===-1));
    const before=structuredClone(rosterWorld(x.e));
    assertCommit(x.send('a',kind,offer.target==='id'?{targetId:offer.targets[0].id}:{}));
    for(let n=0;n<3;n++){const c=x.e.view('a').state.pendingChoice;if(!c)break;assertCommit(x.send('a','ANSWER_CHOICE',{choiceId:c.choiceId,optionId:c.options[0].id}));}
    const after=rosterWorld(x.e);assert.equal(after.accounts.a[item],0);assert.equal(after.accounts.a.ap,before.accounts.a.ap);
    if(ability==='travelling-library')assert.equal(after.board.pieces.find(p=>p.ownerId==='a'&&p.definitionId==='camp').tileId,'forest');
    else if(ability==='fire-scroll')assert.equal(after.board.cells.left.counters.mech,before.board.cells.left.counters.mech-1);
    else assert.equal(after.board.cells.third.counters.mech,before.board.cells.third.counters.mech+1);
    assertCommit(x.send('a','UNDO'));assert.equal(rosterWorld(x.e).accounts.a[item],1);
  });
}

for(const ability of ['evasion','field-hospital']){
  test('company DOTW actual damage modifier '+ability,()=>{
    const x=companyFixture(ability,{probe:true});companyReveal(x);
    assertCommit(x.send('a','TEST_COMBAT_MODIFIER'));
    const e=x.e.history('b').find(e=>e.kind==='TEST_COMPANY_COMBAT_MODIFIERS');
    assert.deepEqual(e.payload,{ranged:ability!=='evasion',melee:true,two:ability==='field-hospital'?0:2,one:1});
  });
}
for(const ability of ['supply-lines','smuggler-s-hideout']){
  test('company DOTW mandatory camp hook '+ability,()=>{
    const x=companyFixture(ability,{board:true,camp:true});companyReveal(x);
    assertCommit(x.send('a','TEST_BUILD_CAMP'));
    const c=x.e.view('a').state.pendingChoice;
    if(ability==='smuggler-s-hideout'){assert.ok(c);assertCommit(x.send('a','ANSWER_CHOICE',{choiceId:c.choiceId,optionId:'item-rockets'}));assert.equal(rosterWorld(x.e).accounts.a['item-rockets'],1);}
    else {assert.equal(c,null);assert.equal(rosterWorld(x.e).accounts.a.support,1);}
  });
}
test('company DOTW Punch Card Reader peeks at each action-turn opening without drawing',()=>{
  const x=companyFixture('punch-card-reader',{machine:true});companyReveal(x);
  const first=world(x.e,'b').extra.nextMachineCard;
  assert.equal(first.definitionId,'auto-one');assert.equal(world(x.e,'b').cards['shared-auto-deck'].count,2);
  assert.equal(x.e.history('b').filter(e=>e.kind==='MACHINE_CARD_PEEKED').length,1);
  assertCommit(x.send('a','END_ACTIONS'));
  assertCommit(chooseDeckTarget(x.e,x.send,'a'));
  assert.equal(world(x.e,'b').cards['shared-auto-deck'].count,1);
  assert.equal(world(x.e,'b').extra.nextMachineCard.definitionId,'auto-two');
  assert.equal(x.e.history('b').filter(e=>e.kind==='MACHINE_CARD_PEEKED').length,2);
});

test('company DOTW real rules support no artificial round limit',()=>{
  const phase=createPhaseCycle({roundPhases:[{id:'collect',undoOnEnter:'lock'}],turnPhases:[{id:'act',undoOnEnter:'allow'}],maxRounds:null});
  let s=phase.start(['a','b']).cycle;
  for(let i=0;i<10005;i++){s=phase.advance(s,'collect').cycle;s=phase.advance(s,'act').cycle;s=phase.advance(s,'act').cycle;}
  assert.equal(s.round,10006);assert.equal(s.kind,'round');assert.ok(phase.validate(s));
  assert.equal(phase.finish(s,'authored-win').cycle.outcome,'authored-win');
});

test('company DOTW four actual factions allocate 12 cards each and keep distinct private hands',()=>{
  const cfg=companyTestDomain({board:true}),data=companyRosterData(),actors=['a','b','c','d'];
  const e=createDotwMultiplayerAuthority(cfg).createEngine({members:actors.map(id=>({id,displayName:id})),settings:{},randomIndex:({upperBound})=>upperBound-1}),send=dispatch(e);
  data.factions.forEach((f,i)=>assertCommit(send(actors[i],'SELECT_FACTION',{targetId:f.leaders[0].id})));
  assertCommit(send('a','START_SETUP'));
  const w=rosterWorld(e);
  for(const [i,a] of w.identity.assignments.entries()){
    const allocated=[...w.zones[a.zones.deck],...w.zones[a.zones.hand]].map(id=>w.identity.cards[id].definitionId).sort();
    assert.deepEqual(allocated,companyDeck(data.factions[i].id,data.factions[i].leaders[0].id).map(c=>c.id).sort());
    assert.equal(allocated.length,12);
    for(const other of actors.filter(id=>id!==a.actorId))assert.deepEqual(world(e,other).cards[a.zones.hand],{count:3});
  }
  for(const actor of actors)assertCommit(send(actor,'SELECT_CARD',{targetId:legal(e,actor,'SELECT_CARD').targets[0].id}));
  for(let i=0;i<8;i++){const c=e.view('a').state.pendingChoice;if(!c){if(declineReveal(e,send))continue;break;}assertCommit(send(c.ownerId,'ANSWER_CHOICE',{choiceId:c.choiceId,optionId:'skip'}));}
  assert.equal(world(e,'a').phase.phaseId,'act');
  for(let i=0;i<4;i++)assertCommit(send(rosterWorld(e).phase.active,'END_ACTIONS'));
  assert.equal(world(e,'a').phase.round,2);
  for(const actor of actors){const z=rosterWorld(e).identity.assignments.find(a=>a.actorId===actor).zones;assert.equal(world(e,actor).cards[z.hand].count,2);assert.equal(world(e,actor).cards[z.used].count,1);}
});

import {bindCompanyBoardSetup,companyBoardGeometry,companyBoardSupply,companyLocationId,companyRing,sampleCompanyBoard} from '../packages/games/dotw/company-board-setup.js';

function companyActualBoardDomain({actions=false,arrange}={}){
  const x=boundDotwDomain({refill:false}),d=x.definition;
  d.actions=[];d.phases.maxRounds=null;d.programs.programs['automatic-test']=[];
  const board=bindCompanyBoardSetup({definition:d,policy:x.policy});
  const skills=bindCompanyBoardAbilities(board);
  const config=bindCompanyDotwRoster({...skills,bindings:{automaticProgram:'automatic-test',initialPlacement:board.initialPlacement},piecesForLeader:board.piecesForLeader,machineDeckSequence:'automatic'});
  const composed=actions?bindCompanyGameplay({definition:d,policy:x.policy,bindings:{automaticProgram:'automatic-test'},machineDeckSequence:'automatic'}):config;
  if(arrange){
    const p=composed.definition.programs.programs[composed.bindings.beforeActionProgram];
    p.push(apply('test-arrange-actual-action'));
    const old=composed.policy.handlers;
    composed.policy.handlers=env=>{const h=old(env);return {...h,effects:{...h.effects,'test-arrange-actual-action':c=>arrange(c,env)}};};
  }
  return composed;
}
function startActualBoard(n=2,randomIndex=({upperBound})=>upperBound-1,options={}){
  const cfg=companyActualBoardDomain(options),data=companyRosterData(),actors=['a','b','c','d'].slice(0,n);
  const e=createDotwMultiplayerAuthority(cfg).createEngine({members:actors.map(id=>({id,displayName:id})),settings:{},randomIndex}),send=dispatch(e);
  actors.forEach((a,i)=>assertCommit(send(a,'SELECT_FACTION',{targetId:data.factions[i].leaders[0].id})));
  assertCommit(send('a','START_SETUP'));
  return {e,send,data,actors};
}
// Camps go down in any order; only then does the table agree who starts.
function placeActualCamps(e,send,actors,pick=targets=>targets[0]){
  for(const a of actors)assertCommit(send(a,'PLACE_INITIAL_CAMP',{targetId:pick(legal(e,a,'PLACE_INITIAL_CAMP').targets).id}));
  voteActualFirst(e,send,actors);
}
function voteActualFirst(e,send,actors){for(const a of actors)assertCommit(send(a,'VOTE_INITIAL_PLAYER',{targetId:actors.at(-1)}));}
test('company actual board source: all geometry dimensions, 12 intact tile faces, independent gate and exact initial supplies',()=>{
  const g=companyBoardGeometry();assert.equal(g.cells.length,37);assert.equal(g.edges.length,132);assert.equal(g.vertices.length,96);
  for(let k=0;k<48;k++){
    let serial=k;
    const b=sampleCompanyBoard((slot,choices)=>slot==='dotw-gate-direction'?k%6:choices[(serial++*13)%choices.length]);
    assert.equal(new Set(Object.values(b.meta.slotTiles)).size,12);
    assert.equal(b.meta.gateDirection,k%6);
    for(const habitat of ['R','N','DB','DL']){
      const cells=Object.keys(b.terrainOverrides).filter(id=>b.terrainOverrides[id]===habitat);
      assert.equal(cells.length,9);assert.equal(cells.filter(id=>b.counterOverrides[id].pollution===1).length,3);
    }
    assert.equal(Object.values(b.counterOverrides).reduce((n,c)=>n+(c.mech??0),0),7);
    assert.equal(b.markers.filter(m=>m.definitionId==='wall').length,4);
    assert.equal(b.markers.filter(m=>m.definitionId==='engine').length,2);
    assert.equal(new Set(b.markers.map(m=>m.edgeId)).size,7);
    for(const slot of g.slots){const tile=g.tiles.find(t=>t.id===b.meta.slotTiles[slot.id]);assert.deepEqual(slot.orderedLocations.map(id=>b.terrainOverrides[companyLocationId(id)]),slot.face==='UP'?tile.up:tile.down);}
  }
});
test('company actual board authority: public sampled map, owned one-choice paired camp and organizer, exact resources, hand privacy in 2/3/4 seats',()=>{
  for(const n of [2,3,4]){
    const {e,send,data,actors}=startActualBoard(n);
    const state=rosterWorld(e),layout=state.extra.dotwCompanyBoard;
    assert.equal(Object.keys(state.board.cells).length,37);
    assert.deepEqual(companyBoardSupply(state),{mech:13,pollution:18,wall:30,factory:3,camp:n*(8-n)});
    assert.equal(state.board.pieces.find(p=>p.definitionId==='furnace').tileId,'core');
    const boards=actors.map(a=>world(e,a).board);assert.deepEqual(boards[0],boards.at(-1));
    assert.equal(boards[0].edgeMarkers.length,7);
    for(const [i,a] of actors.entries()){
      const offer=legal(e,a,'PLACE_INITIAL_CAMP');
      assert.ok(offer.enabled);assert.equal(e.view(a).state.pendingChoice,null);assert.equal(flowView(e,a),null);
      const home=data.factions[i].terrain;
      const expected=Object.keys(state.board.cells).filter(t=>state.board.cells[t].terrainId===home&&companyRing(t)===3);
      const allowed=expected.length?expected:Object.keys(state.board.cells).filter(t=>state.board.cells[t].terrainId===home&&companyRing(t)===2);
      assert.deepEqual(offer.targets.map(o=>o.id).sort(),allowed.sort());
      assert.equal(send(a,'PLACE_INITIAL_CAMP',{targetId:'core'}).status,'rejected');
      const to=offer.targets[0].id;
      assertCommit(send(a,'PLACE_INITIAL_CAMP',{targetId:to}));
      assert.equal(send(a,'UNDO').status,'rejected');
      const placed=rosterWorld(e).board.pieces.filter(p=>p.ownerId===a);
      assert.equal(placed.length,2);assert.ok(placed.every(p=>p.tileId===to));
      assert.deepEqual(rosterWorld(e).extra.dotwCompanyBoard,layout);
    }
    voteActualFirst(e,send,actors);
    assert.equal(e.view('a').state.pendingChoice,null);
    assert.ok(actors.every(a=>legal(e,a,'SELECT_CARD')?.enabled));
    for(const [i,a] of actors.entries())for(const other of actors.filter(x=>x!==a))assert.deepEqual(world(e,other).cards['p'+(i+1)+'-hand'],{count:3});
    assert.equal(e.history('a').filter(y=>y.kind==='SETUP_COMPLETED').length,1);
    assert.equal(e.history('a').filter(y=>y.kind==='SETUP_BOARD_READY').length,1);
    assert.equal(e.history('a').filter(y=>y.kind==='EDGE_MARKER_CHANGED').length,7);
  }
});

import {bindCompanyBaseActions,companyMoveRoutes,companyThreat,companyDamageFromFace} from '../packages/games/dotw/company-base-actions.js';
import {companyBoardSchema} from '../packages/games/dotw/company-board-setup.js';
import {compileTopology as compileActualTopology} from '../packages/rule-engine/topology.js';

test('company corridor: adjacent endpoints unrestricted, multi-edge path uses active terrain, blocks Mech intermediates and wall/engine, never enters Core',()=>{
  const spec=companyBoardSchema('1.0.0'),topology=compileActualTopology(spec.topology);
  const id=(q,r)=>companyLocationId('L:'+q+','+r),start=id(-3,0),mid=id(-2,0),end=id(-1,0),other=id(-1,-1);
  const cells=Object.fromEntries(topology.tiles().map(t=>[t.id,{terrainId:t.id==='core'?'core':'DB',counters:{mech:0,pollution:0}}]));
  cells[start].terrainId='R';cells[mid].terrainId='R';cells[end].terrainId='R';
  const board={cells},s={board,edgeMarkers:[]},route=()=>companyMoveRoutes({state:s,topology,origin:start,habitat:'R'});
  assert.deepEqual(route().find(x=>x.id===end).path,[start,mid,end]);assert.ok(route().some(x=>x.id===other));assert.ok(!route().some(x=>x.id==='core'));
  cells[mid].counters.mech=1;assert.ok(route().some(x=>x.id===mid));assert.ok(!route().some(x=>x.id===end));
  cells[mid].counters.mech=0;const edge=topology.neighbors(start).find(e=>e.to===mid);
  s.edgeMarkers=[{definitionId:'wall',edgeId:edge.id,data:{breachedBy:null}}];assert.ok(!route().some(x=>x.id===end));
  s.edgeMarkers[0].data.breachedBy='a';assert.ok(route().some(x=>x.id===end));
  s.edgeMarkers[0].definitionId='engine';assert.ok(!route().some(x=>x.id===mid));
  s.edgeMarkers=[];cells[start].terrainId='DB';assert.ok(route().some(x=>x.id===end));assert.ok(!route().some(x=>x.id===other));
  cells[mid].counters.mech=1;assert.equal(companyThreat({state:s,topology,origin:start}),'ranged');cells[start].counters.mech=1;assert.equal(companyThreat({state:s,topology,origin:start}),'melee');
  assert.equal(companyDamageFromFace('two','melee'),2);assert.equal(companyDamageFromFace('two','ranged'),0);
});

test('company real gameplay: actual map movement, AP payment, same die after undo and machine-entry lock',()=>{
  const samples=[],{e,send,actors}=startActualBoard(2,ctx=>{samples.push(ctx.slot);return ctx.slot.startsWith('dotw-damage-die-')?2:ctx.upperBound-1;},{actions:true});
  const topology=compileActualTopology(companyBoardSchema('1.0.0').topology);
  placeActualCamps(e,send,actors,targets=>targets.find(o=>companyThreat({state:rosterWorld(e),topology,origin:o.id})!=='none')??targets[0]);
  for(const a of actors)assertCommit(send(a,'SELECT_CARD',{targetId:legal(e,a,'SELECT_CARD').targets[0].id}));
  for(let i=0;i<8;i++){const c=e.view('a').state.pendingChoice;if(!c){if(declineReveal(e,send))continue;break;}assertCommit(send(c.ownerId,'ANSWER_CHOICE',{choiceId:c.choiceId,optionId:'skip'}));}
  const a=rosterWorld(e).phase.active,before=rosterWorld(e),origin=before.board.pieces.find(p=>p.ownerId===a&&p.definitionId==='organizer').tileId;
  const action=legal(e,a,'MOVE');assert.ok(action.enabled);assert.equal(action.costs[0].amount,-1);assert.equal(action.randomness,'roll');
  const t=action.targets[0].id;assertCommit(send(a,'MOVE',{targetId:t}));
  const after=rosterWorld(e);assert.equal(after.accounts[a].ap,before.accounts[a].ap-1);assert.equal(after.accounts[a].damage,before.accounts[a].damage+1);
  assert.equal(after.board.pieces.find(p=>p.ownerId===a&&p.definitionId==='organizer').tileId,t);
  const rolls=samples.filter(x=>x.startsWith('dotw-damage-die-')).length;assert.equal(rolls,1);
  assertCommit(send(a,'UNDO'));assert.equal(rosterWorld(e).board.pieces.find(p=>p.ownerId===a&&p.definitionId==='organizer').tileId,origin);
  assertCommit(send(a,'MOVE',{targetId:t}));assert.deepEqual(rosterWorld(e).accounts[a],after.accounts[a]);assert.equal(samples.filter(x=>x.startsWith('dotw-damage-die-')).length,rolls);
  assertCommit(send(a,'END_ACTIONS'));assert.equal(send(a,'UNDO').status,'rejected');
});

const actualActionSpecs=[
 ['BUILD_CAMP','build'],['HEAL','heal'],['REGROUP','regroup'],['CLEAR_POLLUTION','clear'],['DESTROY_MECH','destroy'],['BREACH_WALL','breach'],['GAIN_ITEM','gain'],
 ['USE_BREAD','bread','item-bread'],['USE_POTIONS_HEAL','heal','item-potions'],['USE_POTIONS_CLEAR','clear','item-potions'],['USE_ROCKETS_DESTROY','destroy','item-rockets'],['USE_ROCKETS_BREACH','breach','item-rockets'],['USE_MAPS_MOVE','move','item-maps'],['USE_MAPS_REGROUP','regroup','item-maps']
];
function arrangeActualAction(effect,item){
  return (c,env)=>{
    const s=c.state,a=s.phase.active,p=s.board.pieces.find(p=>p.definitionId==='organizer'&&p.ownerId===a),f=companyRosterData().factions.find(f=>f.id===s.identity.assignments.find(x=>x.actorId===a).group);
    let t=p.tileId;
    if(effect==='build'){
      t=env.topology.tileIds.find(t=>s.board.cells[t].terrainId===f.terrain&&!s.board.pieces.some(p=>p.definitionId==='camp'&&p.tileId===t));
      s.board=env.boardRules.relocate(s.board,{pieceId:p.id,to:t}).state;
    }
    if(effect==='breach'){
      const wall=s.edgeMarkers.find(m=>m.definitionId==='wall'),edge=env.topology.edges().find(e=>e.id===wall.edgeId);
      t=edge.from;s.board=env.boardRules.relocate(s.board,{pieceId:p.id,to:t}).state;
    }
    if(effect==='regroup'){
      const to=env.topology.tileIds.find(t=>s.board.cells[t].terrainId===f.terrain&&!s.board.pieces.some(p=>p.definitionId==='camp'&&p.tileId===t));
      s.board=env.boardRules.addPiece(s.board,{id:'test-arranged-camp',definitionId:'camp',ownerId:a,tileId:to,data:{}});
    }
    if(effect==='clear')s.board=env.boardRules.setCounter(s.board,{tileId:t,counterId:'pollution',value:2});
    if(effect==='destroy')s.board=env.boardRules.setCounter(s.board,{tileId:t,counterId:'mech',value:1});
    const changes=[{actorId:a,resourceId:'damage',value:effect==='heal'?1:0},{actorId:a,resourceId:'support',value:effect==='build'?2:0}];
    if(item)changes.push({actorId:a,resourceId:item,value:1});
    if(effect==='gain')changes.push({actorId:a,resourceId:f.item,value:0});
    if(effect==='bread')changes.push({actorId:a,resourceId:'ap',value:5});
    s.accounts=env.resourceRules.set(s.accounts,changes).accounts;
  };
}
for(const [kind,effect,item] of actualActionSpecs)test('company actual board action '+kind,()=>{
  const samples=[],{e,send,actors}=startActualBoard(2,ctx=>{samples.push(ctx.slot);return ctx.slot.startsWith('dotw-damage-die-')?0:ctx.upperBound-1;},{actions:true,arrange:arrangeActualAction(effect,item)});
  placeActualCamps(e,send,actors);
  for(const a of actors)assertCommit(send(a,'SELECT_CARD',{targetId:legal(e,a,'SELECT_CARD').targets[0].id}));
  for(let i=0;i<8;i++){const c=e.view('a').state.pendingChoice;if(!c){if(declineReveal(e,send))continue;break;}assertCommit(send(c.ownerId,'ANSWER_CHOICE',{choiceId:c.choiceId,optionId:'skip'}));}
  const before=rosterWorld(e),a=before.phase.active,origin=before.board.pieces.find(p=>p.ownerId===a&&p.definitionId==='organizer').tileId;
  const offer=legal(e,a,kind);assert.ok(offer?.enabled,kind+' disabled');const target=offer.targets?.[0]?.id;
  const samplesBefore=samples.length;
  assertCommit(send(a,kind,target?{targetId:target}:{}));
  const after=rosterWorld(e),account=after.accounts[a];
  assert.equal(account.ap,before.accounts[a].ap+(effect==='bread'?1:item?0:-1));
  if(item){
    const destination=after.board.pieces.find(p=>p.definitionId==='camp'&&p.tileId===target),f=destination?companyRosterData().factions.find(f=>f.id===after.identity.assignments.find(x=>x.actorId===destination.ownerId).group):null;
    assert.equal(account[item],effect==='move'&&f?.item===item?1:0);
    if(kind==='USE_MAPS_MOVE')assert.equal(account[item],1,'maps is regained on the destination camp');
    assert.equal(samples.length,samplesBefore);assert.equal(offer.randomness,'none');
  }
  if(effect==='move'||effect==='regroup')assert.equal(after.board.pieces.find(p=>p.ownerId===a&&p.definitionId==='organizer').tileId,target);
  if(effect==='build'){
    assert.ok(after.board.pieces.some(p=>p.definitionId==='camp'&&p.ownerId===a&&p.tileId===origin));assert.equal(account.support,0);
    const z=after.identity.assignments.find(x=>x.actorId===a).zones;assert.equal(after.zones[z.hand].length,before.zones[z.hand].length+2);
  }
  if(effect==='heal')assert.equal(account.damage,0);
  if(effect==='clear'){assert.equal(after.board.cells[origin].counters.pollution,0);assert.equal(account.support,1);}
  if(effect==='destroy'){assert.equal(after.board.cells[origin].counters.mech,0);assert.equal(account.support,1);}
  if(effect==='breach'){assert.equal(after.edgeMarkers.find(m=>m.id===target).data.breachedBy,a);assert.equal(account.support,1);}
  if(effect==='gain'){const f=companyRosterData().factions.find(f=>f.id===after.identity.assignments.find(x=>x.actorId===a).group);assert.equal(account[f.item],1);}
  assertCommit(send(a,'UNDO'));assert.deepEqual(rosterWorld(e),before);
});

test('company actual rewild: private 12-token bag, factory leaves board, Furnace returns to Core, reward choice and undo preserve same token',()=>{
  const {e,send,actors}=startActualBoard(2,ctx=>ctx.slot.startsWith('dotw-damage-die-')?0:ctx.upperBound-1,{actions:true,arrange:(c,env)=>{
    const a=c.state.phase.active,s=c.state,t=s.board.pieces.find(p=>p.definitionId==='organizer'&&p.ownerId===a).tileId;
    s.board=env.boardRules.addPiece(s.board,{id:'test-actual-factory',definitionId:'factory',ownerId:null,tileId:t,data:{}});
    const furnace=s.board.pieces.find(p=>p.definitionId==='furnace');s.board=env.boardRules.relocate(s.board,{pieceId:furnace.id,to:t}).state;
  }});
  placeActualCamps(e,send,actors);
  for(const a of actors)assertCommit(send(a,'SELECT_CARD',{targetId:legal(e,a,'SELECT_CARD').targets[0].id}));
  for(let i=0;i<8;i++){const c=e.view('a').state.pendingChoice;if(!c){if(declineReveal(e,send))continue;break;}assertCommit(send(c.ownerId,'ANSWER_CHOICE',{choiceId:c.choiceId,optionId:'skip'}));}
  const before=rosterWorld(e),a=before.phase.active,t=before.board.pieces.find(p=>p.definitionId==='organizer'&&p.ownerId===a).tileId,bag=before.identity.sharedZones['rewild-bag'],placed=before.identity.sharedZones['rewild-placed'];
  assert.deepEqual(world(e,a).cards[bag],{count:12});
  const expected=before.zones[bag][0];
  assertCommit(send(a,'REWILD_FACTORY'));
  const rewild=rosterWorld(e),choice=e.view(a).state.pendingChoice;
  assert.equal(rewild.zones[placed][0],expected);assert.equal(rewild.zones[bag].length,11);
  assert.equal(rewild.board.pieces.find(p=>p.definitionId==='furnace').tileId,'core');
  assert.ok(!rewild.board.pieces.some(p=>p.definitionId==='factory'&&p.tileId===t));
  assert.equal(rewild.board.pieces.find(p=>p.definitionId==='rewild'&&p.tileId===t).data.cardId,expected);
  const z=rewild.identity.assignments.find(x=>x.actorId===a).zones;
  assertCommit(send(a,'ANSWER_CHOICE',{choiceId:choice.choiceId,optionId:'draw'}));assert.equal(rosterWorld(e).zones[z.hand].length,rewild.zones[z.hand].length+1);
  assertCommit(send(a,'UNDO'));assertCommit(send(a,'UNDO'));assert.deepEqual(rosterWorld(e),before);
  assertCommit(send(a,'REWILD_FACTORY'));assert.equal(rosterWorld(e).zones[placed][0],expected);
  const now=e.view(a).state.pendingChoice,item=rosterWorld(e).board.pieces.find(p=>p.definitionId==='rewild').data.item;
  assertCommit(send(a,'ANSWER_CHOICE',{choiceId:now.choiceId,optionId:'item'}));assert.equal(rosterWorld(e).accounts[a][item],1);
});

test('company actual infiltration: 2 actors reach Gate with full camps, nonfinal entry executes and locks automatic phase, last entry wins without another machine',()=>{
  const {e,send,actors}=startActualBoard(2,ctx=>ctx.slot.startsWith('dotw-damage-die-')?0:ctx.upperBound-1,{actions:true,arrange:(c,env)=>{
    const s=c.state,a=s.phase.active,f=companyRosterData().factions.find(f=>f.id===s.identity.assignments.find(x=>x.actorId===a).group),p=s.board.pieces.find(p=>p.definitionId==='organizer'&&p.ownerId===a);
    const current=s.board.pieces.filter(p=>p.definitionId==='camp'&&p.ownerId===a).length;
    for(let i=current;i<6;i++){
      const t=env.topology.tileIds.find(t=>s.board.cells[t].terrainId===f.terrain&&!s.board.pieces.some(p=>p.definitionId==='camp'&&p.tileId===t));
      s.board=env.boardRules.addPiece(s.board,{id:'test-full-camp-'+a+'-'+i,definitionId:'camp',ownerId:a,tileId:t,data:{}});
    }
    s.board=env.boardRules.relocate(s.board,{pieceId:p.id,to:s.extra.dotwCompanyBoard.gateLocation}).state;
  }});
  placeActualCamps(e,send,actors);
  for(const a of actors)assertCommit(send(a,'SELECT_CARD',{targetId:legal(e,a,'SELECT_CARD').targets[0].id}));
  for(let i=0;i<8;i++){const c=e.view('a').state.pendingChoice;if(!c){if(declineReveal(e,send))continue;break;}assertCommit(send(c.ownerId,'ANSWER_CHOICE',{choiceId:c.choiceId,optionId:'skip'}));}
  const first=rosterWorld(e).phase.active,last=actors.find(a=>a!==first);
  assert.ok(legal(e,first,'INFILTRATE_CORE')?.enabled);assertCommit(send(first,'INFILTRATE_CORE'));
  assert.equal(rosterWorld(e).phase.active,last);assert.ok(rosterWorld(e).phase.retired.includes(first));
  assert.equal(rosterWorld(e).board.pieces.find(p=>p.definitionId==='organizer'&&p.ownerId===first).tileId,'core');
  assert.equal(send(first,'UNDO').status,'rejected');assert.equal(legal(e,first,'MOVE'),undefined);
  const machineEntries=()=>e.history('a').filter(x=>x.kind==='PHASE_ENTERED'&&x.payload.phaseId==='auto').length;
  assert.equal(machineEntries(),1);
  assertCommit(send(last,'INFILTRATE_CORE'));
  const terminal=rosterWorld(e);assert.equal(terminal.phase.outcome,'all-in-core');assert.equal(e.view('a').state.terminal,true);
  assert.equal(terminal.board.cells.core.counters.mech,0);assert.equal(terminal.extra.dotwCompanyBoard.coreRestored,true);
  assert.ok(!terminal.board.pieces.some(p=>p.definitionId==='furnace'));assert.equal(machineEntries(),1);assert.equal(send(last,'UNDO').status,'rejected');
});

import {bindCompanyGameplay} from '../packages/games/dotw/company-gameplay.js';
