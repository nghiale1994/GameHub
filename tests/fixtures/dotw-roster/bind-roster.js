import {copyJson} from '../../../packages/engine/codec.js';
import {RuleError} from '../../../packages/rule-engine/index.js';
import {passiveTriggerProvider} from '../../../packages/games/dotw/passive-sources.js';
import {originalRoster,rosterResources,rosterVersion,startingHandSize} from './roster-v1.js';

const prefix='dotw-roster-', reveal=prefix+'reveal', setup=prefix+'setup', auto=prefix+'turn-end';
const apply=(handler,args)=>({op:'apply',handler,args});
const call=program=>({op:'call',program});
const pub=(emit,kind,payload)=>emit({kind,audience:{type:'public'},payload});
const need=(condition,code)=>{if(!condition)throw new RuleError(code);};
const labels={ap:'AP',hp:'Sinh lực',guard:'Bảo hộ',supply:'Tiếp tế',focus:'Tập trung'};
const resourceLabel=r=>labels[r];
const description=e=>{
  const gain='+'+e.amount+' '+resourceLabel(e.resource);
  switch(e.kind){
    case 'gain':return gain;
    case 'choice':return 'Chọn +'+e.amount+' '+e.resources.map(resourceLabel).join(' hoặc ');
    case 'aid':return 'Chọn một đồng đội nhận '+gain+' (chỉ còn mình: nhận cho mình)';
    case 'trade':return 'Có thể tiêu 1 Tiếp tế để nhận '+gain;
    case 'low-health':return 'Nếu Sinh lực không quá 3, '+gain;
    case 'initiative':return 'Chọn phe đang tham gia để đứng đầu thứ tự lượt hiện tại';
    case 'passive':return 'Bắt buộc trước bước tự động '+(e.scope==='owner'?'của mình':'của mỗi phe')+': phe đang tới lượt nhận '+gain;
    default:throw new RuleError('UNKNOWN_ROSTER_EFFECT');
  }
};
const zone=(id,visibility,shuffle=false)=>({id,visibility,shuffle,cards:[]});
const recipe=cards=>cards.map(c=>({definitionId:c.id,count:1}));
const activeActors=s=>s.phase.order.filter(a=>!s.phase.retired?.includes(a));
const assignment=(s,a)=>s.identity.assignments.find(x=>x.actorId===a);
const own=({binding})=>binding.actorId;
const option=({binding})=>binding.choice.option.id;

/** Test-only fixture: exercises the production authority; not product content.
 * Board, actions, machine procedures and victory rules are deliberately
 * supplied by the domain, never inferred from the roster or UI. */
