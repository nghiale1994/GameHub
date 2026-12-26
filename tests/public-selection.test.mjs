import test from 'node:test';
import assert from 'node:assert/strict';
import { createPublicSelection,validatePublicSelection,publicSelectionReady,publicSelectionView,publicSelectionOptions,submitPublicSelection,clearPublicSelection,finalizePublicSelection } from '../packages/game-flow/public-selection.js';
import { createSealedSelection,validateSelection } from '../packages/game-flow/selection.js';
import { createPublicSelectionAction,createSealedSelectionAction,compilePrograms,createProgramGame } from '../packages/rule-engine/index.js';
import { createRoomService } from '../server/room-service.mjs';
import { createPreviewServer } from '../scripts/serve.mjs';
import { createRoomClient } from '../src/hub/room-client.js';
import { mountGameView,reduceProjectedBoard } from '../src/runtime/game-view.js';
import { createAssetResolver } from '../src/runtime/asset-pack.js';
import { readFile } from 'node:fs/promises';

const options=['f1-a','f1-b','f2-a','f3-a'];
const groups={'f1-a':'f1','f1-b':'f1','f2-a':'f2','f3-a':'f3'};
const make=actors=>createPublicSelection({selectionId:'allocation',participants:actors.map(actorId=>({actorId,options})),groupByOption:groups});
const pick=(state,actorId,optionId)=>submitPublicSelection(state,{selectionId:'allocation',actorId,optionId});
const clear=(state,actorId)=>clearPublicSelection(state,{selectionId:'allocation',actorId});

test('public allocation shows chosen identity and group immediately, excludes other variants, permits revision and release',()=>{
  let s=make(['a','b']);assert.equal(publicSelectionReady(s),false);assert.throws(()=>finalizePublicSelection(s),{code:'SELECTION_INCOMPLETE'});
  s=pick(s,'a','f1-a');const v=publicSelectionView(s,'b');assert.deepEqual(v.participants[0],{actorId:'a',status:'selected',selected:'f1-a',group:'f1'});
  assert.equal(v.options.find(x=>x.id==='f1-b').selectedBy,'a');assert.equal(v.options.find(x=>x.id==='f1-b').available,false);assert.throws(()=>pick(s,'b','f1-b'),{code:'OPTION_TAKEN'});
  s=pick(s,'a','f1-b');assert.equal(publicSelectionView(s,'b').participants[0].selected,'f1-b');s=clear(s,'a');assert.equal(publicSelectionOptions(s,'b').find(x=>x.id==='f1-a').available,true);
  s=pick(s,'b','f1-a');s=pick(s,'a','f2-a');assert.equal(publicSelectionReady(s),true);s=pick(s,'a','f3-a');assert.equal(s.phase,'collecting');s=finalizePublicSelection(s);assert.equal(validatePublicSelection(s),true);assert.throws(()=>clear(s,'a'),{code:'SELECTION_CLOSED'});assert.throws(()=>pick(s,'a','f2-a'),{code:'SELECTION_CLOSED'});
});
test('invalid allocation and unauthorized actor fail closed; other actor option lists are not exposed',()=>{
  assert.throws(()=>createPublicSelection({selectionId:'x',participants:[{actorId:'a',options:['x']}],groupByOption:{}}),{code:'INVALID_PUBLIC_SELECTION'});
  const s=createPublicSelection({selectionId:'allocation',participants:[{actorId:'a',options:['private-eligible']},{actorId:'b',options:['y']}]});assert.doesNotMatch(JSON.stringify(publicSelectionView(s,'b')),/private-eligible/);
  assert.throws(()=>pick(s,'intruder','y'),{code:'NOT_CHOICE_OWNER'});assert.throws(()=>pick(s,'a','y'),{code:'INVALID_OPTION'});
  const corrupt=make(['a','b']);corrupt.participants[0].selected='f1-a';corrupt.participants[1].selected='f1-b';assert.equal(validatePublicSelection(corrupt),false);
});

