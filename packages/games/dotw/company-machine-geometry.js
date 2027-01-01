import {companyBoardGeometry,companyBoardSupply,companyEngineRotation,companyGeometryEdgeId,companyLocationId} from './company-board-setup.js';
const g=companyBoardGeometry(),E=new Map(g.edges.map(e=>[e.id,e])),V=new Map(g.vertices.map(v=>[v.id,v])),C=new Map(g.cells.map(c=>[c.id,c]));
const runtimeEdges=new Map(g.edges.map(e=>[companyGeometryEdgeId(e.id),e.id])),runtimeVertices=new Map(g.vertices.map((v,i)=>['vertex-'+(i+1),v.id])),rv=new Map([...runtimeVertices].map(([a,b])=>[b,a]));
const other=(e,v)=>E.get(e).vertices.find(a=>a!==v);
const xy=v=>V.get(v).xy;
const cross=(a,b,c)=>{const [x,y]=xy(a),[X,Y]=xy(b),[u,v]=xy(c);return (X-x)*(v-Y)-(Y-y)*(u-X);};
const mid=e=>{const [a,b]=E.get(e).vertices.map(xy);return [a[0]+b[0],a[1]+b[1]];};
const norm=e=>{const [x,y]=mid(e);return 3*x*x+y*y;};
const dir=s=>s.extra.dotwCompanyBoard.machineDirection==='RIGHT'?1:-1;
function priority(a,b,gate){
  if(norm(a)!==norm(b))return norm(a)<norm(b)?0:1;
  const [gx,gy]=C.get(g.gateFixtures[gate].gateLocation).centerXY;
  const polar=e=>{const [x,y]=mid(e),X=3*gx*x+gy*y,Y=gx*y-gy*x;return [X,Y,Y>0||Y===0&&X>=0?0:1];};
  const [x,y,h]=polar(a),[u,v,k]=polar(b);return h!==k?(h<k?0:1):(x*v-y*u>0?0:1);
}
function route(e,h,w,d,reserved){
  let prev=h,cur=other(e,h);const seen=new Set();
  while(!seen.has(prev+'|'+cur)){
    seen.add(prev+'|'+cur);
    const xs=V.get(cur).edges.filter(z=>other(z,cur)!==prev),walls=xs.filter(z=>w.has(z)),free=xs.filter(z=>E.get(z).kind==='LOCATION'&&!w.has(z)&&z!==reserved);
    const cells=V.get(cur).cells;
    if(cells.length===3&&!cells.includes('core')&&walls.length===1&&free.length===1)return [free[0],other(free[0],cur)];
    if(!walls.length)return null;
    const z=walls.length===1?walls[0]:walls.find(z=>cross(prev,cur,other(z,cur))*d>0);
    if(!z)throw new Error('Invalid reroute geometry');
    [prev,cur]=[cur,other(z,cur)];
  }
  return null;
}
/** Both engine plans read exactly the same immutable, virtual-wall snapshot. */
export function planCompanyEngineBeat(s){
  const engines=s.edgeMarkers.filter(m=>m.definitionId==='engine').sort((a,b)=>a.id.localeCompare(b.id));
  const old=engines.map(m=>[runtimeEdges.get(m.edgeId),runtimeVertices.get(m.data.headVertexId)]),w=new Set(s.edgeMarkers.filter(m=>m.definitionId==='wall').map(m=>runtimeEdges.get(m.edgeId)));
  old.forEach(([e])=>w.add(e));const d=dir(s);
  const plans=old.map(([e,h])=>{const t=other(e,h),z=V.get(h).edges.find(z=>z!==e&&cross(t,h,other(z,h))*d>0);return z&&E.get(z).kind==='LOCATION'&&!w.has(z)?[z,other(z,h)]:route(e,h,w,d);});
  if(plans.every(Boolean)&&plans[0][0]===plans[1][0]){
    const win=priority(old[0][0],old[1][0],s.extra.dotwCompanyBoard.gateDirection),lose=1-win;
    plans[lose]=route(...old[lose],w,d,plans[win][0]);
  }
  if(!plans.every(Boolean))return null;
  return engines.map((m,i)=>({...m,edgeId:companyGeometryEdgeId(plans[i][0]),data:{headVertexId:rv.get(plans[i][1])}}));
}
export function companyMechDestinations(s){
  return s.edgeMarkers.filter(m=>m.definitionId==='engine').sort((a,b)=>a.id.localeCompare(b.id)).map(m=>{
    const e=runtimeEdges.get(m.edgeId),h=runtimeVertices.get(m.data.headVertexId),t=other(e,h),[x,y]=xy(t),[X,Y]=xy(h);
    const c=E.get(e).cells.find(id=>{const [u,v]=C.get(id).centerXY;return ((X-x)*(v-y)-(Y-y)*(u-x))*dir(s)>0;});
    if(!c||c==='core')throw new Error('Invalid mech deployment geometry');return companyLocationId(c);
  });
}
const sourceByRuntime=new Map(g.cells.map(c=>[companyLocationId(c.id),c]));
export function companyPollutionRays(t){
  const c=sourceByRuntime.get(t);return c.neighbors.map((_,i)=>{const ray=[];let next=c.neighbors[i];while(next!==null){ray.push(companyLocationId(next));next=C.get(next).neighbors[i];}return ray;});
}
export function companyEnclosures(s){
  const walls=new Set(s.edgeMarkers.filter(m=>m.definitionId==='wall').map(m=>runtimeEdges.get(m.edgeId)));
  return g.cells.filter(c=>c.id!=='core'&&c.edges.every(e=>E.get(e).kind!=='LOCATION'||walls.has(e))).map(c=>companyLocationId(c.id)).filter(t=>!s.board.pieces.some(p=>p.tileId===t&&['rewild','factory'].includes(p.definitionId)));
}
/** What one card of each kind would do from the board as it stands, for both directions:
 * the same plans the card itself uses, and nothing about which card comes next. */
