import { createEngine } from '../engine/index.js';
import { copyJson } from '../engine/codec.js';
import { RuleError } from './programs.js';
const ACTOR=/^[A-Za-z0-9_-]{1,100}$/;
const KIND=/^[A-Z][A-Z0-9_]{0,79}$/;
const isId=x=>typeof x==='string'&&ACTOR.test(x);
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>object(x)&&Object.keys(x).sort().join(',')===keys;
const fail=code=>{throw new RuleError(code);};
/** Connect compiled rule programs to the existing transaction authority.
 * The caller supplies domain state, public/private projection and legal-offer providers.
 * No registered game, copyrighted rules, assets or game-specific phase names here.
 */
export function createProgramGame({actors,initialState,programs,actions,offers,validate,project,terminal,authorizeAction,allowUndo,resources,randomIndex,validateInteraction=()=>true,actionQuotes=null,afterPayment=null,sharedUndo=null}){
  if(!Array.isArray(actors)||!actors.length||!actors.every(isId)||new Set(actors).size!==actors.length||!programs||!Array.isArray(actions)||!actions.length||typeof validate!=='function'||typeof project!=='function'||typeof terminal!=='function'||typeof authorizeAction!=='function'||typeof allowUndo!=='function'||typeof validateInteraction!=='function'||!object(offers)||typeof randomIndex!=='function')fail('INVALID_GAME_ADAPTER');
  const members=[...actors], definitions=copyJson(actions), byKind=new Map(), offerRegistry=Object.freeze({...offers});
  for(const a of definitions){
    if(!exact(a,'description,kind,label,offer,program,target,undo')||!KIND.test(a.kind)||['UNDO','ANSWER_CHOICE'].includes(a.kind)||byKind.has(a.kind)||typeof a.label!=='string'||!a.label||typeof a.description!=='string'||!programs.programIds.includes(a.program)||!Object.hasOwn(offerRegistry,a.offer)||typeof offerRegistry[a.offer]!=='function'||!['none','id'].includes(a.target)||!['allow','lock'].includes(a.undo))fail('INVALID_ACTION_DEFINITION');
    byKind.set(a.kind,a);
  }
  if(resources&&(!object(resources)||typeof resources.key!=='string'||!resources.rules||typeof resources.rules.apply!=='function'))fail('INVALID_RESOURCE_ADAPTER');
  if(sharedUndo!==null&&typeof sharedUndo!=='function')fail('INVALID_GAME_ADAPTER');
  if(afterPayment!==null&&typeof afterPayment!=='function')fail('INVALID_PAYMENT_OBSERVER');
  if(actionQuotes&&(!resources||typeof actionQuotes.has!=='function'||typeof actionQuotes.resolve!=='function'))fail('INVALID_ACTION_QUOTES');
  function done(s){const value=terminal(copyJson(s.world));if(typeof value!=='boolean')fail('INVALID_TERMINAL_RESULT');return value;}
  function valid(s){
    return object(s)&&Object.keys(s).sort().join(',')==='flow,lastUndoActor,lastUndoKind,nextRun,undoShared,world'&&typeof s.undoShared==='boolean'&&(s.lastUndoActor===null?s.lastUndoKind===null&&!s.undoShared:typeof s.lastUndoKind==='string')&&Number.isSafeInteger(s.nextRun)&&s.nextRun>=1&&(s.lastUndoActor===null||members.includes(s.lastUndoActor))&&programs.validateFlow(s.flow)&&(s.flow===null||members.includes(s.flow.waiting.ownerId))&&(!resources||resources.rules.validate(s.world[resources.key]))&&validate(copyJson(s.world))===true&&validateInteraction({state:copyJson(s.world),hasContinuation:s.flow!==null})===true&&(!done(s)||s.flow===null&&s.lastUndoActor===null);
  }
  const initial={world:copyJson(initialState),flow:null,lastUndoActor:null,lastUndoKind:null,undoShared:false,nextRun:1};
  function canAct(s,actor,kind){return !s.flow&&!done(s)&&members.includes(actor)&&authorizeAction({state:copyJson(s.world),actorId:actor,kind})===true;}
  function offer(s,actor,a,includeValues=false){
    if(!canAct(s,actor,a.kind))return null;
    const o=copyJson(offerRegistry[a.offer]({state:copyJson(s.world),actorId:actor,kind:a.kind}));
    const validCosts=list=>Array.isArray(list)&&list.every(c=>exact(c,'actorId,amount,resourceId')&&isId(c.actorId)&&isId(c.resourceId)&&Number.isSafeInteger(c.amount)&&c.amount<=0);
    const validHint=t=>(!Object.hasOwn(t,'undo')||['allow','lock'].includes(t.undo))&&(!Object.hasOwn(t,'randomness')||['none','roll','sample','conditional'].includes(t.randomness))&&(!Object.hasOwn(t,'description')||typeof t.description==='string');
    const validTarget=t=>object(t)&&validHint(t)&&Object.keys(t).every(k=>['id','label','costs','path','description','undo','randomness'].includes(k))&&isId(t.id)&&typeof t.label==='string'&&(!Object.hasOwn(t,'costs')||validCosts(t.costs))&&(!Object.hasOwn(t,'path')||Array.isArray(t.path)&&t.path.length>0&&t.path.length<=4096&&t.path.every(isId))&&(!Object.hasOwn(t,'description')||typeof t.description==='string');
    if(!object(o)||!['costs','enabled','targets'].every(k=>Object.hasOwn(o,k))||!Object.keys(o).every(k=>['costs','enabled','targets','undo','randomness','description'].includes(k))||!validHint(o)||typeof o.enabled!=='boolean'||!validCosts(o.costs)||!Array.isArray(o.targets)||!o.targets.every(validTarget)||new Set(o.targets.map(t=>t.id)).size!==o.targets.length||a.target==='none'&&o.targets.length||!resources&&(o.costs.length||o.targets.some(t=>t.costs?.length)))fail('INVALID_ACTION_OFFER');
    const affordable=costs=>!costs.length||resources.rules.canApply(s.world[resources.key],costs);
    // Per-target costs are additional to the action base cost. The projection
    // exposes the full payable array for each legal target, never a client quote.
    const undo=a.undo==='lock'||o.undo==='lock'?'lock':'allow', randomness=o.randomness??'unspecified';
    const planned=actionQuotes?.has(a.kind)===true;
    const compute=(costs,targetId,hint)=>{
      const base={costs,undo:hint.undo,randomness:hint.randomness};
      if(!planned)return base;
      const q=actionQuotes.resolve({state:copyJson(s.world),kind:a.kind,actorId:actor,targetId,existingCosts:costs});
      if(!q.enabled)return null;
      return {costs:[...costs,...q.costs],undo:base.undo==='lock'||q.undo==='lock'?'lock':'allow',randomness:q.randomness??base.randomness,...(q.randomnessLabel?{randomnessLabel:q.randomnessLabel}:{}),...(includeValues?{quoteValues:q.values}:{})};
    };
    const base={kind:a.kind,label:a.label,description:o.description??a.description,target:a.target,costs:o.costs,undo,randomness};
    if(a.target==='none'){
      const q=o.enabled?compute(o.costs,null,{undo,randomness}):null;
      return {...base,...q,targets:[],enabled:q!==null&&affordable(q.costs)};
    }
    const targets=o.targets.flatMap(t=>{
      if(planned&&!o.enabled)return [];
      const q=compute([...o.costs,...(t.costs??[])],t.id,{undo:undo==='lock'||t.undo==='lock'?'lock':'allow',randomness:t.randomness??randomness});
      return q&&affordable(q.costs)?[{...t,...q}]:[];
    });
    return {...base,targets,enabled:o.enabled&&targets.length>0};
  }
  function mayUndo(s,actor){return !done(s)&&s.lastUndoActor!==null&&(s.undoShared||s.lastUndoActor===actor)&&allowUndo({state:copyJson(s.world),actorId:actor,pending:programs.project(s.flow,actor)})===true;}
  const adapter={
    validate:valid,
    authorize({state:s,context,command}){
      if(context.system||!members.includes(context.controllerId)||command.actorId!==context.controllerId||done(s))return false;
      const actor=context.controllerId;
      if(command.kind==='UNDO')return mayUndo(s,actor);
      if(s.flow)return command.kind==='ANSWER_CHOICE'&&s.flow.waiting.ownerId===actor;
      const a=byKind.get(command.kind);return !!a&&offer(s,actor,a)?.enabled===true;
    },
    canUndo({state:s,context}){return mayUndo(s,context.controllerId);},
    undoShared({state:s}){return s.undoShared;},
    reduce({state:s,context,command,sample,emit,reject}){
      try{
        const actorId=context.controllerId,shared=sharedUndo?.({state:copyJson(s.world),kind:command.kind})===true,hooks={sample,emit,isTerminal:world=>done({world})};let result,policy='allow';
        if(command.kind==='ANSWER_CHOICE'){
          if(!exact(command.payload,'choiceId,optionId'))reject('INVALID_PAYLOAD');
          result=programs.answer({state:s.world,flow:s.flow,actorId,...command.payload,hooks});
        }else{
          const a=byKind.get(command.kind),o=a&&offer(s,actorId,a,true);if(!o?.enabled)reject('INVALID_ACTION');
          let selected=null;
          if(a.target==='id'){if(!exact(command.payload,'targetId'))reject('INVALID_TARGET');selected=o.targets.find(t=>t.id===command.payload.targetId);if(!selected)reject('INVALID_TARGET');}
          if(a.target==='none'&&!exact(command.payload,''))reject('INVALID_PAYLOAD');
          const costs=selected?.costs??o.costs,before=costs.length&&afterPayment?copyJson(s.world):null;
          if(costs.length){const r=resources.rules.apply(s.world[resources.key],costs);s.world[resources.key]=r.accounts;for(const c of r.changes)if(members.includes(c.actorId))emit({kind:'RESOURCE_CHANGED',audience:{type:'controllers',ids:[c.actorId]},payload:c});}
          const values=(selected??o).quoteValues;const target=selected===null?null:(()=>{const {quoteValues,...visible}=selected;return visible;})();
          policy=selected?.undo??o.undo;const input={kind:command.kind,...command.payload,authority:{costs,target,...(values===undefined?{}:{values})}};
          if(before)if(afterPayment({state:s.world,before,binding:{actorId,input:copyJson(input)},sample,emit,reject,lock:()=>{policy='lock';}})!==undefined)reject('PAYMENT_OBSERVER_MUST_BE_SYNCHRONOUS');
          const runId='run-'+s.nextRun++;result=programs.start({state:s.world,program:a.program,runId,actorId,input,hooks});
        }
        s.flow=result.flow;const undo=policy==='lock'||result.undo==='lock'||done(s)?'lock':'allow';s.lastUndoActor=undo==='allow'?actorId:null;s.lastUndoKind=undo==='allow'?command.kind:null;s.undoShared=undo==='allow'&&shared;
        return {state:s,undo};
      }catch(e){if(e instanceof RuleError)reject(e.code);throw e;}
    },
    project(s,actorId){
      if(!members.includes(actorId))fail('UNKNOWN_ACTOR');const isTerminal=done(s);
      const legalActions=isTerminal||s.flow?[]:definitions.map(a=>offer(s,actorId,a)).filter(Boolean);
      return {world:copyJson(project(copyJson(s.world),actorId)),legalActions,pendingChoice:programs.project(s.flow,actorId),effectBatches:programs.projectTriggers(s.flow,actorId),canUndo:mayUndo(s,actorId),...(s.undoShared&&mayUndo(s,actorId)?{undoStep:{actorId:s.lastUndoActor,kind:s.lastUndoKind}}:{}),terminal:isTerminal};
    }
  };
  return createEngine({initialState:initial,adapter,randomIndex});
}
