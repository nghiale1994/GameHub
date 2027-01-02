// The one-screen layout: where it is used, what the turn bar says, and what its menu offers.
import { linkTerms,termConcepts } from '../src/games/dotw/0.1.0/term-links.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {turnTrack} from '../src/games/dotw/0.1.0/stage-model.js';
import {describeDotw} from '../src/games/dotw/0.1.0/entry.js';
import {createDotwViewBindings,dotwEventChanges,mountDotwView,reduceDotwDigitalFlowPresentation} from '../src/games/dotw/0.1.0/view-bindings.js';
import {createReferenceRandomIndex} from '../packages/engine/reference-rng.node.js';
import {dotwRelease,dotwSoloRelease} from '../packages/games/dotw/company-release.node.js';

const base=new URL('../src/games/dotw/0.1.0/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,base),'utf8'));
const [pack,cardArtPack,ruleConcepts]=await Promise.all(['asset-pack.json','card-art-pack.json','rule-concepts.json'].map(read));
class TestElement {
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.attributes={};this.style={values:{},setProperty(k,v){this.values[k]=v;}};this.className='';this.classList={contains:n=>this.className.split(/\s+/).includes(n),add:n=>{this.className=[...new Set([...this.className.split(/\s+/).filter(Boolean),n])].join(' ');},remove:n=>{this.className=this.className.split(/\s+/).filter(x=>x!==n).join(' ');},toggle:(n,on)=>this.classList[on?'add':'remove'](n)};this.hidden=false;this.disabled=false;this.open=false;this._text='';this.listeners=new Map();}
  get textContent(){return this._text+this.children.map(n=>n.textContent).join('');}set textContent(v){this._text=String(v);this.children=[];}
  append(...nodes){for(const n of nodes)if(n instanceof TestElement){if(n.parent)n.parent.children=n.parent.children.filter(x=>x!==n);n.parent=this;}this.children.push(...nodes);}replaceChildren(...nodes){this._text='';this.children=nodes;}setAttribute(k,v){this.attributes[k]=String(v);}addEventListener(k,v){this.listeners.set(k,v);}remove(){}close(){this.open=false;}showModal(){this.open=true;}
}
const all=(node,fn)=>[...(fn(node)?[node]:[]),...node.children.flatMap(n=>all(n,fn))];
const hasClass=(node,cls)=>node.className.split(/\s+/).includes(cls);

const leaders={a:'neztor',b:'guszper'};
/** Plays both seats to the wanted moment with the first offer each time. */
function play(solo,stop){
  const ids=solo?['a']:['a','b'],e=(solo?dotwSoloRelease:dotwRelease).createEngine({members:ids.map(id=>({id,displayName:id==='a'?'An':'Bình'})),settings:{hardMachineCards:2},randomIndex:({upperBound})=>upperBound-1});let n=0;
  const offers=a=>e.view(a).state.legalActions.filter(x=>x.enabled),send=(a,kind,payload={})=>assert.equal(e.dispatch(a,{actorId:a,commandId:'c'+(++n),expectedRevision:e.view(a).revision,kind,payload}).status,'committed',kind);
  if(solo)for(const targetId of ['neztor','burren'])send('a','SELECT_FACTION',{targetId});else for(const a of ids)send(a,'SELECT_FACTION',{targetId:leaders[a]});
  send('a','START_SETUP');
  const auto=until=>{for(let i=0;i<80;i++){const s=e.view('a').state;if(until(s))return;assert.equal(s.terminal,false);
    if(s.pendingChoice){const o=solo?'a':s.pendingChoice.ownerId,p=e.view(o).state.pendingChoice;send(o,'ANSWER_CHOICE',{choiceId:p.choiceId,optionId:p.options[0].id});continue;}
    const step=ids.flatMap(a=>offers(a).map(x=>[a,x])).find(([,x])=>['SELECT_CARD','SKIP_REVEAL','SKIP_REVEAL_ACTIONS','PLACE_INITIAL_CAMP','VOTE_INITIAL_PLAYER','DEAL_SOLO_HAND'].includes(x.kind)&&(x.kind!=='VOTE_INITIAL_PLAYER'||x.targets.some(t=>t.id==='a')));
    if(!step)throw Error('No way on from '+JSON.stringify(s.world.phase));
    const [a,x]=step;send(a,x.kind,x.targets?.length?{targetId:(x.kind==='VOTE_INITIAL_PLAYER'?{id:'a'}:x.targets[0]).id}:{});
  }throw Error('The wanted moment never came');};
  auto(stop);return e;
}
const describe=(state,viewer)=>createDotwViewBindings(pack,base,describeDotw,cardArtPack).describe(state,viewer).stage;
const acting=s=>s.world.phase?.phaseId==='act';
function show(t,e,{lying=false,players=null}={}){
  const old=[globalThis.document,globalThis.matchMedia],query={matches:lying,listeners:new Set(),addEventListener(_,f){this.listeners.add(f);},removeEventListener(_,f){this.listeners.delete(f);}};
  globalThis.document={head:new TestElement('head'),createElement:tag=>new TestElement(tag)};globalThis.matchMedia=q=>/max-device/.test(q)?query:{matches:true,addEventListener(){},removeEventListener(){}};
  const root=new TestElement('section'),abort=new AbortController(),errors=[],sent=[],compact=[],opened=[];
  const view=mountDotwView(root,{sessionId:'a',signal:abort.signal,headerSlot:new TestElement('span'),players,read:async()=>({view:e.view('a'),events:[]}),submit:async c=>{sent.push(c);return {receipt:e.dispatch('a',{...c,actorId:'a'})};},
    roomMenu:{version:'v9',compact:on=>compact.push(on),items:()=>[{id:'people',label:'Người chơi 2/2',run:()=>opened.push('people')}]}},
    {pack,cardArtPack,ruleConcepts,base,describe:describeDotw,setupActions:{select:'SELECT_FACTION',clear:'CLEAR_FACTION',finalize:'START_SETUP'},sessionOptions:{pollSchedule:()=>1,pollCancel:()=>{},onError:x=>errors.push(x)}});
  t.after(()=>{abort.abort();view.dispose();[globalThis.document,globalThis.matchMedia]=old;});
  const find=a=>all(root,n=>n.dataset.action===a)[0],cls=c=>all(root,n=>hasClass(n,c)),press=async a=>{const b=find(a);assert.ok(b,a);assert.ok(!b.disabled,a+' is closed');await b.listeners.get('click')({stopPropagation(){},preventDefault(){}});};
  return {root,view,errors,sent,compact,opened,query,find,cls,press};
}

