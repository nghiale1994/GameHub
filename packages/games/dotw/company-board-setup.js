import geometry from './content/board-geometry-v1.json' with {type:'json'};
import {copyJson} from '../../engine/codec.js';
import {RuleError} from '../../rule-engine/index.js';
import {companyRosterData} from './company-roster.js';

const need=(ok,code)=>{if(!ok)throw new RuleError(code);};
const habitats=['R','N','DB','DL'];
const pairs=geometry.cells.map(c=>[c.id,c.id==='core'?'core':'loc-'+c.axial.map(n=>n<0?'n'+(-n):'p'+n).join('-')]);
const cellIds=new Map(pairs),sourceCells=new Map(geometry.cells.map(c=>[cellIds.get(c.id),c]));
const edgeIds=new Map(geometry.edges.map((e,i)=>[e.id,'edge-'+(i+1)]));
const sourceEdges=new Map(geometry.edges.map(e=>[edgeIds.get(e.id),e]));
const vertexIds=new Map(geometry.vertices.map((v,i)=>[v.id,'vertex-'+(i+1)]));
const ring=c=>Math.max(...c.axial.map(Math.abs),Math.abs(c.axial[0]+c.axial[1]));
const tileData=new Map(geometry.tiles.map(t=>[t.id,t]));
const root='dotw-map-setup',key='dotwCompanyBoard';
const pub=(emit,kind,payload)=>emit({kind,audience:{type:'public'},payload});
const asset=(d,id)=>d.assetIds.includes(id)?{assetId:id}:{};
const exactIds=(a,b)=>a.length===b.length&&new Set(a).size===a.length&&a.every(x=>b.includes(x));

export function companyBoardGeometry(){return copyJson(geometry);}
export const companyLocationId=id=>cellIds.get(id)??null;
export const companyGeometryEdgeId=id=>edgeIds.get(id)??null;
export const companySourceEdge=id=>sourceEdges.has(id)?copyJson(sourceEdges.get(id)):null;
export const companySourceCell=id=>sourceCells.has(id)?copyJson(sourceCells.get(id)):null;
export const companyRing=id=>sourceCells.has(id)?ring(sourceCells.get(id)):null;

export function companyBoardSchema(version){
  need(geometry.cells.length===37&&geometry.edges.length===132&&geometry.vertices.length===96&&geometry.slots.length===12&&geometry.tiles.length===12&&geometry.gateFixtures.length===6,'INVALID_COMPANY_GEOMETRY');
  return {
    topology:{schemaVersion:1,id:'dotw-d01-r1',version,tiles:geometry.cells.map(c=>({id:cellIds.get(c.id),label:c.id==='core'?'Lõi':c.id.slice(2),x:c.axial[0],y:c.axial[1],terrainId:c.id==='core'?'core':'R'})),
      edges:geometry.edges.filter(e=>e.cells.length===2).map(e=>({id:edgeIds.get(e.id),from:cellIds.get(e.cells[0]),to:cellIds.get(e.cells[1]),kind:e.kind==='CORE'?'core-adjacent':'adjacent',cost:1,bidirectional:true}))},
    terrains:Object.fromEntries([...habitats,'core'].map(t=>[t,{moveExtra:0,capacities:{organizer:4,camp:t==='core'?0:1,machine:1,furnace:1,rewild:t==='core'?0:1}}])),
    pieceTypes:{
      organizer:{layer:'organizer',size:1,terrains:null},camp:{layer:'camp',size:1,terrains:habitats},
      factory:{layer:'machine',size:1,terrains:habitats},furnace:{layer:'furnace',size:1,terrains:null},
      rewild:{layer:'rewild',size:1,terrains:habitats}
    },
    counters:{mech:{min:0,max:20,visibility:'public'},pollution:{min:0,max:30,visibility:'public'}}
  };
}

/** Sample entire authored three-location tiles, never individual locations.
 * IDs are kept independent of presentation. The fixed perimeter is the
 * existing D01-P1 provisional digital profile, not a new rule. */
export function sampleCompanyBoard(sample){
  need(typeof sample==='function','INVALID_DOTW_SETUP_SAMPLE');
  const remaining=geometry.tiles.map(t=>t.id),slotTiles={};
  for(const [i,slot] of geometry.slots.entries()){
    const selected=remaining.length===1?remaining[0]:sample('dotw-tile-slot-'+i,[...remaining]);
    need(remaining.includes(selected),'INVALID_DOTW_SETUP_TILE');remaining.splice(remaining.indexOf(selected),1);slotTiles[slot.id]=selected;
  }
  const gateDirection=sample('dotw-gate-direction',[0,1,2,3,4,5]);
  need(Number.isSafeInteger(gateDirection)&&gateDirection>=0&&gateDirection<6,'INVALID_DOTW_GATE');
  return deriveCompanyBoard(slotTiles,gateDirection);
}

