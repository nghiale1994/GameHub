/** Motion for the axial board. It only replays what an event or a restored state
 * already says; it never decides a result and never changes a view model.
 * The board is redrawn as a whole, so a running motion is resumed on the new nodes. */
const centre=r=>({x:r.left+r.width/2,y:r.top+r.height/2});
const lift=.35;
// Six sides in order front, back, right, left, top, bottom: how each is placed, and how to turn it to the front.
const DIE_TURNS=[['rotateY(0deg)','rotateY(0deg)'],['rotateY(180deg)','rotateY(-180deg)'],['rotateY(90deg)','rotateY(-90deg)'],['rotateY(-90deg)','rotateY(90deg)'],['rotateX(90deg)','rotateX(-90deg)'],['rotateX(-90deg)','rotateX(90deg)']];
// Where the die touches the board: path in die sizes (%), height of the hop that follows, angles left to turn.
const DIE_BEATS=[{at:0,x:-300,y:70,from:150,spin:-190,tumble:-1080},{at:.3,x:-160,y:26,hop:85,spin:-110,tumble:-630},{at:.62,x:-55,y:4,hop:34,spin:-42,tumble:-225},{at:.84,x:-10,y:0,hop:9,spin:-8,tumble:-45},{at:1,x:0,y:0,spin:0,tumble:0}];
const UP='cubic-bezier(.33,.67,.67,1)',DOWN='cubic-bezier(.33,0,.67,.33)';
/** The six printed sides, and the turn that leaves the drawn face toward the players. */
export function dieSides(faces,face){const sides=[...Array(6)].map((_,i)=>faces[i%faces.length]);let at=sides.indexOf(face);if(at<0){at=0;sides[0]=face;}return {sides,at,rest:DIE_TURNS[at][1]};}
export function createBoardMotion({now=()=>performance.now(),reduced=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches}={}){
  let last=null,edges=null,run=null,floats=[],floatKey='';
  const remember=board=>new Map(board.pieces.map(p=>[p.id,p.tileId])),rememberEdges=board=>new Map((board.edgeMarkers??[]).map(m=>[m.id,{from:m.from,to:m.to,turn:m.rotationDeg}]));
  function plan(board,event,ms){
    const p=event?.payload??{},items=[];
    if(!event){
      // A step taken back arrives as a new state without events: show pieces returning.
      if(last)for(const piece of board.pieces){const from=last.get(piece.id);if(from&&from!==piece.tileId)items.push({type:'fly',pieceId:piece.id,points:[from]});}
      return items.length?{items,ms:600}:null;
    }
    if(['PIECE_MOVED','PIECE_RELOCATED'].includes(event.kind)&&p.pieceId&&p.from!==p.to){const path=Array.isArray(p.path)&&p.path.length>1?p.path.slice(0,-1):[p.from];items.push({type:'fly',pieceId:p.pieceId,points:path});}
    else if(event.kind==='PIECE_PLACED')items.push({type:'pop',node:'piece-'+p.pieceId});
    else if(event.kind==='EDGE_MARKER_CHANGED'&&p.operation==='upsert')items.push({type:'pop',node:'edge-'+p.markerId});
    else if(event.kind==='CELL_COUNTER_CHANGED'&&Number.isSafeInteger(p.before)&&Number.isSafeInteger(p.after)&&p.before!==p.after)items.push({type:p.after>p.before?'gain':'lose',tileId:p.tileId,resource:p.counterId});
    // Components that travel say where from or where to; the event names both ends.
    const change=items.find(i=>['gain','lose'].includes(i.type));
    if(change?.type==='gain'&&p.from&&p.from!==p.tileId)Object.assign(change,{type:'send',from:p.from});
    if(change?.type==='lose'&&p.to==='toxic')items.length=0; // the next event carries it to the track
    else if(change?.type==='lose'&&p.to)Object.assign(change,{type:'leave',to:p.to});
    if(event.kind==='DOTW_TOXIC_CHANGED')items.push(p.after>p.before&&p.from?{type:'track',from:p.from,resource:'pollution',metric:'toxic'}:{type:'beat',metric:'toxic'});
    if(event.kind==='DOTW_DIRECTION_CHANGED')items.push({type:'beat',metric:'machine-direction'},...(board.edgeMarkers??[]).filter(m=>m.definitionId==='engine').map(m=>({type:'beat',node:'edge-'+m.id})));
    if(event.kind==='DOTW_ENCLOSURES_FROZEN')items.push(...(p.tiles??[]).map(tileId=>({type:'ring',tileId})));
    if(event.kind==='DOTW_TOXIC_TRIGGERED'&&p.furnace)items.push({type:'ring',tileId:p.furnace},{type:'beat',metric:'toxic'});
    // One beat moves both engines together; the walls they leave behind fade in.
    if(event.kind==='DOTW_ENGINE_BEAT')for(const m of p.markers??[]){const from=edges?.get(m.id);if(!from)items.push({type:'pop',node:'edge-'+m.id});else if(from.from!==m.from||from.to!==m.to)items.push({type:'slide',node:'edge-'+m.id,from});}
    return items.length?{items,ms}:null;
  }
  function play(stage,board,{event=null,duration=600,art=()=>null,roll=null,notice=null,floats:changes=[]}={}){
    const key=event?.id??'';
    if(event?run?.key!==key:!run||run.key!==''||now()-run.start>=run.ms||[...remember(board)].some(([id,tile])=>last?.get(id)!==tile)){
      const next=plan(board,event,Math.max(200,duration-80));run=next||roll||notice?{key,start:now(),ms:next?.ms??duration,items:next?.items??[]}:null;
    }
    last=remember(board);edges=rememberEdges(board);
    if(typeof stage.animate!=='function'||typeof stage.getBoundingClientRect!=='function')return;
    if(event&&key!==floatKey){floatKey=key;for(const c of changes)float(c,board);}drawFloats(stage,board,art);
    if(!run)return;
    // The shared counters stand on the board or, in the one-screen layout, beside it.
    const counter=id=>{const q='.gh-metric[data-resource='+JSON.stringify(id)+']';return stage.querySelector(q)??stage.closest?.('.gh-stage')?.querySelector('.gh-stage-counters '+q)??null;};
    const elapsed=now()-run.start,still=reduced(),origin=stage.getBoundingClientRect(),find=id=>stage.querySelector('[data-action='+JSON.stringify(id)+']'),cell=id=>stage.querySelector('.gh-hex-cell[data-tile='+JSON.stringify(id)+']');
    const start=(node,frames,ms,options={})=>{const a=node.animate(frames,{duration:ms,easing:'ease-in-out',fill:'both',...options});a.currentTime=Math.min(elapsed,ms);return a;};
    // End states follow the clock, not the frames: a slow or hidden page never keeps a piece invisible.
    const at=(ms,done)=>{if(ms<=elapsed)done();else setTimeout(done,ms-elapsed);};
    const layer=document.createElement('div');layer.className='gh-motion-layer';layer.setAttribute('aria-hidden','true');stage.append(layer);
    const token=(rect,src)=>{const t=document.createElement('div'),img=document.createElement('img');t.className='gh-motion-token';img.src=src;img.alt='';t.append(img);t.style.width=rect.width+'px';t.style.height=rect.height+'px';const c=centre(rect);t.style.left=c.x-origin.left-rect.width/2+'px';t.style.top=c.y-origin.top-rect.height/2+'px';layer.append(t);return t;};
    if(!still&&elapsed<run.ms)for(const item of run.items){
      if(item.type==='fly'){
        const node=find('piece-'+item.pieceId),img=node?.querySelector('img');if(!img)continue;
        const rect=node.getBoundingClientRect(),end=centre(rect),stops=item.points.map(id=>cell(id)).filter(Boolean).map(n=>centre(n.getBoundingClientRect()));if(!stops.length||!rect.width)continue;
        const t=token(rect,img.src),look=getComputedStyle(node),points=[...stops,end];t.style.border=look.border;t.style.borderRadius=look.borderRadius;t.style.background=look.backgroundColor;
        const art=getComputedStyle(img).transform;if(art&&art!=='none')t.firstChild.style.transform=art;
        node.style.visibility='hidden';
        start(t,points.map((q,i)=>({transform:`translate(${q.x-end.x}px,${q.y-end.y}px) scale(${i===points.length-1?1:1+lift})`})),run.ms);at(run.ms,()=>{t.remove();node.style.visibility='';});
      }else if(item.type==='slide'){
        const node=find(item.node),a=cell(item.from.from),b=cell(item.from.to);if(!node||!a||!b)continue;
        const p=centre(a.getBoundingClientRect()),q=centre(b.getBoundingClientRect()),end=centre(node.getBoundingClientRect()),x=(p.x+q.x)/2-end.x,y=(p.y+q.y)/2-end.y;
        // Turn the short way round, on the marker itself: its own art keeps the final heading.
        const now=board.edgeMarkers.find(m=>'edge-'+m.id===item.node)?.rotationDeg,turn=Number.isFinite(now)&&Number.isFinite(item.from.turn)?((item.from.turn-now)%360+540)%360-180:0,rest=getComputedStyle(node).transform,base=rest==='none'?'':rest;
        node.style.zIndex='5';start(node,[{transform:`translate(${x}px,${y}px) ${base} rotate(${turn}deg)`},{transform:`translate(0px,0px) ${base} rotate(0deg)`}],run.ms,{fill:'none'});at(run.ms,()=>{node.style.zIndex='';});
      }else if(item.type==='beat'){
        const node=item.node?find(item.node):counter(item.metric);if(node)start(node,[{scale:'1',filter:'none'},{scale:'1.35',filter:'drop-shadow(0 0 6px #ffb000)',offset:.4},{scale:'1',filter:'none'}],Math.min(run.ms,700),{fill:'none'});
      }else if(item.type==='ring'){
        const r=cell(item.tileId)?.getBoundingClientRect();if(!r)continue;
        const ring=document.createElement('div');ring.className='gh-motion-ring';ring.style.width=r.width+'px';ring.style.height=r.height+'px';ring.style.left=r.left-origin.left+'px';ring.style.top=r.top-origin.top+'px';layer.append(ring);
        start(ring,[{opacity:0},{opacity:1,offset:.2},{opacity:.55,offset:.5},{opacity:1,offset:.8},{opacity:0}],run.ms,{easing:'linear'});at(run.ms,()=>ring.remove());
      }else if(['send','leave','track'].includes(item.type)){
        // One token from its source to its destination, straight over whatever lies between.
        const origins=item.type==='leave'?item.tileId:item.from,home=cell(origins),src=art(item.resource);if(!home||!src)continue;
        const shown=item.type==='send'?[...(cell(item.tileId)?.querySelectorAll('.gh-cell-counter[data-resource='+JSON.stringify(item.resource)+'] .gh-cell-token')??[])].at(-1):null;
        const target=item.type==='track'?counter(item.metric)?.querySelector('img'):shown??cell(item.type==='leave'?item.to:item.tileId);if(!target)continue;
        const size=home.getBoundingClientRect().width*.3,a=centre(home.getBoundingClientRect()),b=centre(target.getBoundingClientRect()),t=token({left:b.x-size/2,top:b.y-size/2,width:size,height:size},src);
        // A stack showing a number stays; only a token of its own waits for the arrival.
        const wait=shown&&!shown.dataset.count?shown:null;if(wait)wait.style.visibility='hidden';
        start(t,[{transform:`translate(${a.x-b.x}px,${a.y-b.y}px) scale(.6)`,opacity:.4},{transform:`translate(${(a.x-b.x)*.7}px,${(a.y-b.y)*.7}px) scale(${1+lift})`,opacity:1,offset:.3},{transform:'translate(0px,0px) scale(1)',opacity:1}],run.ms);
        at(run.ms,()=>{t.remove();if(wait)wait.style.visibility='';});
      }else if(item.type==='pop'){
        const node=find(item.node);if(node)start(node,[{opacity:0,scale:'.3'},{opacity:1,scale:'1.35',offset:.6},{opacity:1,scale:'1'}],Math.min(run.ms,600),{fill:'none'});
      }else{
        const home=cell(item.tileId);if(!home)continue;
        const shown=[...home.querySelectorAll('.gh-cell-counter[data-resource='+JSON.stringify(item.resource)+'] .gh-cell-token')].at(-1);
        if(item.type==='gain'){if(shown)start(shown,[{opacity:0,scale:'2.2'},{opacity:1,scale:'1'}],Math.min(run.ms,480),{fill:'none'});}
        else{const src=art(item.resource),r=home.getBoundingClientRect(),size=r.width*.3,c=centre(r);if(src){const t=token({left:c.x-size/2,top:c.y-size/2,width:size,height:size},src);start(t,[{opacity:1,scale:'1.2'},{opacity:0,scale:'2.1'}],run.ms,{easing:'ease-out'});at(run.ms,()=>t.remove());}}
      }
    }
    if(notice&&elapsed<run.ms){
      const box=document.createElement('div');box.className='gh-motion-notice';if(notice.dataset?.tone)box.dataset.tone=notice.dataset.tone;box.append(notice);layer.append(box);
      // Readable from the first instant: a page that draws few frames still shows the card.
      if(!still)start(notice,[{opacity:1,transform:'scale(.85)'},{opacity:1,transform:'scale(1)',offset:.08},{opacity:1,transform:'scale(1)',offset:.94},{opacity:0,transform:'scale(.94)'}],run.ms,{easing:'linear'});
      at(run.ms,()=>box.remove());
    }
    if(roll)die(layer,roll,{still,duration,start,at});
  }
  // A change of a number rises from its leader or tile and fades. It outlives its own event, so
  // it is kept here and put back on every redrawn board; several at one place follow each other.
  const FLOAT=1700,FLOAT_GAP=680;
  const leaderOf=(board,f)=>board.pieces.find(p=>p.definitionId==='organizer'&&(f.color?p.factionColor===f.color:p.ownerId===f.actorId));
  function float(change,board){const at=change.tileId??leaderOf(board,change)?.tileId??'',before=Math.max(...floats.filter(f=>f.at===at).map(f=>f.start+FLOAT_GAP),now());floats.push({...change,at,start:before});}
  function drawFloats(stage,board,art){
    floats=floats.filter(f=>now()-f.start<FLOAT);if(!floats.length)return;
    const origin=stage.getBoundingClientRect(),layer=document.createElement('div');layer.className='gh-motion-layer gh-float-layer';layer.setAttribute('aria-hidden','true');stage.append(layer);
    for(const f of floats){
      const leader=f.tileId?null:leaderOf(board,f),home=stage.querySelector(f.tileId?'.gh-hex-cell[data-tile='+JSON.stringify(f.tileId)+']':'[data-action='+JSON.stringify('piece-'+leader?.id)+']');if(!home)continue;
      const r=home.getBoundingClientRect(),c=centre(r),tag=document.createElement('div'),text=document.createElement('span');tag.className='gh-motion-float';text.textContent=(f.amount>0?'+':'−')+Math.abs(f.amount);tag.append(text);
      const src=f.pieceId?stage.querySelector('[data-action='+JSON.stringify('piece-'+f.pieceId)+'] img')?.src:art(f.resource);if(src){const img=document.createElement('img');img.src=src;img.alt='';tag.append(img);}
      tag.style.left=c.x-origin.left+'px';tag.style.top=c.y-origin.top+'px';layer.append(tag);
      const passed=now()-f.start,rise=Math.max(34,(stage.querySelector('.gh-hex-cell')?.getBoundingClientRect().height??60)*1.15),place=y=>`translate(-50%,-50%) translateY(${-y}px)`,still=reduced();
      const a=tag.animate([{opacity:0,transform:place(0)},{opacity:1,transform:place(still?0:rise*.25),offset:.12},{opacity:1,transform:place(still?0:rise*.65),offset:.55},{opacity:0,transform:place(still?0:rise)}],{duration:FLOAT,delay:Math.max(0,-passed),easing:'linear',fill:'both'});a.currentTime=Math.max(0,passed);
      setTimeout(()=>tag.remove(),FLOAT-passed);
    }
  }
  // A solid die thrown over the board. The event already names the face: the throw is planned
  // backwards from it, so the die always comes to rest on that side.
  function die(layer,roll,{still,duration,start,at}){
    const add=(parent,name)=>{const n=document.createElement('div');n.className=name;parent.append(n);return n;};
    const box=add(layer,'gh-motion-die'),path=add(add(box,'gh-motion-cube'),'gh-die-path'),shadow=add(path,'gh-die-shadow'),lift=add(path,'gh-die-lift'),solid=add(lift,'gh-die-solid'),{sides,rest}=dieSides(roll.faces,roll.face);
    const shades=DIE_TURNS.map(([turn],i)=>{
      add(solid,'gh-die-core').style.transform=turn+' translateZ(calc(var(--die)*.46))';
      const side=add(solid,'gh-die-side'),img=document.createElement('img');side.style.transform=turn+' translateZ(calc(var(--die)*.467))';img.decoding='sync';img.src=sides[i];img.alt='';side.append(img);return add(side,'gh-die-shade');
    });
    const text=document.createElement('strong');text.textContent=roll.caption;if(roll.tone)text.dataset.tone=roll.tone;box.append(text);
    // Seen straight from above: at rest only the drawn side shows, flat and upright.
    const pose=(spin,tumble)=>`rotateZ(${spin}deg) rotate3d(1,.55,0,${tumble}deg) ${rest}`;
    solid.style.transform=pose(0,0);
    // Light from the upper left: a side darkens as it turns away.
    const shade=(turn,spin,tumble)=>{const n=new DOMMatrix(pose(spin,tumble)+' '+turn).transformPoint({x:0,y:0,z:1,w:0});return Math.min(.72,Math.max(0,.78-(-.32*n.x-.5*n.y+.8*n.z)));};
    DIE_TURNS.forEach(([turn],i)=>{shades[i].style.opacity=shade(turn,0,0);});
    if(still)return;
    const ms=Math.round(duration*.6),linear={easing:'linear'};
    text.style.visibility='hidden';at(ms,()=>{text.style.visibility='';});
    start(path,DIE_BEATS.map(b=>({offset:b.at,transform:`translate(${b.x}%,${b.y}%)`,easing:'linear'})),ms,linear);start(path,[{opacity:0},{opacity:1}],Math.round(ms*.09),linear);
    // Each hop is half a parabola up and half down; the shadow parts from the die and returns.
    const hops=(high,low)=>DIE_BEATS.flatMap((b,i)=>{const next=DIE_BEATS[i+1],ground={offset:b.at,...low(b.from??0),easing:UP};return next?[...(b.from?[{...ground,easing:DOWN}]:[ground,{offset:(b.at+next.at)/2,...high(b.hop),easing:DOWN}])]:[ground];});
    start(lift,hops(h=>({transform:`translateY(${-h}%) scale(${1+h/260})`}),h=>({transform:`translateY(${-h}%) scale(${1+h/260})`})),ms,linear);
    start(shadow,hops(h=>({transform:`translate(${h*.25}%,${h*.12}%) scale(${1+h/300})`,opacity:.55-h/400}),h=>({transform:`translate(${h*.25}%,${h*.12}%) scale(${1+h/300})`,opacity:.55-h/400})),ms,linear);
    start(solid,DIE_BEATS.map(b=>({offset:b.at,transform:pose(b.spin,b.tumble),easing:'linear'})),ms,linear);
    const steps=[...Array(41)].map((_,i)=>{const t=i/40,k=Math.max(1,DIE_BEATS.findIndex(b=>b.at>=t)),a=DIE_BEATS[k-1],b=DIE_BEATS[k],f=(t-a.at)/(b.at-a.at);return [a.spin+(b.spin-a.spin)*f,a.tumble+(b.tumble-a.tumble)*f];});
    DIE_TURNS.forEach(([turn],i)=>start(shades[i],steps.map(s=>({opacity:shade(turn,...s)})),ms,linear));
  }
  return Object.freeze({play,plan:(board,event,ms=600)=>plan(board,event,ms)});
}

