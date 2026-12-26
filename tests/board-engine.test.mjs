import test from 'node:test';
import assert from 'node:assert/strict';
import { compileTopology, axialEdges, axialDistance, createBoardRules, createMovementAction, createResourceRules, compilePrograms, createProgramGame, createPhaseCycle } from '../packages/rule-engine/index.js';
import { createRoomService } from '../server/room-service.mjs';
import { createPreviewServer } from '../scripts/serve.mjs';
import { createRoomClient } from '../src/hub/room-client.js';
const tile=(id,x,y,terrainId='plain')=>({id,x,y,terrainId,label:id});
const edge=(id,from,to,cost=1,bidirectional=true,kind='walk')=>({id,from,to,cost,bidirectional,kind});
const graph=(tiles,edges)=>({schemaVersion:1,id:'topology-test',version:'1.0.0',tiles,edges});
// Pure unit fixture: no game catalog, actual game map, protected definitions or UI.
const tiles=[tile('start',0,0),tile('near',1,0),tile('rough',2,0,'rough'),tile('end',3,0),tile('block',1,1,'void'),tile('far',3,1)];
const links=[edge('start-near','start','near'),edge('near-rough','near','rough'),edge('rough-end','rough','end'),edge('end-far','end','far'),edge('near-block','near','block'),edge('bridge','start','far',2,false,'bridge')];
const topology=compileTopology(graph(tiles,links));
const board=createBoardRules({topology,terrains:{plain:{capacities:{unit:1,prop:2},moveExtra:0},rough:{capacities:{unit:1,prop:2},moveExtra:1},void:{capacities:{unit:0,prop:1},moveExtra:0}},pieceTypes:{unit:{layer:'unit',size:1,terrains:['plain','rough']},prop:{layer:'prop',size:1,terrains:null}},counters:{hazard:{min:0,max:3,visibility:'public'},hidden:{min:0,max:5,visibility:'private'}},validatePieceData:p=>typeof p.data.secret==='string'});
const piece=(id,ownerId,tileId,definitionId='unit')=>({id,definitionId,ownerId,tileId,data:{secret:'piece-secret-'+id}});
const fixture=()=>board.initial({pieces:[piece('a','a','start'),piece('b','b','end'),piece('p',null,'near','prop'),piece('reserve','a',null)]});

test('topology validates IDs, coordinates, endpoints, duplicate edges and immutable supplied data',()=>{
  const raw=graph([...tiles],[...links]);const g=compileTopology(raw);raw.tiles[0]=tile('new',0,0);assert.equal(g.tile('start').id,'start');const read=g.tile('start');read.label='changed';assert.equal(g.tile('start').label,'start');
  assert.throws(()=>compileTopology(graph([tile('a',0,0),tile('b',0,0)],[])),{code:'INVALID_TILE'});
  assert.throws(()=>compileTopology(graph([tile('a',0,0)],[edge('e','a','missing')])),{code:'INVALID_EDGE'});
  assert.throws(()=>compileTopology(graph(tiles,[...links,edge('dup','near','start')])),{code:'DUPLICATE_EDGE'});
  assert.throws(()=>g.path('start','missing'),{code:'UNKNOWN_TILE'});
});

test('weighted paths are deterministic, directed and honor edge filters, transit versus stop policy',()=>{
  assert.deepEqual(topology.path('start','far'),{tileId:'far',cost:2,path:['start','far'],edgeIds:['bridge']});
  assert.equal(topology.path('far','start',{maxCost:2}),null); // directional bridge
  assert.equal(topology.path('start','far',{edgeKinds:['walk'],maxCost:3}),null);
  assert.deepEqual(topology.path('start','rough',{edgeKinds:['walk'],canStop:id=>id!=='near'}).path,['start','near','rough']);
  assert.equal(topology.path('start','rough',{edgeKinds:['walk'],canTraverse:e=>e.to!=='near'}),null);
  const diamond=[tile('s',0,0),tile('a',1,0),tile('b',0,1),tile('t',1,1)],es=[edge('sb','s','b'),edge('bt','b','t'),edge('sa','s','a'),edge('at','a','t')];
  const one=compileTopology(graph(diamond,es)),two=compileTopology(graph([...diamond].reverse(),[...es].reverse()));assert.deepEqual(one.path('s','t'),two.path('s','t'));assert.deepEqual(one.path('s','t').path,['s','a','t']);
  assert.throws(()=>one.reachable('s',{costOf:()=>0}),{code:'INVALID_EDGE_COST'});
});

