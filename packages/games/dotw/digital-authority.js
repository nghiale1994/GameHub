import { copyJson } from '../../engine/codec.js';
import { createSealedSelection,validateSelection,selectionReady,submitSealedSelection,revealSealedSelection,selectionView,FlowError } from '../../game-flow/selection.js';
import { createGameAssembly,RuleError } from '../../rule-engine/index.js';
import { compileDotwPassiveSources,passiveTriggerProvider } from './passive-sources.js';

const key='dotwDigitalFlow',prefix='dotw-flow-';
const fail=code=>{throw new RuleError(code);};
const need=(ok,code)=>{if(!ok)fail(code);};
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const unique=a=>Array.isArray(a)&&new Set(a).size===a.length;
const apply=(handler,args)=>({op:'apply',handler,...(args?{args}:{})});
const call=program=>({op:'call',program});
const branch=(predicate,then)=>({op:'branch',predicate,then});
const action=(kind,label,description,target,program)=>({kind,label,description,target,undo:'lock',offer:program,program});
const event=(emit,kind,payload,audience={type:'public'})=>emit({kind,audience,payload});

/** User-defined DIGITAL orchestration. The caller supplies independently
 * authored game content, effects, setup, and conditions. No board, deck,
 * faction, card, machine, or terminal rules are embedded in this module.
 *
 * The program interpreter owns the only execution/choice queue.
 * Phase boundaries can be advanced only through the injected programs.
 */
