import test from 'node:test';
import assert from 'node:assert/strict';
import { compileRuleQueries } from '../packages/rule-engine/index.js';

const layer=(id,...operations)=>({id,operations});
const baseCatalog={schemaVersion:1,queries:[
  {id:'cost',type:'integer',bounds:{min:0,max:20,mode:'clamp'},layers:[layer('base','set'),layer('adjust','add'),layer('scale','multiply'),layer('cap','min','max')],groups:[{id:'discount',layer:'adjust',mode:'highest-priority'}]},
  {id:'allowed',type:'boolean',layers:[layer('permission','or'),layer('restriction','and')],groups:[]}
],modifiers:[
  {id:'replace',query:'cost',layer:'base',priority:0,operation:'set',value:4,when:'matches'},
  {id:'bonus',query:'cost',layer:'adjust',priority:1,operation:'add',compute:'amount'},
  {id:'low',query:'cost',layer:'adjust',priority:2,operation:'add',value:-1,group:'discount'},
  {id:'high',query:'cost',layer:'adjust',priority:3,operation:'add',value:-3,group:'discount'},
  {id:'double',query:'cost',layer:'scale',priority:0,operation:'multiply',value:2},
  {id:'cap',query:'cost',layer:'cap',priority:0,operation:'min',value:10},
  {id:'permit',query:'allowed',layer:'permission',priority:0,operation:'or',value:true},
  {id:'deny',query:'allowed',layer:'restriction',priority:0,operation:'and',value:false}
]};
const source=(modifierId,id=modifierId,data={})=>({id,modifierId,data});
const rules=(catalog=baseCatalog,overrides={})=>compileRuleQueries(catalog,{
  sources:({state,query})=>state[query]??[],
  predicates:{matches:({context,instance})=>context.actor===instance.data.actor},
  values:{amount:({instance})=>instance.data.amount},
  ...overrides
});
const resolve=(engine,state,base=5,context={actor:'a'},query='cost')=>engine.resolve({query,state,base,context});

test('derived modifiers: snapshot conditions, explicit stacking, layers, clamp and live removal',()=>{
  const e=rules(),state={cost:[source('replace','c',{actor:'a'}),source('bonus','b',{amount:2}),source('bonus','a',{amount:1}),source('low'),source('high'),source('double'),source('cap')]};
  const before=structuredClone(state),result=resolve(e,state);
  assert.equal(result.value,8);assert.deepEqual(result.trace.map(t=>t.instanceId),['c','a','b','high','double','cap']);assert.deepEqual(state,before);
  assert.equal(resolve(e,{cost:state.cost.toReversed()}).value,8);
  assert.equal(resolve(e,state,5,{actor:'b'}).value,10);
  assert.equal(resolve(e,{cost:state.cost.filter(x=>x.modifierId!=='high')}).value,10);
  assert.equal(resolve(e,{cost:[source('high')]},0).value,0);
  assert.equal(resolve(e,{allowed:[source('deny'),source('permit')]},false,{},'allowed').value,false);
  assert.equal(resolve(e,{allowed:[source('permit')]},false,{},'allowed').value,true);
});

test('query catalogs reject bad references, operator type, ambiguous ordering and unsafe sources',()=>{
  let catalog=structuredClone(baseCatalog);catalog.modifiers[0].when='missing';assert.throws(()=>rules(catalog),{code:'UNKNOWN_MODIFIER_GUARD'});
  catalog=structuredClone(baseCatalog);catalog.modifiers[0].value=false;assert.throws(()=>rules(catalog),{code:'INVALID_MODIFIER_VALUE'});
  catalog=structuredClone(baseCatalog);catalog.modifiers[0].layer='missing';assert.throws(()=>rules(catalog),{code:'INVALID_MODIFIER_LAYER'});
  assert.throws(()=>resolve(rules(),{cost:[source('low','same'),source('high','same')]}),{code:'INVALID_MODIFIER_SOURCES'});
  assert.throws(()=>resolve(rules(),{cost:[source('permit')]}),{code:'INVALID_MODIFIER_SOURCES'});
  assert.throws(()=>resolve(rules(),{cost:[source('high','a'),source('high','b')]}),{code:'MODIFIER_GROUP_CONFLICT'});
  catalog=structuredClone(baseCatalog);catalog.queries[0].groups[0].mode='exclusive';assert.throws(()=>resolve(rules(catalog),{cost:[source('high'),source('low')]}),{code:'MODIFIER_GROUP_CONFLICT'});
  const conflicting={cost:[source('replace','a',{actor:'a'}),source('replace','b',{actor:'a'})]};
  assert.throws(()=>resolve(rules(),conflicting),{code:'AMBIGUOUS_MODIFIER_ORDER'});
  assert.throws(()=>resolve(rules(),{cost:[source('double')]},Number.MAX_SAFE_INTEGER),{code:'QUERY_ARITHMETIC_OVERFLOW'});
  assert.throws(()=>resolve(rules(),{cost:[source('bonus','a',{amount:'1'})]}),{code:'INVALID_MODIFIER_VALUE_RESULT'});
  catalog=structuredClone(baseCatalog);catalog.queries[0].bounds.mode='reject';
  assert.throws(()=>resolve(rules(catalog),{cost:[source('high')]},0),{code:'QUERY_OUT_OF_BOUNDS'});
});

test('query callbacks receive isolated state and context; returning promises is rejected',()=>{
  const original={cost:[source('bonus','a',{amount:2})],secret:7},context={actor:'a'};
  const e=rules(baseCatalog,{values:{amount:({state,context,instance})=>{state.secret=99;context.actor='b';instance.data.amount=77;return 2;}}});
  assert.equal(resolve(e,original,5,context).value,7);assert.equal(original.secret,7);assert.equal(context.actor,'a');assert.equal(original.cost[0].data.amount,2);
  assert.throws(()=>resolve(rules(baseCatalog,{sources:async()=>[]}),original),{code:'INVALID_QUERY_DATA'});
  assert.throws(()=>resolve(rules(baseCatalog,{predicates:{matches:()=>1}}),{cost:[source('replace')]}),{code:'INVALID_MODIFIER_GUARD_RESULT'});
});

test('seeded combinations check permutation invariance and independent integer oracle (500 cases)',()=>{
  let seed=427711;const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>8)%n;};
  const e=rules(),patterns=new Set();
  for(let i=0;i<500;i++){
    const base=rand(21),bonuses=Array.from({length:rand(9)},(_,j)=>source('bonus','b'+j,{amount:rand(9)-4}));
    const high=rand(2)===1,low=rand(2)===1,double=rand(2)===1,cap=rand(2)===1,replace=rand(2)===1;
    patterns.add([high,low,double,cap,replace].map(Number).join(''));
    const cost=[...bonuses,...(high?[source('high')]:[]),...(low?[source('low')]:[]),...(double?[source('double')]:[]),...(cap?[source('cap')]:[]),...(replace?[source('replace','r',{actor:'a'})]:[])];
    let expected=(replace?4:base)+bonuses.reduce((sum,b)=>sum+b.data.amount,0)-(high?3:low?1:0);
    if(double)expected*=2;if(cap)expected=Math.min(10,expected);expected=Math.max(0,Math.min(20,expected));
    const first=resolve(e,{cost},base);assert.equal(first.value,expected,'case '+i);
    for(let j=cost.length-1;j>0;j--){const k=rand(j+1);[cost[j],cost[k]]=[cost[k],cost[j]];}
    assert.deepEqual(resolve(e,{cost},base),first,'permutation '+i);
  }
  assert.equal(patterns.size,32,'all five modifier flags combine');
});