test('axial helpers handle holes and distance separately from traversable routes',()=>{
  const hex=[tile('a',0,0),tile('b',1,0),tile('c',1,-1),tile('gap',3,0)];const g=compileTopology(graph(hex,axialEdges(hex)));assert.equal(g.neighbors('a').length,2);assert.equal(g.path('a','gap'),null);assert.equal(g.axialDistance('a','gap'),3);assert.equal(axialDistance(hex[1],hex[2]),1);assert.equal(g.axialDistance('a','c'),1);
});

test('board state enforces terrain and independent occupancy layers, reserve, unique instances and counter bounds',()=>{
  const s=fixture();assert.equal(board.validate(s),true);assert.equal(board.validate({...s,topologyVersion:'2.0.0'}),false);
  assert.throws(()=>board.addPiece(s,piece('a','a','near')),{code:'INVALID_PIECE'});assert.throws(()=>board.addPiece(s,piece('extra','a','start')),{code:'INVALID_BOARD_STATE'});
  const withProp=board.addPiece(s,piece('extra',null,'start','prop'));assert.equal(board.validate(withProp),true);const moved=board.relocate(withProp,{pieceId:'reserve',to:'near'});assert.equal(moved.state.pieces.find(p=>p.id==='reserve').tileId,'near');
  assert.throws(()=>board.relocate(s,{pieceId:'reserve',to:'block'}),{code:'ILLEGAL_DESTINATION'});assert.throws(()=>board.setTerrain(s,{tileId:'start',terrainId:'void'}),{code:'INVALID_BOARD_STATE'});
  const changed=board.setCounter(s,{tileId:'near',counterId:'hazard',value:2});assert.equal(changed.cells.near.counters.hazard,2);assert.equal(s.cells.near.counters.hazard,0);assert.throws(()=>board.setCounter(s,{tileId:'near',counterId:'hazard',value:4}),{code:'INVALID_COUNTER_CHANGE'});
  assert.equal(board.removePiece(s,'p').pieces.length,3);assert.throws(()=>board.setPieceData(s,{pieceId:'a',data:{}}),{code:'INVALID_BOARD_STATE'});
});

test('movement uses terrain cost and occupancy, refuses illegal stops, explicit pass-through does not allow illegal destination',()=>{
  const s=fixture();const walk=board.movement(s,{pieceId:'a',maxCost:3,edgeKinds:['walk']});assert.deepEqual(walk.map(x=>[x.tileId,x.cost]),[['near',1],['rough',3]]);
  assert.equal(board.movement(s,{pieceId:'a',maxCost:2,edgeKinds:['walk']}).some(r=>r.tileId==='rough'),false);
  const p=board.move(s,{pieceId:'a',to:'rough',maxCost:3,edgeKinds:['walk']});assert.equal(p.cost,3);assert.deepEqual(p.path,['start','near','rough']);assert.equal(s.pieces[0].tileId,'start');assert.equal(p.state.pieces[0].tileId,'rough');
  assert.throws(()=>board.move(s,{pieceId:'a',to:'end',maxCost:10,edgeKinds:['walk']}),{code:'ILLEGAL_DESTINATION'});
  assert.ok(!board.movement(s,{pieceId:'a',maxCost:10,edgeKinds:['walk']}).some(r=>r.tileId==='far'));const pass=board.movement(s,{pieceId:'a',maxCost:10,edgeKinds:['walk'],passOccupied:true});assert.ok(pass.some(r=>r.tileId==='far'));assert.ok(!pass.some(r=>r.tileId==='end'||r.tileId==='block'));
  assert.throws(()=>board.movement(s,{pieceId:'reserve',maxCost:3}),{code:'INVALID_MOVEMENT_QUERY'});
});