// In-memory contract only; no product catalog game or assets.
function authority(members){
  const actors=members.map(m=>m.id),host=actors[0],pub=createPublicSelectionAction({key:'setup',label:id=>'Group '+id,canFinalize:({actorId})=>actorId===host}),sealed=createSealedSelectionAction({key:'sealed',label:id=>'Card '+id});
  const apply=handler=>({op:'apply',handler});
  const p=compilePrograms({schemaVersion:1,id:'ui-contract',version:'1.0.0',programs:{select:[apply('select')],clear:[apply('clear')],finalize:[apply('finalize'),apply('hand-phase')],hand:[apply('hand'),{op:'branch',predicate:'ready',then:'reveal'}],reveal:[apply('reveal'),apply('play-phase')],move:[apply('move')],finish:[apply('finish')]}},{effects:{select:pub.submit,clear:pub.clear,finalize:pub.finalize,hand:sealed.submit,reveal:sealed.reveal,'hand-phase':({state})=>{state.phase='hand';},'play-phase':({state})=>{state.phase='play';},move:({state,binding,emit})=>{const from=state.position;state.position=binding.input.targetId;emit({kind:'PIECE_MOVED',audience:{type:'public'},payload:{pieceId:'token',from,to:state.position}});},finish:({state,emit,lock})=>{state.phase='ended';lock('end');emit({kind:'GAME_ENDED',audience:{type:'public'},payload:{outcome:'complete'}});}},predicates:{ready:sealed.ready}});
  const yes=()=>({enabled:true,costs:[],targets:[],randomness:'none'}),init={phase:'setup',setup:make(actors),sealed:createSealedSelection({selectionId:'cards',participants:actors.map((actorId,i)=>({actorId,options:['secret-'+i+'-one','secret-'+i+'-two']})),allowRevisions:true}),position:'left'};
  const defs=[['SELECT_FACTION','select','id','allow'],['CLEAR_FACTION','clear','none','allow'],['START_SETUP','finalize','none','lock'],['SELECT_CARD','hand','id','allow'],['MOVE','move','id','allow'],['END','finish','none','lock']].map(([kind,program,target,undo])=>({kind,label:kind,description:'Contract',offer:program,program,target,undo}));
  return createProgramGame({actors,initialState:init,programs:p,actions:defs,offers:{select:pub.offer,clear:pub.clearOffer,finalize:pub.finalizeOffer,hand:sealed.offer,move:({state})=>({enabled:true,costs:[],targets:[{id:state.position==='left'?'right':'left',label:'Destination'}],randomness:'none'}),finish:yes},validate:s=>validatePublicSelection(s.setup)&&validateSelection(s.sealed)&&['setup','hand','play','ended'].includes(s.phase)&&['left','right'].includes(s.position),project:(s,id)=>({phase:s.phase,roster:members.map(m=>({id:m.id,name:m.displayName})),publicSelection:pub.project(s,id),hand:sealed.project(s,id),board:s.phase==='setup'?null:{tiles:[{id:'left',label:'Left',x:0,y:0},{id:'right',label:'Right',x:1,y:0}],pieces:[{id:'token',label:'Token',tileId:s.position}]}}),terminal:s=>s.phase==='ended',authorizeAction:({state,kind,actorId})=>state.phase==='setup'?['SELECT_FACTION','CLEAR_FACTION','START_SETUP'].includes(kind):state.phase==='hand'?kind==='SELECT_CARD':state.phase==='play'&&actorId===host&&['MOVE','END'].includes(kind),allowUndo:()=>true,randomIndex:()=>0});
}

test('authority projects initial allocation',()=>{const e=authority([{id:'a',displayName:'A'},{id:'b',displayName:'B'}]);assert.equal(e.view('a').state.world.phase,'setup');});