export function deriveCompanyBoard(slotTiles,gateDirection){
  need(slotTiles&&exactIds(Object.keys(slotTiles),geometry.slots.map(s=>s.id))&&exactIds(Object.values(slotTiles),geometry.tiles.map(t=>t.id))&&Number.isSafeInteger(gateDirection)&&gateDirection>=0&&gateDirection<6,'INVALID_DOTW_SETUP_LAYOUT');
  const terrainOverrides={core:'core'},counterOverrides={core:{mech:1}};
  for(const slot of geometry.slots){
    const tile=tileData.get(slotTiles[slot.id]),face=slot.face==='UP'?tile.up:tile.down;
    slot.orderedLocations.forEach((loc,i)=>{const id=cellIds.get(loc);terrainOverrides[id]=face[i];counterOverrides[id]={pollution:tile.initialPollutionPerLocation};});
  }
  for(const loc of geometry.perimeterProfile.mechLocations){counterOverrides[cellIds.get(loc)].mech=1;}
  need(Object.keys(terrainOverrides).length===37&&habitats.every(t=>Object.values(terrainOverrides).filter(x=>x===t).length===9&&Object.entries(terrainOverrides).filter(([id,h])=>h===t&&counterOverrides[id]?.pollution===1).length===3),'INVALID_DOTW_SETUP_TERRAIN_COUNTS');
  const f=geometry.gateFixtures.find(g=>g.gateDirection===gateDirection),gateLocation=cellIds.get(f.gateLocation);
  const marks=f.walls.map((e,i)=>({id:'wall-'+(i+1),definitionId:'wall',edgeId:edgeIds.get(e),ownerId:null,data:{breachedBy:null}}));
  for(const [i,engine] of f.engines.entries())marks.push({id:'engine-'+(i+1),definitionId:'engine',edgeId:edgeIds.get(engine.edgeId),ownerId:null,data:{headVertexId:vertexIds.get(engine.headVertexId)}});
  const gateEdge=geometry.edges.find(e=>e.kind==='CORE'&&e.cells.includes(f.gateLocation));
  marks.push({id:'core-gate',definitionId:'gate',edgeId:edgeIds.get(gateEdge.id),ownerId:null,data:{direction:gateDirection}});
  return {meta:{geometryVersion:geometry.geometryVersion,slotTiles:copyJson(slotTiles),gateDirection,gateLocation,perimeterProfileId:geometry.perimeterProfile.id,machineDirection:'RIGHT',coreRestored:false,toxicTrack:0,reservedPollution:0},terrainOverrides,counterOverrides,markers:marks};
}

export function companyBoardSupply(state){
  const cells=Object.values(state.board.cells),pieces=state.board.pieces,markers=state.edgeMarkers;
  return {mech:20-cells.reduce((n,c)=>n+c.counters.mech,0)-(state.extra.dotwCompanyBoard?.coreRestored?1:0),pollution:30-cells.reduce((n,c)=>n+c.counters.pollution,0)-(state.extra.dotwCompanyBoard?.toxicTrack??0)-(state.extra.dotwCompanyBoard?.reservedPollution??0),
    wall:34-markers.filter(m=>m.definitionId==='wall').length,factory:3-pieces.filter(p=>p.definitionId==='factory'&&p.tileId!==null).length,
    camp:state.identity.assignments.length*(8-state.identity.assignments.length)-pieces.filter(p=>p.definitionId==='camp'&&p.tileId!==null).length};
}

/** Heading of an engine in degrees from +X, tail to head. */
export function companyEngineRotation(marker){
  const edge=sourceEdges.get(marker.edgeId),v=edge.vertices.map(id=>geometry.vertices.find(x=>x.id===id)),head=v.find(x=>vertexIds.get(x.id)===marker.data.headVertexId),tail=v.find(x=>x!==head);
  need(head&&tail,'INVALID_DOTW_ENGINE_DIRECTION');
  return Math.round(Math.atan2((head.xy[1]-tail.xy[1]),(head.xy[0]-tail.xy[0])*Math.sqrt(3))*180/Math.PI);
}
export function companyBoardMarkerView(marker,definition,state){
  if(marker.definitionId==='gate')return {label:'Cổng Lõi',...asset(definition,'core-gate')};
  if(marker.definitionId==='engine'){
    return {label:'Động cơ',...asset(definition,'engine-board'),rotationDeg:companyEngineRotation(marker)};
  }
  return {label:marker.data.breachedBy?'Tường đã đục lỗ':'Tường',...asset(definition,marker.data.breachedBy&&state?({'order':'breach-orange','sect':'breach-purple','council':'breach-gold','coven':'breach-blue'}[state.identity.assignments.find(a=>a.actorId===marker.data.breachedBy)?.group]??'wall'):'wall')};
}

