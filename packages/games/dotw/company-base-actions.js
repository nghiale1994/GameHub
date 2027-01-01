import {copyJson} from '../../engine/codec.js';
import {RuleError} from '../../rule-engine/index.js';
import {companyRosterData,companyItemLabel,companyNeedsDamageRoll,companyRangedShield,companyRolledDamage,companyAbilityQuery,companyDamageInstruction,companyDrawUpToInstruction} from './company-roster.js';
import {companyAfterCampBuiltInstruction} from './company-board-abilities.js';
import {companySourceCell,companyLocationId,companyWallLabel} from './company-board-setup.js';

const need=(ok,code)=>{if(!ok)throw new RuleError(code);};
const name=id=>'dotw-action-'+id;
const pub=(c,kind,payload)=>c.emit({kind,audience:{type:'public'},payload});
const apply=(handler,args={})=>({op:'apply',handler,args});
const call=program=>({op:'call',program});
const data=companyRosterData('critter-moon'),factions=new Map(data.factions.map(f=>[f.id,f])),cards=new Map(data.cards.map(c=>[c.id,c]));
const owner=(s,a)=>s.identity.assignments.find(x=>x.actorId===a);
const faction=(s,a)=>factions.get(owner(s,a).group);
const organizer=(s,a)=>s.board.pieces.find(p=>p.definitionId==='organizer'&&p.ownerId===a);
const campAt=(s,t)=>s.board.pieces.find(p=>p.definitionId==='camp'&&p.tileId===t);
const camps=(s,a)=>s.board.pieces.filter(p=>p.definitionId==='camp'&&p.ownerId===a&&p.tileId!==null);
const mech=(s,t)=>s.board.cells[t].counters.mech;
const location=(s,t)=>s.board.cells[t]&&s.board.cells[t].terrainId!=='core';
const activeHabitat=(s,a)=>{const id=s.zones[owner(s,a).zones.active][0];const def=cards.get(s.identity.cards[id]?.definitionId);need(def,'DOTW_ACTIVE_CARD_REQUIRED');return def.habitat;};
const riskKey='dotwActionRisk',reachKey='dotwCardReach',damageKey='dotw-combat-damage',rollKey='dotw-combat-ordinal';
const faces=['blank','sniper-1','sniper-2','sniper-3','sniper-4','two'];
function neighbors(topology,t){
  const all=topology.neighbors(t),source=companySourceCell(t);
  if(!source)return all;
  const order=source.neighbors.map(x=>companyLocationId(x));
  return all.sort((a,b)=>order.indexOf(a.to)-order.indexOf(b.to));
}
function passable(state,edge){return edge.kind==='adjacent'&&!state.edgeMarkers.some(m=>m.edgeId===edge.id&&(m.definitionId==='engine'||m.definitionId==='wall'&&m.data.breachedBy===null));}

/** Corridor reachability, no generic distance shortcut. Only the source may
 * contain Mech and still expand; active-terrain intermediates must be clear.
 * A direct adjacent endpoint never requires matching terrain. */
export function companyMoveRoutes({state,topology,origin,habitat}){
  need(location(state,origin)&&['R','N','DB','DL'].includes(habitat),'INVALID_DOTW_MOVE_ORIGIN');
  const isHome=t=>state.board.cells[t].terrainId===habitat,homeSource=isHome(origin);
  const routes=new Map(),queue=[{id:origin,path:[origin]}],visited=new Set([origin]);
  while(queue.length){
    const {id,path}=queue.shift();
    for(const edge of neighbors(topology,id)){
      const to=edge.to;if(to===origin||!location(state,to)||!passable(state,edge))continue;
      const through=path.length>1;
      if(through&&!isHome(to)&&!homeSource)continue;
      const next=[...path,to];
      if(!routes.has(to))routes.set(to,{id:to,path:next});
      if(isHome(to)&&!mech(state,to)&&!visited.has(to)){visited.add(to);queue.push({id:to,path:next});}
    }
  }
  return [...routes.values()];
}
export function companyThreat({state,topology,origin}){
  need(location(state,origin),'INVALID_DOTW_THREAT_ORIGIN');
  return mech(state,origin)>0?'melee':topology.neighbors(origin).some(e=>mech(state,e.to)>0)?'ranged':'none';
}
export function companyDamageFromFace(face,threat){
  need(faces.includes(face)&&['melee','ranged'].includes(threat),'INVALID_DOTW_COMBAT_FACE');
  return face==='blank'?0:face==='two'?(threat==='melee'?2:0):1;
}

