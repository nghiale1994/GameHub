/** Rectangular topology, no game content. Explicit IDs, orthogonal adjacency. */
export function rectangularGrid(width, height) {
  if (![width,height].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=64)) throw new TypeError('Invalid grid dimensions');
  return Array.from({length:width*height},(_,id)=>({id,x:id%width,y:Math.floor(id/width)}));
}
export function adjacent(grid, from, to) {
  const a=grid.find(t=>t.id===from), b=grid.find(t=>t.id===to);
  return !!a && !!b && Math.abs(a.x-b.x)+Math.abs(a.y-b.y)===1;
}
export function connected(grid, source, target, passable) {
  if(!grid.some(t=>t.id===source&&passable(t))||!grid.some(t=>t.id===target&&passable(t)))return false;
  const visited=new Set([source]), queue=[source];
  for(let i=0;i<queue.length;i++){
    const cell=queue[i]; if(cell===target)return true;
    for(const t of grid) if(!visited.has(t.id)&&passable(t)&&adjacent(grid,cell,t.id)){visited.add(t.id);queue.push(t.id);}
  }
  return false;
}