test('tile and piece target queries distinguish steps, weighted links, axial distance and visibility; projection hides private data',()=>{
  let s=fixture();s=board.setCounter(s,{tileId:'start',counterId:'hidden',value:3});
  assert.deepEqual(board.queryTiles(s,{origin:'start',maxRange:1,metric:'steps'}).map(t=>t.tileId),['far','near']);
  assert.deepEqual(board.queryTiles(s,{origin:'start',maxRange:1,metric:'cost'}).map(t=>t.tileId),['near']);
  assert.deepEqual(board.queryTiles(s,{origin:'start',maxRange:1,metric:'axial'}).map(t=>t.tileId),['near']);
  assert.throws(()=>board.queryTiles(s,{origin:'start',maxRange:2,metric:'axial',edgeKinds:['walk']}),{code:'INVALID_TARGET_QUERY'});
  assert.deepEqual(board.queryPieces(s,{origin:'start',maxRange:3,metric:'steps',filterPiece:p=>p.ownerId==='b'}),[{pieceId:'b',tileId:'end',distance:2}]);
  const other=board.project(s,'b',{visiblePiece:p=>p.ownerId!=='a'});assert.ok(!other.pieces.some(p=>p.id==='a'||p.id==='reserve'));assert.doesNotMatch(JSON.stringify(other),/piece-secret|"hidden"/);
  const own=board.project(s,'a',{pieceData:(p,viewer)=>p.ownerId===viewer?{secret:p.data.secret}:null,visibleCounter:({viewerId})=>viewerId==='a'});assert.match(JSON.stringify(own),/piece-secret-a/);assert.doesNotMatch(JSON.stringify(own),/piece-secret-b/);assert.equal(own.tiles.find(t=>t.id==='start').counters.hidden,3);
});

function engineFixture({ap=3,unsafeQuote=false}={}){
  const movement=createMovementAction({boardRules:board,boardKey:'board',resourceId:'ap',maxCost:6,selectPiece:({board,actorId})=>board.pieces.find(p=>p.id===actorId)?.id??null,policy:()=>({edgeKinds:['walk']}),audience:()=>({type:'public'})});
  const programs=compilePrograms({schemaVersion:1,id:'board-contract',version:'1.0.0',programs:{move:[{op:'apply',handler:'move'}],finish:[{op:'apply',handler:'finish'}]}},{effects:{move:movement.effect,finish:({state})=>{state.ended=true;}}});
  const r=createResourceRules({ap:{min:0,max:10}}),actors=['a','b'];
  const engine=createProgramGame({actors,initialState:{board:fixture(),balances:{a:{ap},b:{ap:3}},ended:false},programs,actions:[{kind:'MOVE',label:'Move',description:'Authority movement',offer:'move',program:'move',target:'id',undo:'allow'},{kind:'FINISH',label:'Finish',description:'Boundary',offer:'finish',program:'finish',target:'none',undo:'lock'}],offers:{move:unsafeQuote?args=>{const quote=movement.offer(args);for(const t of quote.targets)t.path=['not-the-path'];return quote;}:movement.offer,finish:()=>({enabled:true,targets:[],costs:[]})},validate:state=>board.validate(state.board)&&typeof state.ended==='boolean',project:(s,id)=>({board:board.project(s.board,id),balance:s.balances[id]}),terminal:s=>s.ended,authorizeAction:({actorId})=>actorId==='a',allowUndo:()=>true,resources:{key:'balances',rules:r},randomIndex:()=>0});
  let n=0;const dispatch=(actorId,kind,payload={})=>engine.dispatch(actorId,{actorId,kind,payload,commandId:'board-'+(++n),expectedRevision:engine.view(actorId).revision});return {engine,dispatch};
}

test('authoritative movement offer includes each affordable route and exact AP cost, rejects spoofed target and fields, undo restores tile and AP',()=>{
  const {engine,dispatch}=engineFixture();const action=()=>engine.view('a').state.legalActions.find(x=>x.kind==='MOVE');assert.deepEqual(action().targets.map(t=>[t.id,t.path,t.costs[0].amount]),[['near',['start','near'],-1],['rough',['start','near','rough'],-3]]);
  assert.equal(engine.view('b').state.legalActions.length,0);assert.equal(dispatch('b','MOVE',{targetId:'near'}).code,'NOT_AUTHORIZED');
  const before=engine.checkpoint();assert.equal(dispatch('a','MOVE',{targetId:'end'}).code,'INVALID_TARGET');assert.equal(dispatch('a','MOVE',{targetId:'near',costs:[]}).code,'INVALID_TARGET');assert.deepEqual(engine.checkpoint(),before);
  assert.equal(dispatch('a','MOVE',{targetId:'rough'}).status,'committed');assert.equal(engine.view('a').state.world.balance.ap,0);assert.equal(engine.view('b').state.world.board.pieces.find(p=>p.id==='a').tileId,'rough');assert.equal(action().enabled,false);
  assert.ok(engine.history('b').some(x=>x.kind==='PIECE_MOVED'&&x.payload.path.join(',')==='start,near,rough'));assert.ok(!engine.history('b').some(x=>x.kind==='RESOURCE_CHANGED'));
  assert.equal(dispatch('a','UNDO').status,'committed');assert.equal(engine.view('a').state.world.balance.ap,3);assert.equal(engine.view('a').state.world.board.pieces.find(p=>p.id==='a').tileId,'start');assert.equal(dispatch('a','MOVE',{targetId:'near'}).status,'committed');assert.equal(engine.view('a').state.world.balance.ap,2);assert.equal(dispatch('a','FINISH').status,'committed');assert.equal(dispatch('a','UNDO').code,'NOT_AUTHORIZED');
});

