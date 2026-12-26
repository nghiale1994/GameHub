import { copyJson } from '../engine/codec.js';
import { RuleError } from './programs.js';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>obj(x)&&Object.keys(x).sort().join(',')===keys;
const fail=code=>{throw new RuleError(code);};

/** Mutable marker instances on explicit topology links. Slots, visibility,
 * movement policy and visible artwork are configured by the game adapter. */
export function createEdgeMarkerRules({topology,definitions}){
  if(!topology||typeof topology.edges!=='function'||!Array.isArray(definitions)||!definitions.length||definitions.length>512)fail('INVALID_EDGE_MARKER_RULES');
  const edges=new Map(topology.edges().map(e=>[e.id,e])),defs=new Map();
  for(const d of copyJson(definitions)){
    if(!exact(d,'id,slot,visibility')||!id(d.id)||!id(d.slot)||defs.has(d.id)||!['public','owner','hidden'].includes(d.visibility))fail('INVALID_EDGE_MARKER_DEFINITION');
    defs.set(d.id,d);
  }
  function validate(state){
    try{
      if(!Array.isArray(state)||state.length>32768)return false;
      const seen=new Set(),slots=new Set();
      for(const m of state){
        if(!exact(m,'data,definitionId,edgeId,id,ownerId')||!id(m.id)||seen.has(m.id)||!edges.has(m.edgeId)||!defs.has(m.definitionId)||!(m.ownerId===null||id(m.ownerId))||!obj(m.data))return false;
        copyJson(m.data);const d=defs.get(m.definitionId);
        if(d.visibility==='owner'&&m.ownerId===null)return false;
        const slot=m.edgeId+'\0'+d.slot;
        if(slots.has(slot))return false;seen.add(m.id);slots.add(slot);
      }return true;
    }catch{return false;}
  }
  const requireState=s=>{if(!validate(s))fail('INVALID_EDGE_MARKER_STATE');};
  function initial(markers=[]){const state=copyJson(markers);requireState(state);return state;}
  function upsert(state,marker){requireState(state);const next=[...state.filter(m=>m.id!==marker?.id),copyJson(marker)];requireState(next);return copyJson(next);}
  function remove(state,markerId){requireState(state);if(!state.some(m=>m.id===markerId))fail('UNKNOWN_EDGE_MARKER');return copyJson(state.filter(m=>m.id!==markerId));}
  function project(state,viewerId,{presentMarker=()=>({})}={}){
    requireState(state);if(typeof presentMarker!=='function')fail('INVALID_EDGE_MARKER_PROJECTION');
    return state.filter(m=>{const visibility=defs.get(m.definitionId).visibility;return visibility==='public'||visibility==='owner'&&viewerId===m.ownerId;}).map(m=>{
      const e=edges.get(m.edgeId),p=copyJson(presentMarker(copyJson(m),viewerId));
      if(!obj(p)||Object.keys(p).some(k=>!['label','assetId','count','rotationDeg'].includes(k))||(p.label!==undefined&&typeof p.label!=='string')||(p.assetId!==undefined&&!id(p.assetId))||(p.count!==undefined&&(!Number.isSafeInteger(p.count)||p.count<1))||(p.rotationDeg!==undefined&&!Number.isSafeInteger(p.rotationDeg)))fail('INVALID_EDGE_MARKER_PROJECTION');
      return {id:m.id,definitionId:m.definitionId,edgeId:m.edgeId,from:e.from,to:e.to,ownerId:m.ownerId,...p};
    });
  }
  // Derive a redacted delta per audience. Removing a private marker is
  // invisible to other viewers, and an owner/public transition is explicit.
  function projectChange({before=null,after=null},viewerId,options={}){
    if(!before&&!after||before&&after&&before.id!==after.id)fail('INVALID_EDGE_MARKER_CHANGE');
    const old=before?project([before],viewerId,options)[0]:null;
    const next=after?project([after],viewerId,options)[0]:null;
    if(next)return {operation:'upsert',markerId:next.id,marker:next};
    if(old)return {operation:'remove',markerId:old.id};
    return null;
  }
  function traversal(state,policy){
    requireState(state);if(typeof policy!=='function')fail('INVALID_EDGE_MARKER_POLICY');const snapshot=copyJson(state);
    return edge=>{
      if(!edges.has(edge?.id))fail('UNKNOWN_EDGE');
      const result=policy({edge:copyJson(edge),markers:copyJson(snapshot.filter(m=>m.edgeId===edge.id))});
      if(typeof result!=='boolean')fail('INVALID_EDGE_MARKER_POLICY');return result;
    };
  }
  return Object.freeze({initial,validate,upsert,remove,project,projectChange,traversal});
}
