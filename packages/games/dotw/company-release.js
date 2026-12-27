import {createReferenceRandomIndex,createReferenceSeed} from '../../engine/reference-rng.js';
import {companyBoardSchema} from './company-board-setup.js';
import {bindCompanyGameplay} from './company-gameplay.js';
import {addCompanyMachineDefinition,bindCompanyMachine,companyMachineRecipe} from './company-machine.js';
import {createDotwMultiplayerRelease} from './multiplayer-release.js';
import {createDotwSoloRelease} from './solo-release.js';

export const DOTW_VERSION='0.1.0';
// The Critter Moon leader portraits were approved on 2026-12-26; they stay in the card art pack.
const version=DOTW_VERSION;
// Reading the two packs is up to the caller: files in Node, fetch in the host's browser.
export const companyAssetIds=(assetPack,cardArtPack)=>[...assetPack.assets.map(a=>a.id),...cardArtPack.assets.map(a=>a.id).filter(id=>id.startsWith('portrait-'))];
/** With {solo:true} the same content is bound for one person playing two factions. */
export function createCompanyDomain(assetIds,{solo=false}={}){return function companyDomainForSettings(settings,randomIndex=createReferenceRandomIndex(createReferenceSeed()),edition='standard'){
  const definition={schemaVersion:1,gameId:'dotw',version,assetIds,triggerIds:[],board:companyBoardSchema(version),resources:{},
    phases:{roundPhases:[{id:'collect',undoOnEnter:'lock'},{id:'reveal',undoOnEnter:'lock'}],turnPhases:[{id:'act',undoOnEnter:'allow'},{id:'auto',undoOnEnter:'lock'}],maxRounds:null,...(solo?{singleTurnRounds:true}:{})},
    setup:{schemaVersion:1,id:'dotw-company-setup',version,turnOrder:'consensus-first',shared:{pieces:[],terrainOverrides:{},counterOverrides:{},zones:[],deals:[]},profiles:[]},
    content:{schemaVersion:1,gameId:'dotw',version,collections:{pieces:[],cards:[]}},programs:{schemaVersion:1,id:'dotw-company-programs',version,programs:{}},actions:[]};
  const policy={
    selectionOptions:({profiles})=>profiles.map(p=>p.optionId),optionLabel:x=>x,handlers:()=>({}),authorizeAction:({state,actorId})=>state.phase.active===actorId,allowUndo:()=>true,
    initialExtra:()=>({knownUsed:[]}),validateExtra:({state})=>Object.keys(state.extra).length===1&&Array.isArray(state.extra.knownUsed)&&new Set(state.extra.knownUsed).size===state.extra.knownUsed.length,
    boardVisibility:()=>({visiblePiece:()=>true,pieceData:p=>p.data,visibleCounter:()=>true}),
    present:({payload})=>[{audience:{type:'public'},payload}],presentBoard:()=>[],
    projectExtra:({state,viewerId})=>({publicResources:state.accounts,breaches:state.identity?Object.fromEntries(state.identity.assignments.map(a=>[a.actorId,state.edgeMarkers.filter(m=>m.definitionId==="wall"&&m.data.breachedBy===a.actorId).length])):{},usedCards:state.identity?Object.fromEntries(state.identity.assignments.map(a=>[a.actorId,state.zones[a.zones.used].filter(id=>solo||a.actorId===viewerId||state.extra.knownUsed.includes(id)).map(id=>({id,definitionId:state.identity.cards[id].definitionId}))])):{}}),
    digitalCanEndActions:()=>true
  };
  const machine=addCompanyMachineDefinition(definition,companyMachineRecipe(settings.hardMachineCards,randomIndex));
  const domain=bindCompanyGameplay({definition:machine.definition,policy,bindings:{automaticProgram:'company-machine-turn',...(solo?{solo:true}:{})},machineDeckSequence:'machine',edition});
  const full=bindCompanyMachine({...domain,difficulty:machine.difficulty}),old=full.policy.handlers;
  full.policy.handlers=env=>{
    const h=old(env);
    const prune=s=>{if(s.identity){const used=new Set(s.identity.assignments.flatMap(a=>s.zones[a.zones.used]));s.extra.knownUsed=s.extra.knownUsed.filter(id=>used.has(id));}};
    return {...h,effects:Object.fromEntries(Object.entries(h.effects).map(([id,fn])=>[id,c=>{
      const s=c.state;prune(s);const active=s.identity?s.identity.assignments.flatMap(a=>s.zones[a.zones.active]):[];
      const result=fn(c);prune(s);
      if(s.identity){const used=new Set(s.identity.assignments.flatMap(a=>s.zones[a.zones.used]));for(const id of active)if(used.has(id)&&!s.extra.knownUsed.includes(id))s.extra.knownUsed.push(id);}
      return result;
    }]))};
  };
  return full;
};}
export const createDotwSolo=(assetPack,cardArtPack)=>createDotwSoloRelease({version,domainForSettings:createCompanyDomain(companyAssetIds(assetPack,cardArtPack),{solo:true})});
export const createDotwRelease=(assetPack,cardArtPack)=>createDotwMultiplayerRelease({version,domainForSettings:createCompanyDomain(companyAssetIds(assetPack,cardArtPack))});
