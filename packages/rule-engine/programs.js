import { copyJson } from '../engine/codec.js';
import { createTriggerBatch, validateTriggerBatch, projectTriggerBatch, emitTriggerBatch, completeActive, refreshTriggerOrder, startNextTrigger, stopTriggerBatch } from './trigger-batch.js';

const ID=/^[A-Za-z0-9_-]{1,100}$/;
const VERSION=/^[0-9]+\.[0-9]+\.[0-9]+$/;
const id=x=>typeof x==='string'&&ID.test(x);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(x,k)=>Object.hasOwn(x,k);
const keys=(x,required,optional=[])=>obj(x)&&required.every(k=>own(x,k))&&Object.keys(x).every(k=>required.includes(k)||optional.includes(k));
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
export class RuleError extends Error {
  constructor(code){super(code);this.name='RuleError';this.code=code;}
}
const fail=code=>{throw new RuleError(code);};
const need=(ok,code)=>{if(!ok)fail(code);};
const json=x=>{try{return copyJson(x);}catch{fail('INVALID_RULE_DATA');}};
const frozen=x=>{if(x&&typeof x==='object'){for(const v of Object.values(x))frozen(v);Object.freeze(x);}return x;};

/** Compile trusted, version-pinned data; never evaluate script embedded in rule files.
 * Programs form a bounded DAG; each, branch and choices are explicit continuation frames.
 * This is a domain-neutral authority component. No board/card content is bundled.
 */