/** Where one point takes each leader with a card of each habitat, while cards are being chosen. */
export function companyCardReach({state,topology}){
  return Object.fromEntries(state.identity.assignments.map(x=>[x.actorId,organizer(state,x.actorId)?.tileId]).filter(([,t])=>t&&location(state,t)).map(([a,origin])=>[a,Object.fromEntries(['R','N','DB','DL'].map(habitat=>[habitat,companyMoveRoutes({state,topology,origin,habitat}).map(r=>r.id)]))]));
}
/** Public forecast for one paid action from the current tile, computed from
 * the same faces and ability rules as the roll itself; it samples nothing. */
export function companyActionRisk({state,topology,actorId,resolve}){
  const piece=organizer(state,actorId);if(!piece||!location(state,piece.tileId))return null;
  const threat=companyThreat({state,topology,origin:piece.tileId}),roll=companyNeedsDamageRoll({state,actorId,threat,resolve});
  const values=roll?faces.map(face=>companyRolledDamage({state,actorId,damage:companyDamageFromFace(face,threat),resolve})):[0];
  return {actorId,threat,roll,min:Math.min(...values),max:Math.max(...values)};
}

const actions=[
 ['MOVE','Di chuyển thủ lĩnh','Di chuyển qua cạnh hợp lệ hoặc theo hành lang địa hình của Thủ vệ.','id','move'],
 ['BUILD_CAMP','Xây trại','Xây ở địa hình phe khi đủ ủng hộ; rút tối đa 2 Thủ vệ.','none','build'],
 ['HEAL','Hồi phục','Hồi phục tại một trại bất kỳ.','none','heal'],
 ['REGROUP','Tập hợp','Dịch chuyển đến trại khác của phe mình.','id','regroup'],
 ['CLEAR_POLLUTION','Dọn ô nhiễm','Dọn mọi ô nhiễm tại ô hiện tại, nhận 1 ủng hộ.','none','clear'],
 ['DESTROY_MECH','Tiêu diệt cơ giáp','Tiêu diệt 1 cơ giáp cùng ô, nhận 1 ủng hộ.','none','destroy'],
 ['BREACH_WALL','Đục lỗ tường','Đục lỗ một tường liền kề, nhận 1 ủng hộ.','id','breach'],
 ['GAIN_ITEM','Lấy vật phẩm tại trại','Nhận vật phẩm của phe sở hữu trại tại ô hiện tại.','none','gain'],
 ['REWILD_FACTORY','Phục hồi nhà máy','Gỡ nhà máy, rút dấu phục hồi, nhận ủng hộ và chọn thưởng.','none','rewild'],
 ['INFILTRATE_CORE','Xâm nhập Lõi','Vào Lõi từ ô trước cổng khi đã xây đủ trại.','none','infiltrate'],
 ['USE_BREAD','Dùng Bánh mì','Nhận thêm 1 AP.','none','bread','item-bread'],
 ['USE_POTIONS_HEAL','Dùng Thuốc hồi phục','Xóa sát thương, không cần trại.','none','heal','item-potions'],
 ['USE_POTIONS_CLEAR','Dùng Thuốc dọn ô nhiễm','Dọn mọi ô nhiễm tại ô hiện tại.','none','clear','item-potions'],
 ['USE_ROCKETS_DESTROY','Dùng Tên lửa diệt cơ giáp','Tiêu diệt 1 cơ giáp cùng ô.','none','destroy','item-rockets'],
 ['USE_ROCKETS_BREACH','Dùng Tên lửa đục lỗ tường','Đục lỗ một tường liền kề.','id','breach','item-rockets'],
 ['USE_MAPS_MOVE','Dùng Bản đồ di chuyển','Di chuyển theo cùng quy tắc, không dùng AP.','id','move','item-maps'],
 ['USE_MAPS_REGROUP','Dùng Bản đồ tập hợp','Dịch chuyển đến trại khác của mình.','id','regroup','item-maps']
];
// Critter Moon: uses that exist only while the ongoing ability in the last column is active.
const moonActions=[
 ['BUILD_CAMP_NEAR','Xây trại ở ô Núi liền kề','Xây ở ô Núi liền kề khi đủ ủng hộ; rút tối đa 2 Thủ vệ.','id','build-near',undefined,'remote-assembly'],
 ['DESTROY_MECH_NEAR','Tiêu diệt cơ giáp ở ô liền kề','Đứng ở ô Núi, tiêu diệt 1 cơ giáp tại ô liền kề, nhận 1 ủng hộ.','id','destroy-near',undefined,'high-ground'],
 ['USE_BREAD_REGROUP','Dùng Bánh mì tập hợp','Dịch chuyển đến trại bất kỳ, kể cả trại của phe khác.','id','regroup-any','item-bread','meal-delivery'],
 ['USE_ROCKETS_RIDE','Cưỡi tên lửa','Dịch chuyển đến ô bất kỳ, sau đó chịu trực tiếp 1 sát thương.','id','ride','item-rockets','rocket-ride'],
 ['USE_ROCKETS_DESTROY_NEAR','Dùng Tên lửa diệt cơ giáp ở ô liền kề','Đứng ở ô Núi, tiêu diệt 1 cơ giáp tại ô liền kề.','id','destroy-near','item-rockets','high-ground']
];

