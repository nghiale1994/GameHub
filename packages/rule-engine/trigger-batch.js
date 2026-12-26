import { copyJson } from '../engine/codec.js';
import { RuleError } from './programs.js';
const ID=/^[A-Za-z0-9_-]{1,100}$/;
const KEY=/^[A-Za-z0-9_:-]{1,220}$/;
const id=x=>typeof x==='string'&&ID.test(x);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const keys=(o,required,optional=[])=>obj(o)&&required.every(k=>Object.hasOwn(o,k))&&Object.keys(o).every(k=>required.includes(k)||optional.includes(k));
const unique=a=>Array.isArray(a)&&new Set(a).size===a.length;
const fail=code=>{throw new RuleError(code);};
const jobValid=(job,allowed)=>keys(job,['key','actorId','program'],['data'])&&typeof job.key==='string'&&KEY.test(job.key)&&id(job.actorId)&&allowed.includes(job.program);
const statuses=['waiting','processing','done','skipped'];
export function validateTriggerJobs(raw,allowed,maxItems){
  const jobs=copyJson(raw);
  if(!Array.isArray(jobs)||jobs.length>maxItems||!unique(jobs.map(j=>j?.key))||!jobs.every(j=>jobValid(j,allowed)))fail('INVALID_TRIGGER_JOBS');return jobs;
}
export function createTriggerBatch({batchId,ownerId,visibility,jobs,allowed,maxItems}){
  if(!id(batchId)||batchId.length>85||!id(ownerId)||!['public','owner','hidden'].includes(visibility))fail('INVALID_TRIGGER_BATCH');
  return {batchId,ownerId,visibility,active:null,items:validateTriggerJobs(jobs,allowed,maxItems).map((job,i)=>({itemId:batchId+'-'+(i+1),job,status:'waiting'}))};
}
export function validateTriggerBatch(batch,allowed,maxItems){
  try{
    return keys(batch,['batchId','ownerId','visibility','active','items'])&&id(batch.batchId)&&batch.batchId.length<=85&&id(batch.ownerId)&&['public','owner','hidden'].includes(batch.visibility)&&Array.isArray(batch.items)&&batch.items.length<=maxItems&&unique(batch.items.map(x=>x?.itemId))&&unique(batch.items.map(x=>x?.job?.key))&&batch.items.every(x=>keys(x,['itemId','job','status'])&&id(x.itemId)&&x.itemId.startsWith(batch.batchId+'-')&&jobValid(x.job,allowed)&&statuses.includes(x.status))&&(batch.active===null?batch.items.every(x=>x.status!=='processing'):batch.items.filter(x=>x.status==='processing'&&x.itemId===batch.active).length===1&&batch.items.filter(x=>x.status==='processing').length===1)&&(copyJson(batch),true);
  }catch{return false;}
}
function summary(b){
  const items=b.items.map(x=>({itemId:x.itemId,actorId:x.job.actorId,status:x.status})),groups=new Map();
  for(const x of items){if(!groups.has(x.actorId))groups.set(x.actorId,[]);groups.get(x.actorId).push(x.status);}
  const actorStatuses=[...groups].map(([actorId,states])=>({actorId,status:states.includes('processing')?'processing':states.includes('waiting')?'waiting':'done',completed:states.filter(s=>s==='done').length,skipped:states.filter(s=>s==='skipped').length,total:states.length}));
  return {batchId:b.batchId,items,actorStatuses};
}
export function projectTriggerBatch(b,viewerId){return b.visibility==='public'||b.visibility==='owner'&&viewerId===b.ownerId?summary(b):null;}
export function emitTriggerBatch(b,emit,kind){if(b.visibility==='hidden')return;emit({kind,audience:b.visibility==='public'?{type:'public'}:{type:'controllers',ids:[b.ownerId]},payload:summary(b)});}
export function completeActive(b){if(b.active===null)return false;const x=b.items.find(x=>x.itemId===b.active&&x.status==='processing');if(!x)fail('INVALID_TRIGGER_BATCH');x.status='done';b.active=null;return true;}
/** Refresh only waiting identities; initial candidates and immutable job binding
 * stay frozen. Newly eligible jobs do not join a batch already in progress. */
export function refreshTriggerOrder(b,fresh,{allowed,maxItems,missing}){
  const jobs=validateTriggerJobs(fresh,allowed,maxItems),byKey=new Map(jobs.map(x=>[x.key,x]));if(b.active!==null)fail('TRIGGER_ALREADY_ACTIVE');
  const waiting=b.items.filter(x=>x.status==='waiting'),fixed=b.items.filter(x=>x.status!=='waiting'),waitingByKey=new Map(waiting.map(x=>[x.job.key,x]));
  const skipped=[];for(const x of waiting){const now=byKey.get(x.job.key);if(!now){if(missing==='reject')fail('TRIGGER_SOURCE_MISSING');x.status='skipped';skipped.push(x);continue;}if(now.actorId!==x.job.actorId||now.program!==x.job.program)fail('TRIGGER_IDENTITY_CHANGED');}
  const ordered=jobs.flatMap(j=>{const x=waitingByKey.get(j.key);return x&&x.status==='waiting'?[x]:[];});
  const next=[...fixed,...skipped,...ordered],changed=next.some((x,i)=>x.itemId!==b.items[i]?.itemId);b.items=next;return {changed,skipped:skipped.length};
}
export function startNextTrigger(b){if(b.active!==null)fail('TRIGGER_ALREADY_ACTIVE');const x=b.items.find(x=>x.status==='waiting');if(!x)return null;x.status='processing';b.active=x.itemId;return copyJson(x.job);}
export function stopTriggerBatch(b){completeActive(b);for(const x of b.items)if(x.status==='waiting')x.status='skipped';}
/** Resolve content abilities from the currently eligible instance list supplied
 * by the domain. Order follows that list; no content or rule-specific IDs here. */
export function createCatalogTriggerProvider({content,trigger,instances,eligible=()=>true}){
  if(!content||typeof content.triggered!=='function'||!id(trigger)||typeof instances!=='function'||typeof eligible!=='function')fail('INVALID_TRIGGER_PROVIDER');
  return context=>{
    const active=copyJson(instances({...context,state:copyJson(context.state)}));if(!Array.isArray(active))fail('INVALID_TRIGGER_INPUT');
    return content.triggered(trigger,active).filter(a=>eligible({ability:copyJson(a),state:copyJson(context.state),binding:copyJson(context.binding),args:copyJson(context.args)})===true).map(a=>({key:a.instanceId+':'+a.abilityId,actorId:a.actorId,program:a.program,data:{instanceId:a.instanceId,definitionId:a.definitionId,abilityId:a.abilityId,trigger}}));
  };
}
