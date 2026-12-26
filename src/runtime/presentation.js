/** Presentation only: never changes authoritative game state, never resolves rules/RNG.
 * Imported by a game's runtime after joining the room, not by the catalog shell.
 */
const durations=Object.freeze({DOTW_REVEAL_SKIPPED:1800,DIGITAL_REVEAL_USED:900,DIGITAL_REVEAL_DECLINED:900,DIGITAL_REVEAL_ACTIONS_DECLINED:900,DOTW_CORE_RESTORED:1000,DOTW_ENGINE_BEAT:800,DOTW_DIRECTION_CHANGED:550,DOTW_TOXIC_TRIGGERED:800,DOTW_TOXIC_COMPLETED:500,DOTW_TOXIC_CHANGED:350,DOTW_MACHINE_LOSS:800,SETUP_BOARD_BUILT:750,SETUP_PLACEMENT_OPENED:500,DIGITAL_HAND_REFILLED:750,DIGITAL_HAND_FALLBACK:700,ROSTER_HAND_DRAWN:700,MACHINE_CARD_PEEKED:900,DECK_DRAW_STARTED:650,DECK_CARD_REVEALED:900,DECK_CARD_RESOLVED:650,DECK_REFILLED:750,DECK_DRAW_SKIPPED:400,ACTOR_RETIRED:650,DIGITAL_PASSIVES_CHANGED:550,ORDER_CHOICE_COMMITTED:500,CARD_RANDOM_SELECTED:850,SETUP_BOARD_READY:650,SETUP_SHUFFLED:650,SETUP_DEALT:700,SETUP_COMPLETED:800,RANDOM_RESOLVED:900,FIXED_RESULT:420,CARD_MOVED:700,CARDS_SHUFFLED:650,CARD_STEP_SKIPPED:350,DIGITAL_SELECTION_OPENED:500,SELECTION_REVEALED:850,EFFECT_BATCH_STARTED:400,EFFECT_STARTED:550,EFFECT_COMPLETED:430,EFFECT_SKIPPED:400,EFFECT_BATCH_ORDERED:500,EFFECT_BATCH_COMPLETED:400,PIECE_MOVED:650,PIECE_RELOCATED:550,PIECE_PLACED:650,PIECE_REMOVED:650,PIECE_STAT_CHANGED:600,CELL_COUNTER_CHANGED:550,TERRAIN_CHANGED:550,EDGE_MARKER_CHANGED:550,RESOURCE_CHANGED:350,PHASE_ENTERED:500,GAME_ENDED:850,TURN_ORDER_CHANGED:500});
export const defaultEventDuration=event=>durations[event.kind]??350;
const clone=x=>structuredClone(x);
function eventIndex(e){const match=/^(\d+):(\d+)$/.exec(e?.id??'');if(!match||!Number.isSafeInteger(e.revision)||e.revision<1||Number(match[1])!==e.revision||!Number.isSafeInteger(Number(match[2]))||typeof e.kind!=='string')throw new TypeError('Invalid authority event');return Number(match[2]);}
/** The first view establishes a cursor and renders directly, without replaying
 * historical events on join/reload. Each later complete authority read is queued
 * in revision/index order; invisible event index gaps are allowed. While busy,
 * the renderer must disable commands. Only display state is advanced by reducers.
 */
export function createEventPresentation({onChange=()=>{},onEvent=()=>{},reduce=(state)=>state,durationFor=defaultEventDuration,onError=()=>{},schedule=(fn,ms)=>setTimeout(fn,ms),cancel=handle=>clearTimeout(handle)}={}){
  if(![onChange,onEvent,reduce,durationFor,onError,schedule,cancel].every(f=>typeof f==='function'))throw new TypeError('Invalid presentation adapter');
  let latest=null,display=null,current=null,timer=null,pending=[],disposed=false,requiredRevision=0,history=[];
  const busy=()=>current!==null||pending.length>0;
  function snapshot(){return {authoritative:latest===null?null:clone(latest),display:display===null?null:clone(display),currentEvent:current===null?null:clone(current),queued:pending.length,busy:busy(),canInteract:!disposed&&latest!==null&&!busy()&&latest.revision>=requiredRevision,disposed};}
  function report(error){try{onError(error);}catch{/* presentation feedback must not affect authority */}}
  function notify(){if(!disposed){try{onChange(snapshot());}catch(e){report(e);}}}
  function reconcile(){if(latest!==null)display=clone(latest);}
  function play(){
    if(disposed||current!==null)return;
    if(!pending.length){reconcile();notify();return;}
    current=pending.shift();history.push(clone(current));const event=clone(current);let ms=defaultEventDuration(event);
    try{const configured=durationFor(event);if(!Number.isSafeInteger(configured)||configured<1||configured>30000)throw new TypeError('Invalid event duration');ms=configured;}catch(e){report(e);}
    try{const state=reduce(clone(display.state),event,clone(latest.state));if(state===undefined)throw new TypeError('Missing presentation state');display={revision:display.revision,state:clone(state)};}catch(e){report(e);}
    notify();if(disposed)return;
    try{onEvent(event,snapshot());}catch(e){report(e);}
    if(disposed)return;
    timer=schedule(()=>{timer=null;current=null;play();},ms);
  }
  function ingest({view,events}={}){
    if(disposed)return false;if(!view||!Number.isSafeInteger(view.revision)||view.revision<0||!Object.hasOwn(view,'state')||!Array.isArray(events))throw new TypeError('Invalid authority read');
    if(latest!==null&&view.revision<latest.revision)return false;
    // Validate complete read before modifying UI state. Same or older revision is
    // immutable, so events from it have already been consumed/queued.
    const ids=new Set(),batch=events.map(e=>{const index=eventIndex(e);if(e.revision>view.revision||ids.has(e.id))throw new TypeError('Invalid authority event batch');ids.add(e.id);return {event:clone(e),index};});
    if(latest===null){history=batch.sort((a,b)=>a.event.revision-b.event.revision||a.index-b.index).map(x=>x.event);latest=clone(view);display=clone(view);notify();return true;}
    if(view.revision===latest.revision)return false;
    const after=latest.revision;const fresh=batch.filter(x=>x.event.revision>after).sort((a,b)=>a.event.revision-b.event.revision||a.index-b.index).map(x=>x.event);
    latest=clone(view);pending.push(...fresh);
    if(current===null)play();else notify();return true;
  }
  function requireRevision(revision){if(!Number.isSafeInteger(revision)||revision<0)throw new TypeError('Invalid required revision');requiredRevision=Math.max(requiredRevision,revision);notify();}
  function dispose(){if(disposed)return;disposed=true;if(timer!==null)cancel(timer);timer=null;pending=[];current=null;}
  return Object.freeze({ingest,snapshot,history:()=>clone(history),requireRevision,dispose,get cursor(){return latest?.revision??0;},get canInteract(){return snapshot().canInteract;}});
}
