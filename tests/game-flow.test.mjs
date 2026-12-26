import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSealedSelection, validateSelection, submitSealedSelection, revealSealedSelection,
  selectionReady, selectionView, createOrderedResolution, beginNext, finishActive,
  reorderResolution, resolutionDone, resolutionView
} from '../packages/game-flow/selection.js';
import { createChoiceStack, pushChoice, answerTopChoice, choiceStackView, validateChoiceStack } from '../packages/game-flow/choices.js';
import { createEngine } from '../packages/engine/index.js';
import { createSignalGrid } from './fixtures/signal-grid/scenario.mjs';

test('sealed choice projection hides other options and selections, allows configured revisions, reveals only once complete', () => {
  const initial = createSealedSelection({selectionId:'round1', allowRevisions:true, participants:[
    {actorId:'a',options:['private-a','a2']},{actorId:'b',options:['private-b']}
  ]});
  assert.equal(validateSelection(initial),true);
  const a = submitSealedSelection(initial,{selectionId:'round1',actorId:'a',optionId:'private-a'});
  assert.equal(initial.participants[0].selected,null);
  assert.equal(selectionReady(a),false);
  assert.throws(()=>revealSealedSelection(a),{code:'SELECTION_INCOMPLETE'});
  const bView = selectionView(a,'b');
  assert.deepEqual(bView.participants[0],{actorId:'a',status:'submitted'});
  assert.doesNotMatch(JSON.stringify(bView),/private-a|a2/);
  assert.throws(()=>submitSealedSelection(a,{selectionId:'round1',actorId:'b',optionId:'a2'}),{code:'INVALID_OPTION'});
  assert.throws(()=>submitSealedSelection(a,{selectionId:'round1',actorId:'c',optionId:'private-a'}),{code:'NOT_CHOICE_OWNER'});
  const changed = submitSealedSelection(a,{selectionId:'round1',actorId:'a',optionId:'a2'});
  const ready = submitSealedSelection(changed,{selectionId:'round1',actorId:'b',optionId:'private-b'});
  const revealed = revealSealedSelection(ready);
  assert.deepEqual(selectionView(revealed,'b').participants.map(row=>row.selected),['a2','private-b']);
  assert.throws(()=>submitSealedSelection(revealed,{selectionId:'round1',actorId:'a',optionId:'private-a'}),{code:'SELECTION_CLOSED'});
  assert.throws(()=>revealSealedSelection(revealed),{code:'SELECTION_CLOSED'});
});

test('sealed choice policy can lock individual answer before reveal', () => {
  let s=createSealedSelection({selectionId:'lock',participants:[{actorId:'a',options:['x','y']},{actorId:'b',options:['z']}]});
  s=submitSealedSelection(s,{selectionId:'lock',actorId:'a',optionId:'x'});
  assert.throws(()=>submitSealedSelection(s,{selectionId:'lock',actorId:'a',optionId:'y'}),{code:'ALREADY_SELECTED'});
});

test('resolution reorder during current effect affects only next waiting actors; completed not repeated', () => {
  let q=createOrderedResolution({resolutionId:'effects',order:['a','b','c','d']});
  q=beginNext(q);
  assert.equal(q.active,'a');
  assert.throws(()=>beginNext(q),{code:'RESOLUTION_BUSY'});
  q=finishActive(q,'a');
  q=beginNext(q);
  assert.equal(q.active,'b');
  q=reorderResolution(q,['d','a','c','b']);
  assert.deepEqual(resolutionView(q).entries.map(e=>e.status),['done','processing','waiting','waiting']);
  assert.throws(()=>finishActive(q,'d'),{code:'RESOLUTION_MISMATCH'});
  assert.throws(()=>reorderResolution(q,['d','b','c','c']),{code:'INVALID_ORDER'});
  q=finishActive(q,'b');
  q=beginNext(q); assert.equal(q.active,'d');
  q=finishActive(q,'d'); q=beginNext(q); assert.equal(q.active,'c');
  q=finishActive(q,'c'); assert.equal(resolutionDone(q),true);
  assert.deepEqual(q.completed,['a','b','d','c']);
  assert.equal(beginNext(q).active,null);
});

test('nested choice frames: only top owner can select legal option, parent restored after child', () => {
  let stack=createChoiceStack();
  stack=pushChoice(stack,{choiceId:'parent',ownerId:'a',parentId:null,options:['a1','a2']});
  stack=pushChoice(stack,{choiceId:'child',ownerId:'b',parentId:'parent',options:['secret-b']});
  assert.equal(validateChoiceStack(stack),true);
  assert.deepEqual(choiceStackView(stack,'a'),{choiceId:'child',ownerId:'b',depth:2});
  assert.throws(()=>answerTopChoice(stack,{choiceId:'parent',actorId:'a',optionId:'a1'}),{code:'CHOICE_MISMATCH'});
  assert.throws(()=>answerTopChoice(stack,{choiceId:'child',actorId:'a',optionId:'secret-b'}),{code:'NOT_CHOICE_OWNER'});
  assert.throws(()=>answerTopChoice(stack,{choiceId:'child',actorId:'b',optionId:'wrong'}),{code:'INVALID_OPTION'});
  const child=answerTopChoice(stack,{choiceId:'child',actorId:'b',optionId:'secret-b'});
  assert.equal(stack.length,2);
  assert.deepEqual(choiceStackView(child.stack,'a').options,['a1','a2']);
  const parent=answerTopChoice(child.stack,{choiceId:'parent',actorId:'a',optionId:'a2'});
  assert.deepEqual(parent.stack,[]);
});

