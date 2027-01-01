import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {dotwRelease} from '../packages/games/dotw/company-release.node.js';
import {describeDotw} from '../src/games/dotw/0.1.0/entry.js';
import {dotwHistory} from '../src/games/dotw/0.1.0/history.js';
import {createDotwViewBindings} from '../src/games/dotw/0.1.0/view-bindings.js';
import {scene} from './critter-moon-scene.mjs';
const base=new URL('../src/games/dotw/0.1.0/',import.meta.url),read=async f=>JSON.parse(await readFile(new URL(f,base),'utf8')),bindings=createDotwViewBindings(await read('asset-pack.json'),base,describeDotw,await read('card-art-pack.json'),(await read('rule-concepts.json')).cards);
const words=runs=>typeof runs==='string'?runs:(runs??[]).map(r=>r.text).join(''),view=(s,a='a')=>bindings.describe(s.state(a),a),me=v=>v.roster.find(r=>r.id==='a');
const lines=s=>{const st=s.state();return dotwHistory(s.e.history('a').map(e=>({...e,revision:e.revision??0})),st,{roster:view(s).roster}).entries;};

test('Strange Reflection in the view: how to answer, the borrowed face, and who it came from',()=>{
  const s=scene('strange-reflection',()=>{},{n:3,other:'high-ground',skip:false});let v=view(s);
  assert.deepEqual(v.decision.options.map(o=>o.label),['Mượn kỹ năng','Dùng 4 điểm hành động của lá này']);const plain=me(v).revealedCard;assert.equal(plain.cardFace.borrowed,undefined);
  s.send('a','USE_REVEAL');v=view(s);assert.equal(v.choiceInfo.title,'Chọn kỹ năng để mượn');assert.match(v.choiceInfo.options.b.note,/Kỹ năng duy trì\. Khi ở ô Núi/);s.answer('b');v=view(s);
  const card=me(v).revealedCard,f=card.cardFace;assert.equal(f.abilityLabel,'Chiếm điểm cao');assert.equal(card.shortLabel,'Chiếm điểm cao');assert.equal(f.abilityType,'ongoing');assert.equal(f.ap,3);assert.match(f.borrowed.from,/\(.+\)$/);assert.equal(f.borrowed.own.abilityLabel,'Ảnh phản chiếu lạ');
  assert.equal(card.habitatAssetId,plain.habitatAssetId);assert.equal(card.assetId,plain.assetId);assert.equal(me(v).library.tabs[0].cards[0].cardFace.borrowed.from,f.borrowed.from);assert.equal(me(view(s,'b')).revealedCard.cardFace.abilityLabel,'Chiếm điểm cao');
  if(s.state().canUndo)assert.match(v.undoLabel,/mượn Chiếm điểm cao$|lựa chọn của bạn$/);assert.ok(lines(s).some(x=>/mượn kỹ năng Chiếm điểm cao của/.test(x.text)));
  // The replay reaches the same face from events alone.
  const start=structuredClone(s.state());start.world.extra.dotwReflection=null;const event=s.e.history('a').find(x=>x.kind==='DOTW_ABILITY_BORROWED'),shown=bindings.sessionOptions.reducePresentation(start,event,s.state());assert.equal(bindings.describe(shown,'a').roster.find(r=>r.id==='a').revealedCard.cardFace.borrowed.from,f.borrowed.from);
});
test('ongoing uses appear in the menu only with their ability, also when it is borrowed',()=>{
  const kinds=v=>[...v.actionMenu.actions,...v.actionMenu.items.flatMap(i=>i.uses)].map(u=>u.kind);
  for(const [id,want] of [['high-ground',['DESTROY_MECH_NEAR','USE_ROCKETS_DESTROY_NEAR']],['remote-assembly',['BUILD_CAMP_NEAR']],['meal-delivery',['USE_BREAD_REGROUP']],['rocket-ride',['USE_ROCKETS_RIDE']]]){const all=['DESTROY_MECH_NEAR','USE_ROCKETS_DESTROY_NEAR','BUILD_CAMP_NEAR','USE_BREAD_REGROUP','USE_ROCKETS_RIDE'];assert.deepEqual(kinds(view(scene(id))).filter(k=>all.includes(k)).sort(),[...want].sort(),id);}
  const s=scene('strange-reflection',()=>{},{other:'high-ground'});s.send('a','USE_REVEAL');assert.ok(kinds(view(s)).includes('DESTROY_MECH_NEAR'));
});
test('Flickering Shadow in the view: both answers say what they do, and the first roll is not called damage taken',()=>{
  const s=scene('flickering-shadow',({go,free,put})=>{const t=free('DB');go('a',t);put('mech',t,1);put('pollution',t,1);},{face:[5,0]});s.send('a','CLEAR_POLLUTION');const v=view(s);
  assert.equal(v.choiceInfo.title,'Tung lại xúc xắc sát thương?');assert.match(v.choiceInfo.options.reroll.note,/không quay lại/);assert.equal(bindings.eventLabel(s.e.history('a').findLast(x=>x.kind==='RANDOM_RESOLVED')),'Xúc xắc sát thương: kết quả 2 sát thương, có thể tung lại');
});
test('critters in the view: token on every faction card, guide in the reveal, menu in the turn, undo text and history',()=>{
  const s=scene('mystic-mending',({set,put,tiles})=>{set('a','critter',1);set('a','damage',1);put('pollution',tiles[4],1);});let v=view(s);
  {const {note,conceptId,...item}=me(v).items.at(-1);assert.deepEqual(item,{id:'critter',assetId:'critter-dragonfly',label:'Linh trùng Chuồn chuồn',available:true});assert.equal(conceptId,'LINH_TRUNG');assert.match(note.map(r=>r.text).join(''),/^Dời toàn bộ ô nhiễm .* xây trại\.$/);}assert.equal(v.roster[1].items.at(-1).available,false);
  assert.deepEqual(v.decision.options.map(o=>o.kind),['USE_REVEAL','SKIP_REVEAL','USE_CRITTER']);s.send('a','SKIP_REVEAL');v=view(s);
  assert.equal(v.decision,null);assert.match(words(v.offerPrompt),/^Dùng Linh trùng Chuồn chuồn: .* Bỏ qua thì giữ lại cho lượt của mình\.$/);assert.equal(v.offerLabels.SKIP_REVEAL_ACTIONS,'Bỏ qua');assert.deepEqual(v.instantOffers,['SKIP_REVEAL_ACTIONS']);assert.equal(v.offerLabels.USE_CRITTER,'Dùng Linh trùng Chuồn chuồn');assert.match(view(s,'b').waiting,/^Chờ .+ dùng hoặc bỏ qua Linh trùng\.$/);
  s.send('a','USE_CRITTER');v=view(s);assert.deepEqual(v.choiceConcepts,['LINH_TRUNG']);assert.match(view(s,'b').waiting,/dùng Linh trùng Chuồn chuồn\.$/);assert.match(v.undoLabel,/bạn dùng Linh trùng Chuồn chuồn$/);assert.ok(!v.choiceNote);
  s.send('a','UNDO');s.send('a','SKIP_REVEAL_ACTIONS');v=view(s);assert.match(view(s,'b').undoLabel,/bỏ qua Linh trùng$/);assert.ok(lines(s).some(x=>/bỏ qua Linh trùng$/.test(x.text)));const extra=v.actionMenu.extras[0];assert.equal(extra.kind,'USE_CRITTER');s.send('a','USE_CRITTER');s.answer(s.ids()[0]);s.answer(s.ids()[0]);v=view(s);
  assert.match(words(v.actionMenu.extras[0].reason),/Xây một trại/);assert.equal(me(v).items.at(-1).available,false);const said=lines(s);assert.ok(said.some(x=>/dùng Linh trùng Chuồn chuồn$/.test(x.text)));assert.ok(said.some(x=>/dời 1 ô nhiễm đến ô/.test(x.text)),said.map(x=>x.text).join(' | '));assert.ok(!said.some(x=>/Lò nung phát tán/.test(x.text)));
  assert.equal(v.help.rules.groups.at(-1).title,'Critter Moon');
});
test('Ant in the view: who holds what, and an exchange in the history',()=>{
  const s=scene('break-bread',({set})=>{set('a','critter',1);set('b','item-maps',1);});if(s.offer('a','SKIP_REVEAL'))s.send('a','SKIP_REVEAL');s.send('a','USE_CRITTER');assert.equal(view(s).choiceInfo.options.b.note,'Đang có: Bản đồ');s.answer('b');assert.equal(view(s).choiceInfo.openLabel,'Chọn vật phẩm');s.answer('item-maps');s.answer('item-bread');
  const text=lines(s).map(x=>[x.text,...x.details].join(' ')).join(' | ').toLowerCase();assert.match(text,/đem đổi bản đồ/);assert.match(text,/đổi lấy bánh mì/);
});
test('the critter rule can be looked up from the faction choice on, and only in this edition',()=>{
  const groups=edition=>{const e=dotwRelease.createEngine({members:['a','b'].map(id=>({id,displayName:id})),settings:{hardMachineCards:0},edition,randomIndex:({upperBound})=>upperBound-1});return describeDotw(e.view('a').state,'a').help.rules.groups.map(g=>g.title);};
  assert.ok(groups('critter-moon').includes('Critter Moon'));assert.ok(!groups('standard').includes('Critter Moon'));
});
