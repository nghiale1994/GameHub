import standard from './content/defender-catalog-v1.json' with {type:'json'};
import critterMoon from './content/critter-moon-catalog-v1.json' with {type:'json'};
import {copyJson} from '../../engine/codec.js';
import {RuleError} from '../../rule-engine/index.js';
import {resolveEffectArgs} from '../../rule-engine/domain-effects.js';

const prefix='dotw-company-', name=x=>prefix+x;
const reveal=name('reveal');
const apply=(handler,args={})=>({op:'apply',handler,args});
const call=program=>({op:'call',program});
const pub=(emit,kind,payload)=>emit({kind,audience:{type:'public'},payload});
const need=(ok,code)=>{if(!ok)throw new RuleError(code);};
const habitats={R:{label:'Rừng',assetId:'habitat-forest-maple-r6'},N:{label:'Núi',assetId:'habitat-mountain'},DB:{label:'Đồng bằng',assetId:'habitat-plains-rice-r6'},DL:{label:'Đầm lầy',assetId:'habitat-wetland'}};
const items={'item-maps':'Bản đồ','item-rockets':'Tên lửa','item-bread':'Bánh mì','item-potions':'Thuốc'};
export const companyItemLabel=id=>{if(!Object.hasOwn(items,id))throw new RuleError('INVALID_DOTW_ITEM');return items[id];};
const baseResources={ap:{min:0,max:10000},damage:{min:0,max:3},support:{min:0,max:6},...Object.fromEntries(Object.keys(items).map(k=>[k,{min:0,max:1}]))};
// Every edition keeps the same four factions. Critter Moon adds leaders and their cards to
// the standard catalog; the standard catalog itself never changes with it.
const catalogs={standard,'critter-moon':{...standard,
  factions:standard.factions.map(f=>({...f,leaders:[...f.leaders,...critterMoon.leaders.filter(l=>l.factionId===f.id).map(({id,label,assetId})=>({id,label,assetId,edition:'critter-moon'}))]})),
  cards:[...standard.cards,...critterMoon.cards]}};
const catalogFor=edition=>{if(!Object.hasOwn(catalogs,edition))throw new RuleError('UNKNOWN_DOTW_EDITION');return catalogs[edition];};
const factionIds=new Map(standard.factions.map(f=>[f.id,f]));
const byCard=new Map(catalogs['critter-moon'].cards.map(c=>[c.id,c]));
const activeActors=s=>s.phase.order.filter(a=>!s.phase.retired?.includes(a));
const assignment=(s,id)=>s.identity.assignments.find(a=>a.actorId===id);
const factionItem=(s,id)=>factionIds.get(assignment(s,id).group).item;
const owner=c=>c.binding.actorId;
const selected=c=>c.binding.choice.option.id;
const zone=(id,visibility,shuffle=false)=>({id,visibility,shuffle,cards:[]});
const recipe=cards=>cards.map(c=>({definitionId:c.id,count:1}));

