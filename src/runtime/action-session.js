import { createEventPresentation } from './presentation.js';
const clone=x=>structuredClone(x);
// getRandomValues also works on a private HTTP origin where randomUUID may be absent.
const commandId=()=>Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
/** Runtime controller for a game using createProgramGame projections. The view
 * layer is responsible for rendering the map, modal, guide, actual animations.
 * No game-specific state or rules are inferred in the browser. */
export function createActionSession({context,onChange=()=>{},onEvent=()=>{},onError=()=>{},reducePresentation,durationFor,makeCommandId=commandId,pollMs=550,pollSchedule=(fn,ms)=>setTimeout(fn,ms),pollCancel=handle=>clearTimeout(handle),chainKinds=[],presentationSchedule,presentationCancel}){
  if(!context||typeof context.read!=='function'||typeof context.submit!=='function'||typeof context.sessionId!=='string'||!Number.isSafeInteger(pollMs)||pollMs<50||![onChange,onEvent,onError,makeCommandId,pollSchedule,pollCancel].every(x=>typeof x==='function'))throw new TypeError('Invalid action session');
  // A chain keeps one action chosen from step to step. Every step is still its own command.
  let chain=null;let disposed=false,started=false,refreshing=null,sending=false,pending=null,error=null,pollTimer=null,selected=null,staged=null;
  const active=()=>!disposed&&!context.signal?.aborted;
  const report=e=>{try{onError(e);}catch{/* UI feedback only */}};
  const presentation=createEventPresentation({onChange:()=>{revalidateSelection();notify();},onEvent,onError:report,...(reducePresentation?{reduce:reducePresentation}:{}),...(durationFor?{durationFor}:{}),...(presentationSchedule?{schedule:presentationSchedule}:{}),...(presentationCancel?{cancel:presentationCancel}:{})});
  const state=()=>presentation.snapshot().authoritative?.state??null;
  const action=kind=>state()?.legalActions?.find(a=>a.kind===kind&&a.enabled===true)??null;
  const target=(kind,targetId)=>action(kind)?.targets?.find(t=>t.id===targetId)??null;
  const ownChoice=()=>{const c=state()?.pendingChoice;return c&&(state().solo?.actors??[context.sessionId]).includes(c.ownerId)&&Array.isArray(c.options)?c:null;};
  const canInteract=()=>active()&&presentation.canInteract&&!pending&&!sending;
  const steps=()=>chain?chain.log.filter(k=>k===chain.kind).length:0;
  function chained(kind){
    if(!chain)return;
    if(kind==='UNDO'){if(chain.log.length)chain.log.pop();else chain=null;}
    else if(kind===chain.kind||kind==='ANSWER_CHOICE')chain.log.push(kind);
    else chain=null;
  }
  // Out of steps or waiting for an answer, a chain only rests; an undo or the answer brings it back.
  function resumeChain(){if(chain&&!selected&&!staged&&!pending&&!sending&&!state()?.pendingChoice&&action(chain.kind))selected=chain.kind;}
  function revalidateSelection(){if(selected&&!action(selected))selected=null;if(staged&&staged.revision!==presentation.cursor)staged=null;if(staged?.type==='action'&&!action(staged.kind))staged=null;if(staged?.type==='target'&&(!action(staged.kind)||!target(staged.kind,staged.targetId)))staged=null;if(staged?.type==='choice'&&(!ownChoice()||ownChoice().choiceId!==staged.choiceId||!ownChoice().options.some(o=>o.id===staged.optionId)))staged=null;resumeChain();}
  function snapshot(){const p=presentation.snapshot();return {...p,canInteract:canInteract(),sending,pending:pending?clone(pending):null,error,selectedAction:selected,chain:chain?{kind:chain.kind,steps:steps()}:null,staged:staged?clone(staged):null};}
  function notify(){if(active()){try{onChange(snapshot());}catch(e){report(e);}}}
  function refresh(){
    if(!active())return Promise.resolve(false);if(refreshing)return refreshing;
    refreshing=(async()=>{try{const result=await context.read(presentation.cursor);if(!active())return false;presentation.ingest(result);if(!pending)error=null;notify();return true;}catch(e){if(active()){error=e.code??'READ_FAILED';report(e);notify();}return false;}})().finally(()=>{refreshing=null;});return refreshing;
  }
  async function transmit(){
    if(!active()||!pending||sending)return false;sending=true;notify();
    try{const result=await context.submit(clone(pending));if(!active())return false;const r=result?.receipt;
      if(!r||r.commandId!==pending.commandId||!['committed','rejected'].includes(r.status)||!Number.isSafeInteger(r.revision)||r.revision<0||r.status==='committed'&&r.revision!==pending.expectedRevision+1)throw new Error('Invalid command receipt');
      const sent=pending.kind;pending=null;if(r.status==='committed'){chained(sent);presentation.requireRevision(r.revision);error=null;}else error=r.code??'COMMAND_REJECTED';
      const lastError=error;await refresh();if(lastError)error=lastError;return r.status==='committed';
    }catch(e){if(active()){error='RECEIPT_UNKNOWN';report(e);}return false;}finally{sending=false;revalidateSelection();notify();}
  }
  async function send(kind,payload){if(!canInteract())return false;const commandId=makeCommandId();if(typeof commandId!=='string'||!commandId)throw new TypeError('Invalid command ID');pending={commandId,expectedRevision:presentation.cursor,kind,payload:clone(payload)};selected=null;staged=null;error=null;return transmit();}
  async function chooseAction(kind){if(!canInteract())return false;const a=action(kind);if(!a)return false;staged=null;selected=null;chain=chainKinds.includes(kind)&&a.target==='id'?{kind,log:[]}:null;if(a.target==='none'){if(a.undo==='lock'){staged={type:'action',kind,revision:presentation.cursor};notify();return true;}return send(kind,{});}if(a.target==='id'){selected=kind;notify();return true;}return false;}
  async function chooseTarget(targetId){if(!canInteract()||!selected)return false;const t=target(selected,targetId);if(!t)return false;if(t.undo==='lock'){staged={type:'target',kind:selected,targetId,revision:presentation.cursor};notify();return true;}return send(selected,{targetId});}
  async function chooseChoice(optionId){if(!canInteract())return false;const c=ownChoice();if(!c||!c.options.some(o=>o.id===optionId))return false;if(c.undo==='lock'){staged={type:'choice',choiceId:c.choiceId,optionId,revision:presentation.cursor};notify();return true;}return send('ANSWER_CHOICE',{choiceId:c.choiceId,optionId});}
  async function commitStaged(){if(!canInteract()||!staged)return false;revalidateSelection();if(!staged)return false;const s=staged;if(s.type==='action')return send(s.kind,{});if(s.type==='target')return send(s.kind,{targetId:s.targetId});return send('ANSWER_CHOICE',{choiceId:s.choiceId,optionId:s.optionId});}
  function cancelSelection(){if(!canInteract())return false;selected=null;staged=null;chain=null;notify();return true;}
  async function undo(){if(!canInteract()||state()?.canUndo!==true)return false;return send('UNDO',{});}
  async function loop(){if(!active()||!started)return;await refresh();if(active()&&started)pollTimer=pollSchedule(loop,pollMs);}
  function start(){if(active()&&!started){started=true;void loop();}}
  function dispose(){if(disposed)return;disposed=true;started=false;if(pollTimer!==null)pollCancel(pollTimer);pollTimer=null;presentation.dispose();context.signal?.removeEventListener?.('abort',dispose);}
  context.signal?.addEventListener?.('abort',dispose,{once:true});if(context.signal?.aborted)dispose();
  return Object.freeze({start,refresh,snapshot,history:presentation.history,chooseAction,chooseTarget,chooseChoice,commitStaged,cancelSelection,undo,retry:transmit,dispose});
}
