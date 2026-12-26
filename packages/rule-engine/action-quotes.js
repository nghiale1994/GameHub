import { copyJson } from '../engine/codec.js';
import { RuleError } from './programs.js';
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const exact=(x,required,optional=[])=>obj(x)&&required.every(k=>Object.hasOwn(x,k))&&Object.keys(x).every(k=>required.includes(k)||optional.includes(k));
const need=(ok,code)=>{if(!ok)throw new RuleError(code);};
const distinct=a=>new Set(a).size===a.length;
const type=v=>typeof v==='boolean'?'boolean':Number.isSafeInteger(v)?'integer':null;

/** Resolve named action facts against the same PRE-payment authority snapshot.
 * Only legal cost, undo and randomness hints are public. Named facts used by
 * programs are server-only; no trace, candidate sample or client quote. */
export function compileActionQuotes(raw,{actions,resources,queries=null,queryDefinitions=[]}){
  need(Array.isArray(actions)&&obj(resources)&&Array.isArray(queryDefinitions),'INVALID_ACTION_QUOTES');
  const data=copyJson(raw),plans=new Map(),kinds=new Set(actions.map(a=>a.kind)),queryTypes=new Map(queryDefinitions.map(q=>[q.id,q.type]));
  need(Array.isArray(data)&&data.length>0&&data.length<=256,'INVALID_ACTION_QUOTES');
  for(const p of data){
    need(exact(p,['kind','values','costs','require'],['randomness'])&&kinds.has(p.kind)&&!plans.has(p.kind)&&Array.isArray(p.values)&&p.values.length>0&&p.values.length<=64&&p.values.every(v=>exact(v,['id','base'],['query'])&&id(v.id)&&type(v.base)!==null&&(!Object.hasOwn(v,'query')||queries&&queryTypes.get(v.query)===type(v.base)))&&distinct(p.values.map(v=>v.id)),'INVALID_ACTION_QUOTE_PLAN');
    const values=new Map(p.values.map(v=>[v.id,v]));
    need(Array.isArray(p.costs)&&p.costs.every(c=>exact(c,['resourceId','value'])&&id(c.resourceId)&&Object.hasOwn(resources,c.resourceId)&&type(values.get(c.value)?.base)==='integer'&&values.get(c.value).base>=0)&&distinct(p.costs.map(c=>c.resourceId)),'INVALID_ACTION_QUOTE_COST');
    need(Array.isArray(p.require)&&distinct(p.require)&&p.require.every(k=>type(values.get(k)?.base)==='boolean'),'INVALID_ACTION_QUOTE_GUARD');
    if(Object.hasOwn(p,'randomness')){
      const r=p.randomness;
      need(exact(r,['value','whenTrue','undoOnTrue'],['labelWhenTrue'])&&(!Object.hasOwn(r,'labelWhenTrue')||typeof r.labelWhenTrue==='string'&&r.labelWhenTrue.length>0&&r.labelWhenTrue.length<=200)&&type(values.get(r.value)?.base)==='boolean'&&['roll','sample'].includes(r.whenTrue)&&['allow','lock'].includes(r.undoOnTrue),'INVALID_ACTION_QUOTE_RANDOMNESS');
    }
    plans.set(p.kind,p);
  }
  function resolve({state,kind,actorId,targetId=null,existingCosts=[]}){
    const p=plans.get(kind);need(p&&obj(state)&&id(actorId)&&(targetId===null||id(targetId))&&Array.isArray(existingCosts),'INVALID_ACTION_QUOTE_CONTEXT');
    // The plan owns one resource quote for each listed resource. A provider
    // can add distinct costs, never double-charge a resource by accident.
    need(existingCosts.every(c=>obj(c)&&c.actorId===actorId&&!p.costs.some(x=>x.resourceId===c.resourceId)),'ACTION_QUOTE_COST_COLLISION');
    const values={};
    for(const v of p.values){
      const value=Object.hasOwn(v,'query')?queries.resolve({query:v.query,state:copyJson(state),base:v.base,context:{actorId,targetId,kind}}).value:v.base;
      need(type(value)===type(v.base),'INVALID_ACTION_QUOTE_VALUE');values[v.id]=value;
    }
    const enabled=p.require.every(k=>values[k]===true);
    if(!enabled)return {enabled:false,values};
    const costs=p.costs.flatMap(c=>{
      const amount=values[c.value];need(Number.isSafeInteger(amount)&&amount>=0,'INVALID_ACTION_QUOTE_AMOUNT');
      return amount===0?[]:[{actorId,resourceId:c.resourceId,amount:-amount}];
    });
    const hints=p.randomness?{randomness:values[p.randomness.value]?p.randomness.whenTrue:'none',undo:values[p.randomness.value]?p.randomness.undoOnTrue:'allow',...(values[p.randomness.value]&&p.randomness.labelWhenTrue?{randomnessLabel:p.randomness.labelWhenTrue}:{})}:{};
    return {enabled:true,values,costs,...hints};
  }
  return Object.freeze({has:kind=>plans.has(kind),resolve});
}
