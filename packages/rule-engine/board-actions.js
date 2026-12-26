import { canonicalJson, copyJson } from '../engine/codec.js';
import { RuleError } from './programs.js';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const fail=code=>{throw new RuleError(code);};
/** Pair a board movement offer with its trusted program effect.
 * Configure the active piece/ownership and movement policy from the game domain.
 * Quote depends only on board state, not balance already debited by the adapter.
 */
export function createMovementAction({boardRules,boardKey,resourceId=null,unitsPerCost=1,maxCost=10000,selectPiece,canControl=({piece,actorId})=>piece.ownerId===actorId,policy=()=>({}),costAccount=({actorId})=>actorId,label=tileId=>tileId,audience=({actorId})=>({type:'controllers',ids:[actorId]})}){
  if(!boardRules||typeof boardRules.move!=='function'||!id(boardKey)||!(resourceId===null||id(resourceId))||!Number.isSafeInteger(unitsPerCost)||unitsPerCost<0||unitsPerCost>10000||!Number.isSafeInteger(maxCost)||maxCost<0||maxCost>10000||![selectPiece,canControl,policy,costAccount,label,audience].every(f=>typeof f==='function'))fail('INVALID_MOVEMENT_ACTION');
  function context(state,actorId){const board=state[boardKey];if(!boardRules.validate(board)||!id(actorId))fail('INVALID_MOVEMENT_CONTEXT');
    const pieceId=selectPiece({board:copyJson(board),actorId});if(pieceId===null)return null;
    const piece=board.pieces.find(p=>p.id===pieceId);if(!piece||piece.tileId===null||canControl({piece:copyJson(piece),actorId,board:copyJson(board)})!==true)return null;
    const p=policy({piece:copyJson(piece),actorId,board:copyJson(board)});if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!['edgeKinds','passOccupied','canTraverse','extraCost','maxCost'].includes(k)))fail('INVALID_MOVEMENT_POLICY');
    const budget=p.maxCost??maxCost;if(!Number.isSafeInteger(budget)||budget<0||budget>maxCost)fail('INVALID_MOVEMENT_POLICY');
    return {board,piece,query:{...p,pieceId,maxCost:budget}};
  }
  function quote(route,actorId,piece){if(resourceId===null||unitsPerCost===0)return[];const account=costAccount({actorId,piece:copyJson(piece)});if(!id(account))fail('INVALID_RESOURCE_ACCOUNT');return [{actorId:account,resourceId,amount:-(route.cost*unitsPerCost)}];}
  function offer({state,actorId}){
    const c=context(state,actorId);if(!c)return {enabled:false,targets:[],costs:[]};
    const targets=boardRules.movement(c.board,c.query).map(r=>({id:r.tileId,label:label(r.tileId),path:r.path,costs:quote(r,actorId,c.piece)}));return {enabled:targets.length>0,targets,costs:[],randomness:'none'};
  }
  function effect({state,binding,emit,reject}){
    const {actorId,input}=binding,c=context(state,actorId),target=input.authority?.target;
    if(!c||!target||target.id!==input.targetId)reject('INVALID_MOVEMENT_QUOTE');
    const result=boardRules.move(c.board,{...c.query,to:input.targetId});const expected=quote(result,actorId,c.piece);
    if(canonicalJson(result.path)!==canonicalJson(target.path)||canonicalJson(expected)!==canonicalJson(input.authority.costs))reject('MOVEMENT_QUOTE_CHANGED');
    state[boardKey]=result.state;const payload={actorId,pieceId:result.pieceId,from:result.from,to:result.to,path:result.path,movementCost:result.cost};
    emit({kind:'PIECE_MOVED',audience:audience(copyJson(payload)),payload});
  }
  return Object.freeze({offer,effect});
}
