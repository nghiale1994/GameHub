import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {bindDotwBoard,createDotwViewBindings,dotwResourceAsset,dotwEventAsset} from '../src/games/dotw/0.1.0/view-bindings.js';

const base=new URL('../src/games/dotw/0.1.0/',import.meta.url);
const pack=JSON.parse(await readFile(new URL('asset-pack.json',base),'utf8'));
const board={tiles:['R','DB','DL','N'].map((terrainId,x)=>({id:'tile-'+x,x,y:0,terrainId})),pieces:[]};
test('DOTW approved terrain and HUD bindings preserve supplied board and reject unknown terrain',()=>{
  const before=structuredClone(board),bound=bindDotwBoard(board);
  assert.deepEqual(board,before);
  assert.deepEqual(bound.tiles.map(t=>t.assetId),['terrain-forest','terrain-plains','terrain-wetland','terrain-mountain']);
  assert.equal(bound.layout,'axial');
  assert.throws(()=>bindDotwBoard({...board,tiles:[{terrainId:'unknown'}]}));
  const b=createDotwViewBindings(pack,base,s=>s);
  for(const tile of bound.tiles)assert.equal(b.assetResolver.resolve(tile.assetId).file,'assets/'+tile.assetId+'.png');
  assert.equal(dotwResourceAsset('ap'),'hud-ap');assert.equal(dotwResourceAsset('unknown'),null);
  assert.equal(dotwEventAsset({kind:'RANDOM_RESOLVED',payload:{displayFace:'blank'}}),'die-face-blank');
  assert.equal(dotwEventAsset({kind:'RANDOM_RESOLVED',payload:{result:6}}),null);
});
test('DOTW setup presentation binds terrain before placement without revealing future board',()=>{
  const b=createDotwViewBindings(pack,base,s=>s.world);
  let state={world:{board:null}};
  state=b.sessionOptions.reducePresentation(state,{kind:'SETUP_BOARD_READY',payload:{board}},null);
  assert.equal(state.world.board.tiles[0].assetId,'terrain-forest');
  assert.equal(state.world.board.pieces.length,0);
  state=b.sessionOptions.reducePresentation(state,{kind:'PIECE_PLACED',payload:{pieceId:'p',definitionId:'piece',tileId:'tile-0'}},null);
  assert.equal(state.world.board.pieces.length,1);
  assert.equal(b.describe(state,'a').board.tiles.length,4);
  assert.throws(()=>createDotwViewBindings({...pack,version:'9.0.0'},base,s=>s));
});

import {mountDotwView} from '../src/games/dotw/0.1.0/view-bindings.js';

test('DOTW bindings mount the shared view with approved assets',async t=>{
  class Node {
    constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.style={setProperty(){}};this.classList={add(){},remove(){}};this.hidden=false;this.open=false;this.textContent='';}
    append(...nodes){this.children.push(...nodes);}
    replaceChildren(...nodes){this.children=nodes;}
    setAttribute(){} addEventListener(){} remove(){} close(){this.open=false;}
  }
  const old=globalThis.document;globalThis.document={head:new Node('head'),createElement:tag=>new Node(tag)};
  const root=new Node('section'),abort=new AbortController(),errors=[];
  const state={world:{board,roster:[],phase:'play'},legalActions:[],terminal:false};
  const view=mountDotwView(root,{sessionId:'viewer',signal:abort.signal,read:async()=>({view:{revision:0,state},events:[]}),submit:async()=>{throw Error('Unexpected command');}},{pack,base,describe:s=>({board:s.world.board,roster:[],phase:'play'}),setupActions:{select:'SELECT',clear:'CLEAR',finalize:'START_SETUP'},sessionOptions:{pollSchedule:()=>1,pollCancel:()=>{},onError:e=>errors.push(e)}});
  t.after(()=>{abort.abort();view.dispose();globalThis.document=old;});
  await view.refresh();
  const walk=n=>[n,...n.children.flatMap(walk)];
  const images=walk(root).filter(n=>n.tag==='img');
  assert.deepEqual(images.map(n=>n.dataset.asset),['terrain-forest','terrain-plains','terrain-wetland','terrain-mountain']);
  assert.ok(images.every(n=>n.src.startsWith(base.href+'assets/')));
  assert.deepEqual(errors,[]);
});

test('incomplete pack and non-neighbor edge markers fail before rendering',()=>{
  const missing={...pack,assets:pack.assets.filter(a=>a.id!=='hud-hp')};
  assert.throws(()=>createDotwViewBindings(missing,base,s=>s),/Unknown approved asset: hud-hp/);
  assert.throws(()=>bindDotwBoard({...board,edgeMarkers:[{id:'bad',from:'tile-0',to:'tile-2'}]}),/shared hex edge/);
});
test('visible terrain and edge deltas update only the supplied projection during playback',()=>{
  const b=createDotwViewBindings(pack,base,s=>s.world);
  let state={world:{board:structuredClone(board)}};
  const before=structuredClone(state),latest={world:{board:{...board,pieces:[{id:'future',tileId:'tile-0'}]}}};
  state=b.sessionOptions.reducePresentation(structuredClone(state),{kind:'TERRAIN_CHANGED',payload:{tileId:'tile-0',after:'N'}},latest);
  assert.equal(b.describe(state,'a').board.tiles[0].assetId,'terrain-mountain');
  assert.equal(before.world.board.tiles[0].terrainId,'R');
  const marker={id:'e1',from:'tile-0',to:'tile-1',assetId:'wall'};
  state=b.sessionOptions.reducePresentation(state,{kind:'EDGE_MARKER_CHANGED',payload:{operation:'upsert',markerId:'e1',marker}},latest);
  assert.equal(b.describe(state,'a').board.edgeMarkers[0].assetId,'wall');
  state=b.sessionOptions.reducePresentation(state,{kind:'EDGE_MARKER_CHANGED',payload:{operation:'upsert',markerId:'e1',marker:{...marker,assetId:'breach-blue'}}},latest);
  assert.equal(b.describe(state,'a').board.edgeMarkers[0].assetId,'breach-blue');
  assert.equal(b.describe(state,'a').board.pieces.length,0);
  state=b.sessionOptions.reducePresentation(state,{kind:'EDGE_MARKER_CHANGED',payload:{operation:'remove',markerId:'e1'}},latest);
  assert.equal(b.describe(state,'a').board.edgeMarkers.length,0);
});

class TestElement {
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.attributes={};this.style={values:{},setProperty(k,v){this.values[k]=v;}};this.className='';this.classList={add:n=>{this.className=[...new Set([...this.className.split(/\s+/).filter(Boolean),n])].join(' ');},remove:n=>{this.className=this.className.split(/\s+/).filter(x=>x!==n).join(' ');},toggle:(n,on)=>this.classList[on?'add':'remove'](n)};this.hidden=false;this.disabled=false;this.open=false;this._text='';this.listeners=new Map();}
  get textContent(){return this._text+this.children.map(n=>n.textContent).join('');}set textContent(v){this._text=String(v);this.children=[];}
  append(...nodes){for(const n of nodes)if(n instanceof TestElement){if(n.parent)n.parent.children=n.parent.children.filter(x=>x!==n);n.parent=this;}this.children.push(...nodes);}replaceChildren(...nodes){this._text='';this.children=nodes;}setAttribute(k,v){this.attributes[k]=String(v);}addEventListener(k,v){this.listeners.set(k,v);}remove(){}close(){this.open=false;}showModal(){this.open=true;}
}
const all=(node,fn)=>[...(fn(node)?[node]:[]),...node.children.flatMap(n=>all(n,fn))];
const hasClass=(node,cls)=>node.className.split(/\s+/).includes(cls);
const imageIds=node=>all(node,n=>n.tag==='img').map(n=>n.dataset.asset);
function testMount(t,initial,describe,mount=mountDotwView,packs={pack,base},events=[],extra={}){
  const old=globalThis.document;globalThis.document={head:new TestElement('head'),createElement:tag=>new TestElement(tag)};
  let state=initial,revision=0;
  const root=new TestElement('section'),abort=new AbortController(),errors=[],commands=[];
  const view=mount(root,{...extra,sessionId:'viewer',signal:abort.signal,read:async()=>({view:{revision,state},events:revision===events[0]?.revision?events:[]}),submit:extra.submit??(async command=>{commands.push(command);throw Error('Unexpected command');})},{...packs,describe,setupActions:{select:'SELECT',clear:'CLEAR',finalize:'START_SETUP'},sessionOptions:{pollSchedule:()=>1,pollCancel:()=>{},onError:e=>errors.push(e)}});
  t.after(()=>{abort.abort();view.dispose();globalThis.document=old;});
  return {root,view,errors,commands,change:async next=>{state=next;revision++;await view.refresh();}};
}

test('37 equal hexes, dense illustrative cell, diagonal edges, compact public counters and owner roster UI',async t=>{
  // Geometry and visual stress data chosen only for this test, no game map or rules.
  const tiles=[];
  for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++)if(Math.max(Math.abs(x),Math.abs(y),Math.abs(x+y))<=3)tiles.push({id:x+','+y,x,y,terrainId:'R',counters:x===0&&y===0?{mech:4,pollution:3}:{}});
  const pieces=['portrait-boar','portrait-fox','portrait-turtle','portrait-owl','factory','furnace','camp-orange'].map((assetId,i)=>({id:'token-'+i,tileId:'0,0',label:'Token '+i,assetId}));
  const edgeMarkers=[['1,0','wall'],['0,1','breach-orange'],['-1,1','wall'],['-1,0','engine-board']].map(([to,assetId],i)=>({id:'edge'+i,from:'0,0',to,assetId,label:'Edge '+i}));
  const hudCounters=[{id:'mech',value:5,max:12},{id:'toxic',value:3,max:6},{id:'factory',value:1,max:4}];
  const roster=[{id:'viewer',name:'A',active:true,assetId:'portrait-boar',flagAssetId:'faction-flag-order',metrics:[{id:'ap',value:3},{id:'hp',value:2,max:3}],items:['item-maps','item-maps','item-maps','item-maps'].map((assetId,i)=>({assetId,label:'Item '+i,available:i<2})),ongoing:[{label:'Public',assetId:'ability-ongoing',scope:'all'},{label:'Self',assetId:'ability-ongoing',scope:'self',groupAssetId:'ability-group'}]},{id:'other',name:'B',finished:true,assetId:'portrait-fox',goalAssetId:'status-goal'}];
  const state={world:{board:{tiles,pieces,edgeMarkers},hudCounters,roster,phase:'play'},legalActions:[],terminal:false};
  const m=testMount(t,state,s=>s.world);await m.view.refresh();
  assert.deepEqual(m.errors,[]);
  const cells=all(m.root,n=>n.dataset.tile!==undefined);
  assert.equal(cells.length,37);
  assert.deepEqual([...new Set(tiles.map(t=>t.y))].map(y=>tiles.filter(t=>t.y===y).length),[4,5,6,7,6,5,4]);
  assert.equal(new Set(cells.map(c=>c.style.values.width)).size,1);
  assert.equal(new Set(cells.map(c=>c.style.values.height)).size,1);
  const center=cells.find(c=>c.dataset.tile==='0,0');
  for(const p of pieces)assert.ok(imageIds(center).includes(p.assetId));
  assert.equal(imageIds(center).filter(id=>id==='mech').length,1);
  assert.ok(center.textContent.includes('4'));const mud=all(center,n=>hasClass(n,'gh-cell-fill'))[0];assert.equal(mud.textContent,'3');assert.equal(imageIds(center).filter(id=>id==='pollution').length,0);
  const edges=all(m.root,n=>n.dataset.edge!==undefined);assert.equal(edges.length,4);
  assert.ok(edges.some(e=>Math.abs(parseFloat(e.style.values['--gh-edge-angle']))===0));
  assert.ok(edges.some(e=>Math.abs(parseFloat(e.style.values['--gh-edge-angle']))>0&&Math.abs(parseFloat(e.style.values['--gh-edge-angle']))<180));
  assert.ok(edges.every(e=>e.disabled&&e.attributes['aria-label']));
  const hud=all(m.root,n=>hasClass(n,'gh-map-hud'))[0];
  assert.equal(hud.hidden,false);assert.equal(hud.textContent,'5/123/61/4');
  const active=all(m.root,n=>hasClass(n,'gh-active'))[0],finished=all(m.root,n=>hasClass(n,'gh-finished'))[0];
  assert.equal(all(active,n=>hasClass(n,'gh-item')).length,4);
  assert.equal(all(active,n=>n.dataset.available==='true').length,2);
  assert.equal(imageIds(active).filter(id=>id==='ability-group').length,1);
  assert.ok(imageIds(finished).includes('status-goal'));
  assert.deepEqual(m.commands,[]);
});

test('bad later projection clears stale actions, hand and board, then recovers on valid read',async t=>{
  const a={kind:'MOVE',label:'Move',enabled:true,target:'id',targets:[{id:'tile-0',label:'Left'}]};
  const good={world:{board,roster:[],phase:'play',hand:{actionKind:'CARD',cards:[{id:'private-card',label:'My private card'}]}},legalActions:[a],terminal:false};
  const m=testMount(t,good,s=>s.world);await m.view.refresh();
  assert.equal(m.root.dataset.phase,'play');assert.equal(all(m.root,n=>n.dataset.action==='MOVE').length,1);
  const invalid=structuredClone(good);invalid.world.board.tiles[0].terrainId='invalid';
  await m.change(invalid);
  assert.equal(m.root.dataset.phase,'error');assert.ok(m.errors.length>0);
  assert.equal(all(m.root,n=>n.dataset.action==='MOVE').length,0);
  assert.equal(all(m.root,n=>n.dataset.action?.startsWith('hand-')).length,0);assert.equal(all(m.root,n=>n.dataset.tile!==undefined).length,0);
  await m.change(good);assert.equal(m.root.dataset.phase,'play');
  assert.equal(all(m.root,n=>n.dataset.action==='MOVE').length,1);
});

test('DOTW hand fallback uses the approved deck/hand presentation assets',()=>{
  assert.equal(dotwEventAsset({kind:'DIGITAL_HAND_REFILLED'}),'pile-deck');
  assert.equal(dotwEventAsset({kind:'DIGITAL_HAND_FALLBACK'}),'pile-hand');
});

