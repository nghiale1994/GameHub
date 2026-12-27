import { copyJson } from '../../engine/codec.js';
import { createReferenceRandomIndex,createReferenceSeed } from '../../engine/reference-rng.js';
import { RuleError } from '../../rule-engine/index.js';
import { createDotwMultiplayerAuthority } from './multiplayer-authority.js';
import { requireRoomSettings,validateDifficulty } from './multiplayer-release.js';
import { companyRosterData,dotwSoloText } from './company-roster.js';

const factionByLeader=new Map(companyRosterData('critter-moon').factions.flatMap(f=>f.leaders.map(l=>[l.id,f.label])));

/** One person, two factions. The rules run on the same engine as every other game, with one
 * inner actor per faction. This wrapper is the only place that knows both belong to one seat:
 * it shows the seat whichever faction has something to do now, and sends each command as that
 * faction. A command never says which faction it is for; the card, camp or question decides. */
export function createDotwSoloRelease({version,domainForSettings}){
  if(typeof version!=='string'||!/^\d+\.\d+\.\d+$/.test(version)||typeof domainForSettings!=='function')throw new RuleError('INVALID_DOTW_RELEASE');
  return Object.freeze({gameId:'dotw',modeId:'solo',version,
    createEngine({members,settings,edition,randomIndex=createReferenceRandomIndex(createReferenceSeed())}){
      if(!Array.isArray(members)||members.length!==1)throw new RuleError('INVALID_DOTW_ROOM_SETTINGS');
      requireRoomSettings(settings);
      const configuration=domainForSettings(copyJson(settings),randomIndex,edition??undefined);
      if(configuration?.definition?.version!==version)throw new RuleError('INVALID_DOTW_RELEASE_VERSION');
      validateDifficulty(configuration,settings);
      const seat=members[0].id,actors=[1,2].map(n=>seat.slice(0,90)+'-'+n);
      const inner=createDotwMultiplayerAuthority(configuration).createEngine({members:actors.map((id,i)=>({id,displayName:'Phe '+(i+1)})),settings,randomIndex});
      return soloSeat(inner,seat,actors);
    }
  });
}

function soloSeat(inner,seat,actors){
  // An identical retry must reach the faction that first sent it, even after the turn moved on.
  let sentBy=new Map();
  const remember=()=>{sentBy=new Map(inner.checkpoint().receipts.flatMap(([key])=>{const a=actors.find(id=>key.startsWith('controller:'+id+':'));return a?[[key.slice(('controller:'+a+':').length),a]]:[];}));};
  // Both factions' views change only when a command is accepted or a save is loaded.
  let latest=null;
  const look=()=>latest??=read();
  function read(){
    const views=Object.fromEntries(actors.map(a=>[a,inner.view(a)])),{world,pendingChoice}=views[actors[0]].state;
    const chosen=a=>world.publicSelection.participants.find(p=>p.actorId===a)?.selected??null;
    const placement=world.extra.dotwSetupPlacement,flow=world.extra.dotwDigitalFlow,phase=world.phase;
    let focus=actors[0];
    if(pendingChoice)focus=pendingChoice.ownerId;
    else if(!phase)focus=actors.find(a=>chosen(a)===null)??actors[1];
    else if(placement)focus=placement.stage==='hand'?actors[0]:placement.participants.find(p=>p.status==='waiting')?.actorId??actors[0];
    else if(phase.active)focus=phase.active;
    else if(phase.phaseId==='reveal'&&flow)focus=flow.selection.participants[0].actorId;
    else focus=phase.order.find(a=>!phase.retired?.includes(a))??phase.order[0];
    const sender=kind=>kind==='START_SETUP'?actors[0]:kind==='CLEAR_FACTION'?(chosen(focus)!==null?focus:actors.find(a=>chosen(a)!==null)??focus):kind==='UNDO'?actors.find(a=>views[a].state.canUndo)??focus:focus;
    return {views,focus,sender,chosen};
  }
  return Object.freeze({
    dispatch(controllerId,command){
      if(controllerId!==seat||command?.actorId!==seat)return inner.dispatch(controllerId,command);
      const actorId=sentBy.get(command.commandId)??look().sender(command.kind);
      const result=inner.dispatch(actorId,{...command,actorId});
      if(result.status==='committed'){sentBy.set(command.commandId,actorId);latest=null;}
      return result;
    },
    view(controllerId){
      if(controllerId!==seat)throw new TypeError('Authenticated controller required');
      const {views,focus,sender}=look(),{revision,state}=views[focus],{undoStep,pendingChoice,...rest}=state;
      const actionOf=kind=>views[sender(kind)].state.legalActions.find(a=>a.kind===kind);
      const names=Object.fromEntries(state.world.publicSelection.participants.map((p,i)=>[p.actorId,factionByLeader.get(p.selected)??(i?'Phe thứ hai':'Phe thứ nhất')]));
      return copyJson({revision,state:{...rest,pendingChoice:pendingChoice?.presentation?{...pendingChoice,presentation:{...pendingChoice.presentation,prompt:dotwSoloText(pendingChoice.presentation.prompt)}}:pendingChoice,canUndo:actors.some(a=>views[a].state.canUndo),
        world:{...state.world,roster:state.world.roster.map(r=>({...r,name:names[r.id]}))},
        legalActions:state.legalActions.map(a=>['START_SETUP','CLEAR_FACTION'].includes(a.kind)?actionOf(a.kind)??a:a),
        solo:{viewerId:focus,actors:[...actors]}}});
    },
    history(controllerId,after){
      if(controllerId!==seat)return inner.history(controllerId,after);
      const seen=new Map();for(const a of actors)for(const e of inner.history(a,after))seen.set(e.id,e);
      const at=e=>e.id.split(':').map(Number);
      return [...seen.values()].sort((a,b)=>at(a)[0]-at(b)[0]||at(a)[1]-at(b)[1]);
    },
    checkpoint:()=>inner.checkpoint(),
    restore(saved){const result=inner.restore(saved);latest=null;remember();return result;}
  });
}
