// Marks drawn over a hex board to show what something would do: framed tiles, ghost edges and
// arrows. The game says what to mark; this only knows where tiles and edges lie.
import {axialBoardLayout} from './board-layout.js';
const array=x=>Array.isArray(x)?x:[];
const frame='polygon(evenodd,50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%,50% 0,50% 8%,8% 29.5%,8% 70.5%,50% 92%,92% 70.5%,92% 29.5%,50% 8%)';

/** refs in an arrow: {tileId} its middle, {from,to} the middle of that edge, and with
 * rotationDeg and end 'head' or 'tail' one end of something lying along that edge. */
export function markGeometry(tiles,marks){
  const edges=[...array(marks.walls),...array(marks.arrows).flatMap(a=>a.points.filter(p=>p.from))],layout=axialBoardLayout(tiles,edges.map((e,i)=>({id:'mark-'+i,from:e.from,to:e.to}))),places=new Map(layout.tiles.map(t=>[t.id,t])),ratio=layout.ratio;
  // One unit is the side of a tile; the drawing is 100 high and keeps the shape of the board.
  const unit=layout.markers[0]?layout.markers[0].sideHeight:0,rad=d=>d*Math.PI/180,mid=new Map(edges.map((e,i)=>[e,layout.markers[i]]));
  const at=p=>{if(p.tileId){const t=places.get(p.tileId);return [t.left*ratio,t.top];}const m=mid.get(p),x=m.left*ratio,y=m.top;if(!p.end)return [x,y];const k=(p.end==='head'?.5:-.5)*unit;return [x+Math.cos(rad(p.rotationDeg))*k,y+Math.sin(rad(p.rotationDeg))*k];};
  const shorten=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k];
  return {width:100*ratio,height:100,tiles:array(marks.tiles).filter(t=>places.has(t.tileId)).map(t=>({...t,place:places.get(t.tileId)})),
    walls:array(marks.walls).map(w=>{const m=mid.get(w),x=m.left*ratio,y=m.top,dx=-Math.sin(rad(m.angle))*.5*unit,dy=Math.cos(rad(m.angle))*.5*unit;return [[x-dx,y-dy],[x+dx,y+dy]];}),
    arrows:array(marks.arrows).map(a=>{const p=a.points.map(at).filter((q,i,all)=>!i||Math.hypot(q[0]-all[i-1][0],q[1]-all[i-1][1])>.4);if(p.length===2&&a.short)return [shorten(...p,a.short[0]),shorten(...p,a.short[1])];return p;})};
}
export function drawBoardMarks({el,addImage,tiles,marks}){
  const g=markGeometry(tiles,marks),nodes=[],ns='http://www.w3.org/2000/svg';
  for(const t of g.tiles){
    const box=el('div','','gh-mark-tile');box.dataset.tone=t.tone??'take';if(t.low)box.dataset.low='true';box.setAttribute('aria-hidden','true');for(const [k,v] of [['left',t.place.left],['top',t.place.top],['width',t.place.width],['height',t.place.height]])box.style.setProperty(k,v+'%');box.style.setProperty('--gh-mark-frame',frame);
    if(t.badge||t.assetId){const b=el('span',t.badge??'','gh-mark-badge');if(t.assetId)addImage(b,t.assetId,'');box.append(b);}nodes.push(box);
  }
  if((g.walls.length||g.arrows.length)&&typeof document.createElementNS==='function'){
    const make=(tag,attrs)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;},path=p=>'M'+p.map(q=>q.map(x=>x.toFixed(2)).join(' ')).join('L');
    const svg=make('svg',{class:'gh-mark-lines',viewBox:`0 0 ${g.width.toFixed(3)} ${g.height}`,'aria-hidden':'true'});
    for(const w of g.walls)svg.append(make('path',{d:path(w),class:'gh-mark-under'}),make('path',{d:path(w),class:'gh-mark-wall'}));
    for(const p of g.arrows){
      const [a,b]=p.slice(-2),turn=Math.atan2(b[1]-a[1],b[0]-a[0]),tip=k=>[b[0]+Math.cos(turn)*k[0]-Math.sin(turn)*k[1],b[1]+Math.sin(turn)*k[0]+Math.cos(turn)*k[1]],head=[[1.1,0],[-1.5,1.6],[-1.5,-1.6]].map(tip),d=path([...p.slice(0,-1),tip([-1.2,0])]);
      svg.append(make('path',{d,class:'gh-mark-under gh-mark-thin'}),make('path',{d:path(head)+'Z',class:'gh-mark-head'}),make('path',{d,class:'gh-mark-arrow'}));
    }
    nodes.push(svg);
  }
  return nodes;
}