test('unaffordable destinations filtered before dispatch, unsafe quote mismatches roll back AP, board and events atomically',()=>{
  const {engine,dispatch}=engineFixture({ap:2});const a=engine.view('a').state.legalActions.find(x=>x.kind==='MOVE');assert.deepEqual(a.targets.map(t=>t.id),['near']);const before=engine.checkpoint();assert.equal(dispatch('a','MOVE',{targetId:'rough'}).code,'INVALID_TARGET');assert.deepEqual(engine.checkpoint(),before);
  const bad=engineFixture({unsafeQuote:true}),snapshot=bad.engine.checkpoint();assert.equal(bad.dispatch('a','MOVE',{targetId:'near'}).code,'MOVEMENT_QUOTE_CHANGED');assert.deepEqual(bad.engine.checkpoint(),snapshot);
});

test('action guidance carries base and target costs plus conditional randomness, target lock strengthens but never relaxes authority',()=>{
  const program=compilePrograms({schemaVersion:1,id:'guide-contract',version:'1.0.0',programs:{apply:[{op:'apply',handler:'apply'}]}},{effects:{apply:({state,binding,sample})=>{state.log.push({target:binding.input.targetId,random:sample('roll-'+state.ordinal++,[0,1,2])});}}});
  const rr=createResourceRules({ap:{min:0,max:5}}),cost=amount=>({actorId:'a',resourceId:'ap',amount});
  const engine=createProgramGame({actors:['a'],initialState:{balances:{a:{ap:5}},log:[],ordinal:0},programs:program,actions:[{kind:'USE',label:'Use',description:'Base',offer:'offers',program:'apply',target:'id',undo:'allow'},{kind:'LOCK',label:'Lock',description:'Base lock',offer:'offers',program:'apply',target:'id',undo:'lock'}],offers:{offers:()=>({enabled:true,costs:[cost(-1)],randomness:'roll',description:'Dynamic guide',targets:[{id:'normal',label:'Normal',costs:[cost(-1)]},{id:'locked',label:'Locked',undo:'lock',costs:[cost(-2)]},{id:'expensive',label:'Expensive',costs:[cost(-5)]}]})},validate:s=>Array.isArray(s.log)&&Number.isSafeInteger(s.ordinal),project:s=>s,terminal:()=>false,authorizeAction:()=>true,allowUndo:()=>true,resources:{key:'balances',rules:rr},randomIndex:()=>1});
  let n=0;const send=(kind,payload={})=>engine.dispatch('a',{actorId:'a',kind,payload,commandId:'guide-'+(++n),expectedRevision:engine.view('a').revision});const view=()=>engine.view('a').state;
  const use=view().legalActions[0];assert.equal(use.randomness,'roll');assert.equal(use.description,'Dynamic guide');assert.deepEqual(use.targets.map(t=>[t.id,t.undo,t.randomness,t.costs.reduce((a,c)=>a+c.amount,0)]),[['normal','allow','roll',-2],['locked','lock','roll',-3]]);assert.equal(view().legalActions[1].targets[0].undo,'lock');
  assert.equal(send('USE',{targetId:'normal'}).status,'committed');assert.equal(view().world.balances.a.ap,3);assert.equal(view().canUndo,true);assert.equal(send('UNDO').status,'committed');assert.equal(view().world.balances.a.ap,5);assert.equal(send('USE',{targetId:'locked'}).status,'committed');assert.equal(view().world.balances.a.ap,2);assert.equal(view().canUndo,false);assert.equal(send('UNDO').code,'NOT_AUTHORIZED');
});