import {dotwRelease} from '../packages/games/dotw/company-release.node.js';
import {describeDotw,ruleGroups,critterMoonRules,flowExample,ruleTopics} from '../src/games/dotw/0.1.0/entry.js';
import {dotwHistory} from '../src/games/dotw/0.1.0/history.js';
import {mountDotwView as mountRelease,createRuleConcepts,createDotwViewBindings as createReleaseBindings} from '../src/games/dotw/0.1.0/view-bindings.js';
test('DOTW UI-02/03 setup: faction claim, simultaneous camp drafts, public confirmation and first-player consensus',async t=>{
  const e=dotwRelease.createEngine({members:[{id:'a',displayName:'RyuuZ'},{id:'b',displayName:'tyuu'}],settings:{hardMachineCards:0},randomIndex:({upperBound})=>upperBound-1});
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),releasePack=JSON.parse(await readFile(new URL('asset-pack.json',releaseBase),'utf8')),cardArtPack=JSON.parse(await readFile(new URL('card-art-pack.json',releaseBase),'utf8'));
  const old=globalThis.document;globalThis.document={head:new TestElement('head'),createElement:t=>new TestElement(t)};
  let lost=false;const clients=[],errors=[],commands=[];
  for(const id of ['a','b']){const root=new TestElement('section'),abort=new AbortController(),view=mountRelease(root,{sessionId:id,signal:abort.signal,read:async()=>({view:e.view(id),events:[]}),submit:async c=>{if(lost)throw Error('lost');commands.push([id,c.kind,c.payload]);return {receipt:e.dispatch(id,{...c,actorId:id})};}},{pack:releasePack,cardArtPack,base:releaseBase,describe:describeDotw,setupLayout:true,setupActions:{select:'SELECT_FACTION',clear:'CLEAR_FACTION',finalize:'START_SETUP'},sessionOptions:{pollSchedule:()=>1,pollCancel:()=>{},onError:e=>errors.push(e)}});clients.push({root,abort,view});}
  t.after(()=>{for(const c of clients){c.abort.abort();c.view.dispose();}globalThis.document=old;});
  const [a,b]=clients,by=(p,id)=>all(p.root,n=>n.dataset.action===id)[0],step=p=>all(p.root,n=>n.dataset.step)[0]?.dataset.step;
  const click=async(p,id)=>{const button=by(p,id);assert.ok(button,id);assert.equal(button.disabled,false,id);await button.listeners.get('click')();};
  const sync=()=>Promise.all(clients.map(c=>c.view.refresh()));await sync();for(const c of clients)await click(c,'help-start');
  assert.equal(step(a),'faction');assert.equal(all(a.root,n=>hasClass(n,'dotw-setup-faction')).length,4);assert.equal(all(a.root,n=>hasClass(n,'dotw-setup-leader-button')).length,8);assert.ok(imageIds(a.root).includes('portrait-boar'));
  const publicCatalog=e.view('a').state.world.extra.dotwRoster;
  for(const l of publicCatalog.leaders){await click(a,'leader-info-'+l.id);assert.ok(hasClass(all(a.root,n=>n.children.includes(by(a,'close-modal')))[0],'gh-dialog-header'));
    assert.equal(by(a,'setup-deck-overview').attributes['aria-pressed'],'true');const groups=all(a.root,n=>n.dataset.deckGroup);assert.equal(groups.length,2);for(const g of groups)assert.equal(all(g,n=>n.dataset.skill).length,3,l.id+' '+g.dataset.deckGroup);
    await click(a,'setup-deck-detail');assert.equal(by(a,'setup-deck-detail').attributes['aria-pressed'],'true');const detailGroups=all(a.root,n=>n.dataset.deckGroup);for(const g of detailGroups){const actual=all(g,n=>n.dataset.cardDefinition);assert.equal(actual.length,6);for(const item of actual){const c=l.deck.find(c=>c.id===item.dataset.cardDefinition);assert.ok(c);assert.ok(imageIds(item).includes('card-art-'+c.id));assert.ok(item.textContent.includes(c.cardFace.abilityDescription));}}
    assert.equal(all(a.root,n=>n.dataset.cardDefinition).length,12);await click(a,'close-modal');}
  assert.equal(e.view('a').revision,0);assert.deepEqual(commands,[]);
  await click(a,'faction-burren');assert.equal(e.view('a').revision,0);assert.deepEqual(commands,[]);assert.equal(by(a,'setup-confirm-faction').disabled,false);
  await click(b,'faction-skarwen');await click(b,'setup-confirm-faction');await sync();assert.equal(e.view('a').revision,1);assert.equal(by(a,'setup-confirm-faction').disabled,true);assert.match(a.root.textContent,/không còn khả dụng/);assert.equal(by(a,'faction-burren').disabled,true);
  await click(a,'faction-guszper');
  // A message about the choice and its retry button stand in the bar that stays in view.
  lost=true;await click(a,'setup-confirm-faction');lost=false;errors.length=0;{const bar=all(a.root,n=>hasClass(n,'dotw-setup-footer'))[0];assert.match(bar.textContent,/Chưa nhận được xác nhận/);assert.equal(all(bar,n=>n.dataset.action==='setup-retry').length,1);assert.equal(all(bar,n=>n.dataset.action==='setup-confirm-faction').length,1);}
  await click(a,'setup-retry');await sync();assert.equal(commands.length,2);
  assert.equal(by(b,'START_SETUP'),undefined);assert.equal(by(a,'START_SETUP').disabled,false);
  await click(a,'START_SETUP');await sync();assert.equal(e.view('a').state.world.publicSelection.phase,'finalized');assert.equal(all(a.root,n=>n.dataset.tile!==undefined).length,37);assert.equal(step(a),undefined);
  for(const client of clients){const hp=all(client.root,n=>n.dataset.resource==='hp');assert.equal(hp.length,2);assert.ok(hp.every(x=>x.textContent==='4/4'&&imageIds(x).includes('hud-hp')));assert.equal(all(client.root,n=>n.dataset.resource==='damage').length,0);const cells=all(client.root,n=>n.dataset.tile!==undefined);assert.ok(cells.some(c=>hasClass(c,'gh-hex-ineligible')));assert.ok(cells.some(c=>hasClass(c,'gh-hex-target')));const layout=all(client.root,n=>hasClass(n,'gh-board-layout'))[0];assert.deepEqual(layout.children.map(c=>c.className),['gh-map-shell','gh-roster']);const header=all(client.root,n=>hasClass(n,'gh-game-head'))[0];assert.ok(all(header,n=>hasClass(n,'gh-guide')).length===1);}
  const tile=id=>e.view(id).state.legalActions.find(x=>x.kind==='PLACE_INITIAL_CAMP').targets[0].id;
  const aTile=tile('a'),bTile=tile('b'),rev=e.view('a').revision;
  assert.equal(by(a,'confirm-initial-camp').disabled,true);assert.equal(by(b,'confirm-initial-camp').disabled,true);
  // Both sides can be looked up already while the starting camps are being placed.
  await click(a,'roster-machine');assert.ok(by(a,'roster-machine-library'));await click(a,'roster-defenders');assert.equal(by(a,'roster-defenders').attributes['aria-pressed'],'true');
  await click(a,'tile-'+aTile);assert.equal(e.view('a').revision,rev);assert.equal(by(a,'confirm-initial-camp').disabled,false);
  await click(b,'tile-'+bTile);await click(b,'confirm-initial-camp');await sync();
  assert.equal(by(a,'tile-'+aTile).attributes['aria-pressed'],'true');assert.equal(all(b.root,n=>hasClass(n,'gh-hex-ineligible')).length,0);assert.equal(by(a,'confirm-initial-camp').disabled,false);assert.equal(by(b,'confirm-initial-camp'),undefined);assert.equal(by(a,'choice-a'),undefined);
  for(const client of clients){const actorRow=id=>all(client.root,n=>n.dataset.actor===id)[0];assert.match(actorRow('a').textContent,/Đang chọn trại/);assert.match(actorRow('b').textContent,/Đã chốt trại/);assert.equal(all(actorRow('a'),n=>n.dataset.tone)[0].dataset.tone,'pending');assert.equal(all(actorRow('b'),n=>n.dataset.tone)[0].dataset.tone,'done');}
  await click(a,'confirm-initial-camp');await sync();const modalOf=c=>all(c.root,n=>n.tag==='dialog')[0];
  // The vote opens by itself in both rooms, each option in the dialog and none in the guide.
  for(const c of clients){assert.equal(modalOf(c).open,true);assert.equal(modalOf(c).dataset.kind,'choice');assert.equal(all(modalOf(c),n=>/^choice-[ab]$/.test(n.dataset.action??'')).length,2);assert.equal(all(all(c.root,n=>hasClass(n,'gh-guide-choices'))[0],n=>/^choice-/.test(n.dataset.action??'')).length,0);assert.equal(by(c,'choice-commit').disabled,true);}
  // Closing only shows the board; the draft waits behind the guide button and it does not reopen by itself.
  await click(a,'choice-a');const voteRevision=e.view('a').revision;await click(a,'choice-close');assert.equal(modalOf(a).open,false);await sync();assert.equal(modalOf(a).open,false);assert.equal(e.view('a').revision,voteRevision);
  assert.equal(by(a,'open-choice').textContent,'Chọn người đi đầu');await click(a,'open-choice');assert.equal(by(a,'choice-a').attributes['aria-pressed'],'true');
  await click(a,'choice-commit');await sync();assert.equal(modalOf(a).open,false);await click(b,'choice-b');await click(b,'choice-commit');await sync();
  assert.equal(by(a,'open-choice').textContent,'Đổi người đi đầu');await click(a,'open-choice');await click(a,'choice-b');await click(a,'choice-commit');await sync();assert.equal(e.view('a').state.world.phase.order[0],'b');assert.equal(by(a,'choice-a'),undefined);assert.deepEqual(errors,[]);
  // Picking a Defender opens the own hand with its confirmation inside.
  for(const c of clients){assert.equal(modalOf(c).open,true);assert.equal(modalOf(c).dataset.kind,'library');assert.equal(by(c,'library-confirm').disabled,true);assert.match(modalOf(c).textContent,/điểm hành động và kỹ năng/);assert.doesNotMatch(c.root.textContent,/\[object/);}await click(b,'close-modal');assert.equal(by(b,'open-choice').textContent,'Chọn Thủ vệ');
  // Both choose a secret local draft via their own hand counter, then explicitly commit from header.
  assert.equal(by(a,'open-hand'),undefined);assert.equal(by(a,'SELECT_CARD'),undefined);assert.equal(by(a,'machine-library'),undefined);
  assert.equal(by(a,'confirm-defender').disabled,true);assert.equal(by(b,'confirm-defender').disabled,true);
  const aCard=e.view('a').state.legalActions.find(x=>x.kind==='SELECT_CARD').targets[0].id,bCard=e.view('b').state.legalActions.find(x=>x.kind==='SELECT_CARD').targets[0].id;
  const before=e.view('a').revision;
  const dialog=c=>all(c.root,n=>n.tag==='dialog')[0],selectButtons=c=>all(c.root,n=>n.dataset.action?.startsWith('hand-card-'));
  await click(a,'library-a');assert.equal(dialog(a).dataset.kind,'library');assert.equal(by(a,'library-tab-0').attributes['aria-pressed'],'true');assert.equal(selectButtons(a).length,3);
  const aBody=all(dialog(a),n=>hasClass(n,'gh-dialog-body'))[0];aBody.scrollTop=100;
  await click(a,'hand-'+aCard);assert.equal(dialog(a).open,true);assert.equal(by(a,'hand-'+aCard).attributes['aria-pressed'],'true');assert.equal(aBody.scrollTop,100);
  const alternate=selectButtons(a).find(n=>n.dataset.action!=='hand-'+aCard).dataset.action;
  await click(a,alternate);assert.equal(by(a,alternate).attributes['aria-pressed'],'true');assert.equal(by(a,'hand-'+aCard).attributes['aria-pressed'],'false');
  await click(a,'hand-'+aCard);
  await click(a,'library-tab-1');assert.equal(selectButtons(a).length,0);await click(a,'library-tab-0');assert.equal(by(a,'hand-'+aCard).attributes['aria-pressed'],'true');
  await click(b,'library-a');assert.equal(selectButtons(b).length,0);await click(b,'close-modal');
  await click(b,'library-b');await click(b,'hand-'+bCard);assert.equal(dialog(b).open,true);
  assert.equal(e.view('a').revision,before);assert.equal(by(a,'confirm-defender').disabled,false);assert.equal(by(b,'confirm-defender').disabled,false);
  for(const c of clients){const head=all(c.root,n=>hasClass(n,'gh-game-head'))[0];assert.ok(all(head,n=>n.dataset.action==='confirm-defender').length===1);assert.equal(dialog(c).open,true);}
  await click(a,'library-confirm');await sync();assert.equal(dialog(a).open,false);assert.equal(by(a,'confirm-defender'),undefined);assert.equal(by(b,'confirm-defender').disabled,false);assert.equal(e.view('b').state.world.extra.dotwDigitalFlow.selection.participants.find(p=>p.actorId==='a').selected,undefined);
  assert.equal(all(all(b.root,n=>n.dataset.actor==='a')[0],n=>hasClass(n,'gh-revealed-card')).length,0);
  assert.equal(dialog(b).open,true);assert.equal(by(b,'hand-'+bCard).attributes['aria-pressed'],'true');await click(b,'close-modal');
  await click(b,'confirm-defender');await sync();assert.ok(e.view('a').state.world.phase.phaseId!=='collect'||e.view('a').state.world.extra.dotwDigitalFlow.selection.phase!=='collecting');assert.deepEqual(errors,[]);
  // Reach a normal action turn through any actual reveal choices. Removing the
  // guide column must not strand mandatory non-map or map-target choices.
  for(let i=0;i<20;i++){
    const state=e.view('a').state;if(!state.pendingChoice){const own=[a,b].find((c,k)=>e.view(['a','b'][k]).state.legalActions.some(x=>x.enabled&&x.kind==='SKIP_REVEAL'));if(!own)break;assert.equal(dialog(own).dataset.kind,'choice');await click(own,'choice-skip');await click(own,'choice-commit');await sync();continue;}
    const owner=state.pendingChoice.ownerId,client=owner==='a'?a:b,choice=e.view(owner).state.pendingChoice,option=choice.options.find(o=>o.id==='skip')??choice.options[0];
    const tile=choice.ordered?.target==='tile'||choice.presentation?.target==='tile';if(!tile){assert.equal(dialog(client).dataset.kind,'choice');assert.equal(dialog(client).open,true);}await click(client,(tile?'tile-':'choice-')+option.id);if(!tile)await click(client,'choice-commit');
    if(by(client,'commit'))await click(client,'commit');await sync();
  }
  const acting=e.view('a').state.world.phase;assert.equal(acting.phaseId,'act');const actor=acting.active==='a'?a:b;
  // Phase choices and turn controls stay in the fixed guide; actions open from the leader on the map.
  const zone=(c,cls)=>all(all(c.root,n=>hasClass(n,'gh-game-head'))[0],n=>hasClass(n,cls))[0];
  assert.ok(all(zone(actor,'gh-guide-commit'),n=>n.dataset.action==='END_ACTIONS').length===1);
  const seat=actor===a?'a':'b',waiting=actor===a?b:a,leaderId=c=>e.view(c).state.world.board.pieces.find(p=>p.definitionId==='organizer'&&p.ownerId===c).id;
  const menu=()=>all(actor.root,n=>hasClass(n,'gh-piece-menu'))[0],menuActions=()=>all(menu(),n=>n.dataset.action?.startsWith('menu-')||n.dataset.locked).map(n=>n.dataset.action??n.dataset.locked),lockedRow=id=>all(menu(),n=>n.dataset.locked===id)[0],offers=()=>e.view(seat).state.legalActions;
  assert.equal(by(actor,'MOVE'),undefined);
  assert.equal(menu().hidden,true);assert.equal(by(waiting,'piece-'+leaderId(seat)).disabled,true);assert.equal(by(waiting,'piece-'+leaderId(seat==='a'?'b':'a')).disabled,true);assert.equal(by(actor,'piece-'+leaderId(seat==='a'?'b':'a')).disabled,true);
  const beforeMenu=e.view('a').revision;await click(actor,'piece-'+leaderId(seat));assert.equal(menu().hidden,false);
  const basic=['MOVE','BUILD_CAMP','HEAL','REGROUP','CLEAR_POLLUTION','DESTROY_MECH','BREACH_WALL','GAIN_ITEM','REWILD_FACTORY','INFILTRATE_CORE'];
  // First page: only the two groups. Actions open their own page.
  assert.deepEqual(menuActions().toSorted(),['menu-actions','menu-close','menu-items']);
  const itemsReady=offers().some(x=>x.enabled&&x.kind.startsWith('USE_'));assert.equal(!!by(actor,'menu-items'),itemsReady);assert.equal(!!lockedRow('menu-items'),!itemsReady);
  await click(actor,'menu-actions');assert.deepEqual(menuActions().toSorted(),['menu-back','menu-close',...basic.map(k=>'menu-'+k)].toSorted());
  for(const k of basic){const offer=offers().find(x=>x.kind===k),b=by(actor,'menu-'+k),locked=lockedRow('menu-'+k);assert.equal(!!b,offer.enabled,k);assert.equal(!!locked,!offer.enabled,k);if(locked){assert.equal(all(locked,n=>n.tag==='button').length,0);assert.equal(all(locked,n=>hasClass(n,'gh-menu-reason')).length,1,k);}}
  assert.equal(all(menu(),n=>hasClass(n,'gh-menu-risk')).length,offers().filter(x=>basic.includes(x.kind)&&x.enabled&&x.randomness==='roll').length);
  await click(actor,'menu-close');assert.equal(menu().hidden,true);await click(actor,'tile-'+e.view(seat).state.world.board.pieces.find(p=>p.id===leaderId(seat)).tileId);assert.equal(menu().hidden,false);
  assert.equal(e.view('a').revision,beforeMenu);
  await click(actor,'menu-actions');await click(actor,'menu-MOVE');assert.equal(menu().hidden,true);assert.match(all(actor.root,n=>hasClass(n,'gh-action-hint'))[0].textContent,/ đi được nhiều ô (Rừng|Núi|Đồng bằng|Đầm lầy) liền nhau trong một lần di chuyển\.$/);const goal=offers().find(x=>x.kind==='MOVE').targets[0].id;assert.equal(by(actor,'tile-'+goal).disabled,false);await click(actor,'cancel-action');assert.equal(by(actor,'tile-'+goal).disabled,true);assert.equal(e.view('a').revision,beforeMenu);
  assert.equal(all(all(actor.root,n=>hasClass(n,'gh-roster'))[0],n=>n.dataset.action==='END_ACTIONS'||n.dataset.action?.startsWith('choice-')).length,0);
  await click(actor,'library-'+(actor===a?'a':'b'));const figure=all(dialog(actor),n=>hasClass(n,'gh-defender-figure')&&all(n,x=>hasClass(x,'gh-active-badge')).length===1);assert.equal(figure.length,1);assert.equal(all(dialog(actor),n=>hasClass(n,'gh-active-badge')).length,1);
  // The active Defender line opens the same viewer-safe library.
  const me=actor===a?'a':'b',rival=me==='a'?'b':'a';await click(actor,'close-modal');await click(actor,'active-defender-'+me);assert.equal(dialog(actor).open,true);
  assert.equal(by(actor,'library-tab-0').textContent,'Tay bài');assert.equal(all(dialog(actor),n=>hasClass(n,'gh-active-badge')).length,1);await click(actor,'close-modal');
  await click(actor,'active-defender-'+rival);assert.equal(by(actor,'library-tab-0').textContent,'Đang hoạt động');assert.ok(all(by(actor,'library-tab-0'),n=>n.dataset.asset==='status-active-run').length===1);assert.equal(all(dialog(actor),n=>hasClass(n,'gh-active-badge')).length,1);await click(actor,'close-modal');
  // Moving goes on from tile to tile; every step is one Move that can be taken back alone, also after ending.
  const ap=()=>e.view(seat).state.world.resources.ap,place=()=>e.view(seat).state.world.board.pieces.find(p=>p.id===leaderId(seat)).tileId,moveOn=async()=>{const to=offers().find(x=>x.kind==='MOVE').targets[0].id;await click(actor,'tile-'+to);await sync();assert.equal(place(),to);};
  const home=place(),full=ap();assert.ok(full>=2,'the fixture hand gives two points');
  await click(actor,'piece-'+leaderId(seat));await click(actor,'menu-actions');await click(actor,'menu-MOVE');assert.equal(by(actor,'cancel-action').textContent,'Bỏ chọn');assert.equal(by(actor,'undo'),undefined);
  await moveOn();const first=place();assert.equal(ap(),full-1);assert.equal(by(actor,'cancel-action').textContent,'Kết thúc chuỗi di chuyển');assert.equal(by(actor,'undo').disabled,false);
  if(full>2){await moveOn();await click(actor,'undo');await sync();assert.equal(place(),first);assert.equal(by(actor,'cancel-action').textContent,'Kết thúc chuỗi di chuyển');}
  await click(actor,'cancel-action');assert.equal(by(actor,'cancel-action'),undefined);assert.equal(by(actor,'END_ACTIONS').disabled,false);
  await click(actor,'undo');await sync();assert.equal(place(),home);assert.equal(ap(),full);assert.equal(by(actor,'cancel-action'),undefined);
});
test('actual registered DOTW release DOM builds 37 hexes and private libraries, machine tab and active hand',async t=>{
  const e=dotwRelease.createEngine({members:[{id:'a',displayName:'A'},{id:'b',displayName:'B'}],settings:{hardMachineCards:7},randomIndex:({upperBound})=>upperBound-1});
  let serial=0;const send=(a,kind,payload={})=>assert.equal(e.dispatch(a,{actorId:a,kind,payload,expectedRevision:e.view(a).revision,commandId:'actual-dom-'+(++serial)}).status,'committed');
  send('a','SELECT_FACTION',{targetId:'burren'});send('b','SELECT_FACTION',{targetId:'guszper'});send('a','START_SETUP');
  for(const a of ['b','a']){const p=e.view(a).state.legalActions.find(x=>x.kind==='PLACE_INITIAL_CAMP');send(a,p.kind,{targetId:p.targets[0].id});}
  for(const a of ['a','b'])send(a,'VOTE_INITIAL_PLAYER',{targetId:'a'});
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),releasePack=JSON.parse(await readFile(new URL('asset-pack.json',releaseBase),'utf8')),cardArtPack=JSON.parse(await readFile(new URL('card-art-pack.json',releaseBase),'utf8'));
  const old=globalThis.document;globalThis.document={head:new TestElement('head'),createElement:t=>new TestElement(t)};
  const root=new TestElement('section'),abort=new AbortController(),errors=[];
  const view=mountRelease(root,{sessionId:'a',signal:abort.signal,read:async()=>({view:e.view('a'),events:[]}),submit:async()=>{throw Error('unexpected command');}},{pack:releasePack,cardArtPack,base:releaseBase,describe:describeDotw,setupActions:{select:'SELECT_FACTION',clear:'CLEAR_FACTION',finalize:'START_SETUP'},sessionOptions:{pollSchedule:()=>1,pollCancel:()=>{},onError:e=>errors.push(e)}});
  t.after(()=>{abort.abort();view.dispose();globalThis.document=old;});await view.refresh();
  const click=id=>{const b=all(root,n=>n.dataset.action===id)[0];assert.ok(b,id);assert.equal(b.disabled,false);b.listeners.get('click')();};
  assert.deepEqual(errors,[]);assert.equal(root.dataset.phase,'play');assert.equal(all(root,n=>n.dataset.tile!==undefined).length,37);
  assert.ok(imageIds(root).includes('portrait-boar'));assert.ok(imageIds(root).includes('camp-orange'));assert.ok(imageIds(root).includes('camp-purple'));
  const rosterCards=all(root,n=>hasClass(n,'gh-faction-horizontal'));assert.equal(rosterCards.length,2);
  for(const row of rosterCards){const identity=all(row,n=>hasClass(n,'gh-faction-identity'))[0],body=all(row,n=>hasClass(n,'gh-faction-body'))[0],piles=all(row,n=>hasClass(n,'gh-faction-piles'))[0];assert.deepEqual(row.children.slice(0,3),[identity,body,piles]);const flag=all(identity,n=>hasClass(n,'gh-faction-flag'))[0];assert.match(flag.dataset.asset,/^faction-flag-/);assert.ok(!hasClass(flag,'gh-metric-art'));assert.equal(all(body,n=>hasClass(n,'gh-item')).length,4);assert.equal(all(body,n=>hasClass(n,'gh-metric')).length,4);assert.ok(!imageIds(body).includes('hud-ap'));assert.equal(piles.children.length,4);const ability=all(body,n=>hasClass(n,'gh-faction-ability'))[0];assert.ok(all(ability,n=>hasClass(n,'gh-faction-detail')).length===1);}
  // A phone held sideways shows one pile per faction and drops only the health limit, so both are marked.
  assert.deepEqual(rosterCards.map(r=>all(r,n=>hasClass(n,'gh-pile-main')).map(n=>n.dataset.action)),[['library-a'],['library-b-pile-1']]);
  for(const r of rosterCards){const hp=all(r,n=>n.dataset.resource==='hp')[0];assert.equal(hp.textContent,'4/4');assert.equal(all(hp,n=>hasClass(n,'gh-metric-max'))[0].textContent,'/4');}
  // Figures that need attention stand out on the faction card, and only at their limits.
  const alerts=change=>{const s=structuredClone(e.view('a').state);change(s);return Object.fromEntries(describeDotw(s,'a').roster.find(r=>r.id==='a').metrics.filter(m=>m.alert).map(m=>[m.id,m.alert]));};
  const own4=(s,k,v)=>{s.world.extra.publicResources.a[k]=v;},campsOf=(s,n)=>{const c=s.world.board.pieces.find(p=>p.ownerId==='a'&&p.definitionId==='camp');s.world.board.pieces=s.world.board.pieces.filter(p=>!(p.ownerId==='a'&&p.definitionId==='camp'));for(let i=0;i<n;i++)s.world.board.pieces.push({...c,id:'camp-test-'+i});};
  assert.deepEqual([0,1,2,3].map(d=>alerts(s=>{own4(s,'damage',d);own4(s,'support',0);}).hp??null),[null,null,'warn','warn']);
  assert.deepEqual([1,2].map(v=>alerts(s=>{campsOf(s,1);own4(s,'support',v);}).support??null),[null,'ready']);
  assert.deepEqual([5,6].map(v=>alerts(s=>{campsOf(s,v);own4(s,'support',0);}).camp??null),[null,'ready']);
  const holes=n=>alerts(s=>{own4(s,'support',0);const m=s.world.board.edgeMarkers.find(x=>x.definitionId==='wall');for(let i=0;i<n;i++)s.world.board.edgeMarkers.push({...m,id:'hole-'+i,assetId:'breach-orange',data:{...m.data,breachedBy:'a'}});}).breach??null;
  assert.deepEqual([holes(5),holes(6)],[null,'warn']);
  assert.deepEqual(alerts(s=>{own4(s,'damage',3);s.world.phase.retired=['a'];}),{});
  const marker=row=>{const slots=all(row,n=>hasClass(n,'gh-faction-marker'));assert.equal(slots.length,1);return imageIds(slots[0]);};
  assert.deepEqual(rosterCards.map(r=>[r.dataset.actor,marker(r)]),[['a',['first-player']],['b',[]]]);
  const flags=(order,retired)=>{const s=structuredClone(e.view('a').state);s.world.phase.order=order;s.world.phase.retired=retired;return describeDotw(s,'a').roster.map(p=>p.goalAssetId??p.firstPlayerAssetId??null);};
  assert.deepEqual(flags(['b','a'],['a']),['status-goal','first-player']);assert.deepEqual(flags(['a','b'],['b']),['first-player','status-goal']);assert.deepEqual(flags(['b','a'],['a','b']),['status-goal','status-goal']);
  const own=rosterCards.find(r=>r.dataset.actor==='a'),other=rosterCards.find(r=>r.dataset.actor==='b');assert.ok(imageIds(own).includes('pile-hand'));assert.ok(!imageIds(other).includes('pile-hand'));
  const pile=(row,id)=>all(row,n=>n.dataset.action===id)[0];assert.equal(pile(own,'library-a-pile-1').textContent,'9');assert.equal(pile(own,'library-a').textContent,'3');assert.equal(pile(other,'library-b-pile-1').textContent,'12');
  click('library-a-pile-1');assert.equal(all(root,n=>n.dataset.action==='library-tab-1')[0].attributes['aria-pressed'],'true');click('close-modal');
  // The Abilities tab lists what the faction choice lists: shared abilities, then the leader's own, for either side.
  for(const [id,open] of [['a','library-a'],['b','library-b']]){
    click(open);click('library-tab-4');const groups=all(root,n=>n.dataset.deckGroup!==undefined),deck=describeDotw(e.view('a').state,'a').roster.find(r=>r.id===id).library.skills.cards;
    assert.equal(all(root,n=>n.dataset.action==='library-tab-4')[0].textContent,'Kỹ năng');assert.deepEqual(groups.map(g=>g.dataset.deckGroup),['core','specific']);
    for(const g of groups)assert.deepEqual(all(g,n=>n.dataset.skill!==undefined).map(n=>n.dataset.skill),[...new Set(deck.filter(c=>(c.cardFace.group==='core')===(g.dataset.deckGroup==='core')).map(c=>c.cardFace.abilityId))]);
    click('library-tab-0');assert.equal(all(root,n=>n.dataset.deckGroup!==undefined).length,0);click('close-modal');
  }
  click('library-b');assert.match(root.textContent,/Đang hoạt động/);assert.ok(!all(root,n=>n.dataset.action?.startsWith('library-tab-')).some(n=>n.textContent==='Tay bài'));click('close-modal');
  const selected=e.view('b').state.legalActions.find(x=>x.kind==='SELECT_CARD');send('b','SELECT_CARD',{targetId:selected.targets[0].id});await view.refresh();
  const sealedOther=all(root,n=>n.dataset.actor==='b')[0];assert.equal(pile(sealedOther,'library-b-pile-1').textContent,'12');assert.ok(!imageIds(sealedOther).includes('pile-hand'));assert.equal(all(sealedOther,n=>hasClass(n,'gh-revealed-card')).length,0);
  const tabState=()=>['roster-defenders','roster-machine'].map(id=>all(root,n=>n.dataset.action===id)[0].attributes['aria-pressed']);assert.deepEqual(tabState(),['true','false']);
  click('roster-machine');assert.deepEqual(tabState(),['false','true']);click('roster-machine-library');assert.match(root.textContent,/Bài Nhà máy/);
  assert.deepEqual([...new Set(imageIds(root).filter(x=>x.startsWith('card-machine-')))].sort(),['card-machine-construction','card-machine-mechs','card-machine-pollution','card-machine-reboot']);
  click('library-tab-2');assert.equal(new Set(imageIds(root).filter(x=>x.startsWith('card-factory-'))).size,4);click('close-modal');click('roster-defenders');
  click('library-a');assert.equal(all(root,n=>n.dataset.action?.startsWith('hand-card-')).length,3);const ownCards=all(root,n=>n.dataset.cardDefinition);assert.equal(ownCards.length,3);assert.ok(ownCards.every(c=>imageIds(c).includes('card-art-'+c.dataset.cardDefinition)));assert.deepEqual(errors,[]);
});
import {createHash} from 'node:crypto';
test('UI-03 release asset bytes match each of the 64 approved binding IDs',async()=>{
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),releasePack=JSON.parse(await readFile(new URL('asset-pack.json',releaseBase),'utf8')),cardArtPack=JSON.parse(await readFile(new URL('card-art-pack.json',releaseBase),'utf8'));
  assert.equal(releasePack.assets.length,64);assert.deepEqual(releasePack.assets,pack.assets);assert.equal(cardArtPack.assets.length,93);assert.ok(cardArtPack.assets.some(a=>a.id==='status-active-run'));assert.equal(cardArtPack.assets.filter(a=>/^card-(machine|factory)-/.test(a.id)).length,8);
  for(const a of [...releasePack.assets,...cardArtPack.assets])assert.equal(createHash('sha256').update(await readFile(new URL(a.file,releaseBase))).digest('hex'),a.sha256,a.id);
});
test('UI-03 release DOM: 37 equal cells, six shared-edge directions, dense slots and public perimeter HUD',async t=>{
  const e=dotwRelease.createEngine({members:['a','b','c','d'].map(id=>({id,displayName:id})),settings:{hardMachineCards:0},randomIndex:({upperBound})=>upperBound-1});
  let serial=0;const send=(a,kind,payload={})=>assert.equal(e.dispatch(a,{actorId:a,kind,payload,expectedRevision:e.view(a).revision,commandId:'ui03-'+(++serial)}).status,'committed');
  for(const [id,l] of [['a','burren'],['b','guszper'],['c','neztor'],['d','zyrinn']])send(id,'SELECT_FACTION',{targetId:l});send('a','START_SETUP');
  for(const id of ['a','b','c','d'])send(id,'PLACE_INITIAL_CAMP',{targetId:e.view(id).state.legalActions.find(x=>x.kind==='PLACE_INITIAL_CAMP').targets[0].id});
  for(const id of ['a','b','c','d'])send(id,'VOTE_INITIAL_PLAYER',{targetId:'a'});
  // Visual stress projection only: not a legal transition or a change to engine state.
  const state=structuredClone(e.view('a').state),w=state.world,b=w.board,cell=b.tiles.find(x=>x.terrainId!=='core'&&x.x===0&&x.y===1),core=b.tiles.find(x=>x.terrainId==='core');
  cell.counters={mech:4,pollution:3};for(const piece of b.pieces.filter(p=>p.definitionId==='organizer'||p.definitionId==='camp'&&p.ownerId==='a'))piece.tileId=cell.id;
  b.pieces.push({id:'stress-factory',definitionId:'factory',tileId:cell.id,ownerId:null});
  const vectors=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
  // Inward gate artwork must be independent of endpoint order for all six
  // possible entrances. The Engine PNG is also native-up rather than +X.
  for(const [x,y] of vectors){
    const neighbor=b.tiles.find(t=>t.x===core.x+x&&t.y===core.y+y),gate={id:'test-gate',definitionId:'gate',from:core.id,to:neighbor.id,assetId:'core-gate'};
    for(const marker of [gate,{...gate,from:gate.to,to:gate.from}]){
      const projection={...state,world:{...w,board:{...b,edgeMarkers:[marker]}}},angle=describeDotw(projection,'a').board.edgeMarkers[0].rotationDeg;
      const rad=(angle-90)*Math.PI/180,dx=-Math.sqrt(3)*(x+y/2),dy=-1.5*y;
      assert.ok(Math.abs(Math.cos(rad)-dx/Math.hypot(dx,dy))<1e-9);assert.ok(Math.abs(Math.sin(rad)-dy/Math.hypot(dx,dy))<1e-9);
      assert.equal(marker.rotationDeg,undefined);
      const slot=describeDotw(projection,'a').board.tiles.find(t=>t.id===core.id).slotLayout;assert.equal(slot,x===-1&&y===0?'counter-right':x===0&&y===1?'bottom-left':undefined);
    }
  }
  b.edgeMarkers=vectors.map(([x,y],i)=>({id:'stress-edge-'+i,definitionId:i===0?'engine':i===4?'gate':'wall',from:cell.id,to:b.tiles.find(t=>t.x===cell.x+x&&t.y===cell.y+y).id,assetId:['engine-board','wall','wall','breach-orange','core-gate','wall'][i],rotationDeg:i===0?90:undefined,label:'Edge'}));
  w.extra.dotwCompanyBoard.toxicTrack=6;w.extra.dotwCompanyBoard.machineDirection='LEFT';const fallenCard=w.extra.dotwRoster.leaders[0].deck.find(c=>c.habitatAssetId==='habitat-forest-maple-r6');w.cards['shared-burial']={count:1,cards:[{id:'fallen-test',definitionId:fallenCard.id}]};
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),releasePack=JSON.parse(await readFile(new URL('asset-pack.json',releaseBase),'utf8')),cardArtPack=JSON.parse(await readFile(new URL('card-art-pack.json',releaseBase),'utf8'));
  const old=globalThis.document;globalThis.document={head:new TestElement('head'),createElement:tag=>new TestElement(tag)};const root=new TestElement('section'),abort=new AbortController(),errors=[];let rev=0;
  const view=mountRelease(root,{sessionId:'a',signal:abort.signal,read:async()=>({view:{revision:rev,state},events:[]}),submit:async()=>{throw Error('unexpected command');}},{pack:releasePack,cardArtPack,base:releaseBase,describe:describeDotw,setupActions:{select:'SELECT_FACTION',clear:'CLEAR_FACTION',finalize:'START_SETUP'},sessionOptions:{pollSchedule:()=>1,pollCancel:()=>{},onError:e=>errors.push(e)}});t.after(()=>{abort.abort();view.dispose();globalThis.document=old;});await view.refresh();
  const one=(node,cls)=>all(node,n=>hasClass(n,cls))[0],cells=all(root,n=>n.dataset.tile!==undefined),dense=cells.find(n=>n.dataset.tile===cell.id);assert.equal(cells.length,37);assert.equal(new Set(cells.map(c=>c.style.values.width)).size,1);assert.deepEqual([...new Set(b.tiles.map(t=>t.y))].sort((a,b)=>a-b).map(y=>b.tiles.filter(t=>t.y===y).length),[4,5,6,7,6,5,4]);assert.ok(cells.every(c=>one(c,'gh-hex-hit').textContent===''));
  assert.equal(one(dense,'gh-cell-organizers').dataset.count,'4');assert.deepEqual(all(one(dense,'gh-cell-organizers'),n=>n.dataset.factionColor).map(n=>n.dataset.factionColor).sort(),['blue','gold','orange','purple']);assert.deepEqual(imageIds(one(dense,'gh-cell-top')),['camp-orange']);assert.deepEqual(imageIds(one(dense,'gh-cell-bottom')),['factory']);assert.deepEqual(imageIds(one(dense,'gh-cell-counter-left')),['mech']);assert.equal(one(dense,'gh-cell-counter-left').textContent,'4');assert.equal(one(dense,'gh-cell-counter-right'),undefined);
  const tokenList=(node,side)=>all(one(node,'gh-cell-counter-'+side),n=>hasClass(n,'gh-cell-token'));
  assert.equal(tokenList(dense,'left').length,1);assert.equal(tokenList(dense,'left')[0].dataset.count,'4');// Pollution is one sheet of mud from the bottom of the tile, always with its number.
  const mudOf=node=>all(one(node,'gh-cell-fill'),n=>hasClass(n,'gh-cell-token'));assert.equal(mudOf(dense).length,1);assert.equal(mudOf(dense)[0].dataset.count,'3');assert.equal(one(dense,'gh-cell-fill').textContent,'3');
  assert.deepEqual(imageIds(one(cells.find(n=>n.dataset.tile===core.id),'gh-cell-counter-left')),['mech']);assert.equal(one(cells.find(n=>n.dataset.tile===core.id),'gh-cell-counter-left').textContent,'');assert.equal(all(root,n=>n.dataset.visualType==='furnace').length,1);
  const edges=all(root,n=>n.dataset.edge!==undefined);assert.equal(edges.length,6);assert.equal(new Set(edges.map(n=>n.style.values['--gh-edge-angle'])).size,6);assert.equal(all(root,n=>hasClass(n,'gh-engine-lights')).length,0);assert.equal(edges[0].style.values['--gh-art-rotation'],'180deg');assert.equal(edges[4].style.values['--gh-art-rotation'],'-30deg');
  const hud=one(root,'gh-perimeter-hud');assert.equal(all(root,n=>n.dataset.resource==='toxic').length,1);assert.equal(all(hud,n=>n.dataset.resource==='machine-direction').length,1);assert.equal(all(hud,n=>n.dataset.resource==='machine-direction')[0].textContent,'Trái');assert.equal(hasClass(all(hud,n=>n.dataset.resource==='toxic')[0],'gh-metric-danger'),false);assert.equal(hasClass(all(hud,n=>n.dataset.resource==='burial-0')[0],'gh-metric-danger'),true);assert.equal(hasClass(all(hud,n=>n.dataset.resource==='rewild')[0],'gh-metric-danger'),false);
  assert.ok(one(root,'gh-hex-stage').children.includes(hud),'perimeter counters must be anchored to actual hex stage');assert.ok(!one(root,'gh-map-shell').children.includes(hud));assert.deepEqual(hud.children.map(n=>n.dataset.hud).sort(),['burial','inventory','rewild','toxic']);assert.ok(imageIds(one(root,'gh-map-burial')).includes('pile-fallen'));assert.equal(all(root,n=>hasClass(n,'gh-faction-horizontal')).length,4);
  // Mechs follow the compact individual/aggregate token rule; the mud rises with its number.
  cell.counters={mech:2,pollution:4};rev++;await view.refresh();
  const alternateDense=all(root,n=>n.dataset.tile===cell.id)[0];assert.equal(tokenList(alternateDense,'left').length,2);assert.equal(mudOf(alternateDense).length,1);assert.equal(mudOf(alternateDense)[0].dataset.count,'4');
  cell.counters={mech:4,pollution:3};
  // Separate projection states: shared direction flips, full mech inventory, and restored core.
  const currentTotal=b.tiles.reduce((n,t)=>n+(t.counters.mech??0),0);cell.counters.mech+=20-currentTotal;w.extra.dotwCompanyBoard.machineDirection='RIGHT';w.extra.dotwCompanyBoard.coreRestored=true;core.counters.mech=0;b.pieces.find(p=>p.id==='stress-factory').definitionId='rewild';b.pieces.find(p=>p.definitionId==='furnace').tileId=cell.id;rev++;await view.refresh();
  const nextHud=one(root,'gh-perimeter-hud');assert.equal(all(nextHud,n=>n.dataset.resource==='machine-direction')[0].textContent,'Phải');assert.equal(hasClass(all(nextHud,n=>n.dataset.resource==='mech')[0],'gh-metric-danger'),true);
  for(const [zone,names] of Object.entries({inventory:['Cơ giáp','Tường','Ô nhiễm','Nhà máy','Hướng Máy'],toxic:['Thang độc tố'],rewild:['Dấu phục hồi'],burial:['Rừng','Đồng bằng','Đầm lầy','Núi']})){
    all(root,n=>n.dataset.action==='hud-info-'+zone)[0].listeners.get('click')();const rows=all(root,n=>hasClass(n,'gh-hud-info-row'));assert.deepEqual(rows.map(r=>all(r,n=>n.tag==='strong')[0].textContent),names);
    assert.ok(rows.every(r=>all(r,n=>hasClass(n,'gh-hud-info-art')).length===1&&all(r,n=>hasClass(n,'gh-hud-info-value')).length===1));
  }
  // One pollution card adds 6, so the counter turns white on red at 25/30, on the board and in its explanation.
  for(const total of [24,25]){
    const other=b.tiles.reduce((n,t)=>n+(t.counters.pollution??0),0)+w.extra.dotwCompanyBoard.toxicTrack;w.extra.dotwCompanyBoard.reservedPollution=total-other;rev++;await view.refresh();
    const shown=all(one(root,'gh-perimeter-hud'),n=>n.dataset.resource==='pollution')[0];assert.equal(shown.textContent,total+'/30');assert.equal(hasClass(shown,'gh-metric-danger'),total===25);
    all(root,n=>n.dataset.action==='hud-info-inventory')[0].listeners.get('click')();const row=all(root,n=>hasClass(n,'gh-hud-info-row')&&n.dataset.resource==='pollution')[0];
    assert.match(row.textContent,/thêm 6 dấu/);assert.equal(all(row,n=>hasClass(n,'gh-hud-info-value'))[0].dataset.danger,total===25?'true':undefined);assert.equal(/thêm một lá phát tán ô nhiễm là 31\/30/.test(row.textContent),total===25);
  }
  w.extra.dotwCompanyBoard.reservedPollution=0;rev++;await view.refresh();
  // The same for the others: a mech card adds 2, a construction card 4 walls, and any factory past the third loses.
  const at=(mech,wall,factory)=>{const st=structuredClone(state),sw=st.world;sw.extra.dotwCompanyBoard.coreRestored=false;for(const t of sw.board.tiles)t.counters.mech=0;sw.board.tiles[0].counters.mech=mech;
    const markers=sw.board.edgeMarkers.filter(m=>m.definitionId!=='wall'),model=sw.board.edgeMarkers.find(m=>m.definitionId==='wall');sw.board.edgeMarkers=[...markers,...Array.from({length:wall},(_,i)=>({...model,id:'limit-wall-'+i}))];
    sw.board.pieces=[...sw.board.pieces.filter(p=>p.definitionId!=='factory'),...Array.from({length:factory},(_,i)=>({id:'limit-factory-'+i,definitionId:'factory',tileId:sw.board.tiles[i].id,ownerId:null}))];
    return Object.fromEntries(describeDotw(st,'a').perimeterHud.inventory.map(m=>[m.id,[m.value>=m.dangerAt,m.dangerLabel]]));};
  const calm=at(18,30,2),red=at(19,31,3);
  for(const [id,text] of [['mech','21/20'],['wall','35/34'],['factory','4/3']]){assert.deepEqual(calm[id],[false,undefined],id);assert.equal(red[id][0],true,id);assert.ok(red[id][1].includes(text),id);}
  // A faction card explains its own figures and items the same way, for every player.
  const cards=all(root,n=>hasClass(n,'gh-faction-horizontal')).map(n=>n.dataset.actor);assert.equal(cards.length,4);
  for(const id of cards)for(const [part,names] of [['metrics',['Sinh lực','Đục lỗ tường','Ủng hộ cho trại kế tiếp','Trại']],['items',['Bản đồ','Tên lửa','Bánh mì','Thuốc']]]){
    all(root,n=>n.dataset.action==='card-info-'+part+'-'+id)[0].listeners.get('click')();const rows=all(root,n=>hasClass(n,'gh-hud-info-row')),title=n=>all(n,x=>x.tag==='strong')[0].textContent;
    assert.deepEqual(rows.map(title).filter(x=>part==='metrics'?x!=='Ủng hộ cho trại kế tiếp':!x.startsWith('Linh trùng')),names.filter(x=>x!=='Ủng hộ cho trại kế tiếp'));
    assert.ok(rows.every(r=>all(r,n=>n.tag==='p').length>=1));
    if(part==='items')assert.ok(rows.every(r=>['Đang có','Chưa có'].includes(all(r,n=>hasClass(n,'gh-hud-info-value'))[0].textContent)));
  }
  assert.ok(one(root,'gh-hex-stage').children.includes(nextHud));assert.equal(all(root,n=>hasClass(n,'gh-perimeter-hud')).length,1);
  const nextCells=all(root,n=>n.dataset.tile!==undefined),nextCore=nextCells.find(n=>n.dataset.tile===core.id),nextDense=nextCells.find(n=>n.dataset.tile===cell.id);assert.ok(imageIds(nextCore).includes('core-restored'));assert.deepEqual(imageIds(one(nextCore,'gh-cell-counter-left')),[]);assert.deepEqual(imageIds(one(nextDense,'gh-cell-bottom')).sort(),['furnace','furnace-fire','rewild']);assert.equal(all(root,n=>n.dataset.visualType==='furnace').length,1);assert.deepEqual(errors,[]);
  // HP is a presentation of the existing damage counter, not a new resource.
  for(const damage of [0,1,2,3,0]){w.extra.publicResources.a.damage=damage;rev++;await view.refresh();const hp=all(all(root,n=>n.dataset.actor==='a')[0],n=>n.dataset.resource==='hp')[0];assert.equal(hp.textContent,(4-damage)+'/4');assert.deepEqual(imageIds(hp),['hud-hp']);}
  const css=await readFile(new URL('style.css',releaseBase),'utf8');assert.match(css,/\.gh-map-shell\{grid-area:map;position:/);assert.match(css,/\.gh-guide\{grid-area:guide\}/);assert.match(css,/\.gh-roster\{grid-area:roster\}/);assert.doesNotMatch(css,/grid-column:auto;grid-row:auto/);assert.match(css,/gh-hex-art\{opacity:\.6\}/);assert.match(css,/grid-template-areas:"map guide roster";grid-template-columns:minmax\(0,1fr\)/);assert.match(css,/100cqh \* var\(--gh-ratio\)/);
});

