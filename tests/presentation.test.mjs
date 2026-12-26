import test from 'node:test';
import assert from 'node:assert/strict';
import { createEventPresentation, defaultEventDuration } from '../src/runtime/presentation.js';
const clock=()=>{let next=0;const jobs=new Map();return {schedule:(fn,ms)=>{const id=++next;jobs.set(id,{fn,ms});return id;},cancel:id=>jobs.delete(id),peek:()=>jobs.values().next().value,step:()=>{const x=jobs.entries().next().value;if(!x)return false;jobs.delete(x[0]);x[1].fn();return true;},count:()=>jobs.size};};
const event=(revision,index,kind='PIECE_MOVED',payload={})=>({id:revision+':'+index,revision,kind,payload});
const read=(revision,value,events=[])=>({view:{revision,state:{value}},events});

test('presentation establishes initial cursor silently, orders events, advances display only, blocks until drained',()=>{
  const c=clock(),seen=[],snapshots=[],p=createEventPresentation({schedule:c.schedule,cancel:c.cancel,onEvent:e=>seen.push(e.id),onChange:s=>snapshots.push(s),reduce:(state,e)=>({value:state.value+e.payload.delta})});
  p.ingest(read(2,10,[event(1,0),event(2,0)]));assert.equal(p.cursor,2);assert.equal(p.canInteract,true);assert.deepEqual(seen,[]);
  p.requireRevision(3);assert.equal(p.canInteract,false);p.ingest(read(3,13,[event(3,2,'RESOURCE_CHANGED',{delta:2}),event(3,0,'PIECE_MOVED',{delta:1})]));assert.equal(p.snapshot().authoritative.state.value,13);assert.equal(p.snapshot().display.state.value,11);assert.equal(p.canInteract,false);assert.deepEqual(seen,['3:0']);assert.equal(c.peek().ms,defaultEventDuration(event(3,0)));
  // Late-arriving newer events are appended, not allowed to interrupt current animation.
  p.ingest(read(4,17,[event(3,2,'RESOURCE_CHANGED',{delta:2}),event(4,0,'RANDOM_RESOLVED',{delta:4})]));assert.equal(p.cursor,4);assert.equal(p.snapshot().queued,2);assert.equal(p.snapshot().display.state.value,11);
  c.step();assert.deepEqual(seen,['3:0','3:2']);assert.equal(p.snapshot().display.state.value,13);c.step();assert.equal(p.snapshot().display.state.value,17);assert.equal(c.peek().ms,900);assert.equal(p.canInteract,false);c.step();assert.equal(p.canInteract,true);assert.equal(p.snapshot().display.revision,4);assert.equal(p.snapshot().display.state.value,17);assert.deepEqual(seen,['3:0','3:2','4:0']);
  assert.equal(p.ingest(read(3,99,[])),false);assert.equal(p.ingest(read(4,99,[])),false);assert.equal(p.snapshot().authoritative.state.value,17);assert.ok(snapshots.some(s=>s.busy&&s.currentEvent?.kind==='RANDOM_RESOLVED'));
});

test('empty private-event gap reconciles, invalid reads reject without changing cursor, required revision remains a separate gate',()=>{
  const c=clock(),p=createEventPresentation({schedule:c.schedule,cancel:c.cancel});p.ingest(read(0,0));p.requireRevision(4);p.ingest(read(3,3));assert.equal(p.snapshot().display.state.value,3);assert.equal(p.canInteract,false);assert.throws(()=>p.ingest(read(4,4,[event(5,0)])),/Invalid authority event batch/);assert.equal(p.cursor,3);assert.throws(()=>p.ingest(read(4,4,[event(4,1),event(4,1)])),/Invalid authority event batch/);assert.equal(p.cursor,3);p.ingest(read(4,4));assert.equal(p.canInteract,true);assert.equal(c.count(),0);
});

