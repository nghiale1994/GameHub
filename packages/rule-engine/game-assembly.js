import { canonicalJson,copyJson } from '../engine/codec.js';
import { createPublicSelection,validatePublicSelection,publicSelectionReady } from '../game-flow/public-selection.js';
import { createPublicSelectionAction } from './public-selection-action.js';
import { createSetupBuilder } from './setup-builder.js';
import { createResourceRules } from './resources.js';
import { compileTopology } from './topology.js';
import { createBoardRules } from './board-state.js';
import { createEdgeMarkerRules } from './edge-markers.js';
import { createPhaseCycle } from './phase-cycle.js';
import { compilePrograms,RuleError } from './programs.js';
import { compileContentCatalog } from './content-catalog.js';
import { createDomainEffects } from './domain-effects.js';
import { createProgramGame } from './game-adapter.js';
import { compileRuleQueries } from './rule-queries.js';
import { compileActionQuotes } from './action-quotes.js';
import { compileDeckSequences } from './deck-sequences.js';
import { compileOutcomeChecks } from './outcome-checks.js';

const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const version=x=>typeof x==='string'&&/^\d+\.\d+\.\d+$/.test(x);
const exact=(x,required,optional=[])=>obj(x)&&required.every(k=>Object.hasOwn(x,k))&&Object.keys(x).every(k=>required.includes(k)||optional.includes(k));
const need=(ok,code)=>{if(!ok)throw new RuleError(code);};
const emptyOffer=()=>({enabled:false,targets:[],costs:[]});
const reservedKinds=['SELECT_FACTION','CLEAR_FACTION','START_SETUP','VOTE_FIRST_PLAYER'];
const reservedPrograms=['assembly-pick','assembly-clear','assembly-start','assembly-vote'];
const reservedEffects=['assembly-pick','assembly-clear','assembly-finalize','assembly-build','assembly-vote'];
const cardHandlers=['card-move','card-draw','card-random','card-shuffle'];
const reservedOffers=['assembly-pick','assembly-clear','assembly-start','assembly-vote'];
const same=(a,b)=>canonicalJson(a)===canonicalJson(b);

/** One authority composition boundary for a versioned, original game design.
 * No game rules are guessed. Explicit domain callbacks decide legal gameplay,
 * visibility, additional invariants and all game-specific effects. */