test('leader menu item levels follow gained items and the active ability without inventing availability',()=>{
  const e=dotwRelease.createEngine({members:[{id:'a',displayName:'A'},{id:'b',displayName:'B'}],settings:{hardMachineCards:0},randomIndex:({upperBound})=>upperBound-1});
  let n=0;const send=(a,kind,payload={})=>assert.equal(e.dispatch(a,{actorId:a,kind,payload,expectedRevision:e.view(a).revision,commandId:'leader-menu-'+(++n)}).status,'committed');
  send('a','SELECT_FACTION',{targetId:'burren'});send('b','SELECT_FACTION',{targetId:'guszper'});send('a','START_SETUP');
  for(const a of ['a','b'])send(a,'PLACE_INITIAL_CAMP',{targetId:e.view(a).state.legalActions.find(x=>x.kind==='PLACE_INITIAL_CAMP').targets[0].id});
  for(const a of ['a','b'])send(a,'VOTE_INITIAL_PLAYER',{targetId:'a'});
  const s=structuredClone(e.view('a').state);assert.equal(describeDotw(s,'a').actionMenu,null);
  s.world.phase.phaseId='act';s.world.phase.active='a';s.world.extra.publicResources.a.ap=0;s.world.extra.publicResources.a['item-maps']=1;
  const deck=s.world.extra.dotwRoster.leaders.find(l=>l.id==='burren').deck,card=deck.find(c=>c.cardFace.abilityId==='fire-scroll');
  s.world.cards['p1-active']={count:1,cards:[{id:'x',definitionId:card.id}]};
  const m=describeDotw(s,'a').actionMenu,maps=m.items.find(i=>i.id==='item-maps');
  assert.equal(m.actions.length,10);assert.ok(m.actions.every(a=>a.reason.map(r=>r.text).join('')==='Đã hết điểm hành động.'&&a.reason[1].conceptId==='HANH_DONG_AP'));assert.equal(maps.available,true);
  assert.deepEqual(maps.uses.map(u=>u.kind),['USE_MAPS_MOVE','USE_MAPS_REGROUP','USE_FIRE_SCROLL']);assert.deepEqual(m.items.find(i=>i.id==='item-bread').uses.map(u=>u.kind),['USE_BREAD']);
  assert.equal(describeDotw(s,'b').actionMenu,null);
});
test('wall and camp choices are picked on the map, including the whole camp tile',async t=>{
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url);
  const tiles=[{id:'t0',x:0,y:0,terrainId:'R'},{id:'t1',x:1,y:0,terrainId:'R'}],pieces=[{id:'camp-1',definitionId:'camp',tileId:'t1',label:'Trại',assetId:'camp-orange'}],edgeMarkers=[{id:'wall-1',from:'t0',to:'t1',assetId:'wall',label:'Tường'}];
  const state=options=>({world:{board:{tiles,pieces,edgeMarkers},phase:'play'},legalActions:[],pendingChoice:{choiceId:'c',ownerId:'viewer',undo:'lock',options,presentation:{target:'list',prompt:'Chọn trên bản đồ'}},terminal:false});
  const m=testMount(t,state([{id:'wall-1',label:'Tường phía đông'}]),s=>s.world,mountRelease,{pack:JSON.parse(await readFile(new URL('asset-pack.json',releaseBase),'utf8')),base:releaseBase}),by=id=>all(m.root,n=>n.dataset.action===id)[0];await m.view.refresh();assert.deepEqual(m.errors,[]);
  assert.equal(by('choice-wall-1'),undefined);assert.equal(by('edge-wall-1').disabled,false);assert.equal(by('piece-camp-1').disabled,true);assert.match(m.root.textContent,/Chọn trên bản đồ/);
  by('edge-wall-1').listeners.get('click')();assert.ok(by('commit'));assert.match(m.root.textContent,/Đang chọn: Tường phía đông/);
  await m.change(state([{id:'camp-1',label:'Trại của bạn'}]));assert.equal(by('edge-wall-1').disabled,true);assert.equal(by('piece-camp-1').disabled,false);assert.equal(by('tile-t1').disabled,false);assert.equal(by('tile-t0').disabled,true);
  by('tile-t1').listeners.get('click')();assert.match(m.root.textContent,/Đang chọn: Trại của bạn/);
  await m.change(state([{id:'camp-1',label:'Trại'},{id:'skip',label:'Không dùng'}]));assert.ok(by('choice-skip'));assert.deepEqual(m.errors,[]);
});

