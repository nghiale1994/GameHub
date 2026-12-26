import { copyJson } from '../engine/codec.js';
import { RuleError } from './programs.js';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(o,keys)=>obj(o)&&Object.keys(o).sort().join(',')===keys;
const integer=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const fail=code=>{throw new RuleError(code);};
const own=(o,k)=>Object.hasOwn(o,k);
const compare=(a,b)=>a<b?-1:a>b?1:0;
const unique=a=>Array.isArray(a)&&new Set(a).size===a.length;
/** Board domain: version-pinned topology, terrain rules, layered occupancy,
 * flexible piece/marker definitions, explicit authority-side movement queries. */
export function createBoardRules({topology,terrains,pieceTypes,counters={},validatePieceData=()=>true}){
  if(!topology||!Array.isArray(topology.tileIds)||typeof topology.reachable!=='function'||typeof validatePieceData!=='function')fail('INVALID_BOARD_SCHEMA');
  const ts=copyJson(terrains),types=copyJson(pieceTypes),cs=copyJson(counters);
  if(!obj(ts)||!Object.keys(ts).length||!Object.entries(ts).every(([k,t])=>id(k)&&exact(t,'capacities,moveExtra')&&integer(t.moveExtra,0,9999)&&obj(t.capacities)&&Object.entries(t.capacities).every(([l,n])=>id(l)&&integer(n,0,1024)))||!topology.tiles().every(t=>own(ts,t.terrainId)))fail('INVALID_TERRAIN_SCHEMA');
  const layers=new Set(Object.values(ts).flatMap(t=>Object.keys(t.capacities)));
  if(!obj(types)||!Object.keys(types).length||!Object.entries(types).every(([k,t])=>id(k)&&exact(t,'layer,size,terrains')&&layers.has(t.layer)&&integer(t.size,1,1024)&&(t.terrains===null||unique(t.terrains)&&t.terrains.every(x=>id(x)&&own(ts,x)))))fail('INVALID_PIECE_SCHEMA');
  if(!obj(cs)||!Object.entries(cs).every(([k,c])=>id(k)&&exact(c,'max,min,visibility')&&integer(c.min,-100000,100000)&&integer(c.max,c.min,100000)&&['public','private'].includes(c.visibility)))fail('INVALID_COUNTER_SCHEMA');
  const tileIds=topology.tileIds;
  function pieceValid(p){return exact(p,'data,definitionId,id,ownerId,tileId')&&id(p.id)&&id(p.definitionId)&&own(types,p.definitionId)&&(p.ownerId===null||id(p.ownerId))&&(p.tileId===null||topology.hasTile(p.tileId))&&obj(p.data)&&validatePieceData(copyJson(p))===true;}
  function occupancy(state){const result=new Map();for(const p of state.pieces)if(p.tileId!==null){const d=types[p.definitionId],key=p.tileId+'\0'+d.layer;result.set(key,(result.get(key)??0)+d.size);}return result;}
  function canOccupy(state,p,tileId,index=occupancy(state)){
    const def=types[p.definitionId],terrainId=state.cells[tileId].terrainId,t=ts[terrainId];
    if(def.terrains!==null&&!def.terrains.includes(terrainId))return false;
    const used=(index.get(tileId+'\0'+def.layer)??0)-(p.tileId===tileId?def.size:0);
    return used+def.size<=(t.capacities[def.layer]??0);
  }
  const allOccupy=state=>{const index=occupancy(state);return state.pieces.every(p=>p.tileId===null||canOccupy(state,p,p.tileId,index));};
  function validate(state){
    try{return exact(state,'cells,pieces,topologyId,topologyVersion')&&state.topologyId===topology.id&&state.topologyVersion===topology.version&&obj(state.cells)&&Object.keys(state.cells).length===tileIds.length&&tileIds.every(k=>own(state.cells,k)&&exact(state.cells[k],'counters,terrainId')&&id(state.cells[k].terrainId)&&own(ts,state.cells[k].terrainId)&&obj(state.cells[k].counters)&&Object.keys(state.cells[k].counters).length===Object.keys(cs).length&&Object.entries(cs).every(([c,d])=>own(state.cells[k].counters,c)&&integer(state.cells[k].counters[c],d.min,d.max)))&&Array.isArray(state.pieces)&&state.pieces.length<=8192&&state.pieces.every(pieceValid)&&unique(state.pieces.map(p=>p.id))&&allOccupy(state)&&(copyJson(state),true);}catch{return false;}
  }
  const requireState=s=>{if(!validate(s))fail('INVALID_BOARD_STATE');};
  function initial({pieces=[],terrainOverrides={},counterOverrides={}}={}){
    if(!obj(terrainOverrides)||!Object.keys(terrainOverrides).every(k=>topology.hasTile(k)&&own(ts,terrainOverrides[k]))||!obj(counterOverrides)||!Object.entries(counterOverrides).every(([k,v])=>topology.hasTile(k)&&obj(v)&&Object.keys(v).every(c=>own(cs,c))))fail('INVALID_BOARD_SETUP');
    const cells=Object.fromEntries(topology.tiles().map(t=>[t.id,{terrainId:terrainOverrides[t.id]??t.terrainId,counters:{...Object.fromEntries(Object.entries(cs).map(([k,c])=>[k,c.min])),...counterOverrides[t.id]}}]));
    const state=copyJson({topologyId:topology.id,topologyVersion:topology.version,cells,pieces});requireState(state);return state;
  }
  function piece(state,pieceId){const p=state.pieces.find(x=>x.id===pieceId);if(!p)fail('UNKNOWN_PIECE');return p;}
  function movement(state,{pieceId,maxCost,edgeKinds,passOccupied=false,canTraverse=()=>true,extraCost=()=>0}){
    requireState(state);const p=piece(state,pieceId);if(p.tileId===null||!integer(maxCost,0,10000)||typeof passOccupied!=='boolean'||typeof canTraverse!=='function'||typeof extraCost!=='function')fail('INVALID_MOVEMENT_QUERY');const def=types[p.definitionId],index=occupancy(state);
    return topology.reachable(p.tileId,{maxCost,edgeKinds,canStop:to=>canOccupy(state,p,to,index),canTraverse:e=>{
      const terrainId=state.cells[e.to].terrainId,t=ts[terrainId];
      if(def.terrains!==null&&!def.terrains.includes(terrainId)||(t.capacities[def.layer]??0)<def.size||!passOccupied&&!canOccupy(state,p,e.to,index))return false;
      const allowed=canTraverse({edge:e,piece:copyJson(p),terrainId});if(typeof allowed!=='boolean')fail('INVALID_MOVEMENT_POLICY');return allowed;
    },costOf:e=>{const extra=extraCost({edge:e,piece:copyJson(p),terrainId:state.cells[e.to].terrainId});if(!integer(extra,0,9999))fail('INVALID_MOVEMENT_COST');const cost=e.cost+ts[state.cells[e.to].terrainId].moveExtra+extra;if(!integer(cost,1,10000))fail('INVALID_MOVEMENT_COST');return cost;}});
  }
  function move(state,{to,...query}){
    if(!topology.hasTile(to))fail('UNKNOWN_TILE');const route=movement(state,query).find(r=>r.tileId===to);if(!route)fail('ILLEGAL_DESTINATION');const next=copyJson(state),p=piece(next,query.pieceId),from=p.tileId;p.tileId=to;requireState(next);return {state:next,pieceId:p.id,from,to,path:route.path,edgeIds:route.edgeIds,cost:route.cost};
  }
  function relocate(state,{pieceId,to}){
    requireState(state);if(to!==null&&!topology.hasTile(to))fail('UNKNOWN_TILE');const next=copyJson(state),p=piece(next,pieceId),from=p.tileId;
    if(to!==null&&!canOccupy(next,p,to))fail('ILLEGAL_DESTINATION');p.tileId=to;requireState(next);return {state:next,pieceId,from,to};
  }
  function addPiece(state,p){requireState(state);if(!pieceValid(p)||state.pieces.some(x=>x.id===p.id))fail('INVALID_PIECE');const next=copyJson(state);next.pieces.push(copyJson(p));requireState(next);return next;}
  function removePiece(state,pieceId){requireState(state);piece(state,pieceId);const next=copyJson(state);next.pieces=next.pieces.filter(p=>p.id!==pieceId);return next;}
  function setTerrain(state,{tileId,terrainId}){requireState(state);if(!topology.hasTile(tileId)||!own(ts,terrainId))fail('INVALID_TERRAIN_CHANGE');const next=copyJson(state);next.cells[tileId].terrainId=terrainId;requireState(next);return next;}
  function setCounter(state,{tileId,counterId,value}){requireState(state);if(!topology.hasTile(tileId)||!own(cs,counterId)||!integer(value,cs[counterId].min,cs[counterId].max))fail('INVALID_COUNTER_CHANGE');const next=copyJson(state);next.cells[tileId].counters[counterId]=value;return next;}
  function setPieceData(state,{pieceId,data}){requireState(state);const next=copyJson(state);piece(next,pieceId).data=copyJson(data);requireState(next);return next;}
  function queryTiles(state,{origin,maxRange,metric='steps',edgeKinds,includeOrigin=false,canTraverse,filter=()=>true}){
    requireState(state);if(!topology.hasTile(origin)||!integer(maxRange,0,10000)||!['steps','cost','axial'].includes(metric)||typeof includeOrigin!=='boolean'||typeof filter!=='function'||(canTraverse!==undefined&&typeof canTraverse!=='function'))fail('INVALID_TARGET_QUERY');
    if(metric==='axial'&&(edgeKinds!==undefined||canTraverse!==undefined))fail('INVALID_TARGET_QUERY');
    const candidates=metric==='axial'?tileIds.filter(t=>(includeOrigin||t!==origin)&&topology.axialDistance(origin,t)<=maxRange).map(tileId=>({tileId,cost:topology.axialDistance(origin,tileId)})):topology.reachable(origin,{maxCost:maxRange,edgeKinds,includeOrigin,canTraverse:canTraverse??(()=>true),costOf:e=>metric==='steps'?1:e.cost});
    return candidates.filter(t=> filter({tile:topology.tile(t.tileId),cell:copyJson(state.cells[t.tileId])})===true).map(t=>({tileId:t.tileId,distance:t.cost})).sort((a,b)=>a.distance-b.distance||compare(a.tileId,b.tileId));
  }
  function queryPieces(state,{filterPiece=()=>true,...query}){if(typeof filterPiece!=='function')fail('INVALID_TARGET_QUERY');const tiles=new Map(queryTiles(state,query).map(t=>[t.tileId,t.distance]));return state.pieces.filter(p=>tiles.has(p.tileId)&&filterPiece(copyJson(p))===true).map(p=>({pieceId:p.id,tileId:p.tileId,distance:tiles.get(p.tileId)})).sort((a,b)=>a.distance-b.distance||compare(a.pieceId,b.pieceId));}
  function project(state,viewerId,{visiblePiece=()=>true,pieceData=()=>null,visibleCounter=()=>false}={}){
    requireState(state);return {topologyId:topology.id,topologyVersion:topology.version,tiles:topology.tiles().map(t=>({...t,terrainId:state.cells[t.id].terrainId,counters:Object.fromEntries(Object.entries(state.cells[t.id].counters).filter(([k])=>cs[k].visibility==='public'||visibleCounter({tileId:t.id,counterId:k,viewerId})===true))})),edges:topology.edges(),pieces:state.pieces.filter(p=>p.tileId!==null&&visiblePiece(copyJson(p),viewerId)===true).map(p=>{const safe=pieceData(copyJson(p),viewerId);return {id:p.id,definitionId:p.definitionId,ownerId:p.ownerId,tileId:p.tileId,...(safe===null?{}:{data:copyJson(safe)})};})};
  }
  return Object.freeze({initial,validate,movement,move,relocate,addPiece,removePiece,setTerrain,setCounter,setPieceData,queryTiles,queryPieces,project});
}
