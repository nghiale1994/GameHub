import factoryCatalog from './content/factory-catalog-v1.json' with {type:'json'};
import {RuleError} from '../../rule-engine/index.js';
import {copyJson} from '../../engine/codec.js';
import {companyBoardSupply,companyBoardMarkerView,companySourceCell,companyLocationId} from './company-board-setup.js';
import {companyEnclosures,companyMachineForecast,companyMechDestinations,companyPollutionRays,planCompanyEngineBeat} from './company-machine-geometry.js';

const key='dotwMachine',meta=s=>s.extra.dotwCompanyBoard;
const name=x=>'company-machine-'+x,apply=(h,args={})=>({op:'apply',handler:name(h),args}),call=p=>({op:'call',program:p}),branch=(p,t,e)=>({op:'branch',predicate:name(p),then:name(t),...(e?{else:name(e)}:{})});
const pub=(c,kind,payload)=>c.emit({kind,audience:{type:'public'},payload});
const need=(ok,code)=>{if(!ok)throw new RuleError(code);};
const zone=(id,visibility,shuffle=false,cards=[])=>({id,visibility,shuffle,cards});
const recipe=cards=>cards.map(definitionId=>({definitionId,count:1}));
const machineTypes=['reboot','pollution','pollution','mechs','mechs','construction','construction'];
const labels={reboot:'Khởi động lại',pollution:'Ô nhiễm',mechs:'Cơ giáp',construction:'Xây dựng'};
const descriptions={reboot:'Đổi hướng Máy.',pollution:'Phát tán 6 ô nhiễm từ lò nung.',mechs:'Triển khai cơ giáp và truy đuổi thủ lĩnh.',construction:'Tiến động cơ hai nhịp, xây nhà máy tại các ô bị bao kín.'};
const hardDescriptions={reboot:' Rút thêm 1 lá Máy.',pollution:' Thêm 3 ô nhiễm vào thang độc tố.',mechs:' Thêm 1 cơ giáp tại thủ lĩnh của lượt này (hoặc cổng Lõi).',construction:' Thêm 1 cơ giáp ở lò nung cuối cùng (hoặc cổng Lõi).'};
const machines=machineTypes.flatMap((type,i)=>[false,true].map(hard=>({id:'machine-'+(i+1)+(hard?'-hard':'-base'),type,hard,label:labels[type]+(hard?' · khó':''),description:descriptions[type]+(hard?hardDescriptions[type]:'')})));
const factoryTypes={'Armory':['armory','Kho vũ khí','Triển khai thêm 1 cơ giáp.'],'Engine Depot':['depot','Kho động cơ','Tiến hai động cơ một nhịp; không xây thêm nhà máy.'],'Chemical Plant':['chemical','Nhà máy hóa chất','Thêm 3 ô nhiễm vào thang độc tố.'],'Surveillance Outpost':['surveillance','Trạm giám sát','Mỗi phe chưa vào Lõi đưa một Thủ vệ vào Đã dùng.']};
const factories=factoryCatalog.cards.map(row=>{const [type,label,description]=factoryTypes[row.type];return {id:'factory-'+row.number,number:row.number,type,label:label+' #'+row.number,description};});
const machineById=new Map(machines.map(x=>[x.id,x])),factoryById=new Map(factories.map(x=>[x.id,x]));
export function companyMachineRecipe(hardCount,randomIndex){
  need(Number.isInteger(hardCount)&&hardCount>=0&&hardCount<=7,'INVALID_DOTW_DIFFICULTY');
  const pool=[0,1,2,3,4,5,6],selected=new Set();
  for(let i=0;i<hardCount;i++){const j=pool.length===1?0:randomIndex({epoch:0,slot:'dotw-difficulty-'+i,upperBound:pool.length});need(Number.isInteger(j)&&j>=0&&j<pool.length,'INVALID_DOTW_DIFFICULTY_SAMPLE');selected.add(pool.splice(j,1)[0]);}
  return machineTypes.map((_,i)=>'machine-'+(i+1)+(selected.has(i)?'-hard':'-base'));
}
const hardIds=machines.filter(m=>m.hard).map(m=>m.id);
export function companyMachineCatalog(){return copyJson({machines,factories});}
// Which 7 cards this room plays with, in printed order: the draw order stays hidden.
function roomMachineDeck(s){
  if(!s.identity)return null;
  const inRoom=new Set(Object.values(s.identity.cards).map(c=>c.definitionId));
  return machines.filter(m=>inRoom.has(m.id)).map(m=>m.id);
}
const shared=(s,id)=>s.identity.sharedZones[id],definition=(s,c)=>s.identity.cards[c].definitionId;
const current=(s,lane)=>s.deckResolution[lane]?.cardId;
const activeMachine=s=>machineById.get(definition(s,s.zones[shared(s,'machine-child')][0]??current(s,'machine')));
const activeFactory=s=>factoryById.get(definition(s,current(s,'factory')));
const position=(s,a)=>s.board.pieces.find(p=>p.definitionId==='organizer'&&p.ownerId===a)?.tileId;
const furnace=s=>s.board.pieces.find(p=>p.definitionId==='furnace');
const hasFactory=(s,t)=>s.board.pieces.some(p=>p.tileId===t&&p.definitionId==='factory');
const order=(s,a)=>{const all=s.identity.assignments.map(x=>x.actorId),i=all.indexOf(a);return [...all.slice(i),...all.slice(0,i)].filter(a=>position(s,a)!=='core');};
const assign=(s,a)=>s.identity.assignments.find(x=>x.actorId===a);