/** Compose the real initial board into the existing DOTW authority.
 * Other domains can bind their own actions and automatic effects afterwards. */
export function bindCompanyBoardSetup({definition,policy,edition}){
  const d=copyJson(definition);
  need(d.gameId==='dotw'&&typeof policy.handlers==='function'&&!d.afterSetupProgram,'INVALID_COMPANY_BOARD_BINDING');
  d.board=companyBoardSchema(d.version);
  d.edgeDefinitions=[{id:'wall',slot:'structure',visibility:'public'},{id:'engine',slot:'structure',visibility:'public'},{id:'gate',slot:'core-gate',visibility:'public'}];
  d.content.collections.pieces=[{id:'organizer',label:'Thủ lĩnh',abilities:[]},{id:'camp',label:'Trại',abilities:[]},{id:'factory',label:'Nhà máy',abilities:[],...asset(d,'factory')},{id:'furnace',label:'Lò nung',abilities:[],...asset(d,'furnace')},{id:'rewild',label:'Phục hồi',abilities:[],...asset(d,'rewild')}];
  d.setup.shared.pieces=[{definitionId:'furnace',tileId:'core',data:{}}];d.setup.shared.terrainOverrides={};d.setup.shared.counterOverrides={};
  // The provisional seat cycle is not a gameplay turn order. After all
  // initial camps are confirmed, unanimous voting rotates it before round 1.
  d.setup.turnOrder='seat';d.phases.participation=true;
  d.programs.programs[root]=[{op:'apply',handler:root}];d.afterSetupProgram=root;
  const factions=companyRosterData(edition).factions,outer=[...sourceCells].filter(([,c])=>ring(c)===3).map(([id])=>id),candidates=[...sourceCells].filter(([,c])=>ring(c)>=2).map(([id])=>id);
  const initialPlacement={order:'simultaneous',profiles:factions.flatMap(f=>f.leaders.map(l=>({optionId:l.id,placements:[{pieceDefinitionId:'camp',tiles:candidates,homeTerrain:f.terrain,outerTiles:outer,coLocate:'organizer'}]})))};
  const piecesForLeader=()=>[{definitionId:'camp',tileId:null,data:{}},{definitionId:'organizer',tileId:null,data:{}}];
  const p={...policy,
    initialEdgeMarkers:()=>[],
    presentMarker:({marker,state})=>companyBoardMarkerView(marker,d,state),
    presentBoard:()=>[], // The real sampled board is emitted below, never the temporary assembly layout.
    initialExtra(env){const base=policy.initialExtra(env);need(!Object.hasOwn(base,key),'DOTW_BOARD_META_COLLISION');return {...base,[key]:null};},
    validateExtra(ctx){
      const {[key]:meta,...extra}=ctx.state.extra;
      if(ctx.state.identity===null)return meta===null&&policy.validateExtra({...ctx,state:{...ctx.state,extra}})===true;
      if(meta===null||!ctx.state.board||!Array.isArray(ctx.state.edgeMarkers))return false;
      try{
        const s=ctx.state,layout=deriveCompanyBoard(meta.slotTiles,meta.gateDirection),supply=companyBoardSupply(s);
        if(meta.geometryVersion!==layout.meta.geometryVersion||meta.gateLocation!==layout.meta.gateLocation||meta.perimeterProfileId!==layout.meta.perimeterProfileId||!Number.isInteger(meta.toxicTrack)||meta.toxicTrack<0||meta.toxicTrack>6||!Number.isInteger(meta.reservedPollution)||meta.reservedPollution<0||typeof meta.coreRestored!=='boolean'||(meta.coreRestored?meta.machineDirection!==null||s.phase.outcome!=='all-in-core':!['RIGHT','LEFT'].includes(meta.machineDirection))||Object.values(supply).some(n=>n<0)||Object.entries(layout.terrainOverrides).some(([id,t])=>s.board.cells[id]?.terrainId!==t))return false;
        if(s.edgeMarkers.some(m=>m.definitionId==='gate'?m.edgeId!==layout.markers.find(x=>x.definitionId==='gate').edgeId:sourceEdges.get(m.edgeId)?.kind!=='LOCATION'))return false;
        if(s.edgeMarkers.filter(m=>m.definitionId==='gate').length!==1||s.edgeMarkers.filter(m=>m.definitionId==='engine').length!==2)return false;
        const participants=s.identity.assignments.map(x=>x.actorId),maxCamps=8-participants.length,breachLimit=12/participants.length;
        if(s.board.cells.core.counters.mech!==(meta.coreRestored?0:1)||s.edgeMarkers.some(m=>m.definitionId==='engine'&&!sourceEdges.get(m.edgeId).vertices.some(v=>vertexIds.get(v)===m.data.headVertexId)||m.definitionId==='wall'&&m.data.breachedBy!==null&&!participants.includes(m.data.breachedBy)))return false;
        if(participants.some(a=>s.board.pieces.filter(p=>p.definitionId==='camp'&&p.ownerId===a&&p.tileId!==null).length>maxCamps||s.edgeMarkers.filter(m=>m.definitionId==='wall'&&m.data.breachedBy===a).length>breachLimit||s.board.pieces.filter(p=>p.definitionId==='organizer'&&p.ownerId===a).length!==1))return false;
        if(s.board.pieces.some(p=>['camp','organizer'].includes(p.definitionId)&&!participants.includes(p.ownerId)))return false;
        const furnaces=s.board.pieces.filter(p=>p.definitionId==='furnace');
        if(furnaces.length!==(meta.coreRestored?0:1)||furnaces.some(p=>p.tileId!=='core'&&!s.board.pieces.some(f=>f.definitionId==='factory'&&f.tileId===p.tileId)))return false;
        const restored=s.board.pieces.filter(p=>p.definitionId==='rewild');
        if(restored.some(p=>s.board.pieces.some(f=>f.definitionId==='factory'&&f.tileId===p.tileId)))return false;
        const rewildPlaced=s.identity.sharedZones['rewild-placed'];
        if(rewildPlaced&&(!exactIds(restored.map(p=>p.data.cardId),s.zones[rewildPlaced])||restored.some(p=>!s.identity.cards[p.data.cardId]?.definitionId.startsWith('rewild-'+p.data.item+'-'))))return false;
        return policy.validateExtra({...ctx,state:{...s,extra}})===true;
      }catch{return false;}
    },
    projectExtra(ctx){
      const {[key]:meta,...extra}=ctx.state.extra;
      return {...policy.projectExtra({...ctx,state:{...ctx.state,extra}}),[key]:meta===null?null:{...copyJson(meta),supply:companyBoardSupply(ctx.state)}};
    },
    handlers(env){
      const h=policy.handlers(env);
      return {...h,effects:{...h.effects,[root]:c=>{
        const s=c.state;need(s.extra[key]===null&&s.identity!==null,'DOTW_BOARD_ALREADY_SETUP');
        const layout=sampleCompanyBoard(c.sample);
        s.board=env.boardRules.initial({pieces:s.board.pieces,terrainOverrides:layout.terrainOverrides,counterOverrides:layout.counterOverrides});
        s.edgeMarkers=env.edgeRules.initial(layout.markers);s.extra[key]=layout.meta;
        const board=env.boardRules.project(s.board,null,{visiblePiece:()=>true,pieceData:()=>null});
        // All counters, terrain and structures are public; no hand/deck IDs here.
        pub(c.emit,'SETUP_BOARD_READY',{board:{...board,edgeMarkers:[]}});
        for(const marker of env.edgeRules.project(s.edgeMarkers,null,{presentMarker:marker=>companyBoardMarkerView(marker,d)}))pub(c.emit,'EDGE_MARKER_CHANGED',{operation:'upsert',markerId:marker.id,marker});
      }}};
    }
  };
  return {definition:d,policy:p,initialPlacement,piecesForLeader};
}

const directions=[[1,0,'đông'],[0,1,'đông nam'],[-1,1,'tây nam'],[-1,0,'tây'],[0,-1,'tây bắc'],[1,-1,'đông bắc']];
/** Player-facing wall name relative to the viewer's own tile; never an edge ID. */
export function companyWallLabel(topology,tileId,edgeId){
  const edge=topology.neighbors(tileId).find(e=>e.id===edgeId);if(!edge)return 'Tường';
  const a=topology.tile(tileId),b=topology.tile(edge.to),d=directions.find(([x,y])=>b.x-a.x===x&&b.y-a.y===y);
  return d?'Tường phía '+d[2]:'Tường';
}
