const SQRT3=Math.sqrt(3),id=x=>typeof x==='string'&&x.length>0;
/** Geometry only. A game supplies its own coordinates and visible edge markers;
 * this never infers adjacency, ownership, movement or a board-game map. */
export function axialBoardLayout(tiles,markers=[]){
  if(!Array.isArray(tiles)||!tiles.length||tiles.length>4096||!tiles.every(t=>id(t?.id)&&Number.isSafeInteger(t.x)&&Number.isSafeInteger(t.y)&&Math.abs(t.x)<=32767&&Math.abs(t.y)<=32767)||new Set(tiles.map(t=>t.id)).size!==tiles.length||new Set(tiles.map(t=>`${t.x},${t.y}`)).size!==tiles.length||!Array.isArray(markers)||markers.length>32768)throw new TypeError('Invalid projected hex geometry');
  const centers=tiles.map(t=>({id:t.id,x:SQRT3*(t.x+t.y/2),y:1.5*t.y}));
  const minX=Math.min(...centers.map(t=>t.x))-SQRT3/2,minY=Math.min(...centers.map(t=>t.y))-1,maxX=Math.max(...centers.map(t=>t.x))+SQRT3/2,maxY=Math.max(...centers.map(t=>t.y))+1;
  const w=maxX-minX,h=maxY-minY,byId=new Map(centers.map(t=>[t.id,t]));
  const normalize=(x,y)=>({left:(x-minX)/w*100,top:(y-minY)/h*100});
  const positioned=centers.map(t=>({id:t.id,...normalize(t.x,t.y),width:SQRT3/w*100,height:2/h*100}));
  const seen=new Set(),edges=markers.map(m=>{if(!m||!id(m.id)||seen.has(m.id)||!byId.has(m.from)||!byId.has(m.to)||m.from===m.to)throw new TypeError('Invalid projected edge marker');seen.add(m.id);const a=byId.get(m.from),b=byId.get(m.to);return {id:m.id,...normalize((a.x+b.x)/2,(a.y+b.y)/2),angle:Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI,sideWidth:100/w,sideHeight:100/h};});
  return {ratio:w/h,tiles:positioned,markers:edges};
}