// These effects execute through the actual roster/controller, not UI text.
export const companyRevealAbilities=Object.freeze(['comrade','give-item','gain-items','pyromancy','almanac-printing','kitchen-duty','storehouse','apothecary']);
export const companyBoardRevealAbilities=Object.freeze(['tempered-by-flames','write-manifesto','mech-meltdown','ballistic-breach','mining-blast','tunnels','sharp-shooter','ambush','friendly-fungi','witch-s-whirlpool']);
const queryAbilities=Object.freeze(['fire-scroll','travelling-library','hack-attack','punch-card-reader','supply-lines','feint','field-hospital','smuggler-s-hideout','evasion']);
// Critter Moon adds its own abilities of the same three kinds.
const moonRevealAbilities=Object.freeze(['break-bread','fireworks-festival','harvest-festival','mystic-mending','strange-reflection']);
export const moonBoardRevealAbilities=Object.freeze(['mushroom-trip','solitude','rain-of-rust','defend-the-commune','controlled-burn','crop-rotation','gather','tree-friends','tidings-from-afar','sweet-treats','repair-study']);
const moonQueryAbilities=Object.freeze(['canopy-cover','scrap-salvager','botanical-bloom','flickering-shadow','meal-delivery','rocket-ride','high-ground','remote-assembly']);
const rosterReveals=Object.freeze([...companyRevealAbilities,...moonRevealAbilities]),boardReveals=Object.freeze([...companyBoardRevealAbilities,...moonBoardRevealAbilities]),ongoing=Object.freeze([...queryAbilities,...moonQueryAbilities]);
// Critter Moon abilities whose effect is not in the engine yet. Such a card still deals and
// gives its action points; its edition must stay unavailable until this list is empty.
export const companyPendingAbilities=Object.freeze([]);
// The board domain answers whether its own reveal abilities have a target.
export const companyRevealTargetPredicate='dotw-board-ability-reveal-has-target';
// Player-facing reason when a reveal ability is passed over without a question.
const noTargetReasons=Object.freeze({'strange-reflection':'không có Thủ vệ đang hoạt động nào của người chơi khác.','mystic-mending':'không có người chơi nào đang bị thương.','mushroom-trip':'không có ô liền kề hợp lệ.',solitude:'không có ô trống hợp lệ.','rain-of-rust':'không có cơ giáp trên bàn.','defend-the-commune':'không có cơ giáp ở ô có trại.','controlled-burn':'không có ô nhiễm ở ô Rừng.','crop-rotation':'không có ô nhiễm ở ô Đồng bằng.',gather:'không nhận thêm được, vì đã có vật phẩm của địa hình đang đứng.','tree-friends':'thủ lĩnh không đứng ở ô Rừng, hoặc ủng hộ và sinh lực đã đầy.','tidings-from-afar':'thủ lĩnh không đứng ở rìa bản đồ.','repair-study':'không có tường nào đã đục lỗ.','give-item':'không còn người chơi khác để nhận vật phẩm.','kitchen-duty':'không còn lá Thủ vệ nào để đưa vào Đã dùng.','mech-meltdown':'không có ô nào có từ 2 cơ giáp.','ballistic-breach':'không còn tường chưa đục hoặc đã hết dấu đục lỗ.','mining-blast':'không có cơ giáp ở ô Núi.',tunnels:'thủ lĩnh không đứng ở ô Núi.','sharp-shooter':'không có cơ giáp ở ô liền kề.',ambush:'không có cơ giáp ở ô của thủ lĩnh.','witch-s-whirlpool':'không có cơ giáp ở ô Đầm lầy.','write-manifesto':'thủ lĩnh không đứng ở trại, hoặc ủng hộ đã đầy.','friendly-fungi':'thủ lĩnh không đứng ở ô Đầm lầy, hoặc ủng hộ đã đầy.'});
/** One person plays both factions, so wording about players is about factions. */
export const dotwSoloText=text=>text.replace(/người chơi|người(?= (?:nhận|hồi))/g,'phe');
export const companyAbilityQuery=id=>name('active-'+id);
/** The ongoing ability that lets this player ignore ranged damage right now, or null. */
export function companyRangedShield({state,actorId,resolve}){
  const has=id=>resolve({query:companyAbilityQuery(id),state,base:false,context:{actorId}}).value;
  if(has('evasion'))return 'evasion';
  const at=()=>state.board.pieces.find(p=>p.definitionId==='organizer'&&p.ownerId===actorId)?.tileId;
  return has('canopy-cover')&&state.board.cells[at()]?.terrainId==='R'?'canopy-cover':null;
}
/** Combat modifier helpers use the actual active instance query source.
 * Direct damage never enters these functions. No dice are consumed for Evasion. */
export function companyNeedsDamageRoll({state,actorId,threat,resolve}){
  need(['none','melee','ranged'].includes(threat)&&typeof resolve==='function','INVALID_DOTW_THREAT');
  if(threat==='none')return false;
  return threat!=='ranged'||companyRangedShield({state,actorId,resolve})===null;
}
export function companyRolledDamage({state,actorId,damage,resolve}){
  need(Number.isSafeInteger(damage)&&damage>=0&&damage<=2&&typeof resolve==='function','INVALID_DOTW_ROLL_DAMAGE');
  return damage===2&&resolve({query:companyAbilityQuery('field-hospital'),state,base:false,context:{actorId}}).value?0:damage;
}
export const companyDrawUpToInstruction=(count)=>apply(name('draw-up-to'),{count});
export const companyDamageInstruction=({actorId={$ref:'binding.actorId'},amount=1}={})=>apply(name('damage'),{actorId,amount});
export function companyRosterData(edition='standard'){return copyJson(catalogFor(edition));}
export function companyRosterStatus(edition='standard'){const catalog=catalogFor(edition);return {cards:catalog.cards.length,abilities:new Set(catalog.cards.map(c=>c.abilityId)).size,
  ...(edition==='standard'?{executableReveal:[...companyRevealAbilities],boardRevealRequired:[...companyBoardRevealAbilities],ongoingQueries:[...queryAbilities]}:{executableReveal:[...rosterReveals],boardRevealRequired:[...boardReveals],ongoingQueries:[...ongoing]}),pending:companyPendingAbilities.filter(id=>catalog.cards.some(c=>c.abilityId===id))};}