test('board presentation follows visible event deltas, without leaking later or hidden values',()=>{
  const original={world:{board:{tiles:[{id:'left',counters:{heat:0}},{id:'right',counters:{heat:0}}],pieces:[{id:'token',tileId:'left'}]}}};
  const s=structuredClone(original);reduceProjectedBoard(s,{kind:'PIECE_MOVED',payload:{pieceId:'token',from:'left',to:'right'}});assert.equal(s.world.board.pieces[0].tileId,'right');assert.equal(original.world.board.pieces[0].tileId,'left');
  reduceProjectedBoard(s,{kind:'CELL_COUNTER_CHANGED',payload:{tileId:'right',counterId:'heat',after:2}});assert.equal(s.world.board.tiles[1].counters.heat,2);
  reduceProjectedBoard(s,{kind:'CELL_COUNTER_CHANGED',payload:{tileId:'right',counterId:'hidden',after:9}});assert.equal(Object.hasOwn(s.world.board.tiles[1].counters,'hidden'),false);
  reduceProjectedBoard(s,{kind:'PIECE_REMOVED',payload:{pieceId:'token',tileId:'right'}});assert.equal(s.world.board.pieces.length,0);
});

test('setup board-ready/placement events build the displayed board before final reconciliation',()=>{
  const state={world:{board:null}};
  reduceProjectedBoard(state,{kind:'SETUP_BOARD_READY',payload:{board:{layout:'axial',tiles:[{id:'one',x:0,y:0}],pieces:[]}}});assert.equal(state.world.board.tiles.length,1);assert.equal(state.world.board.pieces.length,0);
  reduceProjectedBoard(state,{kind:'PIECE_PLACED',payload:{pieceId:'p',definitionId:'token',tileId:'one',ownerId:'a',label:'Token'}});assert.deepEqual(state.world.board.pieces,[{id:'p',definitionId:'token',tileId:'one',ownerId:'a',label:'Token'}]);
});

class Element {
  constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.style={setProperty(){}};this.hidden=false;this.disabled=false;this.open=false;this.className='';this.listeners=new Map();this._text='';this.classList={add:n=>{this.className=[...new Set([...this.className.split(/\s+/),n])].join(' ');},remove:n=>{this.className=this.className.split(/\s+/).filter(x=>x!==n).join(' ');}};}
  get textContent(){return this._text+this.children.map(x=>x.textContent).join('');}set textContent(x){this._text=String(x);this.children=[];}
  append(...x){for(const n of x){n.parent=this;this.children.push(n);}}replaceChildren(...x){this._text='';this.children=[];this.append(...x);}remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);}setAttribute(k,v){this.attributes[k]=String(v);}addEventListener(k,v){this.listeners.set(k,v);}click(){assert.equal(this.disabled,false);this.listeners.get('click')?.();}showModal(){this.open=true;}close(){this.open=false;}
}
function find(node,fn){if(fn(node))return node;for(const n of node.children){const result=find(n,fn);if(result)return result;}return null;}
const byAction=(p,id)=>find(p.root,n=>n.dataset.action===id);
const byActor=(p,id)=>find(p.root,n=>n.dataset.actor===id);
const wait=async(fn,label)=>{for(let i=0;i<300;i++){if(fn())return;await new Promise(r=>setTimeout(r,10));}throw Error('Timeout '+label);};
const describe=(s,id)=>({phase:s.world.phase,roster:s.world.roster,publicSelection:s.world.publicSelection,board:s.world.board,hand:s.world.phase==='hand'?{actionKind:'SELECT_CARD',label:'Hand',cards:(s.world.hand.participants.find(x=>x.actorId===id)?.options??[]).map(c=>({id:c,label:c}))}:null,result:'Complete'});

