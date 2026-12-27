import { copyJson } from '../../engine/codec.js';
import { RuleError } from '../../rule-engine/index.js';

const prefix='dotw-content-placement-';
const name=s=>prefix+s;
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>obj(x)&&Object.keys(x).sort().join(',')===keys;
const unique=a=>Array.isArray(a)&&new Set(a).size===a.length;
const need=(ok,code)=>{if(!ok)throw new RuleError(code);};
const call=program=>({op:'call',program});
const apply=handler=>({op:'apply',handler});
const key='dotwSetupPlacement';

/** Actual interactive setup stage. The original content author explicitly
 * names which starting pieces are reserved and the permitted destination IDs.
 * Neither terrain eligibility nor piece definitions are inferred from labels.
 * In solo ({handZone,drawZone,count}) one person first splits the shared starting hand between
 * the two decks, places both camps, and the setup then completes without a first player.
 */
export function compileDotwSetupPlacement({definition:d,placement,policy,solo=null}){
  const p=copyJson(placement),profiles=d.setup.profiles;
  const tiles=d.board?.topology?.tiles;
  const pieces=d.content?.collections?.pieces;
  need(exact(p,'order,profiles')&&['seat','turn','simultaneous'].includes(p.order)&&Array.isArray(p.profiles)&&p.profiles.length===profiles.length&&unique(p.profiles.map(r=>r?.optionId))&&Array.isArray(tiles)&&Array.isArray(pieces),'INVALID_DOTW_PLACEMENT');
  const simultaneous=p.order==='simultaneous';
  const tileById=new Map(tiles.map(t=>[t.id,t])),pieceById=new Map(pieces.map(c=>[c.id,c]));
  const rows=new Map(p.profiles.map(r=>[r.optionId,r]));
  for(const profile of profiles){
    const row=rows.get(profile.optionId);
    need(exact(row,'optionId,placements')&&Array.isArray(row.placements)&&row.placements.length<=4&&unique(row.placements.map(x=>x?.pieceDefinitionId)),'INVALID_DOTW_PLACEMENT_PROFILE');
    for(const spec of row.placements){
      need(Array.isArray(profile.pieces),'INVALID_DOTW_PLACEMENT_PROFILE');
      const defined=profile.pieces.filter(x=>x.definitionId===spec?.pieceDefinitionId);
      const paired=exact(spec,'coLocate,homeTerrain,outerTiles,pieceDefinitionId,tiles');
      need((exact(spec,'pieceDefinitionId,tiles')||paired)&&pieceById.has(spec.pieceDefinitionId)&&defined.length===1&&defined[0].tileId===null&&unique(spec.tiles)&&spec.tiles.length>=1&&spec.tiles.length<=128&&spec.tiles.every(t=>tileById.has(t)),'INVALID_DOTW_PLACEMENT_PIECE');
      if(paired){
        const companions=profile.pieces.filter(x=>x.definitionId===spec.coLocate);
        need(spec.coLocate!==spec.pieceDefinitionId&&pieceById.has(spec.coLocate)&&companions.length===1&&companions[0].tileId===null&&row.placements.length===1&&Object.hasOwn(d.board.terrains,spec.homeTerrain)&&unique(spec.outerTiles)&&spec.outerTiles.length>0&&spec.outerTiles.every(t=>spec.tiles.includes(t)),'INVALID_DOTW_PAIRED_PLACEMENT');
      }
    }
  }
  need(p.profiles.some(r=>r.placements.length>0),'EMPTY_DOTW_PLACEMENT');
  if(simultaneous)need(p.profiles.every(r=>r.placements.length===1&&r.placements[0].coLocate),'INVALID_DOTW_PARALLEL_PLACEMENT');
  need(solo===null||simultaneous&&exact(solo,'count,drawZone,handZone')&&Number.isSafeInteger(solo.count)&&solo.count>0,'INVALID_DOTW_SOLO_PLACEMENT');
  const root=name('run'),each=name('one'),choice=name('choose'),commit=name('commit'),finish=name('complete'),announce=name('open'),list=name('jobs');
  const programs={
    [root]:[...(d.afterSetupProgram?[call(d.afterSetupProgram)]:[]),apply(announce),...(simultaneous?[]:[{op:'each',list,program:each},apply(finish)])],
    [each]:[{op:'choose',provider:choice,program:commit,undo:'lock',single:'prompt',empty:'reject',presentation:{target:'tile',prompt:'Chọn ô đặt quân khởi đầu'}}],
    [commit]:[apply(choice)],
    ...(simultaneous?{[name('camp')]:[apply(name('camp'))],...(solo?{[name('deal')]:[apply(name('deal'))]}:{[name('vote')]:[apply(name('vote'))]})}:{})
  };
  const zoneOf=(state,actorId,zone)=>state.identity.assignments.find(a=>a.actorId===actorId).zones[zone];
  const dealt=(state,env)=>!solo||env.actors.some(a=>state.zones[zoneOf(state,a,solo.handZone)].length>0);
  // How many of the starting cards come from the first faction's deck; the rest from the other.
  const splits=(state,env)=>Array.from({length:solo.count+1},(_,first)=>[first,solo.count-first]).filter(counts=>counts.every((n,i)=>state.zones[zoneOf(state,env.actors[i],solo.drawZone)].length>=n));
  function jobs(state,env){
    const order=p.order==='turn'?state.phase.order:env.actors;
    return order.flatMap(actorId=>{
      const a=state.identity.assignments.find(x=>x.actorId===actorId),row=rows.get(a?.optionId);
      need(row,'UNKNOWN_DOTW_PLACEMENT_PROFILE');
      return row.placements.map(spec=>{
        const matches=state.board.pieces.filter(x=>x.ownerId===actorId&&x.definitionId===spec.pieceDefinitionId);
        need(matches.length===1,'INVALID_DOTW_PLACEMENT_INSTANCE');
        if(!spec.coLocate)return {actorId,pieceId:matches[0].id,tiles:spec.tiles};
        const companion=state.board.pieces.filter(x=>x.ownerId===actorId&&x.definitionId===spec.coLocate);
        need(companion.length===1&&companion[0].tileId===matches[0].tileId,'INVALID_DOTW_PAIRED_PLACEMENT_INSTANCE');
        const home=spec.tiles.filter(t=>state.board.cells[t].terrainId===spec.homeTerrain),outer=home.filter(t=>spec.outerTiles.includes(t));
        return {actorId,pieceId:matches[0].id,companionId:companion[0].id,tiles:outer.length?outer:home.filter(t=>!spec.outerTiles.includes(t))};
      });
    });
  }
  const current=(state,job)=>state.board.pieces.find(x=>x.id===job.pieceId);
  // Assess completion, not just local capacity. This avoids letting an early
  // player take the only square available to another required placement.
  // Strict finite search budget rejects an excessively complex authored setup.
  function legal(state,job,env){
    const all=jobs(state,env),unplaced=all.filter(j=>current(state,j).tileId===null);
    need(unplaced.some(j=>j.pieceId===job.pieceId&&j.actorId===job.actorId)&&(simultaneous||unplaced[0]?.pieceId===job.pieceId),'INVALID_DOTW_PLACEMENT_ORDER');
    const pending=simultaneous?[job,...unplaced.filter(j=>j.pieceId!==job.pieceId)]:unplaced;
    let budget=10000;
    function relocate(board,job,to){
      need(--budget>=0,'DOTW_PLACEMENT_SEARCH_LIMIT');
      try{
        const next=env.boardRules.relocate(board,{pieceId:job.pieceId,to}).state;
        return job.companionId?env.boardRules.relocate(next,{pieceId:job.companionId,to}).state:next;
      }catch(e){if(e instanceof RuleError&&e.code==='ILLEGAL_DESTINATION')return null;throw e;}
    }
    function feasible(board,i){
      if(i===pending.length)return true;
      return pending[i].tiles.some(tile=>{const next=relocate(board,pending[i],tile);return next!==null&&feasible(next,i+1);});
    }
    return pending[0].tiles.filter(tile=>{const next=relocate(state.board,job,tile);return next!==null&&feasible(next,1);});
  }
  function project(state,env){
    if(state.identity===null)return null;
    const all=jobs(state,env),next=all.find(j=>current(state,j).tileId===null);
    if(simultaneous)return {stage:!dealt(state,env)?'hand':next?'camp':'first-player',participants:env.actors.map(actorId=>{const own=all.find(j=>j.actorId===actorId),tileId=current(state,own).tileId;return {actorId,total:1,remaining:tileId===null?1:0,tileId,status:tileId===null?'waiting':'confirmed'};}),votes:copyJson(state.extra[key].votes)};
    return {current:next?{actorId:next.actorId,label:pieceById.get(current(state,next).definitionId).label}:null,participants:env.actors.map(actorId=>{const own=all.filter(j=>j.actorId===actorId),remaining=own.filter(j=>current(state,j).tileId===null).length;return {actorId,total:own.length,remaining};})};
  }
  function place(state,job,to,env,emit){
    need(legal(state,job,env).includes(to),'INVALID_DOTW_PLACEMENT_TARGET');
    state.board=env.boardRules.relocate(state.board,{pieceId:job.pieceId,to}).state;
    if(job.companionId)state.board=env.boardRules.relocate(state.board,{pieceId:job.companionId,to}).state;
    for(const pieceId of [job.pieceId,...(job.companionId?[job.companionId]:[])]){
      const placed=state.board.pieces.find(p=>p.id===pieceId),card=pieceById.get(placed.definitionId);
      for(const viewerId of env.actors){const visibility=policy.boardVisibility({...env,state:copyJson(state),viewerId});need(visibility?.visiblePiece(copyJson(placed),viewerId)===true,'DOTW_PLACEMENT_NOT_PUBLIC');}
      emit({kind:'PIECE_PLACED',audience:{type:'public'},payload:{pieceId:placed.id,definitionId:placed.definitionId,ownerId:job.actorId,tileId:to,label:card.label,...(card.assetId?{assetId:card.assetId}:{})}});
    }
  }
  function complete(state,emit){
    emit({kind:'SETUP_COMPLETED',audience:{type:'public'},payload:{order:state.phase.order,participants:state.identity.assignments.map(({actorId,optionId,group})=>({actorId,optionId,group}))}});
    const {round,phaseId,active,turnNumber}=state.phase;
    emit({kind:'PHASE_ENTERED',audience:{type:'public'},payload:{round,phaseId,actorId:active,turnNumber}});
  }
  const actions=simultaneous?[{kind:'PLACE_INITIAL_CAMP',label:'Đặt Trại khởi đầu',description:'Chọn ô hợp lệ và chốt vị trí.',target:'id',undo:'lock',offer:name('camp'),program:name('camp')},solo?{kind:'DEAL_SOLO_HAND',label:'Rút tay bài đầu',description:'Chốt số lá rút từ mỗi bộ bài.',target:'id',undo:'lock',offer:name('deal'),program:name('deal')}:{kind:'VOTE_INITIAL_PLAYER',label:'Chọn người đi đầu',description:'Thống nhất người đi đầu sau khi đặt Trại.',target:'id',undo:'allow',offer:name('vote'),program:name('vote')}]:[];
  const initial=()=>simultaneous?{status:'pending',votes:[]}:'pending';
  const pending=v=>simultaneous?v?.status==='pending':v==='pending';
  const valid=(v,state,actors)=>{
    if(!simultaneous)return ['pending','complete'].includes(v)&&(state.identity!==null||v==='pending');
    if(!exact(v,'status,votes')||!['pending','complete'].includes(v.status)||!Array.isArray(v.votes))return false;
    if(state.identity===null)return v.status==='pending'&&v.votes.length===0;
    if(v.votes.length!==actors.length||!v.votes.every((r,i)=>exact(r,'actorId,candidateId')&&r.actorId===actors[i]&&(r.candidateId===null||actors.includes(r.candidateId))))return false;
    return v.status==='pending'||v.votes.every(r=>r.candidateId!==null&&r.candidateId===v.votes[0].candidateId);
  };
  return Object.freeze({programs,root,key,project,actions,simultaneous,initial,pending,valid,
    handlers(env){return {
      lists:{[list]:({state})=>{const all=jobs(state,env);need(all.every(j=>current(state,j).tileId===null),'DOTW_PLACEMENT_ALREADY_SET');return all;}},
      choices:{[choice]:({state,binding})=>{const job=binding.iteration.value;return {ownerId:job.actorId,options:legal(state,job,env).map(id=>({id,label:tileById.get(id).label??id}))};}},
      effects:{
        [announce]:({state,emit})=>{if(simultaneous){state.extra[key].votes=env.actors.map(actorId=>({actorId,candidateId:null}));const all=jobs(state,env);need(all.every(j=>current(state,j).tileId===null&&legal(state,j,env).length>0),'NO_LEGAL_OPTIONS');}emit({kind:'SETUP_PLACEMENT_OPENED',audience:{type:'public'},payload:project(state,env)});},
        [choice]:({state,binding,emit})=>{
          const job=binding.iteration.value,to=binding.choice.option.id;
          need(binding.choice.ownerId===job.actorId,'INVALID_DOTW_PLACEMENT_TARGET');place(state,job,to,env,emit);
        },
        [finish]:({state,emit})=>{
          need(jobs(state,env).every(j=>current(state,j).tileId!==null),'DOTW_PLACEMENT_INCOMPLETE');
          state.extra[key]='complete';
          complete(state,emit);
        },
        ...(solo?{[name('deal')]:({state,binding,emit})=>{
          need(pending(state.extra[key])&&!dealt(state,env),'SETUP_CLOSED');
          const counts=splits(state,env).find(c=>c.join('-')===binding.input.targetId),rules=env.getPrepared(state).cardRules;need(counts,'INVALID_SOLO_HAND');
          env.actors.forEach((actorId,i)=>{for(let n=0;n<counts[i];n++)state.zones=rules.draw(state.zones,{from:zoneOf(state,actorId,solo.drawZone),to:zoneOf(state,actorId,solo.handZone)}).zones;});
          emit({kind:'SOLO_HAND_DEALT',audience:{type:'public'},payload:{counts:env.actors.map((actorId,i)=>({actorId,count:counts[i]}))}});
        }}:{}),
        ...(simultaneous?{
          [name('camp')]:({state,binding,emit})=>{need(pending(state.extra[key]),'SETUP_CLOSED');const job=jobs(state,env).find(j=>j.actorId===binding.actorId);need(dealt(state,env),'SOLO_HAND_NOT_DEALT');need(job&&current(state,job).tileId===null,'CAMP_ALREADY_CONFIRMED');place(state,job,binding.input.targetId,env,emit);emit({kind:'SETUP_CAMP_CONFIRMED',audience:{type:'public'},payload:{actorId:job.actorId,tileId:binding.input.targetId}});if(solo){if(jobs(state,env).every(j=>current(state,j).tileId!==null)){state.extra[key].votes=env.actors.map(actorId=>({actorId,candidateId:env.actors[0]}));state.extra[key].status='complete';complete(state,emit);}}else if(project(state,env).stage==='first-player')emit({kind:'SETUP_FIRST_PLAYER_OPENED',audience:{type:'public'},payload:{}});},
          [name('vote')]:({state,binding,emit})=>{need(pending(state.extra[key])&&project(state,env).stage==='first-player'&&env.actors.includes(binding.input.targetId),'INVALID_FIRST_PLAYER_VOTE');const votes=state.extra[key].votes,row=votes.find(r=>r.actorId===binding.actorId);need(row&&row.candidateId!==binding.input.targetId,'INVALID_FIRST_PLAYER_VOTE');row.candidateId=binding.input.targetId;emit({kind:'FIRST_PLAYER_VOTE_CHANGED',audience:{type:'public'},payload:{actorId:row.actorId,candidateId:row.candidateId}});if(votes.every(r=>r.candidateId===row.candidateId)){const i=env.actors.indexOf(row.candidateId);state.phase=env.phaseRules.reorder(state.phase,[...env.actors.slice(i),...env.actors.slice(0,i)]);state.extra[key].status='complete';complete(state,emit);}}
        }:{})
      },
      ...(simultaneous?{offers:{...(solo?{[name('deal')]:({state})=>{const targets=dealt(state,env)?[]:splits(state,env).map(c=>({id:c.join('-'),label:c.join(' + ')+' lá'}));return {enabled:targets.length>0,targets,costs:[],randomness:'none'};}}:{}),[name('camp')]:({state,actorId})=>{const job=jobs(state,env).find(j=>j.actorId===actorId),targets=job&&dealt(state,env)&&current(state,job).tileId===null?legal(state,job,env).map(id=>({id,label:'Ô Trại hợp lệ'})):[];return {enabled:targets.length>0,targets,costs:[],randomness:'none'};},[name('vote')]:({state,actorId})=>{const v=state.extra[key].votes.find(r=>r.actorId===actorId),targets=project(state,env).stage==='first-player'?env.members.filter(m=>m.id!==v.candidateId).map(m=>({id:m.id,label:m.displayName})):[];return {enabled:targets.length>0,targets,costs:[],randomness:'none'};}}}:{})
    };}
  });
}