function validateCatalog(catalog,{leaders,abilities}){
  const byCard=new Map(catalog.cards.map(c=>[c.id,c])),pairs=c=>c.pairId+'/'+c.abilityId;
  need(catalog.schemaVersion===1&&catalog.cards.length===24+24*leaders&&byCard.size===catalog.cards.length&&catalog.factions.length===4,'INVALID_COMPANY_ROSTER');
  const known=new Set([...companyRevealAbilities,...companyBoardRevealAbilities,...queryAbilities,...(abilities>27?[...moonRevealAbilities,...moonBoardRevealAbilities,...moonQueryAbilities,...companyPendingAbilities]:[])]);
  need(known.size===abilities&&catalog.cards.every(c=>known.has(c.abilityId)&&Number.isSafeInteger(c.ap)&&c.ap>=1&&c.ap<=5&&factionIds.has(c.factionId)&&['R','N','DB','DL'].includes(c.habitat)),'INVALID_COMPANY_ROSTER');
  for(const f of catalog.factions){
    need(f.leaders.length===leaders&&catalog.cards.filter(c=>c.factionId===f.id).length===6+6*leaders,'INVALID_COMPANY_ROSTER');
    for(const group of ['core',...f.leaders.map(l=>l.id)]){
      const pool=catalog.cards.filter(c=>c.factionId===f.id&&c.group===group);
      need(pool.length===6&&pool.filter(c=>c.habitat===f.terrain).length===3&&new Set(pool.map(c=>c.pairId)).size===3&&new Set(pool.map(pairs)).size===3&&new Set(pool.filter(c=>c.habitat!==f.terrain).map(c=>c.habitat)).size===3,'INVALID_COMPANY_ROSTER_RECIPE');
    }
  }
}
validateCatalog(standard,{leaders:2,abilities:27});
validateCatalog(catalogs['critter-moon'],{leaders:4,abilities:51});

/** Assemble the company's supplied catalog, not a substitute roster.
 * A board domain must explicitly provide all remaining reveal programs.
 * Ongoing query gates are supplied here; camp/turn/peek/item behavior must
 * be wired at its real event/action call sites before release registration. */
