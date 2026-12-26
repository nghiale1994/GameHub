import test from 'node:test';
import assert from 'node:assert/strict';
import {companyRosterData} from '../packages/games/dotw/company-roster.js';
import {companyRing} from '../packages/games/dotw/company-board-setup.js';
import {dotwHistory} from '../src/games/dotw/0.1.0/history.js';
import {dotwRelease} from '../packages/games/dotw/company-release.node.js';
import {scene} from './critter-moon-scene.mjs';

const data=companyRosterData('critter-moon');
const extra=s=>s.state().world.extra.dotwCompanyBoard;
function nothing(id,arrange){const s=scene(id,arrange);assert.equal(s.asked,false,id);assert.equal(s.skipped().length,1,id);assert.equal(s.skipped()[0].payload.label,s.card.abilityLabel);assert.match(s.skipped()[0].payload.reason,/^(không|thủ lĩnh không).+\.$/);assert.equal(s.own().ap,s.card.ap);}
function used(id,arrange,opts){const s=scene(id,arrange,opts);assert.equal(s.asked,true,id);s.send('a','USE_REVEAL');return s;}

test('Chia bánh, Hội pháo hoa: every player gains the item',()=>{
  for(const [id,item] of [['break-bread','item-bread'],['fireworks-festival','item-rockets']]){const s=used(id,()=>{},{n:3});for(const a of s.actors)assert.equal(s.own(a)[item],1);}
});
test('Hội mùa gặt: every player draws one Defender and the step cannot be taken back',()=>{
  const s=scene('harvest-festival',()=>{},{n:3});assert.equal(s.offer('a','USE_REVEAL').undo,'lock');s.send('a','USE_REVEAL');
  s.actors.forEach((a,i)=>assert.equal(s.state().world.cards['p'+(i+1)+'-hand'].count??s.state(a).world.cards['p'+(i+1)+'-hand'].cards.length,3));assert.equal(s.state().canUndo,false);
});
test('Phép chữa lành: heals 1 for any wounded player, only wounded players are offered',()=>{
  nothing('mystic-mending');
  const s=used('mystic-mending',({set})=>{set('b','damage',2);set('c','damage',1);},{n:3});assert.deepEqual(s.ids(),['b','c']);s.answer('b');assert.equal(s.own('b').damage,1);assert.equal(s.own('c').damage,1);assert.equal(s.own('b').support,0);
});
test('Nấm du mộng: moves one tile, through walls, never into the Core; the step can be taken back',()=>{
  const s=used('mushroom-trip',({tiles,near,go})=>{const t=tiles.find(t=>companyRing(t)===1);go('a',t);return {near:near(t)};});
  assert.deepEqual(s.ids().sort(),[...s.scenery.near].sort());assert.equal(s.ids().includes('core'),false);const from=s.at('a');s.answer(s.scenery.near[0]);assert.equal(s.at('a'),s.scenery.near[0]);
  s.send('a','UNDO');if(s.state().pendingChoice)s.send('a','UNDO');assert.equal(s.at('a'),from);assert.ok(s.offer('a','USE_REVEAL'));
});
test('Ẩn cư: only tiles without Mech, pollution, player, camp or factory',()=>{
  const block=keep=>({tiles,put,s,go,camp})=>{go('a',camp('a').tileId);const open=tiles.filter(t=>!s.board.pieces.some(p=>p.tileId===t));open.forEach((t,i)=>{if(i>=keep)put(i%2?'mech':'pollution',t,1);});return {open:open.slice(0,keep)};};
  const s=used('solitude',block(2));assert.deepEqual(s.ids().sort(),[...s.scenery.open].sort());s.answer(s.scenery.open[0]);assert.equal(s.at('a'),s.scenery.open[0]);
});
test('Mưa gỉ sét: destroys any one Mech, gains support, adds one pollution to the toxic track',()=>{
  nothing('rain-of-rust');
  const s=used('rain-of-rust',({tiles,put,s})=>{put('mech',tiles[5],2);put('mech',tiles[9],1);s.extra.dotwCompanyBoard.toxicTrack=2;return {t:tiles[5],all:[tiles[5],tiles[9]]};});
  assert.deepEqual(s.ids(),s.scenery.all);s.answer(s.scenery.t);assert.equal(s.tile(s.scenery.t).mech,1);assert.equal(s.own().support,1);assert.equal(extra(s).toxicTrack,3);
});
test('Mưa gỉ sét: the sixth pollution starts the toxic disaster at once, and an empty supply loses the game',()=>{
  const s=used('rain-of-rust',({tiles,put,s})=>{put('mech',tiles[5],1);put('mech',tiles[9],1);s.extra.dotwCompanyBoard.toxicTrack=5;return {t:tiles[5]};});s.answer(s.scenery.t);
  assert.ok(s.e.history('a').some(x=>x.kind==='DOTW_TOXIC_TRIGGERED'));assert.equal(extra(s).toxicTrack,0);assert.equal(s.state().world.board.tiles.reduce((n,t)=>n+t.counters.pollution,0),6);assert.equal(s.state().terminal,false);
  const lines=dotwHistory(s.e.history('a'),s.state(),{roster:s.actors.map(id=>({id,name:id}))}).entries.map(x=>x.text);assert.ok(lines.includes('Lò nung phát tán 6 ô nhiễm'),lines.join('|'));
  const lost=used('rain-of-rust',({tiles,put,s})=>{put('mech',tiles[0],2);put('mech',tiles[1],1);tiles.slice(0,10).forEach(t=>put('pollution',t,3));s.extra.dotwCompanyBoard.toxicTrack=0;return {t:tiles[0]};});
  lost.answer(lost.scenery.t);assert.equal(lost.state().terminal,true);assert.equal(lost.state().world.phase.outcome,'supply-shortage');
});
test('Bảo vệ công xã: a Mech at the camp of any player',()=>{
  nothing('defend-the-commune',({put,free})=>{put('mech',free('R'),1);});
  const s=used('defend-the-commune',({put,camp,free})=>{put('mech',free('R'),1);put('mech',camp('a').tileId,1);put('mech',camp('b').tileId,1);return {b:camp('b').tileId,all:[camp('a').tileId,camp('b').tileId]};});
  assert.deepEqual(s.ids().sort(),[...s.scenery.all].sort());s.answer(s.scenery.b);assert.equal(s.tile(s.scenery.b).mech,0);assert.equal(s.own().support,1);
});
test('Đốt có kiểm soát, Luân canh: clear all pollution of one tile of their terrain, for one support',()=>{
  for(const [id,yes,no] of [['controlled-burn','R','DB'],['crop-rotation','DB','R']]){
    nothing(id,({put,free})=>{put('pollution',free(no),2);});
    const s=used(id,({put,tiles,s,free})=>{const two=tiles.filter(t=>s.board.cells[t].terrainId===yes).slice(0,2);put('pollution',two[0],3);put('pollution',two[1],1);put('pollution',free(no),2);return {two};});
    assert.deepEqual(s.ids(),s.scenery.two);s.answer(s.scenery.two[0]);assert.equal(s.tile(s.scenery.two[0]).pollution,0);assert.equal(s.tile(s.scenery.two[1]).pollution,1);assert.equal(s.own().support,1);
  }
});
test('Thu nhặt: the item belongs to the terrain under the leader',()=>{
  for(const f of data.factions){const s=used('gather',({go,free})=>{go('a',free(f.terrain));});assert.equal(s.own()[f.item],1);assert.equal(['item-maps','item-rockets','item-bread','item-potions'].reduce((n,i)=>n+s.own()[i],0),1);}
  nothing('gather',({go,free,set})=>{go('a',free('N'));set('a','item-rockets',1);});
});
test('Bạn của cây: only in a Forest, support and one life',()=>{
  nothing('tree-friends',({go,free,set})=>{go('a',free('N'));set('a','damage',2);});nothing('tree-friends',({go,free,set})=>{go('a',free('R'));set('a','support',2);});
  const s=used('tree-friends',({go,free,set})=>{go('a',free('R'));set('a','damage',2);});assert.equal(s.own().support,1);assert.equal(s.own().damage,1);
  const full=used('tree-friends',({go,free,set})=>{go('a',free('R'));set('a','damage',1);set('a','support',2);});assert.equal(full.own().damage,0);assert.equal(full.own().support,2);
});
test('Tin từ phương xa: only at the rim, support and any one item',()=>{
  nothing('tidings-from-afar',({go,tiles})=>{go('a',tiles.find(t=>companyRing(t)===2));});
  const s=used('tidings-from-afar',({go,tiles})=>{go('a',tiles.find(t=>companyRing(t)===3));});assert.equal(s.ids().length,4);s.answer('item-rockets');assert.equal(s.own().support,1);assert.equal(s.own()['item-rockets'],1);
});
test('Quà ngọt: exactly two of the three gifts',()=>{
  for(const [id,support,bread,cards] of [['draw-support',1,0,3],['draw-bread',0,1,3],['support-bread',1,1,2]]){const s=used('sweet-treats');assert.deepEqual(s.ids(),['draw-support','draw-bread','support-bread']);s.answer(id);assert.deepEqual([s.own().support,s.own()['item-bread'],s.state().world.cards['p1-hand'].cards.length],[support,bread,cards],id);}
});
test('Nghiên cứu sửa chữa: takes a hole off any wall, the marker goes back to its faction, one support',()=>{
  nothing('repair-study');
  const s=used('repair-study',({s,walls})=>{s.edgeMarkers=s.edgeMarkers.map(m=>m.id===walls[0].id||m.id===walls[1].id?{...m,data:{...m.data,breachedBy:'b'}}:m);return {id:walls[0].id,all:[walls[0].id,walls[1].id]};});
  assert.deepEqual(s.ids().sort(),[...s.scenery.all].sort());assert.equal(s.state().world.extra.breaches.b,2);s.answer(s.scenery.id);assert.equal(s.state().world.extra.breaches.b,1);assert.equal(s.own().support,1);
  const lines=dotwHistory(s.e.history('a'),s.state(),{roster:s.actors.map(id=>({id,name:id}))}).entries.flatMap(x=>[x.text,...x.details]);assert.ok(lines.some(x=>/gỡ dấu đục lỗ khỏi tường/i.test(x)));assert.ok(!lines.some(x=>/: đục lỗ tường/.test(x)));
});
test('Tán rừng che chở: no ranged roll in a Forest; melee and other terrain still roll',()=>{
  const at=(terrain,here)=>scene('canopy-cover',({go,free,near,put,tiles,set})=>{const t=free(terrain);go('a',t);put('mech',here?t:near(t).find(x=>tiles.includes(x)),1);put('pollution',t,1);},{face:1});
  for(const [terrain,here,roll] of [['R',false,false],['R',true,true],['DB',false,true]]){const s=at(terrain,here);assert.equal(s.asked,false);assert.equal(s.skipped().length,0);const o=s.offer('a','CLEAR_POLLUTION');assert.equal(o.randomness==='roll',roll,terrain+here);assert.equal(s.state().world.extra.dotwActionRisk.roll,roll);if(!roll)assert.match(o.description,/Tán rừng che chở/);s.send('a','CLEAR_POLLUTION');assert.equal(s.e.history('a').some(x=>x.kind==='RANDOM_RESOLVED'),roll);}
});
test('Thu gom phế liệu: two support for each destroyed Mech, by action or Rockets, up to the cap',()=>{
  const lay=({go,free,put,set})=>{const t=free('N');go('a',t);put('mech',t,2);set('a','item-rockets',1);};
  for(const kind of ['DESTROY_MECH','USE_ROCKETS_DESTROY']){const s=scene('scrap-salvager',lay);s.send('a',kind);assert.equal(s.own().support,2,kind);}
  const s=scene('scrap-salvager',x=>{lay(x);x.set('a','support',1);});s.send('a','DESTROY_MECH');assert.equal(s.own().support,2);
  const clear=scene('scrap-salvager',({go,free,put})=>{const t=free('N');go('a',t);put('pollution',t,1);});clear.send('a','CLEAR_POLLUTION');assert.equal(clear.own().support,1);
});
test('Muôn hoa nở: clears where a move ends, for one support, and leaves the tiles it passed',()=>{
  const s=scene('botanical-bloom',({go,free,put,tiles})=>{go('a',free('DB'));tiles.forEach(t=>{if(companyRing(t)<3)put('pollution',t,1);});});
  const from=s.at('a'),to=s.offer('a','MOVE').targets.find(t=>s.tile(t.id).pollution===1);assert.ok(to);s.send('a','MOVE',{targetId:to.id});assert.equal(s.tile(to.id).pollution,0);assert.equal(s.own().support,1);if(companyRing(from)<3)assert.equal(s.tile(from).pollution,1);
  s.send('a','UNDO');assert.equal(s.tile(to.id).pollution,1);assert.equal(s.own().support,0);
});
test('standard Né tránh and Trạm cứu thương: the public damage forecast agrees with the roll',()=>{
  const at=(id,here)=>scene(id,({go,free,near,put,tiles})=>{const t=free('DB');go('a',t);put('mech',here?t:near(t).find(x=>tiles.includes(x)),1);put('pollution',t,1);});
  const dodge=at('evasion',false);assert.equal(dodge.offer('a','CLEAR_POLLUTION').randomness,'none');assert.deepEqual([dodge.state().world.extra.dotwActionRisk.roll,dodge.state().world.extra.dotwActionRisk.max],[false,0]);
  assert.equal(at('field-hospital',true).state().world.extra.dotwActionRisk.max,1);
});
const N='N',targets=(s,kind,a='a')=>s.offer(a,kind)?.targets.map(t=>t.id).sort()??null;
test('Giao cơm: Bread regroups to a camp of any player',()=>{
  const s=scene('meal-delivery',({set,go,free,camp})=>{go('a',free('DL'));set('a','item-bread',1);return {b:camp('b').tileId,all:[camp('a').tileId,camp('b').tileId].sort()};});
  assert.deepEqual(targets(s,'USE_BREAD_REGROUP'),s.scenery.all);s.send('a','USE_BREAD_REGROUP',{targetId:s.scenery.b});assert.equal(s.at('a'),s.scenery.b);assert.equal(s.own()['item-bread'],0);assert.equal(s.own().ap,s.card.ap);
  s.send('a','UNDO');assert.equal(s.own()['item-bread'],1);assert.ok(s.offer('a','USE_BREAD'));
  assert.equal(targets(scene('meal-delivery'),'USE_BREAD_REGROUP'),null);assert.equal(targets(scene('rocket-ride',({set})=>set('a','item-bread',1)),'USE_BREAD_REGROUP'),null);
});
test('Cưỡi tên lửa: Rockets carry the leader anywhere but the Core, then one direct damage',()=>{
  const s=scene('rocket-ride',({set,tiles,put})=>{set('a','item-rockets',1);put('mech',tiles[20],1);return {to:tiles[20],n:tiles.length};});
  assert.equal(targets(s,'USE_ROCKETS_RIDE').length,s.scenery.n-1);assert.ok(!targets(s,'USE_ROCKETS_RIDE').includes('core'));s.send('a','USE_ROCKETS_RIDE',{targetId:s.scenery.to});
  assert.equal(s.at('a'),s.scenery.to);assert.equal(s.own().damage,1);assert.equal(s.own()['item-rockets'],0);assert.ok(!s.e.history('a').some(x=>x.kind==='RANDOM_RESOLVED'));
  const down=scene('rocket-ride',({set,tiles})=>{set('a','item-rockets',1);set('a','damage',3);return {to:tiles[20]};});down.send('a','USE_ROCKETS_RIDE',{targetId:down.scenery.to});assert.equal(down.own().damage,0);assert.equal(down.state().world.cards['shared-burial'].cards.length,1);
});
test('Chiếm điểm cao: from a Mountain, a Mech on an adjacent tile by action point or Rockets',()=>{
  const lay=terrain=>({set,go,free,near,put})=>{const t=free(terrain),to=near(t)[0];go('a',t);put('mech',to,2);set('a','item-rockets',1);return {to};};
  const s=scene('high-ground',lay(N));assert.deepEqual(targets(s,'DESTROY_MECH_NEAR'),[s.scenery.to]);assert.equal(s.offer('a','DESTROY_MECH_NEAR').randomness,'roll');s.send('a','DESTROY_MECH_NEAR',{targetId:s.scenery.to});
  assert.equal(s.tile(s.scenery.to).mech,1);assert.equal(s.own().support,1);assert.equal(s.own().ap,s.card.ap-1);s.send('a','USE_ROCKETS_DESTROY_NEAR',{targetId:s.scenery.to});assert.equal(s.tile(s.scenery.to).mech,0);assert.equal(s.own().ap,s.card.ap-1);
  for(const k of ['DESTROY_MECH_NEAR','USE_ROCKETS_DESTROY_NEAR'])assert.equal(targets(scene('high-ground',lay('R')),k),null);
});
test('Lắp ráp từ xa: a camp on an adjacent Mountain, with the usual support and draw',()=>{
  const lay=support=>({set,go,free,near,s,tiles})=>{const camps=s.board.pieces.map(p=>p.tileId),to=tiles.find(t=>s.board.cells[t].terrainId===N&&!camps.includes(t)&&near(t).some(x=>!camps.includes(x)&&s.board.cells[x].terrainId!==N)),from=near(to).find(x=>!camps.includes(x)&&s.board.cells[x].terrainId!==N);go('a',from);set('a','support',support);return {to,from};};
  const s=scene('remote-assembly',lay(2));assert.ok(!s.offer('a','BUILD_CAMP'));assert.ok(targets(s,'BUILD_CAMP_NEAR').includes(s.scenery.to));s.send('a','BUILD_CAMP_NEAR',{targetId:s.scenery.to});
  assert.ok(s.state().world.board.pieces.some(p=>p.definitionId==='camp'&&p.ownerId==='a'&&p.tileId===s.scenery.to));assert.equal(s.at('a'),s.scenery.from);assert.equal(s.own().support,0);assert.equal(s.own().critter,1);assert.equal(s.state().world.cards['p1-hand'].cards.length,4);
  assert.equal(targets(scene('remote-assembly',lay(1)),'BUILD_CAMP_NEAR'),null);
});
const hit=({go,free,put})=>{const t=free('DB');go('a',t);put('mech',t,1);put('pollution',t,1);};
test('Bóng lửa chập chờn: a damaging roll may be rolled again once; the new roll is final',()=>{
  const s=scene('flickering-shadow',hit,{face:[5,0]});s.send('a','CLEAR_POLLUTION');assert.deepEqual(s.ids(),['reroll','keep']);assert.match(s.state().pendingChoice.options[1].label,/nhận 2 sát thương/);assert.equal(s.own().damage,0);
  s.answer('reroll');assert.equal(s.own().damage,0);assert.equal(s.own().support,1);assert.equal(s.state().pendingChoice,null);assert.equal(s.state().canUndo,false);assert.equal(s.e.history('a').filter(x=>x.kind==='RANDOM_RESOLVED').length,2);
  const worse=scene('flickering-shadow',hit,{face:[1,5]});worse.send('a','CLEAR_POLLUTION');worse.answer('reroll');assert.equal(worse.own().damage,2);assert.equal(worse.state().pendingChoice,null);
  const keep=scene('flickering-shadow',hit,{face:[1,0]});keep.send('a','CLEAR_POLLUTION');keep.answer('keep');assert.equal(keep.own().damage,1);assert.equal(keep.state().canUndo,true);
  const blank=scene('flickering-shadow',hit,{face:0});blank.send('a','CLEAR_POLLUTION');assert.equal(blank.state().pendingChoice,null);assert.equal(blank.own().damage,0);
});
test('Bóng lửa chập chờn: stepping back before the answer and rolling again shows the same face',()=>{
  const s=scene('flickering-shadow',hit,{face:[5,1]});s.send('a','CLEAR_POLLUTION');s.send('a','UNDO');assert.equal(s.own().ap,s.card.ap);s.send('a','CLEAR_POLLUTION');assert.match(s.state().pendingChoice.options[1].label,/nhận 2 sát thương/);
});
const reflection=s=>s.state().world.extra.dotwReflection;
test('Ảnh phản chiếu lạ: an ongoing ability and its action points belong to the borrower for the round',()=>{
  const s=scene('strange-reflection',({set,go,free,near,put})=>{const t=free(N);go('a',t);put('mech',near(t)[0],1);return {to:near(t)[0]};},{other:'high-ground'});assert.equal(s.asked,true);assert.equal(s.own().ap,4);
  s.send('a','USE_REVEAL');assert.equal(reflection(s).definitionId,data.cards.find(c=>c.abilityId==='high-ground').id);assert.equal(s.own().ap,3);assert.equal(s.state().world.phase.phaseId,'act');
  assert.deepEqual(targets(s,'DESTROY_MECH_NEAR'),[s.scenery.to]);assert.equal(s.state().world.extra.dotwDigitalFlow.passives.filter(p=>p.actorId==='a').length,1);
  s.send('a','UNDO');assert.equal(reflection(s),null);assert.equal(s.own().ap,4);
  s.send('a','SKIP_REVEAL');assert.equal(reflection(s),null);assert.equal(s.own().ap,4);assert.equal(targets(s,'DESTROY_MECH_NEAR'),null);
});
test('Ảnh phản chiếu lạ: a borrowed reveal ability is asked once more, for the borrower',()=>{
  const s=scene('strange-reflection',({set})=>{set('a','damage',2);},{other:'sweet-treats',skip:false});s.send('b','USE_REVEAL');s.answer('draw-support');assert.ok(s.offer('a','USE_REVEAL'));
  s.send('a','USE_REVEAL');assert.equal(s.own().ap,2);assert.ok(s.offer('a','USE_REVEAL'),'the borrowed ability is still to be decided');s.send('a','USE_REVEAL');s.answer('support-bread');
  assert.deepEqual([s.own().support,s.own()['item-bread'],s.own('b').support],[1,1,1]);assert.equal(s.state().world.phase.phaseId,'act');
  const none=scene('strange-reflection',()=>{},{other:'crop-rotation'});none.send('a','USE_REVEAL');assert.equal(none.state().world.phase.phaseId,'act');assert.equal(none.skipped()[0].payload.abilityId,'crop-rotation');
});
test('Ảnh phản chiếu lạ: a mandatory ability hurts the borrower too; three players give a choice; the round ends it',()=>{
  const fire=scene('strange-reflection',()=>{},{other:'pyromancy'});const before=fire.own('b').damage;fire.send('a','USE_REVEAL');assert.equal(fire.own().damage,1);assert.equal(fire.own('b').damage,before);
  const s=scene('strange-reflection',()=>{},{n:4,other:'high-ground'});s.send('a','USE_REVEAL');assert.deepEqual(s.ids(),['b','c','d']);assert.match(s.state().pendingChoice.options[0].label,/Chiếm điểm cao · 3 điểm hành động/);s.answer('b');assert.ok(reflection(s));
  for(let i=0;i<60&&s.state().world.phase.round===1&&!s.state().terminal;i++){const c=s.state().pendingChoice;if(c)s.answer(s.state(c.ownerId).pendingChoice.options[0].id);else s.send(s.state().world.phase.active,'END_ACTIONS');}
  if(!s.state().terminal){assert.equal(s.state().world.phase.round,2);assert.equal(reflection(s),null);}
});
// Critter tokens. Player a holds the card of the faction whose critter is being used.
const token={coven:'mystic-mending',order:'solitude',council:'break-bread',sect:'fireworks-festival'};
function critter(faction,arrange,opts){const s=scene(token[faction],x=>{x.set('a','critter',1);return arrange(x);},opts);if(s.offer('a','SKIP_REVEAL'))s.send('a','SKIP_REVEAL');return s;}
test('Linh trùng: usable during the reveal, holds the phase open until its owner passes, and then the turns begin by themselves',()=>{
  const s=critter('sect',({put,tiles})=>{put('mech',tiles[4],1);});assert.equal(s.state().world.phase.phaseId,'reveal');assert.ok(s.offer('a','USE_CRITTER'));assert.ok(!s.offer('b','USE_CRITTER'));assert.ok(!s.offer('b','SKIP_REVEAL_ACTIONS'));assert.ok(!s.state().legalActions.some(x=>x.kind==='START_ACTIONS'));
  assert.equal(s.offer('a','SKIP_REVEAL_ACTIONS').undo,'allow');s.send('a','SKIP_REVEAL_ACTIONS');assert.equal(s.state().world.phase.phaseId,'act');assert.equal(s.own().critter,1);assert.ok(s.offer('a','USE_CRITTER'));assert.ok(!s.offer('a','SKIP_REVEAL_ACTIONS'));
  // The pass that begins the turns can still be taken back, by anyone at the table.
  assert.equal(s.state('b').canUndo,true);s.send('b','UNDO');assert.equal(s.state().world.phase.phaseId,'reveal');assert.ok(s.offer('a','USE_CRITTER'));assert.ok(s.offer('a','SKIP_REVEAL_ACTIONS'));
  const none=scene('mystic-mending');assert.equal(none.own().critter,0);assert.equal(none.state().world.phase.phaseId,'act');assert.ok(!none.offer('a','USE_CRITTER'));
});
test('Linh trùng: a player who is not first may use it in the reveal but not in another turn',()=>{
  const s=scene('mystic-mending',({set,put,tiles})=>{set('b','critter',1);put('mech',tiles[4],1);put('pollution',tiles[4],1);set('b','item-maps',1);});
  assert.equal(s.state().world.phase.phaseId,'reveal');assert.ok(s.offer('b','USE_CRITTER'));assert.ok(!s.offer('a','SKIP_REVEAL_ACTIONS'));s.send('b','SKIP_REVEAL_ACTIONS');assert.equal(s.state().world.phase.phaseId,'act');assert.ok(!s.offer('b','USE_CRITTER'));
});
test('Linh trùng: everyone decides alone and in any order; the turns wait for the last one, and a new round asks again',()=>{
  const s=scene('mystic-mending',({set,put,tiles})=>{for(const a of ['a','b','c'])set(a,'critter',1);put('mech',tiles[4],1);put('pollution',tiles[4],1);set('b','item-maps',1);},{n:3}),phase=()=>s.state().world.phase,passed=()=>s.state('c').world.extra.dotwDigitalFlow.passed;
  s.send('c','SKIP_REVEAL_ACTIONS');assert.equal(phase().phaseId,'reveal');assert.deepEqual(passed(),['c']);assert.ok(!s.offer('c','USE_CRITTER'));assert.ok(!s.offer('c','SKIP_REVEAL_ACTIONS'));
  s.send('a','SKIP_REVEAL_ACTIONS');assert.equal(phase().phaseId,'reveal');s.send('b','UNDO');assert.deepEqual(passed(),['c']);s.send('a','SKIP_REVEAL_ACTIONS');s.send('b','SKIP_REVEAL_ACTIONS');assert.equal(phase().phaseId,'act');assert.equal(phase().active,'a');assert.deepEqual(passed(),[]);
  for(let i=0;i<60&&phase().round===1&&!s.state().terminal;i++){const c=s.state().pendingChoice;if(c)s.answer(s.state(c.ownerId).pendingChoice.options[0].id);else s.send(phase().active,'END_ACTIONS');}
  if(!s.state().terminal){assert.equal(phase().round,2);assert.deepEqual(passed(),[]);}
});
test('Linh trùng: a game saved before players could pass goes on',()=>{
  const s=critter('sect',({put,tiles})=>{put('mech',tiles[4],1);}),saved=s.e.checkpoint();delete saved.state.world.extra.dotwDigitalFlow.passed;
  const e=dotwRelease.createEngine({members:s.actors.map(id=>({id,displayName:id})),settings:{hardMachineCards:0},edition:'critter-moon',randomIndex:({upperBound})=>upperBound-1});e.restore(saved);assert.ok(e.view('a').state.legalActions.some(x=>x.kind==='USE_CRITTER'));
  assert.equal(e.dispatch('a',{actorId:'a',commandId:'later',expectedRevision:e.view('a').revision,kind:'SKIP_REVEAL_ACTIONS',payload:{}}).status,'committed');assert.equal(e.view('a').state.world.phase.phaseId,'act');
});
test('Linh trùng: an ability without a target waits while a critter can still make one, and may be taken back by anyone',()=>{
  const s=scene('mystic-mending',({set,put,tiles})=>{set('b','critter',1);put('mech',tiles[4],1);put('pollution',tiles[4],1);set('b','item-maps',1);});assert.equal(s.skipped().length,0);
  s.send('b','USE_CRITTER');assert.equal(s.state('b').pendingChoice.ownerId,'b');assert.equal(s.own('b').critter,0);s.send('a','UNDO');assert.equal(s.own('b').critter,1);assert.equal(s.state().pendingChoice,null);
  s.send('b','SKIP_REVEAL_ACTIONS');assert.equal(s.state().world.phase.phaseId,'act');assert.equal(s.skipped().length,1);
});
test('Bọ cánh cứng: moves one Mech to an adjacent tile, never into the Core, without support or a roll',()=>{
  const s=critter('sect',({put,tiles,near})=>{const t=tiles.find(t=>companyRing(t)===1);put('mech',t,2);return {t,near:near(t)};});s.send('a','USE_CRITTER');assert.deepEqual(s.ids(),[s.scenery.t]);s.answer(s.scenery.t);assert.deepEqual(s.ids().sort(),[...s.scenery.near].sort());
  s.answer(s.scenery.near[0]);assert.equal(s.tile(s.scenery.t).mech,1);assert.equal(s.tile(s.scenery.near[0]).mech,1);assert.deepEqual([s.own().critter,s.own().support,s.own().ap],[0,0,s.card.ap]);assert.equal(s.state().world.phase.phaseId,'act');
});
test('Ong mật: any one player, through walls, only to a tile without Mech',()=>{
  const s=critter('order',({put,near,leader,tiles,go})=>{const t=tiles.find(t=>companyRing(t)===2);go('b',t);put('mech',near(t)[0],1);return {free:near(t).slice(1)};},{n:3});s.send('a','USE_CRITTER');assert.deepEqual([...s.ids()].sort(),['a','b','c']);s.answer('b');
  assert.deepEqual(s.ids().sort(),[...s.scenery.free].sort());s.answer(s.scenery.free[0]);assert.equal(s.at('b'),s.scenery.free[0]);assert.equal(s.own().critter,0);
});
test('Kiến: any one player swaps an item for another kind not held yet',()=>{
  const s=critter('council',({set})=>{set('b','item-maps',1);set('b','item-bread',1);});s.send('a','USE_CRITTER');assert.deepEqual(s.ids(),['b']);s.answer('b');assert.deepEqual(s.ids(),['item-maps','item-bread']);s.answer('item-maps');assert.deepEqual(s.ids(),['item-rockets','item-potions']);s.answer('item-potions');
  assert.deepEqual(['item-maps','item-rockets','item-bread','item-potions'].map(i=>s.own('b')[i]),[0,0,1,1]);assert.ok(!critter('council',()=>{}).offer('a','USE_CRITTER'));
});
test('Chuồn chuồn: moves all pollution one way; full tiles are passed and the rim leads to the toxic track',()=>{
  const line=(x,from)=>{const out=[from];for(let t=from;;){const next=x.near(t).find(n=>companyRing(n)>companyRing(t)&&(out.length<2||x.env.topology.tile(n).x-x.env.topology.tile(t).x===x.env.topology.tile(t).x-x.env.topology.tile(out.at(-2)).x&&x.env.topology.tile(n).y-x.env.topology.tile(t).y===x.env.topology.tile(t).y-x.env.topology.tile(out.at(-2)).y));if(!next)return out;out.push(next);t=next;}};
  const lay=(counts,toxic=0)=>x=>{const l=line(x,x.tiles.find(t=>companyRing(t)===1));assert.equal(l.length,3);l.forEach((t,i)=>x.put('pollution',t,counts[i]));x.s.extra.dotwCompanyBoard.toxicTrack=toxic;return {l};};
  const total=s=>s.state().world.board.tiles.reduce((n,t)=>n+t.counters.pollution,0)+extra(s).toxicTrack,run=(counts,toxic)=>{const s=critter('coven',lay(counts,toxic)),sum=total(s);s.send('a','USE_CRITTER');s.answer(s.scenery.l[0]);assert.ok(!s.ids().includes('core'));s.answer(s.scenery.l[1]);assert.equal(total(s),sum);return s;};
  const plain=run([2,1,0]);assert.deepEqual(plain.scenery.l.map(t=>plain.tile(t).pollution),[0,3,0]);assert.equal(plain.own().support,0);
  const pictured=run([2,2,0]);assert.deepEqual(pictured.scenery.l.map(t=>pictured.tile(t).pollution),[0,3,1]);
  const over=run([3,2,2]);assert.deepEqual(over.scenery.l.map(t=>over.tile(t).pollution),[0,3,3]);assert.equal(extra(over).toxicTrack,1);
  const disaster=run([1,3,3],5);assert.ok(disaster.e.history('a').some(x=>x.kind==='DOTW_TOXIC_TRIGGERED'));assert.equal(extra(disaster).reservedPollution,0);assert.equal(extra(disaster).toxicTrack,0);
});