export function createDotwDigitalAuthority({definition,policy,flow}){
  const d=copyJson(definition),f=copyJson(flow);
  need(object(f)&&['collectPhase','revealPhase','actionPhase','automaticPhase'].every(k=>id(f[k]))&&unique([f.collectPhase,f.revealPhase,f.actionPhase,f.automaticPhase])&&Array.isArray(f.revealPrograms)&&unique(f.revealPrograms)&&f.revealPrograms.every(id)&&id(f.automaticProgram),'INVALID_DIGITAL_FLOW');
  const allowedKeys=['collectPhase','revealPhase','actionPhase','automaticPhase','revealPrograms','automaticProgram','beforeSelectionProgram','afterRevealProgram','beforeActionProgram','passiveBindings','autoEndActions','parallelSetup','openReveal','revealActions','solo'];
  need(Object.keys(f).every(k=>allowedKeys.includes(k)),'INVALID_DIGITAL_FLOW');
  const round=d.phases?.roundPhases,turn=d.phases?.turnPhases,source=d.programs?.programs;
  need(Array.isArray(round)&&round.length===2&&round[0].id===f.collectPhase&&round[1].id===f.revealPhase&&round.every(p=>p.undoOnEnter==='lock')&&Array.isArray(turn)&&turn.length===2&&turn[0].id===f.actionPhase&&turn[1].id===f.automaticPhase&&turn[1].undoOnEnter==='lock','INVALID_DIGITAL_PHASES');
  need(object(source)&&[...f.revealPrograms,f.automaticProgram,...['beforeSelectionProgram','afterRevealProgram','beforeActionProgram'].filter(k=>Object.hasOwn(f,k)).map(k=>f[k])].every(p=>id(p)&&Object.hasOwn(source,p)),'UNKNOWN_DIGITAL_PROGRAM');
  need(Object.keys(source).every(p=>!p.startsWith(prefix))&&Object.values(source).every(steps=>Array.isArray(steps)&&steps.every(s=>s?.handler!=='phase-advance'&&!String(s?.handler??'').startsWith(prefix)&&[s?.program,s?.then,s?.else,...(Array.isArray(s?.programs)?s.programs:[])].every(ref=>!String(ref??'').startsWith(prefix))))&&Array.isArray(d.actions)&&d.actions.every(a=>!['SELECT_CARD','END_ACTIONS'].includes(a.kind)&&!String(a.offer).startsWith(prefix)&&!String(a.program).startsWith(prefix))&&(!Object.hasOwn(d,'afterSetupProgram')||id(d.afterSetupProgram)&&Object.hasOwn(source,d.afterSetupProgram))&&Object.values(d.content?.collections??{}).every(entries=>Array.isArray(entries)&&entries.every(entry=>Array.isArray(entry?.abilities)&&entry.abilities.every(a=>!String(a?.program??'').startsWith(prefix)))),'RESERVED_DIGITAL_FLOW');
  need(!Object.hasOwn(d,'actionQuotes')||Array.isArray(d.actionQuotes)&&d.actionQuotes.every(q=>d.actions.some(a=>a.kind===q?.kind)),'RESERVED_DIGITAL_FLOW');
  need(object(policy)&&['digitalCardOptions','digitalCardLabel','digitalCardPublicView','digitalRevealProgram','digitalCanEndActions','initialExtra','validateExtra','projectExtra','present','handlers','authorizeAction','allowUndo'].every(k=>typeof policy[k]==='function'),'MISSING_DIGITAL_POLICY');
  need(!Object.hasOwn(policy,'observeEffect')||typeof policy.observeEffect==='function','INVALID_EFFECT_OBSERVER');
  need(!Object.hasOwn(f,'autoEndActions')||unique(f.autoEndActions)&&f.autoEndActions.length>0&&d.phases.participation===true&&f.autoEndActions.every(k=>d.actions.some(a=>a.kind===k)),'INVALID_DIGITAL_AUTO_END_ACTIONS');
  // Solo: one person plays every actor from one shared hand. A round is a single turn: the
  // chosen card decides which actor takes it, and the other actor's active card stays.
  const solo=f.solo??null;
  need(solo===null||object(solo)&&Object.keys(solo).join(',')==='drawProgram'&&id(solo.drawProgram)&&Object.hasOwn(source,solo.drawProgram)&&d.phases.singleTurnRounds===true&&f.parallelSetup===true&&Object.hasOwn(f,'openReveal')&&typeof policy.digitalDeckTop==='function','INVALID_DIGITAL_SOLO');
  // Open reveal: every player may resolve or decline their own optional reveal
  // ability in any order; the phase closes itself once nothing is left to decide.
  const openReveal=Object.hasOwn(f,'openReveal')?f.openReveal:null;
  need(openReveal===null||object(openReveal)&&Object.keys(openReveal).sort().join(',')==='skip,use'&&[openReveal.use,openReveal.skip].every(l=>unique(l)&&l.length>0&&l.every(p=>id(p)&&Object.hasOwn(source,p)))&&typeof policy?.digitalRevealAbility==='function'&&d.actions.every(a=>!['USE_REVEAL','SKIP_REVEAL','SKIP_REVEAL_ACTIONS'].includes(a.kind)),'INVALID_DIGITAL_OPEN_REVEAL');
  // Actions of the turn that a player may also take while the table organizes. The phase stays
  // open for a player who can still take one, until that player takes it or passes; the turns
  // then begin by themselves.
  const revealKinds=Object.hasOwn(f,'revealActions')?f.revealActions:[];
  need(!revealKinds.length&&!Object.hasOwn(f,'revealActions')||openReveal!==null&&unique(revealKinds)&&revealKinds.every(k=>d.actions.some(a=>a.kind===k)),'INVALID_DIGITAL_REVEAL_ACTIONS');
  const passives=Object.hasOwn(f,'passiveBindings')?compileDotwPassiveSources({definition:d,bindings:f.passiveBindings,flowKey:key,baseQueries:policy.ruleQueries,borrowedCard:policy.digitalBorrowedCard??null,persistent:solo!==null}):null;
  const name=n=>prefix+n,select=name('select'),finish=name('end-actions'),open=name('open'),reveal=name('reveal'),afterAuto=name('after-auto'),start=name('start'),noop=name('noop');
  const flowPrograms={
    [start]:[...(d.afterSetupProgram?[call(d.afterSetupProgram)]:[]),...(f.parallelSetup?[]:[call(open)])],
    [open]:[...(f.beforeSelectionProgram?[call(f.beforeSelectionProgram)]:[]),apply(name('open-selection'))],
    [select]:[...(solo?[apply(name('take-seat')),call(solo.drawProgram)]:[]),apply(name('submit')),branch(name('ready'),reveal)],
    [reveal]:[apply(name('reveal-selection')),apply('phase-advance',{expectedPhase:f.collectPhase}),...(f.afterRevealProgram?[call(f.afterRevealProgram)]:[]),{op:'trigger',provider:name('reveal-jobs'),programs:[...f.revealPrograms,noop],order:'live',missing:'skip',visibility:'public'},branch(name('in-reveal'),openReveal?name('settle-reveal'):name('finish-reveal'))],
    [name('finish-reveal')]:[apply('phase-advance',{expectedPhase:f.revealPhase}),...(f.beforeActionProgram?[branch(name('in-action'),f.beforeActionProgram)]:[])],
    [finish]:[apply('phase-advance',{expectedPhase:f.actionPhase}),call(f.automaticProgram),branch(name('in-auto'),afterAuto)],
    [afterAuto]:[{op:'lock',reason:'automatic-turn-complete'},apply('phase-advance',{expectedPhase:f.automaticPhase}),branch(name('in-collect'),open),...(f.beforeActionProgram?[branch(name('in-action'),f.beforeActionProgram)]:[])],
    [noop]:[]
  };
  if(openReveal)Object.assign(flowPrograms,{
    [name('settle-reveal')]:[branch(name('reveal-settled'),name('close-reveal'))],
    [name('close-reveal')]:[{op:'trigger',provider:name('reveal-skips'),programs:openReveal.skip,order:'snapshot',missing:'skip',visibility:'public'},apply(name('clear-reveal')),call(name('finish-reveal'))],
    [name('use-reveal')]:[apply(name('take-reveal'),{used:true}),{op:'trigger',provider:name('reveal-use'),programs:openReveal.use,order:'snapshot',missing:'skip',visibility:'public'},branch(name('in-reveal'),name('settle-reveal'))],
    [name('skip-reveal')]:[apply(name('take-reveal'),{used:false}),call(name('settle-reveal'))]
  });
  if(f.parallelSetup){
    // The last setup step opens the first selection: the vote, or in solo the second camp.
    const vote=d.actions.find(a=>a.kind===(solo?'PLACE_INITIAL_CAMP':'VOTE_INITIAL_PLAYER'));
    need(f.parallelSetup===true&&vote&&d.actions.some(a=>a.kind==='PLACE_INITIAL_CAMP')&&d.setup.turnOrder==='seat','INVALID_PARALLEL_SETUP');
    const wrapper=name('initial-vote');flowPrograms[wrapper]=[call(vote.program),branch(name('setup-complete'),open)];vote.program=wrapper;
  }
  for(const [i,kind] of (f.autoEndActions??[]).entries()){
    const a=d.actions.find(x=>x.kind===kind),wrapper=name('retire-action-'+i);
    flowPrograms[wrapper]=[call(a.program),branch(name('retired-active'),finish)];a.program=wrapper;
  }
  const revealOffers=revealKinds.map((kind,i)=>{
    const a=d.actions.find(x=>x.kind===kind),wrapper=name('reveal-action-'+i);
    flowPrograms[wrapper]=[call(a.program),branch(name('in-reveal'),name('settle-reveal'))];a.program=wrapper;return a.offer;
  });
  if(revealKinds.length)flowPrograms[name('pass-reveal')]=[apply(name('take-pass')),call(name('settle-reveal'))];
  d.programs.programs={...source,...flowPrograms};d.afterSetupProgram=start;
  d.actions.push(action('SELECT_CARD','Chọn Thủ vệ','Chọn kín từ Tay bài; chốt để gửi cho phòng.','id',select),action('END_ACTIONS','Kết thúc hành động','Không thể quay lại sau khi kết thúc.','none',finish));
  if(openReveal)d.actions.push({...action('USE_REVEAL','Dùng kỹ năng','Xử lý kỹ năng khi lật của Thủ vệ đang hoạt động.','none',name('use-reveal')),undo:'allow'},{...action('SKIP_REVEAL','Bỏ qua kỹ năng','Không dùng kỹ năng khi lật trong vòng này.','none',name('skip-reveal')),undo:'allow'});
  if(revealKinds.length)d.actions.push({...action('SKIP_REVEAL_ACTIONS','Bỏ qua','Không dùng trong pha lật Thủ vệ. Vẫn dùng được trong lượt của mình.','none',name('pass-reveal')),undo:'allow'});

  const read=s=>s.extra[key];
  const activePhase=(s,p)=>s.phase?.phaseId===p;
  const retired=(s,actorId)=>s.phase?.retired?.includes(actorId)===true;
  const participating=s=>s.phase.order.filter(actorId=>!retired(s,actorId));
  const sameActors=(a,b)=>unique(a)&&a.length===b.length&&a.every(x=>b.includes(x));
  const publicCardValid=(card,cardId)=>object(card)&&card.id===cardId&&typeof card.label==='string'&&card.label.length>0&&card.label.length<=200&&Object.keys(card).every(k=>['id','label','description','assetId','flagAssetId','habitatAssetId'].includes(k))&&(!Object.hasOwn(card,'description')||typeof card.description==='string'&&card.description.length<=1600)&&['assetId','flagAssetId','habitatAssetId'].every(k=>!Object.hasOwn(card,k)||id(card[k])&&d.assetIds.includes(card[k]));
  const revealAbility=(s,actorId)=>policy.digitalRevealAbility({state:copyJson(s),actorId,cardId:read(s).selection.participants.find(p=>p.actorId===actorId).selected});
  const handCard=(s,actorId)=>read(s).selection.participants.find(p=>p.actorId===actorId);
  const pendingValid=(s,x)=>!openReveal?!Object.hasOwn(x,'pending'):unique(x.pending)&&x.pending.every(a=>x.selection.participants.some(p=>p.actorId===a))&&(x.selection.phase!=='collecting'||x.pending.length===0)&&(x.pending.length===0||activePhase(s,f.revealPhase)||s.phase?.kind==='ended');
  // Older saved games have no list of players who passed.
  const passed=s=>read(s).passed??[];
  const passedValid=(s,x)=>!Object.hasOwn(x,'passed')||revealKinds.length>0&&unique(x.passed)&&x.passed.every(a=>x.selection.participants.some(p=>p.actorId===a))&&(x.passed.length===0||activePhase(s,f.revealPhase)||s.phase?.kind==='ended');
  const baseState=s=>{const {[key]:_,...extra}=s.extra;return {...s,extra};};
  function validFlow(s,actors){
    const x=read(s);
    if(s.identity===null)return x===null;
    const ended=s.phase?.kind==='ended';
    // A domain program may end setup or a new round before opening selection.
    if(x===null)return ended||s.phase?.round===1&&activePhase(s,f.collectPhase)&&s.phase.kind==='round';
    if(!object(x)||Object.keys(x).filter(k=>!['pending','passed'].includes(k)).sort().join(',')!=='jobs,revealedCards,round,selection'||!(x.round===s.phase.round||ended&&x.round===s.phase.round-1)||!validateSelection(x.selection)||x.selection.allowRevisions!==false||!Array.isArray(x.jobs)||!pendingValid(s,x)||!passedValid(s,x))return false;
    const selectedActors=x.selection.participants.map(p=>p.actorId),remaining=participating(s);
    if(solo){
      const open=x.selection.phase==='collecting';
      if(!selectedActors.length||!selectedActors.every(a=>actors.includes(a))||!Array.isArray(x.revealedCards)||!unique(x.revealedCards.map(r=>r?.actorId))||!x.revealedCards.every(r=>actors.includes(r?.actorId)&&publicCardValid(r.card,r.card?.id)))return false;
      if(open)return (ended||activePhase(s,f.collectPhase)&&selectedActors.every(a=>remaining.includes(a)))&&x.jobs.length===0;
      const [only]=x.selection.participants;
      return !activePhase(s,f.collectPhase)&&selectedActors.length===1&&x.revealedCards.some(r=>r.actorId===only.actorId&&r.card.id===only.selected)&&x.jobs.length===1&&x.jobs[0].actorId===only.actorId&&x.jobs[0].key==='reveal:'+only.actorId&&[...f.revealPrograms,noop].includes(x.jobs[0].program)&&x.jobs[0].data?.cardId===only.selected;
    }
    if(!selectedActors.every(a=>actors.includes(a))||!remaining.every(a=>selectedActors.includes(a)))return false;
    if(x.selection.phase==='collecting')return (ended||activePhase(s,f.collectPhase)&&sameActors(selectedActors,remaining))&&x.jobs.length===0&&Array.isArray(x.revealedCards)&&x.revealedCards.length===0;
    if(activePhase(s,f.collectPhase))return false;
    return Array.isArray(x.revealedCards)&&sameActors(x.revealedCards.map(r=>r.actorId),selectedActors)&&x.revealedCards.every(r=>publicCardValid(r.card,x.selection.participants.find(p=>p.actorId===r.actorId)?.selected))&&sameActors(x.jobs.map(j=>j.actorId),selectedActors)&&x.jobs.every(j=>j.key==='reveal:'+j.actorId&&[...f.revealPrograms,noop].includes(j.program)&&j.data?.cardId===x.selection.participants.find(p=>p.actorId===j.actorId)?.selected);
  }
  const wrapped={
    ...policy,
    ...(passives?{
      ...(passives.queryPolicy?{ruleQueries:passives.queryPolicy}:{}),
      observeEffect(ctx){
        passives.observe(ctx);
        if(policy.observeEffect)need(policy.observeEffect(ctx)===undefined,'EFFECT_OBSERVER_MUST_BE_SYNCHRONOUS');
      }
    }:{}),
    present(ctx){
      return ctx.kind==='ACTOR_RETIRED'?[{audience:{type:'public'},payload:{actorId:ctx.payload.actorId}}]:ctx.kind==='GAME_ENDED'?[{audience:{type:'public'},payload:{round:ctx.payload.round,outcome:ctx.payload.outcome}}]:policy.present(ctx);
    },
    initialExtra(env){const extra=copyJson(policy.initialExtra(env));need(object(extra)&&!Object.hasOwn(extra,key),'DIGITAL_FLOW_EXTRA_COLLISION');return {...extra,[key]:null};},
    validateExtra(ctx){return object(ctx.state.extra)&&validFlow(ctx.state,ctx.actors)&&policy.validateExtra({...ctx,state:baseState(ctx.state)})===true;},
    validateInteraction(ctx){
      if(typeof policy.validateInteraction==='function'&&policy.validateInteraction(ctx)!==true)return false;
      if(ctx.state.identity===null||ctx.state.phase?.kind==='ended')return true;
      if(read(ctx.state)===null)return ctx.hasContinuation||f.parallelSetup===true&&ctx.state.extra.dotwSetupPlacement?.status==='pending';
      if(openReveal&&activePhase(ctx.state,f.revealPhase)&&(revealKinds.length>0||read(ctx.state).pending.length>0))return true;
      return !(activePhase(ctx.state,f.revealPhase)||activePhase(ctx.state,f.automaticPhase))||ctx.hasContinuation;
    },
    projectExtra(ctx){
      // Ongoing abilities are read from the flow, so a projection asks its rule questions about the whole state.
      const extra=copyJson(policy.projectExtra({...ctx,state:baseState(ctx.state),...(ctx.resolveRuleQuery?{resolveRuleQuery:request=>ctx.resolveRuleQuery({...request,state:ctx.state})}:{})}));need(object(extra)&&!Object.hasOwn(extra,key),'DIGITAL_FLOW_EXTRA_COLLISION');
      const x=read(ctx.state);
      return {...extra,[key]:x===null?null:{round:x.round,selection:selectionView(x.selection,ctx.viewerId),phase:ctx.state.phase.phaseId,revealedCards:copyJson(x.revealedCards),...(openReveal?{pending:[...x.pending]}:{}),...(revealKinds.length?{passed:[...passed(ctx.state)]}:{}),...(passives?{passives:passives.project(ctx.state)}:{})}};
    },
    authorizeAction(ctx){
      const {state,actorId,kind}=ctx;
      if(f.parallelSetup&&['PLACE_INITIAL_CAMP','VOTE_INITIAL_PLAYER','DEAL_SOLO_HAND'].includes(kind))return read(state)===null&&state.extra.dotwSetupPlacement?.status==='pending';
      if(kind==='SELECT_CARD')return activePhase(state,f.collectPhase)&&read(state)?.selection.phase==='collecting'&&(solo?!retired(state,actorId):true)&&read(state).selection.participants.some(p=>(solo||p.actorId===actorId)&&p.selected===null);
      if(kind==='END_ACTIONS')return activePhase(state,f.actionPhase)&&state.phase.active===actorId&&(retired(state,actorId)||policy.digitalCanEndActions(ctx)===true);
      if(openReveal&&['USE_REVEAL','SKIP_REVEAL'].includes(kind))return activePhase(state,f.revealPhase)&&read(state)?.pending.includes(actorId)===true;
      if((kind==='SKIP_REVEAL_ACTIONS'||revealKinds.includes(kind))&&activePhase(state,f.revealPhase))return participating(state).includes(actorId)&&!passed(state).includes(actorId)&&(!solo||kind!=='SKIP_REVEAL_ACTIONS'&&handCard(state,actorId)!==undefined);
      if(kind==='SKIP_REVEAL_ACTIONS')return false;
      return activePhase(state,f.actionPhase)&&state.phase.active===actorId&&!retired(state,actorId)&&policy.authorizeAction(ctx)===true;
    },
    allowUndo(ctx){
      // A sealed committed choice cannot be revised in this implementation.
      // Choice answers during reveal/automatic use the existing explicit
      // continuation/transaction policies, never cross a locked phase entry.
      return !activePhase(ctx.state,f.collectPhase)&&policy.allowUndo(ctx)===true;
    },
    // Steps taken while the table organizes belong to the whole table.
    ...(openReveal?{sharedUndo:({state})=>solo!==null||activePhase(state,f.revealPhase)}:{}),
    handlers(env){
      const original=policy.handlers(env),args=(state,actorId)=>({state:copyJson(state),actorId,...env});
      need(object(original)&&['effects','predicates','triggers','offers'].every(group=>Object.keys(original[group]??{}).every(k=>!k.startsWith(prefix))),'DIGITAL_HANDLER_COLLISION');
      need(!Object.hasOwn(original.triggers??{},passiveTriggerProvider),'DIGITAL_HANDLER_COLLISION');
      // Whether an ability has something to act on is asked of the board as it is now,
      // so one player's step may open or close another player's ability.
      const canReveal=(state,actorId)=>{const a=revealAbility(state,actorId);return original.predicates[a.predicate]({state:copyJson(state),binding:{actorId,input:{}},args:copyJson(a.args)})===true;};
      const decided=state=>read(state).pending.every(a=>!canReveal(state,a)),canAct=(state,actorId)=>revealOffers.some(o=>original.offers[o]({state:copyJson(state),actorId}).enabled),waiting=state=>!solo&&participating(state).some(actorId=>!passed(state).includes(actorId)&&canAct(state,actorId));
      const revealJob=(state,actorId,which)=>({key:which+':'+actorId,actorId,program:revealAbility(state,actorId)[which]});
      return {...original,
        effects:{...original.effects,
          [name('open-selection')]:({state,emit})=>{
            need(activePhase(state,f.collectPhase)&&(!read(state)||read(state).round<state.phase.round),'DIGITAL_SELECTION_PHASE_MISMATCH');
            const participants=env.actors.filter(actorId=>!retired(state,actorId)).flatMap(actorId=>{
              const options=copyJson(policy.digitalCardOptions(args(state,actorId)));
              // Only current viewer-owned, visible card instances, no hidden deck
              // position or fallback inference. Empty-hand policies require an
              // explicit domain program before opening the selection.
              if(solo&&options.length===0){
                // No card of this faction in the shared hand: its deck may supply one instead.
                const top=policy.digitalDeckTop(args(state,actorId));need(top===null||id(top),'INVALID_DIGITAL_CARD_OPTIONS');return top===null?[]:[{actorId,options:[top]}];
              }
              const a=state.identity.assignments.find(a=>a.actorId===actorId),visible=env.getPrepared(state).projectCards({...state.identity,board:state.board,zones:state.zones,accounts:state.accounts,phase:state.phase},actorId);
              const owned=Object.values(a.zones).flatMap(zone=>visible[zone]?.cards??[]).map(c=>c.id);
              need(Array.isArray(options)&&options.length>0&&unique(options)&&options.every(o=>id(o)&&owned.includes(o)),'INVALID_DIGITAL_CARD_OPTIONS');
              return [{actorId,options}];
            });
            need(participants.length>0,'INVALID_DIGITAL_CARD_OPTIONS');const kept=solo?copyJson(read(state)?.revealedCards??[]):[];
            const selection=createSealedSelection({selectionId:'round-'+state.phase.round,participants,allowRevisions:false});
            state.extra[key]={round:state.phase.round,selection,jobs:[],revealedCards:kept,...(openReveal?{pending:[]}:{}),...(revealKinds.length?{passed:[]}:{})};
            event(emit,'DIGITAL_SELECTION_OPENED',{selectionId:selection.selectionId,round:state.phase.round,participants:participants.map(p=>({actorId:p.actorId,status:'waiting'}))});
          },
          ...(solo?{[name('take-seat')]:({state,binding})=>{
            // The chosen card, not the sender, decides which actor takes the turn.
            const x=read(state);need(activePhase(state,f.collectPhase)&&x?.selection.phase==='collecting','SELECTION_CLOSED');
            const row=x.selection.participants.find(p=>p.options.includes(binding.input.targetId));need(row,'INVALID_OPTION');
            state.phase=env.phaseRules.reorder(state.phase,[row.actorId,...state.phase.order.filter(a=>a!==row.actorId)]);
          }}:{}),
          [name('submit')]:({state,binding,emit})=>{
            const x=read(state);need(activePhase(state,f.collectPhase)&&x?.selection.phase==='collecting','SELECTION_CLOSED');
            const actorId=solo?state.phase.order[0]:binding.actorId;let optionId=binding.input.targetId;
            if(solo){
              // The draw program has put the deck's card in the hand by now.
              const own=x.selection.participants.find(p=>p.actorId===actorId),options=policy.digitalCardOptions(args(state,actorId));
              if(!options.includes(optionId)){need(own.options.length===1&&own.options[0]===optionId&&options.length===1,'INVALID_OPTION');optionId=options[0];}
              x.selection=createSealedSelection({selectionId:x.selection.selectionId,participants:[{actorId,options}],allowRevisions:false});
            }
            // Recheck the current authoritative option, not merely the frozen list.
            need(policy.digitalCardOptions(args(state,actorId)).includes(optionId),'INVALID_OPTION');
            try{x.selection=submitSealedSelection(x.selection,{selectionId:x.selection.selectionId,actorId,optionId});}
            catch(e){if(e instanceof FlowError)fail(e.code);throw e;}
            event(emit,'SELECTION_SUBMITTED',{selectionId:x.selection.selectionId,actorId,status:'submitted'});
            event(emit,'SELECTION_OWN_UPDATED',{selectionId:x.selection.selectionId,actorId,optionId},{type:'controllers',ids:[actorId]});
          },
          ...(openReveal?{
            [name('take-reveal')]:({state,binding,args:{used},emit})=>{
              const x=read(state),actorId=binding.actorId;need(activePhase(state,f.revealPhase)&&x.pending.includes(actorId),'REVEAL_ALREADY_RESOLVED');
              x.pending=x.pending.filter(a=>a!==actorId);event(emit,used?'DIGITAL_REVEAL_USED':'DIGITAL_REVEAL_DECLINED',{actorId,label:revealAbility(state,actorId).label});
            },
            [name('clear-reveal')]:({state})=>{const x=read(state);x.pending=[];if(revealKinds.length)x.passed=[];}
          }:{}),
          ...(revealKinds.length?{[name('take-pass')]:({state,binding,emit})=>{
            const x=read(state),actorId=binding.actorId;need(activePhase(state,f.revealPhase)&&!passed(state).includes(actorId),'REVEAL_ALREADY_RESOLVED');
            x.passed=[...passed(state),actorId];event(emit,'DIGITAL_REVEAL_ACTIONS_DECLINED',{actorId});
          }}:{}),
          [name('reveal-selection')]:({state,emit,lock})=>{
            const x=read(state);need(activePhase(state,f.collectPhase)&&selectionReady(x.selection),'SELECTION_INCOMPLETE');
            x.selection=revealSealedSelection(x.selection);
            x.revealedCards=[...(solo?x.revealedCards.filter(r=>!x.selection.participants.some(p=>p.actorId===r.actorId)):[]),...x.selection.participants.map(({actorId,selected})=>{
              const card=copyJson(policy.digitalCardPublicView({...args(state,actorId),cardId:selected}));
              need(publicCardValid(card,selected),'INVALID_DIGITAL_REVEAL_VIEW');return {actorId,card};
            })];
            x.jobs=x.selection.participants.map(({actorId,selected})=>{
              const p=policy.digitalRevealProgram({...args(state,actorId),cardId:selected});
              need(p===null||f.revealPrograms.includes(p),'UNKNOWN_DIGITAL_REVEAL_PROGRAM');
              return {key:'reveal:'+actorId,actorId,program:p??noop,data:{cardId:selected}};
            });
            if(openReveal)x.pending=state.phase.order.filter(a=>x.selection.participants.some(p=>p.actorId===a)&&revealAbility(state,a)!==null);
            lock('private-selection-revealed');event(emit,'SELECTION_REVEALED',{selectionId:x.selection.selectionId,participants:x.selection.participants.map(p=>({actorId:p.actorId,selected:p.selected})),revealedCards:copyJson(x.revealedCards.filter(r=>x.selection.participants.some(p=>p.actorId===r.actorId)))});
          }
        },
        predicates:{...original.predicates,...(openReveal?{[name('reveal-settled')]:({state})=>decided(state)&&!waiting(state)}:{}),[name('ready')]:({state})=>selectionReady(read(state).selection),[name('retired-active')]:({state})=>activePhase(state,f.actionPhase)&&retired(state,state.phase.active),[name('in-reveal')]:({state})=>activePhase(state,f.revealPhase),[name('in-action')]:({state})=>activePhase(state,f.actionPhase),[name('in-auto')]:({state})=>activePhase(state,f.automaticPhase),[name('in-collect')]:({state})=>activePhase(state,f.collectPhase),...(f.parallelSetup?{[name('setup-complete')]:({state})=>state.extra.dotwSetupPlacement?.status==='complete'}:{})},
        triggers:{...original.triggers,...(passives?{[passiveTriggerProvider]:passives.triggerProvider}:{}),...(openReveal?{[name('reveal-use')]:({state,binding})=>[revealJob(state,binding.actorId,'use')],[name('reveal-skips')]:({state})=>state.phase.order.filter(a=>read(state).pending.includes(a)).map(a=>revealJob(state,a,'skip'))}:{}),[name('reveal-jobs')]:({state})=>activePhase(state,f.revealPhase)?participating(state).flatMap(actorId=>(solo&&!handCard(state,actorId)?[]:read(state).jobs).filter(j=>j.actorId===actorId)):[]},
        offers:{...original.offers,
          [select]:({state,actorId})=>{
            if(solo){
              const targets=read(state).selection.participants.flatMap(p=>{const cards=policy.digitalCardOptions(args(state,p.actorId));return p.options.map(id=>({id,label:cards.includes(id)?policy.digitalCardLabel({...args(state,p.actorId),cardId:id}):'Lá trên cùng bộ bài'}));});
              return {enabled:targets.length>0,costs:[],targets,randomness:'none'};
            }
            const row=read(state).selection.participants.find(p=>p.actorId===actorId),current=policy.digitalCardOptions(args(state,actorId));
            const targets=row.options.filter(o=>current.includes(o)).map(cardId=>({id:cardId,label:policy.digitalCardLabel({...args(state,actorId),cardId})}));
            return {enabled:targets.length>0,costs:[],targets,randomness:'none'};
          },
          ...(openReveal?{
            [name('use-reveal')]:({state,actorId})=>({enabled:canReveal(state,actorId),costs:[],targets:[],randomness:'none',undo:revealAbility(state,actorId).lock?'lock':'allow'}),
            [name('skip-reveal')]:({state,actorId})=>({enabled:canReveal(state,actorId),costs:[],targets:[],randomness:'none'})
          }:{}),
          ...(revealKinds.length?{[name('pass-reveal')]:({state,actorId})=>({enabled:canAct(state,actorId),costs:[],targets:[],randomness:'none'})}:{}),
          [finish]:()=>({enabled:true,costs:[],targets:[],randomness:'none'})
        }
      };
    }
  };
  return createGameAssembly({definition:d,policy:wrapped});
}

export const dotwDigitalFlowKey=key;
