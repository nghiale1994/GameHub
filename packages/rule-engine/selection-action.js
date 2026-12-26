import { copyJson } from '../engine/codec.js';
import { RuleError } from './programs.js';
import { validateSelection, selectionReady, submitSealedSelection, revealSealedSelection, selectionView, FlowError } from '../game-flow/selection.js';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const fail=code=>{throw new RuleError(code);};
/** One command for all selection UI entry points. Revealed selections are public;
 * actual trigger programs are supplied by the game. No hidden hand content bundled. */
export function createSealedSelectionAction({key,label=(optionId)=>optionId}){
  if(!id(key)||typeof label!=='function')fail('INVALID_SELECTION_ADAPTER');
  const read=state=>{const s=state[key];if(!validateSelection(s))fail('INVALID_SELECTION');return s;};
  function offer({state,actorId}){const s=read(state),row=s.participants.find(p=>p.actorId===actorId);const enabled=s.phase==='collecting'&&!!row&&(row.selected===null||s.allowRevisions);return {enabled,costs:[],targets:enabled?row.options.map(id=>({id,label:label(id,actorId)})):[],randomness:'none'};}
  function submit({state,binding,emit,reject}){
    try{const s=read(state),actorId=binding.actorId,optionId=binding.input.targetId;
      state[key]=submitSealedSelection(s,{selectionId:s.selectionId,actorId,optionId});
      emit({kind:'SELECTION_SUBMITTED',audience:{type:'public'},payload:{selectionId:s.selectionId,actorId,status:'submitted'}});
      emit({kind:'SELECTION_OWN_UPDATED',audience:{type:'controllers',ids:[actorId]},payload:{selectionId:s.selectionId,optionId}});
    }catch(error){if(error instanceof FlowError)reject(error.code);throw error;}
  }
  function reveal({state,emit,lock,reject}){
    try{const s=revealSealedSelection(read(state));state[key]=s;lock('selection-revealed');emit({kind:'SELECTION_REVEALED',audience:{type:'public'},payload:{selectionId:s.selectionId,participants:s.participants.map(p=>({actorId:p.actorId,selected:p.selected}))}});}
    catch(error){if(error instanceof FlowError)reject(error.code);throw error;}
  }
  return Object.freeze({offer,submit,reveal,ready:({state})=>{const s=read(state);return s.phase==='collecting'&&selectionReady(s);},project:(state,viewerId)=>copyJson(selectionView(read(state),viewerId))});
}