export function bindTestDotwRoster({definition,policy,bindings,piecesForLeader,extraBalancesForLeader}){
  const d=copyJson(definition), b=copyJson(bindings), factions=originalRoster();
  need(d.gameId==='dotw'&&d.content.gameId==='dotw'&&typeof piecesForLeader==='function'&&typeof policy.handlers==='function','INVALID_ORIGINAL_ROSTER_DOMAIN');
  need(Object.keys(b).every(k=>['automaticProgram','beforeSelectionProgram','afterRevealProgram','initialPlacement'].includes(k))&&typeof b.automaticProgram==='string','INVALID_ORIGINAL_ROSTER_BINDINGS');
  need(!Object.keys(d.programs.programs).some(k=>k.startsWith(prefix))&&!d.triggerIds.some(k=>k.startsWith(prefix))&&['factions','leaders'].every(k=>(d.content.collections[k]??[]).length===0),'ORIGINAL_ROSTER_COLLISION');
  // Do not silently override incompatible game-authored resources.
  for(const [id,rule] of Object.entries(d.resources)){
    if(Object.hasOwn(rosterResources,id))need(rule.min===rosterResources[id].min&&rule.max===rosterResources[id].max,'ORIGINAL_ROSTER_RESOURCE_MISMATCH');
  }
  d.resources={...d.resources,...copyJson(rosterResources)};
  const extraResourceIds=Object.keys(d.resources).filter(id=>!Object.hasOwn(rosterResources,id));
  need(!extraResourceIds.length||typeof extraBalancesForLeader==='function','ORIGINAL_ROSTER_EXTRA_BALANCE_REQUIRED');
  function balances(factionId,leaderId){
    const extra=extraResourceIds.length?copyJson(extraBalancesForLeader({factionId,leaderId})):{};
    need(extra&&Object.keys(extra).length===extraResourceIds.length&&extraResourceIds.every(id=>Object.hasOwn(extra,id)&&Number.isSafeInteger(extra[id])&&extra[id]>=d.resources[id].min&&extra[id]<=d.resources[id].max),'INVALID_ORIGINAL_ROSTER_EXTRA_BALANCES');
    return {...extra,ap:0,hp:4,guard:0,supply:1,focus:0};
  }
  // Board adapter supplies only piece placement; deck recipe and balances are single-source.
  const cards=[],leaders=[],groups=[],profiles=[],passives=[],programs={};
  const p=name=>prefix+name;
  const choice=(id,e)=>({
    op:'choose',provider:p(e.kind),program:p(id+'-answer'),args:e,undo:'allow',single:'auto',empty:'reject',
    presentation:{target:'list',prompt:description(e)}
  });
  function effects(id,list,trigger){
    const instructions=[];
    for(const [index,e] of list.entries()){
      const eid=id+'-'+index;
      if(e.kind==='passive'){
        need(trigger===reveal,'INVALID_ROSTER_PASSIVE');
        const program=p(eid+'-passive');
        programs[program]=[apply(p('gain-affected'),e)];
        passives.push({id:eid,cardDefinitionId:id,modifierIds:[],scope:e.scope,liveZones:['active'],label:description(e),triggers:[{event:auto,program}]});
      }else if(['choice','aid','trade','initiative'].includes(e.kind)){
        instructions.push(choice(eid,e));
        programs[p(eid+'-answer')]=[apply(p(e.kind+'-answer'),e)];
      }else{
        need(['gain','low-health'].includes(e.kind),'UNKNOWN_ROSTER_EFFECT');
        instructions.push(apply(p(e.kind),e));
      }
    }
    return instructions;
  }
  function createCard(c,factionId){
    const program=p(c.id);
    programs[program]=[apply('resource-set',{values:[{actorId:{$ref:'binding.actorId'},resourceId:'ap',value:c.ap}]}),...effects(c.id,c.effects,reveal)];
    const passiveIds=passives.filter(x=>x.cardDefinitionId===c.id);
    cards.push({id:c.id,label:c.label,description:[c.ap+' AP khi lật',...c.effects.map(description)].join('. ')+'.',
      data:{factionId,ap:c.ap,rosterVersion},abilities:[{id:'reveal',trigger:reveal,program},...passiveIds.map((r,i)=>({id:'passive-'+i,trigger:auto,program:r.triggers[0].program}))]});
  }
  for(const f of factions){
    const fp=p(f.id);
    programs[fp]=effects(f.id,[f.setup],setup);
    groups.push({id:f.id,label:f.label,description:'Khi thiết lập: '+description(f.setup),data:{baseDeck:recipe(f.base)},abilities:[{id:'start',trigger:setup,program:fp}]});
    for(const c of f.base)createCard(c,f.id);
    for(const l of f.leaders){
      const lp=p(l.id);
      programs[lp]=effects(l.id,[l.setup],setup);
      leaders.push({id:l.id,label:l.label,description:'Khi thiết lập: '+description(l.setup),data:{factionId:f.id,deck:recipe(l.cards)},abilities:[{id:'start',trigger:setup,program:lp}]});
      for(const c of l.cards)createCard(c,f.id);
      profiles.push({optionId:l.id,group:f.id,balances:balances(f.id,l.id),
        pieces:copyJson(piecesForLeader({factionId:f.id,leaderId:l.id})),zones:[zone('deck','count',true),zone('hand','owner'),zone('active','public'),zone('used','count'),zone('fallen','public')],
        deals:[{from:'deck',to:'hand',count:startingHandSize}]});
    }
  }
  const ids=cards.map(c=>c.id);
  need(new Set(ids).size===ids.length&&!d.content.collections.cards.some(c=>ids.includes(c.id)),'ORIGINAL_ROSTER_CARD_COLLISION');
  d.content.collections={...d.content.collections,factions:groups,leaders,cards:[...d.content.collections.cards,...cards]};
  d.setup.profiles=profiles;
  d.triggerIds.push(reveal,setup,auto);
  programs[p('round-open')]=[...(b.beforeSelectionProgram?[call(b.beforeSelectionProgram)]:[]),apply(p('refresh-hand'),{})];
  programs[p('activate')]=[apply(p('activate-cards'),{}),...(b.afterRevealProgram?[call(b.afterRevealProgram)]:[])];
  programs[p('automatic')]=[{op:'trigger',provider:passiveTriggerProvider,programs:passives.flatMap(r=>r.triggers.map(t=>t.program)),
    order:'live',missing:'skip',visibility:'public',args:{event:auto,affectedActorId:{$ref:'binding.actorId'}}},call(b.automaticProgram)];
  d.programs.programs={...d.programs.programs,...programs};
  const wrapped={...policy,handlers(env){
    const h=policy.handlers(env);
    need(Object.values(h).every(g=>Object.keys(g).every(k=>!k.startsWith(prefix))),'ORIGINAL_ROSTER_HANDLER_COLLISION');
    function change(ctx,actorId,r,amount){
      const {state,emit}=ctx, rule=rosterResources[r],before=state.accounts[actorId][r];
      const value=Math.max(rule.min,Math.min(rule.max,before+amount));
      const result=env.resourceRules.set(state.accounts,[{actorId,resourceId:r,value}]);
      state.accounts=result.accounts;
      if(value!==before)pub(emit,'RESOURCE_CHANGED',result.changes[0]);
    }
    const teammates=(state,actorId)=>activeActors(state).filter(a=>a!==actorId);
    const actorOption=a=>({id:a,label:env.members.find(m=>m.id===a).displayName});
    const effects={
      [p('gain')]:c=>change(c,own(c),c.args.resource,c.args.amount),
      [p('low-health')]:c=>{if(c.state.accounts[own(c)].hp<=3)change(c,own(c),c.args.resource,c.args.amount);},
      [p('gain-affected')]:c=>change(c,c.binding.trigger.data.affectedActorId,c.args.resource,c.args.amount),
      [p('choice-answer')]:c=>{need(c.args.resources.includes(option(c)),'INVALID_ROSTER_CHOICE');change(c,own(c),option(c),c.args.amount);},
      [p('aid-answer')]:c=>{
        const others=teammates(c.state,own(c)),target=option(c);
        need((others.length?others:[own(c)]).includes(target),'INVALID_ROSTER_TARGET');
        change(c,target,c.args.resource,c.args.amount);
      },
      [p('trade-answer')]:c=>{
        if(option(c)==='skip')return;
        need(option(c)==='trade'&&c.state.accounts[own(c)].supply>=1,'INVALID_ROSTER_TRADE');
        change(c,own(c),'supply',-1);change(c,own(c),c.args.resource,c.args.amount);
      },
      [p('initiative-answer')]:c=>{
        const {state,emit}=c,target=option(c),order=state.phase.order;
        need(activeActors(state).includes(target),'INVALID_ROSTER_TARGET');
        const next=[target,...order.filter(a=>a!==target)];
        if(next.some((a,i)=>a!==order[i])){state.phase=env.phaseRules.reorder(state.phase,next);pub(emit,'TURN_ORDER_CHANGED',{order:next});}
      },
      [p('activate-cards')]:({state,emit})=>{
        const rules=env.getPrepared(state).cardRules;
        for(const {actorId,selected} of state.extra.dotwDigitalFlow.selection.participants){
          const z=assignment(state,actorId).zones;
          state.zones=rules.move(state.zones,{from:z.hand,to:z.active,cardId:selected}).zones;
          pub(emit,'CARD_MOVED',{actorId,cardId:selected,from:z.hand,to:z.active});
        }
      },
      [p('refresh-hand')]:({state,emit,sample})=>{
        const rules=env.getPrepared(state).cardRules;
        for(const actorId of state.phase.order){
          const z=assignment(state,actorId).zones;
          // Last round's active cards were public; never disclose a newly drawn identity.
          for(const cardId of [...state.zones[z.active]]){
            state.zones=rules.move(state.zones,{from:z.active,to:z.used,cardId}).zones;
            pub(emit,'CARD_MOVED',{actorId,cardId,from:z.active,to:z.used});
          }
          if(!activeActors(state).includes(actorId))continue;
          let drawn=0;
          while(state.zones[z.hand].length<startingHandSize){
            if(!state.zones[z.deck].length){
              if(!state.zones[z.used].length)break;
              state.zones=rules.refill(state.zones,{from:z.used,to:z.deck});
              state.zones=rules.shuffle(state.zones,{zone:z.deck,slotPrefix:'roster-refill-'+env.actors.indexOf(actorId),sample});
              pub(emit,'DIGITAL_HAND_REFILLED',{actorId,count:state.zones[z.deck].length});
            }
            state.zones=rules.draw(state.zones,{from:z.deck,to:z.hand}).zones;
            drawn++;
          }
          need(state.zones[z.hand].length>0,'DOTW_HAND_EXHAUSTED');
          if(drawn)pub(emit,'ROSTER_HAND_DRAWN',{actorId,count:drawn});
        }
      }
    };
    const choices={
      [p('choice')]:({binding,args})=>({ownerId:binding.actorId,options:args.resources.map(r=>({id:r,label:'+'+args.amount+' '+resourceLabel(r)}))}),
      [p('aid')]:({state,binding})=>{const a=binding.actorId,others=teammates(state,a);return {ownerId:a,options:(others.length?others:[a]).map(actorOption)};},
      [p('trade')]:({state,binding,args})=>({ownerId:binding.actorId,options:[{id:'skip',label:'Không tiêu Tiếp tế'},...(state.accounts[binding.actorId].supply>=1?[{id:'trade',label:'Tiêu 1 Tiếp tế: +'+args.amount+' '+resourceLabel(args.resource)}]:[])]}),
      [p('initiative')]:({state,binding})=>({ownerId:binding.actorId,options:activeActors(state).map(actorOption)})
    };
    return {...h,effects:{...h.effects,...effects},choices:{...h.choices,...choices}};
  }};
  return {definition:d,policy:wrapped,bindings:{...b,handZone:'hand',selectableCards:ids,revealTrigger:reveal,roster:{deckZone:'deck',setupTrigger:setup},
    beforeSelectionProgram:p('round-open'),afterRevealProgram:p('activate'),automaticProgram:p('automatic'),passiveBindings:passives}};
}