/** Short pings on the axial or grid board: rings spread from a tile or a piece and fade.
 * They say "look here" and nothing else; a redraw of the board resumes them where they were. */
const PING_RINGS=3,PING_GAP=420,PING_MS=1500,PING_LIFE=PING_GAP*(PING_RINGS-1)+PING_MS;
export function createBoardPings({now=()=>performance.now(),reduced=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches}={}){
  let list=[];
  function draw(stage){
    list=list.filter(p=>now()-p.start<PING_LIFE);
    if(!stage||typeof stage.animate!=='function'||typeof stage.getBoundingClientRect!=='function')return;
    stage.querySelector('.gh-ping-layer')?.remove();if(!list.length)return;
    const origin=stage.getBoundingClientRect(),layer=document.createElement('div');layer.className='gh-ping-layer';layer.setAttribute('aria-hidden','true');stage.append(layer);
    for(const p of list){
      const cell=stage.querySelector('[data-tile='+JSON.stringify(p.tileId)+']'),box=cell?.getBoundingClientRect();if(!box?.width||!origin.width)continue;
      const part=p.pieceId?'piece-'+p.pieceId:p.markerId?'edge-'+p.markerId:null,piece=part?stage.querySelector('[data-action='+JSON.stringify(part)+']')?.getBoundingClientRect():null,from=piece?.width?piece:null,c=centre(from??box);
      const small=from?from.width:box.width*.3,large=box.width*(part?2.6:2),still=reduced();
      for(let i=0;i<(still?1:PING_RINGS);i++){
        const ring=document.createElement('div');ring.className='gh-ping-ring';if(p.color)ring.dataset.factionColor=p.color;
        ring.style.left=(c.x-origin.left)/origin.width*100+'%';ring.style.top=(c.y-origin.top)/origin.height*100+'%';layer.append(ring);
        // The size grows, not the scale: the ring keeps one thickness all the way out.
        const size=n=>({width:n+'px',height:n+'px'}),frames=still?[{...size(box.width*1.1),opacity:1},{...size(box.width*1.1),opacity:1,offset:.7},{...size(box.width*1.1),opacity:0}]:[{...size(small),opacity:0},{...size(small+(large-small)*.12),opacity:1,offset:.12},{...size(small+(large-small)*.6),opacity:.75,offset:.55},{...size(large),opacity:0}];
        const a=ring.animate(frames,{duration:still?PING_LIFE:PING_MS,delay:i*PING_GAP,easing:still?'linear':'ease-out',fill:'both'});a.currentTime=now()-p.start;
      }
    }
    setTimeout(()=>{if(layer.isConnected&&!list.some(p=>now()-p.start<PING_LIFE))layer.remove();},PING_LIFE+50);
  }
  // A new ping on the same place starts again instead of piling up.
  function add(ping,stage){list=[...list.filter(p=>p.tileId!==ping.tileId||p.pieceId!==ping.pieceId||p.markerId!==ping.markerId),{...ping,start:now()}].slice(-8);draw(stage);}
  return Object.freeze({add,draw});
}