test('B2/B4/C1 menu and guide: points before and after, damage forecast, waiting reason, and one rule dialog that never plays',async t=>{
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,releaseBase),'utf8')),ruleConcepts=await read('rule-concepts.json');
  const e=dotwRelease.createEngine({members:[{id:'viewer',displayName:'An'},{id:'b',displayName:'Bình'}],settings:{hardMachineCards:0},randomIndex:({upperBound})=>upperBound-1});
  let n=0;const send=(a,kind,payload={})=>assert.equal(e.dispatch(a,{actorId:a,kind,payload,expectedRevision:e.view(a).revision,commandId:'rules-'+(++n)}).status,'committed');
  send('viewer','SELECT_FACTION',{targetId:'burren'});send('b','SELECT_FACTION',{targetId:'guszper'});send('viewer','START_SETUP');
  for(const a of ['viewer','b'])send(a,'PLACE_INITIAL_CAMP',{targetId:e.view(a).state.legalActions.find(x=>x.kind==='PLACE_INITIAL_CAMP').targets[0].id});
  for(const a of ['viewer','b'])send(a,'VOTE_INITIAL_PLAYER',{targetId:'viewer'});
  for(let i=0;i<20&&e.view('viewer').state.world.phase.phaseId!=='act';i++){
    const p=e.view('viewer').state.pendingChoice;if(p){const own=e.view(p.ownerId).state.pendingChoice;send(p.ownerId,'ANSWER_CHOICE',{choiceId:own.choiceId,optionId:(own.options.find(o=>o.id==='skip')??own.options[0]).id});continue;}
    const late=['viewer','b'].find(a=>e.view(a).state.legalActions.some(x=>x.enabled&&x.kind==='SKIP_REVEAL'));if(late){send(late,'SKIP_REVEAL');continue;}
    const a=['viewer','b'].find(a=>e.view(a).state.legalActions.some(x=>x.enabled&&x.kind==='SELECT_CARD'));send(a,'SELECT_CARD',{targetId:e.view(a).state.legalActions.find(x=>x.kind==='SELECT_CARD').targets[0].id});
  }
  const state=structuredClone(e.view('viewer').state),x=state.world.extra;assert.equal(state.world.phase.active,'viewer');
  x.publicResources.viewer.ap=2;x.publicResources.viewer.damage=2;x.dotwActionRisk={actorId:'viewer',threat:'melee',roll:true,min:0,max:2};state.canUndo=false;for(const a of state.legalActions)if(a.costs[0]?.resourceId==='ap')a.randomness='roll';
  const words=runs=>runs.map(r=>r.text).join(''),menuOf=s=>describeDotw(s,'viewer').actionMenu;
  const risk=()=>{const r=menuOf(state).risk;return [words(r.note),r.fall&&words(r.fall)];},falls='Thủ vệ có nguy cơ ngã xuống';
  assert.deepEqual(risk(),['Nhận 0–2 sát thương cận chiến',falls]);
  x.publicResources.viewer.damage=1;assert.deepEqual(risk(),['Nhận 0–2 sát thương cận chiến',null]);
  x.dotwActionRisk={actorId:'viewer',threat:'ranged',roll:true,min:0,max:1};x.publicResources.viewer.damage=2;assert.deepEqual(risk(),['Nhận 0–1 sát thương tầm xa',null]);
  x.publicResources.viewer.damage=3;assert.deepEqual(risk(),['Nhận 0–1 sát thương tầm xa',falls]);x.publicResources.viewer.damage=2;
  assert.equal(menuOf(state).actions.find(a=>a.kind==='HEAL').note,'Sinh lực 2 → 4');assert.equal(menuOf(state).items.find(i=>i.id==='item-bread').uses[0].note,'Điểm hành động 2 → 3');
  // An extra way to use an item exists only while the active Defender has that skill.
  const uses=ability=>{const s=structuredClone(state);for(const l of s.world.extra.dotwRoster?.leaders??[])for(const c of l.deck)c.cardFace.abilityId=ability;const seen=describeDotw(s,'viewer');const face=seen.roster.find(r=>r.id==='viewer').revealedCard.cardFace.abilityId;return {face,kinds:seen.actionMenu.items.flatMap(i=>i.uses.map(u=>u.kind)).filter(k=>['USE_FIRE_SCROLL','USE_TRAVELLING_LIBRARY','USE_FEINT'].includes(k))};};
  for(const [ability,kinds] of [['comrade',[]],['fire-scroll',['USE_FIRE_SCROLL']],['travelling-library',['USE_TRAVELLING_LIBRARY']],['feint',['USE_FEINT']]]){const got=uses(ability);assert.equal(got.face,ability);assert.deepEqual(got.kinds,kinds);}
  // Waiting lines name the player and the decision, from public facts only.
  const other=structuredClone(state);other.world.phase.active='b';other.world.extra.publicResources.b.ap=3;other.legalActions=[];assert.equal(describeDotw(other,'viewer').waiting,'Chờ Bình hành động. Còn 3 điểm hành động.');
  other.pendingChoice={choiceId:'c',ownerId:'b',undo:'allow'};assert.equal(describeDotw(other,'viewer').waiting,'Chờ Bình chọn tiếp để hoàn tất hành động vừa thực hiện.');
  other.world.phase.phaseId='reveal';const skill=describeDotw(other,'viewer').roster.find(r=>r.id==='b').revealedCard.cardFace.abilityLabel;assert.equal(describeDotw(other,'viewer').waiting,'Chờ Bình quyết định kỹ năng khi lật “'+skill+'”.');
  assert.equal(describeDotw(other,'b').waiting,null);assert.equal(describeDotw(state,'viewer').waiting,null);
  const mounted=testMount(t,state,describeDotw,mountRelease,{pack:await read('asset-pack.json'),cardArtPack:await read('card-art-pack.json'),ruleConcepts,overviewPack:await read('concept-overview-pack.json'),base:releaseBase},[{id:'9:0',revision:9,kind:'DOTW_REVEAL_SKIPPED',payload:{actorId:'b',abilityId:'ambush',label:'Phục kích',reason:'không có cơ giáp ở ô của thủ lĩnh.'}}]),{root,view,errors,commands}=mounted;await view.refresh();
  const by=id=>all(root,n=>n.dataset.action===id)[0],click=async id=>{assert.ok(by(id),id);await by(id).listeners.get('click')();},text=cls=>all(root,n=>hasClass(n,cls)).map(n=>n.textContent).join('|'),dialog=all(root,n=>n.tag==='dialog')[0];
  assert.match(text('gh-undo-note'),/Chưa có bước nào để quay lại/);assert.equal(by('undo'),undefined);
  await click(all(root,n=>hasClass(n,'gh-opens-menu')&&n.dataset.action?.startsWith('piece-'))[0].dataset.action);
  await click('menu-actions');const menuBox=all(root,n=>hasClass(n,'gh-piece-menu'))[0];
  // The usual price is not repeated. Damage is worded only where the offer rolls,
  // so an action that costs nothing, or one that never rolls, is not mislabelled.
  assert.doesNotMatch(menuBox.textContent,/điểm hành động|2 → 1/i);assert.equal(all(menuBox,n=>n.dataset.asset==='hud-ap').length,0);
  const ready=state.legalActions.filter(a=>a.enabled&&a.costs[0]?.resourceId==='ap'),riskOf=kind=>all(all(root,n=>hasClass(n,'gh-piece-menu'))[0],n=>hasClass(n,'gh-menu-row')&&n.children[0].dataset.action==='menu-'+kind).flatMap(b=>all(b,n=>hasClass(n,'gh-menu-risk')).map(n=>n.textContent));
  assert.ok(ready.length);for(const a of ready)assert.deepEqual(riskOf(a.kind),['Nhận 0–1 sát thương tầm xa']);assert.equal(all(menuBox,n=>hasClass(n,'gh-menu-danger')).length,0);
  const calm=structuredClone(state);for(const a of calm.legalActions)if(a.kind==='MOVE'){a.randomness='none';a.costs=[{actorId:'viewer',resourceId:'ap',amount:-2}];}calm.world.extra.publicResources.viewer.damage=3;await mounted.change(calm);
  assert.deepEqual(riskOf('MOVE'),[]);assert.ok(all(all(root,n=>hasClass(n,'gh-menu-row')&&n.children[0].dataset.action==='menu-MOVE')[0],n=>n.dataset.asset==='hud-ap').length>0);assert.equal(text('gh-menu-danger'),ready.length>1?'Thủ vệ có nguy cơ ngã xuống':'');await mounted.change({...state});
  // A row that can be chosen is one button plus its underlined name beside it, never inside it.
  assert.ok(all(root,n=>hasClass(n,'gh-menu-row')).every(r=>all(r,n=>hasClass(n,'gh-menu-label'))[0].children[0].dataset.action?.startsWith('rule-')));
  const rows=all(root,n=>hasClass(n,'gh-menu-row')),lockedRows=all(root,n=>hasClass(n,'gh-menu-locked'));assert.equal(rows.length+lockedRows.length,10);assert.ok(rows.every(r=>r.children[0].dataset.action.startsWith('menu-')&&!r.children[0].disabled&&!all(r.children[0],n=>n.dataset.action?.startsWith('rule-')).length));
  // No separate rule button; order never depends on what can be done.
  assert.doesNotMatch(menuBox.textContent,/Luật|Chưa thực hiện được/);const inMenu=all(root,n=>hasClass(n,'gh-menu-list'))[0].children.map(n=>n.dataset.locked??n.children[0].dataset.action);assert.deepEqual(inMenu,describeDotw(state,'viewer').actionMenu.actions.map(a=>'menu-'+a.kind));
  assert.ok(lockedRows.length&&lockedRows.every(r=>!all(r,n=>n.tag==='button').length&&all(r,n=>hasClass(n,'gh-menu-label'))[0].children[0].dataset.action?.startsWith('rule-')));
  // Reading a rule from the menu keeps the menu; the chosen action's own name is linked in the guide.
  await click('rule-SAT_THUONG_TAM_XA');assert.equal(dialog.open,true);await click('close-modal');assert.equal(all(root,n=>hasClass(n,'gh-piece-menu'))[0].hidden,false);await click('menu-MOVE');
  await click('rule-DI_CHUYEN');assert.equal(dialog.open,true);assert.equal(dialog.dataset.kind,'concept');const title=()=>all(dialog,n=>n.tag==='h2')[0].textContent;assert.equal(title(),'Di chuyển thủ lĩnh');assert.equal(by('rule-back').hidden,true);
  // Two tabs, the approved picture first; the same text links lead on from both.
  const art=()=>all(dialog,n=>n.tag==='img').map(n=>n.dataset.asset).join();
  assert.equal(art(),'concept-overview-05');assert.equal(all(dialog,n=>hasClass(n,'gh-rule-text')).length,0);assert.match(dialog.textContent,/“quê hương” là địa hình phe/);
  await click('concept-detail');assert.equal(art(),'');assert.ok(all(dialog,n=>hasClass(n,'gh-rule-text')).length>5);await click('concept-overview');assert.equal(art(),'concept-overview-05');
  const inside=id=>all(dialog,n=>n.dataset.action==='rule-'+id)[0];await inside('HANH_LANG').listeners.get('click')();assert.equal(title(),'Hành lang');assert.equal(by('rule-back').hidden,false);assert.equal(inside('HANH_LANG'),undefined);
  // A new revision must not close the text being read; a loop returns instead of growing.
  await mounted.change({...state});assert.equal(dialog.open,true);assert.equal(title(),'Hành lang');
  await inside('DI_CHUYEN').listeners.get('click')();assert.equal(title(),'Di chuyển thủ lĩnh');assert.equal(by('rule-back').hidden,true);
  await inside('HANH_LANG').listeners.get('click')();await click('rule-back');assert.equal(title(),'Di chuyển thủ lĩnh');await click('close-modal');assert.equal(dialog.open,false);
  assert.equal(all(root,n=>hasClass(n,'gh-cost'))[0].textContent,'Điểm hành động 2 → 1');assert.equal(text('gh-roll-note'),'Nhận 0–1 sát thương tầm xa');await click('cancel-action');
  await click('END_ACTIONS');assert.match(text('gh-lock'),/Còn 2 điểm hành động chưa dùng sẽ mất\. Không thể quay lại sau khi chốt\./);
  // The passed-over reveal is announced in the event line and stays in the history.
  await click('cancel-stage');for(let i=0;i<8;i++)await mounted.change({...state});assert.equal(text('gh-event'),'Bỏ qua Phục kích: không có cơ giáp ở ô của thủ lĩnh.');
  assert.deepEqual(commands,[]);assert.deepEqual(errors,[]);
});
test('approved card faces, turn dot, two-row Defender button, and rules that return to the text they came from',async t=>{
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,releaseBase),'utf8')),ruleConcepts=await read('rule-concepts.json'),pack=await read('asset-pack.json'),cardArtPack=await read('card-art-pack.json');
  const e=dotwRelease.createEngine({members:[{id:'viewer',displayName:'An'},{id:'b',displayName:'Bình'}],settings:{hardMachineCards:7},randomIndex:({upperBound})=>upperBound-1});
  let n=0;const send=(a,kind,payload={})=>assert.equal(e.dispatch(a,{actorId:a,kind,payload,expectedRevision:e.view(a).revision,commandId:'faces-'+(++n)}).status,'committed');
  send('viewer','SELECT_FACTION',{targetId:'burren'});send('b','SELECT_FACTION',{targetId:'guszper'});send('viewer','START_SETUP');
  for(const a of ['viewer','b'])send(a,'PLACE_INITIAL_CAMP',{targetId:e.view(a).state.legalActions.find(x=>x.kind==='PLACE_INITIAL_CAMP').targets[0].id});
  for(const a of ['viewer','b'])send(a,'VOTE_INITIAL_PLAYER',{targetId:'viewer'});
  for(let i=0;i<20&&e.view('viewer').state.world.phase.phaseId!=='act';i++){
    const p=e.view('viewer').state.pendingChoice;if(p){const own=e.view(p.ownerId).state.pendingChoice;send(p.ownerId,'ANSWER_CHOICE',{choiceId:own.choiceId,optionId:(own.options.find(o=>o.id==='skip')??own.options[0]).id});continue;}
    const late=['viewer','b'].find(a=>e.view(a).state.legalActions.some(x=>x.enabled&&x.kind==='SKIP_REVEAL'));if(late){send(late,'SKIP_REVEAL');continue;}
    const a=['viewer','b'].find(a=>e.view(a).state.legalActions.some(x=>x.enabled&&x.kind==='SELECT_CARD'));send(a,'SELECT_CARD',{targetId:e.view(a).state.legalActions.find(x=>x.kind==='SELECT_CARD').targets[0].id});
  }
  const state=structuredClone(e.view('viewer').state);state.world.extra.dotwDigitalFlow.passives=[{id:'passive-test',actorId:'viewer',label:'Kỹ năng duy trì thử',scope:'all'}];
  const mounted=testMount(t,state,describeDotw,mountRelease,{pack,cardArtPack,ruleConcepts,base:releaseBase}),{root,view,errors,commands}=mounted;await view.refresh();
  const by=id=>all(root,n=>n.dataset.action===id)[0],click=async id=>{assert.ok(by(id),id);await by(id).listeners.get('click')();},dialog=all(root,n=>n.tag==='dialog')[0],title=()=>all(dialog,n=>n.tag==='h2')[0].textContent,inside=cls=>all(dialog,n=>hasClass(n,cls));
  const dots=()=>all(root,n=>hasClass(n,'gh-turn-dot')).length&&['roster-defenders','roster-machine'].filter(id=>all(by(id),n=>hasClass(n,'gh-turn-dot')).length);assert.deepEqual(dots(),['roster-defenders']);
  // Name before the dash; then habitat, action points left and the ability type.
  const card=describeDotw(state,'viewer').roster[0].revealedCard,line=by('active-defender-viewer');assert.equal(line.children.length,2);assert.equal(line.children[0].textContent,card.label.split(/\s[-–—]\s/)[0]);assert.ok(!/[-–—]/.test(line.children[0].textContent));
  assert.equal(line.children[1].textContent,String(state.world.extra.publicResources.viewer.ap));assert.deepEqual(imageIds(line),['status-active-run',card.habitatAssetId,'hud-ap',card.cardFace.activation.endsWith('_REVEAL')?'ability-reveal':'ability-ongoing']);assert.match(line.title,/ · \d điểm hành động · (Khi lật|Duy trì)$/);
  // White on red as soon as no action points are left, and only then.
  for(const left of [0,1]){const next=structuredClone(state);next.world.extra.publicResources.viewer.ap=left;await mounted.change(next);const ap=all(by('active-defender-viewer'),n=>hasClass(n,'gh-defender-ap'))[0];assert.equal(ap.textContent,String(left));assert.equal(hasClass(ap,'gh-metric-danger'),left===0);}
  await mounted.change(state);
  // The faction card never repeats ongoing skill text under the active Defender button.
  {const cards=all(root,n=>hasClass(n,'gh-faction-horizontal'));assert.equal(cards.length,2);assert.ok(cards.every(r=>!all(r,n=>hasClass(n,'gh-ongoing')).length));}
  // Terrain art is fitted per master and the groove is geometry, never a PNG margin.
  {const css=await readFile(new URL('style.css',releaseBase),'utf8');for(const id of ['terrain-forest','terrain-mountain','terrain-plains','terrain-wetland','core-active','core-restored'])assert.ok(css.includes('.gh-hex-art[data-asset='+id+']{--art-width:'),id);assert.ok(css.includes('.gh-hex-cell::after{content:"";position:absolute;inset:-5%'));}
  // Every Machine and Factory card has the approved steps, badge and links.
  await click('roster-machine');await click('roster-machine-library');
  const faces=()=>inside('gh-illustrated-card'),steps=c=>all(c,n=>n.tag==='li'),badge=c=>all(c,n=>hasClass(n,'gh-card-badge')).map(n=>n.textContent).join('');
  assert.equal(faces().length,7);assert.deepEqual(inside('gh-library-section').map(n=>n.textContent),['Lá khó: thêm bước số đỏ']);assert.match(dialog.textContent,/7 lá: 0 lá thường và 7 lá khó/);
  assert.deepEqual(faces().map(c=>[badge(c),steps(c).length,steps(c).filter(n=>hasClass(n,'gh-step-extra')).length].join('/')),['Khó/2/1','Khó/2/1','Khó/2/1','Khó/3/1','Khó/3/1','Khó/3/1','Khó/3/1']);
  assert.ok(faces().every(c=>!/khó/.test(all(c,n=>hasClass(n,'gh-illustration-title'))[0].textContent)));
  await click('library-tab-2');assert.equal(faces().length,12);assert.ok(faces().every(c=>/^#\d+$/.test(badge(c))&&steps(c).length===4));
  // Reading a rule from a card: Close and Back both return to the same tab.
  const link=all(faces()[0],n=>n.dataset.action==='rule-THANG_DOC_TO')[0],before=dialog.dataset.kind;
  for(const leave of ['close-modal','rule-back']){await link.listeners.get('click')();assert.equal(title(),'Thang độc tố');assert.equal(by('rule-back').hidden,false);await click(leave);assert.equal(dialog.open,true);assert.equal(dialog.dataset.kind,before);assert.equal(faces().length,12);assert.equal(by('library-tab-2').attributes['aria-pressed'],'true');}
  await click('close-modal');assert.equal(dialog.open,false);
  // Faction card notes link to their rule and come back to the same note.
  await click('roster-defenders');const cardInfo=all(root,n=>/^card-info-/.test(n.dataset.action??'')).map(n=>n.dataset.action);assert.ok(cardInfo.length>=2);
  for(const action of cardInfo){await click(action);assert.equal(dialog.dataset.kind,'hud');const heading=title(),links=all(dialog,n=>/^rule-/.test(n.dataset.action??''));assert.ok(links.length>=4);await links.at(-1).listeners.get('click')();assert.notEqual(title(),heading);await click('rule-back');assert.equal(title(),heading);await click('close-modal');assert.equal(dialog.open,false);}
  await click('roster-machine');
  await click('hud-info-toxic');await all(dialog,n=>n.dataset.action==='rule-THAM_HOA_DOC_TO')[0].listeners.get('click')();assert.equal(title(),'Thảm họa độc tố');await click('close-modal');assert.equal(dialog.dataset.kind,'hud');assert.equal(title(),'Thang độc tố');await click('close-modal');assert.equal(dialog.open,false);
  // Every Defender effect in the catalog has linked wording equal to the live text.
  const linked=new Set(ruleConcepts.cards.abilities.map(runs=>runs.map(r=>r.text).join('')));for(const l of state.world.extra.dotwRoster.leaders)for(const c of l.deck)assert.ok(linked.has(c.cardFace.abilityDescription),c.id);
  const hard=state.world.extra.machineCatalog.machines.find(m=>m.type==='mechs'&&m.hard),resolving=structuredClone(state);resolving.world.resolvingCards=[{sequenceId:'machine',actorId:'viewer',card:{id:'x',definitionId:hard.id,label:hard.label,description:hard.description}}];
  await mounted.change(resolving);assert.deepEqual(dots(),['roster-machine']);const live=all(root,n=>hasClass(n,'gh-resolving-card'))[0];assert.equal(steps(live).length,3);assert.equal(badge(live),'Khó');
  assert.deepEqual(errors,[]);assert.deepEqual(commands,[]);
});
test('rule reference: 56 linked concepts and one of Critter Moon, every used ID exists, and the view still works without the file',async()=>{
  const data=JSON.parse(await readFile(new URL('../src/games/dotw/0.1.0/rule-concepts.json',import.meta.url),'utf8')),ids=new Set(data.concepts.map(c=>c.id)),entry=await readFile(new URL('../src/games/dotw/0.1.0/entry.js',import.meta.url),'utf8');
  assert.equal(ids.size,57);assert.ok(ids.has('LINH_TRUNG'));const used=[...entry.matchAll(/'([A-Z]+(?:_[A-Z]+)+|THUOC)'/g)].map(m=>m[1]).filter(x=>!/^(MOVE|BUILD|HEAL|REGROUP|CLEAR|DESTROY|BREACH|GAIN|REWILD|INFILTRATE|USE|SKIP|END|SELECT|START)_/.test(x));assert.ok(used.length>25);assert.deepEqual(used.filter(x=>!ids.has(x)),[]);
  const withPictures=createRuleConcepts(data,JSON.parse(await readFile(new URL('../src/games/dotw/0.1.0/concept-overview-pack.json',import.meta.url),'utf8')),new URL('../src/games/dotw/0.1.0/',import.meta.url));
  assert.deepEqual([...ids].filter(id=>!withPictures.overview(id)),['DIA_HINH']);assert.throws(()=>createRuleConcepts(data,null,null,{DIA_HINH:{lead:[],overview:[],scenes:[]}}),/rule topic/);assert.match(String(withPictures.overview('LINH_TRUNG').url),/concept-overview-57\.png\?v=[a-f0-9]{10}$/);
  assert.equal(createRuleConcepts(null),null);assert.equal(createRuleConcepts(data).get('KHONG_CO'),null);assert.throws(()=>createRuleConcepts({...data,concepts:[{id:'A',title:'A',rules:[[{text:'x',conceptId:'B'}]]}]}));
});

