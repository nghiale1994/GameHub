import { copyJson } from '../engine/codec.js';
import { RuleError } from './programs.js';
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const exact=(x,keys)=>obj(x)&&keys.every(k=>Object.hasOwn(x,k))&&Object.keys(x).length===keys.length;
const need=(ok,code)=>{if(!ok)throw new RuleError(code);};
const unique=a=>Array.isArray(a)&&new Set(a).size===a.length;
const prefix='deck-run-',open='deck-sequence-open',close='deck-sequence-close',provider='deck-sequence-jobs',hasCard='deck-sequence-has-card',childPrefix='deck-children-';
const programName=k=>prefix+k;
const reserved=[open,close,provider,hasCard];
const event=(ctx,kind,payload)=>ctx.emit({kind,audience:{type:'public'},payload});

/** A shared public resolution lane, with explicit refill/empty policy and an
 * authored catalog trigger. No game-specific card, outcome or effect here. */
export function compileDeckSequences(definition){
  const rows=copyJson(definition.deckSequences),zones=definition.setup?.shared?.zones,cards=definition.content?.collections?.cards,source=definition.programs?.programs;
  need(Array.isArray(rows)&&rows.length>0&&rows.length<=32&&Array.isArray(zones)&&Array.isArray(cards)&&Array.isArray(definition.triggerIds)&&zones.every(z=>obj(z)&&Array.isArray(z.cards))&&cards.every(c=>obj(c)&&Array.isArray(c.abilities))&&obj(source),'INVALID_DECK_SEQUENCES');
  need(Object.entries(source).every(([k,steps])=>!k.startsWith(prefix)&&!k.startsWith(childPrefix)&&Array.isArray(steps)&&steps.every(s=>!reserved.includes(s.handler)&&!reserved.includes(s.provider)&&!reserved.includes(s.predicate)&&[s.program,s.then,s.else,...(Array.isArray(s.programs)?s.programs:[])].every(ref=>!String(ref??'').startsWith(childPrefix)))),'RESERVED_DECK_SEQUENCE');
  const zoneById=new Map(zones.map(z=>[z.id,z])),cardById=new Map(cards.map(c=>[c.id,c])),plans=new Map(),usedZones=new Set(),programs={};
  for(const d of rows){
    need(exact(d,['id','source','active','discard','cardDefinitions','trigger','refill','empty'])&&id(d.id)&&d.id.length<=60&&!plans.has(d.id)&&[d.source,d.active,d.discard].every(id)&&unique([d.source,d.active,d.discard])&&[d.source,d.active,d.discard].every(z=>zoneById.has(z)&&!usedZones.has(z))&&unique(d.cardDefinitions)&&d.cardDefinitions.length>0&&d.cardDefinitions.length<=1024&&d.cardDefinitions.every(c=>id(c)&&cardById.has(c))&&id(d.trigger)&&definition.triggerIds.includes(d.trigger)&&['none','ordered','shuffle'].includes(d.refill)&&['skip','reject'].includes(d.empty),'INVALID_DECK_SEQUENCE');
    const src=zoneById.get(d.source),active=zoneById.get(d.active),discard=zoneById.get(d.discard);
    need(src.visibility==='count'&&active.visibility==='public'&&['public','count'].includes(discard.visibility)&&active.cards.length===0&&!(definition.setup.shared.deals??[]).some(x=>x.from===d.active||x.to===d.active)&&[src,discard].every(z=>z.cards.every(c=>d.cardDefinitions.includes(c.definitionId))),'INVALID_DECK_SEQUENCE_ZONES');
    const abilities=d.cardDefinitions.flatMap(k=>{
      const def=cardById.get(k),a=def.abilities.filter(x=>x.trigger===d.trigger);
      need(!Object.hasOwn(def,'description')||typeof def.description==='string'&&def.description.length<=1600,'INVALID_DECK_CARD_DESCRIPTION');
      need(a.length>0&&a.length<=128&&a.every(x=>Object.hasOwn(source,x.program)),'MISSING_DECK_CARD_PROGRAM');return a;
    });
    const allowed=[...new Set(abilities.map(a=>a.program))];
    const args={sequenceId:d.id};
    programs[programName(d.id)]=[
      {op:'apply',handler:open,args},
      {op:'branch',predicate:hasCard,then:childPrefix+d.id,args}
    ];
    programs[childPrefix+d.id]=[
      {op:'trigger',provider,programs:allowed,order:'snapshot',missing:'reject',visibility:'public',args},
      {op:'apply',handler:close,args}
    ];
    for(const z of [d.source,d.active,d.discard])usedZones.add(z);
    plans.set(d.id,d);
  }
  const location=(s,d)=>({source:s.identity.sharedZones[d.source],active:s.identity.sharedZones[d.active],discard:s.identity.sharedZones[d.discard]});
  const known=(s,d,cardId)=>d.cardDefinitions.includes(s.identity.cards[cardId]?.definitionId);
  function validate(s){
    try{
      if(!obj(s.deckResolution)||!Object.keys(s.deckResolution).every(k=>plans.has(k)))return false;
      if(s.identity===null)return Object.keys(s.deckResolution).length===0;
      const depths=Object.values(s.deckResolution).map(r=>r?.depth).sort((a,b)=>a-b);
      if(!depths.every((depth,i)=>depth===i+1))return false;
      for(const d of plans.values()){
        const z=location(s,d),active=s.zones[z.active],record=s.deckResolution[d.id];
        if(![z.source,z.active,z.discard].every(k=>Array.isArray(s.zones[k])&&s.zones[k].every(c=>known(s,d,c))))return false;
        if(record===undefined){if(active.length)return false;continue;}
        if(!exact(record,['actorId','cardId','depth'])||!s.identity.assignments.some(a=>a.actorId===record.actorId)||!known(s,d,record.cardId)||active.length!==1||active[0]!==record.cardId)return false;
      }
      return true;
    }catch{return false;}
  }
  function publicCard(s,d,content){
    const r=s.deckResolution[d.id],def=content.lookup('cards',s.identity.cards[r.cardId].definitionId);
    return {sequenceId:d.id,actorId:r.actorId,card:{id:r.cardId,definitionId:def.id,label:def.label,...(def.description?{description:def.description}:{}),...(def.assetId?{assetId:def.assetId}:{})}};
  }
  function project(s,content){return [...plans.values()].filter(d=>Object.hasOwn(s.deckResolution,d.id)).sort((a,b)=>s.deckResolution[a.id].depth-s.deckResolution[b.id].depth).map(d=>publicCard(s,d,content));}
  function handlers(env){
    const context=(s,args)=>{const d=plans.get(args.sequenceId);need(d&&validate(s)&&s.identity!==null,'INVALID_DECK_SEQUENCE_STATE');return {d,z:location(s,d),rules:env.getPrepared(s).cardRules};};
    return {
      effects:{
        [open]:ctx=>{
          const {state:s,args,binding}=ctx,{d,z,rules}=context(s,args);
          need(!Object.hasOwn(s.deckResolution,d.id)&&s.zones[z.active].length===0,'DECK_ALREADY_RESOLVING');
          ctx.lock('deck-reveal');
          if(!s.zones[z.source].length&&d.refill!=='none'&&s.zones[z.discard].length){
            const count=s.zones[z.discard].length;
            s.zones=rules.refill(s.zones,{from:z.discard,to:z.source});
            if(d.refill==='shuffle'&&count>1){need(Number.isSafeInteger(s.rng.ordinal)&&s.rng.ordinal<Number.MAX_SAFE_INTEGER,'RANDOM_ORDINAL_LIMIT');s.zones=rules.shuffle(s.zones,{zone:z.source,slotPrefix:'effect-'+s.rng.ordinal++,sample:ctx.sample});}
            event(ctx,'DECK_REFILLED',{sequenceId:d.id,count,shuffled:d.refill==='shuffle'&&count>1});
          }
          if(!s.zones[z.source].length){need(d.empty==='skip','EMPTY_AUTOMATIC_DECK');event(ctx,'DECK_DRAW_SKIPPED',{sequenceId:d.id,reason:'empty'});return;}
          event(ctx,'DECK_DRAW_STARTED',{sequenceId:d.id,actorId:binding.actorId});
          const r=rules.draw(s.zones,{from:z.source,to:z.active});s.zones=r.zones;
          s.deckResolution[d.id]={actorId:binding.actorId,cardId:r.cardId,depth:Object.keys(s.deckResolution).length+1};
          event(ctx,'DECK_CARD_REVEALED',publicCard(s,d,env.getContent()));
        },
        [close]:ctx=>{
          const {state:s,args,binding}=ctx,{d,z,rules}=context(s,args),r=s.deckResolution[d.id];if(!r)return;
          need(r.actorId===binding.actorId&&r.depth===Object.keys(s.deckResolution).length,'DECK_OWNER_MISMATCH');
          const card=publicCard(s,d,env.getContent());s.zones=rules.move(s.zones,{from:z.active,to:z.discard,cardId:r.cardId}).zones;delete s.deckResolution[d.id];
          event(ctx,'DECK_CARD_RESOLVED',card);
        }
      },
      predicates:{[hasCard]:({state,args})=>{const {d}=context(state,args);return Object.hasOwn(state.deckResolution,d.id);}},
      triggers:{[provider]:({state:s,args,binding})=>{
        const {d}=context(s,args),r=s.deckResolution[d.id];if(!r)return [];
        need(r.actorId===binding.actorId,'DECK_OWNER_MISMATCH');
        return env.getContent().triggered(d.trigger,[{collection:'cards',id:s.identity.cards[r.cardId].definitionId,instanceId:r.cardId,actorId:r.actorId}]).map(a=>({key:a.instanceId+':'+a.abilityId,actorId:a.actorId,program:a.program,data:{instanceId:a.instanceId,definitionId:a.definitionId,abilityId:a.abilityId,sequenceId:d.id}}));
      }}
    };
  }
  return Object.freeze({programs:Object.freeze(programs),validate,project,handlers});
}
