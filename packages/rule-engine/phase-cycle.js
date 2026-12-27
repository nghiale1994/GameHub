import { copyJson } from '../engine/codec.js';
import { RuleError } from './programs.js';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const distinct=a=>Array.isArray(a)&&new Set(a).size===a.length;
const fail=code=>{throw new RuleError(code);};
/** Configured round/turn stages. Optional permanent retirement changes
 * scheduling, not membership. Only an explicit domain outcome ends all-retired.
 * With singleTurnRounds a round is one turn of the first eligible actor: whoever leads the
 * order when the round stages end takes it, and nobody has to alternate. */
export function createPhaseCycle({roundPhases,turnPhases,maxRounds,participation=false,singleTurnRounds=false}){
  const rounds=copyJson(roundPhases), turns=copyJson(turnPhases);
  if(!Array.isArray(rounds)||!Array.isArray(turns)||typeof participation!=='boolean'||typeof singleTurnRounds!=='boolean')fail('INVALID_PHASE_SCHEMA');
  const all=[...rounds,...turns];
  if(!turns.length||!(maxRounds===null||int(maxRounds,1,10000))||!all.every(p=>p&&Object.keys(p).sort().join(',')==='id,undoOnEnter'&&id(p.id)&&['allow','lock'].includes(p.undoOnEnter))||!distinct(all.map(p=>p.id)))fail('INVALID_PHASE_SCHEMA');
  const roundMax=maxRounds??Number.MAX_SAFE_INTEGER;
  const stages=c=>c.kind==='round'?rounds:turns;
  const eligible=c=>c.order.filter(x=>!c.retired?.includes(x));
  function validate(c){
    if(!c||!distinct(c.order)||!c.order.length||!c.order.every(id)||!distinct(c.completed)||!c.completed.every(x=>c.order.includes(x))||!int(c.round,1,roundMax)||!int(c.turnNumber,0,Math.min(Number.MAX_SAFE_INTEGER,roundMax*c.order.length)))return false;
    if(participation?(!distinct(c.retired)||!c.retired.every(x=>c.order.includes(x))||!int(c.roundStartTurnNumber,0,(c.round-1)*c.order.length)||c.roundStartTurnNumber<c.round-1):Object.hasOwn(c,'retired')||Object.hasOwn(c,'roundStartTurnNumber'))return false;
    const prior=participation?c.roundStartTurnNumber:(c.round-1)*c.order.length;
    if(c.kind==='ended'){
      if(c.active!==null||c.phaseId!==null||c.phaseIndex!==null||!id(c.outcome))return false;
      if(c.outcome==='round-limit')return c.round===maxRounds&&eligible(c).length>0&&(singleTurnRounds?c.completed.length===1:eligible(c).every(x=>c.completed.includes(x)))&&c.turnNumber===prior+c.completed.length;
      return !participation||[prior+c.completed.length,prior+c.completed.length+1].includes(c.turnNumber);
    }
    if(!['round','turn'].includes(c.kind)||!int(c.phaseIndex,0,stages(c).length-1)||c.phaseId!==stages(c)[c.phaseIndex].id||c.outcome!==null)return false;
    return c.kind==='round'?c.active===null&&!c.completed.length&&c.turnNumber===prior:c.order.includes(c.active)&&!c.completed.includes(c.active)&&c.turnNumber===prior+c.completed.length+1;
  }
  function enter(c,kind,index,active){c.kind=kind;c.phaseIndex=index;c.phaseId=(kind==='round'?rounds:turns)[index].id;c.active=active;return {cycle:c,undo:stages(c)[index].undoOnEnter,event:{kind:'PHASE_ENTERED',payload:{round:c.round,phaseId:c.phaseId,actorId:c.active,turnNumber:c.turnNumber}}};}
  function start(order){if(!distinct(order)||!order.length||!order.every(id))fail('INVALID_TURN_ORDER');const c={round:1,order:[...order],completed:[],turnNumber:rounds.length?0:1,active:null,kind:'round',phaseId:null,phaseIndex:null,outcome:null,...(participation?{retired:[],roundStartTurnNumber:0}:{})};return rounds.length?enter(c,'round',0,null):enter(c,'turn',0,c.order[0]);}
  function end(cycle,outcome){const c=copyJson(cycle);c.kind='ended';c.active=null;c.phaseId=null;c.phaseIndex=null;c.outcome=outcome;return {cycle:c,undo:'lock',event:{kind:'GAME_ENDED',payload:{round:c.round,outcome}}};}
  function finish(cycle,outcome){if(!validate(cycle)||cycle.kind==='ended'||!id(outcome)||outcome==='round-limit')fail('INVALID_TERMINAL');return end(cycle,outcome);}
  function retire(cycle,actorId){
    if(!participation||!validate(cycle)||cycle.kind==='ended'||!eligible(cycle).includes(actorId))fail('INVALID_RETIREMENT');
    const c=copyJson(cycle);c.retired.push(actorId);
    return {cycle:c,undo:'allow',event:{kind:'ACTOR_RETIRED',payload:{actorId}}};
  }
  function advance(cycle,expectedPhase){
    if(!validate(cycle)||cycle.kind==='ended'||cycle.phaseId!==expectedPhase)fail('PHASE_MISMATCH');const c=copyJson(cycle),list=stages(c),remaining=eligible(c);
    if(!remaining.length)fail('NO_ELIGIBLE_ACTORS');
    if(c.phaseIndex+1<list.length)return enter(c,c.kind,c.phaseIndex+1,c.active);
    if(c.kind==='round'){if(c.turnNumber===Number.MAX_SAFE_INTEGER)fail('TURN_NUMBER_OVERFLOW');c.turnNumber++;return enter(c,'turn',0,remaining[0]);}
    c.completed.push(c.active);
    const next=singleTurnRounds?undefined:remaining.find(x=>!c.completed.includes(x));if(next){if(c.turnNumber===Number.MAX_SAFE_INTEGER)fail('TURN_NUMBER_OVERFLOW');c.turnNumber++;return enter(c,'turn',0,next);}
    if(c.round===maxRounds)return end(c,'round-limit');
    if(c.round===Number.MAX_SAFE_INTEGER||c.turnNumber===Number.MAX_SAFE_INTEGER)fail('TURN_NUMBER_OVERFLOW');c.round++;c.completed=[];if(participation)c.roundStartTurnNumber=c.turnNumber;if(rounds.length)return enter(c,'round',0,null);c.turnNumber++;return enter(c,'turn',0,remaining[0]);
  }
  function reorder(cycle,order){if(!validate(cycle)||cycle.kind==='ended'||!distinct(order)||order.length!==cycle.order.length||!order.every(x=>cycle.order.includes(x)))fail('INVALID_TURN_ORDER');return {...copyJson(cycle),order:[...order]};}
  return Object.freeze({validate,start,advance,finish,reorder,...(participation?{retire}: {})});
}