test('the turn bar names every step of the round once, with the Machine behind each player',()=>{
  const e=play(false,acting),s=e.view('a').state,track=describe(s,'a').track;
  assert.deepEqual(track.map(x=>x.kind),['phase','player','machine','player','machine']);assert.equal(track.filter(x=>x.state==='now').length,1);assert.equal(track[1].label,'Lượt của bạn');assert.equal(track[1].state,'now');
  // During playback the Machine step behind the player who just finished is the current one.
  const shown=reduceDotwDigitalFlowPresentation(structuredClone(s),{kind:'PHASE_ENTERED',payload:{phaseId:'auto',actorId:null}}),after=turnTrack(describeDotw(shown,'a'),shown,'a',false);
  assert.deepEqual(after.map(x=>x.state),['done','done','now','next','next']);
  const solo=play(true,acting).view('a').state,one=describe(solo,'a').track;assert.equal(one.filter(x=>x.state==='now').length,1);assert.equal(one.at(-1).kind,'machine');
});
test('the stage takes over after setup, hides the room bar, and gives it back when it closes',async t=>{
  const m=show(t,play(false,acting));await m.view.refresh();assert.deepEqual(m.errors,[]);
  assert.equal(m.cls('gh-stage').length,1);assert.deepEqual(m.compact,[true]);assert.equal(all(m.root,n=>n.dataset.tile!==undefined).length,37);
  // Every basic action has its place; the closed ones are told apart from the open ones.
  const offers=play(false,acting).view('a').state.legalActions.filter(a=>a.enabled&&m.find('act-'+a.kind));assert.ok(offers.length>0);for(const a of offers)assert.ok(!hasClass(m.find('act-'+a.kind),'gh-tool-off'),a.kind);
  await m.press('stage-menu');assert.ok(m.find('menu-help')&&m.find('menu-history')&&m.find('menu-machine'));await m.press('menu-room-people');assert.deepEqual(m.opened,['people']);
  m.view.dispose();assert.deepEqual(m.compact,[true,false]);assert.equal(m.query.listeners.size,0);
});

test('choosing an action lights its tiles and sends nothing until a tile is pressed',async t=>{
  const e=play(false,acting),m=show(t,e);await m.view.refresh();await m.press('act-MOVE');assert.equal(m.sent.length,0);
  const open=e.view('a').state.legalActions.find(a=>a.kind==='MOVE').targets.length;assert.equal(m.cls('gh-hex-target').length,open);assert.ok(open>0);
  await m.press('act-MOVE');assert.equal(m.cls('gh-hex-target').length,0);assert.equal(m.sent.length,0);assert.deepEqual(m.errors,[]);
});

test('the line that says what to do and the way back stay while looking around',async t=>{
  // Found in a real game: pressing the own face while placing the first camp hid the guidance and the button that settles it.
  const e=play(false,s=>!!s.world?.extra?.dotwSetupPlacement),m=show(t,e);await m.view.refresh();
  const bar=()=>m.cls('gh-watch')[0],say=()=>m.cls('gh-dock-say')[0].textContent,own=all(m.root,n=>/^track-/.test(n.dataset.action??'')&&/^(Bạn|Lượt của bạn)/.test(n.attributes['aria-label']??''))[0].dataset.action;
  assert.match(say(),/Chọn một ô sáng/);await m.press(own);assert.equal(bar().hidden,true);assert.match(say(),/Chọn một ô sáng/);
  await m.press('mate-b');assert.equal(bar().hidden,false);assert.match(say(),/Chọn một ô sáng/);assert.equal(m.find('watch-close').textContent,'Về việc của bạn');assert.ok(hasClass(m.find('watch-close'),'gh-watch-back'));
  // Choosing a tile goes back to the own work, where the button to settle it is ready.
  await m.press('tile-'+m.cls('gh-hex-target')[0].dataset.tile);assert.equal(bar().hidden,true);assert.equal(m.sent.length,0);assert.deepEqual(m.errors,[]);
});

test('words of the guidance open their rule, and a picked Defender says what kind of skill it has',async t=>{
  const shown=runs=>runs.map(r=>r.conceptId?'['+r.text+'|'+r.conceptId+']':r.text).join(''),known=new Set(ruleConcepts.concepts.map(c=>c.id));
  assert.deepEqual(termConcepts.filter(id=>!known.has(id)),[]);
  assert.equal(shown(linkTerms('Chọn một hành động hoặc vật phẩm')),'Chọn một [hành động|HANH_DONG_AP] hoặc [vật phẩm|DUNG_VAT_PHAM]');
  assert.equal(shown(linkTerms('Bài Máy. Gỡ 1 dấu đục lỗ khỏi tường, nhận +1 ủng hộ.')),'[Bài Máy|BUOC_RUT_BAI_MAY]. Gỡ 1 [dấu đục lỗ|DUC_LO_TUONG] khỏi tường, nhận +1 [ủng hộ|UNG_HO].');
  assert.equal(shown(linkTerms('Chờ An quyết định “Đọc thẻ đục lỗ”. Bấm Cáo trên bản đồ.')),'Chờ An quyết định “Đọc thẻ đục lỗ”. Bấm Cáo trên bản đồ.','skill names and the board itself are not rules');
  const e=play(false,s=>s.world.phase?.phaseId==='collect'&&!s.world.extra.dotwSetupPlacement),m=show(t,e);await m.view.refresh();
  const links=node=>all(node,n=>hasClass(n,'gh-rule-link')).map(n=>n.dataset.action);
  assert.deepEqual(links(m.cls('gh-dock-say')[0]),['rule-THU_VE_DANG_HOAT_DONG']);
  for(const pick of all(m.root,n=>/^pick-/.test(n.dataset.action??'')&&!n.disabled).map(n=>n.dataset.action)){
    await m.press(pick);const about=m.cls('gh-pick-about')[0];assert.match(about.textContent,/ \(Kỹ năng (khi lật|duy trì)\): /);
    assert.ok(links(about).includes(/khi lật\)/.test(about.textContent)?'rule-KY_NANG_KHI_LAT':'rule-KY_NANG_DUY_TRI'));assert.ok(links(m.cls('gh-dock-say')[0]).includes('rule-HANH_DONG_AP'));
  }
  // Reading a rule keeps the picked card and sends nothing.
  const picked=m.cls('gh-pick').filter(n=>n.attributes['aria-pressed']==='true').length;await m.press('rule-HANH_DONG_AP');assert.match(m.cls('gh-modal')[0]?.textContent??m.root.textContent,/điểm hành động/);
  assert.equal(m.cls('gh-pick').filter(n=>n.attributes['aria-pressed']==='true').length,picked);assert.equal(picked,1);assert.equal(m.sent.length,0);assert.deepEqual(m.errors,[]);
});

