import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {dotwSoloRelease} from '../packages/games/dotw/company-release.node.js';
import {createReferenceRandomIndex} from '../packages/engine/reference-rng.node.js';
import {describeDotw} from '../src/games/dotw/0.1.0/entry.js';
import {dotwHistory} from '../src/games/dotw/0.1.0/history.js';
import {createDotwViewBindings} from '../src/games/dotw/0.1.0/view-bindings.js';
import {createProductRoomService} from '../server/game-releases.mjs';
import {createRoomHost} from '../src/hub/room-host.js';
import {createHostedRooms} from '../src/hub/hosted-rooms.js';

const base=new URL('../src/games/dotw/0.1.0/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,base),'utf8'));
const bindings=createDotwViewBindings(await read('asset-pack.json'),base,describeDotw,await read('card-art-pack.json'),(await read('rule-concepts.json')).cards);
const me='seat-1',[A,B]=[me+'-1',me+'-2'];
// Everything the page says itself. The text of a card is the text of the card: it stays.
const said=x=>{const out=[],walk=(v,k)=>{if(typeof v==='string'){if(!/id$|kind|definition/i.test(k??''))out.push(v);}else if(Array.isArray(v)){if(v.length&&v.every(r=>typeof r?.text==='string'))out.push(v.map(r=>r.text).join(''));else v.forEach(y=>walk(y,k));}else if(v&&typeof v==='object')for(const [n,y] of Object.entries(v))if(!['cards','cardFace','revealedCard','ongoing','machineLibrary','previewCards','options','nextMachineCard','resolvingCards','skills'].includes(n))walk(y,n);};walk(x);return out;};
const foreign=/[Vv]òng(?! sáng)|[Cc]ả nhóm|phòng này|[Cc]hủ phòng|người đi đầu|Người chơi đầu tiên|[Cc]hờ (?:người|phe)|tất cả đã chốt|\bundefined\b|\bnull\b|\[object/;
const clean=(v,where)=>{for(const s of said({...v,parallelPlacement:undefined}))assert.doesNotMatch(s,foreign,where+': '+s);};
function open({edition='standard',seed='3',split='1-2'}={}){
  const e=dotwSoloRelease.createEngine({members:[{id:me,displayName:'x'}],settings:{hardMachineCards:2},edition,randomIndex:createReferenceRandomIndex(seed.repeat(64))});let n=0;
  const state=()=>e.view(me).state,view=()=>bindings.describe(state(),me),offer=k=>state().legalActions.find(a=>a.enabled&&a.kind===k);
  const send=(kind,payload={})=>{const r=e.dispatch(me,{actorId:me,commandId:'v'+(++n),expectedRevision:e.view(me).revision,kind,payload});assert.equal(r.status,'committed',kind);};
  const first=k=>send(k,{targetId:offer(k).targets[0].id});
  return {e,state,view,offer,send,first,start(){first('SELECT_FACTION');first('SELECT_FACTION');send('START_SETUP');if(split){send('DEAL_SOLO_HAND',{targetId:split});first('PLACE_INITIAL_CAMP');first('PLACE_INITIAL_CAMP');}return this;}};
}
test('solo view before the first turn: the blind split, then one camp for each faction',()=>{
  const g=open({split:null}).start();let v=g.view();const [a,b]=v.roster.map(r=>r.name);
  assert.equal(v.phase,'Rút tay bài đầu');assert.equal(v.parallelPlacement.stage,'hand');assert.deepEqual(v.parallelPlacement.deal.options.map(o=>o.id),g.offer('DEAL_SOLO_HAND').targets.map(t=>t.id));
  assert.equal(v.parallelPlacement.deal.options[1].label,a+': 1 lá · '+b+': 2 lá');clean(v,'hand');
  g.send('DEAL_SOLO_HAND',{targetId:'1-2'});assert.deepEqual([g.state().world.cards['p1-hand'].count,g.state().world.cards['p2-hand'].count],[1,2],'the first number is the first faction');
  v=g.view();assert.equal(v.phase,'Đặt trại khởi đầu');assert.equal(v.parallelPlacement.campPrompt,'Đặt trại khởi đầu cho '+a+' (1/2).');g.first('PLACE_INITIAL_CAMP');assert.equal(g.view().parallelPlacement.campPrompt,'Đặt trại khởi đầu cho '+b+' (2/2).');clean(g.view(),'camp');
});
test('solo shared hand: both factions in one list, a hidden deck top only where the hand has none',()=>{
  let g=open().start(),v=g.view();assert.equal(v.hand.actionKind,'SELECT_CARD');assert.equal(v.hand.label,'Tay bài chung (3)');assert.deepEqual([...new Set(v.hand.cards.map(c=>c.section))],v.roster.map(r=>r.name));
  assert.deepEqual(v.hand.cards.map(c=>c.id).sort(),g.offer('SELECT_CARD').targets.map(t=>t.id).sort());for(const r of v.roster)assert.equal(r.library.tabs[0].label,'Tay bài chung');
  assert.match(v.handPrompt,/Tay bài chung/);assert.equal(v.round,'Lượt 1');clean(v,'collect');
  g=open({split:'0-3'}).start();v=g.view();const top=v.hand.cards.find(c=>c.id==='deck-top-0');assert.ok(top);assert.equal(top.section,v.roster[0].name);assert.equal(top.cardFace,undefined);
  g.send('SELECT_CARD',{targetId:'deck-top-0'});assert.equal(g.state().solo.viewerId,A);
});
for(const edition of ['standard','critter-moon'])test('solo play in the view: turns and factions, never rounds or other people, and a true replay: '+edition,()=>{
  const g=open({edition,seed:edition==='standard'?'5':'8'}).start();let r=17,last=0,back=0;const pick=l=>{r=(r*48271)%2147483647;return l[r%l.length];};
  clean(g.view().help,'help');assert.ok(!g.view().help.rules.groups.some(x=>x.ids.some(id=>/THU_TU_LUOT|NGUOI_CHOI_DAU_TIEN/.test(id))));
  for(let i=0;i<260&&!g.state().terminal;i++){
    const s=g.state(),v=g.view(),before=structuredClone(s);clean(v,'step '+i+' '+s.world.phase?.phaseId);
    assert.ok(v.roster.every(x=>!x.firstPlayerAssetId));assert.ok(s.solo.actors.includes(s.solo.viewerId));if(s.pendingChoice)assert.equal(s.pendingChoice.ownerId,s.solo.viewerId);
    const revision=g.e.view(me).revision;
    if(s.pendingChoice)g.send('ANSWER_CHOICE',{choiceId:s.pendingChoice.choiceId,optionId:pick(s.pendingChoice.options).id});
    else{const acts=s.legalActions.filter(a=>a.enabled&&!['END_ACTIONS','CLEAR_FACTION'].includes(a.kind)),a=i%4&&acts.length?pick(acts):s.legalActions.find(a=>a.enabled&&a.kind==='END_ACTIONS')??pick(acts);g.send(a.kind,a.targets?.length?{targetId:pick(a.targets).id}:{});}
    // While the events replay, the table never loses what stays on it.
    let shown=before;for(const e of g.e.history(me).filter(e=>e.id.startsWith(revision+1+':'))){shown=bindings.sessionOptions.reducePresentation(shown,e,g.state())??shown;clean(bindings.describe(shown,me),'replay '+e.kind);}
    if(shown.world.extra.dotwDigitalFlow&&!g.state().terminal){const want=g.state().world.extra.dotwDigitalFlow;assert.deepEqual(shown.world.extra.dotwDigitalFlow.revealedCards.map(x=>x.actorId+x.card.label).sort(),want.revealedCards.map(x=>x.actorId+x.card.label).sort(),'step '+i);assert.deepEqual((shown.world.extra.dotwDigitalFlow.passives??[]).map(p=>p.id).sort(),(want.passives??[]).map(p=>p.id).sort(),'step '+i);}
    if(!back&&i>20&&g.state().canUndo){g.send('UNDO',{});back=1;}
    last=i;
  }
  assert.ok(last>40&&back);const h=dotwHistory(g.e.history(me).map(e=>({...e,revision:e.revision??+e.id.split(':')[0]})),g.state(),{roster:g.view().roster});assert.equal(h.roundName,'Lượt');assert.ok(h.entries.some(x=>/^Lượt 1 · /.test(x.group)));assert.ok(h.entries.some(x=>/^Rút tay bài đầu: .+ 1 lá, .+ 2 lá$/.test(x.text)));
  // One person plays both factions, so nobody ever takes back a step of somebody else.
  assert.ok(h.entries.some(x=>/ quay lại bước trước$/.test(x.text)));assert.ok(!h.entries.some(x=>/quay lại bước của/.test(x.text)));
  for(const x of h.entries)assert.doesNotMatch(x.group+' '+x.text,/[Vv]òng|Cả nhóm|undefined/);
  if(g.state().terminal){const end=g.view().ending;assert.match(end.summary,/^Ván kết thúc ở lượt \d+\.$/);assert.equal(end.rows.length,2);clean(end,'ending');}
});
test('a solo game runs without any connection, survives a reload and starts again',async()=>{
  const saved=new Map(),store={get:async id=>structuredClone(saved.get(id)),put:async r=>{saved.set(r.roomId,structuredClone(r));},delete:async id=>{saved.delete(id);}},data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},seats=new Map();
  const openLink=()=>assert.fail('a solo game must not open a connection');
  const page=()=>createHostedRooms({relay:'ws://127.0.0.1:9',storage,seatOf:id=>seats.get(id)??null,openLink,startWorker(){const w={postMessage:t=>ready.then(h=>t==='nudge'?h.nudge():h.receive(t)),terminate(){}},ready=createProductRoomService({presence:'connections'}).then(service=>createRoomHost({service,store,relay:'ws://127.0.0.1:9',newKey:()=>'k'.repeat(43),openLink,local:text=>queueMicrotask(()=>w.onmessage({data:text}))}));return w;}});
  let rooms=page();const made=await rooms.create({gameId:'dotw',modeId:'solo',capacity:1,displayName:'Bạn',settings:{hardMachineCards:1}}),roomId=made.receipt.roomId,auth={roomId,seatToken:made.seatToken};seats.set(roomId,made.seatToken);
  await rooms.start(auth);const game=async()=>(await rooms.game(auth)).view,go=async(kind,payload={})=>{const v=await game();const r=await rooms.command({...auth,command:{commandId:kind+v.revision,expectedRevision:v.revision,kind,payload}});assert.equal(r.receipt.status,'committed',kind);};
  for(let i=0;i<2;i++)await go('SELECT_FACTION',{targetId:(await game()).state.legalActions.find(a=>a.kind==='SELECT_FACTION').targets[0].id});await go('START_SETUP');await go('DEAL_SOLO_HAND',{targetId:'2-1'});
  const before=await game();rooms=page();assert.deepEqual(await game(),before,'the save is read from this browser');await go('PLACE_INITIAL_CAMP',{targetId:before.state.legalActions.find(a=>a.kind==='PLACE_INITIAL_CAMP').targets[0].id});
});