test('scenario setup reject action, reveal and resolve ordered events, bonus via own target and undo preserved RNG', () => {
  const engine = createSignalGrid({members:[{id:'a',displayName:'A'},{id:'b',displayName:'B'}],randomIndex:()=>1});
  const run=(actorId,commandId,expectedRevision,kind,payload={})=>engine.dispatch(actorId,{actorId,commandId,expectedRevision,kind,payload});
  assert.equal(run('a','early',0,'PULSE',{cell:0}).code,'NOT_AUTHORIZED');
  assert.equal(run('a','choose',0,'SELECT_CALIBRATION',{selectionId:'calibration',optionId:'node-0'}).status,'committed');
  assert.equal(engine.view('b').state.selection.participants[0].selected,undefined);
  assert.equal(run('a','change',1,'SELECT_CALIBRATION',{selectionId:'calibration',optionId:'node-1'}).status,'committed');
  assert.equal(run('b','choose',2,'SELECT_CALIBRATION',{selectionId:'calibration',optionId:'node-5'}).status,'committed');
  const setupEvents=engine.history('a',2).map(e=>e.kind);
  assert.deepEqual(setupEvents,['SETUP_SELECTION_SUBMITTED','SETUP_REVEALED','RESOLUTION_STARTED','CALIBRATION_ASSIGNED','RESOLUTION_COMPLETED','RESOLUTION_STARTED','CALIBRATION_ASSIGNED','RESOLUTION_COMPLETED','SETUP_COMPLETED','TURN_STARTED']);
  assert.equal(engine.view('a').state.outcome,'playing');
  assert.equal(run('a','undo-setup',3,'UNDO').code,'UNDO_BOUNDARY');
  assert.equal(run('a','choose-late',3,'SELECT_CALIBRATION',{selectionId:'calibration',optionId:'node-2'}).code,'NOT_AUTHORIZED');
  run('a','pulse',3,'PULSE',{cell:1});
  assert.equal(engine.view('b').state.signal,3); // base 2 + assigned bonus
  run('a','undo',4,'UNDO');
  run('a','pulse-different',5,'PULSE',{cell:2});
  assert.equal(engine.view('b').state.signal,2); // base result retained; different target no bonus
  assert.deepEqual(engine.history('a').filter(e=>e.kind==='PULSE_RESOLVED').map(e=>e.payload.value),[2,2]);
});

test('nested choice answers commit through engine; undo restores pending top frame without leaking private option', () => {
  const initialState = { stack: [
    {choiceId:'parent',ownerId:'a',parentId:null,options:['parent-option']},
    {choiceId:'child',ownerId:'b',parentId:'parent',options:['private-child']}
  ], count:0 };
  const engine=createEngine({initialState,randomIndex:()=>0,adapter:{
    validate: state=>validateChoiceStack(state.stack) && Number.isSafeInteger(state.count) && state.count>=0,
    authorize: ({context,command})=>!context.system && ['a','b'].includes(context.controllerId) &&
       context.controllerId===command.actorId && ['ANSWER','UNDO'].includes(command.kind),
    canUndo: ()=>true,
    project: (state,id)=>({choice:choiceStackView(state.stack,id),count:state.count}),
    reduce({state,context,command,emit,reject}){
      let result;
      try { result=answerTopChoice(state.stack,{...command.payload,actorId:context.controllerId}); }
      catch(e){reject(e.code);}
      state.stack=result.stack;
      state.count++;
      emit({kind:'CHOICE_ANSWERED',audience:{type:'public'},payload:{actorId:context.controllerId}});
      emit({kind:'PRIVATE_ANSWER',audience:{type:'controllers',ids:[context.controllerId]},payload:{optionId:result.answered.optionId}});
      return {state,undo:'allow'};
    }
  }});
  const dispatch=(actorId,commandId,expectedRevision,kind,payload={})=>engine.dispatch(actorId,{actorId,commandId,expectedRevision,kind,payload});
  assert.equal(dispatch('a','wrong',0,'ANSWER',{choiceId:'parent',optionId:'parent-option'}).code,'CHOICE_MISMATCH');
  assert.equal(dispatch('b','answer',0,'ANSWER',{choiceId:'child',optionId:'private-child'}).status,'committed');
  assert.equal(engine.view('a').state.choice.choiceId,'parent');
  assert.equal(engine.view('b').state.choice.options,undefined);
  assert.doesNotMatch(JSON.stringify(engine.history('a')),/private-child/);
  assert.equal(dispatch('a','undo-other',1,'UNDO').code,'UNDO_NOT_OWNER');
  assert.equal(dispatch('b','undo-own',1,'UNDO').status,'committed');
  assert.equal(engine.view('a').state.choice.choiceId,'child');
  assert.equal(engine.view('a').state.choice.options,undefined);
  assert.deepEqual(engine.view('b').state.choice.options,['private-child']);
  assert.equal(engine.view('b').state.count,0);
});
