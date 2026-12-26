import test from 'node:test';
import assert from 'node:assert/strict';
import {dotwRelease} from '../packages/games/dotw/company-release.node.js';
import {createBoardMotion} from '../src/runtime/board-motion.js';
import {reduceProjectedBoard} from '../src/runtime/game-view.js';
import {dotwEventDuration,dotwEventLabel,dotwEventNotice} from '../src/games/dotw/0.1.0/view-bindings.js';

const ids=['a','b'];
/** Plays real turns and keeps each public event with the board shown before it. */
function playMachine({hard,seed,turns}){
  let x=seed;const e=dotwRelease.createEngine({members:ids.map(id=>({id,displayName:id})),settings:{hardMachineCards:hard},randomIndex:({upperBound})=>(x=(x*48271)%2147483647)%upperBound});
  let n=0,seen=0,shown=null;const steps=[];
  const send=(a,kind,payload={})=>{
    if(!shown&&e.view('a').state.world.board)shown=structuredClone(e.view('a').state);
    assert.equal(e.dispatch(a,{actorId:a,kind,payload,expectedRevision:e.view(a).revision,commandId:'m-'+(++n)}).status,'committed',kind);
    const history=e.history('a');for(const event of history.slice(seen))if(shown){const before=structuredClone(shown.world.board);shown=reduceProjectedBoard(shown,structuredClone(event));steps.push({event,before,after:structuredClone(shown.world.board)});}
    seen=history.length;
  };
  send('a','SELECT_FACTION',{targetId:'burren'});send('b','SELECT_FACTION',{targetId:'guszper'});send('a','START_SETUP');
  for(const a of ids)send(a,'PLACE_INITIAL_CAMP',{targetId:e.view(a).state.legalActions.find(l=>l.kind==='PLACE_INITIAL_CAMP').targets[0].id});
  for(const a of ids)send(a,'VOTE_INITIAL_PLAYER',{targetId:'a'});
  for(let i=0;i<turns*6&&!e.view('a').state.terminal;i++){
    const p=e.view('a').state.pendingChoice;if(p){const own=e.view(p.ownerId).state.pendingChoice;send(p.ownerId,'ANSWER_CHOICE',{choiceId:own.choiceId,optionId:(own.options.find(o=>o.id==='skip')??own.options[0]).id});continue;}
    const actor=ids.find(a=>e.view(a).state.legalActions.some(l=>l.enabled&&['SELECT_CARD','END_ACTIONS','SKIP_REVEAL'].includes(l.kind))),offer=e.view(actor).state.legalActions.find(l=>l.enabled&&['SELECT_CARD','END_ACTIONS','SKIP_REVEAL'].includes(l.kind));
    send(actor,offer.kind,offer.kind==='SELECT_CARD'?{targetId:offer.targets[0].id}:{});
  }
  return {steps,final:e.view('a').state,shown};
}

const runs=[{hard:0,seed:11,turns:9},{hard:7,seed:5,turns:9},{hard:7,seed:77,turns:9}].map(playMachine),steps=runs.flatMap(r=>r.steps);
const of=(kind,ok=()=>true)=>steps.filter(s=>s.event.kind===kind&&ok(s.event.payload));
const planOf=s=>createBoardMotion().plan({pieces:s.after.pieces,edgeMarkers:s.after.edgeMarkers},s.event,500)?.items??[];

test('replaying the Machine events one by one ends on the board the authority reports',()=>{
  for(const {final,shown} of runs){
    const flat=b=>({cells:b.tiles.map(t=>[t.id,t.counters]),pieces:b.pieces.map(p=>[p.id,p.tileId]).sort(),edges:b.edgeMarkers.map(m=>[m.id,m.from,m.to]).sort()});
    assert.deepEqual(flat(shown.world.board),flat(final.world.board));
  }
});