test('damage roll: the live line keeps the result until the die stops; long moves take longer',async()=>{
  const m=await import('../src/games/dotw/0.1.0/view-bindings.js'),roll={kind:'RANDOM_RESOLVED',payload:{actorId:'a',threat:'melee',displayFace:'double-slash',damage:2}};
  assert.equal(m.dotwEventLabel(roll,{}),'Đang tung xúc xắc sát thương');assert.equal(m.dotwEventAsset(roll,{}),null);assert.equal(m.dotwEventLabel(roll),'Xúc xắc sát thương: nhận 2 sát thương cận chiến');assert.equal(m.dotwEventAsset(roll),'die-face-double-slash');
  // The solid die carries the printed sides and always rests on the drawn face.
  const {dieSides}=await import('../src/runtime/board-motion.js');
  for(const displayFace of ['target','double-slash','blank']){const {face,faces}=m.dotwEventRoll({...roll,payload:{...roll.payload,displayFace}}),die=dieSides(faces,face);assert.equal(die.sides[die.at],face);assert.deepEqual(['target','double-slash','blank'].map(f=>die.sides.filter(s=>s==='die-face-'+f).length),[4,1,1]);}
  assert.equal(new Set(['a','b','c','d','e','f'].map(f=>dieSides(['a','b','c','d','e','f'],f).rest)).size,6);assert.equal(dieSides(['a','b'],'z').sides[0],'z');
  assert.equal(m.dotwEventRoll(roll).face,'die-face-double-slash');assert.equal(m.dotwEventRoll({...roll,payload:{...roll.payload,displayFace:'blank',damage:0}}).caption,'Không nhận sát thương');assert.equal(m.dotwEventRoll({kind:'PIECE_MOVED',payload:{}}),null);
  const move=n=>m.dotwEventDuration({kind:'PIECE_MOVED',payload:{path:Array(n).fill('t')}});assert.ok(move(4)>move(2)&&move(40)<=1500);assert.equal(m.dotwChangedAsset({kind:'RESOURCE_CHANGED',payload:{resourceId:'damage'}}),'hud-hp');
});

