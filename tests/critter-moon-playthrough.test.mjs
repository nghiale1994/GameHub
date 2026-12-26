import test from 'node:test';
import assert from 'node:assert/strict';
import {dotwRelease} from '../packages/games/dotw/company-release.node.js';
import {companyRosterData} from '../packages/games/dotw/company-roster.js';
import {createReferenceRandomIndex} from '../packages/engine/reference-rng.node.js';
import {describeDotw} from '../src/games/dotw/0.1.0/entry.js';

const leaders=companyRosterData('critter-moon').factions.map(f=>f.leaders.filter(l=>l.edition).map(l=>l.id)),sum=xs=>xs.reduce((n,x)=>n+x,0);
// Whole games by careless players: any offered action, any offered target, every reveal ability used,
// a step back now and then, and once a reload from the saved game. MOON_GAMES=20 plays more of them.
const games=Number(process.env.MOON_GAMES??1);
for(const n of [2,3,4])test('Critter Moon with '+n+' seats plays to its end: no dead end, supplies conserved, hands private, a saved game continues',()=>{
  for(let g=0;g<games;g++){
    const where='seats '+n+' game '+g,actors=['a','b','c','d'].slice(0,n);let x=g*7919+n*101;const rnd=m=>(x=(x*48271)%2147483647)%m,pick=list=>list[rnd(list.length)];
    const make=()=>dotwRelease.createEngine({members:actors.map(id=>({id,displayName:id})),settings:{hardMachineCards:g%8},edition:'critter-moon',randomIndex:createReferenceRandomIndex(((g*31+n)%256).toString(16).padStart(2,'0').repeat(32))});
    let e=make(),seq=0,revealed=0,end=null;const state=a=>e.view(a).state,send=(a,kind,payload={})=>{const r=e.dispatch(a,{actorId:a,commandId:'play-'+(++seq),expectedRevision:e.view(a).revision,kind,payload});assert.equal(r.status,'committed',where+' '+JSON.stringify({a,kind,payload,r}));};
    actors.forEach((a,i)=>send(a,'SELECT_FACTION',{targetId:leaders[i][(g+i)%2]}));send('a','START_SETUP');
    for(const a of actors)send(a,'PLACE_INITIAL_CAMP',{targetId:pick(state(a).legalActions.find(o=>o.kind==='PLACE_INITIAL_CAMP').targets).id});for(const a of actors)send(a,'VOTE_INITIAL_PLAYER',{targetId:'a'});
    const chosen=new Set();
    for(let k=0;k<600;k++){
      const views=actors.map(state),v=views[0],w=v.world,m=w.extra.dotwCompanyBoard;if(v.terminal){end=w.phase.outcome;break;}
      assert.equal(sum(w.board.tiles.map(t=>t.counters.pollution))+m.toxicTrack+m.reservedPollution+m.supply.pollution,30,where);assert.equal(sum(w.board.tiles.map(t=>t.counters.mech))+m.supply.mech+(m.coreRestored?1:0),20,where);assert.equal(w.board.edgeMarkers.filter(p=>p.definitionId==='wall').length+m.supply.wall,34,where);
      views.forEach((view,i)=>{describeDotw(view,actors[i]);actors.forEach((_,j)=>assert.equal(Object.hasOwn(view.world.cards['p'+(j+1)+'-hand'],'cards'),i===j));});
      if(k===30){const before=JSON.stringify(actors.map(a=>e.view(a))),saved=JSON.parse(JSON.stringify(e.checkpoint()));e=make();e.restore(saved);assert.equal(JSON.stringify(actors.map(a=>e.view(a))),before,where);continue;}
      const back=actors.find((_,i)=>views[i].canUndo);if(back&&rnd(12)===0){send(back,'UNDO');continue;}
      if(v.pendingChoice){const a=v.pendingChoice.ownerId,p=views[actors.indexOf(a)].pendingChoice;assert.ok(p.options.length,where+' empty choice');send(a,'ANSWER_CHOICE',{choiceId:p.choiceId,optionId:pick(p.options).id});continue;}
      const offers=actors.flatMap((a,i)=>views[i].legalActions.filter(o=>o.enabled&&!(o.kind==='SELECT_CARD'&&chosen.has(w.phase.round+a))).map(o=>({a,o})));assert.ok(offers.length,where+' stuck in '+w.phase.phaseId);
      const useful=offers.filter(z=>!/^(END|SKIP|START)_/.test(z.o.kind)),{a,o}=pick(useful.length&&rnd(8)?useful:offers);if(o.kind==='SELECT_CARD')chosen.add(w.phase.round+a);if(o.kind==='USE_REVEAL')revealed++;
      send(a,o.kind,o.targets?.length?{targetId:pick(o.targets).id}:{});
    }
    assert.ok(['supply-shortage','two-fallen-same-habitat','toxic-disaster','all-in-core'].includes(end),where+' ended '+end);assert.ok(revealed,where);
  }
});