test('real local room clients share board projection, authorized move, undo, transfer and terminal through the generic adapter',async t=>{
  const phase=createPhaseCycle({roundPhases:[],turnPhases:[{id:'action',undoOnEnter:'lock'}],maxRounds:1});
  const move=createMovementAction({boardRules:board,boardKey:'board',resourceId:'ap',maxCost:3,selectPiece:({board,actorId})=>board.pieces.find(p=>p.ownerId===actorId)?.id??null,policy:()=>({edgeKinds:['walk']}),audience:()=>({type:'public'})});
  const programs=compilePrograms({schemaVersion:1,id:'board-room-contract',version:'1.0.0',programs:{move:[{op:'apply',handler:'move'}],end:[{op:'apply',handler:'end'}]}},{effects:{move:move.effect,end:({state,emit,lock})=>{const next=phase.advance(state.phase,'action');state.phase=next.cycle;if(next.undo==='lock')lock('turn-boundary');emit({...next.event,audience:{type:'public'}});}}});
  const r=createResourceRules({ap:{min:0,max:3}}),release={gameId:'board-room-contract',modeId:'multiplayer',version:'1.0.0',createEngine:({members})=>{
    const actors=members.map(m=>m.id);return createProgramGame({actors,initialState:{board:board.initial({pieces:[piece('unit-0',actors[0],'start'),piece('unit-1',actors[1],'end')]}),balances:Object.fromEntries(actors.map(a=>[a,{ap:3}])),phase:phase.start(actors).cycle},programs,actions:[{kind:'MOVE',label:'Move',description:'Test contract',offer:'move',program:'move',target:'id',undo:'allow'},{kind:'END',label:'End',description:'Test contract',offer:'end',program:'end',target:'none',undo:'lock'}],offers:{move:move.offer,end:()=>({enabled:true,costs:[],targets:[],randomness:'none'})},validate:s=>board.validate(s.board)&&phase.validate(s.phase),project:(s,id)=>({board:board.project(s.board,id),phase:s.phase,balance:s.balances[id]}),terminal:s=>s.phase.kind==='ended',authorizeAction:({state,actorId})=>state.phase.active===actorId,allowUndo:()=>true,resources:{key:'balances',rules:r},randomIndex:()=>0});
  }};
  // This metadata is only in the test process, not the product catalog.
  const service=createRoomService({catalog:{schemaVersion:1,games:[{id:release.gameId,title:'Board contract',description:'Unit tests only',status:'available',modes:[{id:'multiplayer',label:'Multiplayer',availability:'available',minPlayers:2,maxPlayers:2}]}]},policies:[{gameId:release.gameId,modeId:'multiplayer',settings:[]}],releases:[release]});
  const server=createPreviewServer({roomService:service});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const baseUrl=new URL('http://127.0.0.1:'+server.address().port+'/api/'),a=createRoomClient({baseUrl}),b=createRoomClient({baseUrl});const host=await a.create({gameId:release.gameId,modeId:'multiplayer',capacity:2,displayName:'Host',settings:{}}),guest=await b.join({roomId:host.receipt.roomId,inviteSecret:host.inviteSecret,displayName:'Guest'});
  const auth=x=>({roomId:x.receipt.roomId,seatToken:x.seatToken});await a.start(auth(host));let n=0;const read=(client,seat)=>client.game({...auth(seat),afterRevision:0});const send=async(client,seat,kind,payload={})=>client.command({...auth(seat),command:{kind,payload,expectedRevision:(await read(client,seat)).view.revision,commandId:'board-http-'+(++n)}});
  assert.equal((await send(b,guest,'MOVE',{targetId:'far'})).receipt.code,'NOT_AUTHORIZED');assert.equal((await send(a,host,'MOVE',{targetId:'rough'})).receipt.status,'committed');
  let other=(await read(b,guest)).view.state;assert.equal(other.world.board.pieces.find(p=>p.id==='unit-0').tileId,'rough');assert.equal(other.world.balance.ap,3);assert.doesNotMatch(JSON.stringify(other),/piece-secret/);
  assert.equal((await send(a,host,'UNDO')).receipt.status,'committed');assert.equal((await read(b,guest)).view.state.world.board.pieces.find(p=>p.id==='unit-0').tileId,'start');assert.equal((await send(a,host,'MOVE',{targetId:'near'})).receipt.status,'committed');assert.equal((await send(a,host,'END')).receipt.status,'committed');assert.equal((await send(a,host,'UNDO')).receipt.code,'NOT_AUTHORIZED');
  assert.equal((await send(b,guest,'MOVE',{targetId:'far'})).receipt.status,'committed');assert.equal((await send(b,guest,'END')).receipt.status,'committed');const x=await read(a,host),y=await read(b,guest);assert.equal(x.view.state.terminal,true);assert.equal(y.view.state.terminal,true);assert.equal(x.view.revision,y.view.revision);assert.deepEqual(x.view.state.world.board,y.view.state.world.board);assert.ok(x.events.some(e=>e.kind==='PIECE_MOVED'&&e.payload.to==='far'));
});