test('Machine deck tab holds the 7 cards of this room and shrinks as they are used, never in draw order',()=>{
  for(const hardCount of [0,3,7]){
    let samples=0;const e=dotwRelease.createEngine({members:[{id:'a',displayName:'A'},{id:'b',displayName:'B'}],settings:{hardMachineCards:hardCount},randomIndex:({upperBound})=>(samples++*7+3)%upperBound});
    let n=0;const send=(a,kind,payload={})=>assert.equal(e.dispatch(a,{actorId:a,kind,payload,expectedRevision:e.view(a).revision,commandId:'deck-'+(++n)}).status,'committed');
    assert.equal(e.view('a').state.world.extra.machineDeck,null);
    send('a','SELECT_FACTION',{targetId:'burren'});send('b','SELECT_FACTION',{targetId:'guszper'});send('a','START_SETUP');
    const state=structuredClone(e.view('a').state),ids=state.world.extra.machineDeck,tab=s=>describeDotw(s,'a').machineLibrary.tabs[0];
    assert.equal(ids.length,7);assert.equal(ids.filter(x=>x.endsWith('-hard')).length,hardCount);assert.deepEqual(ids,[...ids].sort());assert.deepEqual(e.view('b').state.world.extra.machineDeck,ids);
    assert.deepEqual(tab(state).cards.map(c=>c.id).sort(),ids);assert.match(tab(state).note,new RegExp((7-hardCount)+' lá thường và '+hardCount+' lá khó'));assert.match(tab(state).label,/· 7$/);
    // One card resolving and one used: both have left the deck list.
    state.world.cards['shared-machine-active'].cards=[{id:'x',definitionId:ids[0]}];state.world.cards['shared-machine-discard'].cards=[{id:'y',definitionId:ids[4]}];
    assert.deepEqual(tab(state).cards.map(c=>c.id).sort(),ids.filter((_,i)=>![0,4].includes(i)));
  }
});

test('Machine and Factory tabs each count the cards they list; a card being resolved is named, not lost',()=>{
  let samples=0;const e=dotwRelease.createEngine({members:[{id:'a',displayName:'A'},{id:'b',displayName:'B'}],settings:{hardMachineCards:2},randomIndex:({upperBound})=>(samples++*7+3)%upperBound});
  let n=0;const send=(a,kind,payload={})=>assert.equal(e.dispatch(a,{actorId:a,kind,payload,expectedRevision:e.view(a).revision,commandId:'pile-'+(++n)}).status,'committed');
  send('a','SELECT_FACTION',{targetId:'burren'});send('b','SELECT_FACTION',{targetId:'guszper'});send('a','START_SETUP');
  const state=structuredClone(e.view('a').state),{machineDeck,machineCatalog:{factories}}=state.world.extra,zones=state.world.cards,tabs=()=>describeDotw(state,'a').machineLibrary.tabs;
  const check=want=>{const all=tabs();assert.deepEqual(all.map(t=>t.label),want);for(const t of all)assert.equal(+t.label.split(' · ')[1],t.cards.length);};
  check(['Bài Máy · 7','Máy đã dùng · 0','Bài Nhà máy · 12','Nhà máy đã dùng · 0']);for(const t of tabs())assert.doesNotMatch(t.note??'',/Đang xử lý/);
  zones['shared-machine-discard'].cards=machineDeck.slice(0,2).map((definitionId,i)=>({id:'m'+i,definitionId}));zones['shared-machine-active'].cards=[{id:'now',definitionId:machineDeck[2]}];
  zones['shared-factory-discard'].cards=[{id:'f0',definitionId:factories[0].id}];zones['shared-factory-active'].cards=[{id:'f1',definitionId:factories[1].id}];
  check(['Bài Máy · 4','Máy đã dùng · 2','Bài Nhà máy · 10','Nhà máy đã dùng · 1']);
  assert.ok(tabs()[2].note.endsWith('Đang xử lý, chưa tính vào tab nào: '+factories[1].label+'.'));assert.match(tabs()[0].note,/Đang xử lý/);
});

test('the ? guide explains both pings when the room can ping, and leaves them out when it cannot',async t=>{
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,releaseBase),'utf8')),packs={pack:await read('asset-pack.json'),cardArtPack:await read('card-art-pack.json'),ruleConcepts:await read('rule-concepts.json'),setupLayout:true,base:releaseBase};
  const e=dotwRelease.createEngine({members:['viewer','b'].map(id=>({id,displayName:id})),settings:{hardMachineCards:0},randomIndex:({upperBound})=>upperBound-1});
  for(const ping of [async()=>{},undefined])await t.test(ping?'can ping':'cannot ping',async t=>{
    const m=testMount(t,e.view('viewer').state,describeDotw,mountRelease,packs,[],ping?{ping}:{});await m.view.refresh();
    const dialog=all(m.root,n=>n.tag==='dialog')[0],tip=()=>all(dialog,n=>hasClass(n,'gh-help-tip'));assert.equal(dialog.dataset.kind,'help');assert.equal(tip().length,0);
    await all(dialog,n=>n.dataset.action==='help-screen')[0].listeners.get('click')();assert.equal(tip().length,1);
    assert.match(tip()[0].textContent,/bấm hình Thủ lĩnh trên thẻ phe/);assert.equal(/bấm đúp.*chạm hai lần liền/.test(tip()[0].textContent),!!ping);
    assert.deepEqual(m.errors,[]);assert.deepEqual(m.commands,[]);
  });
});

test('welcome dialog opens once at faction selection, comes back from the ? button and never sends a command',async t=>{
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,releaseBase),'utf8')),ruleConcepts=await read('rule-concepts.json'),pack=await read('asset-pack.json'),cardArtPack=await read('card-art-pack.json');
  const e=dotwRelease.createEngine({members:['viewer','b','c'].map(id=>({id,displayName:id})),settings:{hardMachineCards:2},randomIndex:({upperBound})=>upperBound-1});
  let n=0;const send=(a,kind,payload={})=>assert.equal(e.dispatch(a,{actorId:a,kind,payload,expectedRevision:e.view(a).revision,commandId:'help-'+(++n)}).status,'committed');
  const mounted=testMount(t,e.view('viewer').state,describeDotw,mountRelease,{pack,cardArtPack,ruleConcepts,setupLayout:true,base:releaseBase}),{root,view,errors,commands}=mounted;await view.refresh();
  const dialog=all(root,n=>n.tag==='dialog')[0],find=id=>all(root,n=>n.dataset.action===id),press=async b=>{assert.ok(b);await b.listeners.get('click')();};
  assert.equal(dialog.open,true);assert.equal(dialog.dataset.kind,'help');assert.match(dialog.textContent,/Chào mừng/);assert.match(all(dialog,n=>hasClass(n,'gh-help-intro'))[0].textContent,/Thủ vệ của rừng xanh.*đánh đuổi quân đoàn người máy/);assert.match(dialog.textContent,/Ván 3 người: mỗi phe cần đủ 5 trại/);assert.match(dialog.textContent,/sau mỗi lượt, phe người máy phản công/);
  assert.equal(all(all(dialog,n=>hasClass(n,'gh-help-steps'))[0],n=>n.tag==='li').length,3);assert.match(dialog.textContent,/Cả nhóm thua ngay khi/);assert.match(dialog.textContent,/Hai Thủ vệ cùng địa hình/);for(const id of ['hud-support','mech','wall','pollution','factory','core-active','core-gate','pile-deck','camp-orange','camp-blue'])assert.ok(imageIds(dialog).includes(id),id);
  // Another player's choice redraws the screen behind it; a rule link returns to it.
  send('b','SELECT_FACTION',{targetId:'guszper'});await mounted.change(e.view('viewer').state);assert.equal(dialog.open,true);
  await press(all(dialog,n=>n.dataset.action==='rule-UNG_HO')[0]);assert.equal(dialog.dataset.kind,'concept');await press(find('rule-back')[0]);assert.equal(dialog.dataset.kind,'help');
  await press(find('help-start')[0]);assert.equal(dialog.open,false);
  send('c','SELECT_FACTION',{targetId:'neztor'});await mounted.change(e.view('viewer').state);assert.equal(dialog.open,false);
  await press(all(root,n=>hasClass(n,'dotw-setup-title')).flatMap(x=>all(x,n=>n.dataset.action==='help'))[0]);assert.equal(dialog.open,true);await press(find('help-start')[0]);
  // After the setup the same button lives in the guide header, with the own camp colour.
  send('viewer','SELECT_FACTION',{targetId:'burren'});send('viewer','START_SETUP');await mounted.change(e.view('viewer').state);
  const header=all(root,n=>hasClass(n,'gh-game-head'))[0],button=all(header,n=>n.dataset.action==='help')[0];assert.equal(button.hidden,false);assert.equal(dialog.open,false);
  await press(button);assert.equal(dialog.open,true);assert.deepEqual(imageIds(dialog).filter(x=>x.startsWith('camp-')),['camp-orange']);
  assert.deepEqual(errors,[]);assert.deepEqual(commands,[]);
});

test('a client that reads faction choices and the finished setup in one response still draws every piece with its faction',async()=>{
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,releaseBase),'utf8')),pack=await read('asset-pack.json'),cardArtPack=await read('card-art-pack.json');
  const e=dotwRelease.createEngine({members:[{id:'a',displayName:'A'},{id:'b',displayName:'B'}],settings:{hardMachineCards:0},randomIndex:({upperBound})=>upperBound-1}),b=createReleaseBindings(pack,releaseBase,describeDotw,cardArtPack);
  let n=0,state=structuredClone(e.view('a').state);const send=(a,kind,payload={})=>assert.equal(e.dispatch(a,{actorId:a,kind,payload,expectedRevision:e.view(a).revision,commandId:'late-'+(++n)}).status,'committed');
  send('a','SELECT_FACTION',{targetId:'burren'});send('b','SELECT_FACTION',{targetId:'guszper'});send('a','START_SETUP');for(const a of ['a','b'])send(a,'PLACE_INITIAL_CAMP',{targetId:e.view(a).state.legalActions.find(x=>x.kind==='PLACE_INITIAL_CAMP').targets[0].id});
  for(const event of e.history('a')){state=b.sessionOptions.reducePresentation(state,event,null);b.describe(state,'a');}
  assert.deepEqual(b.describe(state,'a').board.pieces.filter(p=>p.definitionId==='camp').map(p=>p.assetId).sort(),['camp-orange','camp-purple']);
});

test('the ? button takes the slot beside the game name, and the rule tab lists all 56 rules',async t=>{
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,releaseBase),'utf8')),ruleConcepts=await read('rule-concepts.json'),pack=await read('asset-pack.json'),cardArtPack=await read('card-art-pack.json');
  assert.deepEqual([...ruleGroups,critterMoonRules].flatMap(g=>g.ids).toSorted(),ruleConcepts.concepts.map(c=>c.id).toSorted());
  const e=dotwRelease.createEngine({members:['viewer','b'].map(id=>({id,displayName:id})),settings:{hardMachineCards:2},randomIndex:({upperBound})=>upperBound-1}),slot=new TestElement('span');
  const old=globalThis.document;globalThis.document={head:new TestElement('head'),createElement:x=>new TestElement(x)};const root=new TestElement('section'),abort=new AbortController();
  const view=mountRelease(root,{sessionId:'viewer',headerSlot:slot,signal:abort.signal,read:async()=>({view:e.view('viewer'),events:[]}),submit:async()=>assert.fail('no command')},{pack,cardArtPack,ruleConcepts,setupLayout:true,base:releaseBase,describe:describeDotw,setupActions:{select:'SELECT_FACTION',clear:'CLEAR_FACTION',finalize:'START_SETUP'},sessionOptions:{pollSchedule:()=>1,pollCancel:()=>{}}});
  t.after(()=>{globalThis.document=old;});await view.refresh();
  const dialog=all(root,n=>n.tag==='dialog')[0],find=id=>all(dialog,n=>n.dataset.action===id)[0],press=b=>b.listeners.get('click')();
  assert.equal(all(slot,n=>n.dataset.action==='help').length,1);assert.equal(all(root,n=>n.dataset.action==='help').length,0);
  assert.equal(find('help-guide').attributes['aria-selected'],'true');await press(find('help-rules'));
  const links=()=>all(dialog,n=>n.dataset.action?.startsWith('rule-')&&!['rule-search','rule-back'].includes(n.dataset.action)&&hasClass(n,'gh-rule-link')),indexed=()=>all(dialog,n=>hasClass(n,'gh-rule-links')).flatMap(g=>g.children);
  assert.equal(indexed().length,56);assert.doesNotMatch(dialog.textContent,/thua ngay khi/);assert.ok(links().length>=56);
  const search=find('rule-search');search.value='tuong duc';search.listeners.get('input')();const hits=indexed().filter(l=>!l.hidden).map(l=>l.dataset.action);assert.ok(hits.includes('rule-DUC_LO_TUONG'));assert.ok(hits.length<56);
  search.value='';search.listeners.get('input')();assert.equal(indexed().filter(l=>!l.hidden).length,56);
  view.dispose();abort.abort();
});

test('while the Defenders are being revealed the active Defender already has its printed face',async()=>{
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,releaseBase),'utf8')),b=createReleaseBindings(await read('asset-pack.json'),releaseBase,describeDotw,await read('card-art-pack.json'));
  const {engine:e}=playedGame(1),events=e.history('a');let state=structuredClone(e.initial),seen=0;
  for(const event of events){
    state=b.sessionOptions.reducePresentation(state,event,null);const rows=b.describe(state,'b').roster;if(event.kind!=='SELECTION_REVEALED')continue;
    for(const {actorId} of event.payload.revealedCards){const card=rows.find(r=>r.id===actorId).revealedCard;assert.ok(card?.cardFace,actorId);assert.match(card.artAssetId??card.assetId??'card-art-'+card.definitionId,/card-art-/);seen++;}
  }
  assert.ok(seen>=2);
});

