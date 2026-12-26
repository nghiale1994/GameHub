import { copyJson } from '../engine/codec.js';
import { RuleError } from './programs.js';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,required,optional=[])=>obj(x)&&required.every(k=>Object.hasOwn(x,k))&&Object.keys(x).every(k=>required.includes(k)||optional.includes(k));
const integer=x=>Number.isSafeInteger(x);
const fail=code=>{throw new RuleError(code);};
const need=(ok,code='INVALID_EFFECT_ARGS')=>{if(!ok)fail(code);};
/** Literal JSON arguments may contain a single-key {$ref:"binding..."} object.
 * References are limited to program binding and explicitly configured effect memory.
 * No eval, prototype traversal, arbitrary world assignment or client script. */
export function resolveEffectArgs(raw,{binding,memory={}}){
  function resolve(value){
    if(Array.isArray(value))return value.map(resolve);
    if(obj(value)){
      if(Object.hasOwn(value,'$ref')){
        if(Object.keys(value).length!==1||typeof value.$ref!=='string')fail('INVALID_EFFECT_REFERENCE');
        const [root,...parts]=value.$ref.split('.');if(!['binding','memory'].includes(root)||!parts.length||!parts.every(id))fail('INVALID_EFFECT_REFERENCE');
        let result=root==='binding'?binding:memory;
        for(const key of parts){if(!result||typeof result!=='object'||!Object.hasOwn(result,key))fail('UNKNOWN_EFFECT_REFERENCE');result=result[key];}
        return copyJson(result);
      }
      return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,resolve(v)]));
    }return value;
  }
  return resolve(copyJson(raw));
}
/** Generic effect handlers. Game specifies keys/rules and event redaction policy.
 * `present` MUST explicitly return the audience-safe event(s), or [] to suppress.
 * Existing transaction engine validates and commits all state + event changes atomically.
 */
