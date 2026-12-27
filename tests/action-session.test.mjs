import test from 'node:test';
import assert from 'node:assert/strict';
import { createActionSession } from '../src/runtime/action-session.js';
const clock=()=>{let n=0;const jobs=new Map();return {schedule:(f,ms)=>{const key=++n;jobs.set(key,{f,ms});return key;},cancel:key=>jobs.delete(key),step:()=>{const x=jobs.entries().next().value;if(!x)return false;jobs.delete(x[0]);x[1].f();return true;},count:()=>jobs.size};};
const move={kind:'MOVE',label:'Move',enabled:true,target:'id',targets:[{id:'near',label:'Near',undo:'allow'},{id:'locked',label:'Locked',undo:'lock'}]};
function fixture(){
  const c=clock(),commands=[],abort=new AbortController();let view={revision:0,state:{legalActions:[move],pendingChoice:null,canUndo:false,terminal:false}},events=[],errorOnce=false,nextReject=null,n=0;
  const s=createActionSession({context:{sessionId:'a',signal:abort.signal,read:async cursor=>({view:structuredClone(view),events:events.filter(e=>e.revision>cursor)}),submit:async command=>{commands.push(command);if(errorOnce){errorOnce=false;throw Error('lost receipt');}if(nextReject){const code=nextReject;nextReject=null;return {receipt:{commandId:command.commandId,status:'rejected',revision:view.revision,code}};}view={revision:view.revision+1,state:{...view.state,canUndo:true}};events.push({id:view.revision+':0',revision:view.revision,kind:'PIECE_MOVED',payload:{}});return {receipt:{commandId:command.commandId,status:'committed',revision:view.revision}};}},makeCommandId:()=>`cmd-${++n}`,presentationSchedule:c.schedule,presentationCancel:c.cancel});
  return {s,c,commands,abort,setView:state=>{view={revision:view.revision+1,state};},setFail:()=>{errorOnce=true;},setReject:code=>{nextReject=code;}};
}

test('action session consumes legal targets, sends ordinary target immediately, stages locked target without command',async()=>{
  const {s,c,commands}=fixture();assert.equal(await s.chooseAction('MOVE'),false);await s.refresh();assert.equal(await s.chooseAction('MOVE'),true);assert.equal(await s.chooseTarget('invalid'),false);assert.equal(await s.chooseTarget('locked'),true);assert.equal(commands.length,0);assert.equal(s.snapshot().staged.targetId,'locked');assert.equal(s.cancelSelection(),true);
  await s.chooseAction('MOVE');assert.equal(await s.chooseTarget('near'),true);assert.deepEqual(commands[0],{commandId:'cmd-1',expectedRevision:0,kind:'MOVE',payload:{targetId:'near'}});assert.equal(s.snapshot().canInteract,false);assert.equal(await s.undo(),false);c.step();assert.equal(s.snapshot().canInteract,true);
  await s.chooseAction('MOVE');await s.chooseTarget('locked');assert.equal(await s.commitStaged(),true);assert.deepEqual(commands[1].payload,{targetId:'locked'});c.step();assert.equal(s.snapshot().canInteract,true);s.dispose();
});

test('lock choice may be revised before commit, wrong owner and stale selection cannot submit',async()=>{
  const {s,c,commands,setView}=fixture();await s.refresh();setView({legalActions:[],pendingChoice:{choiceId:'p',ownerId:'b',undo:'lock'},canUndo:false});await s.refresh();assert.equal(await s.chooseChoice('one'),false);
  setView({legalActions:[],pendingChoice:{choiceId:'p',ownerId:'a',undo:'lock',options:[{id:'one'},{id:'two'}]},canUndo:false});await s.refresh();assert.equal(await s.chooseChoice('one'),true);assert.equal(await s.chooseChoice('two'),true);assert.equal(commands.length,0);assert.equal(s.snapshot().staged.optionId,'two');setView({legalActions:[],pendingChoice:{choiceId:'p2',ownerId:'a',undo:'allow',options:[{id:'one'}]},canUndo:false});await s.refresh();assert.equal(await s.commitStaged(),false);assert.equal(await s.chooseChoice('one'),true);assert.deepEqual(commands[0].payload,{choiceId:'p2',optionId:'one'});c.step();s.dispose();
});

test('uncertain receipt requires exact idempotent retry; stale rejection clears pending; disposal disables interaction',async()=>{
  const {s,c,commands,abort,setFail,setReject}=fixture();await s.refresh();setFail();await s.chooseAction('MOVE');assert.equal(await s.chooseTarget('near'),false);assert.equal(s.snapshot().error,'RECEIPT_UNKNOWN');assert.equal(s.snapshot().canInteract,false);assert.equal(await s.chooseAction('MOVE'),false);assert.equal(await s.retry(),true);assert.deepEqual(commands[0],commands[1]);c.step();assert.equal(s.snapshot().canInteract,true);
  setReject('STALE_REVISION');await s.chooseAction('MOVE');assert.equal(await s.chooseTarget('near'),false);assert.equal(s.snapshot().pending,null);assert.equal(s.snapshot().error,'STALE_REVISION');abort.abort();assert.equal(s.snapshot().canInteract,false);assert.equal(c.count(),0);
});

test('targetless lock stages and a newer authoritative revision invalidates the staged quote',async()=>{
  const {s,c,commands,setView}=fixture();await s.refresh();
  const advance={kind:'ADVANCE',label:'Advance',enabled:true,target:'none',targets:[],undo:'lock'},state={legalActions:[move,advance],pendingChoice:null,canUndo:false};
  setView(state);await s.refresh();assert.equal(await s.chooseAction('ADVANCE'),true);assert.equal(s.snapshot().staged.type,'action');assert.equal(commands.length,0);
  setView(state);await s.refresh();assert.equal(s.snapshot().staged,null);assert.equal(await s.commitStaged(),false);
  await s.chooseAction('ADVANCE');assert.equal(await s.commitStaged(),true);assert.deepEqual(commands[0].payload,{});c.step();s.dispose();
});

test('malformed committed receipt keeps the exact pending command for recovery',async()=>{
  const commands=[];let malformed=true,revision=0;
  const s=createActionSession({context:{sessionId:'a',read:async()=>({view:{revision,state:{legalActions:[move],pendingChoice:null,canUndo:false}},events:[]}),submit:async command=>{commands.push(command);if(malformed){malformed=false;return {receipt:{status:'committed',commandId:command.commandId,revision:null}};}revision=1;return {receipt:{status:'committed',commandId:command.commandId,revision}};}},makeCommandId:()=> 'fixed'});
  await s.refresh();await s.chooseAction('MOVE');assert.equal(await s.chooseTarget('near'),false);assert.equal(s.snapshot().pending.commandId,'fixed');assert.equal(s.snapshot().canInteract,false);assert.equal(await s.retry(),true);assert.deepEqual(commands[0],commands[1]);assert.equal(s.snapshot().canInteract,true);s.dispose();
});
test('a solo seat answers for either of its two factions, never for anyone else',async()=>{
  const {s,commands,setView}=fixture(),choice=ownerId=>({legalActions:[],solo:{viewerId:'a-1',actors:['a-1','a-2']},pendingChoice:{choiceId:'p-'+ownerId,ownerId,undo:'allow',options:[{id:'one'}]},canUndo:false});
  setView(choice('b'));await s.refresh();assert.equal(await s.chooseChoice('one'),false);
  setView(choice('a-2'));await s.refresh();assert.equal(await s.chooseChoice('one'),true);assert.equal(commands.length,1);assert.equal(commands[0].kind,'ANSWER_CHOICE');s.dispose();
});