export function createGameAssembly({definition,policy}){
  const d=copyJson(definition);
  need(exact(d,['schemaVersion','gameId','version','board','resources','phases','setup','content','programs','actions','assetIds','triggerIds'],['edgeDefinitions','afterSetupProgram','ruleQueries','actionQuotes','deckSequences','outcomeChecks'])&&d.schemaVersion===1&&id(d.gameId)&&version(d.version)&&d.content?.gameId===d.gameId&&d.content?.version===d.version&&d.programs?.version===d.version&&d.setup?.version===d.version,'INVALID_ASSEMBLY_VERSION');
  need(exact(d.board,['topology','terrains','pieceTypes','counters'])&&Array.isArray(d.actions)&&d.actions.length>0&&d.actions.every(a=>obj(a)&&!reservedKinds.includes(a.kind)&&!reservedOffers.includes(a.offer))&&Array.isArray(d.setup?.profiles)&&d.setup.profiles.length>0&&d.setup.profiles.every(p=>obj(p)&&id(p.optionId)&&id(p.group))&&obj(d.programs?.programs)&&reservedPrograms.every(p=>!Object.hasOwn(d.programs.programs,p))&&(!d.afterSetupProgram||id(d.afterSetupProgram)&&Object.hasOwn(d.programs.programs,d.afterSetupProgram)),'INVALID_ASSEMBLY_DEFINITION');
  // Game content cannot invoke the authority's setup-only effects/programs.
  const gameProgramIds=Object.keys(d.programs.programs);
  need(d.actions.every(a=>gameProgramIds.includes(a.program))&&Object.values(d.programs.programs).every(steps=>Array.isArray(steps)&&steps.every(step=>obj(step)&&!reservedEffects.includes(step.handler)&&[step.program,step.then,step.else,...(Array.isArray(step.programs)?step.programs:[])].every(p=>!reservedPrograms.includes(p)))),'RESERVED_ASSEMBLY_PROGRAM');
  // Explicit policy: do not implicitly disclose board pieces, card data, events,
  // resources or play permission. Trusted game code, not player-provided JS.
  const required=['selectionOptions','optionLabel','handlers','authorizeAction','allowUndo','validateExtra','initialExtra','present','presentBoard','boardVisibility','projectExtra'];
  need(obj(policy)&&required.every(k=>typeof policy[k]==='function')&&(!d.edgeDefinitions||typeof policy.presentMarker==='function'&&typeof policy.initialEdgeMarkers==='function'),'MISSING_GAME_POLICY');
  need(!Object.hasOwn(policy,'observeEffect')||typeof policy.observeEffect==='function','INVALID_EFFECT_OBSERVER');
  need(!Object.hasOwn(d,'ruleQueries')||obj(policy.ruleQueries)&&typeof policy.ruleQueries.sources==='function','MISSING_QUERY_POLICY');
  const ruleQueries=Object.hasOwn(d,'ruleQueries')?compileRuleQueries(d.ruleQueries,policy.ruleQueries):null;
  const actionQuotes=Object.hasOwn(d,'actionQuotes')?compileActionQuotes(d.actionQuotes,{actions:d.actions,resources:d.resources,queries:ruleQueries,queryDefinitions:d.ruleQueries?.queries??[]}):null;
  const deckSequences=Object.hasOwn(d,'deckSequences')?compileDeckSequences(d):null;
  // Literal lookup IDs are checked at release assembly, not at first play.
  need(Object.values(d.programs.programs).every(steps=>steps.every(step=>step.handler!=='rule-query'||ruleQueries&&exact(step.args,['query','base','context','store'])&&id(step.args.query)&&ruleQueries.queryIds.includes(step.args.query)&&id(step.args.store)&&obj(step.args.context))),'UNKNOWN_RULE_QUERY');
  const topology=compileTopology(d.board.topology),boardRules=createBoardRules({topology,terrains:d.board.terrains,pieceTypes:d.board.pieceTypes,counters:d.board.counters,...(typeof policy.validatePieceData==='function'?{validatePieceData:policy.validatePieceData}:{})}),resourceRules=createResourceRules(d.resources),phaseRules=createPhaseCycle(d.phases),edgeRules=d.edgeDefinitions?createEdgeMarkerRules({topology,definitions:d.edgeDefinitions}):null;

  function createEngine({members,settings,randomIndex}){
    const seats=copyJson(members),config=copyJson(settings??{});
    need(Array.isArray(seats)&&seats.length>=1&&seats.length<=32&&seats.every(m=>obj(m)&&id(m.id)&&typeof m.displayName==='string'&&m.displayName.length>0)&&new Set(seats.map(m=>m.id)).size===seats.length&&typeof randomIndex==='function','INVALID_ASSEMBLY_MEMBERS');
    const actors=seats.map(m=>m.id),host=actors[0],profiles=new Map((d.setup?.profiles??[]).map(p=>[p.optionId,p]));
    const participants=actors.map(actorId=>{const options=copyJson(policy.selectionOptions({actorId,members:copyJson(seats),settings:copyJson(config),profiles:copyJson(d.setup.profiles)}));need(Array.isArray(options)&&options.length>0&&options.every(o=>profiles.has(o)),'INVALID_ASSEMBLY_OPTIONS');return {actorId,options};});
    const groupByOption=Object.fromEntries([...new Set(participants.flatMap(p=>p.options))].map(o=>[o,profiles.get(o).group]));
    const selection=createPublicSelection({selectionId:'initial-selection',participants,groupByOption,exclusive:true,allowRevisions:true});
    const label=optionId=>{const l=policy.optionLabel(optionId);need(typeof l==='string'&&l.length>0,'INVALID_SELECTION_LABEL');return l;};
    const consensus=d.setup.turnOrder==='consensus-first';
    const votes=()=>actors.map(actorId=>({actorId,candidateId:null}));
    const agreed=state=>{const v=state.setupVotes;return consensus&&v?.[0]?.candidateId!=null&&v.every(x=>x.candidateId===v[0].candidateId)?v[0].candidateId:null;};
    const voteView=state=>({votes:copyJson(state.setupVotes),firstActorId:agreed(state),locked:state.selection.phase==='finalized'});
    const resetVotes=({state,emit})=>{if(consensus&&state.setupVotes.some(x=>x.candidateId!==null)){state.setupVotes=votes();emit({kind:'FIRST_PLAYER_VOTES_RESET',audience:{type:'public'},payload:{}});}};
    const publicSelection=createPublicSelectionAction({key:'selection',label,canFinalize:({actorId,state})=>actorId===host&&(!consensus||agreed(state)!==null)});
    const vote=({state,binding,emit,reject})=>{
      const candidateId=binding.input.targetId,actorId=binding.actorId;
      if(!consensus||state.selection.phase!=='collecting'||!publicSelectionReady(state.selection)||!actors.includes(candidateId))reject('INVALID_FIRST_PLAYER_VOTE');
      const row=state.setupVotes.find(v=>v.actorId===actorId);if(!row||row.candidateId===candidateId)reject('INVALID_FIRST_PLAYER_VOTE');row.candidateId=candidateId;
      emit({kind:'FIRST_PLAYER_VOTE_CHANGED',audience:{type:'public'},payload:{actorId,candidateId}});
    };
    let builder,content,cachedKey=null,cachedPrepared=null;
    const prepared=s=>{need(builder&&s.selection?.phase==='finalized','SETUP_NOT_FINALIZED');const key=canonicalJson(s.selection);if(key!==cachedKey){cachedPrepared=builder.prepare(s.selection,actors);cachedKey=key;}return cachedPrepared;};
    const identity=s=>({planId:s.identity.planId,planVersion:s.identity.planVersion,assignments:s.identity.assignments,sharedZones:s.identity.sharedZones,cards:s.identity.cards,board:s.board,zones:s.zones,accounts:s.accounts,phase:s.phase});
    const show=({kind,payload,binding,state})=>policy.present({kind,payload,binding,state,members:copyJson(seats),settings:copyJson(config),content,boardRules,edgeRules});
    const stableEffects=createDomainEffects({resources:{key:'accounts',rules:resourceRules},board:{key:'board',rules:boardRules},...(edgeRules?{edgeMarkers:{key:'edgeMarkers',rules:edgeRules}}:{}),phases:{key:'phase',rules:phaseRules},random:{key:'rng'},...(ruleQueries?{queries:ruleQueries}:{}),present:show});
    // Zone membership is created by the chosen setup, so resolve the exact
    // authority card zone rules lazily from that same finalized allocation.
    const dynamicCards=Object.fromEntries(cardHandlers.map(name=>[name,ctx=>{const effects=createDomainEffects({cards:{key:'zones',rules:prepared(ctx.state).cardRules},random:{key:'rng'},present:show});effects[name](ctx);} ]));
    const env=Object.freeze({members:copyJson(seats),settings:copyJson(config),actors:Object.freeze([...actors]),host,topology,boardRules,resourceRules,phaseRules,edgeRules,resolveRuleQuery:ruleQueries?request=>ruleQueries.resolve(request):null,getContent:()=>content,getPrepared:prepared});
    const custom=policy.handlers(env);
    need(obj(custom)&&Object.keys(custom).every(k=>['effects','predicates','lists','choices','triggers','offers'].includes(k))&&['effects','predicates','lists','choices','triggers','offers'].every(k=>custom[k]===undefined||obj(custom[k]))&&Object.keys(custom.effects??{}).every(k=>!reservedEffects.includes(k)&&!Object.hasOwn(stableEffects,k)&&!cardHandlers.includes(k))&&Object.keys(custom.offers??{}).every(k=>!reservedOffers.includes(k)),'ASSEMBLY_HANDLER_COLLISION');
    const deckHandlers=deckSequences?.handlers(env)??{effects:{},triggers:{},predicates:{}};
    need(Object.keys(deckHandlers.effects).every(k=>!Object.hasOwn(custom.effects??{},k))&&Object.keys(deckHandlers.triggers).every(k=>!Object.hasOwn(custom.triggers??{},k))&&Object.keys(deckHandlers.predicates).every(k=>!Object.hasOwn(custom.predicates??{},k)),'DECK_SEQUENCE_HANDLER_COLLISION');
    const build=({state,emit,sample,lock,reject})=>{
      try{
        need(state.identity===null&&state.board===null&&state.phase===null,'SETUP_ALREADY_BUILT');const prep=prepared(state),world=prep.build({emit,sample,...(consensus?{firstActorId:agreed(state)}:{})});
        const {board,zones,accounts,phase,...ident}=world;state.identity=ident;state.board=board;state.zones=zones;state.accounts=accounts;state.phase=phase;
        if(edgeRules){const markers=policy.initialEdgeMarkers({...env,state:copyJson(state)});state.edgeMarkers=edgeRules.initial(markers);}
        need(prep.validate(identity(state)),'INVALID_SETUP_WORLD');lock('assembly-setup-complete');
      }catch(e){if(e instanceof RuleError)reject(e.code);throw e;}
    };
    const effectTable={...stableEffects,...dynamicCards,...deckHandlers.effects,...(custom.effects??{}),'assembly-pick':ctx=>{publicSelection.submit(ctx);resetVotes(ctx);},'assembly-clear':ctx=>{publicSelection.clear(ctx);resetVotes(ctx);},'assembly-finalize':publicSelection.finalize,'assembly-build':build,...(consensus?{'assembly-vote':vote}:{})};
    need(Object.values(effectTable).every(fn=>typeof fn==='function'),'INVALID_HANDLER_REGISTRY');
    need(!Object.hasOwn(d,'outcomeChecks')||!Object.hasOwn(effectTable,'action-payment'),'OUTCOME_HANDLER_COLLISION');
    const outcomes=Object.hasOwn(d,'outcomeChecks')?compileOutcomeChecks(d.outcomeChecks,{predicates:custom.predicates??{},effects:[...Object.keys(effectTable),'action-payment']}):null;
    function checkOutcome(handler,ctx){
      if(!outcomes)return;
      const outcome=outcomes.resolve({state:ctx.state,binding:ctx.binding,handler});
      if(outcome!==null)stableEffects['phase-finish']({...ctx,args:{outcome}});
    }
    function observe(handler,before,ctx){
      if(policy.observeEffect)need(policy.observeEffect({handler,binding:copyJson(ctx.binding),before,after:copyJson(ctx.state),emit:ctx.emit,...env})===undefined,'EFFECT_OBSERVER_MUST_BE_SYNCHRONOUS');
    }
    // Checks and observations are synchronous and transactional. A terminal
    // phase change occurs before the interpreter considers the next instruction.
    const effects=policy.observeEffect||outcomes?Object.fromEntries(Object.entries(effectTable).map(([handler,fn])=>[handler,ctx=>{
      const before=policy.observeEffect?copyJson(ctx.state):null,result=fn(ctx);
      need(result===undefined,'EFFECT_MUST_BE_SYNCHRONOUS');
      checkOutcome(handler,ctx);observe(handler,before,ctx);
    }])):effectTable;
    const quoteFlag='action-quote-flag';
    need(!actionQuotes||!Object.hasOwn(custom.predicates??{},quoteFlag),'ACTION_QUOTE_HANDLER_COLLISION');
    const predicates={...custom.predicates,...deckHandlers.predicates,...(actionQuotes?{[quoteFlag]:({binding,args})=>{
      const values=binding.input?.authority?.values;
      need(exact(args,['value'])&&id(args.value)&&obj(values)&&Object.hasOwn(values,args.value)&&typeof values[args.value]==='boolean','UNKNOWN_ACTION_QUOTE_FLAG');
      return values[args.value];
    }}:{})};
    const programs=compilePrograms({...d.programs,programs:{...d.programs.programs,...(deckSequences?.programs??{}),'assembly-pick':[{op:'apply',handler:'assembly-pick'}],'assembly-clear':[{op:'apply',handler:'assembly-clear'}],...(consensus?{'assembly-vote':[{op:'apply',handler:'assembly-vote'}]}:{}),'assembly-start':[{op:'apply',handler:'assembly-finalize'},{op:'apply',handler:'assembly-build'},...(d.afterSetupProgram?[{op:'call',program:d.afterSetupProgram}]:[])]}},{effects,predicates,lists:custom.lists??{},choices:custom.choices??{},triggers:{...custom.triggers,...deckHandlers.triggers}});
    content=compileContentCatalog(d.content,{programs:{programIds:gameProgramIds},assetIds:d.assetIds,triggerIds:d.triggerIds,validators:policy.contentValidators??{}});
    builder=createSetupBuilder({plan:d.setup,content,boardRules,resourceRules,phaseRules,presentBoard:ctx=>policy.presentBoard({...ctx,...env,content})});
    const initial={selection,identity:null,board:null,zones:null,accounts:{},phase:null,edgeMarkers:null,rng:{ordinal:0,values:{}},extra:copyJson(policy.initialExtra(env)),...(consensus?{setupVotes:votes()}:{}),...(deckSequences?{deckResolution:{}}:{})};
    function valid(s){try{
      if(!exact(s,['selection','identity','board','zones','accounts','phase','edgeMarkers','rng','extra',...(consensus?['setupVotes']:[]),...(deckSequences?['deckResolution']:[])])||!validatePublicSelection(s.selection)||s.selection.selectionId!==selection.selectionId||!same(s.selection.participants.map(p=>({actorId:p.actorId,options:p.options})),selection.participants.map(p=>({actorId:p.actorId,options:p.options})))||!same(s.selection.groupByOption,selection.groupByOption)||s.selection.exclusive!==true||s.selection.allowRevisions!==true||!exact(s.rng,['ordinal','values'])||!Number.isSafeInteger(s.rng.ordinal)||s.rng.ordinal<0||!obj(s.rng.values)||policy.validateExtra({state:copyJson(s),...env})!==true||deckSequences&&!deckSequences.validate(s))return false;
      if(consensus&&(!Array.isArray(s.setupVotes)||s.setupVotes.length!==actors.length||!s.setupVotes.every((v,i)=>exact(v,['actorId','candidateId'])&&v.actorId===actors[i]&&(v.candidateId===null||actors.includes(v.candidateId)))||!publicSelectionReady(s.selection)&&s.setupVotes.some(v=>v.candidateId!==null)||s.identity!==null&&agreed(s)===null))return false;
      if(s.identity===null)return s.selection.phase==='collecting'&&s.board===null&&s.zones===null&&s.phase===null&&s.edgeMarkers===null&&same(s.accounts,{})&&s.rng.ordinal===0&&same(s.rng.values,{});
      return exact(s.identity,['planId','planVersion','assignments','sharedZones','cards'])&&s.selection.phase==='finalized'&&(!s.phase?.retired||s.phase.kind==='ended'||s.phase.retired.length<s.phase.order.length)&&prepared(s).validate(identity(s))&&(edgeRules?edgeRules.validate(s.edgeMarkers):s.edgeMarkers===null);
    }catch{return false;}}
    const setupDefs=[{kind:'SELECT_FACTION',label:'Chọn phe',description:'Chọn công khai',target:'id',undo:'allow',offer:'assembly-pick',program:'assembly-pick'},{kind:'CLEAR_FACTION',label:'Bỏ chọn phe',description:'Trả lại lựa chọn',target:'none',undo:'allow',offer:'assembly-clear',program:'assembly-clear'},{kind:'START_SETUP',label:'Bắt đầu thiết lập',description:'Chốt lựa chọn và khởi tạo ván',target:'none',undo:'lock',offer:'assembly-start',program:'assembly-start'},...(consensus?[{kind:'VOTE_FIRST_PLAYER',label:'Chọn người đi đầu',description:'Lựa chọn công khai, cần thống nhất',target:'id',undo:'allow',offer:'assembly-vote',program:'assembly-vote'}]:[])];
    const offers={...custom.offers,'assembly-pick':publicSelection.offer,'assembly-clear':publicSelection.clearOffer,'assembly-start':publicSelection.finalizeOffer,...(consensus?{'assembly-vote':({state,actorId})=>{const targets=state.selection.phase==='collecting'&&publicSelectionReady(state.selection)?seats.filter(m=>state.setupVotes.find(v=>v.actorId===actorId)?.candidateId!==m.id).map(m=>({id:m.id,label:m.displayName})):[];return {enabled:targets.length>0,targets,costs:[],randomness:'none'};}}:{})};
    function project(s,viewerId){
      const allocation=publicSelection.project(s,viewerId),roster=seats.map(m=>({id:m.id,name:m.displayName}));
      let board=null;
      if(s.board!==null){
        const visibility=policy.boardVisibility({...env,state:copyJson(s),viewerId});
        need(obj(visibility)&&['visiblePiece','pieceData','visibleCounter'].every(k=>typeof visibility[k]==='function'),'INVALID_BOARD_VISIBILITY_POLICY');
        board=boardRules.project(s.board,viewerId,visibility);
      }
      if(board&&edgeRules)board.edgeMarkers=edgeRules.project(s.edgeMarkers,viewerId,{presentMarker:(marker)=>policy.presentMarker({...env,marker,state:copyJson(s),viewerId})});
      const cards=s.identity===null?null:prepared(s).projectCards(identity(s),viewerId);
      const extra=copyJson(policy.projectExtra({...env,state:copyJson(s),viewerId}));need(obj(extra),'INVALID_EXTRA_PROJECTION');
      // Never spread private authoritative world/identity into view.
      return {publicSelection:allocation,...(consensus?{firstPlayerSelection:voteView(s)}:{}),roster,board,cards,phase:copyJson(s.phase),resources:s.accounts[viewerId]===undefined?null:copyJson(s.accounts[viewerId]),extra,...(deckSequences?{resolvingCards:deckSequences.project(s,content)}:{})};
    }
    return createProgramGame({actors,initialState:initial,programs,actions:[...setupDefs,...d.actions],offers,validate:valid,project,validateInteraction:ctx=>(!deckSequences||ctx.state.phase?.kind==='ended'||ctx.hasContinuation||Object.keys(ctx.state.deckResolution).length===0)&&(typeof policy.validateInteraction!=='function'||policy.validateInteraction({...ctx,...env})===true),...(outcomes?{afterPayment:ctx=>{checkOutcome('action-payment',ctx);observe('action-payment',ctx.before,ctx);}}:{}),terminal:s=>s.phase?.kind==='ended',...(actionQuotes?{actionQuotes}:{}),authorizeAction:({state,actorId,kind})=>state.identity===null?reservedKinds.includes(kind):!reservedKinds.includes(kind)&&policy.authorizeAction({state,actorId,kind,...env})===true,allowUndo:({state,actorId,pending})=>state.identity===null||policy.allowUndo({state,actorId,pending,...env})===true,...(typeof policy.sharedUndo==='function'?{sharedUndo:({state,kind})=>state.identity!==null&&policy.sharedUndo({state,kind,...env})===true}:{}),resources:{key:'accounts',rules:resourceRules},randomIndex});
  }
  return Object.freeze({gameId:d.gameId,version:d.version,createEngine});
}
