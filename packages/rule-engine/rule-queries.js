import { copyJson } from '../engine/codec.js';
import { RuleError } from './programs.js';

const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const key=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const exact=(x,required,optional=[])=>object(x)&&required.every(k=>Object.hasOwn(x,k))&&Object.keys(x).every(k=>required.includes(k)||optional.includes(k));
const need=(ok,code)=>{if(!ok)throw new RuleError(code);};
const integer=Number.isSafeInteger;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const json=x=>{try{return copyJson(x);}catch{throw new RuleError('INVALID_QUERY_DATA');}};
const unique=xs=>new Set(xs).size===xs.length;
const ops={integer:['set','add','multiply','min','max'],boolean:['set','and','or']};
const typed=(type,v)=>type==='integer'?integer(v):typeof v==='boolean';

/** Stateless derived rule values. All eligible instances are discovered from
 * the same authority snapshot. No mutation, random draws, asynchronous hooks,
 * hidden-to-public projection, implicit stacking, or automatic phase changes.
 */
export function compileRuleQueries(raw,{sources,predicates={},values={}}={}){
  const data=json(raw);
  need(exact(data,['schemaVersion','queries','modifiers'])&&data.schemaVersion===1&&Array.isArray(data.queries)&&data.queries.length>0&&data.queries.length<=256&&Array.isArray(data.modifiers)&&data.modifiers.length<=4096,'INVALID_QUERY_CATALOG');
  const registry=table=>{need(object(table)&&Object.entries(table).every(([k,v])=>key(k)&&typeof v==='function'),'INVALID_QUERY_HANDLERS');return Object.freeze({...table});};
  need(typeof sources==='function','MISSING_QUERY_SOURCES');const guards=registry(predicates),calculators=registry(values),queries=new Map(),modifiers=new Map();
  for(const q of data.queries){
    need(exact(q,['id','type','layers','groups'],['bounds'])&&key(q.id)&&!queries.has(q.id)&&['integer','boolean'].includes(q.type)&&Array.isArray(q.layers)&&q.layers.length>0&&q.layers.length<=32&&Array.isArray(q.groups)&&q.groups.length<=128,'INVALID_QUERY_DEFINITION');
    need(q.type==='integer'?exact(q.bounds,['min','max','mode'])&&integer(q.bounds.min)&&integer(q.bounds.max)&&q.bounds.min<=q.bounds.max&&['clamp','reject'].includes(q.bounds.mode):!Object.hasOwn(q,'bounds'),'INVALID_QUERY_BOUNDS');
    const layerIds=new Set(),groupIds=new Set();
    for(const l of q.layers){
      need(exact(l,['id','operations'])&&key(l.id)&&!layerIds.has(l.id)&&Array.isArray(l.operations)&&l.operations.length>0&&unique(l.operations)&&l.operations.every(o=>ops[q.type].includes(o)),'INVALID_QUERY_LAYER');layerIds.add(l.id);
    }
    for(const g of q.groups){
      need(exact(g,['id','layer','mode'])&&key(g.id)&&!groupIds.has(g.id)&&layerIds.has(g.layer)&&['exclusive','highest-priority'].includes(g.mode),'INVALID_QUERY_GROUP');groupIds.add(g.id);
    }
    queries.set(q.id,q);
  }
  for(const m of data.modifiers){
    need(exact(m,['id','query','layer','priority','operation'],['group','when','value','compute'])&&key(m.id)&&!modifiers.has(m.id)&&key(m.query)&&queries.has(m.query)&&integer(m.priority)&&Math.abs(m.priority)<=1000000,'INVALID_MODIFIER_DEFINITION');
    const q=queries.get(m.query),l=q.layers.find(l=>l.id===m.layer);
    need(l&&l.operations.includes(m.operation)&&(!Object.hasOwn(m,'group')||q.groups.some(g=>g.id===m.group&&g.layer===m.layer)),'INVALID_MODIFIER_LAYER');
    need(!Object.hasOwn(m,'when')||key(m.when)&&Object.hasOwn(guards,m.when),'UNKNOWN_MODIFIER_GUARD');
    const literal=Object.hasOwn(m,'value'),dynamic=Object.hasOwn(m,'compute');
    need(literal!==dynamic&&(literal?typed(q.type,m.value):key(m.compute)&&Object.hasOwn(calculators,m.compute)),'INVALID_MODIFIER_VALUE');
    modifiers.set(m.id,m);
  }
  function resolve({query,state,base,context={}}){
    const q=queries.get(query);need(q,'UNKNOWN_RULE_QUERY');need(object(state)&&object(context)&&typed(q.type,base),'INVALID_QUERY_INPUT');
    const snapshot=json(state),facts=json(context);
    const args=instance=>({query,base,state:json(snapshot),context:json(facts),...(instance?{instance:json(instance)}:{})});
    const found=json(sources(args()));
    need(Array.isArray(found)&&found.length<=1024&&found.every(s=>exact(s,['id','modifierId'],['data'])&&key(s.id)&&key(s.modifierId)&&modifiers.has(s.modifierId)&&modifiers.get(s.modifierId).query===query)&&unique(found.map(s=>s.id)),'INVALID_MODIFIER_SOURCES');
    const candidates=found.map(instance=>({instance,def:modifiers.get(instance.modifierId)})).sort((a,b)=>cmp(a.instance.id,b.instance.id));
    const eligible=candidates.filter(({instance,def})=>{
      if(!Object.hasOwn(def,'when'))return true;
      const yes=guards[def.when](args(instance));need(typeof yes==='boolean','INVALID_MODIFIER_GUARD_RESULT');return yes;
    });
    // Group policy is evaluated on eligible sources only, before arithmetic.
    // A tie at the highest priority is an error; never silently use input order.
    const chosen=new Set(eligible.filter(x=>!Object.hasOwn(x.def,'group')).map(x=>x.instance.id));
    for(const group of q.groups){
      const list=eligible.filter(x=>x.def.group===group.id).sort((a,b)=>b.def.priority-a.def.priority||cmp(a.instance.id,b.instance.id));
      if(!list.length)continue;
      need(group.mode==='exclusive'?list.length===1:list.length===1||list[0].def.priority!==list[1].def.priority,'MODIFIER_GROUP_CONFLICT');
      chosen.add(list[0].instance.id);
    }
    const ordered=eligible.filter(x=>chosen.has(x.instance.id)).sort((a,b)=>q.layers.findIndex(l=>l.id===a.def.layer)-q.layers.findIndex(l=>l.id===b.def.layer)||a.def.priority-b.def.priority||cmp(a.instance.id,b.instance.id));
    // Equal-priority commutative modifiers may stack; a mixed arithmetic order
    // or multiple overrides must be encoded with distinct explicit priorities.
    for(let i=1;i<ordered.length;i++){
      const a=ordered[i-1].def,b=ordered[i].def;
      if(a.layer===b.layer&&a.priority===b.priority)need(a.operation===b.operation&&a.operation!=='set','AMBIGUOUS_MODIFIER_ORDER');
    }
    let value=base;const trace=[];
    for(const {instance,def} of ordered){
      const operand=Object.hasOwn(def,'value')?def.value:calculators[def.compute](args(instance));
      need(typed(q.type,operand),'INVALID_MODIFIER_VALUE_RESULT');const before=value;
      switch(def.operation){
        case 'set':value=operand;break;
        case 'add':value+=operand;break;
        case 'multiply':value*=operand;break;
        case 'min':value=Math.min(value,operand);break;
        case 'max':value=Math.max(value,operand);break;
        case 'and':value=value&&operand;break;
        case 'or':value=value||operand;break;
      }
      need(typed(q.type,value),'QUERY_ARITHMETIC_OVERFLOW');
      trace.push({instanceId:instance.id,modifierId:def.id,layer:def.layer,operation:def.operation,before,operand,after:value});
    }
    if(q.type==='integer'&&(value<q.bounds.min||value>q.bounds.max)){
      need(q.bounds.mode==='clamp','QUERY_OUT_OF_BOUNDS');const before=value;
      value=Math.max(q.bounds.min,Math.min(q.bounds.max,value));trace.push({operation:'clamp',before,after:value});
    }
    // trace is private authority diagnostics; callers choose what is safe to show.
    return {value,trace};
  }
  return Object.freeze({queryIds:Object.freeze([...queries.keys()]),modifierIds:Object.freeze([...modifiers.keys()]),resolve});
}