export function companyMachineForecast(s){
  const meta=s.extra.dotwCompanyBoard,supply=companyBoardSupply(s),furnace=s.board.pieces.find(p=>p.definitionId==='furnace')?.tileId;
  const side=edgeId=>{const [from,to]=E.get(runtimeEdges.get(edgeId)).cells.map(companyLocationId);return {from,to};};
  const one=machineDirection=>{
    let now={board:s.board,edgeMarkers:s.edgeMarkers,extra:{dotwCompanyBoard:{...meta,machineDirection}}},stop=null;
    const engines=now.edgeMarkers.filter(m=>m.definitionId==='engine').sort((a,b)=>a.id.localeCompare(b.id)),paths=engines.map(m=>({markerId:m.id,steps:[]})),walls=[],mechs=companyMechDestinations(now);
    for(let beat=0;beat<2&&!stop;beat++){
      if(supply.wall<2*(beat+1)){stop='supply';break;}
      const moves=planCompanyEngineBeat(now);if(!moves){stop='reroute';break;}
      const old=now.edgeMarkers.filter(m=>m.definitionId==='engine');old.forEach(m=>walls.push(side(m.edgeId)));
      moves.forEach(m=>paths.find(p=>p.markerId===m.id).steps.push({...side(m.edgeId),rotationDeg:companyEngineRotation(m)}));
      now={...now,edgeMarkers:[...now.edgeMarkers.filter(m=>m.definitionId!=='engine'),...old.map((m,i)=>({id:'forecast-wall-'+beat+'-'+i,definitionId:'wall',edgeId:m.edgeId,data:{breachedBy:null}})),...moves]};
    }
    return {mechs:{tiles:mechs,stop:supply.mech<mechs.length?'supply':null},construction:{paths,walls,factories:stop?[]:companyEnclosures(now),stop}};
  };
  const free=t=>t!=='core'&&s.board.cells[t].counters.pollution<3&&!s.board.pieces.some(p=>p.tileId===t&&p.definitionId==='factory');
  const hits=furnace===undefined?null:companyPollutionRays(furnace).map(ray=>ray.find(free)??null);
  return {LEFT:one('LEFT'),RIGHT:one('RIGHT'),pollution:hits&&{tiles:hits.filter(Boolean),toxic:hits.filter(x=>!x).length,stop:supply.pollution<6?'supply':null}};
}