export function addCompanyMachineDefinition(definition,deck){
  const d=copyJson(definition),p=d.programs.programs;
  d.content.collections.cards.push(...machines.map(m=>({id:m.id,label:m.label,description:m.description,data:{type:m.type,hard:m.hard},abilities:[{id:'resolve',trigger:'machine',program:name(m.type+(m.hard?'-hard':''))}]})),...factories.map(f=>({id:f.id,label:f.label,description:f.description,data:{type:f.type,number:f.number},abilities:[{id:'resolve',trigger:'factory',program:name('factory-'+f.type)}]})));
  d.triggerIds.push('machine','factory');
  d.setup.shared.zones.push(zone('machine-deck','count',true,recipe(deck)),zone('machine-active','public'),zone('machine-discard','public'),zone('machine-child','public'),zone('factory-deck','count',true,recipe(factories.map(f=>f.id))),zone('factory-active','public'),zone('factory-discard','public'));
  d.deckSequences=[{id:'machine',source:'machine-deck',active:'machine-active',discard:'machine-discard',cardDefinitions:machines.map(m=>m.id),trigger:'machine',refill:'shuffle',empty:'reject'},{id:'factory',source:'factory-deck',active:'factory-active',discard:'factory-discard',cardDefinitions:factories.map(f=>f.id),trigger:'factory',refill:'shuffle',empty:'reject'}];
  p[name('turn')]=[call('deck-run-machine'),apply('refill-machine')];
  p[name('reboot')]=[apply('reboot')];
  p[name('reboot-hard')]=[apply('reboot'),apply('child-open'),branch('child-pollution','child-pollution','child-not-pollution'),apply('child-close')];
  // The exact deck has one Reboot; the child cannot be another Reboot.
  p[name('child-not-pollution')]=[branch('child-mechs','child-mechs','child-construction')];
  for(const t of ['pollution','mechs','construction']){
    p[name('child-'+t)]=[call(name(t)),branch('is-hard',t+'-extra')];
    p[name(t+'-hard')]=[call(name(t)),call(name(t+'-extra'))];
  }
  p[name('pollution')]=[apply('pollution',{count:6,direct:false})];p[name('pollution-single')]=[apply('pollution',{count:1,direct:true})];p[name('pollution-shift')]=[apply('pollution-shift')];p[name('pollution-extra')]=[apply('pollution',{count:3,direct:true})];
  p[name('mechs')]=[apply('mechs')];p[name('mechs-extra')]=[apply('deploy-origin')];
  p[name('construction')]=[apply('beat'),apply('beat'),apply('freeze'),{op:'choose-order',provider:name('factory-order'),program:name('build'),empty:'skip',target:'tile',prompt:'Chọn ô tiếp theo trong các ô đã bao kín để xây nhà máy',warning:'Thứ tự xây được xác nhận ngay, không thể hoàn tác.'},apply('finalize')];
  p[name('construction-extra')]=[apply('deploy-furnace')];
  p[name('build')]=[apply('build'),call('deck-run-factory'),apply('build-complete')];
  for(const t of Object.values(factoryTypes).map(t=>t[0]))p[name('factory-'+t)]=[apply('factory-common'),...(t==='surveillance'?[{op:'each',list:name('surveillance-actors'),program:name('surveillance')}]:[apply('factory-'+t)])];
  p[name('surveillance')]=[branch('surveillance-hand','surveillance-choice','surveillance-deck')];
  p[name('surveillance-choice')]=[{op:'choose',provider:name('surveillance-options'),program:name('surveillance-chosen'),undo:'allow',single:'prompt',empty:'reject',presentation:{target:'list',prompt:'Chọn một Thủ vệ đưa vào Đã dùng'}}];
  p[name('surveillance-chosen')]=[apply('surveillance-chosen')];p[name('surveillance-deck')]=[apply('surveillance-deck')];
  return {definition:d,difficulty:{zone:'machine-deck',hardCards:hardIds}};
}
export function bindCompanyMachine({definition,policy,bindings,difficulty}){
  return {definition,bindings,difficulty,policy:{...policy,
    initialExtra(env){return {...policy.initialExtra(env),[key]:{batch:[],completed:[],build:null}};},
    validateExtra(ctx){const {[key]:v,...extra}=ctx.state.extra,s=ctx.state;if(!v||!Array.isArray(v.batch)||!Array.isArray(v.completed)||new Set(v.batch).size!==v.batch.length||new Set(v.completed.map(x=>x.tile)).size!==v.completed.length||!v.batch.every(t=>typeof t==='string')||!v.completed.every(x=>v.batch.includes(x.tile)&&Number.isInteger(x.number)&&x.number>=1&&x.number<=12)||(v.build!==null&&!v.batch.includes(v.build))||v.loss!==undefined&&(s.phase?.outcome!=='supply-shortage'||!['mech','pollution','wall','factory'].includes(v.loss.resource)||!(v.loss.required>v.loss.available&&v.loss.available>=0)))return false;
      if(s.identity){const child=s.zones[shared(s,'machine-child')];if(child.length>1||child.length&&(!current(s,'machine')||machineById.get(definitionId(s,current(s,'machine')))?.type!=='reboot'||!machineById.get(definitionId(s,current(s,'machine')))?.hard||machineById.get(definitionId(s,child[0]))?.type==='reboot'))return false;const m=meta(s);if(m&&s.phase.kind!=='ended'&&(m.toxicTrack>=6||m.reservedPollution!==0))return false;}
      return policy.validateExtra({...ctx,state:{...s,extra}})===true;},
    projectExtra(ctx){const {state:s}=ctx,{[key]:v,...extra}=s.extra;let child=null;if(s.identity){const id=s.zones[shared(s,'machine-child')][0];if(id){const d=machineById.get(definitionId(s,id));child={sequenceId:'machine-child',actorId:s.deckResolution.machine.actorId,card:{id,definitionId:d.id,label:d.label,description:d.description}};}}return {...policy.projectExtra({...ctx,state:{...s,extra}}),machineChild:child,...(v?.loss?{machineLoss:{...v.loss}}:{}),machineCatalog:companyMachineCatalog(),machineDeck:roomMachineDeck(s),machineForecast:meta(s)&&['collect','act'].includes(s.phase?.phaseId)?companyMachineForecast(s):null};},
    handlers(env){
      const h=policy.handlers(env),rules=s=>env.getPrepared(s).cardRules;
      const defId=(s,id)=>s.identity.cards[id].definitionId;
      function lose(c,outcome,detail){pub(c,'DOTW_MACHINE_LOSS',{outcome,...detail});const r=env.phaseRules.finish(c.state.phase,outcome);c.state.phase=r.cycle;c.lock('terminal');pub(c,r.event.kind,r.event.payload);}
      const ended=s=>s.phase.kind==='ended';
      function requireSupply(c,resource,count){const available=companyBoardSupply(c.state)[resource];if(available<count){const detail={resource,required:count,available};c.state.extra[key].loss=detail;lose(c,'supply-shortage',detail);return false;}return true;}
      function counter(c,t,id,n,route={}){const s=c.state,before=s.board.cells[t].counters[id];s.board=env.boardRules.setCounter(s.board,{tileId:t,counterId:id,value:n});pub(c,'CELL_COUNTER_CHANGED',{tileId:t,counterId:id,before,after:n,...route});}
      function deploy(c,tiles){if(!requireSupply(c,'mech',tiles.length))return false;for(const t of tiles)counter(c,t,'mech',c.state.board.cells[t].counters.mech+1);return true;}
      function moveFurnace(c,t){const s=c.state,p=furnace(s);if(p.tileId===t)return;s.board=env.boardRules.relocate(s.board,{pieceId:p.id,to:t}).state;pub(c,'PIECE_RELOCATED',{pieceId:p.id,definitionId:'furnace',from:p.tileId,to:t});}
      function track(c,n,from=null){const m=meta(c.state),before=m.toxicTrack;m.toxicTrack+=n;pub(c,'DOTW_TOXIC_CHANGED',{before,after:m.toxicTrack,...(from?{from}:{})});}
      function spread(c,direct,count,disaster=false){
        const s=c.state,m=meta(s),origin=furnace(s).tileId,rays=companyPollutionRays(origin);let placed=0;
        for(let i=0;i<count&&!ended(s);i++){
          const target=direct?null:rays[i].find(t=>t!=='core'&&!hasFactory(s,t)&&s.board.cells[t].counters.pollution<3);
          m.reservedPollution--;
          if(target){placed++;counter(c,target,'pollution',s.board.cells[target].counters.pollution+1,{from:origin});}
          else {
            track(c,1,direct?null:origin);
            if(m.toxicTrack===6){
              if(disaster&&i===5&&placed===0){lose(c,'toxic-no-progress',{track:6});return;}
              toxic(c);
            }
          }
        }
        if(disaster&&!ended(s))pub(c,'DOTW_TOXIC_COMPLETED',{placed,track:m.toxicTrack});
      }
      function toxic(c){const m=meta(c.state);track(c,-6);m.reservedPollution+=6;pub(c,'DOTW_TOXIC_TRIGGERED',{furnace:furnace(c.state).tileId});spread(c,false,6,true);}
      function pollution(c,n,direct){if(!requireSupply(c,'pollution',n))return;meta(c.state).reservedPollution+=n;pub(c,'DOTW_POLLUTION_RESERVED',{count:n});spread(c,direct,n);}
      function beat(c){const s=c.state;if(!requireSupply(c,'wall',2))return;const moves=planCompanyEngineBeat(s);if(!moves){lose(c,'engine-reroute-impossible',{});return;}
        const old=s.edgeMarkers.filter(m=>m.definitionId==='engine'),last=Math.max(0,...s.edgeMarkers.filter(m=>m.definitionId==='wall').map(m=>Number(m.id.slice(5))));
        const newWalls=old.map((m,i)=>({id:'wall-'+(last+i+1),definitionId:'wall',edgeId:m.edgeId,ownerId:null,data:{breachedBy:null}}));
        s.edgeMarkers=env.edgeRules.initial([...s.edgeMarkers.filter(m=>m.definitionId!=='engine'),...newWalls,...moves]);
        const markers=env.edgeRules.project([...newWalls,...moves],null,{presentMarker:m=>companyBoardMarkerView(m,definition,s)});
        pub(c,'DOTW_ENGINE_BEAT',{markers});

      }
      function refill(c,from,to,seq){const s=c.state;if(s.zones[to].length||!s.zones[from].length)return;const count=s.zones[from].length;s.zones=rules(s).refill(s.zones,{from,to});if(count>1)s.zones=rules(s).shuffle(s.zones,{zone:to,slotPrefix:'machine-refill-'+s.rng.ordinal++,sample:c.sample});pub(c,'DECK_REFILLED',{sequenceId:seq,count,shuffled:count>1});}
      function childCard(s){const id=s.zones[shared(s,'machine-child')][0],d=machineById.get(defId(s,id));return {sequenceId:'machine-child',actorId:s.deckResolution.machine.actorId,card:{id,definitionId:d.id,label:d.label,description:d.description}};}
      function exhaust(c,chosen){const s=c.state,a=c.binding.iteration.value,z=assign(s,a).zones;let from=z.hand;
        if(!chosen){from=z.deck;refill(c,z.used,z.deck,'defenders');need(s.zones[from].length,'DOTW_DEFENDER_SOURCE_EXHAUSTED');chosen=s.zones[from][0];}
        need(s.zones[from].includes(chosen),'INVALID_SURVEILLANCE_CARD');s.zones=rules(s).move(s.zones,{from,to:z.used,cardId:chosen}).zones;pub(c,'DOTW_SURVEILLANCE_EXHAUSTED',{actorId:a,count:1});
        c.emit({kind:'CARD_MOVED',audience:{type:'controllers',ids:[a]},payload:{actorId:a,cardId:chosen,from,to:z.used}});
      }
      const effects={
        [name('refill-machine')]:c=>refill(c,shared(c.state,'machine-discard'),shared(c.state,'machine-deck'),'machine'),
        [name('reboot')]:c=>{const m=meta(c.state);m.machineDirection=m.machineDirection==='RIGHT'?'LEFT':'RIGHT';pub(c,'DOTW_DIRECTION_CHANGED',{direction:m.machineDirection});},
        [name('child-open')]:c=>{const s=c.state,from=shared(s,'machine-deck'),to=shared(s,'machine-child');refill(c,shared(s,'machine-discard'),from,'machine');need(s.zones[from].length&&!s.zones[to].length,'INVALID_MACHINE_CHILD');pub(c,'DECK_DRAW_STARTED',{sequenceId:'machine-child',actorId:c.binding.actorId});s.zones=rules(s).draw(s.zones,{from,to}).zones;need(activeMachine(s).type!=='reboot','REBOOT_DUPLICATE');pub(c,'DECK_CARD_REVEALED',childCard(s));},
        [name('child-close')]:c=>{const s=c.state,card=childCard(s);s.zones=rules(s).move(s.zones,{from:shared(s,'machine-child'),to:shared(s,'machine-discard'),cardId:card.card.id}).zones;pub(c,'DECK_CARD_RESOLVED',card);},
        [name('pollution')]:c=>pollution(c,c.args.count,c.args.direct),
        // Dragonfly: everything on one tile moves on in one direction, by the spreading rules.
        [name('pollution-shift')]:c=>{
          const s=c.state,m=meta(s),{id:to,data:{from}}=c.binding.choice.option,rays=companyPollutionRays(from),ray=rays.find(r=>r[0]===to),count=s.board.cells[from]?.counters.pollution;
          need(ray&&to!=='core'&&from!=='core'&&count>0,'INVALID_POLLUTION_SHIFT');const route={moved:true,actorId:c.binding.actorId};
          m.reservedPollution+=count;counter(c,from,'pollution',0,route);
          for(let i=0;i<count&&!ended(s);i++){
            const target=ray.find(t=>t!=='core'&&!hasFactory(s,t)&&s.board.cells[t].counters.pollution<3);m.reservedPollution--;
            if(target)counter(c,target,'pollution',s.board.cells[target].counters.pollution+1,{...route,from});
            else{track(c,1,from);if(m.toxicTrack===6)toxic(c);}
          }
        },
        [name('mechs')]:c=>{const s=c.state;if(!deploy(c,companyMechDestinations(s)))return;for(const a of order(s,c.binding.actorId)){const t=position(s,a),sources=companySourceCell(t).neighbors.filter(Boolean).map(companyLocationId).filter(x=>x!=='core'&&s.board.cells[x].counters.mech>0&&!s.board.pieces.some(p=>p.definitionId==='organizer'&&p.tileId===x&&p.ownerId!==a));for(const x of sources)counter(c,x,'mech',s.board.cells[x].counters.mech-1,{to:t});if(sources.length)counter(c,t,'mech',s.board.cells[t].counters.mech+sources.length);pub(c,'DOTW_PURSUIT',{actorId:a,target:t,sources});}},
        [name('deploy-origin')]:c=>{const s=c.state,t=position(s,c.binding.actorId);deploy(c,[t==='core'?meta(s).gateLocation:t]);},
        [name('deploy-furnace')]:c=>{const s=c.state,t=furnace(s).tileId;deploy(c,[t==='core'?meta(s).gateLocation:t]);},
        [name('beat')]:beat,
        [name('freeze')]:c=>{const x=c.state.extra[key];x.batch=companyEnclosures(c.state);x.completed=[];x.build=null;pub(c,'DOTW_ENCLOSURES_FROZEN',{tiles:x.batch});},
        [name('build')]:c=>{const s=c.state,x=s.extra[key],t=c.binding.choice.option.id;need(x.batch.includes(t)&&!hasFactory(s,t),'INVALID_FACTORY_TARGET');if(!requireSupply(c,'factory',1))return;x.build=t;const id='factory-built-'+s.rng.ordinal++;s.board=env.boardRules.addPiece(s.board,{id,definitionId:'factory',tileId:t,ownerId:null,data:{}});pub(c,'PIECE_PLACED',{pieceId:id,definitionId:'factory',tileId:t,ownerId:null});},
        [name('factory-common')]:c=>{const s=c.state,t=s.extra[key].build,f=activeFactory(s);need(t&&f,'INVALID_FACTORY_RESOLUTION');s.extra[key].completed.push({tile:t,number:f.number});moveFurnace(c,t);while(s.board.cells[t].counters.pollution&&!ended(s)){counter(c,t,'pollution',s.board.cells[t].counters.pollution-1,{to:'toxic'});track(c,1,t);if(meta(s).toxicTrack===6)toxic(c);}if(!ended(s))deploy(c,[t]);},
        [name('factory-armory')]:c=>{deploy(c,[c.state.extra[key].build]);},
        [name('factory-depot')]:beat,
        [name('factory-chemical')]:c=>pollution(c,3,true),
        [name('build-complete')]:c=>{c.state.extra[key].build=null;},
        [name('finalize')]:c=>{const x=c.state.extra[key];if(x.completed.length)moveFurnace(c,x.completed.reduce((best,f)=>f.number>best.number?f:best).tile);x.batch=[];x.completed=[];x.build=null;},
        [name('surveillance-chosen')]:c=>exhaust(c,c.binding.choice.option.id),
        [name('surveillance-deck')]:c=>exhaust(c,null)
      };
      return {...h,effects:{...h.effects,...effects},predicates:{...h.predicates,[name('child-pollution')]:({state})=>activeMachine(state).type==='pollution',[name('child-mechs')]:({state})=>activeMachine(state).type==='mechs',[name('is-hard')]:({state})=>activeMachine(state).hard,[name('surveillance-hand')]:({state,binding})=>state.zones[assign(state,binding.iteration.value).zones.hand].length>0},lists:{...h.lists,[name('surveillance-actors')]:({state,binding})=>order(state,binding.actorId)},choices:{...h.choices,[name('factory-order')]:({state,binding})=>({ownerId:binding.actorId,options:state.extra[key].batch.map(id=>({id,label:'Ô '+id}))}),[name('surveillance-options')]:({state,binding})=>{const a=binding.iteration.value;return {ownerId:a,options:state.zones[assign(state,a).zones.hand].map(id=>({id,label:env.getContent().lookup('cards',defId(state,id)).label}))};}}};
    }
  }};
}
const definitionId=(s,id)=>s.identity.cards[id].definitionId;
