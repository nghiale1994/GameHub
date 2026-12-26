import { copyJson } from '../engine/codec.js';
import { RuleError } from './programs.js';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const integer=x=>Number.isSafeInteger(x);
const own=(x,k)=>Object.hasOwn(x,k);
const fail=code=>{throw new RuleError(code);};
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
/** Domain-neutral bounded integer resources, one atomic delta batch. */
export function createResourceRules(raw){
  const spec=copyJson(raw);if(!object(spec)||!Object.keys(spec).length||!Object.entries(spec).every(([k,v])=>id(k)&&object(v)&&Object.keys(v).sort().join(',')==='max,min'&&integer(v.min)&&integer(v.max)&&v.min<=v.max))fail('INVALID_RESOURCE_SCHEMA');
  function valid(accounts){return object(accounts)&&Object.entries(accounts).every(([actor,balances])=>id(actor)&&object(balances)&&Object.keys(balances).length===Object.keys(spec).length&&Object.entries(spec).every(([k,rule])=>own(balances,k)&&integer(balances[k])&&balances[k]>=rule.min&&balances[k]<=rule.max));}
  function apply(accounts,deltas){
    if(!valid(accounts)||!Array.isArray(deltas)||!deltas.length)fail('INVALID_RESOURCE_BATCH');const next=copyJson(accounts),sum=new Map();
    for(const d of deltas){if(!object(d)||Object.keys(d).sort().join(',')!=='actorId,amount,resourceId'||!id(d.actorId)||!id(d.resourceId)||!own(next,d.actorId)||!own(spec,d.resourceId)||!integer(d.amount))fail('INVALID_RESOURCE_DELTA');const k=d.actorId+'\0'+d.resourceId,amount=(sum.get(k)??0)+d.amount;if(!integer(amount))fail('RESOURCE_OVERFLOW');sum.set(k,amount);}
    const changes=[];
    for(const [k,delta] of sum){const [actorId,resourceId]=k.split('\0'),before=next[actorId][resourceId],after=before+delta;if(!integer(after))fail('RESOURCE_OVERFLOW');const rule=spec[resourceId];if(after<rule.min)fail('INSUFFICIENT_RESOURCE');if(after>rule.max)fail('RESOURCE_CAPACITY');next[actorId][resourceId]=after;changes.push({actorId,resourceId,before,after});}
    return {accounts:next,changes};
  }
  function set(accounts,values){
    if(!valid(accounts)||!Array.isArray(values)||!values.length)fail('INVALID_RESOURCE_BATCH');
    const next=copyJson(accounts),seen=new Set(),changes=[];
    for(const v of values){
      if(!object(v)||Object.keys(v).sort().join(',')!=='actorId,resourceId,value'||!id(v.actorId)||!id(v.resourceId)||!own(next,v.actorId)||!own(spec,v.resourceId)||!integer(v.value))fail('INVALID_RESOURCE_VALUE');
      const key=v.actorId+'\0'+v.resourceId,rule=spec[v.resourceId];
      if(seen.has(key))fail('DUPLICATE_RESOURCE_VALUE');seen.add(key);
      if(v.value<rule.min)fail('INSUFFICIENT_RESOURCE');if(v.value>rule.max)fail('RESOURCE_CAPACITY');
      const before=next[v.actorId][v.resourceId];next[v.actorId][v.resourceId]=v.value;
      changes.push({actorId:v.actorId,resourceId:v.resourceId,before,after:v.value});
    }
    return {accounts:next,changes};
  }
  return Object.freeze({validate:valid,apply,set,canApply(accounts,deltas){try{apply(accounts,deltas);return true;}catch(e){if(e instanceof RuleError&&['INSUFFICIENT_RESOURCE','RESOURCE_CAPACITY'].includes(e.code))return false;throw e;}}});
}