// A short real game, so the history is read from genuine events.
function playedGame(rounds,seed=4242){
  let x=seed,n=0;const rnd=k=>(x=(x*48271)%2147483647)%k,ids=['a','b'],engine=dotwRelease.createEngine({members:[{id:'a',displayName:'An'},{id:'b',displayName:'Bình'}],settings:{hardMachineCards:3},randomIndex:({upperBound})=>rnd(upperBound)});
  const initial=structuredClone(engine.view('a').state),send=(a,kind,payload={})=>assert.equal(engine.dispatch(a,{actorId:a,kind,payload,expectedRevision:engine.view(a).revision,commandId:'h'+(++n)}).status,'committed');
  send('a','SELECT_FACTION',{targetId:'burren'});send('b','SELECT_FACTION',{targetId:'guszper'});send('a','START_SETUP');
  for(const a of ids)send(a,'PLACE_INITIAL_CAMP',{targetId:engine.view(a).state.legalActions.find(l=>l.kind==='PLACE_INITIAL_CAMP').targets[0].id});for(const a of ids)send(a,'VOTE_INITIAL_PLAYER',{targetId:'a'});
  let undone=false;
  for(let i=0;i<60&&engine.view('a').state.world.phase.round<=rounds;i++){
    const pending=engine.view('a').state.pendingChoice;if(pending){const own=engine.view(pending.ownerId).state.pendingChoice;send(pending.ownerId,'ANSWER_CHOICE',{choiceId:own.choiceId,optionId:own.options[0].id});continue;}
    for(const a of ids){
      const v=engine.view(a).state,legal=v.legalActions.filter(o=>o.enabled&&o.kind!=='UNDO');if(!legal.length)continue;
      if(v.canUndo&&!undone){undone=true;send(a,'UNDO');break;}
      const move=legal.find(o=>['BUILD_CAMP','DESTROY_MECH','CLEAR_POLLUTION'].includes(o.kind))??legal.find(o=>o.kind==='END_ACTIONS')??legal[0];send(a,move.kind,move.target==='id'?{targetId:move.targets[0].id}:{});break;
    }
  }
  return {engine:Object.assign(Object.create(null),engine,{initial}),send};
}

test('history words every event, groups by turn, filters by player and strikes out what was undone',()=>{
  const {engine:e}=playedGame(2),state=e.view('a').state,events=e.history('a'),roster=describeDotw(state,'a').roster,h=dotwHistory(events,state,{roster});
  assert.ok(h.entries.length>20);assert.deepEqual(h.filters.map(f=>f.id),['all','player-a','player-b','machine']);assert.ok(h.rounds.includes(1));
  const tiles=new Set(state.world.board.tiles.map(x=>x.id));
  for(const row of h.entries){assert.doesNotMatch(row.text+row.details.join(' '),/undefined|null|NaN|[A-Z]{2,}_[A-Z]/,row.text);assert.ok(row.tiles.every(id=>tiles.has(id)));assert.ok(row.group);}
  assert.ok(h.entries.some(r=>/^Vòng 1 · Lượt của An$/.test(r.group)));assert.ok(h.entries.some(r=>r.filters.includes('machine')&&/^Lá Máy: /.test(r.text)));
  if(events.some(x=>x.kind==='UNDONE')){assert.ok(h.entries.some(r=>r.tone==='undone'));assert.ok(h.entries.some(r=>/quay lại bước (trước|của .+)$/.test(r.text)));}
  // Reading the history leaves the events and the state untouched, and is repeatable.
  assert.deepEqual(dotwHistory(events,state,{roster}),h);
});

test('history opens from its button, filters, points at a tile and comes back; the end dialog opens once with the right buttons',async t=>{
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,releaseBase),'utf8')),pack=await read('asset-pack.json'),cardArtPack=await read('card-art-pack.json'),ruleConcepts=await read('rule-concepts.json');
  const {engine:e}=playedGame(1),live=e.view('a'),events=e.history('a');let served=live,restarts=0;
  const old=globalThis.document;globalThis.document={head:new TestElement('head'),createElement:x=>new TestElement(x)};t.after(()=>{globalThis.document=old;});
  const mount=extra=>{const root=new TestElement('section'),abort=new AbortController(),errors=[];const view=mountRelease(root,{sessionId:'a',signal:abort.signal,read:async()=>({view:served,events}),submit:async()=>assert.fail('no command'),...extra},{pack,cardArtPack,ruleConcepts,setupLayout:true,setupActions:{select:'SELECT_FACTION',clear:'CLEAR_FACTION',finalize:'START_SETUP'},history:dotwHistory,base:releaseBase,describe:describeDotw,sessionOptions:{pollSchedule:()=>1,pollCancel:()=>{},onError:x=>errors.push(x)}});return {root,view,errors,dialog:()=>all(root,n=>n.tag==='dialog')[0],find:id=>all(root,n=>n.dataset.action===id)[0],press:id=>{const b=all(root,n=>n.dataset.action===id)[0];assert.ok(b,id);return b.listeners.get('click')();},close(){abort.abort();view.dispose();}};};
  const game=mount({});await game.view.refresh();if(game.dialog().open)await game.press('close-modal');
  const button=all(game.root,n=>n.dataset.action==='history')[0]??all(game.root,n=>n.textContent==='Lịch sử')[0];await button.listeners.get('click')();
  assert.equal(game.dialog().dataset.kind,'history');const rows=()=>all(game.dialog(),n=>hasClass(n,'gh-history-row')).length,every=rows();assert.ok(every>5);
  await game.press('history-filter-machine');assert.ok(rows()>0&&rows()<every);await game.press('history-filter-all');
  const more=all(game.dialog(),n=>n.dataset.action?.startsWith('history-item-'))[0];await more.listeners.get('click')();assert.equal(all(game.dialog(),n=>hasClass(n,'gh-history-details')).length,1);
  const spot=all(game.dialog(),n=>n.dataset.action?.startsWith('history-locate-'))[0];await spot.listeners.get('click')();assert.equal(game.dialog().open,false);assert.ok(all(game.root,n=>hasClass(n,'gh-located')).length>0);assert.equal(button.textContent,'Về lịch sử');
  await button.listeners.get('click')();assert.equal(game.dialog().open,true);assert.deepEqual(game.errors,[]);game.close();
  served=structuredClone(live);Object.assign(served.state,{terminal:true,pendingChoice:null,legalActions:[]});served.state.world.phase.outcome='all-in-core';
  const host=mount({host:true,restart:async()=>{restarts++;}});await host.view.refresh();assert.equal(host.dialog().open,true);assert.equal(host.dialog().dataset.kind,'end');assert.match(host.dialog().textContent,/Chiến thắng/);
  await host.press('end-board');await host.view.refresh();assert.equal(host.dialog().open,false);await host.press('open-ending');await host.press('end-history');assert.equal(host.dialog().dataset.kind,'history');await host.press('open-ending');await host.press('end-restart');assert.equal(restarts,1);assert.deepEqual(host.errors,[]);host.close();
  const guest=mount({host:false,restart:null});await guest.view.refresh();assert.equal(guest.find('end-restart'),undefined);assert.match(guest.dialog().textContent,/Chủ phòng có thể mở ván mới/);guest.close();
});

test('two quick presses on one tile ping it for the room; a drag, a slow second press or a tile that acts at once do not',async t=>{
  const tiles=[0,1,2].map(x=>({id:'t'+x,x,y:0,terrainId:'R'})),targets=[{id:'t1',label:'Ô 1',undo:'allow'},{id:'t2',label:'Ô 2',undo:'lock'}];
  const state={world:{board:{tiles,pieces:[],edgeMarkers:[]},phase:'play'},legalActions:[{kind:'MOVE',label:'Đi',enabled:true,target:'id',targets}],terminal:false},sent=[];
  const m=testMount(t,state,s=>({board:s.world.board,roster:[],phase:'play'}),mountDotwView,{pack,base},[],{ping:async id=>{sent.push(id);}});await m.view.refresh();
  const map=all(m.root,n=>hasClass(n,'gh-map'))[0];let time=1000;
  const press=(id,after,move=0)=>{time+=after;const cell=all(m.root,n=>n.dataset.tile===id)[0],target={closest:()=>cell};map.listeners.get('pointerdown')({target,isPrimary:true,button:0,clientX:5,clientY:5,timeStamp:time});map.listeners.get('pointerup')({target,isPrimary:true,button:0,clientX:5+move,clientY:5,timeStamp:time});};
  press('t0',0);assert.deepEqual(sent,[]);press('t0',200);assert.deepEqual(sent,['t0']);
  press('t0',100);press('t0',900);assert.deepEqual(sent,['t0']);press('t1',2000);press('t0',100);assert.deepEqual(sent,['t0']);
  press('t0',2000);press('t0',100,40);assert.deepEqual(sent,['t0']);
  await all(m.root,n=>n.dataset.action==='action-MOVE'||n.dataset.action==='MOVE')[0].listeners.get('click')();
  assert.equal(all(m.root,n=>n.dataset.tile==='t1')[0].dataset.actsAtOnce,'true');
  press('t1',2000);press('t1',100);assert.deepEqual(sent,['t0']);press('t2',2000);press('t2',100);assert.deepEqual(sent,['t0','t2']);
  assert.deepEqual(m.errors,[]);assert.deepEqual(m.commands,[]);
});

test('reveal abilities on screen: own decision, whose ability is still open, and a named step back that anyone can press',async t=>{
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,releaseBase),'utf8')),ruleConcepts=await read('rule-concepts.json'),pack=await read('asset-pack.json'),cardArtPack=await read('card-art-pack.json');
  let e,n=0;const send=(a,kind,payload={})=>assert.equal(e.dispatch(a,{actorId:a,kind,payload,expectedRevision:e.view(a).revision,commandId:'any-'+(++n)}).status,'committed',kind);
  const open=a=>e.view(a).state.legalActions.some(x=>x.enabled&&x.kind==='SKIP_REVEAL');
  // The first deal in which both players hold a reveal ability they can use.
  search:for(let deal=1;deal<200;deal++){
    let x=deal*7919;e=dotwRelease.createEngine({members:[{id:'viewer',displayName:'An'},{id:'b',displayName:'Bình'}],settings:{hardMachineCards:0},randomIndex:({upperBound})=>(x=(x*48271)%2147483647)%upperBound});
    send('viewer','SELECT_FACTION',{targetId:'burren'});send('b','SELECT_FACTION',{targetId:'guszper'});send('viewer','START_SETUP');
    for(const a of ['viewer','b'])send(a,'PLACE_INITIAL_CAMP',{targetId:e.view(a).state.legalActions.find(l=>l.kind==='PLACE_INITIAL_CAMP').targets[0].id});for(const a of ['viewer','b'])send(a,'VOTE_INITIAL_PLAYER',{targetId:'viewer'});
    for(const a of ['viewer','b'])send(a,'SELECT_CARD',{targetId:e.view(a).state.legalActions.find(l=>l.kind==='SELECT_CARD').targets[0].id});
    if(open('viewer')&&open('b'))break search;
  }
  assert.ok(open('viewer')&&open('b'));
  const seen=a=>describeDotw(e.view(a).state,a),skill=id=>seen('viewer').roster.find(r=>r.id===id).revealedCard.cardFace.abilityLabel;
  assert.match(seen('viewer').decision.prompt,/Bình cũng chưa quyết định/);assert.match(seen('b').decision.prompt,/An cũng chưa quyết định/);assert.equal(seen('viewer').undoLabel,null);
  const sent=[],submit=async c=>{sent.push(c.kind);return {receipt:{commandId:c.commandId,status:'committed',revision:c.expectedRevision+1}};};
  const state=structuredClone(e.view('viewer').state),m=testMount(t,state,describeDotw,mountRelease,{pack,cardArtPack,ruleConcepts,overviewPack:await read('concept-overview-pack.json'),base:releaseBase},[],{submit});await m.view.refresh();
  const by=id=>all(m.root,x=>x.dataset.action===id)[0],click=async id=>{assert.ok(by(id),id);await by(id).listeners.get('click')();},dialog=all(m.root,x=>x.tag==='dialog')[0];
  assert.equal(dialog.open,true);assert.equal(dialog.dataset.kind,'choice');assert.match(dialog.textContent,/theo thứ tự bất kỳ/);assert.ok(by('choice-use')&&by('choice-skip'));assert.equal(by('undo'),undefined);
  // A teammate resolves first: the same dialog stays, and the step back says whose step it is.
  send('b','SKIP_REVEAL');await m.change(structuredClone(e.view('viewer').state));assert.equal(dialog.open,true);assert.match(dialog.textContent,/người cuối cùng/);
  assert.equal(by('undo').textContent,'Quay lại: Bình bỏ qua '+skill('b'));assert.equal(seen('b').undoLabel,'Quay lại: bạn bỏ qua '+skill('b'));assert.equal(seen('b').waiting,'Chờ An quyết định kỹ năng khi lật “'+skill('viewer')+'”.');
  await click('close-modal');await click('undo');await new Promise(r=>setTimeout(r,5));assert.deepEqual(sent,['UNDO']);await m.change(structuredClone(e.view('viewer').state));
  await click('open-choice');await click('choice-skip');await click('choice-commit');assert.deepEqual(sent,['UNDO','SKIP_REVEAL']);assert.deepEqual(m.errors,[]);
  // The history names who pressed and whose step it was, and stays in the organize phase.
  send('viewer','UNDO');const h=dotwHistory(e.history('viewer'),e.view('viewer').state,{roster:seen('viewer').roster}).entries;
  assert.equal(h.at(-1).text,'An quay lại bước của Bình');assert.equal(h.at(-1).group,'Vòng 1 · Chọn và lật Thủ vệ');assert.equal(h.at(-2).tone,'undone');assert.equal(h.at(-2).text,'Bình bỏ qua kỹ năng '+skill('b'));
});

test('the history stands in the room bar on a wide page and with the guide elsewhere',async t=>{
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,releaseBase),'utf8')),ruleConcepts=await read('rule-concepts.json'),pack=await read('asset-pack.json');
  const e=dotwRelease.createEngine({members:['viewer','b'].map(id=>({id,displayName:id})),settings:{hardMachineCards:2},edition:'standard',randomIndex:({upperBound})=>upperBound-1}),slot=new TestElement('span'),media={matches:true,addEventListener(_,f){this.f=f;},removeEventListener(_,f){if(this.f===f)this.f=null;}},old=globalThis.matchMedia;// A phone on its side keeps the older layout, where the history has its own button.
  globalThis.matchMedia=q=>/max-device/.test(q)?{matches:true}:media;t.after(()=>{globalThis.matchMedia=old;});
  const m=testMount(t,e.view('viewer').state,describeDotw,mountRelease,{pack,ruleConcepts,setupLayout:true,base:releaseBase},[],{headerSlot:slot}),inside=node=>all(node,n=>n.dataset.action==='history').length;await m.view.refresh();
  assert.deepEqual([inside(slot),inside(m.root)],[1,0]);media.matches=false;media.f();assert.deepEqual([inside(slot),inside(m.root)],[0,1]);media.matches=true;media.f();assert.deepEqual([inside(slot),inside(m.root)],[1,0]);
  m.view.dispose();assert.equal(media.f,null);
});

test('the "Ván đấu" tab tells a round in two phases, links every rule it names and comes back from one',async t=>{
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,releaseBase),'utf8')),ruleConcepts=await read('rule-concepts.json'),pack=await read('asset-pack.json'),cardArtPack=await read('card-art-pack.json'),known=new Set(ruleConcepts.concepts.map(c=>c.id));
  for(const [edition,critters] of [['standard',false],['critter-moon',true]]){
    const e=dotwRelease.createEngine({members:['viewer','b'].map(id=>({id,displayName:id})),settings:{hardMachineCards:2},edition,randomIndex:({upperBound})=>upperBound-1});
    for(const art of critters?[cardArtPack]:[cardArtPack,null])await t.test(edition+(art?'':' without card art'),async t=>{
      const m=testMount(t,e.view('viewer').state,describeDotw,mountRelease,{pack,cardArtPack:art,ruleConcepts,setupLayout:true,base:releaseBase});await m.view.refresh();
      const dialog=all(m.root,n=>n.tag==='dialog')[0],find=id=>all(dialog,n=>n.dataset.action===id)[0],press=b=>b.listeners.get('click')();
      assert.equal(all(dialog,n=>hasClass(n,'gh-flow-phase')).length,0);await press(find('help-game'));assert.equal(find('help-game').attributes['aria-selected'],'true');
      const phases=all(dialog,n=>hasClass(n,'gh-flow-phase'));assert.equal(phases.length,2);
     assert.match(phases[0].textContent,/Lật Thủ vệ/);assert.match(phases[0].textContent,/Bước này rất quan trọng/);assert.match(phases[1].textContent,/Từng phe một/);{const kinds=all(phases[1],n=>hasClass(n,'gh-flow-kind'));assert.deepEqual(kinds.map(n=>all(n,x=>x.tag==='strong')[0].textContent),['Khởi động lại','Ô nhiễm','Cơ giáp','Xây dựng']);assert.deepEqual(imageIds(phases[1]).filter(x=>x.startsWith('card-machine-')).length,art?4:0);assert.ok(kinds.every(k=>imageIds(k).length===1));}
      const links=all(dialog,n=>hasClass(n,'gh-rule-link')).map(n=>n.dataset.action.slice(5));assert.ok(links.length>=20);assert.deepEqual(links.filter(id=>!known.has(id)),[]);assert.equal(links.includes('LINH_TRUNG'),critters);
      assert.equal(all(dialog,n=>hasClass(n,'gh-flow-scene')).length,4);assert.equal(all(dialog,n=>hasClass(n,'gh-flow-badge')).length,4);assert.equal(imageIds(dialog).filter(x=>x.startsWith('card-art-')).length,art?4:0);
      await press(all(phases[0],n=>n.dataset.action==='rule-HANH_LANG')[0]);assert.equal(dialog.dataset.kind,'concept');await press(find('rule-back'));assert.equal(all(dialog,n=>hasClass(n,'gh-flow-phase')).length,2);await press(all(phases[0],n=>n.dataset.action==='rule-DIA_HINH')[0]);assert.equal(dialog.dataset.kind,'concept');await press(find('rule-back'));
      assert.deepEqual(m.errors,[]);assert.deepEqual(m.commands,[]);
    });
  }
  // The example shows four real cards, one per faction.
  const catalog=JSON.parse(await readFile(new URL('../packages/games/dotw/content/defender-catalog-v1.json',import.meta.url),'utf8')),terrain={R:'forest-maple-r6',DB:'plains-rice-r6',DL:'wetland',N:'mountain'};
  for(const [faction,id,habitat,ap,label] of flowExample){const c=catalog.cards.find(c=>c.id===id);assert.deepEqual([c.factionId,'habitat-'+terrain[c.habitat],c.ap,c.abilityLabel],[faction,habitat,ap,label]);}
});