test('an open item names every use and says under it what happens, where to choose or what is missing',async t=>{
  const e=play(false,acting),seen=e.view.bind(e),engine={dispatch:e.dispatch.bind(e),view:who=>{const v=structuredClone(seen(who)),own=v.state.world.extra.publicResources.a;
    for(const id of ['item-potions','item-rockets'])own[id]=1;const rest=v.state.legalActions.filter(a=>!/^USE_(POTIONS|ROCKETS)/.test(a.kind)),offer=(kind,target)=>({kind,label:kind,enabled:true,target,undo:'allow',targets:target==='id'?[{id:v.state.world.board.edges?.[0]?.id??'x',label:'x',undo:'allow'}]:[],costs:[]});
    v.state.legalActions=[...rest,offer('USE_POTIONS_CLEAR','none'),offer('USE_ROCKETS_BREACH','id')];return v;}},m=show(t,engine);await m.view.refresh();
  const words=()=>m.cls('gh-use-words').map(n=>n.children.map(c=>c.textContent));
  await m.press('item-item-potions');assert.match(m.cls('gh-dock-say')[0].textContent,/Chọn cách dùng Thuốc\./);
  assert.deepEqual(words(),[['Hồi phục','Chưa mất sinh lực.'],['Dọn ô nhiễm','Làm ngay']]);assert.ok(!/4 → 4/.test(m.root.textContent));
  await m.press('act-USE_POTIONS_HEAL');assert.equal(m.sent.length,0);assert.match(m.cls('gh-tray-note')[0].textContent,/Hồi phục: Chưa mất sinh lực/);
  await m.press('item-close');assert.equal(m.cls('gh-use-words').length,0);assert.match(m.cls('gh-dock-say')[0].textContent,/Chọn một hành động hoặc vật phẩm/);
  await m.press('item-item-rockets');assert.deepEqual(words()[1],['Đục lỗ tường','Chọn trên bàn']);assert.deepEqual(m.errors,[]);
});

test('every card to choose from and the card in play carry the flag of their faction',async t=>{
  const flags=node=>all(node,n=>hasClass(n,'gh-card-flag')).map(n=>n.dataset.asset),collecting=s=>s.world.phase?.phaseId==='collect'&&!s.world.extra.dotwSetupPlacement;
  await t.test('own hand',async t=>{const m=show(t,play(false,collecting));await m.view.refresh();const own=m.cls('gh-pick');assert.ok(own.length>0);for(const card of own)assert.deepEqual(flags(card),['faction-flag-council']);});
  // One person holds the cards of two factions: also the deck card must say whose it is.
  await t.test('shared hand',async t=>{const solo=show(t,play(true,s=>collecting(s)&&s.legalActions.some(a=>a.kind==='SELECT_CARD'&&a.enabled)));await solo.view.refresh();const picks=solo.cls('gh-pick');assert.ok(picks.length>1);
  for(const card of picks){assert.equal(flags(card).length,1);assert.match(flags(card)[0],/^faction-flag-/);}});
  await t.test('card in play',async t=>{const turn=show(t,play(false,acting));await turn.view.refresh();assert.deepEqual(flags(turn.find('stage-me')),['faction-flag-council']);});
  // What the board draws over its tiles may not cover the drawer that slides over the board.
  const css=await readFile(new URL('../src/games/dotw/0.1.0/style.css',import.meta.url),'utf8');assert.match(css,/\.gh-stage-board\{isolation:isolate\}/);
});

test('an action that happens at once is never done by a button that is only an icon',async t=>{
  const e=play(false,acting),m=show(t,e);await m.view.refresh();
  const offers=e.view('a').state.legalActions.filter(a=>a.enabled&&m.find('act-'+a.kind)),now=offers.find(a=>a.target==='none')?.kind;assert.ok(now);assert.ok(offers.some(a=>a.kind==='MOVE'));
  // Choosing where to go folds the other buttons: the first press on one only says what it does.
  await m.press('act-MOVE');assert.equal(m.cls('gh-tray')[0].dataset.mode,'action');await m.press('act-'+now);
  assert.equal(m.sent.length,0);assert.equal(m.find('act-'+now).attributes['aria-pressed'],'true');assert.equal(m.find('act-MOVE').attributes['aria-pressed'],'false');assert.equal(m.cls('gh-hex-target').length,0);
  assert.match(m.cls('gh-dock-say')[0].textContent,/ — Bấm lần nữa để làm ngay\./);
  // It can be put away, and another action takes its place without doing it.
  await m.press('cancel-action');assert.equal(m.cls('gh-tray')[0].dataset.mode,undefined);assert.equal(m.sent.length,0);
  await m.press('act-MOVE');await m.press('act-'+now);await m.press('act-MOVE');assert.equal(m.sent.length,0);assert.ok(m.cls('gh-hex-target').length>0);
  await m.press('act-'+now);assert.equal(m.sent.length,0);await m.press('act-'+now);assert.deepEqual(m.sent.map(c=>c.kind),[now]);assert.deepEqual(m.errors,[]);
});

