import {copyJson} from '../../engine/codec.js';
import {RuleError} from '../../rule-engine/index.js';
import {companyItemLabel} from './company-roster.js';

const name=id=>'dotw-critter-'+id;
const need=(ok,code)=>{if(!ok)throw new RuleError(code);};
const apply=handler=>({op:'apply',handler:name(handler)});
const pub=(c,kind,payload)=>c.emit({kind,audience:{type:'public'},payload});
const items=['item-maps','item-rockets','item-bread','item-potions'];
/** One critter per faction. The resource "critter" is 1 while it may be used. */
export const companyCritters=Object.freeze({coven:'Chuồn chuồn',order:'Ong mật',council:'Kiến',sect:'Bọ cánh cứng'});

/** The four Critter Moon tokens. Using one costs no action point and rolls no die: it is
 * allowed after the reveal, in any order with the reveal abilities, and in the own turn.
 * Building a camp makes it usable again; that happens where camps are built. */
export function bindCompanyCritters({definition,policy,bindings}){
  const d=copyJson(definition),programs=d.programs.programs;
  need(Object.hasOwn(d.resources,'critter')&&Object.hasOwn(programs,'company-machine-pollution-shift')&&!Object.keys(programs).some(k=>k.startsWith('dotw-critter-')),'DOTW_CRITTER_DOMAIN');
  const choose=(faction,provider,program,prompt,target,single='prompt')=>({op:'choose',provider:name(provider),program:program.startsWith('company-')?program:name(program),undo:'allow',single,empty:'reject',presentation:{target,prompt:'Linh trùng '+companyCritters[faction]+': '+prompt}});
  Object.assign(programs,{
    [name('use')]:[apply('used'),...Object.keys(companyCritters).map(f=>({op:'branch',predicate:name('is-'+f),then:name(f)}))],
    [name('coven')]:[choose('coven','pollution-from','coven-to','chọn ô có ô nhiễm cần dời.','tile')],
    [name('coven-to')]:[choose('coven','pollution-to','company-machine-pollution-shift','chọn ô liền kề để dời ô nhiễm đến. Ô đầy, có nhà máy hoặc là Lõi thì ô nhiễm lan tiếp cùng hướng.','tile')],
    [name('order')]:[choose('order','bee-player','order-to','chọn người chơi được dịch chuyển.','list')],
    [name('order-to')]:[choose('order','bee-tile','order-move','chọn ô liền kề không có cơ giáp để dịch chuyển đến.','tile')],
    [name('order-move')]:[apply('bee-move')],
    [name('council')]:[choose('council','ant-player','council-give','chọn người chơi được đổi vật phẩm.','list')],
    [name('council-give')]:[choose('council','ant-give','council-take','chọn vật phẩm đem đổi.','list')],
    [name('council-take')]:[choose('council','ant-take','council-swap','chọn vật phẩm nhận về.','list')],
    [name('council-swap')]:[apply('ant-swap')],
    [name('sect')]:[choose('sect','mech-from','sect-to','chọn ô có cơ giáp cần dời.','tile')],
    [name('sect-to')]:[choose('sect','mech-to','sect-move','chọn ô liền kề để dời 1 cơ giáp đến.','tile')],
    [name('sect-move')]:[apply('mech-move')]
  });
  d.actions.push({kind:'USE_CRITTER',label:'Dùng Linh trùng',description:'Dùng Linh trùng của phe mình. Không tốn điểm hành động, không tung xúc xắc.',target:'none',undo:'allow',offer:name('use'),program:name('use')});
  return {definition:d,bindings:{...bindings,revealActions:['USE_CRITTER']},policy:{...policy,handlers(env){
    const h=policy.handlers(env),group=(s,a)=>s.identity.assignments.find(x=>x.actorId===a).group;
    const location=(s,t)=>s.board.cells[t]!==undefined&&s.board.cells[t].terrainId!=='core',count=(s,t,id)=>s.board.cells[t].counters[id];
    const near=(s,t)=>env.topology.neighbors(t).map(e=>e.to).filter(x=>location(s,x)),label=id=>env.topology.tile(id).label;
    const leader=(s,a)=>s.board.pieces.find(p=>p.definitionId==='organizer'&&p.ownerId===a),person=(s,a)=>bindings.solo?d.content.collections.factions.find(f=>f.id===group(s,a)).label:env.members.find(m=>m.id===a).displayName;
    const players=s=>s.phase.order.filter(a=>!s.phase.retired?.includes(a)&&location(s,leader(s,a)?.tileId));
    const holding=(s,id)=>env.topology.tileIds.filter(t=>location(s,t)&&count(s,t,id)>0);
    const beeTiles=(s,a)=>near(s,leader(s,a).tileId).filter(t=>count(s,t,'mech')===0);
    const held=(s,a)=>items.filter(i=>s.accounts[a][i]===1),missing=(s,a)=>items.filter(i=>s.accounts[a][i]===0);
    const first={coven:s=>holding(s,'pollution'),sect:s=>holding(s,'mech'),order:s=>players(s).filter(a=>beeTiles(s,a).length>0),council:s=>players(s).filter(a=>held(s,a).length>0&&missing(s,a).length>0)};
    const tiles=(ids,data)=>ids.map(id=>({id,label:label(id),...(data?{data}:{})})),people=(s,ids)=>ids.map(id=>({id,label:person(s,id)})),goods=(ids,data)=>ids.map(id=>({id,label:companyItemLabel(id),data}));
    const picked=b=>b.choice.option,options=fn=>({state,binding})=>({ownerId:binding.actorId,options:fn(state,binding)});
    const choices={
      [name('pollution-from')]:options(s=>tiles(first.coven(s))),[name('mech-from')]:options(s=>tiles(first.sect(s))),
      [name('bee-player')]:options(s=>people(s,first.order(s))),[name('ant-player')]:options(s=>people(s,first.council(s))),
      [name('pollution-to')]:options((s,b)=>tiles(near(s,picked(b).id),{from:picked(b).id})),[name('mech-to')]:options((s,b)=>tiles(near(s,picked(b).id),{from:picked(b).id})),
      [name('bee-tile')]:options((s,b)=>tiles(beeTiles(s,picked(b).id),{actorId:picked(b).id})),
      [name('ant-give')]:options((s,b)=>goods(held(s,picked(b).id),{actorId:picked(b).id})),
      [name('ant-take')]:options((s,b)=>goods(missing(s,picked(b).data.actorId),{actorId:picked(b).data.actorId,give:picked(b).id}))
    };
    const effects={
      [name('used')]:c=>{const a=c.binding.actorId,critter=group(c.state,a);pub(c,'DOTW_CRITTER_USED',{actorId:a,critter,label:'Linh trùng '+companyCritters[critter]});},
      [name('bee-move')]:c=>{const s=c.state,{id:to,data}=picked(c.binding);need(players(s).includes(data.actorId)&&beeTiles(s,data.actorId).includes(to),'INVALID_DOTW_CRITTER_TARGET');const p=leader(s,data.actorId),r=env.boardRules.relocate(s.board,{pieceId:p.id,to});s.board=r.state;pub(c,'PIECE_RELOCATED',{pieceId:p.id,from:r.from,to});},
      [name('ant-swap')]:c=>{const s=c.state,{id:take,data:{actorId,give}}=picked(c.binding);need(held(s,actorId).includes(give)&&missing(s,actorId).includes(take),'INVALID_DOTW_CRITTER_TARGET');const r=env.resourceRules.set(s.accounts,[{actorId,resourceId:give,value:0},{actorId,resourceId:take,value:1}]);s.accounts=r.accounts;for(const change of r.changes)pub(c,'RESOURCE_CHANGED',{...change,exchanged:true});},
      [name('mech-move')]:c=>{const s=c.state,{id:to,data:{from}}=picked(c.binding);need(first.sect(s).includes(from)&&near(s,from).includes(to),'INVALID_DOTW_CRITTER_TARGET');
        for(const [t,step] of [[from,-1],[to,1]]){const before=count(s,t,'mech'),after=before+step;s.board=env.boardRules.setCounter(s.board,{tileId:t,counterId:'mech',value:after});pub(c,'CELL_COUNTER_CHANGED',{tileId:t,counterId:'mech',before,after,moved:true,actorId:c.binding.actorId,...(step>0?{from}:{})});}}
    };
    const offer=({state,actorId})=>({enabled:state.accounts[actorId].critter===1&&first[group(state,actorId)](state).length>0,costs:[{actorId,resourceId:'critter',amount:-1}],targets:[],randomness:'none'});
    return {...h,offers:{...h.offers,[name('use')]:offer},choices:{...h.choices,...choices},effects:{...h.effects,...effects},predicates:{...h.predicates,...Object.fromEntries(Object.keys(companyCritters).map(f=>[name('is-'+f),({state,binding})=>group(state,binding.actorId)===f]))}};
  }}};
}