test('shared DOM renderer binds exact approved assets to hex tiles and a legal edge target',async t=>{
  const packBase=new URL('../src/games/dotw/0.1.0-dev.1/',import.meta.url),pack=JSON.parse(await readFile(new URL('asset-pack.json',packBase),'utf8')),resolver=createAssetResolver(pack,packBase);
  const old=globalThis.document;globalThis.document={createElement:tag=>new Element(tag),head:new Element('head')};const root=new Element('section'),abort=new AbortController(),commands=[];let rev=0;
  const state={world:{roster:[{id:'a',name:'A'}],phase:'play',board:{layout:'axial',tiles:[{id:'one',label:'One',x:-1,y:0,assetId:'terrain-forest'},{id:'two',label:'Two',x:0,y:0,assetId:'terrain-mountain'}],pieces:[],edgeMarkers:[{id:'edge-target',from:'one',to:'two',label:'Edge'}]}},legalActions:[{kind:'EDGE',label:'Edge',description:'Contract',enabled:true,target:'id',targets:[{id:'edge-target',label:'Edge',undo:'allow'}]}],pendingChoice:null,canUndo:false,terminal:false};
  const instance=mountGameView(root,{sessionId:'a',signal:abort.signal,read:async()=>({view:{revision:rev,state},events:[]}),submit:async command=>{commands.push(command);return {receipt:{status:'committed',commandId:command.commandId,revision:++rev}};}},{describe,setupActions:{select:'SELECT_FACTION',clear:'CLEAR_FACTION',finalize:'START_SETUP'},assetResolver:resolver,sessionOptions:{pollMs:50,makeCommandId:()=> 'edge-command'}});t.after(()=>{abort.abort();instance.dispose();globalThis.document=old;});
  await instance.refresh();await wait(()=>root.dataset.revision==='0','hex initial');const art=find(root,n=>n.dataset.asset==='terrain-forest');assert.equal(art.src,resolver.resolve('terrain-forest').url);assert.ok(find(root,n=>n.className==='gh-hex-stage'));
  byAction({root},'EDGE').click();assert.equal(byAction({root},'edge-edge-target').disabled,false);byAction({root},'edge-edge-target').click();await wait(()=>commands.length===1,'edge command');assert.deepEqual(commands[0].payload,{targetId:'edge-target'});
});

