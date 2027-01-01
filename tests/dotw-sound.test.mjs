// Sounds and music: what is heard for which event, how tense the tune gets, and the settings.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSound} from '../src/runtime/sound.js';
import {dotwEventSounds,dotwSound,dotwTension} from '../src/games/dotw/0.1.0/sounds.js';
import {createDotwViewBindings} from '../src/games/dotw/0.1.0/view-bindings.js';
import {outputs} from '../scripts/build.mjs';

const heard=(kind,payload,seats=['a'])=>dotwEventSounds({kind,payload},seats).map(x=>x[0]);
const param=()=>({value:0,calls:[],setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(v){this.value=v;this.calls.push(v);}});
class Ctx{
  static all=[];constructor(){this.state='suspended';this.currentTime=0;this.sampleRate=100;this.destination={};this.started=0;this.gains=[];Ctx.all.push(this);}
  resume(){this.state='running';return Promise.resolve();}close(){this.state='closed';return Promise.resolve();}
  node(){const self=this;return {gain:param(),frequency:param(),Q:param(),threshold:param(),ratio:param(),connect:n=>n,start(){self.started++;},stop(){}};}
  createGain(){const n=this.node();this.gains.push(n);return n;}createOscillator(){return this.node();}createBufferSource(){return this.node();}createBiquadFilter(){return this.node();}createConvolver(){return this.node();}createDynamicsCompressor(){return this.node();}
  createBuffer(c,n){return {getChannelData:()=>new Float32Array(Math.min(n,64)),copyToChannel(){}};}
}
function setup({stored=null,bank={tap:{draw:k=>k.t(0,1,1,.1,.1)},turn:{away:true,draw:k=>k.t(0,1,1,.1,.1)},fall:{duck:2,hush:{heal:3},draw:k=>k.t(0,1,1,.1,.1)},heal:{draw:k=>k.t(0,1,1,.1,.1)}}}={}){
  const on={},kept={v:stored},time={t:0},doc={visibilityState:'visible',addEventListener:(k,f)=>{on[k]=f;},removeEventListener:k=>{delete on[k];}};
  const s=createSound({bank,storage:{getItem:()=>kept.v,setItem:(k,v)=>{kept.v=v;}},Context:Ctx,Offline:null,doc,now:()=>time.t,later(){}});
  return {s,on,kept,time,doc,press:()=>on.pointerup()};
}

