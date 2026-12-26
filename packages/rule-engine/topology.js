import { copyJson } from '../engine/codec.js';
import { RuleError } from './programs.js';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(o,keys)=>obj(o)&&Object.keys(o).sort().join(',')===keys;
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const fail=code=>{throw new RuleError(code);};
const compare=(a,b)=>a<b?-1:a>b?1:0;
export function axialDistance(a,b){
  if(!a||!b||![a.x,a.y,b.x,b.y].every(x=>integer(x,-32768,32767)))fail('INVALID_COORDINATE');
  const dx=a.x-b.x,dy=a.y-b.y;return Math.max(Math.abs(dx),Math.abs(dy),Math.abs(dx+dy));
}
/** Generate generic neighbour edges for supplied axial coordinates, not a map layout.
 * Coordinates may omit cells; no bridge is created over a hole. */
export function axialEdges(tiles,{kind='adjacent',cost=1}={}){
  if(!Array.isArray(tiles)||!id(kind)||!integer(cost,1,10000)||!tiles.every(t=>id(t?.id)&&integer(t.x,-32768,32767)&&integer(t.y,-32768,32767))||new Set(tiles.map(t=>t.id)).size!==tiles.length||new Set(tiles.map(t=>t.x+','+t.y)).size!==tiles.length)fail('INVALID_TOPOLOGY');
  const loc=new Map(tiles.map(t=>[t.x+','+t.y,t])), result=[];
  for(const t of [...tiles].sort((a,b)=>compare(a.id,b.id)))for(const [dx,dy] of [[1,0],[0,1],[1,-1]]){
    const n=loc.get((t.x+dx)+','+(t.y+dy));if(n)result.push({id:'edge-'+result.length,from:t.id,to:n.id,kind,cost,bidirectional:true});
  }
  return result;
}
/** Static graph with explicit directed/bidirectional links. Queries are deterministic,
 * independent of rendering geometry and insertion order. No game map is bundled. */
export function compileTopology(raw){
  const data=copyJson(raw);
  if(!exact(data,'edges,id,schemaVersion,tiles,version')||data.schemaVersion!==1||!id(data.id)||typeof data.version!=='string'||!/^\d+\.\d+\.\d+$/.test(data.version)||!Array.isArray(data.tiles)||!data.tiles.length||data.tiles.length>4096||!Array.isArray(data.edges)||data.edges.length>32768)fail('INVALID_TOPOLOGY');
  const byId=new Map(),coords=new Set(),edgeIds=new Set(),out=new Map(),directed=new Set();
  for(const t of data.tiles){if(!exact(t,'id,label,terrainId,x,y')||!id(t.id)||byId.has(t.id)||!id(t.terrainId)||typeof t.label!=='string'||!t.label||t.label.length>200||!integer(t.x,-32768,32767)||!integer(t.y,-32768,32767)||coords.has(t.x+','+t.y))fail('INVALID_TILE');byId.set(t.id,t);coords.add(t.x+','+t.y);out.set(t.id,[]);}
  function add(e,from,to){const key=from+'\0'+to+'\0'+e.kind;if(directed.has(key))fail('DUPLICATE_EDGE');directed.add(key);out.get(from).push({id:e.id,from,to,kind:e.kind,cost:e.cost});}
  for(const e of data.edges){if(!exact(e,'bidirectional,cost,from,id,kind,to')||!id(e.id)||edgeIds.has(e.id)||!byId.has(e.from)||!byId.has(e.to)||e.from===e.to||!id(e.kind)||!integer(e.cost,1,10000)||typeof e.bidirectional!=='boolean')fail('INVALID_EDGE');edgeIds.add(e.id);add(e,e.from,e.to);if(e.bidirectional)add(e,e.to,e.from);}
  for(const edges of out.values())edges.sort((a,b)=>compare(a.to,b.to)||compare(a.kind,b.kind)||compare(a.id,b.id));
  const tileIds=Object.freeze([...byId.keys()].sort(compare));
  function tile(tileId){if(!byId.has(tileId))fail('UNKNOWN_TILE');return copyJson(byId.get(tileId));}
  function reachable(from,{maxCost=10000,edgeKinds,canTraverse=()=>true,canStop=()=>true,costOf=e=>e.cost,includeOrigin=false}={}){
    if(!byId.has(from)||!integer(maxCost,0,10000)||(edgeKinds!==undefined&&(!Array.isArray(edgeKinds)||!edgeKinds.every(id)||new Set(edgeKinds).size!==edgeKinds.length))||typeof canTraverse!=='function'||typeof canStop!=='function'||typeof costOf!=='function'||typeof includeOrigin!=='boolean')fail('INVALID_PATH_QUERY');
    const known=new Map([[from,{cost:0,path:[from],edgeIds:[]}]]),settled=new Set();
    // At most 4096 nodes; deterministic tie resolution uses tile ID, then sorted edges.
    while(true){let current=null;for(const [node,record] of known)if(!settled.has(node)&&(current===null||record.cost<known.get(current).cost||record.cost===known.get(current).cost&&compare(node,current)<0))current=node;if(current===null)break;
      settled.add(current);const record=known.get(current);
      for(const edge of out.get(current)){
        if(edgeKinds&&!edgeKinds.includes(edge.kind)||settled.has(edge.to))continue;
        const e=copyJson(edge);const permitted=canTraverse(e);if(typeof permitted!=='boolean')fail('INVALID_PATH_POLICY');if(!permitted)continue;
        const cost=costOf(copyJson(edge));if(!integer(cost,1,10000))fail('INVALID_EDGE_COST');const total=record.cost+cost;if(total>maxCost)continue;
        const prior=known.get(edge.to);if(!prior||total<prior.cost)known.set(edge.to,{cost:total,path:[...record.path,edge.to],edgeIds:[...record.edgeIds,edge.id]});
      }
    }
    return [...known.entries()].filter(([tileId])=>{if(tileId===from&&!includeOrigin)return false;const yes=canStop(tileId);if(typeof yes!=='boolean')fail('INVALID_PATH_POLICY');return yes;}).map(([tileId,record])=>({tileId,...record})).sort((a,b)=>a.cost-b.cost||compare(a.tileId,b.tileId));
  }
  return Object.freeze({id:data.id,version:data.version,tileIds,tile,hasTile:tileId=>byId.has(tileId),tiles:()=>tileIds.map(tile),edges:()=>copyJson(data.edges),neighbors(tileId){if(!byId.has(tileId))fail('UNKNOWN_TILE');return copyJson(out.get(tileId));},reachable,
    path(from,to,options={}){if(!byId.has(to))fail('UNKNOWN_TILE');return reachable(from,{...options,includeOrigin:true}).find(p=>p.tileId===to)??null;},
    axialDistance:(a,b)=>axialDistance(tile(a),tile(b))});
}
