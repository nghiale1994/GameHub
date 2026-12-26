import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRoomService } from '../server/room-service.mjs';
import { createProductRoomService } from '../server/game-releases.mjs';
import { lobbyPolicies } from '../server/lobby-policies.mjs';
import { createPreviewServer } from '../scripts/serve.mjs';
import { createRoomClient } from '../src/hub/room-client.js';
import { waterlineRelease,createWaterline } from '../packages/games/waterline/authority.js';

const catalog=JSON.parse(await readFile(new URL('../src/catalog/games.json',import.meta.url),'utf8'));
const auth=r=>({roomId:r.receipt.roomId,seatToken:r.seatToken});
async function listen(t,service){
  const server=createPreviewServer({roomService:service});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();}));
  const base=new URL('http://127.0.0.1:'+server.address().port+'/');
  return {base,client:()=>createRoomClient({baseUrl:new URL('api/',base)})};
}
async function room(t,service,capacity,stormStrength=1){
  const site=await listen(t,service), clients=Array.from({length:capacity},()=>site.client());
  const host=await clients[0].create({gameId:'waterline',modeId:'multiplayer',capacity,displayName:'Host',settings:{stormStrength}});
  assert.equal(host.receipt.gameVersion,'1.0.0');
  await assert.rejects(clients[0].start(auth(host)),{code:'ROOM_NOT_FULL'});
  const members=[host];
  for(let i=1;i<capacity;i++)members.push(await clients[i].join({roomId:host.receipt.roomId,inviteSecret:host.inviteSecret,displayName:'Crew '+i}));
  await assert.rejects(clients[1].start(auth(members[1])),{code:'HOST_ONLY'});
  await clients[0].start(auth(host));
  let counter=0;
  const read=(i=0,afterRevision=0)=>clients[i].game({...auth(members[i]),afterRevision});
  const send=async(i,kind,payload={},expectedRevision)=> {
    const r=expectedRevision??(await read(i)).view.revision;
    return clients[i].command({...auth(members[i]),command:{commandId:'cmd-'+(++counter),expectedRevision:r,kind,payload}});
  };
  const apply=async(i,kind,payload={})=>{
    const response=await send(i,kind,payload);
    assert.equal(response.receipt.status,'committed',JSON.stringify({i,kind,payload,receipt:response.receipt}));
    return response.receipt.revision;
  };
  return {...site,clients,members,read,send,apply};
}
test('complete Waterline win over HTTP: real room+setup, legal targets, undo RNG, storm, turn gate and victory',async t=>{
  const service=createRoomService({catalog,policies:lobbyPolicies,releases:[{...waterlineRelease,createEngine:input=>createWaterline({...input,randomIndex:()=>0})}]});
  const game=await room(t,service,2);
  const {read,apply,send,clients,members,base}=game;
  assert.equal((await read()).view.state.phase,'setup');
  assert.equal((await send(0,'MOVE',{cell:7})).receipt.code,'NOT_AUTHORIZED');
  await apply(0,'SELECT_ROLE',{selectionId:'specialty',optionId:'engineer'});
  const hidden=(await read(1)).view.state.selection.participants[0];
  assert.equal(hidden.status,'submitted');assert.ok(!Object.hasOwn(hidden,'selected'));assert.ok(!Object.hasOwn(hidden,'options'));
  assert.ok(!(await read(1)).events.some(e=>e.kind==='SETUP_PRIVATE'));
  await apply(1,'SELECT_ROLE',{selectionId:'specialty',optionId:'engineer'});
  const started=await read();
  assert.equal(started.view.state.phase,'action');
  assert.equal(started.view.state.crews[0].role,'engineer');
  assert.equal((await send(1,'REPAIR',{cell:7})).receipt.code,'NOT_AUTHORIZED');
  assert.equal((await send(0,'REPAIR',{cell:0})).receipt.code,'INVALID_TARGET');
  // A failed/zero pump is still committed and undoable. Repeat at a different tile without reroll.
  await apply(0,'PUMP',{cell:7});
  assert.equal((await read()).view.state.tiles[7].stress,2);
  await apply(0,'UNDO');
  await apply(0,'PUMP',{cell:17});
  assert.equal((await read()).view.state.tiles[17].stress,2);
  const pumps=(await read()).events.filter(e=>e.kind==='PUMP_RESOLVED');
  assert.deepEqual(pumps.map(e=>e.payload.result),[0,0]);
  await apply(0,'UNDO');
  await apply(0,'REPAIR',{cell:7});
  await apply(0,'REPAIR',{cell:17});
  await apply(0,'REPAIR',{cell:17});
  assert.equal((await read(1)).view.state.connected,true);
  await apply(0,'END_TURN');
  assert.equal((await send(0,'UNDO')).receipt.code,'NOT_AUTHORIZED');
  await apply(1,'REPAIR',{cell:11});
  await apply(1,'REPAIR',{cell:13});
  await apply(1,'MOVE',{cell:11});
  const beforeStorm=(await read()).view.revision;
  await apply(1,'END_TURN');
  let afterStorm=await read(1,beforeStorm);
  assert.equal(afterStorm.view.state.round,2);
  assert.ok(afterStorm.events.some(e=>e.kind==='STORM_HIT'));
  await apply(0,'END_TURN');
  await apply(1,'REPAIR',{cell:10});
  await apply(1,'END_TURN');
  const a=await read(0),b=await read(1);
  assert.equal(a.view.state.phase,'won');assert.equal(b.view.state.phase,'won');
  assert.equal(a.view.state.connected,true);assert.ok(a.view.state.stable>=a.view.state.goal);
  assert.equal(a.view.revision,b.view.revision);
  assert.equal((await send(1,'UNDO')).receipt.code,'NOT_AUTHORIZED');
  assert.ok(a.events.some(e=>e.kind==='GAME_ENDED'));
  assert.doesNotMatch(JSON.stringify(a),/seatToken|tokenDigest|domainKey|undoStack/);
  assert.equal((await fetch(new URL('games/waterline/1.0.0/entry.js',base))).status,200);
  // The host's browser runs the rules, so they are published; the server's own files are not.
  assert.equal((await fetch(new URL('server/room-service.mjs',base))).status,404);
  await clients[0].leave(auth(members[0]));
  await assert.rejects(read(1),{code:'ROOM_NOT_FOUND'});
});
for(const capacity of [2,3,4])test('normal release '+capacity+' seats reaches loss after complete five rounds',async t=>{
  const game=await room(t,await createProductRoomService(),capacity,3);
  for(let i=0;i<capacity;i++)await game.apply(i,'SELECT_ROLE',{selectionId:'specialty',optionId:['scout','engineer','supply'][i%3]});
  for(let round=1;round<=5;round++)for(let seat=0;seat<capacity;seat++){
    const before=(await game.read(seat)).view.state;
    assert.equal(before.round,round);assert.equal(before.activeId,game.members[seat].receipt.sessionId);
    await game.apply(seat,'END_TURN');
  }
  const end=await game.read();
  assert.equal(end.view.state.phase,'lost');assert.equal(end.view.state.round,5);
  assert.equal(end.events.filter(e=>e.kind==='STORM_STARTED').length,4);
  assert.equal(end.events.filter(e=>e.kind==='GAME_ENDED').length,1);
  assert.ok(end.view.state.tiles.every(t=>t.stress>=0&&t.stress<=2));
});
test('original game roles, free first move, per-turn resources, boundary, and invalid settings',()=>{
  const engine=createWaterline({members:[{id:'a',displayName:'A'},{id:'b',displayName:'B'}],settings:{stormStrength:2},randomIndex:()=>0});
  let n=0;
  const run=(actorId,kind,payload={})=>engine.dispatch(actorId,{actorId,commandId:'unit'+(++n),expectedRevision:engine.view(actorId).revision,kind,payload});
  const cmd=(actor,kind,payload)=>assert.equal(run(actor,kind,payload).status,'committed');
  cmd('a','SELECT_ROLE',{selectionId:'specialty',optionId:'scout'});
  cmd('b','SELECT_ROLE',{selectionId:'specialty',optionId:'supply'});
  cmd('a','MOVE',{cell:7});
  assert.equal(engine.view('a').state.ap,3);
  cmd('a','UNDO');assert.equal(engine.view('a').state.roleUsed,false);
  cmd('a','MOVE',{cell:11});cmd('a','MOVE',{cell:12});
  assert.equal(engine.view('a').state.ap,2);
  cmd('a','END_TURN');
  assert.equal(run('b','UNDO').code,'NOT_AUTHORIZED'); // disabled before own action
  cmd('b','REPAIR',{cell:11});
  assert.equal(engine.view('b').state.crews[1].supplies,2);
  cmd('b','RECOVER');
  assert.equal(engine.view('b').state.crews[1].supplies,4);
  assert.equal(engine.view('b').state.ap,1);
  assert.throws(()=>createWaterline({members:[],settings:{stormStrength:5}}));
});
