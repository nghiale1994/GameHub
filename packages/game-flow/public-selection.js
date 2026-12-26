import { copyJson } from '../engine/codec.js';
import { FlowError } from './selection.js';

const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const ids=a=>Array.isArray(a)&&a.length>0&&a.every(id)&&new Set(a).size===a.length;
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===keys;
const need=(ok,code)=>{if(!ok)throw new FlowError(code);};

/** Public allocation (e.g. choosing a faction at setup), deliberately separate
 * from sealed card selection. No named faction or game data is bundled. */
export function createPublicSelection({selectionId,participants,exclusive=true,allowRevisions=true,groupByOption}){
  need(Array.isArray(participants)&&participants.every(p=>p&&Array.isArray(p.options)), 'INVALID_PUBLIC_SELECTION');
  const options=[...new Set(participants.flatMap(p=>p.options))];
  const s={selectionId,exclusive,allowRevisions,groupByOption:groupByOption===undefined?Object.fromEntries(options.map(o=>[o,o])):copyJson(groupByOption),phase:'collecting',participants:participants.map(p=>({actorId:p.actorId,options:[...p.options],selected:null}))};
  need(validatePublicSelection(s),'INVALID_PUBLIC_SELECTION');return s;
}
export function validatePublicSelection(s){
  if(!exact(s,'allowRevisions,exclusive,groupByOption,participants,phase,selectionId')||!id(s.selectionId)||typeof s.exclusive!=='boolean'||typeof s.allowRevisions!=='boolean'||!['collecting','finalized'].includes(s.phase)||!Array.isArray(s.participants)||!ids(s.participants.map(p=>p?.actorId))||!s.participants.every(p=>exact(p,'actorId,options,selected')&&ids(p.options)&&(p.selected===null||p.options.includes(p.selected))))return false;
  const options=[...new Set(s.participants.flatMap(p=>p.options))];
  if(!s.groupByOption||typeof s.groupByOption!=='object'||Array.isArray(s.groupByOption)||Object.keys(s.groupByOption).length!==options.length||!options.every(o=>Object.hasOwn(s.groupByOption,o)&&id(s.groupByOption[o])))return false;
  const chosen=s.participants.flatMap(p=>p.selected===null?[]:[p.selected]);
  return (!s.exclusive||new Set(chosen.map(o=>s.groupByOption[o])).size===chosen.length)&&(s.phase!=='finalized'||chosen.length===s.participants.length);
}
function check(s){need(validatePublicSelection(s),'INVALID_PUBLIC_SELECTION');}
function row(s,actorId){const p=s.participants.find(x=>x.actorId===actorId);need(p,'NOT_CHOICE_OWNER');return p;}
const owner=(s,optionId,actorId)=>s.participants.find(p=>p.actorId!==actorId&&p.selected!==null&&(s.exclusive?s.groupByOption[p.selected]===s.groupByOption[optionId]:p.selected===optionId))?.actorId??null;
export function publicSelectionReady(s){check(s);return s.participants.every(p=>p.selected!==null);}
export function publicSelectionOptions(s,actorId){check(s);const p=row(s,actorId);return p.options.map(optionId=>({id:optionId,selected:p.selected===optionId,selectedBy:owner(s,optionId,actorId),available:s.phase==='collecting'&&(p.selected===null||s.allowRevisions)&&p.selected!==optionId&&(!s.exclusive||owner(s,optionId,actorId)===null)}));}
export function submitPublicSelection(s,{selectionId,actorId,optionId}){
  check(s);need(s.phase==='collecting'&&s.selectionId===selectionId,'SELECTION_CLOSED');const p=row(s,actorId);
  need(p.options.includes(optionId),'INVALID_OPTION');need(p.selected!==optionId,'ALREADY_SELECTED');need(p.selected===null||s.allowRevisions,'ALREADY_SELECTED');need(!s.exclusive||owner(s,optionId,actorId)===null,'OPTION_TAKEN');
  const next=copyJson(s);row(next,actorId).selected=optionId;return next;
}
export function clearPublicSelection(s,{selectionId,actorId}){
  check(s);need(s.phase==='collecting'&&s.selectionId===selectionId,'SELECTION_CLOSED');need(s.allowRevisions&&row(s,actorId).selected!==null,'NOT_CLEARABLE');
  const next=copyJson(s);row(next,actorId).selected=null;return next;
}
export function finalizePublicSelection(s){check(s);need(s.phase==='collecting','SELECTION_CLOSED');need(publicSelectionReady(s),'SELECTION_INCOMPLETE');return {...copyJson(s),phase:'finalized'};}
export function publicSelectionView(s,viewerId){
  check(s);const p=s.participants.find(x=>x.actorId===viewerId);
  return {selectionId:s.selectionId,visibility:'public',phase:s.phase,ready:publicSelectionReady(s),participants:s.participants.map(x=>({actorId:x.actorId,status:x.selected===null?'waiting':'selected',selected:x.selected,group:x.selected===null?null:s.groupByOption[x.selected]})),options:p?publicSelectionOptions(s,viewerId):[]};
}
