import test from 'node:test';
import assert from 'node:assert/strict';
import {compileTopology,createEdgeMarkerRules,createDomainEffects,compilePrograms,createProgramGame} from '../packages/rule-engine/index.js';
import {reduceProjectedBoard} from '../src/runtime/game-view.js';

const topology=compileTopology({schemaVersion:1,id:'links',version:'1.0.0',tiles:[{id:'a',label:'A',terrainId:'ground',x:0,y:0},{id:'b',label:'B',terrainId:'ground',x:1,y:0},{id:'c',label:'C',terrainId:'ground',x:0,y:1}],edges:[{id:'ab',from:'a',to:'b',bidirectional:true,kind:'adjacent',cost:1},{id:'ac',from:'a',to:'c',bidirectional:true,kind:'adjacent',cost:1}]});
const rules=createEdgeMarkerRules({topology,definitions:[{id:'barrier',slot:'structure',visibility:'public'},{id:'passage',slot:'structure',visibility:'public'},{id:'vehicle',slot:'unit',visibility:'public'},{id:'private',slot:'secret',visibility:'owner'}]});
const marker=(id,definitionId='barrier',edgeId='ab',ownerId='a')=>({id,definitionId,edgeId,ownerId,data:{internal:'private-sample'}});
test('generic edge markers enforce topology and unique per-link slots without mutating old state',()=>{
  const original=rules.initial([marker('m')]),next=rules.upsert(original,marker('v','vehicle'));
  assert.equal(original.length,1);assert.equal(next.length,2);
  assert.throws(()=>rules.upsert(next,marker('duplicate')),{code:'INVALID_EDGE_MARKER_STATE'});
  assert.throws(()=>rules.upsert(next,marker('unknown','barrier','bad')),{code:'INVALID_EDGE_MARKER_STATE'});
  assert.throws(()=>rules.remove(next,'missing'),{code:'UNKNOWN_EDGE_MARKER'});
  const opened=rules.upsert(next,marker('m','passage'));assert.equal(opened.find(m=>m.id==='m').definitionId,'passage');assert.equal(original[0].definitionId,'barrier');
  assert.equal(rules.remove(opened,'m').length,1);
});
test('configured movement policy observes link changes, projection removes hidden markers and raw data',()=>{
  const s=rules.initial([marker('m'),marker('secret','private')]),filter=state=>rules.traversal(state,({markers})=>!markers.some(m=>m.definitionId==='barrier'));
  assert.equal(topology.path('a','b',{canTraverse:filter(s)}),null);
  const open=rules.upsert(s,marker('m','passage'));
  assert.equal(topology.path('b','a',{canTraverse:filter(open)}).cost,1);
  assert.equal(topology.path('a','b',{canTraverse:filter(s)}),null);
  const p=rules.project(open,'b',{presentMarker:m=>({assetId:m.definitionId==='passage'?'wall-gap':'token'})});
  assert.deepEqual(p.map(m=>m.id),['m']);assert.equal(p[0].from,'a');assert.equal(p[0].to,'b');assert.doesNotMatch(JSON.stringify(p),/private-sample/);
  assert.equal(rules.project(open,'a').length,2);
  const secret=marker('secret','private');assert.equal(rules.projectChange({before:secret},'b'),null);assert.deepEqual(rules.projectChange({before:secret},'a'),{operation:'remove',markerId:'secret'});
  assert.deepEqual(rules.projectChange({before:marker('m'),after:marker('m','private')},'b'),{operation:'remove',markerId:'m'});
  assert.throws(()=>rules.project(open,'b',{presentMarker:m=>({data:m.data})}),{code:'INVALID_EDGE_MARKER_PROJECTION'});
});
test('program edge changes, rendered public delta, undo and invalid subsequent effect rollback',()=>{
  const emitted=[];
  const effects=createDomainEffects({edgeMarkers:{key:'markers',rules},present:({kind,payload,state})=>{
    if(kind!=='EDGE_MARKER_CHANGED')return [];
    const safe=rules.projectChange(payload,'public',{presentMarker:m=>({assetId:m.definitionId==='passage'?'wall-gap':'wall'})});
    if(!safe)return [];emitted.push(safe);
    return [{audience:{type:'public'},payload:safe}];
  }});
  const apply=(handler,args)=>({op:'apply',handler,args});
  const programs=compilePrograms({schemaVersion:1,id:'edge-contract',version:'1.0.0',programs:{open:[apply('edge-marker-upsert',{marker:marker('m','passage')})],remove:[apply('edge-marker-remove',{markerId:'m'})],bad:[apply('edge-marker-upsert',{marker:marker('m','passage')}),apply('edge-marker-upsert',{marker:marker('conflict')})]}},{effects});
  const actions=['OPEN','REMOVE','BAD'].map(kind=>({kind,label:kind,description:'Test',program:kind.toLowerCase(),offer:'offer',target:'none',undo:'allow'}));
  const engine=createProgramGame({actors:['a','b'],initialState:{markers:rules.initial([marker('m')])},programs,actions,offers:{offer:()=>({enabled:true,costs:[],targets:[]})},validate:s=>rules.validate(s.markers),project:(s,id)=>({board:{tiles:topology.tiles(),pieces:[],edgeMarkers:rules.project(s.markers,id)}}),terminal:()=>false,authorizeAction:({actorId})=>actorId==='a',allowUndo:()=>true,randomIndex:()=>0});
  let n=0;const send=kind=>engine.dispatch('a',{kind,payload:{},actorId:'a',commandId:'marker-'+(++n),expectedRevision:engine.view('a').revision});
  const initial=structuredClone(engine.view('b').state);
  assert.equal(send('OPEN').status,'committed');
  assert.equal(engine.view('b').state.world.board.edgeMarkers[0].definitionId,'passage');
  const rendered=reduceProjectedBoard(initial,{kind:'EDGE_MARKER_CHANGED',payload:emitted.at(-1)});
  assert.equal(rendered.world.board.edgeMarkers[0].assetId,'wall-gap');
  assert.doesNotMatch(JSON.stringify(emitted.at(-1)),/private-sample/);
  assert.equal(send('UNDO').status,'committed');
  assert.equal(engine.view('b').state.world.board.edgeMarkers[0].definitionId,'barrier');
  const checkpoint=engine.checkpoint();assert.equal(send('BAD').code,'INVALID_EDGE_MARKER_STATE');assert.deepEqual(engine.checkpoint(),checkpoint);
  assert.equal(send('REMOVE').status,'committed');assert.equal(engine.view('b').state.world.board.edgeMarkers.length,0);
});
