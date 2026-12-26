import { RuleError } from './programs.js';
import { FlowError } from '../game-flow/selection.js';
import { validatePublicSelection,publicSelectionReady,publicSelectionOptions,submitPublicSelection,clearPublicSelection,finalizePublicSelection,publicSelectionView } from '../game-flow/public-selection.js';

const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const fail=code=>{throw new RuleError(code);};
const offer=(enabled,targets=[],undo='allow')=>({enabled,costs:[],targets,randomness:'none',undo});
export function createPublicSelectionAction({key,label=(optionId)=>optionId,canFinalize}){
  if(!id(key)||typeof label!=='function'||typeof canFinalize!=='function')fail('INVALID_PUBLIC_SELECTION_ADAPTER');
  const read=state=>{const s=state[key];if(!validatePublicSelection(s))fail('INVALID_PUBLIC_SELECTION');return s;};
  const text=optionId=>{const value=label(optionId);if(typeof value!=='string'||!value)fail('INVALID_SELECTION_LABEL');return value;};
  const mayFinalize=(state,actorId)=>canFinalize({state,actorId})===true;
  const event=(emit,kind,payload)=>emit({kind,audience:{type:'public'},payload});
  const handle=fn=>ctx=>{try{fn(ctx);}catch(e){if(e instanceof FlowError)ctx.reject(e.code);throw e;}};
  const member=(s,actorId)=>s.participants.find(p=>p.actorId===actorId);
  return Object.freeze({
    offer({state,actorId}){const s=read(state),p=member(s,actorId);if(!p)return offer(false);const targets=publicSelectionOptions(s,actorId).filter(x=>x.available).map(x=>({id:x.id,label:text(x.id)}));return offer(targets.length>0,targets);},
    clearOffer({state,actorId}){const s=read(state),p=member(s,actorId);return offer(s.phase==='collecting'&&s.allowRevisions&&!!p&&p.selected!==null);},
    finalizeOffer({state,actorId}){const s=read(state);return offer(s.phase==='collecting'&&publicSelectionReady(s)&&mayFinalize(state,actorId),[],'lock');},
    submit:handle(({state,binding,emit})=>{const s=read(state),actorId=binding.actorId,optionId=binding.input.targetId;state[key]=submitPublicSelection(s,{selectionId:s.selectionId,actorId,optionId});event(emit,'PUBLIC_SELECTION_CHANGED',{selectionId:s.selectionId,actorId,selected:optionId,group:s.groupByOption[optionId],label:text(optionId)});}),
    clear:handle(({state,binding,emit})=>{const s=read(state),actorId=binding.actorId;state[key]=clearPublicSelection(s,{selectionId:s.selectionId,actorId});event(emit,'PUBLIC_SELECTION_CHANGED',{selectionId:s.selectionId,actorId,selected:null,group:null,label:null});}),
    finalize:handle(({state,binding,emit,lock,reject})=>{const s=read(state);if(!mayFinalize(state,binding.actorId))reject('NOT_AUTHORIZED');state[key]=finalizePublicSelection(s);lock('public-selection-finalized');event(emit,'PUBLIC_SELECTION_FINALIZED',{selectionId:s.selectionId,participants:state[key].participants.map(p=>({actorId:p.actorId,selected:p.selected,group:s.groupByOption[p.selected],label:text(p.selected)}))});}),
    project(state,viewerId){const view=publicSelectionView(read(state),viewerId);return {...view,participants:view.participants.map(p=>({...p,label:p.selected===null?null:text(p.selected)})),options:view.options.map(o=>({...o,label:text(o.id)}))};}
  });
}
