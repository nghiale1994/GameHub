import { copyJson } from '../engine/codec.js';
import { RuleError } from './programs.js';
const ID=/^[A-Za-z0-9_-]{1,100}$/;
const id=x=>typeof x==='string'&&ID.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const keys=(x,required,optional=[])=>obj(x)&&required.every(k=>Object.hasOwn(x,k))&&Object.keys(x).every(k=>required.includes(k)||optional.includes(k));
const distinct=a=>Array.isArray(a)&&new Set(a).size===a.length;
const fail=code=>{throw new RuleError(code);};
/** Generic versioned definition catalog. Collections and trigger vocabulary are supplied
 * by the game. Every ability has a compiled program; every declared external reference
 * is checked before an authority may use the catalog. No fallback no-op ability.
 */
export function compileContentCatalog(raw,{programs,assetIds=[],triggerIds,validators={}}){
  const data=copyJson(raw);
  if(!keys(data,['schemaVersion','gameId','version','collections'])||data.schemaVersion!==1||!id(data.gameId)||typeof data.version!=='string'||!/^\d+\.\d+\.\d+$/.test(data.version)||!obj(data.collections)||!Object.keys(data.collections).length||!distinct(assetIds)||!assetIds.every(id)||!distinct(triggerIds)||!triggerIds.every(id)||!Array.isArray(programs?.programIds)||!obj(validators)||!Object.keys(validators).every(k=>Object.hasOwn(data.collections,k)&&typeof validators[k]==='function'))fail('INVALID_CONTENT_CATALOG');
  const knownTriggers=Object.freeze([...triggerIds]);
  const tables=new Map();
  for(const [collection,entries] of Object.entries(data.collections)){
    if(!id(collection)||!Array.isArray(entries))fail('INVALID_CONTENT_COLLECTION');const table=new Map();tables.set(collection,table);
    for(const entry of entries){
      if(!keys(entry,['id','label','abilities'],['description','assetId','references','data','tags'])||!id(entry.id)||table.has(entry.id)||typeof entry.label!=='string'||!entry.label||entry.label.length>200||('description'in entry&&typeof entry.description!=='string')||('tags'in entry&&(!distinct(entry.tags)||!entry.tags.every(id)))||!Array.isArray(entry.abilities)||!distinct(entry.abilities.map(a=>a?.id)))fail('INVALID_CONTENT_DEFINITION');
      if('assetId'in entry&&(!id(entry.assetId)||!assetIds.includes(entry.assetId)))fail('UNKNOWN_ASSET');
      for(const a of entry.abilities){if(!keys(a,['id','trigger','program'])||!id(a.id)||!triggerIds.includes(a.trigger)||!programs.programIds.includes(a.program))fail('UNKNOWN_ABILITY_REFERENCE');}
      if('references'in entry&&(!Array.isArray(entry.references)||entry.references.some(r=>!keys(r,['collection','id'])||!id(r.collection)||!id(r.id))))fail('INVALID_CONTENT_REFERENCE');
      if(Object.hasOwn(validators,collection)&&validators[collection](copyJson(entry))!==true)fail('INVALID_DOMAIN_DEFINITION');
      table.set(entry.id,entry);
    }
  }
  for(const table of tables.values())for(const entry of table.values())for(const r of entry.references??[])if(!tables.get(r.collection)?.has(r.id))fail('UNKNOWN_CONTENT_REFERENCE');
  function lookup(collection,id){const x=tables.get(collection)?.get(id);if(!x)fail('UNKNOWN_CONTENT_DEFINITION');return copyJson(x);}
  return Object.freeze({gameId:data.gameId,version:data.version,collections:Object.freeze([...tables.keys()]),lookup,
    list(collection){const table=tables.get(collection);if(!table)fail('UNKNOWN_CONTENT_COLLECTION');return [...table.values()].map(copyJson);},
    // Adapter supplies its eligible current instances in authority order; no client toggle.
    triggered(trigger,instances){
      if(!knownTriggers.includes(trigger)||!Array.isArray(instances)||!distinct(instances.map(x=>x?.instanceId))||!instances.every(x=>keys(x,['collection','id','instanceId','actorId'])&&id(x.instanceId)&&id(x.actorId)))fail('INVALID_TRIGGER_INPUT');
      return instances.flatMap(instance=>lookup(instance.collection,instance.id).abilities.filter(a=>a.trigger===trigger).map(a=>({instanceId:instance.instanceId,actorId:instance.actorId,definitionId:instance.id,abilityId:a.id,program:a.program})));
    }
  });
}