export function compilePrograms(raw,handlers={},limits={}){
  const source=json(raw), maxSteps=limits.maxSteps??4096,maxDepth=limits.maxDepth??32,maxItems=limits.maxItems??128;
  need(int(maxSteps,1,65536)&&int(maxDepth,1,64)&&int(maxItems,1,1024),'INVALID_LIMITS');
  need(keys(source,['schemaVersion','id','version','programs'])&&source.schemaVersion===1&&id(source.id)&&VERSION.test(source.version)&&obj(source.programs),'INVALID_PROGRAM_CATALOG');
  const programIds=Object.keys(source.programs);need(programIds.length>0&&programIds.length<=1024&&programIds.every(id),'INVALID_PROGRAM_CATALOG');
  const registry={};
  for(const name of ['effects','predicates','lists','choices','triggers']){
    const table=handlers[name]??{};need(obj(table)&&Object.keys(table).every(k=>id(k)&&typeof table[k]==='function'),'INVALID_HANDLER_REGISTRY');
    registry[name]=Object.freeze({...table});
  }
  const get=(group,name)=>own(registry[group],name)?registry[group][name]:null;
  const exists=name=>id(name)&&own(source.programs,name);
  const edges=new Map(programIds.map(name=>[name,[]]));
  const ref=(from,to)=>{need(exists(to),'UNKNOWN_PROGRAM');edges.get(from).push(to);};
  for(const [name,steps] of Object.entries(source.programs)){
    need(Array.isArray(steps)&&steps.length<=maxSteps,'INVALID_PROGRAM');
    for(const step of steps){
      need(obj(step)&&typeof step.op==='string','INVALID_INSTRUCTION');
      switch(step.op){
        case 'apply':
          need(keys(step,['op','handler'],['args'])&&id(step.handler)&&get('effects',step.handler),'UNKNOWN_EFFECT');break;
        case 'call':
          need(keys(step,['op','program']), 'INVALID_INSTRUCTION');ref(name,step.program);break;
        case 'branch':
          need(keys(step,['op','predicate','then'],['else','args'])&&id(step.predicate)&&get('predicates',step.predicate),'UNKNOWN_PREDICATE');ref(name,step.then);if(own(step,'else'))ref(name,step.else);break;
        case 'each':
          need(keys(step,['op','list','program'],['args'])&&id(step.list)&&get('lists',step.list),'UNKNOWN_LIST');ref(name,step.program);break;
        case 'choose':
          need(keys(step,['op','provider','program','undo','single','empty'],['args','presentation'])&&id(step.provider)&&get('choices',step.provider)&&['allow','lock'].includes(step.undo)&&['auto','prompt'].includes(step.single)&&['skip','reject'].includes(step.empty)&&(!own(step,'presentation')||keys(step.presentation,['target','prompt'])&&['list','tile'].includes(step.presentation.target)&&typeof step.presentation.prompt==='string'&&step.presentation.prompt.length>=1&&step.presentation.prompt.length<=240),'INVALID_CHOICE_INSTRUCTION');ref(name,step.program);break;
        case 'choose-order':
          // One immutable set, one irreversible choice at a time. A child
          // program (including nested decisions) completes before the next.
          need(keys(step,['op','provider','program','empty','target','prompt','warning'],['args'])&&id(step.provider)&&get('choices',step.provider)&&['skip','reject'].includes(step.empty)&&['list','tile'].includes(step.target)&&[step.prompt,step.warning].every(s=>typeof s==='string'&&s.length>0&&s.length<=240),'INVALID_ORDERED_CHOICE');ref(name,step.program);break;
        case 'trigger':
          need(keys(step,['op','provider','programs','order','missing','visibility'],['args'])&&id(step.provider)&&get('triggers',step.provider)&&Array.isArray(step.programs)&&step.programs.length>0&&new Set(step.programs).size===step.programs.length&&['snapshot','live'].includes(step.order)&&['skip','reject'].includes(step.missing)&&['public','owner','hidden'].includes(step.visibility),'INVALID_TRIGGER_INSTRUCTION');for(const target of step.programs)ref(name,target);break;
        case 'stop':
          need(keys(step,['op','reason'])&&id(step.reason),'INVALID_STOP');break;
        case 'lock':
          need(keys(step,['op','reason'])&&id(step.reason),'INVALID_LOCK');break;
        default:fail('UNKNOWN_INSTRUCTION');
      }
      need(!own(step,'args')||obj(step.args),'INVALID_RULE_ARGUMENTS');
    }
  }
  const visiting=new Set(), visited=new Set();
  function visit(name){if(visited.has(name))return;need(!visiting.has(name),'PROGRAM_CYCLE');visiting.add(name);for(const next of edges.get(name))visit(next);visiting.delete(name);visited.add(name);}
  for(const name of programIds)visit(name);
  frozen(source);
  const frame=(program,binding)=>({kind:'program',program,pc:0,binding:json(binding)});
  const validBinding=b=>obj(b)&&id(b.actorId)&&own(b,'input');
  function validFlow(flow){
    try{
      if(flow===null)return true;
      if(!keys(flow,['catalogId','catalogVersion','runId','ownerId','frames','waiting','nextChoice','nextBatch','executed'])||flow.catalogId!==source.id||flow.catalogVersion!==source.version||!id(flow.runId)||flow.runId.length>60||!id(flow.ownerId)||!int(flow.nextChoice,0,maxSteps)||!int(flow.nextBatch,0,maxSteps)||!int(flow.executed,0,maxSteps)||!Array.isArray(flow.frames)||!flow.frames.length||flow.frames.length>maxDepth)return false;
      if(!flow.frames.every(f=>{
        if(!obj(f)||!validBinding(f.binding)||!exists(f.program))return false;
        if(f.kind==='program')return keys(f,['kind','program','pc','binding'])&&int(f.pc,0,source.programs[f.program].length);
        if(f.kind==='each')return keys(f,['kind','program','index','items','binding'])&&Array.isArray(f.items)&&f.items.length<=maxItems&&int(f.index,0,f.items.length);
        if(f.kind==='ordered'){
          if(!keys(f,['kind','program','stepIndex','binding','ownerId','options','remaining'])||!int(f.stepIndex,0,source.programs[f.program].length-1)||!id(f.ownerId)||!Array.isArray(f.options)||!f.options.length||f.options.length>maxItems||!f.options.every(optionValid)||new Set(f.options.map(o=>o.id)).size!==f.options.length||!Array.isArray(f.remaining)||new Set(f.remaining).size!==f.remaining.length||!f.remaining.every(i=>int(i,0,f.options.length-1)))return false;
          return source.programs[f.program][f.stepIndex].op==='choose-order';
        }
        if(f.kind==='trigger'){
          if(!keys(f,['kind','program','stepIndex','binding','batch'])||!int(f.stepIndex,0,source.programs[f.program].length-1))return false;
          const step=source.programs[f.program][f.stepIndex];return step.op==='trigger'&&f.batch?.visibility===step.visibility&&f.batch?.ownerId===f.binding.actorId&&validateTriggerBatch(f.batch,step.programs,maxItems);
        }return false;
      }))return false;
      if(flow.waiting===null)return false; // committed continuations must be paused, never half-executed
      const w=flow.waiting;
      if(!keys(w,['choiceId','ownerId','program','undo','options','binding'],['ordered'])||!id(w.choiceId)||!id(w.ownerId)||!exists(w.program)||!['allow','lock'].includes(w.undo)||!validBinding(w.binding)||!Array.isArray(w.options)||!w.options.length||w.options.length>maxItems||new Set(w.options.map(o=>o.id)).size!==w.options.length||!w.options.every(optionValid))return false;
      if(w.ordered===true){
        const f=flow.frames.at(-1);if(f.kind!=='ordered'||w.undo!=='lock'||w.ownerId!==f.ownerId||w.program!==source.programs[f.program][f.stepIndex].program||f.remaining.length<2||JSON.stringify(w.options)!==JSON.stringify(f.remaining.map(i=>f.options[i]))||JSON.stringify(w.binding)!==JSON.stringify(f.binding))return false;
      }else {const f=flow.frames.at(-1),step=f.kind==='program'?source.programs[f.program][f.pc-1]:null;if(own(w,'ordered')||step?.op!=='choose'||step.program!==w.program||step.undo!==w.undo||JSON.stringify(w.binding)!==JSON.stringify(f.binding))return false;}
      json(flow);return true;
    }catch{return false;}
  }
  const optionValid=o=>keys(o,['id','label'],['data'])&&id(o.id)&&typeof o.label==='string'&&o.label.length>=1&&o.label.length<=200;
  const push=(flow,f)=>{need(flow.frames.length<maxDepth,'PROGRAM_DEPTH_LIMIT');flow.frames.push(f);};
  const viewArgs=(state,binding,args)=>({state:json(state),binding:json(binding),args:json(args??{})});
  function choiceResult(result){
    const r=json(result);need(keys(r,['ownerId','options'])&&id(r.ownerId)&&Array.isArray(r.options)&&r.options.length<=maxItems&&r.options.every(optionValid)&&new Set(r.options.map(x=>x.id)).size===r.options.length,'INVALID_CHOICE_OPTIONS');return r;
  }
  function commitOrdered(flow,f,option,hooks){
    const step=source.programs[f.program][f.stepIndex],index=f.options.findIndex(o=>o.id===option.id);
    need(f.remaining.includes(index),'INVALID_OPTION');
    f.remaining=f.remaining.filter(i=>i!==index);
    // No option data, labels, or future candidates go into shared history.
    hooks.emit({kind:'ORDER_CHOICE_COMMITTED',audience:{type:'controllers',ids:[f.ownerId]},payload:{optionId:option.id,remaining:f.remaining.length,total:f.options.length}});
    push(flow,frame(step.program,{...f.binding,choice:{ownerId:f.ownerId,option:json(option)}}));
  }
  function execute(state,flow,hooks,initialUndo='allow'){
    need(obj(state)&&hooks&&typeof hooks.sample==='function'&&typeof hooks.emit==='function','INVALID_PROGRAM_CONTEXT');let undo=initialUndo;const locks=[];
    const stop=reason=>{undo='lock';locks.push(reason);for(const parent of [...flow.frames].reverse())if(parent.kind==='trigger'){stopTriggerBatch(parent.batch);emitTriggerBatch(parent.batch,hooks.emit,'EFFECT_BATCH_COMPLETED');}flow.frames.length=0;};
    if(hooks.isTerminal?.(state)===true)stop('terminal-state');
    while(flow.frames.length){
      const f=flow.frames.at(-1);
      if(f.kind==='each'){
        if(f.index===f.items.length){flow.frames.pop();continue;}
        const index=f.index++;push(flow,frame(f.program,{...f.binding,iteration:{index,value:json(f.items[index])}}));continue;
      }
      if(f.kind==='ordered'){
        if(!f.remaining.length){flow.frames.pop();continue;}
        need(flow.executed<maxSteps,'PROGRAM_STEP_LIMIT');flow.executed++;
        const step=source.programs[f.program][f.stepIndex],options=f.remaining.map(i=>f.options[i]);
        if(options.length===1){undo='lock';locks.push('ordered-choice-commit');commitOrdered(flow,f,options[0],hooks);continue;}
        flow.waiting={choiceId:flow.runId+'-'+(++flow.nextChoice),ownerId:f.ownerId,program:step.program,undo:'lock',options:json(options),binding:json(f.binding),ordered:true};
        return {flow:json(flow),undo,locks,executed:flow.executed};
      }
      if(f.kind==='trigger'){
        const step=source.programs[f.program][f.stepIndex],batch=f.batch;
        if(completeActive(batch))emitTriggerBatch(batch,hooks.emit,'EFFECT_COMPLETED');
        if(step.order==='live'&&batch.items.some(x=>x.status==='waiting')){
          const fresh=get('triggers',step.provider)(viewArgs(state,f.binding,step.args));const changed=refreshTriggerOrder(batch,fresh,{allowed:step.programs,maxItems,missing:step.missing});
          if(changed.skipped)emitTriggerBatch(batch,hooks.emit,'EFFECT_SKIPPED');if(changed.changed)emitTriggerBatch(batch,hooks.emit,'EFFECT_BATCH_ORDERED');
        }
        const job=startNextTrigger(batch);
        if(job===null){emitTriggerBatch(batch,hooks.emit,'EFFECT_BATCH_COMPLETED');flow.frames.pop();continue;}
        need(flow.executed<maxSteps,'PROGRAM_STEP_LIMIT');flow.executed++;
        emitTriggerBatch(batch,hooks.emit,'EFFECT_STARTED');push(flow,frame(job.program,{...f.binding,actorId:job.actorId,trigger:{key:job.key,actorId:job.actorId,data:json(job.data??null)}}));continue;
      }
      const steps=source.programs[f.program];if(f.pc===steps.length){flow.frames.pop();continue;}
      need(flow.executed<maxSteps,'PROGRAM_STEP_LIMIT');flow.executed++;
      const step=steps[f.pc++];const args=step.args??{};
      switch(step.op){
        case 'apply':{
          const result=get('effects',step.handler)({state,binding:json(f.binding),args:json(args),sample:hooks.sample,emit:hooks.emit,reject:fail,lock:reason=>{need(id(reason),'INVALID_LOCK');undo='lock';locks.push(reason);}});
          need(result===undefined,'EFFECT_MUST_BE_SYNCHRONOUS');if(hooks.isTerminal?.(state)===true)stop('terminal-state');break;
        }
        case 'call':push(flow,frame(step.program,f.binding));break;
        case 'branch':{
          const result=get('predicates',step.predicate)(viewArgs(state,f.binding,args));need(typeof result==='boolean','INVALID_PREDICATE_RESULT');const target=result?step.then:step.else;if(target)push(flow,frame(target,f.binding));break;
        }
        case 'each':{
          const list=json(get('lists',step.list)(viewArgs(state,f.binding,args)));need(Array.isArray(list)&&list.length<=maxItems,'INVALID_LIST_RESULT');push(flow,{kind:'each',program:step.program,index:0,items:list,binding:json(f.binding)});break;
        }
        case 'choose':{
          const c=choiceResult(get('choices',step.provider)(viewArgs(state,f.binding,args)));
          if(!c.options.length){need(step.empty==='skip','NO_LEGAL_OPTIONS');break;}
          if(c.options.length===1&&step.single==='auto'){
            if(step.undo==='lock'){undo='lock';locks.push('choice-commit');}
            push(flow,frame(step.program,{...f.binding,choice:{ownerId:c.ownerId,option:json(c.options[0])}}));break;
          }
          flow.waiting={choiceId:flow.runId+'-'+(++flow.nextChoice),ownerId:c.ownerId,program:step.program,undo:step.undo,options:c.options,binding:json(f.binding)};
          return {flow:json(flow),undo,locks,executed:flow.executed};
        }
        case 'choose-order':{
          const c=choiceResult(get('choices',step.provider)(viewArgs(state,f.binding,args)));
          if(!c.options.length){need(step.empty==='skip','NO_LEGAL_OPTIONS');break;}
          push(flow,{kind:'ordered',program:f.program,stepIndex:f.pc-1,binding:json(f.binding),ownerId:c.ownerId,options:c.options,remaining:c.options.map((_,i)=>i)});
          break;
        }
        case 'trigger':{
          const jobs=get('triggers',step.provider)(viewArgs(state,f.binding,args));
          const batch=createTriggerBatch({batchId:flow.runId+'-batch-'+(++flow.nextBatch),ownerId:f.binding.actorId,visibility:step.visibility,jobs,allowed:step.programs,maxItems});
          emitTriggerBatch(batch,hooks.emit,'EFFECT_BATCH_STARTED');push(flow,{kind:'trigger',program:f.program,stepIndex:f.pc-1,binding:json(f.binding),batch});break;
        }
        case 'stop':{
          stop(step.reason);break;
        }
        case 'lock':undo='lock';locks.push(step.reason);break;
      }
    }
    return {flow:null,undo,locks,executed:flow.executed};
  }
  return Object.freeze({
    id:source.id,version:source.version,programIds:Object.freeze([...programIds]),
    validateFlow:validFlow,
    start({state,program,runId,actorId,input={},hooks}){
      need(exists(program)&&id(runId)&&runId.length<=60&&id(actorId),'INVALID_PROGRAM_START');
      const flow={catalogId:source.id,catalogVersion:source.version,runId,ownerId:actorId,frames:[frame(program,{actorId,input:json(input)})],waiting:null,nextChoice:0,nextBatch:0,executed:0};
      return execute(state,flow,hooks);
    },
    answer({state,flow,actorId,choiceId,optionId,hooks}){
      need(validFlow(flow)&&flow!==null,'INVALID_CONTINUATION');const next=json(flow),w=next.waiting;
      need(w.choiceId===choiceId,'CHOICE_MISMATCH');need(w.ownerId===actorId,'NOT_CHOICE_OWNER');const option=w.options.find(o=>o.id===optionId);need(option,'INVALID_OPTION');
      next.waiting=null;
      if(w.ordered)commitOrdered(next,next.frames.at(-1),option,hooks);
      else push(next,frame(w.program,{...w.binding,choice:{ownerId:actorId,option:json(option)}}));
      const result=execute(state,next,hooks,w.undo);if(w.undo==='lock')result.locks.unshift(w.ordered?'ordered-choice-commit':'choice-commit');return result;
    },
    projectTriggers(flow,viewerId){
      need(validFlow(flow),'INVALID_CONTINUATION');if(flow===null)return [];
      return flow.frames.filter(f=>f.kind==='trigger').map(f=>projectTriggerBatch(f.batch,viewerId)).filter(Boolean);
    },
    project(flow,viewerId){
      need(validFlow(flow),'INVALID_CONTINUATION');if(flow===null)return null;const w=flow.waiting;
      const f=flow.frames.at(-1),step=source.programs[f.program][w.ordered?f.stepIndex:f.pc-1];
      return {choiceId:w.choiceId,ownerId:w.ownerId,depth:flow.frames.length,undo:w.undo,...(viewerId===w.ownerId?{options:w.options.map(({id,label})=>({id,label})),...(w.ordered?{ordered:{target:step.target,prompt:step.prompt,warning:step.warning,remaining:f.remaining.length,total:f.options.length}}:step.presentation?{presentation:json(step.presentation)}:{})}:{})};
    }
  });
}
