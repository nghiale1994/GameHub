import { createEngine } from '../../engine/index.js';
import { createReferenceRandomIndex, createReferenceSeed } from '../../engine/reference-rng.js';
import { createSealedSelection, submitSealedSelection, revealSealedSelection, selectionReady, selectionView,
  validateSelection, createOrderedResolution, beginNext, finishActive, resolutionDone, FlowError } from '../../game-flow/selection.js';
import { GAME_ID,VERSION,ANCHORS,DEPOT,MAX_ROUNDS,MAX_AP,MAX_SUPPLY,ROLES,
  makeBoard,countStable,routeReady,winReady,activeCrew,actionOptions } from './rules.js';
const isObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>isObject(x)&&Object.keys(x).sort().join(',')===keys;
const roleIds=ROLES.map(r=>r.id);

/** Original cooperative water-network game. All rules run at the authority. */
export function createWaterline({members,settings,randomIndex=createReferenceRandomIndex(createReferenceSeed())}){
  if(!Array.isArray(members)||members.length<2||members.length>4||new Set(members.map(m=>m.id)).size!==members.length||
    !Number.isSafeInteger(settings?.stormStrength)||settings.stormStrength<1||settings.stormStrength>3)throw new Error('Invalid Waterline setup');
  const baseBoard=makeBoard(), membersCopy=members.map(m=>({id:m.id,name:m.displayName}));
  const initialState={
    phase:'setup',tiles:baseBoard,crews:membersCopy.map(m=>({...m,position:DEPOT,supplies:3,role:null})),
    selection:createSealedSelection({selectionId:'specialty',participants:membersCopy.map(m=>({actorId:m.id,options:roleIds})),allowRevisions:true}),
    round:1,turnIndex:0,ap:MAX_AP,roleUsed:false,randomOrdinal:0,undoable:0,
    goal:7+(members.length-2)*2,stormStrength:settings.stormStrength,maxRounds:MAX_ROUNDS
  };
  function validate(s){
    return ['setup','action','won','lost'].includes(s.phase)&&Array.isArray(s.tiles)&&s.tiles.length===baseBoard.length&&
      s.tiles.every((t,i)=>t.id===baseBoard[i].id&&t.x===baseBoard[i].x&&t.y===baseBoard[i].y&&t.type===baseBoard[i].type&&
        Number.isSafeInteger(t.stress)&&t.stress>=0&&t.stress<=2&&(t.type==='site'||t.stress===0))&&
      Array.isArray(s.crews)&&s.crews.length===membersCopy.length&&s.crews.every((c,i)=>c.id===membersCopy[i].id&&c.name===membersCopy[i].name&&
        Number.isSafeInteger(c.position)&&s.tiles.some(t=>t.id===c.position)&&Number.isSafeInteger(c.supplies)&&c.supplies>=0&&c.supplies<=MAX_SUPPLY&&
        (s.phase==='setup'?c.role===null:roleIds.includes(c.role)))&&
      validateSelection(s.selection)&&(s.phase==='setup'?s.selection.phase==='collecting'&&!selectionReady(s.selection):s.selection.phase==='revealed')&&
      Number.isSafeInteger(s.round)&&s.round>=1&&s.round<=MAX_ROUNDS&&Number.isSafeInteger(s.turnIndex)&&s.turnIndex>=0&&s.turnIndex<s.crews.length&&
      Number.isSafeInteger(s.ap)&&s.ap>=0&&s.ap<=MAX_AP&&typeof s.roleUsed==='boolean'&&
      Number.isSafeInteger(s.randomOrdinal)&&s.randomOrdinal>=0&&s.randomOrdinal<=MAX_AP&&
      Number.isSafeInteger(s.undoable)&&s.undoable>=0&&s.undoable<=MAX_AP+1&&
      s.goal===7+(members.length-2)*2&&s.stormStrength===settings.stormStrength&&s.maxRounds===MAX_ROUNDS&&
      (s.phase!=='won'||winReady(s))&&(s.phase!=='lost'||!winReady(s)&&s.round===MAX_ROUNDS);
  }
  function beginTurn(state,event){
    state.ap=MAX_AP;state.roleUsed=false;state.randomOrdinal=0;state.undoable=0;
    event('TURN_STARTED',{actorId:activeCrew(state).id,round:state.round,ap:state.ap});
  }
  function finishTurn(state,sample,event){
    state.undoable=0;
    event('TURN_ENDED',{actorId:activeCrew(state).id,round:state.round});
    if(winReady(state)){
      state.phase='won';event('GAME_ENDED',{phase:'won',stable:countStable(state),goal:state.goal,connected:true});return;
    }
    if(state.turnIndex<state.crews.length-1){state.turnIndex++;beginTurn(state,event);return;}
    if(state.round===MAX_ROUNDS){state.phase='lost';event('GAME_ENDED',{phase:'lost',stable:countStable(state),goal:state.goal,connected:routeReady(state)});return;}
    event('STORM_STARTED',{round:state.round,strength:state.stormStrength});
    const affected=new Set();
    for(let i=0;i<state.stormStrength;i++){
      const candidates=state.tiles.filter(t=>t.type==='site'&&t.stress<2&&!affected.has(t.id)).map(t=>t.id);
      if(!candidates.length)break;
      const cell=sample('weather_'+i,candidates);affected.add(cell);
      const tile=state.tiles.find(t=>t.id===cell),before=tile.stress;
      tile.stress++;
      event('STORM_HIT',{cell,before,after:tile.stress});
    }
    event('STORM_ENDED',{round:state.round});state.round++;state.turnIndex=0;
    beginTurn(state,event);
  }
  const adapter={
    validate,
    authorize({state,context,command}){
      if(context.system||command.actorId!==context.controllerId||!state.crews.some(c=>c.id===context.controllerId))return false;
      if(state.phase==='setup')return command.kind==='SELECT_ROLE';
      return state.phase==='action'&&activeCrew(state).id===context.controllerId&&
        actionOptions(state,context.controllerId).some(a=>a.kind===command.kind&&a.enabled);
    },
    canUndo({state}){return state.phase==='action'&&state.undoable>0;},
    project(state,controllerId){
      if(!state.crews.some(c=>c.id===controllerId))throw new Error('Unknown crew');
      const {selection,...visible}=state;
      return {...visible,selection:selectionView(selection,controllerId),roles:ROLES,
        activeId:state.phase==='action'?activeCrew(state).id:null,yourId:controllerId,
        stable:countStable(state),connected:routeReady(state),actions:actionOptions(state,controllerId)};
    },
    reduce({state,context,command,sample,emit,reject}){
      const event=(kind,payload)=>emit({kind,audience:{type:'public'},payload});
      if(command.kind==='SELECT_ROLE'){
        if(!exact(command.payload,'optionId,selectionId'))reject('INVALID_PAYLOAD');
        try {
          state.selection=submitSealedSelection(state.selection,{...command.payload,actorId:context.controllerId});
          event('SETUP_SUBMITTED',{actorId:context.controllerId});
          emit({kind:'SETUP_PRIVATE',audience:{type:'controllers',ids:[context.controllerId]},payload:{role:command.payload.optionId}});
          if(selectionReady(state.selection)){
            state.selection=revealSealedSelection(state.selection);
            let queue=createOrderedResolution({resolutionId:'role-order',order:state.crews.map(c=>c.id)});
            event('SETUP_REVEALED',{order:queue.order});
            while(!resolutionDone(queue)){
              queue=beginNext(queue);const actorId=queue.active;
              const c=state.crews.find(x=>x.id===actorId);
              c.role=state.selection.participants.find(p=>p.actorId===actorId).selected;
              event('ROLE_ASSIGNED',{actorId,role:c.role});
              queue=finishActive(queue,actorId);
            }
            state.phase='action';event('SETUP_COMPLETED',{});beginTurn(state,event);
          }
          return {state,undo:'lock'};
        }catch(error){if(error instanceof FlowError)reject(error.code);throw error;}
      }
      const action=actionOptions(state,context.controllerId).find(a=>a.kind===command.kind&&a.enabled);
      if(!action)reject('INVALID_ACTION');
      if(command.kind==='END_TURN'){
        if(!exact(command.payload,''))reject('INVALID_PAYLOAD');
        finishTurn(state,sample,event);return {state,undo:'lock'};
      }
      const crew=activeCrew(state);
      if(action.target==='cell'&&(!exact(command.payload,'cell')||!action.targets.includes(command.payload.cell)))reject('INVALID_TARGET');
      if(action.target==='none'&&!exact(command.payload,''))reject('INVALID_PAYLOAD');
      state.ap-=action.ap;crew.supplies-=action.supplies;
      if(command.kind==='MOVE'){
        const before=crew.position;crew.position=command.payload.cell;
        if(action.ap===0)state.roleUsed=true;
        event('CREW_MOVED',{actorId:crew.id,before,cell:crew.position,ap:action.ap});
      }else if(command.kind==='RECOVER'){
        crew.supplies+=action.gain;event('SUPPLIES_RECOVERED',{actorId:crew.id,amount:action.gain,cell:crew.position});
      }else if(['REPAIR','PUMP'].includes(command.kind)){
        const tile=state.tiles.find(t=>t.id===command.payload.cell);
        const before=tile.stress;
        let amount=1;
        if(command.kind==='PUMP'){
          amount=sample('pump_'+state.randomOrdinal++,[0,2,3]);event('PUMP_RESOLVED',{actorId:crew.id,cell:tile.id,result:amount});
        }else if(crew.role==='engineer'&&!state.roleUsed){amount=2;state.roleUsed=true;}
        tile.stress=Math.max(0,before-amount);
        event('SITE_REPAIRED',{actorId:crew.id,cell:tile.id,before,after:tile.stress,ap:action.ap,supplies:action.supplies});
      }else reject('INVALID_ACTION');
      state.undoable++;
      return {state,undo:'allow'};
    }
  };
  return createEngine({initialState,adapter,randomIndex});
}
export const waterlineRelease={gameId:GAME_ID,version:VERSION,modeId:'multiplayer',createEngine:createWaterline};
