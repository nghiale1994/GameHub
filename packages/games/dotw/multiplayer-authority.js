import { canonicalJson,copyJson } from '../../engine/codec.js';
import { RuleError } from '../../rule-engine/index.js';
import { createDotwDigitalAuthority } from './digital-authority.js';
import { compileDotwSetupPlacement } from './setup-placement.js';
import { compileDotwRoster } from './roster-catalog.js';

const prefix='dotw-content-';
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const exact=(x,required,optional=[])=>obj(x)&&required.every(k=>Object.hasOwn(x,k))&&Object.keys(x).every(k=>required.includes(k)||optional.includes(k));
const distinct=a=>Array.isArray(a)&&new Set(a).size===a.length;
const need=(ok,code)=>{if(!ok)throw new RuleError(code);};
const call=program=>({op:'call',program});
const phase=(id,undoOnEnter)=>({id,undoOnEnter});
const reserved=x=>typeof x==='string'&&x.startsWith(prefix);

/** Composition root for the original, authored DOTW domain. The catalog is the
 * single source of card identity and reveal abilities, not a second switch on
 * actor, card instance, or UI text. Content, costs, board, terminal conditions,
 * exact difficulty setup and non-reveal abilities still belong to the author.
 */
export function createDotwMultiplayerAuthority({definition,policy,bindings}){
  const d=copyJson(definition),b=copyJson(bindings);
  need(d?.gameId==='dotw'&&d.content?.gameId==='dotw','INVALID_DOTW_GAME_ID');
  need(exact(b,['handZone','selectableCards','revealTrigger','automaticProgram'],['emptyHand','beforeSelectionProgram','afterRevealProgram','beforeActionProgram','passiveBindings','initialPlacement','roster','autoEndActions','revealAbilities','revealActions','solo'])&&id(b.handZone)&&distinct(b.selectableCards)&&b.selectableCards.length>0&&b.selectableCards.every(id)&&id(b.revealTrigger)&&Array.isArray(d.triggerIds)&&d.triggerIds.includes(b.revealTrigger)&&id(b.automaticProgram),'INVALID_DOTW_CONTENT_BINDINGS');
  // Solo keeps the same content; one person sees the hands of both factions as one.
  const solo=Object.hasOwn(b,'solo');need(!solo||b.solo===true&&b.emptyHand&&b.initialPlacement&&b.revealAbilities,'INVALID_DOTW_CONTENT_BINDINGS');
  const source=d.programs?.programs,cards=d.content?.collections?.cards;
  need(obj(source)&&Array.isArray(cards)&&cards.every(c=>obj(c)&&id(c.id)&&Array.isArray(c.abilities)&&c.abilities.every(a=>obj(a)))&&distinct(cards.map(c=>c.id))&&Array.isArray(d.setup?.profiles)&&d.setup.profiles.length>0,'INVALID_DOTW_CONTENT_BINDINGS');
  const byId=new Map(cards.map(c=>[c.id,c]));
  const selectable=new Set(b.selectableCards);
  need(b.selectableCards.every(c=>byId.has(c)),'UNKNOWN_DOTW_SELECTION_CARD');
  need([b.automaticProgram,...['beforeSelectionProgram','afterRevealProgram','beforeActionProgram'].filter(k=>Object.hasOwn(b,k)).map(k=>b[k])].every(p=>id(p)&&Object.hasOwn(source,p)),'UNKNOWN_DOTW_CONTENT_PROGRAM');
  need(!reserved(d.afterSetupProgram)&&Object.keys(source).every(p=>!reserved(p))&&Object.values(source).every(steps=>Array.isArray(steps)&&steps.every(s=>!reserved(s?.handler)&&[s?.program,s?.then,s?.else,...(Array.isArray(s?.programs)?s.programs:[])].every(p=>!reserved(p))))&&Array.isArray(d.actions)&&d.actions.every(a=>!reserved(a?.offer)&&!reserved(a?.program))&&Object.values(d.content.collections).every(entries=>Array.isArray(entries)&&entries.every(c=>Array.isArray(c?.abilities)&&c.abilities.every(a=>!reserved(a?.program)))),'RESERVED_DOTW_CONTENT_PROGRAM');
  need(exact(d.phases,['roundPhases','turnPhases','maxRounds'],['participation',...(solo?['singleTurnRounds']:[])])&&(!solo||d.phases.singleTurnRounds===true)&&canonicalJson(d.phases.roundPhases)===canonicalJson([phase('collect','lock'),phase('reveal','lock')])&&canonicalJson(d.phases.turnPhases)===canonicalJson([phase('act','allow'),phase('auto','lock')]),'INVALID_DOTW_MULTIPLAYER_PHASES');
  const roster=Object.hasOwn(b,'roster')?compileDotwRoster({definition:d,bindings:b}):null;
  // Keep the setup and retirement choices explicit in authored data. Do not
  // silently replace the author's phase or turn-order policy.
  const fallback=Object.hasOwn(b,'emptyHand')?b.emptyHand:null;
  if(Object.hasOwn(b,'emptyHand')){
    need(exact(fallback,['drawZone'],['refill'])&&id(fallback.drawZone)&&fallback.drawZone!==b.handZone,'INVALID_DOTW_HAND_FALLBACK');
    if(Object.hasOwn(fallback,'refill'))need(exact(fallback.refill,['zone','shuffle'])&&id(fallback.refill.zone)&&![b.handZone,fallback.drawZone].includes(fallback.refill.zone)&&typeof fallback.refill.shuffle==='boolean','INVALID_DOTW_HAND_FALLBACK');
  }
  for(const profile of d.setup.profiles){
    need(Array.isArray(profile.zones),'INVALID_DOTW_HAND_ZONE');
    const hand=profile.zones.find(z=>z.id===b.handZone);
    need(hand?.visibility===(solo?'public':'owner'),'INVALID_DOTW_HAND_ZONE');
    if(fallback){
      const draw=profile.zones.find(z=>z.id===fallback.drawZone),refill=profile.zones.find(z=>z.id===fallback.refill?.zone);
      // Count is visible, order is not. Refilling from a hidden existence zone
      // would leak that zone's contents through a public animation.
      need(draw?.visibility==='count'&&(!fallback.refill||['public','count','owner'].includes(refill?.visibility)),'INVALID_DOTW_HAND_FALLBACK_ZONE');
      need([hand,draw,...(refill?[refill]:[])].every(z=>Array.isArray(z.cards)&&z.cards.every(c=>selectable.has(c.definitionId))),'INVALID_DOTW_HAND_FALLBACK_CARD');
    }
  }
  const revealPrograms=new Map(),generated={...(roster?.programs??{})};
  if(roster?.setupProgram)d.afterSetupProgram=roster.setupProgram;
  // Each selected card remains one live-order job. Multiple reveal abilities
  // execute inside that job in catalog order, retaining choices/terminal guard.
  for(const [i,cardId] of [...selectable].sort().entries()){
    const c=byId.get(cardId);
    need(typeof c.label==='string'&&c.label.length>0&&c.label.length<=200&&(!Object.hasOwn(c,'description')||typeof c.description==='string'&&c.description.length<=1600),'INVALID_DOTW_SELECTION_CARD_VIEW');
    const abilities=c.abilities.filter(a=>a.trigger===b.revealTrigger);
    need(abilities.every(a=>id(a.program)&&Object.hasOwn(source,a.program)),'UNKNOWN_DOTW_CONTENT_PROGRAM');
    if(abilities.length){const p=prefix+'reveal-'+i;generated[p]=abilities.map(a=>call(a.program));revealPrograms.set(cardId,p);}
  }
  // Optional reveal abilities, by card. The card's own reveal program then only sets it up.
  const optional=Object.hasOwn(b,'revealAbilities')?b.revealAbilities:null;
  need(optional===null||obj(optional)&&Object.keys(optional).length>0&&Object.entries(optional).every(([cardId,a])=>selectable.has(cardId)&&exact(a,['use','skip','predicate','args','label','lock'])&&typeof a.lock==='boolean'&&[a.use,a.skip].every(p=>id(p)&&Object.hasOwn(source,p))&&id(a.predicate)&&obj(a.args)&&typeof a.label==='string'&&a.label.length>0),'INVALID_DOTW_REVEAL_ABILITIES');
  const fallbackProgram=prefix+'before-selection',fallbackActor=prefix+'fallback-actor',fallbackHandler=prefix+'draw-empty-hand',fallbackList=prefix+'hand-actors';
  if(fallback){
    // In solo the deck only supplies a card once the player picks that source.
    generated[fallbackProgram]=[...(b.beforeSelectionProgram?[call(b.beforeSelectionProgram)]:[]),...(solo?[]:[{op:'each',list:fallbackList,program:fallbackActor}])];
    generated[fallbackActor]=[{op:'apply',handler:fallbackHandler}];
  }
  need(!Object.hasOwn(d.setup,'deferCompletion'),'RESERVED_DOTW_SETUP_COMPLETION');
  const placement=Object.hasOwn(b,'initialPlacement')?compileDotwSetupPlacement({definition:d,placement:b.initialPlacement,policy,...(solo?{solo:{handZone:b.handZone,drawZone:b.emptyHand.drawZone,count:3}}:{})}):null;
  if(placement){d.setup.deferCompletion=true;d.afterSetupProgram=placement.root;Object.assign(generated,placement.programs);d.actions.push(...placement.actions);}
  else if(roster?.deferCompletion)d.setup.deferCompletion=true;
  d.programs.programs={...source,...generated};
  const assignment=(state,actorId)=>state.identity?.assignments.find(a=>a.actorId===actorId);
  const ownCard=(state,actorId,cardId)=>{const instance=state.identity?.cards[cardId];need(instance?.ownerId===actorId&&selectable.has(instance.definitionId),'INVALID_DOTW_SELECTION_CARD');return byId.get(instance.definitionId);};
  const cardOptions=({state,actorId})=>{
    const hand=assignment(state,actorId)?.zones[b.handZone];
    need(Array.isArray(state.zones?.[hand]),'INVALID_DOTW_HAND_ZONE');
    return state.zones[hand].filter(cardId=>state.identity.cards[cardId]?.ownerId===actorId&&selectable.has(state.identity.cards[cardId].definitionId));
  };
  need(obj(policy)&&typeof policy.handlers==='function'&&['digitalCardOptions','digitalCardLabel','digitalCardPublicView','digitalRevealProgram','digitalRevealAbility'].every(k=>!Object.hasOwn(policy,k)),'DOTW_CONTENT_POLICY_COLLISION');
  const addRoster=ctx=>{const base=policy.projectExtra(ctx);if(!roster)return base;need(obj(base)&&!Object.hasOwn(base,roster.key),'DOTW_ROSTER_PROJECTION_COLLISION');return {...base,[roster.key]:roster.project()};};
  const wrapped={...policy,
    ...(roster?{optionLabel:roster.optionLabel,projectExtra:addRoster}:{}),
    ...(placement?{
      initialExtra(env){const base=policy.initialExtra(env);need(obj(base)&&!Object.hasOwn(base,placement.key),'DOTW_PLACEMENT_PROJECTION_COLLISION');return {...base,[placement.key]:placement.initial()};},
      validateExtra(ctx){const {[placement.key]:status,...extra}=ctx.state.extra;return placement.valid(status,ctx.state,ctx.actors)&&policy.validateExtra({...ctx,state:{...ctx.state,extra}})===true;},
      projectExtra(ctx){const {[placement.key]:status,...extra}=ctx.state.extra,base=addRoster({...ctx,state:{...ctx.state,extra}});need(obj(base)&&!Object.hasOwn(base,placement.key),'DOTW_PLACEMENT_PROJECTION_COLLISION');return {...base,[placement.key]:placement.pending(status)&&ctx.state.phase?.kind!=='ended'?placement.project(ctx.state,ctx):null};}
    }:{}),
    digitalCardOptions:cardOptions,
    ...(solo?{digitalDeckTop:({state,actorId})=>{const zones=assignment(state,actorId).zones;return [fallback.drawZone,...(fallback.refill?[fallback.refill.zone]:[])].some(z=>state.zones[zones[z]].length>0)?'deck-top-'+state.identity.assignments.findIndex(a=>a.actorId===actorId):null;}}:{}),
    digitalCardLabel:({state,actorId,cardId})=>ownCard(state,actorId,cardId).label,
    digitalCardPublicView:({state,actorId,cardId})=>{const c=ownCard(state,actorId,cardId);return {id:cardId,label:c.label,...(Object.hasOwn(c,'description')?{description:c.description}:{}),...(Object.hasOwn(c,'assetId')?{assetId:c.assetId}:{}),...(roster?.flagAssetId(c.id)?{flagAssetId:roster.flagAssetId(c.id)}:{}),...(roster?.habitatAssetId(c.id)?{habitatAssetId:roster.habitatAssetId(c.id)}:{})};},
    ...(optional?{digitalRevealAbility:({state,actorId,cardId})=>copyJson(optional[policy.digitalBorrowedCard?.({state,actorId})??ownCard(state,actorId,cardId).id]??null)}:{}),
    digitalRevealProgram:({state,actorId,cardId})=>revealPrograms.get(ownCard(state,actorId,cardId).id)??null,
    handlers(env){
      const h=policy.handlers(env);
      need(obj(h)&&Object.values(h).every(group=>obj(group)&&Object.keys(group).every(k=>!reserved(k))),'DOTW_CONTENT_HANDLER_COLLISION');
      const setup=placement?.handlers(env)??{},rosterHandlers=roster?.handlers()??{},combined={...h,...(roster?{triggers:{...h.triggers,...rosterHandlers.triggers},effects:{...h.effects,...rosterHandlers.effects}}:{}),...(placement?{lists:{...h.lists,...setup.lists},choices:{...h.choices,...setup.choices},offers:{...h.offers,...setup.offers},effects:{...h.effects,...rosterHandlers.effects,...setup.effects}}:{})};
      if(!fallback)return combined;
      return {...combined,lists:{...combined.lists,[fallbackList]:({state})=>state.phase.order.filter(actorId=>!state.phase.retired?.includes(actorId))},effects:{...combined.effects,[fallbackHandler]:({state,binding,emit,sample})=>{
        const rules=env.getPrepared(state).cardRules,actorId=solo?state.phase.order[0]:binding.iteration.value;
        if(state.phase.retired?.includes(actorId))return;
          const a=assignment(state,actorId),hand=a.zones[b.handZone],draw=a.zones[fallback.drawZone];
          // A nonempty hand never consults or exposes the top of its deck.
          if(state.zones[hand].length)return;
          if(!state.zones[draw].length&&fallback.refill){
            const refill=a.zones[fallback.refill.zone];
            if(state.zones[refill].length){
              need(state.zones[refill].every(c=>state.identity.cards[c]?.ownerId===actorId&&selectable.has(state.identity.cards[c].definitionId)),'INVALID_DOTW_HAND_FALLBACK_CARD');
              state.zones=rules.refill(state.zones,{from:refill,to:draw});
              if(fallback.refill.shuffle)state.zones=rules.shuffle(state.zones,{zone:draw,slotPrefix:'hand-refill-'+env.actors.indexOf(actorId),sample});
              emit({kind:'DIGITAL_HAND_REFILLED',audience:{type:'public'},payload:{actorId,count:state.zones[draw].length}});
            }
          }
          // Never invent a card or a loss condition. Authored before-selection
          // may end the game or retire a seat if its deck really is exhausted.
          need(state.zones[draw].length>0,'DOTW_HAND_EXHAUSTED');
          const cardId=state.zones[draw][0];ownCard(state,actorId,cardId);
          state.zones=rules.draw(state.zones,{from:draw,to:hand}).zones;
          emit({kind:'DIGITAL_HAND_FALLBACK',audience:{type:'public'},payload:{actorId,count:1}});
      }}};
    }
  };
  return createDotwDigitalAuthority({definition:d,policy:wrapped,flow:{collectPhase:'collect',revealPhase:'reveal',actionPhase:'act',automaticPhase:'auto',revealPrograms:[...revealPrograms.values()],automaticProgram:b.automaticProgram,...(optional?{openReveal:{use:[...new Set(Object.values(optional).map(a=>a.use))],skip:[...new Set(Object.values(optional).map(a=>a.skip))]}}:{}),...(placement?.simultaneous?{parallelSetup:true}:{}),...(fallback?{beforeSelectionProgram:fallbackProgram}:b.beforeSelectionProgram?{beforeSelectionProgram:b.beforeSelectionProgram}:{}),...(b.afterRevealProgram?{afterRevealProgram:b.afterRevealProgram}:{}),...(b.beforeActionProgram?{beforeActionProgram:b.beforeActionProgram}:{}),...(Object.hasOwn(b,'passiveBindings')?{passiveBindings:b.passiveBindings}:{}),...(Object.hasOwn(b,'autoEndActions')?{autoEndActions:b.autoEndActions}:{}),...(Object.hasOwn(b,'revealActions')?{revealActions:b.revealActions}:{}),...(solo?{solo:{drawProgram:fallbackActor}}:{})}});
}