test('every spread pollution names the furnace it left, one token per event',()=>{
  const spread=of('CELL_COUNTER_CHANGED',p=>p.counterId==='pollution'&&p.after>p.before);assert.ok(spread.length>10);
  for(const s of spread){
    const {from,tileId,before,after}=s.event.payload;assert.equal(after,before+1);assert.equal(s.before.pieces.find(p=>p.definitionId==='furnace').tileId,from);
    assert.deepEqual(planOf(s),[{type:'send',tileId,resource:'pollution',from}]);
    const a=s.before.tiles.find(t=>t.id===from),b=s.before.tiles.find(t=>t.id===tileId),x=b.x-a.x,y=b.y-a.y;assert.ok(x===0||y===0||x+y===0,'straight line');
  }
  const track=of('DOTW_TOXIC_CHANGED');assert.ok(track.length);for(const s of track)assert.equal(planOf(s)[0].type,s.event.payload.from?'track':'beat');
});

test('pursuing mechs travel to the leader, and the two engines slide in one step',()=>{
  const pursuit=of('CELL_COUNTER_CHANGED',p=>p.counterId==='mech'&&p.to);assert.ok(pursuit.length);
  for(const s of pursuit){assert.equal(s.event.payload.after,s.event.payload.before-1);assert.ok(s.before.pieces.some(p=>p.definitionId==='organizer'&&p.tileId===s.event.payload.to));assert.deepEqual(planOf(s),[{type:'leave',tileId:s.event.payload.tileId,resource:'mech',to:s.event.payload.to}]);}
  const beats=of('DOTW_ENGINE_BEAT');assert.ok(beats.length>1);
  for(const s of beats){
    const motion=createBoardMotion(),stage={},board=b=>({pieces:b.pieces,edgeMarkers:b.edgeMarkers});motion.play(stage,board(s.before));
    const items=motion.plan(board(s.after),s.event).items,slides=items.filter(i=>i.type==='slide');assert.equal(slides.length,2);assert.equal(items.filter(i=>i.type==='pop').length,2);
    for(const i of slides){const old=s.before.edgeMarkers.find(m=>'edge-'+m.id===i.node);assert.deepEqual([i.from.from,i.from.to],[old.from,old.to]);}
  }
});

test('cards are announced long enough to read, and labels say what moved',()=>{
  for(const id of ['machine','factory']){const seen=of('DECK_CARD_REVEALED',p=>p.sequenceId===id);assert.ok(seen.length,id);assert.equal(dotwEventNotice(seen[0].event).card,id);assert.ok(dotwEventDuration(seen[0].event)>=2000);}
  assert.ok(of('DECK_CARD_REVEALED',p=>p.sequenceId==='machine-child').length,'hard reboot draws one more');
  assert.equal(dotwEventNotice({kind:'DECK_CARD_REVEALED',payload:{sequenceId:'other'}}),null);assert.equal(dotwEventNotice({kind:'DOTW_TOXIC_TRIGGERED',payload:{furnace:'x'}}).tone,'danger');
  assert.equal(dotwEventLabel({kind:'CELL_COUNTER_CHANGED',payload:{tileId:'t',counterId:'pollution',before:0,after:1,from:'core'}}),'Ô nhiễm phát tán từ lò nung');
  assert.equal(dotwEventLabel({kind:'CELL_COUNTER_CHANGED',payload:{tileId:'t',counterId:'mech',before:0,after:2}}),'Thêm 2 cơ giáp');
  assert.equal(dotwEventLabel({kind:'DOTW_TOXIC_CHANGED',payload:{before:2,after:3}}),'Thang độc tố: 2 → 3');
  assert.equal(dotwEventLabel({kind:'PIECE_PLACED',payload:{definitionId:'camp'}}),'Đặt quân');
  for(const {event} of steps){const ms=dotwEventDuration(event);assert.ok(Number.isSafeInteger(ms)&&ms>0&&ms<=30000,event.kind);}
});
