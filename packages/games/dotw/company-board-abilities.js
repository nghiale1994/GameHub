import {copyJson} from '../../engine/codec.js';
import {RuleError} from '../../rule-engine/index.js';
import {companyDamageInstruction,companyBoardRevealAbilities,companyRevealTargetPredicate,companyAbilityQuery,companyRosterData,companyDrawUpToInstruction,moonBoardRevealAbilities} from './company-roster.js';
import {companyRing,companyWallLabel} from './company-board-setup.js';

const name=id=>'dotw-board-ability-'+id;
const need=(ok,code)=>{if(!ok)throw new RuleError(code);};
const apply=(handler,args={})=>({op:'apply',handler,args});
const pub=(c,kind,payload)=>c.emit({kind,audience:{type:'public'},payload});
const owner=c=>c.binding.actorId;
const chosen=c=>c.binding.choice.option.id;
const active=s=>s.phase.order.filter(a=>!s.phase.retired?.includes(a));
// Two of the three gifts at once, so one decision settles it.
const sweets=[{id:'draw-support',label:'Rút 1 lá Thủ vệ và nhận +1 ủng hộ'},{id:'draw-bread',label:'Rút 1 lá Thủ vệ và nhận Bánh mì'},{id:'support-bread',label:'Nhận +1 ủng hộ và Bánh mì'}];
export const companyAfterCampBuiltInstruction=()=>({op:'call',program:name('after-camp-built')});
const standardMech=['mech-meltdown','mining-blast','sharp-shooter','ambush','witch-s-whirlpool'],moonMech=['rain-of-rust','defend-the-commune'],mechAbilities=[...standardMech,...moonMech];
// Critter Moon: abilities that clear one tile of a terrain, and those that move the leader.
const clears={'controlled-burn':'R','crop-rotation':'DB'},trips=['mushroom-trip','solitude'];
const terrainItems=Object.fromEntries(companyRosterData().factions.map(f=>[f.terrain,f.item]));

/** Actual board-dependent reveal effects from the company's supplied rules.
 * Board-domain vocabulary is explicit; setup/movement/machine reuse these
 * same counters, piece IDs and wall marker data in the next increment.
 * No artificial successes if a board field is missing. */