export function createDomainEffects({resources,board,edgeMarkers,cards,phases,random,queries,present}){
  need(typeof present==='function','MISSING_EVENT_POLICY');
  const configs=[resources,board,edgeMarkers,cards,phases,random].filter(Boolean);need(configs.every(c=>obj(c)&&id(c.key))&&new Set(configs.map(c=>c.key)).size===configs.length,'INVALID_EFFECT_CONFIG');
  for(const c of [resources,board,edgeMarkers,cards,phases].filter(Boolean))need(c.rules&&typeof c.rules.validate==='function','INVALID_EFFECT_CONFIG');
  if(queries)need(typeof queries.resolve==='function'&&random,'INVALID_QUERY_EFFECT_CONFIG');
  const effects={};
  function memory(state){if(!random)return {};const m=state[random.key];need(exact(m,['ordinal','values'])&&integer(m.ordinal)&&m.ordinal>=0&&obj(m.values),'INVALID_RANDOM_MEMORY');return m.values;}
  function slot(state){need(random,'MISSING_RANDOM_MEMORY');memory(state);const m=state[random.key];need(m.ordinal<Number.MAX_SAFE_INTEGER,'RANDOM_ORDINAL_LIMIT');return 'effect-'+m.ordinal++;}
  function event(ctx,kind,payload){const views=present({kind,payload:copyJson(payload),binding:copyJson(ctx.binding),state:copyJson(ctx.state)});need(Array.isArray(views)&&views.every(v=>exact(v,['audience','payload'])),'INVALID_EVENT_POLICY');for(const v of views)ctx.emit({kind,audience:copyJson(v.audience),payload:copyJson(v.payload)});}
  function add(name,fn){effects[name]=ctx=>{const args=resolveEffectArgs(ctx.args,{binding:ctx.binding,memory:memory(ctx.state)});fn(ctx,args);};}
  const value=(ctx,c)=>{const s=ctx.state[c.key];need(c.rules.validate(s),'INVALID_EFFECT_STATE');return s;};
  const requireArgs=(a,required,optional=[])=>need(exact(a,required,optional));
  function bounded(before,amount,min,max,mode){need(integer(before)&&integer(amount)&&integer(min)&&integer(max)&&min<=max&&['strict','clamp'].includes(mode));const n=before+amount;need(integer(n),'EFFECT_OVERFLOW');if(mode==='strict')need(n>=min&&n<=max,'EFFECT_BOUND');return Math.max(min,Math.min(max,n));}
  if(resources)add('resource-delta',(c,a)=>{requireArgs(a,['deltas']);const r=resources.rules.apply(value(c,resources),a.deltas);c.state[resources.key]=r.accounts;for(const change of r.changes)event(c,'RESOURCE_CHANGED',change);});
  if(resources?.rules.set)add('resource-set',(c,a)=>{requireArgs(a,['values']);const r=resources.rules.set(value(c,resources),a.values);c.state[resources.key]=r.accounts;for(const change of r.changes)if(change.before!==change.after)event(c,'RESOURCE_CHANGED',change);});
  if(board){
    const rules=board.rules;
    add('counter-set',(c,a)=>{requireArgs(a,['tileId','counterId','value']);const s=value(c,board),before=s.cells[a.tileId]?.counters[a.counterId];c.state[board.key]=rules.setCounter(s,a);event(c,'CELL_COUNTER_CHANGED',{tileId:a.tileId,counterId:a.counterId,before,after:a.value});});
    add('counter-delta',(c,a)=>{requireArgs(a,['tileId','counterId','amount']);const s=value(c,board),before=s.cells[a.tileId]?.counters[a.counterId];need(integer(before)&&integer(a.amount)&&integer(before+a.amount));const after=before+a.amount;c.state[board.key]=rules.setCounter(s,{tileId:a.tileId,counterId:a.counterId,value:after});event(c,'CELL_COUNTER_CHANGED',{tileId:a.tileId,counterId:a.counterId,before,after});});
    add('terrain-set',(c,a)=>{requireArgs(a,['tileId','terrainId']);const s=value(c,board),before=s.cells[a.tileId]?.terrainId;c.state[board.key]=rules.setTerrain(s,a);event(c,'TERRAIN_CHANGED',{tileId:a.tileId,before,after:a.terrainId});});
    add('piece-relocate',(c,a)=>{requireArgs(a,['pieceId','to']);const r=rules.relocate(value(c,board),a);c.state[board.key]=r.state;event(c,'PIECE_RELOCATED',{pieceId:r.pieceId,from:r.from,to:r.to});});
    add('piece-place',(c,a)=>{requireArgs(a,['piece']);c.state[board.key]=rules.addPiece(value(c,board),a.piece);event(c,'PIECE_PLACED',{pieceId:a.piece.id,tileId:a.piece.tileId,definitionId:a.piece.definitionId});});
    add('piece-remove',(c,a)=>{requireArgs(a,['pieceId']);const s=value(c,board),p=s.pieces.find(x=>x.id===a.pieceId);need(p,'UNKNOWN_PIECE');c.state[board.key]=rules.removePiece(s,a.pieceId);event(c,'PIECE_REMOVED',{pieceId:p.id,tileId:p.tileId});});
    add('piece-number-delta',(c,a)=>{requireArgs(a,['pieceId','field','amount','min','max','mode']);need(id(a.field));const s=value(c,board),p=s.pieces.find(x=>x.id===a.pieceId);need(p,'UNKNOWN_PIECE');const before=p.data[a.field],after=bounded(before,a.amount,a.min,a.max,a.mode);c.state[board.key]=rules.setPieceData(s,{pieceId:p.id,data:{...p.data,[a.field]:after}});event(c,'PIECE_STAT_CHANGED',{pieceId:p.id,field:a.field,before,after});});
    add('piece-data-set',(c,a)=>{requireArgs(a,['pieceId','data']);c.state[board.key]=rules.setPieceData(value(c,board),a);event(c,'PIECE_DATA_CHANGED',{pieceId:a.pieceId});});
  }
  if(edgeMarkers){
    const rules=edgeMarkers.rules;
    add('edge-marker-upsert',(c,a)=>{requireArgs(a,['marker']);need(obj(a.marker));const s=value(c,edgeMarkers),before=s.find(m=>m.id===a.marker.id)??null;c.state[edgeMarkers.key]=rules.upsert(s,a.marker);event(c,'EDGE_MARKER_CHANGED',{operation:'upsert',markerId:a.marker.id,before,after:a.marker});});
    add('edge-marker-remove',(c,a)=>{requireArgs(a,['markerId']);const s=value(c,edgeMarkers),before=s.find(m=>m.id===a.markerId);need(before,'UNKNOWN_EDGE_MARKER');c.state[edgeMarkers.key]=rules.remove(s,a.markerId);event(c,'EDGE_MARKER_CHANGED',{operation:'remove',markerId:a.markerId,before});});
  }
  if(cards){const rules=cards.rules;const moved=(c,r)=>{c.state[cards.key]=r.zones;event(c,'CARD_MOVED',{cardId:r.cardId,from:r.from,to:r.to});};
    add('card-move',(c,a)=>{requireArgs(a,['from','to','cardId'],['position']);moved(c,rules.move(value(c,cards),a));});
    add('card-draw',(c,a)=>{requireArgs(a,['from','to','empty']);need(['skip','reject'].includes(a.empty));const s=value(c,cards);need(id(a.from)&&id(a.to)&&a.from!==a.to&&Object.hasOwn(s,a.from)&&Object.hasOwn(s,a.to),'INVALID_ZONE_STATE');if(!s[a.from].length&&a.empty==='skip'){event(c,'CARD_STEP_SKIPPED',{from:a.from,to:a.to,reason:'empty'});return;}moved(c,rules.draw(s,a));});
    if(random){
      add('card-random',(c,a)=>{
        requireArgs(a,['from','to','empty'],['eligible','announce']);
        need(['skip','reject'].includes(a.empty)&&(!Object.hasOwn(a,'announce')||typeof a.announce==='boolean'));
        const s=value(c,cards);need(id(a.from)&&id(a.to)&&a.from!==a.to&&Object.hasOwn(s,a.from)&&Object.hasOwn(s,a.to),'INVALID_ZONE_STATE');
        if(a.eligible!==undefined)need(Array.isArray(a.eligible)&&new Set(a.eligible).size===a.eligible.length&&a.eligible.every(x=>s[a.from].includes(x)),'INVALID_CARD_RANDOM');
        const candidates=s[a.from].filter(x=>a.eligible===undefined||a.eligible.includes(x));
        if(!candidates.length){need(a.empty==='skip','EMPTY_ZONE');event(c,'CARD_STEP_SKIPPED',{from:a.from,to:a.to,reason:'empty'});return;}
        const r=candidates.length===1?rules.move(s,{from:a.from,to:a.to,cardId:candidates[0]}):rules.chooseRandom(s,{from:a.from,to:a.to,eligible:a.eligible,slot:slot(c.state),sample:c.sample});
        // Deliberately announce only the process, not the candidate identities or
        // selected card. Normal CARD_MOVED redaction governs the outcome.
        if(a.announce)event(c,'CARD_RANDOM_SELECTED',{from:a.from,to:a.to,count:candidates.length,method:candidates.length===1?'only':'random'});
        moved(c,r);
      });
      add('card-shuffle',(c,a)=>{requireArgs(a,['zone']);const s=value(c,cards);need(id(a.zone)&&Object.hasOwn(s,a.zone),'INVALID_ZONE_STATE');if(s[a.zone].length<2){event(c,'CARD_STEP_SKIPPED',{zone:a.zone,reason:'fewer-than-two'});return;}c.state[cards.key]=rules.shuffle(s,{zone:a.zone,slotPrefix:slot(c.state),sample:c.sample});event(c,'CARDS_SHUFFLED',{zone:a.zone,count:s[a.zone].length});});
    }
  }
  if(phases){const rules=phases.rules;const applyPhase=(c,r)=>{c.state[phases.key]=r.cycle;if(r.undo==='lock')c.lock('phase-boundary');event(c,r.event.kind,r.event.payload);};
    add('phase-advance',(c,a)=>{requireArgs(a,['expectedPhase']);applyPhase(c,rules.advance(value(c,phases),a.expectedPhase));});
    add('phase-reorder',(c,a)=>{requireArgs(a,['order']);const s=value(c,phases);c.state[phases.key]=rules.reorder(s,a.order);event(c,'TURN_ORDER_CHANGED',{order:c.state[phases.key].order});});
    if(rules.retire)add('phase-retire',(c,a)=>{requireArgs(a,['actorId']);applyPhase(c,rules.retire(value(c,phases),a.actorId));});
    add('phase-finish',(c,a)=>{requireArgs(a,['outcome']);applyPhase(c,rules.finish(value(c,phases),a.outcome));});
  }
  if(queries)add('rule-query',(c,a)=>{requireArgs(a,['query','base','context','store']);need(id(a.query)&&id(a.store)&&obj(a.context));const result=queries.resolve({query:a.query,state:c.state,base:a.base,context:a.context});memory(c.state)[a.store]=copyJson(result.value);event(c,'RULE_QUERY_RESOLVED',{query:a.query,store:a.store,result:result.value,trace:result.trace});});
  if(random){
    add('random-sample',(c,a)=>{requireArgs(a,['candidates','store']);need(Array.isArray(a.candidates)&&a.candidates.length>0&&a.candidates.length<=1024&&id(a.store));const fixed=a.candidates.length===1,result=fixed?a.candidates[0]:c.sample(slot(c.state),a.candidates);memory(c.state)[a.store]=copyJson(result);event(c,fixed?'FIXED_RESULT':'RANDOM_RESOLVED',{store:a.store,result});});
    add('memory-clear',(c,a)=>{requireArgs(a,[]);memory(c.state);c.state[random.key].values={};});
  }
  return Object.freeze(effects);
}