/** Ten actual basic actions and all seven basic item variants.
 * Rewild uses its real private 12-token bag. Infiltration defers nonfinal
 * turn completion to the existing automatic boundary, never a new action. */
export function bindCompanyBaseActions({definition,policy,bindings,edition='standard'}){
  const d=copyJson(definition),moon=edition==='critter-moon',used=moon?[...actions,...moonActions]:actions;
  need(d.gameId==='dotw'&&d.board.topology.id==='dotw-d01-r1'&&typeof policy.handlers==='function','INVALID_DOTW_BASE_ACTION_DOMAIN');
  const programs=d.programs.programs;
  const rewards=['item-maps','item-rockets','item-bread','item-potions'];
  need(!d.setup.shared.zones.some(z=>['rewild-bag','rewild-placed'].includes(z.id)),'DOTW_REWILD_ZONE_COLLISION');
  const tokens=rewards.flatMap(item=>[1,2,3].map(i=>({id:'rewild-'+item+'-'+i,label:'Dấu phục hồi: '+companyItemLabel(item),abilities:[],data:{item}})));
  d.content.collections.cards.push(...tokens);
  d.setup.shared.zones.push({id:'rewild-bag',visibility:'count',shuffle:true,cards:tokens.map(t=>({definitionId:t.id,count:1}))},{id:'rewild-placed',visibility:'public',shuffle:false,cards:[]});
  const tokensById=new Map(tokens.map(t=>[t.id,t]));
  const rewardKey='dotw-rewild-item';
  programs[name('rewild-reward')]=[{op:'choose',provider:name('rewild-reward'),program:name('rewild-result'),undo:'allow',single:'prompt',empty:'reject',presentation:{target:'list',prompt:'Chọn phần thưởng phục hồi'}}];
  programs[name('rewild-result')]=[{op:'branch',predicate:name('rewild-draw'),then:name('rewild-draw'),else:name('rewild-item')}];
  programs[name('rewild-draw')]=[companyDrawUpToInstruction(1)];
  programs[name('rewild-item')]=[apply(name('rewild-receive'))];
  for(const [kind,label,description,target,effect,item] of used){
    need(!d.actions.some(a=>a.kind===kind),'DOTW_BASE_ACTION_COLLISION');
    const program=name(kind.toLowerCase());
    // Entering the Core ends the turn at once, so it is confirmed and never undone.
    d.actions.push({kind,label,description,target,undo:effect==='infiltrate'?'lock':'allow',offer:program,program});
    programs[program]=[...(!item?[apply(name('roll')),...(moon?[{op:'branch',predicate:name('may-reroll'),then:name('reroll-offer')}]:[]),call(name('apply-damage-if-any'))]:[]),apply(name('execute'),{effect,item:item??null}),...(effect==='ride'?[companyDamageInstruction()]:[]),...(['build','build-near'].includes(effect)?[companyDrawUpToInstruction(2),companyAfterCampBuiltInstruction()]:[]),...(effect==='rewild'?[call(name('rewild-reward'))]:[])];
  }
  if(moon){
    programs[name('reroll-offer')]=[{op:'choose',provider:name('reroll'),program:name('reroll-result'),undo:'allow',single:'prompt',empty:'reject',presentation:{target:'list',prompt:'Tung lại xúc xắc sát thương?'}}];
    programs[name('reroll-result')]=[{op:'branch',predicate:name('reroll-chosen'),then:name('reroll-again')}];
    programs[name('reroll-again')]=[apply(name('roll'),{again:true})];
  }
  programs[name('apply-damage-if-any')]=[{op:'branch',predicate:name('has-damage'),then:name('apply-damage')}];
  programs[name('apply-damage')]=[companyDamageInstruction({amount:{$ref:'memory.'+damageKey}})];
  return {definition:d,bindings:{...bindings,autoEndActions:['INFILTRATE_CORE']},policy:{...policy,projectExtra(ctx){
    const extra=policy.projectExtra(ctx),{phase}=ctx.state;need(!Object.hasOwn(extra,riskKey)&&!Object.hasOwn(extra,reachKey),'DOTW_ACTION_RISK_COLLISION');
    return {...extra,[reachKey]:phase?.phaseId==='collect'&&ctx.state.extra.dotwCompanyBoard?companyCardReach(ctx):null,[riskKey]:phase?.phaseId==='act'&&phase.active?companyActionRisk({state:ctx.state,topology:ctx.topology,actorId:phase.active,resolve:ctx.resolveRuleQuery}):null};
  },handlers(env){
    const h=policy.handlers(env);
    const targetLabel=id=>env.topology.tile(id).label;
    const current=(s,a)=>{const p=organizer(s,a);need(p&&location(s,p.tileId),'DOTW_ACTION_OUTSIDE_REQUIRED');return p.tileId;};
    const maxCamps=8-env.actors.length;
    const supportLimit=(s,a)=>Math.min(maxCamps,camps(s,a).length+1);
    const breachTargets=(s,a,t)=>{
      if(s.edgeMarkers.filter(m=>m.definitionId==='wall'&&m.data.breachedBy===a).length>=12/env.actors.length)return [];
      const adjacent=new Set(env.topology.neighbors(t).map(e=>e.id));
      return s.edgeMarkers.filter(m=>m.definitionId==='wall'&&m.data.breachedBy===null&&adjacent.has(m.edgeId)).map(m=>({id:m.id,label:companyWallLabel(env.topology,t,m.edgeId)}));
    };
    const near=(s,t)=>env.topology.neighbors(t).map(e=>e.to).filter(x=>location(s,x)),spots=ids=>ids.map(id=>({id,label:targetLabel(id)}));
    function targets(s,a,effect,item){
      const t=current(s,a),cell=s.board.cells[t],camp=campAt(s,t),account=s.accounts[a];
      switch(effect){
        case 'move':return companyMoveRoutes({state:s,topology:env.topology,origin:t,habitat:activeHabitat(s,a)}).map(r=>({id:r.id,label:targetLabel(r.id),path:r.path}));
        case 'regroup':return camps(s,a).filter(p=>p.tileId!==t).map(p=>({id:p.tileId,label:targetLabel(p.tileId)}));
        case 'breach':return breachTargets(s,a,t);
        case 'build':return cell.terrainId===faction(s,a).terrain&&!camp&&camps(s,a).length<maxCamps&&account.support>=supportLimit(s,a)?true:false;
        case 'build-near':return camps(s,a).length<maxCamps&&account.support>=supportLimit(s,a)?spots(near(s,t).filter(x=>s.board.cells[x].terrainId==='N'&&!campAt(s,x))):[];
        case 'destroy-near':return cell.terrainId==='N'?spots(near(s,t).filter(x=>mech(s,x)>0)):[];
        case 'regroup-any':return spots([...new Set(s.board.pieces.filter(p=>p.definitionId==='camp'&&p.tileId!==null&&p.tileId!==t).map(p=>p.tileId))]);
        case 'ride':return spots(env.topology.tileIds.filter(x=>x!==t&&location(s,x)));
        case 'heal':return account.damage>0&&(!!item||!!camp);
        case 'clear':return cell.counters.pollution>0;
        case 'destroy':return cell.counters.mech>0;
        case 'gain':return !!camp&&account[faction(s,camp.ownerId).item]===0;
        case 'bread':return true;
        case 'rewild':return s.board.pieces.some(p=>p.definitionId==='factory'&&p.tileId===t)&&s.zones[s.identity.sharedZones['rewild-bag']].length>0&&!s.board.pieces.some(p=>p.definitionId==='rewild'&&p.tileId===t);
        case 'infiltrate':return t===s.extra.dotwCompanyBoard.gateLocation&&camps(s,a).length===maxCamps;
        default:throw new RuleError('UNKNOWN_DOTW_BASE_ACTION');
      }
    }
    function set(c,a,id,value){const s=c.state,r=env.resourceRules.set(s.accounts,[{actorId:a,resourceId:id,value}]);s.accounts=r.accounts;if(r.changes[0].before!==r.changes[0].after)pub(c,'RESOURCE_CHANGED',r.changes[0]);}
    const gain=(c,a,item)=>set(c,a,item,1);
    const skill=(state,a,id)=>env.resolveRuleQuery({query:companyAbilityQuery(id),state,base:false,context:{actorId:a}}).value;
    function support(c,a,amount=1){if(camps(c.state,a).length<maxCamps)set(c,a,'support',Math.min(supportLimit(c.state,a),c.state.accounts[a].support+amount));}
    function counter(c,t,id,value){const s=c.state,before=s.board.cells[t].counters[id];s.board=env.boardRules.setCounter(s.board,{tileId:t,counterId:id,value});pub(c,'CELL_COUNTER_CHANGED',{tileId:t,counterId:id,before,after:value});}
    const offers=Object.fromEntries(used.map(([kind,,,target,effect,item,ability])=>[name(kind.toLowerCase()),({state:s,actorId:a})=>{
      if(!location(s,organizer(s,a)?.tileId)||ability&&!skill(s,a,ability))return {enabled:false,costs:[],targets:[],randomness:'none'};
      const result=targets(s,a,effect,item),threat=item?'none':companyThreat({state:s,topology:env.topology,origin:current(s,a)}),roll=companyNeedsDamageRoll({state:s,actorId:a,threat,resolve:env.resolveRuleQuery});
      // The size of a roll is projected separately; repeat only what changes the choice.
      const threatText=[threat==='ranged'&&!roll?(companyRangedShield({state:s,actorId:a,resolve:env.resolveRuleQuery})==='canopy-cover'?'Tán rừng che chở':'Né tránh')+': không tung xúc xắc sát thương tầm xa.':'',effect==='infiltrate'?'Kết thúc lượt, không thể quay lại sau khi chốt.':''].filter(Boolean).join(' ');
      return {enabled:Array.isArray(result)?result.length>0:result,costs:[{actorId:a,resourceId:item??'ap',amount:-1}],targets:Array.isArray(result)?result:[],randomness:roll?'roll':'none',description:used.find(x=>x[0]===kind)[2]+(item?' Không tốn điểm hành động, không tung xúc xắc.':threatText&&' '+threatText)};
    }]));
    const effects={
      [name('roll')]:c=>{
        const s=c.state,a=c.binding.actorId,t=current(s,a),threat=companyThreat({state:s,topology:env.topology,origin:t});
        s.rng.values[damageKey]=0;
        if(!companyNeedsDamageRoll({state:s,actorId:a,threat,resolve:env.resolveRuleQuery}))return;
        const serial=s.rng.values[rollKey]??0;
        const face=c.sample('dotw-damage-die-'+serial,faces);
        s.rng.values[rollKey]=serial+1;
        const damage=companyRolledDamage({state:s,actorId:a,damage:companyDamageFromFace(face,threat),resolve:env.resolveRuleQuery});
        s.rng.values[damageKey]=damage;
        // Only a new roll is final: seeing it and stepping back would be a free look.
        if(c.args.again)c.lock('damage-rerolled');
        pub(c,'RANDOM_RESOLVED',{actorId:a,threat,displayFace:face==='blank'?'blank':face==='two'?'double-slash':'target',damage,...(!c.args.again&&damage>0&&moon&&skill(s,a,'flickering-shadow')?{undecided:true}:{})});
      },
      [name('execute')]:c=>{
        const s=c.state,a=c.binding.actorId,t=current(s,a),effect=c.args.effect,item=c.args.item,to=c.binding.input.targetId;
        // Heal was legal before payment/roll; Death may have reset it already.
        const valid=targets(s,a,effect,item);
        need(effect==='heal'||(Array.isArray(valid)?valid.some(x=>x.id===to):valid),'INVALID_DOTW_ACTION_TARGET');
        if(['move','regroup','regroup-any','ride'].includes(effect)){
          const p=organizer(s,a),r=env.boardRules.relocate(s.board,{pieceId:p.id,to});s.board=r.state;
          pub(c,effect==='move'?'PIECE_MOVED':'PIECE_RELOCATED',{pieceId:p.id,from:t,to,...(effect==='move'?{path:valid.find(x=>x.id===to).path}:{})});
          const camp=campAt(s,to);if(effect==='move'&&camp)gain(c,a,faction(s,camp.ownerId).item);
          if(effect==='move'&&s.board.cells[to].counters.pollution>0&&skill(s,a,'botanical-bloom')){counter(c,to,'pollution',0);support(c,a);}
        }else if(effect==='build'||effect==='build-near'){
          const at=effect==='build'?t:to,id='camp-'+a+'-'+(camps(s,a).length+1);s.board=env.boardRules.addPiece(s.board,{id,definitionId:'camp',ownerId:a,tileId:at,data:{}});
          pub(c,'PIECE_PLACED',{pieceId:id,definitionId:'camp',ownerId:a,tileId:at,label:'Trại'});
          if(moon)set(c,a,'critter',1);
          if(camps(s,a).length<maxCamps)set(c,a,'support',0);
        }else if(effect==='heal')set(c,a,'damage',0);
        else if(effect==='clear'){counter(c,t,'pollution',0);support(c,a);}
        else if(effect==='destroy'||effect==='destroy-near'){const at=effect==='destroy'?t:to;counter(c,at,'mech',mech(s,at)-1);support(c,a,skill(s,a,'scrap-salvager')?2:1);}
        else if(effect==='breach'){
          const marker=s.edgeMarkers.find(m=>m.id===to),after={...marker,data:{...marker.data,breachedBy:a}};s.edgeMarkers=env.edgeRules.upsert(s.edgeMarkers,after);
          const view=env.edgeRules.project([after],null,{presentMarker:m=>policy.presentMarker({...env,marker:m,state:copyJson(s),viewerId:null})})[0];
          pub(c,'EDGE_MARKER_CHANGED',{operation:'upsert',markerId:after.id,marker:view});support(c,a);
        }else if(effect==='gain')gain(c,a,faction(s,campAt(s,t).ownerId).item);
        else if(effect==='bread')set(c,a,'ap',s.accounts[a].ap+1);
        else if(effect==='rewild'){
          const factory=s.board.pieces.find(p=>p.definitionId==='factory'&&p.tileId===t),bag=s.identity.sharedZones['rewild-bag'],placed=s.identity.sharedZones['rewild-placed'],cardId=s.zones[bag][0],token=tokensById.get(s.identity.cards[cardId].definitionId);
          need(token,'INVALID_DOTW_REWILD_TOKEN');
          s.board=env.boardRules.removePiece(s.board,factory.id);
          pub(c,'PIECE_REMOVED',{pieceId:factory.id,tileId:t});
          const furnace=s.board.pieces.find(p=>p.definitionId==='furnace'&&p.tileId===t);
          if(furnace){s.board=env.boardRules.relocate(s.board,{pieceId:furnace.id,to:'core'}).state;pub(c,'PIECE_RELOCATED',{pieceId:furnace.id,from:t,to:'core'});}
          s.zones=env.getPrepared(s).cardRules.draw(s.zones,{from:bag,to:placed}).zones;
          const pieceId='rewild-'+cardId;s.board=env.boardRules.addPiece(s.board,{id:pieceId,definitionId:'rewild',ownerId:null,tileId:t,data:{cardId,item:token.data.item}});
          pub(c,'CARD_MOVED',{cardId,from:bag,to:placed,label:token.label});
          pub(c,'PIECE_PLACED',{pieceId,definitionId:'rewild',tileId:t,label:token.label,...(d.assetIds.includes('rewild')?{assetId:'rewild'}:{})});
          s.rng.values[rewardKey]=token.data.item;support(c,a);
        }else if(effect==='infiltrate'){
          const p=organizer(s,a);s.board=env.boardRules.relocate(s.board,{pieceId:p.id,to:'core'}).state;
          pub(c,'PIECE_RELOCATED',{pieceId:p.id,from:t,to:'core'});
          if(bindings.solo){
            // The faction leaves with its share of the hand; its active card keeps working.
            const zones=owner(s,a).zones,left=[...s.zones[zones.hand]];
            for(const cardId of left){s.zones=env.getPrepared(s).cardRules.move(s.zones,{from:zones.hand,to:zones.used,cardId}).zones;pub(c,'CARD_MOVED',{actorId:a,cardId,from:zones.hand,to:zones.used});}
          }
          const retired=env.phaseRules.retire(s.phase,a);s.phase=retired.cycle;pub(c,retired.event.kind,retired.event.payload);
          if(s.phase.retired.length===s.phase.order.length){
            counter(c,'core','mech',0);
            const furnace=s.board.pieces.find(p=>p.definitionId==='furnace');
            if(furnace){s.board=env.boardRules.removePiece(s.board,furnace.id);pub(c,'PIECE_REMOVED',{pieceId:furnace.id,tileId:furnace.tileId});}
            s.extra.dotwCompanyBoard.coreRestored=true;s.extra.dotwCompanyBoard.machineDirection=null;
            pub(c,'DOTW_CORE_RESTORED',{tileId:'core'});
            const ended=env.phaseRules.finish(s.phase,'all-in-core');s.phase=ended.cycle;c.lock('terminal');pub(c,ended.event.kind,ended.event.payload);
          }else if(!bindings.solo&&s.phase.order[0]===a){
            const idx=s.phase.order.findIndex(id=>!s.phase.retired.includes(id)),order=[...s.phase.order.slice(idx),...s.phase.order.slice(0,idx)];
            s.phase=env.phaseRules.reorder(s.phase,order);pub(c,'TURN_ORDER_CHANGED',{order});
          }
        }
      }
    };
    effects[name('rewild-receive')]=c=>gain(c,c.binding.actorId,c.state.rng.values[rewardKey]);
    return {...h,offers:{...h.offers,...offers},effects:{...h.effects,...effects},choices:{...h.choices,...(moon?{[name('reroll')]:({state,binding})=>({ownerId:binding.actorId,options:[{id:'reroll',label:'Tung lại'},{id:'keep',label:'Giữ kết quả: nhận '+state.rng.values[damageKey]+' sát thương'}]})}:{}),[name('rewild-reward')]:({state,binding})=>({ownerId:binding.actorId,options:[{id:'item',label:'Nhận '+companyItemLabel(state.rng.values[rewardKey])},{id:'draw',label:'Rút 1 Thủ vệ'}]})},predicates:{...h.predicates,...(moon?{[name('may-reroll')]:({state,binding})=>state.rng.values[damageKey]>0&&skill(state,binding.actorId,'flickering-shadow'),[name('reroll-chosen')]:({binding})=>binding.choice.option.id==='reroll'}:{}),[name('has-damage')]:({state})=>state.rng.values[damageKey]>0,[name('rewild-draw')]:({binding})=>binding.choice.option.id==='draw'}};
  }}};
}