export function bindCompanyBoardAbilities({definition,policy,organizerId='organizer',campId='camp',mechCounter='mech',coreTerrainId='core',wallId='wall',pollutionCounter='pollution',edition='standard'}){
  const d=copyJson(definition);
  need(Object.hasOwn(d.board.pieceTypes,organizerId)&&Object.hasOwn(d.board.pieceTypes,campId)&&Object.hasOwn(d.board.counters,mechCounter)&&Object.hasOwn(d.board.terrains,coreTerrainId)&&d.edgeDefinitions?.some(x=>x.id===wallId&&x.visibility==='public'),'DOTW_BOARD_ABILITY_SCHEMA_REQUIRED');
  need(!Object.keys(d.programs.programs).some(k=>k.startsWith('dotw-board-ability-')),'DOTW_BOARD_ABILITY_COLLISION');
  const moon=edition==='critter-moon';
  need(!moon||Object.hasOwn(d.board.counters,pollutionCounter),'DOTW_BOARD_ABILITY_SCHEMA_REQUIRED');
  const programs={},boardRevealPrograms=Object.fromEntries([...companyBoardRevealAbilities,...(moon?moonBoardRevealAbilities:[])].map(id=>[id,name(id)]));
  const choose=(id,provider,prompt,target='tile')=>({op:'choose',provider:name(provider),program:name(id),undo:'allow',single:'auto',empty:'skip',presentation:{target,prompt}});
  for(const id of moon?mechAbilities:standardMech){
    programs[name(id)]=[choose(id+'-result',id,'Chọn ô để tiêu diệt 1 cơ giáp')];
    programs[name(id+'-result')]=[apply(name('destroy-mech'),{ability:id}),...(id==='rain-of-rust'?[{op:'call',program:'company-machine-pollution-single'}]:[])];
  }
  if(moon){
    for(const id of Object.keys(clears)){programs[name(id)]=[choose(id+'-result',id,'Chọn ô để dọn ô nhiễm')];programs[name(id+'-result')]=[apply(name('clear-tile'),{ability:id})];}
    for(const id of trips){programs[name(id)]=[choose(id+'-result',id,'Chọn ô dịch chuyển')];programs[name(id+'-result')]=[apply(name('trip'),{ability:id})];}
    programs[name('gather')]=[apply(name('gather'))];
    programs[name('tree-friends')]=[apply(name('tree-friends'))];
    programs[name('tidings-from-afar')]=[apply(name('gain-support'),{amount:1}),choose('smuggler-result','smuggler-items','Chọn vật phẩm nhận được','list')];
    programs[name('sweet-treats')]=[choose('sweet-result','sweet-options','Chọn hai món quà','list')];
    programs[name('sweet-result')]=[apply(name('sweet-gain')),{op:'branch',predicate:name('sweet-draw'),then:name('sweet-draw')}];
    programs[name('sweet-draw')]=[companyDrawUpToInstruction(1)];
    programs[name('repair-study')]=[choose('repair-result','breached-walls','Chọn tường đã đục lỗ trên bản đồ','list')];
    programs[name('repair-result')]=[apply(name('repair'))];
  }
  programs[name('ballistic-breach')]=[choose('breach-result','wall-target','Chọn một tường chưa đục trên bản đồ','list')];
  programs[name('breach-result')]=[apply(name('breach'))];
  programs[name('tunnels')]=[choose('tunnels-result','tunnels-target','Chọn ô dịch chuyển')];
  programs[name('tunnels-result')]=[apply(name('tunnel'))];
  programs[name('write-manifesto')]=[apply(name('manifesto'))];
  programs[name('friendly-fungi')]=[apply(name('fungi'))];
  programs[name('tempered-by-flames')]=[{op:'trigger',provider:name('tempered-jobs'),programs:[name('tempered-choice')],order:'snapshot',missing:'skip',visibility:'public'}];
  programs[name('tempered-choice')]=[choose('tempered-result','tempered-option','Chịu trực tiếp 1 sát thương để nhận +1 ủng hộ?','list')];
  programs[name('tempered-result')]=[{op:'branch',predicate:name('temper-accepted'),then:name('tempered-damage')}];
  programs[name('tempered-damage')]=[companyDamageInstruction(),apply(name('gain-support'),{amount:1})];
  programs[name('after-camp-built')]=[{op:'trigger',provider:name('camp-jobs'),programs:[name('smuggler-item'),name('supply-support')],order:'snapshot',missing:'skip',visibility:'public'}];
  programs[name('smuggler-item')]=[choose('smuggler-result','smuggler-items','Chọn vật phẩm nhận được','list')];
  programs[name('smuggler-result')]=[apply(name('smuggler-gain'))];
  programs[name('supply-support')]=[apply(name('gain-support'),{amount:1})];
  const itemActions=[
    {kind:'USE_FIRE_SCROLL',label:'Cuộn sách lửa',description:'Dùng Bản đồ như Tên lửa: tiêu diệt 1 cơ giáp cùng ô hoặc đục lỗ tường liền kề.',target:'id',undo:'allow',offer:name('fire-scroll'),program:name('fire-scroll')},
    {kind:'USE_TRAVELLING_LIBRARY',label:'Thư viện lưu động',description:'Dùng Bản đồ để chuyển một trại của mình đến ô Rừng khác chưa có trại.',target:'none',undo:'allow',offer:name('travelling-library'),program:name('travelling-library')},
    {kind:'USE_FEINT',label:'Đánh lạc hướng',description:'Dùng Bánh mì kéo 1 cơ giáp từ ô khác về ô của mình.',target:'id',undo:'allow',offer:name('feint'),program:name('feint')}
  ];
  need(!d.actions.some(a=>itemActions.some(b=>a.kind===b.kind)),'DOTW_ITEM_VARIANT_COLLISION');
  d.actions.push(...itemActions);
  programs[name('fire-scroll')]=[apply(name('fire-scroll'))];
  programs[name('feint')]=[apply(name('feint'))];
  programs[name('travelling-library')]=[choose('library-camp','library-camps','Chọn trại của mình cần chuyển trên bản đồ','list')];
  programs[name('library-camp')]=[choose('library-destination','library-locations','Chọn ô Rừng khác chưa có trại')];
  programs[name('library-destination')]=[apply(name('library-relocate'))];
  d.programs.programs={...d.programs.programs,...programs};
  const wrapped={...policy,handlers(env){
    const h=policy.handlers(env);
    const organizer=(s,a)=>{const p=s.board.pieces.find(p=>p.definitionId===organizerId&&p.ownerId===a);need(p&&p.tileId!==null,'DOTW_ORGANIZER_NOT_PLACED');return p;};
    const location=(s,t)=>s.board.cells[t]&&s.board.cells[t].terrainId!==coreTerrainId;
    const mech=(s,t)=>{const n=s.board.cells[t]?.counters[mechCounter];need(Number.isSafeInteger(n)&&n>=0,'DOTW_MECH_COUNTER_REQUIRED');return n;};
    const campCount=(s,a)=>s.board.pieces.filter(p=>p.definitionId===campId&&p.ownerId===a&&p.tileId!==null).length;
    const maxCamps=8-env.actors.length;
    const supportCap=(s,a)=>Math.min(maxCamps,campCount(s,a)+1);
    function support(c,a,amount){
      const s=c.state;if(campCount(s,a)>=maxCamps)return;
      const result=env.resourceRules.set(s.accounts,[{actorId:a,resourceId:'support',value:Math.min(supportCap(s,a),s.accounts[a].support+amount)}]);
      s.accounts=result.accounts;if(result.changes[0].before!==result.changes[0].after)pub(c,'RESOURCE_CHANGED',result.changes[0]);
    }
    const targetLabel=id=>env.topology.tile(id).label;
    const mechTargets=(s,a,id)=>{
      const origin=organizer(s,a).tileId;
      if(!location(s,origin))return [];
      const adjacent=new Set(env.topology.neighbors(origin).map(e=>e.to));
      return env.topology.tileIds.filter(t=>location(s,t)&&mech(s,t)>=(id==='mech-meltdown'?2:1)&&
        (id==='mining-blast'?s.board.cells[t].terrainId==='N':id==='witch-s-whirlpool'?s.board.cells[t].terrainId==='DL':id==='ambush'?t===origin:id==='sharp-shooter'?adjacent.has(t):id==='defend-the-commune'?s.board.pieces.some(p=>p.definitionId===campId&&p.tileId===t):true));
    };
    const wallTargets=(s,a)=>{
      const marks=s.edgeMarkers;
      need(Array.isArray(marks),'DOTW_WALL_STATE_REQUIRED');
      if(marks.filter(m=>m.definitionId===wallId&&m.data.breachedBy===a).length>=12/env.actors.length)return [];
      return marks.filter(m=>m.definitionId===wallId&&m.data.breachedBy===null);
    };
    const terrainOf=(s,a)=>s.board.cells[organizer(s,a).tileId].terrainId;
    const tunnelTargets=(s,a)=>terrainOf(s,a)!=='N'?[]:landing(s,a,()=>true);
    const pollutionAt=(s,t)=>s.board.cells[t].counters[pollutionCounter]??0;
    const clearTargets=(s,id)=>env.topology.tileIds.filter(t=>location(s,t)&&s.board.cells[t].terrainId===clears[id]&&pollutionAt(s,t)>0);
    const tripTargets=(s,a,id)=>{
      if(id==='mushroom-trip'){const near=new Set(env.topology.neighbors(organizer(s,a).tileId).map(e=>e.to));return landing(s,a,t=>near.has(t));}
      return landing(s,a,t=>mech(s,t)===0&&pollutionAt(s,t)===0&&!s.board.pieces.some(p=>p.tileId===t&&[organizerId,campId,'factory'].includes(p.definitionId)));
    };
    const breachedWalls=s=>s.edgeMarkers.filter(m=>m.definitionId===wallId&&m.data.breachedBy!==null);
    function landing(s,a,allowed){
      const p=organizer(s,a);
      return env.topology.tileIds.filter(t=>location(s,t)&&t!==p.tileId&&allowed(t)).filter(t=>{try{env.boardRules.relocate(s.board,{pieceId:p.id,to:t});return true;}catch(e){if(e.code==='ILLEGAL_DESTINATION')return false;throw e;}});
    }
    // Support already at its cap cannot rise, so asking would change nothing.
    const canGainSupport=(s,a)=>campCount(s,a)<maxCamps&&s.accounts[a].support<supportCap(s,a);
    const campHere=(s,a)=>s.board.pieces.some(p=>p.definitionId===campId&&p.tileId===organizer(s,a).tileId);
    function revealHasTarget(s,a,id){
      if(mechAbilities.includes(id))return mechTargets(s,a,id).length>0;
      switch(id){
        case 'ballistic-breach':return wallTargets(s,a).length>0;
        case 'tunnels':return tunnelTargets(s,a).length>0;
        case 'write-manifesto':return campHere(s,a)&&canGainSupport(s,a);
        case 'friendly-fungi':return s.board.cells[organizer(s,a).tileId].terrainId==='DL'&&canGainSupport(s,a);
        case 'tempered-by-flames':case 'sweet-treats':return true;
        case 'mushroom-trip':case 'solitude':return tripTargets(s,a,id).length>0;
        case 'controlled-burn':case 'crop-rotation':return clearTargets(s,id).length>0;
        case 'gather':return s.accounts[a][terrainItems[terrainOf(s,a)]]===0;
        case 'tree-friends':return terrainOf(s,a)==='R'&&(canGainSupport(s,a)||s.accounts[a].damage>0);
        case 'tidings-from-afar':return companyRing(organizer(s,a).tileId)===3;
        case 'repair-study':return breachedWalls(s).length>0;
        default:throw new RuleError('UNKNOWN_DOTW_BOARD_REVEAL');
      }
    }
    const skill=(state,a,id)=>env.resolveRuleQuery({query:companyAbilityQuery(id),state,base:false,context:{actorId:a}}).value;
    const fireTargets=(s,a)=>{
      const origin=organizer(s,a).tileId;if(!location(s,origin))return [];
      const edges=new Set(env.topology.neighbors(origin).map(e=>e.id));
      return [...(mech(s,origin)>0?[{id:origin,label:'Tiêu diệt 1 cơ giáp ở ô đang đứng'}]:[]),
        ...wallTargets(s,a).filter(m=>edges.has(m.edgeId)).map(m=>({id:m.id,label:'Đục lỗ '+companyWallLabel(env.topology,origin,m.edgeId).toLowerCase()}))];
    };
    const forestTargets=(s,camp)=>env.topology.tileIds.filter(t=>t!==camp.tileId&&location(s,t)&&s.board.cells[t].terrainId==='R'&&!s.board.pieces.some(p=>p.definitionId===campId&&p.tileId===t));
    const movableCamps=(s,a)=>s.board.pieces.filter(p=>p.definitionId===campId&&p.ownerId===a&&p.tileId!==null&&forestTargets(s,p).length);
    const feintTargets=(s,a)=>{
      const origin=organizer(s,a).tileId;
      if(!location(s,origin)||mech(s,origin)>=d.board.counters[mechCounter].max)return [];
      return env.topology.tileIds.filter(t=>t!==origin&&location(s,t)&&mech(s,t)>0);
    };
    function itemOffer(s,a,id,item,targets,targetless=false){
      return {enabled:skill(s,a,id)&&targets.length>0,targets:targetless?[]:targets,costs:[{actorId:a,resourceId:item,amount:-1}],randomness:'none'};
    }
    function changeMech(c,t,amount){
      const s=c.state,before=mech(s,t),after=before+amount;s.board=env.boardRules.setCounter(s.board,{tileId:t,counterId:mechCounter,value:after});pub(c,'CELL_COUNTER_CHANGED',{tileId:t,counterId:mechCounter,before,after});
    }
    // Scrap Salvager adds to every Mech its owner destroys, whatever destroyed it.
    const mechSupport=(c,a)=>support(c,a,skill(c.state,a,'scrap-salvager')?2:1);
    function gainItem(c,item){const r=env.resourceRules.set(c.state.accounts,[{actorId:owner(c),resourceId:item,value:1}]);c.state.accounts=r.accounts;if(r.changes[0].before!==r.changes[0].after)pub(c,'RESOURCE_CHANGED',r.changes[0]);}
    function heal(c,a){const r=env.resourceRules.set(c.state.accounts,[{actorId:a,resourceId:'damage',value:Math.max(0,c.state.accounts[a].damage-1)}]);c.state.accounts=r.accounts;if(r.changes[0].before!==r.changes[0].after)pub(c,'RESOURCE_CHANGED',r.changes[0]);}
    function moveLeader(c,to){const s=c.state,p=organizer(s,owner(c)),result=env.boardRules.relocate(s.board,{pieceId:p.id,to});s.board=result.state;pub(c,'PIECE_RELOCATED',{pieceId:p.id,from:result.from,to});}
    function breach(c,m,a){setBreach(c,m,a);support(c,a,1);}
    function setBreach(c,m,a){const after={...m,data:{...m.data,breachedBy:a}};c.state.edgeMarkers=env.edgeRules.upsert(c.state.edgeMarkers,after);const marker=env.edgeRules.project([after],null,{presentMarker:m=>policy.presentMarker({...env,marker:m,state:copyJson(c.state),viewerId:null})})[0];pub(c,'EDGE_MARKER_CHANGED',{operation:'upsert',markerId:after.id,marker,...(a===null?{repaired:true}:{})});}
    const effects={
      [name('fire-scroll')]:c=>{const s=c.state,a=owner(c),target=c.binding.input.targetId;need(skill(s,a,'fire-scroll')&&fireTargets(s,a).some(t=>t.id===target),'INVALID_FIRE_SCROLL_TARGET');const wall=wallTargets(s,a).find(m=>m.id===target);if(wall)breach(c,wall,a);else{changeMech(c,target,-1);mechSupport(c,a);}},
      [name('feint')]:c=>{const s=c.state,a=owner(c),target=c.binding.input.targetId;need(skill(s,a,'feint')&&feintTargets(s,a).includes(target),'INVALID_FEINT_TARGET');changeMech(c,target,-1);changeMech(c,organizer(s,a).tileId,1);},
      [name('library-relocate')]:c=>{const s=c.state,a=owner(c),campIdSelected=c.binding.choice.option.data.campId,camp=movableCamps(s,a).find(p=>p.id===campIdSelected),to=chosen(c);need(skill(s,a,'travelling-library')&&camp&&forestTargets(s,camp).includes(to),'INVALID_LIBRARY_TARGET');const r=env.boardRules.relocate(s.board,{pieceId:camp.id,to});s.board=r.state;pub(c,'PIECE_RELOCATED',{pieceId:camp.id,from:r.from,to});},
      [name('destroy-mech')]:c=>{const s=c.state,a=owner(c),t=chosen(c);need(mechTargets(s,a,c.args.ability).includes(t),'INVALID_DOTW_MECH_TARGET');const before=mech(s,t);s.board=env.boardRules.setCounter(s.board,{tileId:t,counterId:mechCounter,value:before-1});pub(c,'CELL_COUNTER_CHANGED',{tileId:t,counterId:mechCounter,before,after:before-1});mechSupport(c,a);},
      [name('breach')]:c=>{const s=c.state,a=owner(c),old=wallTargets(s,a).find(m=>m.id===chosen(c));need(old,'INVALID_DOTW_BREACH_TARGET');breach(c,old,a);},
      [name('tunnel')]:c=>{const to=chosen(c);need(tunnelTargets(c.state,owner(c)).includes(to),'INVALID_DOTW_TUNNEL_TARGET');moveLeader(c,to);},
      [name('trip')]:c=>{const to=chosen(c);need(tripTargets(c.state,owner(c),c.args.ability).includes(to),'INVALID_DOTW_TRIP_TARGET');moveLeader(c,to);},
      [name('clear-tile')]:c=>{const s=c.state,t=chosen(c);need(clearTargets(s,c.args.ability).includes(t),'INVALID_DOTW_CLEAR_TARGET');const before=pollutionAt(s,t);s.board=env.boardRules.setCounter(s.board,{tileId:t,counterId:pollutionCounter,value:0});pub(c,'CELL_COUNTER_CHANGED',{tileId:t,counterId:pollutionCounter,before,after:0});support(c,owner(c),1);},
      [name('gather')]:c=>gainItem(c,terrainItems[terrainOf(c.state,owner(c))]),
      [name('tree-friends')]:c=>{const a=owner(c);if(terrainOf(c.state,a)==='R'){support(c,a,1);heal(c,a);}},
      [name('sweet-gain')]:c=>{const id=chosen(c);need(sweets.some(o=>o.id===id),'INVALID_DOTW_SWEET_CHOICE');if(id.includes('support'))support(c,owner(c),1);if(id.includes('bread'))gainItem(c,'item-bread');},
      [name('repair')]:c=>{const m=breachedWalls(c.state).find(m=>m.id===chosen(c));need(m,'INVALID_DOTW_REPAIR_TARGET');setBreach(c,m,null);support(c,owner(c),1);},
      [name('manifesto')]:c=>{const a=owner(c);if(campHere(c.state,a))support(c,a,2);},
      [name('fungi')]:c=>{const a=owner(c);if(c.state.board.cells[organizer(c.state,a).tileId].terrainId==='DL')support(c,a,2);},
      [name('gain-support')]:c=>support(c,owner(c),c.args.amount),
      [name('smuggler-gain')]:c=>{const item=chosen(c);need(['item-maps','item-rockets','item-bread','item-potions'].includes(item),'INVALID_DOTW_ITEM');gainItem(c,item);}
    };
    const offers={
      [name('fire-scroll')]:({state,actorId})=>itemOffer(state,actorId,'fire-scroll','item-maps',fireTargets(state,actorId)),
      [name('feint')]:({state,actorId})=>itemOffer(state,actorId,'feint','item-bread',feintTargets(state,actorId).map(id=>({id,label:targetLabel(id)}))),
      [name('travelling-library')]:({state,actorId})=>itemOffer(state,actorId,'travelling-library','item-maps',movableCamps(state,actorId),true)
    };
    const breachedOptions=(s,a)=>breachedWalls(s).map(m=>({id:m.id,label:companyWallLabel(env.topology,organizer(s,a).tileId,m.edgeId)}));
    const choices={
      ...Object.fromEntries(trips.map(id=>[name(id),({state,binding})=>({ownerId:binding.actorId,options:tripTargets(state,binding.actorId,id).map(id=>({id,label:targetLabel(id)}))})])),
      ...Object.fromEntries(Object.keys(clears).map(id=>[name(id),({state,binding})=>({ownerId:binding.actorId,options:clearTargets(state,id).map(id=>({id,label:targetLabel(id)}))})])),
      [name('sweet-options')]:({binding})=>({ownerId:binding.actorId,options:sweets}),
      [name('breached-walls')]:({state,binding})=>({ownerId:binding.actorId,options:breachedOptions(state,binding.actorId)}),
      [name('smuggler-items')]:({binding})=>({ownerId:binding.actorId,options:[{id:'item-maps',label:'Bản đồ'},{id:'item-rockets',label:'Tên lửa'},{id:'item-bread',label:'Bánh mì'},{id:'item-potions',label:'Thuốc'}]}),
      [name('library-camps')]:({state,binding})=>({ownerId:binding.actorId,options:movableCamps(state,binding.actorId).map(p=>({id:p.id,label:'Trại của bạn'}))}),
      [name('library-locations')]:({state,binding})=>{const a=binding.actorId,camp=movableCamps(state,a).find(p=>p.id===binding.choice.option.id);return {ownerId:a,options:camp?forestTargets(state,camp).map(id=>({id,label:targetLabel(id),data:{campId:camp.id}})):[]};},
      ...Object.fromEntries(mechAbilities.map(id=>[name(id),({state,binding})=>({ownerId:binding.actorId,options:mechTargets(state,binding.actorId,id).map(id=>({id,label:targetLabel(id)}))})])),
      [name('wall-target')]:({state,binding})=>({ownerId:binding.actorId,options:wallTargets(state,binding.actorId).map(m=>({id:m.id,label:companyWallLabel(env.topology,organizer(state,binding.actorId).tileId,m.edgeId)}))}),
      [name('tunnels-target')]:({state,binding})=>({ownerId:binding.actorId,options:tunnelTargets(state,binding.actorId).map(id=>({id,label:targetLabel(id)}))}),
      [name('tempered-option')]:({binding})=>({ownerId:binding.actorId,options:[{id:'yes',label:'Chịu sát thương'},{id:'skip',label:'Bỏ qua'}]})
    };
    return {...h,effects:{...h.effects,...effects},offers:{...h.offers,...offers},choices:{...h.choices,...choices},predicates:{...h.predicates,[companyRevealTargetPredicate]:({state,binding,args})=>revealHasTarget(state,binding.actorId,args.abilityId),[name('sweet-draw')]:({binding})=>binding.choice.option.id.includes('draw'),[name('temper-accepted')]:({binding})=>binding.choice.option.id==='yes'},
      triggers:{...h.triggers,[name('camp-jobs')]:({state,binding})=>{
        const builder=binding.actorId,order=state.phase.order,index=order.indexOf(builder),cw=[...order.slice(index),...order.slice(0,index)];
        return [...(skill(state,builder,'smuggler-s-hideout')?[{key:'smuggler:'+builder,actorId:builder,program:name('smuggler-item')}]:[]),
          ...cw.filter(a=>skill(state,a,'supply-lines')).map(a=>({key:'supply:'+a,actorId:a,program:name('supply-support')}))];
      },[name('tempered-jobs')]:({state,binding})=>{const order=active(state),index=order.indexOf(binding.actorId);need(index>=0,'DOTW_TEMPERED_OWNER_REQUIRED');return [...order.slice(index),...order.slice(0,index)].map(a=>({key:'tempered:'+a,actorId:a,program:name('tempered-choice')}));}}};
  }};
  return {definition:d,policy:wrapped,boardRevealPrograms};
}