test('two real HTTP clients and shared DOM view: public faction allocation, exclusive variants, host finalize, private hand, board, undo and terminal',async t=>{
  const gameId='allocation-contract',service=createRoomService({catalog:{schemaVersion:1,games:[{id:gameId,title:'Contract',description:'Test only',status:'available',modes:[{id:'multiplayer',label:'Multiplayer',availability:'available',minPlayers:2,maxPlayers:2}]}]},policies:[{gameId,modeId:'multiplayer',settings:[]}],releases:[{gameId,modeId:'multiplayer',version:'1.0.0',createEngine:({members})=>authority(members)}]});
  const server=createPreviewServer({roomService:service});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const baseUrl=new URL('http://127.0.0.1:'+server.address().port+'/api/'),clients=[createRoomClient({baseUrl}),createRoomClient({baseUrl})];
  const host=await clients[0].create({gameId,modeId:'multiplayer',capacity:2,displayName:'Host',settings:{}}),guest=await clients[1].join({roomId:host.receipt.roomId,inviteSecret:host.inviteSecret,displayName:'Guest'}),seats=[host,guest];
  const auth=i=>({roomId:host.receipt.roomId,seatToken:seats[i].seatToken});await clients[0].start(auth(0));
  const old=globalThis.document;globalThis.document={createElement:tag=>new Element(tag),head:new Element('head')};const players=[];
  t.after(()=>{for(const p of players){p.abort.abort();p.instance.dispose();}globalThis.document=old;});
  for(let i=0;i<2;i++){const root=new Element('section'),abort=new AbortController();let n=0;const instance=mountGameView(root,{sessionId:seats[i].receipt.sessionId,signal:abort.signal,read:cursor=>clients[i].game({...auth(i),afterRevision:cursor}),submit:command=>clients[i].command({...auth(i),command})},{describe,setupActions:{select:'SELECT_FACTION',clear:'CLEAR_FACTION',finalize:'START_SETUP'},sessionOptions:{pollMs:50,durationFor:()=>1,makeCommandId:()=>`ui-${i}-${++n}`},eventLabel:e=>e.kind});players.push({root,abort,instance});}
  const [a,b]=players,aid=host.receipt.sessionId,bid=guest.receipt.sessionId;
  const sync=async rev=>{await Promise.all(players.map(p=>p.instance.refresh()));await wait(()=>players.every(p=>p.root.dataset.revision===String(rev)&&p.instance.snapshot().canInteract),'sync '+rev);};
  const click=async(p,id)=>{await wait(()=>{const e=byAction(p,id);return e&&!e.disabled;},id);byAction(p,id).click();};
  await sync(0);await click(a,'faction-f1-a');await wait(()=>a.root.dataset.revision==='1','host choice');await sync(1);
  assert.match(byActor(b,aid).textContent,/Group f1-a/);assert.equal(byAction(b,'faction-f1-b').disabled,true);
  const visible=await clients[1].game({...auth(1),afterRevision:0});assert.ok(visible.events.some(e=>e.kind==='PUBLIC_SELECTION_CHANGED'&&e.payload.selected==='f1-a'));assert.equal(visible.view.state.world.publicSelection.participants[0].selected,'f1-a');
  const stale=await clients[1].command({...auth(1),command:{commandId:'stale-choice',expectedRevision:0,kind:'SELECT_FACTION',payload:{targetId:'f1-b'}}});assert.equal(stale.receipt.code,'STALE_REVISION');
  const taken=await clients[1].command({...auth(1),command:{commandId:'taken-choice',expectedRevision:1,kind:'SELECT_FACTION',payload:{targetId:'f1-b'}}});assert.equal(taken.receipt.status,'rejected');
  await click(a,'CLEAR_FACTION');await wait(()=>a.root.dataset.revision==='2','clear');await sync(2);assert.equal(byAction(b,'faction-f1-b').disabled,false);
  await click(b,'faction-f1-b');await wait(()=>b.root.dataset.revision==='3','guest choose');await sync(3);assert.match(byActor(a,bid).textContent,/Group f1-b/);
  await click(a,'faction-f2-a');await wait(()=>a.root.dataset.revision==='4','host reselect');await sync(4);assert.equal(byAction(b,'START_SETUP').disabled,true);assert.equal(byAction(a,'START_SETUP').disabled,false);
  const unauthorized=await clients[1].command({...auth(1),command:{commandId:'guest-start',expectedRevision:4,kind:'START_SETUP',payload:{}}});assert.equal(unauthorized.receipt.code,'NOT_AUTHORIZED');
  await click(a,'START_SETUP');assert.equal(a.root.dataset.revision,'4');await click(a,'commit');await wait(()=>a.root.dataset.revision==='5','finalize');await sync(5);
  assert.equal(a.root.dataset.phase,'play');assert.equal(byAction(a,'faction-f2-a'),null);assert.ok(byAction(a,'tile-left'));
  await click(a,'open-hand');await click(a,'hand-secret-0-one');await wait(()=>a.root.dataset.revision==='6','card');await sync(6);
  const privateView=await clients[1].game({...auth(1),afterRevision:5});assert.doesNotMatch(JSON.stringify(privateView),/secret-0-one/);assert.doesNotMatch(b.root.textContent,/secret-0-one/);
  await click(b,'open-hand');await click(b,'hand-secret-1-one');await wait(()=>b.root.dataset.revision==='7','reveal');await sync(7);
  await click(a,'MOVE');await click(a,'tile-right');await wait(()=>a.root.dataset.revision==='8','move');await sync(8);assert.equal(a.instance.snapshot().authoritative.state.world.board.pieces[0].tileId,'right');
  await click(a,'undo');await wait(()=>a.root.dataset.revision==='9','undo');await sync(9);assert.equal(b.instance.snapshot().authoritative.state.world.board.pieces[0].tileId,'left');
  await click(a,'END');await click(a,'commit');await wait(()=>a.root.dataset.revision==='10','terminal');await sync(10);assert.equal(b.root.dataset.phase,'terminal');assert.match(b.root.textContent,/Complete/);
});