test('presentation failure cannot mutate authority or deadlock queue, disposal cancels scheduled event',()=>{
  const c=clock(),errors=[],seen=[];const p=createEventPresentation({schedule:c.schedule,cancel:c.cancel,onError:e=>errors.push(e.message),durationFor:()=>0,reduce:()=>{throw Error('render error');},onEvent:e=>seen.push(e.id)});
  p.ingest(read(0,0));p.ingest(read(1,1,[event(1,0),event(1,1)]));assert.equal(errors.length,2);assert.equal(p.canInteract,false);c.step();assert.equal(seen.length,2);p.dispose();assert.equal(c.count(),0);assert.equal(p.canInteract,false);assert.equal(p.ingest(read(2,2)),false);assert.deepEqual(p.snapshot().authoritative.state,{value:1});
});

test('DOTW empty-hand refill and draw are distinct timed public presentation steps',()=>{
  const c=clock(),seen=[],p=createEventPresentation({schedule:c.schedule,cancel:c.cancel,onEvent:e=>seen.push(e.kind)});
  p.ingest(read(0,0));p.ingest(read(1,1,[event(1,0,'DIGITAL_HAND_REFILLED',{actorId:'a',count:2}),event(1,1,'DIGITAL_HAND_FALLBACK',{actorId:'a',count:1}),event(1,2,'DIGITAL_SELECTION_OPENED')]));
  assert.deepEqual(seen,['DIGITAL_HAND_REFILLED']);assert.equal(c.peek().ms,750);assert.equal(p.canInteract,false);c.step();
  assert.equal(c.peek().ms,700);assert.equal(p.canInteract,false);c.step();assert.equal(c.peek().ms,500);assert.equal(p.canInteract,false);c.step();
  assert.deepEqual(seen,['DIGITAL_HAND_REFILLED','DIGITAL_HAND_FALLBACK','DIGITAL_SELECTION_OPENED']);assert.equal(p.canInteract,true);p.dispose();
});

test('DOTW original roster draw has a timed public presentation before the next selection',()=>{
  const c=clock(),seen=[],p=createEventPresentation({schedule:c.schedule,cancel:c.cancel,onEvent:e=>seen.push(e.kind)});
  p.ingest(read(0,0));p.ingest(read(1,1,[event(1,0,'ROSTER_HAND_DRAWN',{actorId:'a',count:1}),event(1,1,'DIGITAL_SELECTION_OPENED')]));
  assert.deepEqual(seen,['ROSTER_HAND_DRAWN']);assert.equal(c.peek().ms,700);assert.equal(p.canInteract,false);
  c.step();assert.equal(c.peek().ms,500);assert.equal(p.canInteract,false);c.step();
  assert.deepEqual(seen,['ROSTER_HAND_DRAWN','DIGITAL_SELECTION_OPENED']);assert.equal(p.canInteract,true);p.dispose();
});

test('read-only event history includes authorized initial events and adds only played events',()=>{
  const scheduled=[],p=createEventPresentation({schedule:fn=>{scheduled.push(fn);return scheduled.length;},cancel:()=>{},durationFor:()=>1});
  const event=(r,i,kind)=>({id:r+':'+i,revision:r,kind,payload:{}});
  p.ingest({view:{revision:1,state:{}},events:[event(1,0,'SETUP_COMPLETED')]});
  assert.deepEqual(p.history().map(e=>e.kind),['SETUP_COMPLETED']);
  p.ingest({view:{revision:2,state:{}},events:[event(2,1,'DECK_CARD_RESOLVED'),event(2,0,'DECK_CARD_REVEALED')]});
  assert.deepEqual(p.history().map(e=>e.kind),['SETUP_COMPLETED','DECK_CARD_REVEALED']);
  scheduled.shift()();assert.deepEqual(p.history().map(e=>e.kind),['SETUP_COMPLETED','DECK_CARD_REVEALED','DECK_CARD_RESOLVED']);
  scheduled.shift()();p.dispose();
});