export function bindCompanyDotwRoster({definition,policy,bindings,piecesForLeader,boardRevealPrograms,extraBalancesForLeader,machineDeckSequence,edition='standard'}){
  const catalog=catalogFor(edition);
  const d=copyJson(definition),b=copyJson(bindings);
  need(d.gameId==='dotw'&&d.content.gameId==='dotw'&&typeof piecesForLeader==='function'&&typeof policy.handlers==='function'&&typeof b.automaticProgram==='string','INVALID_COMPANY_ROSTER_DOMAIN');
  need(Object.keys(b).every(k=>['automaticProgram','beforeSelectionProgram','afterRevealProgram','beforeActionProgram','initialPlacement','solo'].includes(k)),'INVALID_COMPANY_ROSTER_BINDINGS');
  // Solo: one person holds the cards of both factions as one hand, and a faction's active
  // card stays until that faction plays a new one.
  const solo=b.solo===true;
  const source=d.programs.programs,peekKey='dotwCompanyPeek',reflectKey='dotwReflection';
  const machineLane=machineDeckSequence===undefined?null:d.deckSequences?.find(x=>x.id===machineDeckSequence);
  need(machineDeckSequence===undefined||machineLane,'DOTW_MACHINE_SEQUENCE_REQUIRED');
  const machineCardView=(state,cardId)=>{const instance=state.identity.cards[cardId],card=d.content.collections.cards.find(c=>c.id===instance?.definitionId);need(card&&machineLane.cardDefinitions.includes(card.id),'INVALID_DOTW_MACHINE_PEEK');return {id:cardId,definitionId:card.id,label:card.label,...(card.description?{description:card.description}:{}),...(card.assetId?{assetId:card.assetId}:{})};};
  const moon=edition==='critter-moon',rosterUsed=moon?rosterReveals:companyRevealAbilities,boardUsed=moon?boardReveals:companyBoardRevealAbilities;
  need(boardRevealPrograms&&Object.keys(boardRevealPrograms).length===boardUsed.length&&boardUsed.every(id=>typeof boardRevealPrograms[id]==='string'&&Object.hasOwn(source,boardRevealPrograms[id])&&source[boardRevealPrograms[id]].length>0),'DOTW_BOARD_REVEAL_PROGRAMS_REQUIRED');
  need(!Object.keys(source).some(k=>k.startsWith(prefix))&&!d.triggerIds.some(k=>k.startsWith(prefix))&&['factions','leaders'].every(k=>(d.content.collections[k]??[]).length===0),'COMPANY_ROSTER_COLLISION');
  const resources=edition==='critter-moon'?{...baseResources,critter:{min:0,max:1}}:baseResources;
  for(const [id,rule] of Object.entries(resources))if(Object.hasOwn(d.resources,id))need(d.resources[id].min===rule.min&&(d.resources[id].max===rule.max||id==='ap'&&d.resources[id].max===5),'DOTW_RESOURCE_SPEC_MISMATCH');
  d.resources={...d.resources,...copyJson(resources)};
  const extras=Object.keys(d.resources).filter(k=>!Object.hasOwn(resources,k));
  need(!extras.length||typeof extraBalancesForLeader==='function','DOTW_EXTRA_BALANCES_REQUIRED');
  const profiles=[],factions=[],leaders=[],cards=[],programs={},passiveBindings=[],revealAbilities={};
  const asset=id=>d.assetIds.includes(id)?{assetId:id}:{};
  const pool=(factionId,group)=>catalog.cards.filter(c=>c.factionId===factionId&&c.group===group);
  for(const f of catalog.factions){
    factions.push({id:f.id,label:f.label,...asset(f.assetId),abilities:[],data:{terrain:f.terrain,item:f.item,baseDeck:recipe(pool(f.id,'core'))}});
    for(const l of f.leaders){
      leaders.push({id:l.id,label:l.label,...asset(({burren:'portrait-boar',skarwen:'portrait-squirrel',guszper:'portrait-bear',urzai:'portrait-lizard',neztor:'portrait-fox',thexulia:'portrait-owl',zyrinn:'portrait-egret',aylitza:'portrait-turtle'})[l.id]??l.assetId),abilities:[],data:{factionId:f.id,...(l.edition?{edition:l.edition}:{}),deck:recipe(pool(f.id,l.id))}});
      const extra=extras.length?copyJson(extraBalancesForLeader({factionId:f.id,leaderId:l.id})):{};
      need(extra&&Object.keys(extra).length===extras.length&&extras.every(k=>Object.hasOwn(extra,k)),'DOTW_EXTRA_BALANCES_REQUIRED');
      profiles.push({optionId:l.id,group:f.id,balances:{...extra,...Object.fromEntries(Object.keys(resources).map(k=>[k,0]))},pieces:copyJson(piecesForLeader({factionId:f.id,leaderId:l.id})),
        zones:[zone('deck','count',true),zone('hand',solo?'public':'owner'),zone('active','public'),zone('used','count')],deals:solo?[]:[{from:'deck',to:'hand',count:3}]});
    }
  }
  need(!d.setup.shared.zones.some(z=>z.id==='burial'),'DOTW_BURIAL_ZONE_COLLISION');
  d.setup.shared.zones.push(zone('burial','public'));
  const choice=(id,provider,prompt)=>({op:'choose',provider:name(provider),program:name(id),undo:'allow',single:'auto',empty:'skip',presentation:{target:'list',prompt}});
  for(const id of rosterUsed){
    const core=name('ability-'+id);
    if(id==='give-item')programs[core]=[choice('give-result','give-target','Chọn người nhận vật phẩm')];
    else if(id==='gain-items')programs[core]=[apply(name('gain-owner-item')),choice('gain-result','other-item','Chọn một vật phẩm khác')];
    else if(id==='comrade')programs[core]=[apply(name('comrade'))];
    else if(id==='kitchen-duty')programs[core]=[choice('kitchen-result','kitchen-target','Chọn Thủ vệ đưa vào Đã dùng')];
    else if(id==='pyromancy')programs[core]=[companyDamageInstruction()];
    else if(id==='storehouse')programs[core]=[apply(name('gain-items'),{items:['item-rockets','item-maps','item-potions']})];
    else if(id==='mystic-mending')programs[core]=[choice('mend-result','mend-target','Chọn người hồi 1 sinh lực')];
    else if(id==='strange-reflection')programs[core]=[choice('reflect-result','reflect-target','Chọn Thủ vệ để mượn kỹ năng và điểm hành động')];
    else if(id==='harvest-festival')programs[core]=[apply(name('draw-all'))];
    else programs[core]=[apply(name('gain-all'),{item:{'almanac-printing':'item-maps',apothecary:'item-potions','break-bread':'item-bread','fireworks-festival':'item-rockets'}[id]})];
  }
  if(moon){programs[name('mend-result')]=[apply(name('mend'))];programs[name('reflect-result')]=[apply(name('reflect')),{op:'branch',predicate:name('reflect-mandatory'),then:name('ability-pyromancy')}];}
  programs[name('give-result')]=[apply(name('give'))];
  programs[name('gain-result')]=[apply(name('gain-chosen'))];
  programs[name('kitchen-result')]=[apply(name('kitchen'))];
  for(const id of [...rosterUsed,...boardUsed]){
    if(id==='pyromancy')continue;
    programs[name('unusable-'+id)]=[apply(name('reveal-skipped'),{abilityId:id})];
  }
  const queries=[...(d.ruleQueries?.queries??[])],modifiers=[...(d.ruleQueries?.modifiers??[])];
  for(const id of ongoing){
    const query=companyAbilityQuery(id),modifier=name('modifier-'+id);
    need(!queries.some(q=>q.id===query)&&!modifiers.some(m=>m.id===modifier),'COMPANY_QUERY_COLLISION');
    queries.push({id:query,type:'boolean',layers:[{id:'active',operations:['or']}],groups:[]});
    modifiers.push({id:modifier,query,layer:'active',priority:0,operation:'or',value:true});
  }
  d.ruleQueries={schemaVersion:1,queries,modifiers};
  for(const c of catalog.cards){
    const program=name(c.id),steps=[apply('resource-set',{values:[{actorId:{$ref:'binding.actorId'},resourceId:'ap',value:c.ap}]})];
    if(companyPendingAbilities.includes(c.abilityId)){/* action points only, see companyPendingAbilities */}
    else if(c.activation==='MANDATORY_REVEAL'){
      need(c.abilityId==='pyromancy','UNKNOWN_MANDATORY_REVEAL');steps.push(call(name('ability-'+c.abilityId)));
    }else if(c.activation==='OPTIONAL_REVEAL'){
      // Its owner resolves it during the reveal, in whatever order the table agrees on. With
      // nothing to act on it is never asked: the phase passes it over and says why.
      revealAbilities[c.id]={use:rosterUsed.includes(c.abilityId)?name('ability-'+c.abilityId):boardRevealPrograms[c.abilityId],skip:name('unusable-'+c.abilityId),predicate:name('has-target'),args:{abilityId:c.abilityId},label:c.abilityLabel,lock:['comrade','harvest-festival'].includes(c.abilityId)};
    }
    else {
      need(ongoing.includes(c.abilityId),'UNKNOWN_COMPANY_ONGOING');
      passiveBindings.push({id:name(c.id),cardDefinitionId:c.id,modifierIds:[name('modifier-'+c.abilityId)],scope:'owner',liveZones:['active'],label:c.abilityLabel+': '+c.description});
    }
    programs[program]=steps;
    cards.push({id:c.id,label:c.label,description:c.ap+' AP | '+habitats[c.habitat].label+' | '+c.abilityLabel+' — '+c.description,abilities:[{id:'reveal',trigger:reveal,program}],data:{factionId:c.factionId,habitat:c.habitat,...(d.assetIds.includes(habitats[c.habitat].assetId)?{habitatAssetId:habitats[c.habitat].assetId}:{}),ap:c.ap,group:c.group,abilityId:c.abilityId,abilityLabel:c.abilityLabel,abilityDescription:c.description,activation:c.activation,...(c.artCardId?{artCardId:c.artCardId}:{}),habitatSource:c.habitatSource,titleSource:c.titleSource}});
  }
  const ids=cards.map(c=>c.id);
  need(!d.content.collections.cards.some(c=>byCard.has(c.id)),'COMPANY_CARD_COLLISION');
  d.content.collections={...d.content.collections,factions,leaders,cards:[...d.content.collections.cards,...cards]};
  d.setup.profiles=profiles;d.triggerIds.push(reveal);
  programs[name('round-open')]=[...(solo?[]:[apply(name('expire-active'))]),...(b.beforeSelectionProgram?[call(b.beforeSelectionProgram)]:[])];
  programs[name('activate')]=[...(solo?[apply(name('expire-active'))]:[]),apply(name('activate-cards')),...(b.afterRevealProgram?[call(b.afterRevealProgram)]:[])];
  programs[name('before-action')]=[apply(name('peek-machine')),...(b.beforeActionProgram?[call(b.beforeActionProgram)]:[])];
  programs[name('automatic')]=[{op:'branch',predicate:name('draw-machine'),then:b.automaticProgram}];
  d.programs.programs={...source,...programs};
  const oldQueries=policy.ruleQueries??{sources:()=>[]};
  // Strange Reflection: which card a player uses as their own this round, or null.
  const reflection=s=>s.extra[reflectKey]??null,reflectValid=(s,r)=>r===null||Object.keys(r).sort().join(',')==='actorId,cardId,definitionId,fromActorId'&&r.actorId!==r.fromActorId&&s.identity?.cards[r.cardId]?.ownerId===r.actorId&&byCard.has(r.definitionId);
  const wrapped={...policy,ruleQueries:oldQueries,
    ...(moon?{digitalBorrowedCard:({state,actorId})=>{const r=reflection(state);return r?.actorId===actorId?r.definitionId:null;}}:{}),
    initialExtra(env){const base=policy.initialExtra(env);need(!Object.hasOwn(base,peekKey),'DOTW_PEEK_COLLISION');return {...base,[peekKey]:null,...(moon?{[reflectKey]:null}:{})};},
    validateExtra(ctx){const {[peekKey]:peek,[reflectKey]:reflect,...extra}=ctx.state.extra;return (moon?reflectValid(ctx.state,reflect):reflect===undefined)&&(peek===null||typeof peek==='string'&&ctx.state.identity?.cards[peek]!==undefined&&machineLane?.cardDefinitions.includes(ctx.state.identity.cards[peek].definitionId))&&policy.validateExtra({...ctx,state:{...ctx.state,extra}})===true;},
    projectExtra(ctx){const {state}=ctx,{[peekKey]:peek,[reflectKey]:reflect,...extra}=state.extra,base=policy.projectExtra({...ctx,state:{...state,extra}});const top=machineLane&&state.identity?state.zones[state.identity.sharedZones[machineLane.source]][0]:null;return {...base,...(moon?{[reflectKey]:copyJson(reflect)}:{}),nextMachineCard:peek&&peek===top&&state.phase.kind!=='ended'?machineCardView(state,peek):null};},
    handlers(env){
    const h=policy.handlers(env),rules=s=>env.getPrepared(s).cardRules;
    need(Object.values(h).every(g=>Object.keys(g).every(k=>!k.startsWith(prefix))),'COMPANY_ROSTER_HANDLER_COLLISION');
    // A step taken back and done in another order may draw from other candidates. The same
    // candidates keep their result; different ones are a different draw, never a conflict.
    const keyed=c=>(slot,candidates)=>{let h=2166136261;for(const ch of JSON.stringify(candidates))h=Math.imul(h^ch.charCodeAt(0),16777619)>>>0;return c.sample(slot+'-'+h.toString(36),candidates);};
    const z=(s,a)=>assignment(s,a).zones;
    // In solo there are no two people to name, only two factions.
    const person=(s,a)=>solo?factionIds.get(assignment(s,a).group).label:env.members.find(m=>m.id===a).displayName;
    const ownCard=(s,a,id)=>{need(s.identity.cards[id]?.ownerId===a&&byCard.has(s.identity.cards[id].definitionId),'DOTW_WRONG_DEFENDER_OWNER');return byCard.get(s.identity.cards[id].definitionId);};
    function set(c,a,r,value){
      const result=env.resourceRules.set(c.state.accounts,[{actorId:a,resourceId:r,value}]);c.state.accounts=result.accounts;
      if(result.changes[0].before!==result.changes[0].after)pub(c.emit,'RESOURCE_CHANGED',result.changes[0]);
    }
    function gain(c,a,item){need(Object.hasOwn(items,item),'INVALID_DOTW_ITEM');set(c,a,item,1);}
    // While the table organizes, a card drawn or picked at random is new information for
    // everyone, so that step can no longer be taken back.
    const reveals=c=>{if(c.state.phase?.phaseId==='reveal')c.lock('organize-card-revealed');};
    function refill(c,a){
      const s=c.state,zone=z(s,a);
      if(s.zones[zone.deck].length||!s.zones[zone.used].length)return;
      for(const card of s.zones[zone.used])ownCard(s,a,card);
      s.zones=rules(s).refill(s.zones,{from:zone.used,to:zone.deck});
      s.zones=rules(s).shuffle(s.zones,{zone:zone.deck,slotPrefix:'company-refill-'+s.rng.ordinal++,sample:keyed(c)});
      pub(c.emit,'DIGITAL_HAND_REFILLED',{actorId:a,count:s.zones[zone.deck].length});
    }
    function draw(c,a,to){
      const s=c.state,zone=z(s,a);refill(c,a);
      need(s.zones[zone.deck].length>0,'DOTW_DEFENDER_SOURCE_EXHAUSTED');
      reveals(c);const cardId=s.zones[zone.deck][0];ownCard(s,a,cardId);
      s.zones=rules(s).draw(s.zones,{from:zone.deck,to}).zones;return cardId;
    }
    function damage(c,a,amount){
      const s=c.state;
      need(activeActors(s).includes(a)&&Number.isSafeInteger(amount)&&amount>=1&&amount<=3,'INVALID_DOTW_DAMAGE');
      const total=s.accounts[a].damage+amount;
      if(total<=3){set(c,a,'damage',total);return;}
      const burial=s.identity.sharedZones.burial;
      // The solo hand is shared: any card in it may be the one that falls.
      const both=solo?s.phase.order.flatMap(b=>s.zones[z(s,b).hand].map(id=>({b,id}))):null;
      const drawn=both?.length>1?keyed(c)('company-fallen-'+s.rng.ordinal++,both.map(x=>x.id).sort()):both?.[0]?.id,fallen=both?.find(x=>x.id===drawn);
      const from=fallen?.b??a,zone=z(s,from),hand=s.zones[zone.hand],count=solo?both.length:hand.length;
      let cardId;
      if(count){
        for(const card of hand)ownCard(s,from,card);
        const result=solo?{zones:rules(s).move(s.zones,{from:zone.hand,to:burial,cardId:fallen.id}).zones,cardId:fallen.id}:count===1?rules(s).move(s.zones,{from:zone.hand,to:burial,cardId:hand[0]}):rules(s).chooseRandom(s.zones,{from:zone.hand,to:burial,slot:'company-fallen-'+s.rng.ordinal++,sample:keyed(c)});
        cardId=result.cardId;reveals(c);
        pub(c.emit,'CARD_RANDOM_SELECTED',{actorId:a,count,method:count===1?'only':'random',displaySource:'hand'});
        s.zones=result.zones;
      }else cardId=draw(c,a,burial);
      const card=ownCard(s,from,cardId);
      pub(c.emit,'CARD_MOVED',{actorId:from,cardId,from:count?zone.hand:zone.deck,to:burial,displayDestination:'fallen',label:card.label,habitat:card.habitat});
      set(c,a,'damage',0);
      if(s.zones[burial].filter(id=>byCard.get(s.identity.cards[id].definitionId).habitat===card.habitat).length>=2){
        const result=env.phaseRules.finish(s.phase,'two-fallen-same-habitat');s.phase=result.cycle;c.lock('terminal');pub(c.emit,result.event.kind,result.event.payload);
      }
    }
    const activeCard=(s,a)=>byCard.get(s.identity.cards[s.zones[z(s,a).active][0]]?.definitionId)??null;
    const lendable=(s,a)=>activeActors(s).filter(b=>b!==a&&activeCard(s,b)!==null&&activeCard(s,b).abilityId!=='strange-reflection');
    const hurt=s=>activeActors(s).filter(a=>s.accounts[a].damage>0);
    const effect={
      [name('peek-machine')]:c=>{
        const s=c.state;s.extra[peekKey]=null;
        const reader=s.phase.order.some(actorId=>env.resolveRuleQuery({query:companyAbilityQuery('punch-card-reader'),state:s,base:false,context:{actorId}}).value);
        if(!reader)return;
        need(machineLane,'DOTW_MACHINE_SEQUENCE_REQUIRED');
        const source=s.identity.sharedZones[machineLane.source],discard=s.identity.sharedZones[machineLane.discard];
        need(!s.zones[s.identity.sharedZones[machineLane.active]].length,'DOTW_MACHINE_STILL_RESOLVING');
        if(!s.zones[source].length&&s.zones[discard].length&&machineLane.refill!=='none'){
          s.zones=rules(s).refill(s.zones,{from:discard,to:source});
          if(machineLane.refill==='shuffle')s.zones=rules(s).shuffle(s.zones,{zone:source,slotPrefix:'company-machine-peek-'+s.rng.ordinal++,sample:c.sample});
          pub(c.emit,'DECK_REFILLED',{sequenceId:machineLane.id,count:s.zones[source].length,shuffled:machineLane.refill==='shuffle'});
        }
        if(!s.zones[source].length){need(machineLane.empty==='skip','DOTW_MACHINE_DECK_EXHAUSTED');return;}
        const cardId=s.zones[source][0];s.extra[peekKey]=cardId;c.lock('machine-card-revealed');
        pub(c.emit,'MACHINE_CARD_PEEKED',{actorId:s.phase.active,card:machineCardView(s,cardId)});
      },
      [name('activate-cards')]:c=>{const s=c.state;for(const {actorId,selected} of s.extra.dotwDigitalFlow.selection.participants){ownCard(s,actorId,selected);const zone=z(s,actorId);s.zones=rules(s).move(s.zones,{from:zone.hand,to:zone.active,cardId:selected}).zones;pub(c.emit,'CARD_MOVED',{actorId,cardId:selected,from:zone.hand,to:zone.active});}},
      [name('expire-active')]:c=>{const s=c.state,turning=solo?s.extra.dotwDigitalFlow.selection.participants.map(p=>p.actorId):s.phase.order;if(moon&&(!solo||turning.includes(s.extra[reflectKey]?.actorId)))s.extra[reflectKey]=null;if(solo)for(const a of s.phase.order)if(!turning.includes(a))set(c,a,'ap',0);for(const a of turning){const zone=z(s,a);for(const cardId of [...s.zones[zone.active]]){s.zones=rules(s).move(s.zones,{from:zone.active,to:zone.used,cardId}).zones;pub(c.emit,'CARD_MOVED',{actorId:a,cardId,from:zone.active,to:zone.used});}}},
      [name('gain-owner-item')]:c=>gain(c,owner(c),factionItem(c.state,owner(c))),
      [name('gain-items')]:c=>{for(const item of c.args.items)gain(c,owner(c),item);},
      [name('gain-all')]:c=>{for(const a of activeActors(c.state))gain(c,a,c.args.item);},
      [name('draw-all')]:c=>{const s=c.state,all=activeActors(s),i=all.indexOf(owner(c));for(const a of [...all.slice(i),...all.slice(0,i)]){const zone=z(s,a);if(!s.zones[zone.deck].length&&!s.zones[zone.used].length)continue;draw(c,a,zone.hand);pub(c.emit,'ROSTER_HAND_DRAWN',{actorId:a,count:1});}},
      [name('mend')]:c=>{const a=selected(c);need(hurt(c.state).includes(a),'INVALID_DOTW_MENDING_TARGET');set(c,a,'damage',c.state.accounts[a].damage-1);},
      [name('reflect')]:c=>{
        const s=c.state,a=owner(c),from=selected(c);need(lendable(s,a).includes(from),'INVALID_DOTW_REFLECTION');
        const card=activeCard(s,from),row={actorId:a,fromActorId:from,cardId:s.zones[z(s,a).active][0],definitionId:card.id};
        s.extra[reflectKey]=row;pub(c.emit,'DOTW_ABILITY_BORROWED',{...row,label:card.abilityLabel});set(c,a,'ap',card.ap);
        // A borrowed reveal ability is one more undecided ability of the borrower.
        if(Object.hasOwn(revealAbilities,card.id))s.extra.dotwDigitalFlow.pending.push(a);
      },
      [name('gain-chosen')]:c=>{need(selected(c)!==factionItem(c.state,owner(c)),'INVALID_DOTW_ITEM');gain(c,owner(c),selected(c));},
      [name('give')]:c=>{const a=owner(c),target=selected(c);need(target!==a&&activeActors(c.state).includes(target),'INVALID_DOTW_TEAMMATE');gain(c,target,factionItem(c.state,a));},
      [name('reveal-skipped')]:c=>pub(c.emit,'DOTW_REVEAL_SKIPPED',{actorId:owner(c),abilityId:c.args.abilityId,label:catalog.cards.find(x=>x.abilityId===c.args.abilityId).abilityLabel,reason:solo?dotwSoloText(noTargetReasons[c.args.abilityId]):noTargetReasons[c.args.abilityId]}),
      [name('comrade')]:c=>{const s=c.state,a=owner(c);draw(c,a,z(s,a).hand);pub(c.emit,'ROSTER_HAND_DRAWN',{actorId:a,count:1});if(solo)return;const order=s.phase.order,index=order.indexOf(a),next=[...order.slice(index),...order.slice(0,index)];if(index!==0){s.phase=env.phaseRules.reorder(s.phase,next);pub(c.emit,'TURN_ORDER_CHANGED',{order:next});}},
      [name('kitchen')]:c=>{const s=c.state,a=owner(c),zone=z(s,a),id=selected(c);if(id==='top'){need(!s.zones[zone.hand].length,'DOTW_KITCHEN_HAND_NOT_EMPTY');draw(c,a,zone.used);}else{ownCard(s,a,id);s.zones=rules(s).move(s.zones,{from:zone.hand,to:zone.used,cardId:id}).zones;}pub(c.emit,'CARD_MOVED',{actorId:a,from:id==='top'?zone.deck:zone.hand,to:zone.used,count:1});gain(c,a,'item-bread');},
      [name('draw-up-to')]:c=>{const s=c.state,a=owner(c),zone=z(s,a),count=c.args.count;need(Number.isSafeInteger(count)&&count>=0&&count<=12,'INVALID_DOTW_DRAW_COUNT');let drawn=0;while(drawn<count&&(s.zones[zone.deck].length||s.zones[zone.used].length)){draw(c,a,zone.hand);drawn++;}if(drawn)pub(c.emit,'ROSTER_HAND_DRAWN',{actorId:a,count:drawn});},
      [name('damage')]:c=>{const a=resolveEffectArgs(c.args,{binding:c.binding,memory:c.state.rng.values});damage(c,a.actorId,a.amount);}
    };
    const choices={
      [name('give-target')]:({state,binding})=>({ownerId:binding.actorId,options:activeActors(state).filter(a=>a!==binding.actorId).map(a=>({id:a,label:person(state,a)}))}),
      [name('reflect-target')]:({state,binding})=>({ownerId:binding.actorId,options:lendable(state,binding.actorId).map(a=>{const c=activeCard(state,a);return {id:a,label:c.abilityLabel+' · '+c.ap+' điểm hành động'};})}),
      [name('mend-target')]:({state,binding})=>({ownerId:binding.actorId,options:hurt(state).map(a=>({id:a,label:person(state,a)}))}),
      [name('other-item')]:({state,binding})=>({ownerId:binding.actorId,options:Object.entries(items).filter(([id])=>id!==factionItem(state,binding.actorId)).map(([id,label])=>({id,label}))}),
      [name('kitchen-target')]:({state,binding})=>{const a=binding.actorId,zone=z(state,a);return {ownerId:a,options:state.zones[zone.hand].length?state.zones[zone.hand].map(id=>({id,label:ownCard(state,a,id).label})):state.zones[zone.deck].length||state.zones[zone.used].length?[{id:'top',label:'Lá đầu bộ bài'}]:[]};}
    };
    return {...h,effects:{...h.effects,...effect},choices:{...h.choices,...choices},predicates:{...h.predicates,
      [name('has-target')]:x=>{
        const id=x.args.abilityId,a=x.binding.actorId;
        if(boardUsed.includes(id))return h.predicates?.[companyRevealTargetPredicate]?.(x)??true;
        if(id==='strange-reflection')return lendable(x.state,a).length>0;
        if(id==='mystic-mending')return hurt(x.state).length>0;
        if(id==='give-item')return activeActors(x.state).some(b=>b!==a);
        if(id==='kitchen-duty')return ['hand','deck','used'].some(k=>x.state.zones[z(x.state,a)[k]].length>0);
        return true;
      },
      [name('reflect-mandatory')]:({state})=>byCard.get(reflection(state)?.definitionId)?.activation==='MANDATORY_REVEAL',
      [name('draw-machine')]:({state,binding})=>!env.resolveRuleQuery({query:companyAbilityQuery('hack-attack'),state,base:false,context:{actorId:binding.actorId}}).value}};
  }};
  return {definition:d,policy:wrapped,bindings:{...b,handZone:'hand',selectableCards:ids,revealTrigger:reveal,roster:{deckZone:'deck'},
    emptyHand:{drawZone:'deck',refill:{zone:'used',shuffle:true}},beforeSelectionProgram:name('round-open'),afterRevealProgram:name('activate'),beforeActionProgram:name('before-action'),automaticProgram:name('automatic'),passiveBindings,revealAbilities}};
}
