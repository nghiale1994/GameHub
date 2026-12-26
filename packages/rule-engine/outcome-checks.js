import { copyJson } from '../engine/codec.js';
import { RuleError } from './programs.js';
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const need=(ok,code)=>{if(!ok)throw new RuleError(code);};
/** Evaluate explicit authored terminal conditions only at declared mutation
 * boundaries. Highest distinct priority wins if more than one condition holds. */
export function compileOutcomeChecks(raw,{predicates,effects}){
  const rows=copyJson(raw);
  need(Array.isArray(rows)&&rows.length>0&&rows.length<=128,'INVALID_OUTCOME_CHECKS');
  const ids=new Set(),priorities=new Set();
  for(const r of rows){
    need(obj(r)&&Object.keys(r).sort().join(',')==='after,outcome,predicate,priority'&&id(r.outcome)&&r.outcome!=='round-limit'&&!ids.has(r.outcome)&&id(r.predicate)&&typeof predicates[r.predicate]==='function'&&Object.hasOwn(predicates,r.predicate)&&Number.isSafeInteger(r.priority)&&!priorities.has(r.priority)&&(r.after==='all'||Array.isArray(r.after)&&r.after.length>0&&new Set(r.after).size===r.after.length&&r.after.every(k=>id(k)&&effects.includes(k))),'INVALID_OUTCOME_CHECK');
    ids.add(r.outcome);priorities.add(r.priority);
  }
  rows.sort((a,b)=>b.priority-a.priority);
  function resolve({state,binding,handler}){
    if(!state.identity||!state.phase||state.phase.kind==='ended')return null;
    const matched=[];
    for(const r of rows){
      if(r.after!=='all'&&!r.after.includes(handler))continue;
      const yes=predicates[r.predicate]({state:copyJson(state),binding:copyJson(binding),args:{handler}});
      need(typeof yes==='boolean','INVALID_OUTCOME_PREDICATE');if(yes)matched.push(r.outcome);
    }
    return matched[0]??null;
  }
  return Object.freeze({resolve});
}
