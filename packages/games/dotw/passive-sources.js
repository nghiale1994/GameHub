import { canonicalJson,copyJson } from '../../engine/codec.js';
import { RuleError } from '../../rule-engine/programs.js';
import { resolveEffectArgs } from '../../rule-engine/domain-effects.js';

const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const unique=a=>Array.isArray(a)&&new Set(a).size===a.length;
const exact=(x,required,optional=[])=>obj(x)&&required.every(k=>Object.hasOwn(x,k))&&Object.keys(x).every(k=>required.includes(k)||optional.includes(k));
const need=(ok,code)=>{if(!ok)throw new RuleError(code);};
const cmp=(a,b)=>a<b?-1:a>b?1:0;
export const passiveTriggerProvider='dotw-passive-jobs';

/** Bind independent game-authored passives to revealed card instances and the
 * existing typed rule-query catalog. No underlying card powers are embedded.
 * Lifetime is derived from the actual round and zone, never a player toggle.
 * With persistent sources (solo) a card lasts as long as it lies in its live zone.
 */
export function compileDotwPassiveSources({definition,bindings,flowKey,baseQueries,borrowedCard=null,persistent=false}){
  const rows=copyJson(bindings),cards=definition.content?.collections?.cards,modifiers=definition.ruleQueries?.modifiers??[];
  need(Array.isArray(rows)&&rows.length>0&&rows.length<=512&&Array.isArray(cards)&&Array.isArray(modifiers)&&Array.isArray(definition.assetIds)&&Array.isArray(definition.triggerIds)&&obj(definition.programs?.programs)&&id(flowKey),'INVALID_DIGITAL_PASSIVES');
  const knownCards=new Set(cards.map(c=>c.id)),byModifier=new Map(modifiers.map(m=>[m.id,m]));
  const zones=new Set((definition.setup?.profiles??[]).flatMap(p=>(p.zones??[]).map(z=>z.id)));
  const used=new Set(),usedOnCard=new Set(),reserved=new Set(),memberQueries=new Set();
  const byCard=new Map(),eventPrograms=new Map();
  for(const r of rows){
    need(exact(r,['id','cardDefinitionId','modifierIds','scope','liveZones','label'],['assetId','triggers'])&&id(r.id)&&id(r.cardDefinitionId)&&knownCards.has(r.cardDefinitionId)&&['owner','all'].includes(r.scope)&&typeof r.label==='string'&&r.label.length>0&&r.label.length<=200&&!used.has(r.id),'INVALID_DIGITAL_PASSIVE_BINDING');
    need(unique(r.liveZones)&&r.liveZones.length>0&&r.liveZones.every(z=>id(z)&&zones.has(z)),'UNKNOWN_PASSIVE_ZONE');
    need(unique(r.modifierIds)&&r.modifierIds.every(m=>id(m)&&byModifier.has(m)),'UNKNOWN_PASSIVE_MODIFIER');
    const triggers=Object.hasOwn(r,'triggers')?r.triggers:[];
    need(Array.isArray(triggers)&&triggers.every(t=>exact(t,['event','program'])&&id(t.event)&&definition.triggerIds.includes(t.event)&&id(t.program)&&Object.hasOwn(definition.programs.programs,t.program))&&unique(triggers.map(t=>t.event))&&(r.modifierIds.length>0||triggers.length>0),'INVALID_PASSIVE_TRIGGER');
    need(!Object.hasOwn(r,'assetId')||id(r.assetId)&&definition.assetIds.includes(r.assetId),'UNKNOWN_PASSIVE_ASSET');
    used.add(r.id);
    for(const m of r.modifierIds){
      const key=r.cardDefinitionId+':'+m;
      need(!usedOnCard.has(key),'DUPLICATE_PASSIVE_MODIFIER');
      usedOnCard.add(key);reserved.add(m);memberQueries.add(byModifier.get(m).query);
    }
    for(const t of triggers){
      if(!eventPrograms.has(t.event))eventPrograms.set(t.event,new Set());
      eventPrograms.get(t.event).add(t.program);
    }
    if(!byCard.has(r.cardDefinitionId))byCard.set(r.cardDefinitionId,[]);
    byCard.get(r.cardDefinitionId).push(r);
  }
  // Original non-card query sources may coexist, but cannot spoof a reserved
  // passive modifier. Conditions for individual queries remain typed guards.
  need(baseQueries===undefined||obj(baseQueries)&&typeof baseQueries.sources==='function','INVALID_DIGITAL_PASSIVE_POLICY');
  const liveZones=new Set(rows.flatMap(r=>r.liveZones));
  function active(state){
    const flow=state.extra?.[flowKey];
    if(!state.identity||!state.phase||state.phase.kind==='ended'||!persistent&&(flow?.selection?.phase!=='revealed'||flow.round!==state.phase.round))return [];
    const result=[],holders=persistent?state.identity.assignments.flatMap(a=>[...liveZones].filter(z=>Object.hasOwn(a.zones,z)).flatMap(z=>(state.zones[a.zones[z]]??[]).map(selected=>({actorId:a.actorId,selected})))):flow.selection.participants;
    for(const {actorId,selected} of holders){
      const instance=state.identity.cards[selected],assignment=state.identity.assignments.find(a=>a.actorId===actorId);
      need(instance&&assignment,'INVALID_PASSIVE_SOURCE');
      for(const r of byCard.get(instance.definitionId)??[]){
        if(!r.liveZones.some(z=>Object.hasOwn(assignment.zones,z)&&state.zones[assignment.zones[z]]?.includes(selected)))continue;
        // A card instance + binding index has a stable non-colliding identity.
        const index=rows.indexOf(r),sourceId='passive-'+selected+'-'+index;
        result.push({sourceId,actorId,cardId:selected,binding:r});
      }
      // A borrowed ability lives as long as the borrower's own card, wherever its original goes.
      const borrowed=borrowedCard?.({state,actorId})??null;
      if(borrowed!==null)for(const r of byCard.get(borrowed)??[]){
        if(r.liveZones.some(z=>Object.hasOwn(assignment.zones,z)&&state.zones[assignment.zones[z]]?.includes(selected)))result.push({sourceId:'passive-'+selected+'-'+rows.indexOf(r),actorId,cardId:selected,binding:r});
      }
    }
    return result.sort((a,b)=>cmp(a.sourceId,b.sourceId));
  }
  function project(state){
    return active(state).map(({sourceId,actorId,cardId,binding:r})=>({
      id:sourceId,actorId,cardId,label:r.label,scope:r.scope,
      duration:persistent?'Có hiệu lực tới khi phe này dùng Thủ vệ mới':'Có hiệu lực khi lá còn hoạt động, đến hết vòng hiện tại',
      ...(r.assetId?{assetId:r.assetId}:{})
    }));
  }
  const queryPolicy=definition.ruleQueries?{...baseQueries,sources(ctx){
    const {state,query,context}=ctx;
    const extra=baseQueries?copyJson(baseQueries.sources(copyJson(ctx))):[];
    need(Array.isArray(extra)&&extra.every(s=>obj(s)&&!reserved.has(s.modifierId)&&!String(s.id??'').startsWith('passive-')),'RESERVED_PASSIVE_SOURCE');
    if(!memberQueries.has(query))return extra;
    need(state.identity?.assignments?.some(a=>a.actorId===context.actorId),'PASSIVE_QUERY_ACTOR_REQUIRED');
    const own=active(state).filter(a=>a.binding.scope==='all'||a.actorId===context.actorId).flatMap(({sourceId,actorId,cardId,binding:r})=>
      r.modifierIds.flatMap((m,i)=>byModifier.get(m).query===query?[{id:sourceId+'-'+i,modifierId:m,data:{actorId,cardId,passiveId:r.id}}]:[]));
    return [...extra,...own];
  }}:null;
  // Every passive trigger call declares the complete program allowlist for
  // its event. Adding a new binding without updating call sites fails closed.
  const usedEvents=new Set();
  const actorReference=x=>id(x)||exact(x,['$ref'])&&typeof x.$ref==='string'&&['binding','memory'].includes(x.$ref.split('.')[0])&&x.$ref.includes('.')&&x.$ref.split('.').slice(1).every(id);
  for(const steps of Object.values(definition.programs.programs)){
    need(Array.isArray(steps),'INVALID_PASSIVE_TRIGGER_CALL');
    for(const step of steps){
      if(step?.provider!==passiveTriggerProvider)continue;
      const expected=eventPrograms.get(step.args?.event);
      need(step.op==='trigger'&&expected&&exact(step.args,['event','affectedActorId'])&&actorReference(step.args.affectedActorId)&&step.order==='live'&&step.missing==='skip'&&step.visibility==='public'&&unique(step.programs)&&step.programs.length===expected.size&&step.programs.every(p=>expected.has(p)),'INVALID_PASSIVE_TRIGGER_CALL');
      usedEvents.add(step.args.event);
    }
  }
  need([...eventPrograms.keys()].every(e=>usedEvents.has(e)),'UNWIRED_PASSIVE_TRIGGER');
  function triggerProvider({state,binding,args}){
    const {event,affectedActorId}=resolveEffectArgs(args,{binding,memory:state.rng?.values??{}});
    need(eventPrograms.has(event)&&state.identity?.assignments?.some(a=>a.actorId===affectedActorId),'INVALID_PASSIVE_TRIGGER_CONTEXT');
    // Actor order is the current authority order; the shared trigger engine
    // freezes membership and re-evaluates only still waiting jobs.
    const sources=active(state).filter(x=>x.binding.scope==='all'||x.actorId===affectedActorId);
    return state.phase.order.flatMap(actorId=>sources.filter(x=>x.actorId===actorId).flatMap(x=>
      (x.binding.triggers??[]).filter(t=>t.event===event).map(t=>({
        key:x.sourceId+':'+event,actorId,program:t.program,
        data:{sourceId:x.sourceId,cardId:x.cardId,passiveId:x.binding.id,affectedActorId,event}
      }))));
  }
  function observe({before,after,emit}){
    const old=project(before),current=project(after);
    if(canonicalJson(old)===canonicalJson(current))return;
    const selectionId=after.extra?.[flowKey]?.selection?.selectionId??before.extra?.[flowKey]?.selection?.selectionId;
    // Only already-revealed source identities and authored public labels.
    emit({kind:'DIGITAL_PASSIVES_CHANGED',audience:{type:'public'},payload:{
      selectionId,active:current,
      added:current.filter(x=>!old.some(y=>y.id===x.id)).map(x=>x.id),
      removed:old.filter(x=>!current.some(y=>y.id===x.id)).map(x=>x.id)
    }});
  }
  return Object.freeze({queryPolicy,project,observe,triggerProvider});
}