test('the terrain rule is told in steps with pictures in both tabs, and every mention of terrain in the help opens it',async t=>{
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,releaseBase),'utf8')),ruleConcepts=await read('rule-concepts.json'),rule=ruleConcepts.concepts.find(c=>c.id==='DIA_HINH');
  for(const edition of ['standard','critter-moon'])await t.test(edition,async t=>{
    const e=dotwRelease.createEngine({members:['viewer','b'].map(id=>({id,displayName:id})),settings:{hardMachineCards:2},edition,randomIndex:({upperBound})=>upperBound-1});
    const m=testMount(t,e.view('viewer').state,describeDotw,mountRelease,{pack:await read('asset-pack.json'),cardArtPack:await read('card-art-pack.json'),ruleConcepts,overviewPack:await read('concept-overview-pack.json'),topics:ruleTopics,setupLayout:true,base:releaseBase});await m.view.refresh();
    const dialog=all(m.root,n=>n.tag==='dialog')[0],find=id=>all(dialog,n=>n.dataset.action===id)[0],press=b=>b.listeners.get('click')(),scenes=()=>all(dialog,n=>hasClass(n,'gh-flow-scene')).length,steps=()=>all(dialog,n=>hasClass(n,'gh-flow-words')).map(n=>n.textContent);
    if(!dialog.open)await press(all(m.root,n=>n.dataset.action==='help')[0]);
    // Nothing in the three help tabs says "địa hình" as plain text.
    for(const tab of ['guide','game','screen']){await press(find('help-'+tab));const plain=all(dialog,n=>n.tag==='span'&&!n.children.length&&/địa hình/i.test(n.textContent)&&!hasClass(n,'gh-flow-tag')).map(n=>n.textContent);assert.deepEqual(plain,[],tab);assert.ok(all(dialog,n=>n.dataset.action==='rule-DIA_HINH').length,tab);}
    await press(find('rule-DIA_HINH'));assert.equal(all(dialog,n=>n.tag==='h2')[0].textContent,'Địa hình và địa hình phe');
    assert.equal(find('concept-overview').attributes['aria-selected'],'true');assert.equal(scenes(),3);assert.equal(steps().length,3);assert.equal(find('rule-DIA_HINH'),undefined);assert.ok(find('rule-THU_VE_NGA_XUONG'));
    assert.deepEqual(all(dialog,n=>hasClass(n,'gh-flow-trail')).map(n=>all(n,x=>hasClass(x,'gh-flow-stop')).map(x=>x.textContent)),[['1'],['1','2'],[],[]]);
    for(const id of ['terrain-forest','terrain-mountain','terrain-plains','terrain-wetland','habitat-forest-maple-r6','habitat-mountain','habitat-plains-rice-r6','habitat-wetland','camp-orange'])assert.ok(imageIds(dialog).includes(id),id);
    // The second tab is the full rule, word for word, one picture a line.
    await press(find('concept-detail'));assert.deepEqual(steps(),rule.rules.map(line=>line.map(r=>r.text).join('')));assert.equal(scenes(),rule.rules.length);assert.match(dialog.textContent,/6 lá trùng địa hình phe/);
    await press(find('rule-HANH_LANG'));await press(find('rule-back'));assert.equal(find('concept-detail').attributes['aria-selected'],'true');await press(find('rule-back'));assert.equal(dialog.dataset.kind,'help');
    assert.deepEqual(m.errors,[]);assert.deepEqual(m.commands,[]);
  });
  // The same holds for the rules and the cards themselves.
  const runs=[...ruleConcepts.concepts.filter(c=>c.id!=='DIA_HINH').flatMap(c=>c.rules.flat()),...ruleConcepts.cards.abilities.flat()];assert.deepEqual(runs.filter(r=>!r.conceptId&&/địa hình/i.test(r.text)),[]);
});

test('the "Giao diện" tab numbers each part of the screen, matches its notes and sends nothing',async t=>{
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,releaseBase),'utf8')),ruleConcepts=await read('rule-concepts.json'),pack=await read('asset-pack.json'),cardArtPack=await read('card-art-pack.json'),known=new Set(ruleConcepts.concepts.map(c=>c.id));
  for(const edition of ['standard','critter-moon'])for(const art of edition==='standard'?[cardArtPack,null]:[cardArtPack])await t.test(edition+(art?'':' without card art'),async t=>{
    const e=dotwRelease.createEngine({members:['viewer','b'].map(id=>({id,displayName:id})),settings:{hardMachineCards:2},edition,randomIndex:({upperBound})=>upperBound-1}),m=testMount(t,e.view('viewer').state,describeDotw,mountRelease,{pack,cardArtPack:art,ruleConcepts,setupLayout:true,base:releaseBase});await m.view.refresh();
    const dialog=all(m.root,n=>n.tag==='dialog')[0],find=id=>all(dialog,n=>n.dataset.action===id)[0];
    assert.deepEqual(['guide','game','screen','rules'].map(x=>find('help-'+x).textContent),['Cách chơi','Ván đấu','Giao diện','Tra luật']);await find('help-screen').listeners.get('click')();
    const parts=all(dialog,n=>hasClass(n,'gh-screen-part-guide'));assert.deepEqual(parts.map(p=>p.dataset.part),['board','faction','machine']);
    for(const p of parts){const marks=box=>all(box,n=>hasClass(n,'gh-screen-mark')).map(n=>n.textContent),[scene]=all(p,n=>hasClass(n,'gh-screen-scene')),[notes]=all(p,n=>hasClass(n,'gh-screen-notes'));assert.deepEqual(marks(scene),marks(notes),p.dataset.part);assert.equal(all(scene,n=>hasClass(n,'gh-flow-badge')).length,1);assert.equal(all(scene,n=>n.dataset.action).length,0,'an example has nothing to press');}
    const links=all(dialog,n=>hasClass(n,'gh-rule-link')).map(n=>n.dataset.action.slice(5));assert.deepEqual(links.filter(id=>!known.has(id)),[]);assert.equal(links.includes('LINH_TRUNG'),edition==='critter-moon');assert.equal(imageIds(dialog).includes('critter-bee'),edition==='critter-moon');
    assert.deepEqual(m.errors,[]);assert.deepEqual(m.commands,[]);
  });
});

test('the Machine side counts what may come next, warns past a limit, tells the last card and points at its parts',async t=>{
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,releaseBase),'utf8')),packs={pack:await read('asset-pack.json'),cardArtPack:await read('card-art-pack.json'),ruleConcepts:await read('rule-concepts.json'),setupLayout:true,base:releaseBase};
  const e=dotwRelease.createEngine({members:['viewer','b'].map(id=>({id,displayName:id})),settings:{hardMachineCards:3},randomIndex:({upperBound})=>upperBound-1});
  let n=0;const send=(a,kind,payload={})=>assert.equal(e.dispatch(a,{actorId:a,kind,payload,expectedRevision:e.view(a).revision,commandId:'side-'+(++n)}).status,'committed');
  send('viewer','SELECT_FACTION',{targetId:'burren'});send('b','SELECT_FACTION',{targetId:'guszper'});send('viewer','START_SETUP');
  const state=structuredClone(e.view('viewer').state),types=new Map(state.world.extra.machineCatalog.machines.map(c=>[c.id,c])),side=s=>describeDotw(s,'viewer').machineSide,row=(s,type)=>side(s).next.rows.find(r=>r.type===type);
  const deck=state.world.extra.machineDeck,figures=Object.fromEntries(describeDotw(state,'viewer').hudCounters.map(c=>[c.id,c]));
  assert.deepEqual([side(state).next.left,side(state).next.total],[7,7]);
  for(const r of side(state).next.rows){
    const of=deck.map(id=>types.get(id)).filter(c=>c.type===r.type);assert.equal(r.count,of.length);assert.equal(r.hard,of.filter(c=>c.hard).length);assert.deepEqual(r.forecasts.map(f=>f.hard),[...new Set(of.map(c=>c.hard))].sort());
    for(const f of r.forecasts){assert.deepEqual(Object.fromEntries(f.parts.map(p=>[p.id,p.to-p.from])),{reboot:{},pollution:{pollution:f.hard?9:6},mechs:{mech:f.hard?3:2},construction:f.hard?{wall:4,mech:1}:{wall:4}}[r.type]);for(const p of f.parts){assert.equal(p.from,figures[p.id].value);assert.equal(p.risk,p.to>p.max?'loss':p.to>={mech:19,wall:31,pollution:25}[p.id]?'warn':null);}}
  }
  // Red begins where the counter beside the board turns red; past the limit the card itself loses the game.
  const polluted=have=>{const s=structuredClone(state),tiles=s.world.board.tiles,m=s.world.extra.dotwCompanyBoard;for(const x of tiles)if(x.counters?.pollution)x.counters.pollution=0;m.toxicTrack=0;m.reservedPollution=0;tiles.find(x=>x.terrainId!=='core').counters={pollution:have};return s;};
  for(const [to,risk] of [[24,null],[25,'warn'],[30,'warn'],[31,'loss']]){
    const f=row(state,'pollution').forecasts[0],add=f.hard?9:6,part=row(polluted(to-add),'pollution').forecasts[0].parts[0];assert.deepEqual([part.to,part.risk],[to,risk]);
    const corner=describeDotw(polluted(to),'viewer').perimeterHud.inventory.find(c=>c.id==='pollution');assert.equal(corner.value>=corner.dangerAt,risk!==null,'same threshold as the corner counter');
  }
  // A used card leaves its row; a finished game foretells nothing.
  const used=structuredClone(state),reboot=deck.find(id=>types.get(id).type==='reboot');used.world.cards['shared-machine-discard'].cards=[{id:'u',definitionId:reboot}];assert.deepEqual([row(used,'reboot').count,row(used,'reboot').forecasts,side(used).next.left],[0,[],6]);
  assert.equal(side({...state,terminal:true}).next,null);
  const parts=Object.fromEntries(side(state).locate.map(l=>[l.id,l.at]));assert.deepEqual(side(state).locate.map(l=>l.label),['Tìm lò nung','Tìm hai động cơ']);assert.equal(parts.furnace.length,1);assert.equal(parts.engines.length,2);assert.ok(parts.engines.every(p=>state.world.board.tiles.some(x=>x.id===p.tileId)&&state.world.board.edgeMarkers.some(m=>m.id===p.markerId)));
  // On screen: four rows, no last card before the first draw, and a kind opens its own cards.
  const m=testMount(t,state,describeDotw,mountRelease,packs);await m.view.refresh();const dialog=all(m.root,x=>x.tag==='dialog')[0],by=id=>all(m.root,x=>x.dataset.action===id)[0],press=async id=>{assert.ok(by(id),id);await by(id).listeners.get('click')();};if(dialog.open)dialog.close();
  await press('roster-machine');assert.equal(all(m.root,x=>hasClass(x,'gh-side-kind')).length,4);assert.equal(all(m.root,x=>hasClass(x,'gh-side-last')).length,0);
  await press('machine-kind-pollution');assert.equal(dialog.dataset.kind,'machine-kind');assert.equal(all(dialog,x=>hasClass(x,'gh-illustrated-card')).length,row(state,'pollution').count);await m.change(structuredClone(state));assert.equal(dialog.open,true);dialog.close();
  for(const id of ['machine-locate-furnace','machine-locate-engines'])await press(id);await press('roster-machine-library');assert.equal(dialog.dataset.kind,'library');
  assert.deepEqual(m.errors,[]);assert.deepEqual(m.commands,[]);
  await m.change(polluted(24));await press('roster-machine');{const shown=by('machine-kind-pollution'),f=row(polluted(24),'pollution').forecasts,figures=all(shown,x=>hasClass(x,'gh-side-figure'));assert.deepEqual(figures.map(x=>x.dataset.risk),f.map(x=>x.hard?'loss':'warn'));assert.deepEqual(figures.map(x=>/ · thua$/.test(x.textContent)),f.map(x=>x.hard));assert.equal(shown.dataset.risk,f.some(x=>x.hard)?'loss':'warn');}
  // The last card and its consequences come from the played events, up to the next deed of a Defender.
  const card=types.get(deck.find(id=>types.get(id).type==='construction')),ev=(revision,kind,payload)=>({revision,kind,payload}),beat={markers:[{definitionId:'wall'},{definitionId:'wall'}]};
  const story=[ev(1,'PHASE_ENTERED',{phaseId:'act',actorId:'viewer',round:1}),ev(2,'PHASE_ENTERED',{phaseId:'auto',actorId:'viewer',round:1}),ev(2,'DECK_CARD_REVEALED',{sequenceId:'machine',card:{definitionId:card.id,label:card.label}}),ev(2,'DOTW_ENGINE_BEAT',beat),ev(2,'DOTW_ENGINE_BEAT',beat),ev(3,'PHASE_ENTERED',{phaseId:'act',actorId:'b',round:1})],draw=events=>dotwHistory(events,state,{roster:describeDotw(state,'viewer').roster}).lastDraw;
  assert.equal(draw([]),null);const told=draw(story);assert.equal(told.definitionId,card.id);assert.equal(told.who,'viewer');assert.deepEqual(told.lines.map(l=>l.text),['Hai động cơ tiến một nhịp, để lại 2 đoạn tường (×2)']);
  assert.equal(draw([...story,ev(4,'ACTOR_RETIRED',{actorId:'b'})]).lines.length,1);
});

test('the word for losing the game stands out in the help and the notes, for a group and for one person',async t=>{
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,releaseBase),'utf8')),packs={pack:await read('asset-pack.json'),cardArtPack:await read('card-art-pack.json'),ruleConcepts:await read('rule-concepts.json'),setupLayout:true,base:releaseBase};
  const e=dotwRelease.createEngine({members:['viewer','b'].map(id=>({id,displayName:id})),settings:{hardMachineCards:0},randomIndex:({upperBound})=>upperBound-1}),state=e.view('viewer').state;
  for(const [solo,who] of [[undefined,'Cả nhóm'],[{viewerId:'viewer',actors:['viewer','b']},'Bạn']])await t.test(who,async t=>{
    const m=testMount(t,{...structuredClone(state),...(solo?{solo}:{})},describeDotw,mountRelease,packs);await m.view.refresh();const dialog=all(m.root,n=>n.tag==='dialog')[0],marked=()=>all(dialog,n=>hasClass(n,'gh-tone-word'));
    const title=all(dialog,n=>hasClass(n,'gh-rule-goal')).flatMap(n=>all(n,x=>x.tag==='h3'))[0];assert.equal(title.textContent,who+' thua ngay khi');assert.deepEqual(marked().map(n=>[n.textContent,n.dataset.tone]),[['thua','loss']]);
    await all(dialog,n=>n.dataset.action==='help-screen')[0].listeners.get('click')();assert.equal(marked().length,3);assert.ok(marked().every(n=>n.textContent==='thua'));assert.deepEqual(m.errors,[]);
  });
});

test('faction choice names the strength of each faction, and nothing shown to players says "kho Máy"',async t=>{
  const releaseBase=new URL('../src/games/dotw/0.1.0/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,releaseBase),'utf8')),packs={pack:await read('asset-pack.json'),ruleConcepts:await read('rule-concepts.json'),setupLayout:true,base:releaseBase};
  const e=dotwRelease.createEngine({members:['viewer','b'].map(id=>({id,displayName:id})),settings:{hardMachineCards:0},randomIndex:({upperBound})=>upperBound-1}),m=testMount(t,e.view('viewer').state,describeDotw,mountRelease,packs);await m.view.refresh();
  assert.deepEqual(all(m.root,n=>hasClass(n,'dotw-setup-faction-name')).map(n=>n.textContent),['The OrderĐiểm mạnh: Đi xa, gom ủng hộ nhanh','The SectĐiểm mạnh: Diệt cơ giáp, phá tường','The CouncilĐiểm mạnh: Thêm hành động, nhiều vật phẩm','The CovenĐiểm mạnh: Hồi phục, dọn ô nhiễm']);
  const old=/kho máy|từ kho|về kho|kho không đủ|thiếu thành phần|thiếu kho/i;assert.doesNotMatch(JSON.stringify(packs.ruleConcepts),old);
  for(const f of ['entry.js','history.js','view-bindings.js'])assert.doesNotMatch(await readFile(new URL(f,releaseBase),'utf8'),old,f);
  assert.equal(packs.ruleConcepts.concepts.find(c=>c.id==='THIEU_KHO').title,'Vượt giới hạn cho phép');
});