test('the actions always stand in two rows of pictures, and only the pressed one opens its name',async t=>{
  const m=show(t,play(false,acting));await m.view.refresh();
  const tools=()=>all(m.root,n=>hasClass(n,'gh-tool')),order=()=>tools().map(n=>n.dataset.action),named=()=>tools().filter(n=>all(n,x=>hasClass(x,'gh-tool-name')).length).map(n=>n.dataset.action),rows=()=>m.cls('gh-tray-row').map(r=>r.children.length);
  const first=order(),ready=tools().filter(n=>n.dataset.ready==='true').map(n=>n.dataset.action),shut=tools().filter(n=>n.dataset.ready==='false').map(n=>n.dataset.action);
  assert.ok(ready.length>1&&shut.length>1);assert.deepEqual(named(),[]);assert.deepEqual(rows(),[Math.ceil(first.length/2),Math.floor(first.length/2)]);
  // Any of them, also one that cannot be done now: its name opens, the others close, nothing moves and nothing is sent.
  for(const a of [...ready,...shut,...ready]){await m.press(a);assert.deepEqual(named(),[a]);assert.deepEqual(order(),first);assert.equal(rows().length,2);assert.equal(m.sent.length,0);assert.equal(m.cls('gh-tray-note').length,shut.includes(a)?1:0);assert.equal(m.find(a).dataset.ready,String(ready.includes(a)));}
  // A dim one says why, puts the chosen action away, and closes when it is pressed again.
  await m.press(shut[0]);assert.equal(m.cls('gh-hex-target').length,0);await m.press(shut[0]);assert.deepEqual(named(),[]);assert.equal(m.cls('gh-tray-note').length,0);assert.deepEqual(m.errors,[]);
  const css=await readFile(new URL('style.css',base),'utf8'),tool=/\.gh-stage \.gh-tray-row \.gh-tool\{([^}]*)\}/.exec(css)[1];assert.match(tool,/height:var\(--tool\);min-height:0/);
  for(const [,rule] of css.matchAll(/\.gh-tray-row \.gh-tool\[data-open\]\{([^}]*)\}/g))assert.ok(!/height/.test(rule),'the open one is as high as the rest');
  assert.match(css,/\.gh-tray:not\(\[data-mode=item\]\)\+\.gh-tray-note,[^{]*\{position:absolute/);
});
test('the picture in the bottom bar points at the tile its owner stands on, every time it is pressed',async t=>{
  // Just enough of a real page for the rings to be drawn: one still ring, as with reduced motion.
  const P=TestElement.prototype,box={left:0,top:0,right:100,bottom:100,width:100,height:100},add={animate:()=>({currentTime:0}),getBoundingClientRect:()=>box,remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);},
    querySelector(q){const tile=/^\[data-tile="(.+)"\]$/.exec(q)?.[1];return all(this,n=>tile?n.dataset.tile===tile:q[0]==='.'&&hasClass(n,q.slice(1)))[0]??null;}};
  const before=Object.keys(add).map(k=>[k,Object.getOwnPropertyDescriptor(P,k)]);Object.assign(P,add);t.after(()=>{for(const [k,d] of before)if(d)Object.defineProperty(P,k,d);else delete P[k];});
  const e=play(false,acting),asked=[],old=P.querySelector,m=show(t,e);P.querySelector=function(q){if(q.startsWith('[data-tile='))asked.push(JSON.parse(q.slice(11,-1)));return old.call(this,q);};await m.view.refresh();
  const home=who=>e.view('a').state.world.board.pieces.find(p=>p.definitionId==='organizer'&&p.ownerId===who).tileId,rings=()=>m.cls('gh-ping-ring');
  assert.equal(rings().length,0);await m.press('stage-me');assert.equal(rings().length,1);assert.deepEqual([...new Set(asked)],[home('a')]);assert.equal(rings()[0].dataset.factionColor,'gold');
  asked.length=0;await m.press('stage-me');assert.equal(rings().length,1);assert.deepEqual([...new Set(asked)],[home('a')]);
  await m.press('mate-b');asked.length=0;await m.press('watch-face');assert.ok(asked.includes(home('b')));assert.ok(rings().some(r=>r.dataset.factionColor==='purple'));
  assert.equal(m.cls('gh-watch')[0].hidden,false);assert.equal(m.sent.length,0);assert.deepEqual(m.errors,[]);
});

test('looking at another player never acts for them, and leads back to the own turn',async t=>{
  const e=play(false,acting),m=show(t,e);await m.view.refresh();
  // Whoever the bottom bar shows blinks on the board: the viewer first, then the one looked at, then the Machine's parts.
  const lit=()=>m.cls('gh-seen').map(n=>n.dataset.action??n.dataset.edge),piece=who=>'piece-'+e.view('a').state.world.board.pieces.find(p=>p.definitionId==='organizer'&&p.ownerId===who).id;
  assert.deepEqual(lit(),[piece('a')]);await m.press('mate-b');assert.equal(m.sent.length,0);assert.deepEqual(lit(),[piece('b')]);
  const bar=m.cls('gh-watch')[0];assert.equal(bar.hidden,false);assert.match(bar.textContent,/Bình/);await m.press('watch-close');assert.equal(m.cls('gh-watch')[0].hidden,true);assert.deepEqual(lit(),[piece('a')]);
  await m.press(all(m.root,n=>/^track-/.test(n.dataset.action??'')&&/máy/i.test((n.attributes['aria-label']??'')+n.textContent))[0].dataset.action);assert.equal(lit().length,3,'the furnace and both engines');assert.deepEqual(m.errors,[]);
});

test('choosing a Defender waits for its own confirmation',async t=>{
  const e=play(false,s=>s.world.phase?.phaseId==='collect'&&s.legalActions.some(a=>a.kind==='SELECT_CARD'&&a.enabled)),m=show(t,e);await m.view.refresh();
  const cards=m.cls('gh-pick');assert.equal(cards.length,e.view('a').state.legalActions.find(a=>a.kind==='SELECT_CARD').targets.length);
  const id=cards[0].dataset.action;await m.press(id);assert.equal(m.sent.length,0);assert.equal(m.find(id).attributes['aria-pressed'],'true');
  await m.press('confirm-defender');assert.equal(m.sent.length,1);assert.equal(m.sent[0].kind,'SELECT_CARD');assert.equal('pick-'+m.sent[0].payload.targetId,id);
});

test('a phone on its side keeps the older layout, and turning it back brings the stage',async t=>{
  const m=show(t,play(false,acting),{lying:true});await m.view.refresh();assert.ok(!hasClass(m.root,'gh-staged'));assert.ok(!m.compact.includes(true));
  m.query.matches=false;for(const f of m.query.listeners)f();await m.view.refresh();assert.ok(hasClass(m.root,'gh-staged'));assert.equal(m.compact.at(-1),true);assert.deepEqual(m.errors,[]);
});

