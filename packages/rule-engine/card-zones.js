import { copyJson } from '../engine/codec.js';
import { RuleError } from './programs.js';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(x,k)=>Object.hasOwn(x,k);
const fail=code=>{throw new RuleError(code);};
/** All card identities are instances; a game supplies definitions and visibility policies. */
export function createCardZones({cards,zones}){
  const cardIds=copyJson(cards),specs=copyJson(zones);
  if(!Array.isArray(cardIds)||!cardIds.length||!cardIds.every(id)||new Set(cardIds).size!==cardIds.length||!obj(specs)||!Object.keys(specs).length||!Object.entries(specs).every(([key,z])=>id(key)&&obj(z)&&Object.keys(z).sort().join(',')==='ownerId,visibility'&&['public','owner','count','hidden'].includes(z.visibility)&&(z.ownerId===null||id(z.ownerId))&&(z.visibility!=='owner'||z.ownerId!==null)))fail('INVALID_ZONE_SCHEMA');
  function validate(state){
    if(!obj(state)||Object.keys(state).length!==Object.keys(specs).length||!Object.keys(specs).every(k=>own(state,k)&&Array.isArray(state[k])))return false;
    const all=Object.values(state).flat();return all.length===cardIds.length&&new Set(all).size===all.length&&all.every(c=>cardIds.includes(c));
  }
  function check(state,zone){if(!validate(state)||!id(zone)||!own(specs,zone))fail('INVALID_ZONE_STATE');}
  function move(state,{from,to,cardId,position='bottom'}){
    check(state,from);check(state,to);if(from===to||!['top','bottom'].includes(position)||!state[from].includes(cardId))fail('INVALID_CARD_MOVE');
    const next=copyJson(state);next[from].splice(next[from].indexOf(cardId),1);if(position==='top')next[to].unshift(cardId);else next[to].push(cardId);return {zones:next,cardId,from,to};
  }
  function refill(state,{from,to}){
    check(state,from);check(state,to);if(from===to||state[to].length)fail('INVALID_CARD_REFILL');
    const next=copyJson(state);next[to]=next[from];next[from]=[];return next;
  }
  function draw(state,{from,to}){check(state,from);if(!state[from].length)fail('EMPTY_ZONE');return move(state,{from,to,cardId:state[from][0]});}
  function chooseRandom(state,{from,to,slot,sample,eligible}){
    check(state,from);if(!id(slot)||typeof sample!=='function'||(eligible!==undefined&&(!Array.isArray(eligible)||!eligible.every(id)||new Set(eligible).size!==eligible.length||!eligible.every(x=>state[from].includes(x)))))fail('INVALID_CARD_RANDOM');
    // Source order defines the stable candidate domain, not the caller's order.
    const candidates=state[from].filter(c=>eligible===undefined||eligible.includes(c));if(!candidates.length)fail('EMPTY_ZONE');
    const cardId=sample(slot,candidates);if(!candidates.includes(cardId))fail('INVALID_RANDOM_RESULT');return move(state,{from,to,cardId});
  }
  function shuffle(state,{zone,slotPrefix,sample}){
    check(state,zone);if(!id(slotPrefix)||slotPrefix.length>80||typeof sample!=='function')fail('INVALID_CARD_RANDOM');
    const next=copyJson(state),list=next[zone];
    // Each sample has the actual ordered remaining card IDs as its domain.
    for(let i=list.length-1;i>0;i--){const candidates=list.slice(0,i+1),card=sample(slotPrefix+'-'+i,candidates),j=candidates.indexOf(card);if(j<0)fail('INVALID_RANDOM_RESULT');[list[i],list[j]]=[list[j],list[i]];}
    return next;
  }
  function project(state,viewerId){if(!validate(state))fail('INVALID_ZONE_STATE');return Object.fromEntries(Object.entries(specs).map(([key,z])=>[key,z.visibility==='hidden'?{hidden:true}:z.visibility==='public'||(z.visibility==='owner'&&z.ownerId===viewerId)?{count:state[key].length,cards:[...state[key]]}:{count:state[key].length}]));}
  return Object.freeze({validate,move,refill,draw,chooseRandom,shuffle,project});
}