test('all 20 chosen sounds and the three layers of the tune exist, and every event names a real sound',()=>{
  assert.deepEqual(Object.keys(dotwSound.bank).sort(),['tap','card','step','dice','turn','support','clean','camp','heal','rewild','mcard','toxic','mech','wall','factory','hurt','disaster','fall','win','lose'].sort());
  assert.equal(dotwSound.music.layers.length,3);assert.equal(dotwSound.music.mixes.length,3);
  const counter=(counterId,before,after,extra={})=>['CELL_COUNTER_CHANGED',{counterId,before,after,...extra}],account=(resourceId,before,after)=>['RESOURCE_CHANGED',{resourceId,before,after}];
  const rows=[[['SELECTION_REVEALED',{}],'card'],[['DECK_CARD_REVEALED',{}],'mcard'],[['PHASE_ENTERED',{phaseId:'act',actorId:'a'}],'turn'],[['PHASE_ENTERED',{phaseId:'act',actorId:'b'}],null],[['PHASE_ENTERED',{phaseId:'reveal',actorId:'a'}],null],
    [['PIECE_MOVED',{path:['x','y']}],'step'],[['PIECE_RELOCATED',{definitionId:'leader'}],'step'],[['PIECE_RELOCATED',{definitionId:'furnace'}],null],[['RANDOM_RESOLVED',{damage:0,displayFace:'f'}],'dice'],[['RANDOM_RESOLVED',{}],null],
    [account('support',0,1),'support'],[account('support',3,0),null],[account('damage',0,1),'hurt'],[account('damage',2,1),'heal'],[account('ap',4,3),null],
    [counter('pollution',0,1),'toxic'],[counter('pollution',1,0),'clean'],[counter('pollution',1,0,{to:'toxic'}),null],[counter('mech',0,1),'mech'],[counter('mech',1,0),null],
    [['PIECE_PLACED',{definitionId:'camp'}],'camp'],[['PIECE_PLACED',{definitionId:'factory'}],'factory'],[['PIECE_PLACED',{definitionId:'organizer'}],null],[['PIECE_PLACED',{definitionId:'rewild'}],'rewild'],[['PIECE_REMOVED',{pieceId:'x'}],null],
    [['EDGE_MARKER_CHANGED',{operation:'upsert',marker:{assetId:'wall'}}],'wall'],[['EDGE_MARKER_CHANGED',{operation:'upsert',marker:{assetId:'breach-3'}}],null],[['DOTW_TOXIC_TRIGGERED',{}],'disaster'],[['CARD_MOVED',{displayDestination:'fallen'}],'fall'],[['CARD_MOVED',{}],null],
    [['GAME_ENDED',{outcome:'all-in-core'}],'win'],[['GAME_ENDED',{outcome:'supply-shortage'}],'lose'],[['UNKNOWN',{}],null]];
  for(const [[kind,payload],want] of rows)assert.deepEqual(heard(kind,payload),want?[want]:[],kind+JSON.stringify(payload));
  for(const [[kind,payload]] of rows)for(const id of heard(kind,payload))assert.ok(dotwSound.bank[id],id);
  assert.deepEqual(dotwEventSounds({kind:'PIECE_MOVED',payload:{path:['x','y','z']}}),[['step',{tiles:2}]]);assert.deepEqual(dotwEventSounds(undefined),[]);
});
test('the tune follows the table: calm, near a limit, one card from losing, silent at the end',()=>{
  const view=(counters,cards=[])=>({stage:{counters,preview:{cards}}}),calm=view([{id:'mech',value:10,max:20},{id:'toxic',value:6,max:6}]),near=view([{id:'mech',value:16,max:20}]);
  assert.equal(dotwTension(calm,{}),0);assert.equal(dotwTension(near,{}),1);
  assert.equal(dotwTension(view([],[{left:true,now:{lethal:true}}]),{}),2);assert.equal(dotwTension(view([],[{left:false,now:{lethal:true}},{left:true,now:{}}]),{}),0);
  assert.equal(dotwTension(view([],[{left:false,now:{lethal:true}}]),{}),2,'an empty pile is shuffled again');
  assert.equal(dotwTension(near,{terminal:true}),null);assert.equal(dotwTension(null,{}),0);
});
test('sound waits for the first press, keeps its settings and obeys mute',()=>{
  const {s,kept,time,press}=setup();assert.deepEqual(s.settings(),{music:40,effects:70,muted:false},'on by default');
  assert.equal(s.play('tap'),false);press();assert.equal(s.play('tap'),true);assert.equal(s.play('tap'),false,'not twice at once');time.t=200;assert.equal(s.play('tap'),true);assert.equal(s.play('nothing'),false);
  s.change({muted:true});time.t=400;assert.equal(s.play('tap'),false);assert.equal(JSON.parse(kept.v).muted,true);
  s.change({music:500,effects:'x',muted:false});assert.deepEqual(s.settings(),{music:100,effects:70,muted:false});
  assert.deepEqual(setup({stored:kept.v}).s.settings(),{music:100,effects:70,muted:false});assert.deepEqual(setup({stored:'{broken'}).s.settings(),{music:40,effects:70,muted:false});
});
test('a hidden page only calls the player back, and a fall silences the healing that follows it',()=>{
  const {s,on,doc,time,press}=setup();press();assert.equal(s.play('fall'),true);time.t=1000;assert.equal(s.play('heal'),false);time.t=3100;assert.equal(s.play('heal'),true);
  doc.visibilityState='hidden';time.t=9000;assert.equal(s.play('tap'),false);assert.equal(s.play('turn'),true);
  const ctx=Ctx.all.at(-1);s.dispose();assert.equal(ctx.state,'closed');assert.deepEqual(Object.keys(on),[]);assert.equal(s.play('turn'),false);
});
test('a browser without sound gets a game without sound, and the release carries both files',()=>{
  assert.equal(createSound({Context:undefined}),null);
  for(const f of ['runtime/sound.js','games/dotw/0.1.0/sounds.js'])assert.ok(outputs.includes(f),f);assert.equal(typeof createDotwViewBindings,'function');
});