test('the "Giao diện" tab pictures the layout in use, and every number on it has its line',async t=>{
  const m=show(t,play(false,acting));await m.view.refresh();await m.press('stage-help');await m.press('help-screen');
  const parts=m.cls('gh-screen-part-guide'),known=new Set(ruleConcepts.concepts.map(c=>c.id));assert.deepEqual(parts.map(p=>p.dataset.part),['board','mine','machine']);
  for(const p of parts){const marks=c=>all(all(p,n=>hasClass(n,c))[0],n=>hasClass(n,'gh-screen-mark')).map(n=>n.textContent).sort();assert.deepEqual(marks('gh-screen-scene'),marks('gh-screen-notes'),p.dataset.part);}
  for(const n of m.cls('gh-rule-link'))assert.ok(known.has(n.dataset.action.slice(5)),n.dataset.action);assert.equal(m.sent.length,0);assert.deepEqual(m.errors,[]);
});
test('the forecast of the next Machine card is what the card then does',()=>{
  const ids=['a','b'],e=dotwRelease.createEngine({members:ids.map(id=>({id,displayName:id})),settings:{hardMachineCards:0},randomIndex:createReferenceRandomIndex('5'.repeat(64))}),met=new Set(),sorted=x=>[...x].sort(),key=m=>sorted([m.from,m.to]).join('~');let n=0;
  const send=(a,kind,payload={})=>e.dispatch(a,{actorId:a,commandId:'f'+(++n),expectedRevision:e.view(a).revision,kind,payload}),offers=a=>e.view(a).state.legalActions.filter(x=>x.enabled);
  for(const a of ids)send(a,'SELECT_FACTION',{targetId:leaders[a]});assert.equal(e.view('a').state.world.extra.machineForecast??null,null);send('a','START_SETUP');
  for(let i=0;i<120&&met.size<3;i++){
    const s=e.view('a').state;if(s.terminal)break;
    if(s.pendingChoice){const p=e.view(s.pendingChoice.ownerId).state.pendingChoice;send(p.ownerId,'ANSWER_CHOICE',{choiceId:p.choiceId,optionId:p.options[0].id});continue;}
    const step=ids.flatMap(a=>offers(a).map(x=>[a,x])).find(([,x])=>['SELECT_CARD','SKIP_REVEAL','SKIP_REVEAL_ACTIONS','PLACE_INITIAL_CAMP','VOTE_INITIAL_PLAYER'].includes(x.kind)&&(x.kind!=='VOTE_INITIAL_PLAYER'||x.targets.some(t=>t.id==='a')));
    if(step){const [a,x]=step;send(a,x.kind,x.targets?.length?{targetId:x.kind==='VOTE_INITIAL_PLAYER'?'a':x.targets[0].id}:{});continue;}
    const a=s.world.phase.active,{machineForecast:f,dotwCompanyBoard:m}=s.world.extra,at=e.view('a').revision;assert.ok(f);send(a,'END_ACTIONS');
    const all=e.history('a',at),events=all.slice(all.findIndex(x=>x.kind==='DECK_CARD_REVEALED'&&x.payload.sequenceId==='machine')+1),type=s.world.extra.machineCatalog.machines.find(c=>c.id===all.find(x=>x.kind==='DECK_CARD_REVEALED'&&x.payload.sequenceId==='machine').payload.card.definitionId).type,side=f[m.machineDirection];
    if(type==='mechs'){met.add(type);assert.deepEqual(events.filter(x=>x.kind==='CELL_COUNTER_CHANGED').slice(0,2).map(x=>x.payload.tileId).sort(),sorted(side.mechs.tiles));}
    if(type==='pollution'&&!events.some(x=>x.kind==='DOTW_TOXIC_TRIGGERED')){met.add(type);assert.deepEqual(events.filter(x=>x.kind==='CELL_COUNTER_CHANGED').map(x=>x.payload.tileId).sort(),sorted(f.pollution.tiles));assert.equal(events.filter(x=>x.kind==='DOTW_TOXIC_CHANGED').length,f.pollution.toxic);}
    if(type==='construction'&&!side.construction.stop){met.add(type);const beats=events.filter(x=>x.kind==='DOTW_ENGINE_BEAT').slice(0,2).flatMap(x=>x.payload.markers);assert.deepEqual(beats.filter(x=>x.definitionId==='wall').map(key).sort(),side.construction.walls.map(key).sort());assert.deepEqual(beats.filter(x=>x.definitionId==='engine').map(x=>key(x)+x.rotationDeg).sort(),side.construction.paths.flatMap(p=>p.steps.map(x=>key(x)+x.rotationDeg)).sort());assert.deepEqual(sorted(events.find(x=>x.kind==='DOTW_ENCLOSURES_FROZEN').payload.tiles),sorted(side.construction.factories));}
  }
  assert.deepEqual(sorted(met),['construction','mechs','pollution']);
});
test('the Machine in the turn bar shows the next card on the board, both ways round, and lets go again',async t=>{
  const e=play(false,acting),m=show(t,e);await m.view.refresh();const marks=()=>m.cls('gh-mark-tile'),f=e.view('a').state.world.extra.machineForecast;assert.equal(marks().length,0);
  const machine=all(m.root,n=>/^track-/.test(n.dataset.action??'')&&n.dataset.kind==='machine')[0].dataset.action;await m.press(machine);assert.equal(marks().length,0);assert.equal(m.cls('gh-seen').length,3);assert.equal(m.find('preview-flip').disabled,true);
  const deck=all(m.root,n=>n.classList?.contains('gh-deck-card')),world=e.view('a').state.world,pick=type=>'preview-'+world.extra.machineDeck.find(id=>world.extra.machineCatalog.machines.find(c=>c.id===id).type===type);assert.equal(deck.length,7);const left=new Set(world.extra.machineDeck);for(const c of ['shared-machine-discard','shared-machine-active'])for(const x of world.cards[c]?.cards??[])left.delete(x.definitionId);
  assert.equal(deck.filter(b=>b.dataset.left==='true').length,left.size);for(const b of deck)assert.equal(b.dataset.left==='true',left.has(b.dataset.action.slice(8)),b.dataset.action);
  await m.press(pick('pollution'));assert.equal(marks().length,f.pollution.tiles.length);assert.match(m.cls('gh-preview-text')[0].textContent,/Lò nung/);assert.equal(m.find('preview-flip').disabled,true);assert.equal(m.cls('gh-hex-target').length,0);assert.equal(m.cls('gh-seen').length,1);
  await m.press(pick('mechs'));assert.match(m.cls('gh-preview-text')[0].textContent,/Hướng (Trái|Phải): /);assert.equal(m.cls('gh-seen').length,2);const now=m.cls('gh-preview-text')[0].textContent;
  await m.press('preview-flip');assert.match(m.cls('gh-preview-text')[0].textContent,/Nếu đảo sang /);assert.notEqual(m.cls('gh-preview-text')[0].textContent,now);
  await m.press(pick('mechs'));assert.equal(marks().length,0);assert.equal(m.cls('gh-watch')[0].hidden,false);
  await m.press(pick('mechs'));await m.press('watch-close');assert.equal(marks().length,0);assert.equal(m.cls('gh-watch')[0].hidden,true);
  // The chosen action waits behind the preview and is still chosen afterwards.
  await m.press('act-MOVE');const lit=m.cls('gh-hex-target').length;assert.ok(lit>0);await m.press(machine);await m.press(pick('construction'));assert.equal(m.cls('gh-hex-target').length,0);await m.press('watch-close');assert.equal(m.cls('gh-hex-target').length,lit);
  // Every counter only opens its explanation.
  for(const id of ['mech','wall','pollution','factory','toxic','machine-direction']){const box=m.cls('gh-dialog')[0];box.open=false;await m.press('counter-'+id);assert.equal(box.open,true,id);assert.equal(marks().length,0);}
  assert.equal(m.sent.length,0);assert.deepEqual(m.errors,[]);
});
const choosing=s=>s.legalActions.some(x=>x.kind==='SELECT_CARD'&&x.enabled);
test('between turns a Machine card that is left is not closed: it opens the text of its kind',async t=>{
  const e=play(false,s=>s.world.phase?.phaseId==='reveal'),m=show(t,e);await m.view.refresh();assert.equal(e.view('a').state.world.extra.machineForecast,null);
  await m.press(all(m.root,n=>/^track-/.test(n.dataset.action??'')&&n.dataset.kind==='machine')[0].dataset.action);assert.match(m.cls('gh-preview-text')[0].textContent,/Bấm một lá còn lại để đọc\./);
  const deck=()=>m.cls('gh-deck-card'),left=deck().filter(b=>b.dataset.left==='true');assert.ok(left.length>0);for(const b of deck())assert.equal(b.disabled,b.dataset.left!=='true');
  for(const b of left){const box=m.cls('gh-dialog')[0];box.open=false;await m.press(b.dataset.action);assert.equal(box.open,true);assert.equal(box.dataset.kind,'machine-kind');assert.ok(box.attributes['aria-label'].startsWith(b.attributes['aria-label'].split(',')[0]+' · còn '));assert.ok(all(box,n=>hasClass(n,'gh-hand-card')).length>0);}
  assert.equal(m.cls('gh-watch')[0].hidden,false);assert.equal(m.cls('gh-mark-tile').length,0);assert.equal(m.sent.length,0);assert.deepEqual(m.errors,[]);
});
test('a Defender in hand shows how far one point takes it, exactly as the move itself allows',async t=>{
  const e=play(false,choosing),m=show(t,e);await m.view.refresh();assert.equal(m.cls('gh-mark-tile').length,0);
  const card=e.view('a').state.world.extra.dotwCardReach,pick=all(m.root,n=>/^pick-/.test(n.dataset.action??''))[0],id=pick.dataset.action.slice(5);await m.press('pick-'+id);
  const shown=m.cls('gh-mark-tile');assert.ok(shown.length>0);assert.ok(shown.every(n=>n.dataset.tone==='see'));assert.ok(Object.values(card.a).some(x=>x.length===shown.length));assert.match(m.cls('gh-dock-say')[0].textContent,/Viền trắng: 1 điểm là tới/);
  await m.press('pick-'+id);assert.equal(m.cls('gh-mark-tile').length,0);assert.equal(m.sent.length,0);assert.deepEqual(m.errors,[]);
});
test('every row of the menu has a picture, and who lost the connection is told by dots and by name, also while the menu is open',async t=>{
  let list=['a','b'].map(id=>({id,displayName:id==='a'?'An':'Bình',host:id==='a',status:'online'})),tell=()=>{};
  const m=show(t,play(false,acting),{players:{list:()=>list,get:id=>list.find(p=>p.id===id)??null,watch:fn=>{tell=fn;return ()=>{};}}});await m.view.refresh();
  const buttons=()=>all(m.root,n=>n.dataset.action==='stage-menu'),dots=()=>m.cls('gh-menu-dots')[0].children.map(n=>n.dataset.status);
  assert.ok(buttons().length>0&&buttons().every(b=>b.dataset.alert===undefined&&b.attributes['aria-label']==='Menu'));
  await m.press('stage-menu');const rows=[...m.cls('gh-stage-menu-row'),...m.cls('gh-sound-row')];assert.ok(rows.length>=4);for(const r of rows)assert.equal(all(r,n=>hasClass(n,'gh-menu-icon')).length,1,r.textContent);
  assert.deepEqual(dots(),['online','online']);assert.doesNotMatch(m.find('menu-room-people').textContent,/mất kết nối/);
  list=list.map(p=>p.id==='b'?{...p,status:'offline'}:p);tell(list);
  assert.deepEqual(dots(),['online','offline']);assert.match(m.find('menu-room-people').textContent,/Bình mất kết nối/);assert.ok(buttons().every(b=>b.dataset.alert==='away'&&b.attributes['aria-label']==='Menu. Bình mất kết nối'));
  list=list.map(p=>({...p,status:'online'}));tell(list);assert.deepEqual(dots(),['online','online']);assert.ok(buttons().every(b=>b.dataset.alert===undefined));assert.deepEqual(m.errors,[]);
});
test('a lost connection shows on the order of turns, on the folded faction cards and as the reason to wait; leaving and returning is told once',async t=>{
  let list=['a','b'].map(id=>({id,displayName:id==='a'?'An':'Bình',host:id==='a',status:'online'})),tell=()=>{};const pause=ms=>new Promise(r=>setTimeout(r,ms));
  const e=play(false,acting);let n=0;for(let i=0;i<20&&e.view('a').state.world.phase.active!=='b';i++){const s=e.view('a').state,c=s.pendingChoice,who=c?.ownerId??'a',p=c&&e.view(who).state.pendingChoice;assert.equal(e.dispatch(who,{actorId:who,commandId:'z'+(++n),expectedRevision:e.view(who).revision,kind:c?'ANSWER_CHOICE':'END_ACTIONS',payload:c?{choiceId:c.choiceId,optionId:p.options[0].id}:{}}).status,'committed');}
  const m=show(t,e,{players:{list:()=>list,get:id=>list.find(p=>p.id===id)??null,watch:fn=>{tell=fn;fn(list);return ()=>{};}}});await m.view.refresh();
  const set=status=>{list=list.map(p=>p.id==='b'?{...p,status}:p);tell(list);},steps=()=>m.cls('gh-step').filter(n=>n.dataset.away==='true'),note=m.cls('gh-room-note')[0],line=()=>m.cls('gh-away-line').map(n=>n.textContent);
  assert.equal(steps().length,0);assert.deepEqual(line(),[]);assert.equal(note.hidden,true);
  // A gap shorter than the wait says nothing.
  set('offline');set('online');await pause(1600);assert.equal(note.hidden,true);
  set('offline');assert.ok(steps().length>0);for(const n of steps())assert.match(n.attributes['aria-label'],/, mất kết nối/);
  assert.deepEqual(line(),['Chờ Bình kết nối lại.']);assert.match(m.find('stage-mates').attributes['aria-label'],/Bình mất kết nối/);assert.equal(m.cls('gh-drawer-face').filter(n=>n.dataset.away==='true').length,1);
  await pause(1600);assert.ok(m.cls('gh-room-note')[0]===note);assert.equal(note.hidden,false);assert.equal(note.textContent,'Bình mất kết nối.');assert.equal(note.attributes.role,'status');
  set('online');assert.equal(steps().length,0);assert.deepEqual(line(),[]);await pause(1600);assert.equal(note.textContent,'Bình đã kết nối lại.');assert.equal(note.dataset.tone,'back');assert.deepEqual(m.errors,[]);
});
test('each part of a faction card opens its own thing, from the card and from the bottom bar',async t=>{
  const m=show(t,play(false,acting));await m.view.refresh();const box=m.cls('gh-dialog')[0],opens=async id=>{box.open=false;await m.press(id);assert.equal(box.open,true,id);box.open=false;};
  for(const id of ['mate-metrics-b','mate-items-b','mate-cards-b'])await opens(id);assert.equal(m.cls('gh-watch')[0].hidden,true);
  await m.press('mate-b');assert.equal(m.cls('gh-watch')[0].hidden,false);for(const id of ['watch-metrics','watch-items','watch-cards','watch-card-name'])await opens(id);
  assert.equal(all(m.cls('gh-watch-buttons')[0],n=>n.tag==='button').length,2);assert.equal(m.sent.length,0);assert.deepEqual(m.errors,[]);
});
test('looking at someone in the action phase shows the Defender in play, and the leader only when there is none',async t=>{
  const look=async m=>{await m.view.refresh();const step=all(m.root,n=>/^track-/.test(n.dataset.action??'')&&/Bình/.test(n.attributes['aria-label']??''))[0];await m.press(step?.dataset.action??'mate-b');const bar=m.cls('gh-watch')[0];assert.equal(bar.hidden,false);return bar;};
  await t.test('action phase',async t=>{
    const e=play(false,acting),m=show(t,e),bar=await look(m),name=m.find('watch-card-name').textContent,face=m.find('watch-face');
    assert.ok(hasClass(face,'gh-me-card'));assert.deepEqual(all(face,n=>hasClass(n,'gh-card-flag')).map(n=>n.dataset.asset),['faction-flag-sect']);assert.ok(name&&name!=='Bình');assert.ok(m.find('mate-cards-b').textContent.includes(name),name);assert.match(bar.textContent,/của Bình/);
    assert.ok(m.find('watch-metrics')&&m.find('watch-items'));assert.deepEqual(m.errors,[]);
  });
  await t.test('choosing Defenders',async t=>{const m=show(t,play(false,choosing)),bar=await look(m);assert.equal(hasClass(m.find('watch-face'),'gh-me-card'),false);assert.match(bar.textContent,/^Bình/);assert.ok(m.find('watch-metrics')&&m.find('watch-items'));assert.deepEqual(m.errors,[]);});
});
test('on a tall screen one tab opens the faction cards, and finding a leader closes them',async t=>{
  const old=globalThis.window;globalThis.window={innerWidth:390,innerHeight:844,addEventListener(){},removeEventListener(){}};t.after(()=>{globalThis.window=old;});
  const m=show(t,play(true,acting));await m.view.refresh();const panel=m.cls('gh-drawer-panel')[0];assert.equal(panel.hidden,true);assert.equal(all(panel,n=>hasClass(n,'gh-mate')).length,1);
  await m.press('stage-mates');assert.equal(panel.hidden,false);assert.equal(m.find('stage-mates').attributes['aria-expanded'],'true');
  await m.press(m.cls('gh-mate-find')[0].dataset.action);assert.equal(panel.hidden,true);assert.equal(m.cls('gh-watch')[0].hidden,false);assert.deepEqual(m.errors,[]);
});
test('a change of a number says where it happened, which number and by how much',()=>{
  const said=(kind,payload)=>dotwEventChanges({kind,payload});
  assert.deepEqual(said('RESOURCE_CHANGED',{actorId:'a',resourceId:'damage',before:1,after:2}),[{actorId:'a',resource:'hp',amount:-1}]);
  assert.deepEqual(said('RESOURCE_CHANGED',{actorId:'a',resourceId:'support',before:0,after:1}),[{actorId:'a',resource:'support',amount:1}]);
  assert.deepEqual(said('CELL_COUNTER_CHANGED',{tileId:'t',counterId:'pollution',before:3,after:0}),[{tileId:'t',resource:'pollution',amount:-3}]);
  assert.deepEqual(said('CELL_COUNTER_CHANGED',{tileId:'t',counterId:'mech',before:1,after:2}),[{tileId:'t',resource:'mech',amount:1}]);
  assert.deepEqual(said('PIECE_PLACED',{definitionId:'camp',pieceId:'p',ownerId:'a',tileId:'t'}),[{actorId:'a',pieceId:'p',amount:1}]);
  assert.deepEqual(said('EDGE_MARKER_CHANGED',{marker:{assetId:'breach-gold'}}),[{color:'gold',resource:'breach',amount:1}]);
  for(const [kind,payload] of [['EDGE_MARKER_CHANGED',{marker:{assetId:'wall'},repaired:true}],['RESOURCE_CHANGED',{actorId:'a',resourceId:'ap',before:2,after:2}],['PIECE_MOVED',{pieceId:'p'}]])assert.deepEqual(said(kind,payload),[]);
});
test('a solo game shows both factions while a card is chosen, and the card names the leader to look at',async t=>{
  const e=play(true,choosing),m=show(t,e);await m.view.refresh();assert.equal(m.cls('gh-mate').length,2);
  const card=all(m.root,n=>/^pick-(?!deck)/.test(n.dataset.action??'')&&!n.disabled)[0];await m.press(card.dataset.action);assert.ok(m.cls('gh-mark-tile').length>0);assert.equal(m.cls('gh-seen').length,1);assert.deepEqual(m.errors,[]);
});
test('the bottom bar shows the action points that are really left, after the turn as well as during it',()=>{
  for(const solo of [false,true]){
    const e=play(solo,acting),s=e.view('a').state,who=s.world.phase.active,ap=s.world.extra.publicResources[who].ap;
    assert.equal(describe(s,solo?who:'a').points[who].left,ap);
    // Everything spent, and the turn has passed on: the points are not full again.
    for(const phase of [{active:null,phaseId:'auto',completed:[who]},{active:null,phaseId:'collect',completed:[]}]){
      const later=structuredClone(s);later.world.extra.publicResources[who].ap=0;if(later.world.resources)later.world.resources.ap=0;Object.assign(later.world.phase,phase);
      assert.equal(describe(later,solo?who:'a').points[who].left,0,phase.phaseId);
    }
  }
});
test('the cards that turn over show the points printed on them, not the ones of a turn that has not begun',async t=>{
  const collecting=s=>s.world.phase?.phaseId==='collect'&&!s.world.extra.dotwSetupPlacement,e=play(false,collecting);let empty=false;
  const table={dispatch:(a,c)=>e.dispatch(a,c),view:a=>{const v=e.view(a);if(!empty)return v;const w=structuredClone(v);for(const r of Object.values(w.state.world.extra.publicResources))r.ap=0;return w;}},m=show(t,table);await m.view.refresh();
  for(const a of ['a','b']){const o=e.view(a).state.legalActions.find(x=>x.kind==='SELECT_CARD');assert.equal(e.dispatch(a,{actorId:a,commandId:'flip-'+a,expectedRevision:e.view(a).revision,kind:'SELECT_CARD',payload:{targetId:o.targets[0].id}}).status,'committed');}
  empty=true;await m.view.refresh();
  const printed=describeDotw(e.view('a').state,'a').roster.map(r=>r.revealedCard.cardFace.ap+' điểm'),cards=m.cls('gh-flip-card');assert.equal(cards.length,2);cards.forEach((c,i)=>assert.match(c.textContent,new RegExp(printed[i])));assert.ok(printed.every(x=>!x.startsWith('0 ')));assert.deepEqual(m.errors,[]);
});
test('a solo game counts turns from the first screen on, never rounds',async t=>{
  // While the setup plays back there is no round in the state yet.
  const e=play(true,s=>!!s.world.extra.dotwSetupPlacement),m=show(t,{dispatch:(a,c)=>e.dispatch(a,c),view:a=>{const v=structuredClone(e.view(a));v.state.world.phase.round=0;return v;}});await m.view.refresh();assert.match(m.root.textContent,/Lượt 1/);assert.doesNotMatch(m.root.textContent,/Vòng 1/);
});
test('the side columns never grow a scroll bar for a long name',async()=>{
  const css=await readFile(new URL('style.css',base),'utf8');
  assert.match(/\.gh-stage-counters\{([^}]*)\}/.exec(css)[1],/grid-template-columns:minmax\(0,1fr\)/);assert.match(/\.gh-counter-name\{([^}]*)\}/.exec(css)[1],/white-space:normal/);
  assert.match(/\.gh-stage-side\{([^}]*)\}/.exec(css)[1],/scrollbar-width:none/);assert.match(css,/\.gh-mate \.gh-fighter>span:first-child\{min-width:0;overflow:hidden;text-overflow:ellipsis\}/);
});
test('a solo hand of six cards or more stands in rows, so that no card gets too narrow for its name',async t=>{
  const e=play(true,s=>s.world.phase?.phaseId==='collect'&&!s.world.extra.dotwSetupPlacement);let count=5,turn=100;
  const m=show(t,{dispatch:(a,c)=>e.dispatch(a,c),view:a=>{const v=structuredClone(e.view(a)),of=i=>v.state.world.cards['p'+i+'-hand'].cards,first=[1,2].map(of).find(z=>z?.length);v.revision=turn;
    for(let n=0;of(1).length+of(2).length<count;n++)first.push({...structuredClone(first[0]),id:first[0].id+'-more-'+n});return v;}});
  for(const [size,columns] of [[5,undefined],[6,'3'],[8,'4'],[12,'5']]){
    count=size;turn++;await m.view.refresh();const row=m.cls('gh-hand-row')[0],shown=m.cls('gh-pick').length;assert.ok(shown>=size&&shown<=size+1,size+' cards, '+shown+' shown');if(shown===size)assert.equal(row.style.values['--gh-hand-columns'],columns,String(size));assert.equal('many' in row.dataset,shown>5);
  }
  assert.deepEqual(m.errors,[]);
  const css=await readFile(new URL('style.css',base),'utf8');assert.match(css,/\.gh-hand-row\[data-many\]\{grid-auto-flow:row;grid-template-columns:repeat\(var\(--gh-hand-columns\)/);assert.match(css,/\.gh-stage-short \.gh-hand-row\[data-many\]\{grid-auto-flow:column[^}]*overflow-x:auto/);
});
test('pollution stops at the inner side of the white line between tiles, so the line is as wide as on a clean tile',async()=>{
  const css=await readFile(new URL('style.css',base),'utf8'),points=text=>[...text.matchAll(/([\d.]+)% ([\d.]+)%/g)].map(m=>[+m[1],+m[2]]);
  const mud=points(/\.gh-cell-fill \.gh-cell-token\{[^}]*clip-path:polygon\(([^)]*)\)/.exec(css)[1]);
  // The groove is drawn on a box 5% larger on every side; its inner hexagon follows the outer square.
  const groove=points(/\.gh-hex-cell::after\{[^}]*inset:-5%[^}]*clip-path:polygon\(evenodd,([^)]*)\)/.exec(css)[1]).slice(-7,-1).map(p=>p.map(v=>v*1.1-5));
  assert.equal(mud.length,6);for(const [x,y] of groove)assert.ok(mud.some(([a,b])=>Math.abs(a-x)<.02&&Math.abs(b-y)<.02),`${x} ${y}`);
});
test('a leader drawn on a tile is a round token with a white ring around a rim in the colour of its faction, on the board and in the guide',async()=>{
  const css=await readFile(new URL('style.css',base),'utf8'),board=/\.gh-cell-organizers \.gh-piece\.gh-art-only\{([^}]*)\}/.exec(css)[1],guide=/:is\(\.gh-screen-part,\.gh-screen-legend-art\)\[data-asset\^=portrait-\]\{([^}]*)\}/.exec(css)[1];
  for(const rule of [board,guide])for(const part of [/border-radius:50%/,/var\(--piece-rim/,/background:#faf4e4/])assert.match(rule,part);
  assert.match(board,/box-shadow:0 0 0 var\(--ring\) #fff/);assert.match(css,/\.gh-screen-part\[data-asset\^=portrait-\]\{[^}]*box-shadow:0 0 0 1px #fff/);assert.match(css,/@keyframes dotw-leader-ready\{0%,100%\{box-shadow:0 0 0 var\(--ring,0px\) #fff/);
  for(const [color,ids] of Object.entries({orange:['boar','squirrel'],purple:['bear','lizard'],gold:['fox','owl'],blue:['egret','turtle']})){
    const rim=new RegExp(`\\.gh-cell-organizers \\[data-faction-color=${color}\\]\\{--piece-rim:(#\\w+)`).exec(css)[1];
    assert.ok(css.includes(`:is(${ids.map(id=>`[data-asset=portrait-${id}]`).join()}){--piece-rim:${rim}}`),color);
  }
});
test('on a low upright phone the back button ends above the portrait, also beside a prompt of one line',async()=>{
  const css=await readFile(new URL('style.css',base),'utf8'),n=(re)=>Number(re.exec(css)[1]);
  const pad=n(/\.gh-stage-short \.gh-dock\{gap:\d+px \d+px;padding:(\d+)px/),gap=n(/\.gh-stage-short \.gh-dock\{gap:(\d+)px/),say=n(/\.gh-stage-tall\.gh-stage-short \.gh-dock:has\(\[data-action=undo\]:not\(\.gh-undo-named\)\) \.gh-dock-say\{min-height:(\d+)px\}/);
  const [,top,height]=/\.gh-stage-tall\.gh-stage-short \.gh-guide-commit \.gh-button\[data-action=undo\]:not\(\.gh-undo-named\)\{top:(\d+)px;height:(\d+)px!important\}/.exec(css).map(Number),ring=3;
  assert.ok(top+height<=pad+say+gap-ring,`${top+height} ${pad+say+gap-ring}`);
});
test('on a low upright phone a long prompt or a full hand keeps the button on the screen',async()=>{
  const css=await readFile(new URL('style.css',base),'utf8'),low='.gh-stage-tall.gh-stage-short ';
  assert.ok(css.includes(low+'.gh-dock:has(.gh-dock-mid :is(.gh-open-choice,[data-action=open-ending])){grid-template-areas:"s s" "m a" "m e" "i i"}'));
  assert.ok(css.includes(low+'.gh-pick .gh-fighter{flex-wrap:nowrap;gap:2px}'));
});
