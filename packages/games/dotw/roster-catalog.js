import { copyJson } from '../../engine/codec.js';
import { RuleError } from '../../rule-engine/index.js';

const key='dotwRoster';
const prefix='dotw-content-roster-';
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,required,optional=[])=>obj(x)&&required.every(k=>Object.hasOwn(x,k))&&Object.keys(x).every(k=>required.includes(k)||optional.includes(k));
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const unique=a=>Array.isArray(a)&&new Set(a).size===a.length;
const need=(ok,code)=>{if(!ok)throw new RuleError(code);};
const call=program=>({op:'call',program});

/** DOTW authored roster: each faction has a shared pool and each leader its
 * explicit additions. Profiles carry board/resource setup only, not a second
 * copy of card counts. No commercial faction, leader, card or deck recipe.
 */
export function compileDotwRoster({definition:d,bindings:b}){
  const r=b.roster,collections=d.content.collections;
  const factions=collections.factions,leaders=collections.leaders,cards=collections.cards;
  need(exact(r,['deckZone'],['setupTrigger'])&&id(r.deckZone)&&r.deckZone!==b.handZone&&Array.isArray(factions)&&factions.length>0&&factions.length<=64&&Array.isArray(leaders)&&leaders.length>0&&leaders.length<=512&&Array.isArray(cards)&&unique(factions.map(x=>x?.id))&&unique(leaders.map(x=>x?.id)),'INVALID_DOTW_ROSTER');
  if(Object.hasOwn(r,'setupTrigger'))need(id(r.setupTrigger)&&d.triggerIds.includes(r.setupTrigger)&&r.setupTrigger!==b.revealTrigger,'INVALID_DOTW_ROSTER_TRIGGER');
  if(b.emptyHand)need(b.emptyHand.drawZone===r.deckZone,'DOTW_ROSTER_DRAW_ZONE_MISMATCH');
  const selected=new Set(b.selectableCards),byCard=new Map(cards.map(c=>[c.id,c])),byFaction=new Map(factions.map(f=>[f.id,f])),byLeader=new Map(leaders.map(l=>[l.id,l]));
  const used=new Set(),recipes=new Map(),publicFactions=[],publicLeaders=[],programs={},jobsByLeader=new Map();
  // Faction/leader abilities support explicitly declared setup trigger only at
  // this binding. Other lifetimes must be authored/connected separately.
  const checkEntry=e=>need(obj(e)&&id(e.id)&&typeof e.label==='string'&&e.label.length>=1&&e.label.length<=100&&(!Object.hasOwn(e,'description')||typeof e.description==='string'&&e.description.length<=1600)&&(!Object.hasOwn(e,'assetId')||d.assetIds.includes(e.assetId))&&Array.isArray(e.abilities)&&unique(e.abilities.map(a=>a?.id))&&e.abilities.every(a=>id(a.id)&&r.setupTrigger!==undefined&&a.trigger===r.setupTrigger&&Object.hasOwn(d.programs.programs,a.program)),'INVALID_DOTW_ROSTER_ENTRY');
  const habitatAssetId=cardId=>{const a=byCard.get(cardId)?.data?.habitatAssetId;if(a===undefined)return undefined;need(id(a)&&d.assetIds.includes(a),'UNKNOWN_HABITAT_ASSET');return a;};
  const summary=e=>({id:e.id,label:e.label,...(Object.hasOwn(e,'description')?{description:e.description}:{}),...(Object.hasOwn(e,'assetId')?{assetId:e.assetId}:{})});
  function pool(list,factionId){
    need(Array.isArray(list)&&unique(list.map(x=>x?.definitionId))&&list.every(x=>exact(x,['definitionId','count'])&&id(x.definitionId)&&Number.isSafeInteger(x.count)&&x.count>=1&&x.count<=4096&&selected.has(x.definitionId)&&byCard.get(x.definitionId)?.data?.factionId===factionId),'INVALID_DOTW_ROSTER_DECK');
    return list;
  }
  for(const f of factions){checkEntry(f);need(obj(f.data)&&Array.isArray(f.data.baseDeck),'INVALID_DOTW_FACTION');pool(f.data.baseDeck,f.id);publicFactions.push(summary(f));}
  for(const cardId of selected){const c=byCard.get(cardId);need(c&&id(c.data?.factionId)&&byFaction.has(c.data.factionId),'INVALID_DOTW_DEFENDER_FACTION');}
  for(const [i,l] of leaders.entries()){
    checkEntry(l);need(obj(l.data)&&id(l.data.factionId)&&byFaction.has(l.data.factionId)&&Array.isArray(l.data.deck),'INVALID_DOTW_LEADER');
    const f=byFaction.get(l.data.factionId),counts=new Map();need((f.label+' / '+l.label).length<=200,'INVALID_DOTW_ROSTER_LABEL');
    for(const {definitionId,count} of [...pool(f.data.baseDeck,f.id),...pool(l.data.deck,f.id)]){counts.set(definitionId,(counts.get(definitionId)??0)+count);used.add(definitionId);}
    const deck=[...counts].map(([definitionId,count])=>({definitionId,count})),total=deck.reduce((n,c)=>n+c.count,0);
    need(total>=1&&total<=4096,'INVALID_DOTW_ROSTER_DECK');
    recipes.set(l.id,deck);
    const preview=deck.map(({definitionId,count})=>{
      const c=byCard.get(definitionId),data=c.data??{},cardFace=typeof data.abilityLabel==='string'&&typeof data.abilityDescription==='string'&&typeof data.group==='string'&&Number.isSafeInteger(data.ap)?{ap:data.ap,group:data.group,abilityId:data.abilityId,abilityLabel:data.abilityLabel,abilityDescription:data.abilityDescription,activation:data.activation,...(data.artCardId?{artCardId:data.artCardId}:{})}:undefined;
      return {...summary(c),count,...(habitatAssetId(definitionId)?{habitatAssetId:habitatAssetId(definitionId)}:{}),...(cardFace?{cardFace}:{})};
    });
    publicLeaders.push({...summary(l),...(l.data.edition?{edition:l.data.edition}:{}),factionId:f.id,deckCount:total,deck:preview});
    const setupAbilities=[...f.abilities,...l.abilities];
    if(setupAbilities.length){const program=prefix+'leader-'+i;programs[program]=setupAbilities.map(a=>call(a.program));jobsByLeader.set(l.id,program);}
  }
  need(factions.every(f=>leaders.some(l=>l.data.factionId===f.id))&&[...selected].every(c=>used.has(c)),'UNUSED_DOTW_ROSTER_CONTENT');
  need(d.setup.profiles.length===leaders.length&&unique(d.setup.profiles.map(p=>p?.optionId)),'INVALID_DOTW_ROSTER_PROFILES');
  for(const p of d.setup.profiles){
    const l=byLeader.get(p.optionId);
    need(l&&p.group===l.data.factionId&&Array.isArray(p.zones)&&p.zones.every(z=>Array.isArray(z.cards)),'INVALID_DOTW_ROSTER_PROFILE');
    const deck=p.zones.find(z=>z.id===r.deckZone);
    // Author supplies exact visibility, shuffle and setup deals. Every own
    // selectable instance originates in this one derived deck, never duplicates
    // in a manually filled hand, discard or other starting zone.
    need(deck?.visibility==='count'&&deck.cards.length===0&&p.zones.every(z=>z.cards.every(c=>!selected.has(c.definitionId))),'DOTW_ROSTER_DUPLICATE_DECK_SOURCE');
    deck.cards=copyJson(recipes.get(l.id));
  }
  // No shared machine/other deck contains a selectable defender definition.
  need(Array.isArray(d.setup.shared?.zones)&&d.setup.shared.zones.every(z=>Array.isArray(z.cards)&&z.cards.every(c=>!selected.has(c.definitionId))),'DOTW_ROSTER_SHARED_DEFENDER');
  let setupProgram=null;
  const provider=prefix+'setup-jobs',complete=prefix+'complete';
  const deferCompletion=jobsByLeader.size>0&&!Object.hasOwn(b,'initialPlacement');
  if(jobsByLeader.size){
    setupProgram=prefix+'setup';
    programs[setupProgram]=[...(d.afterSetupProgram?[call(d.afterSetupProgram)]:[]),{op:'trigger',provider,programs:[...jobsByLeader.values()],order:'snapshot',missing:'reject',visibility:'public'},...(deferCompletion?[{op:'apply',handler:complete}]:[])];
  }
  const projection={factions:publicFactions,leaders:publicLeaders};
  const factionOf=cardId=>byFaction.get(byCard.get(cardId)?.data?.factionId);
  return Object.freeze({key,programs,setupProgram,deferCompletion,
    optionLabel(optionId){const l=byLeader.get(optionId);need(l,'UNKNOWN_DOTW_LEADER');return byFaction.get(l.data.factionId).label+' / '+l.label;},
    project:()=>copyJson(projection),
    flagAssetId:cardId=>factionOf(cardId)?.assetId,habitatAssetId,
    handlers:()=>jobsByLeader.size?{triggers:{[provider]:({state})=>state.phase.order.flatMap(actorId=>{const a=state.identity.assignments.find(x=>x.actorId===actorId),program=jobsByLeader.get(a?.optionId);return program?[{key:'roster-setup:'+actorId,actorId,program,data:{leaderId:a.optionId,factionId:a.group}}]:[];})},...(deferCompletion?{effects:{[complete]:({state,emit})=>{
      emit({kind:'SETUP_COMPLETED',audience:{type:'public'},payload:{order:state.phase.order,participants:state.identity.assignments.map(({actorId,optionId,group})=>({actorId,optionId,group}))}});
      const {round,phaseId,active,turnNumber}=state.phase;emit({kind:'PHASE_ENTERED',audience:{type:'public'},payload:{round,phaseId,actorId:active,turnNumber}});
    }}}:{})}:{},
  });
}
