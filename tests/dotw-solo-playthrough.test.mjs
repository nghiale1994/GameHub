import test from 'node:test';
import assert from 'node:assert/strict';
import {dotwSoloRelease} from '../packages/games/dotw/company-release.node.js';
import {createReferenceRandomIndex} from '../packages/engine/reference-rng.node.js';

const me='seat-1';
for(const edition of ['standard','critter-moon'])test('solo games play to an end with random choices: '+edition,()=>{
  for(let n=1;n<=3;n++){
    let r=n*7919,seq=0;const pick=l=>{r=(r*48271)%2147483647;return l[r%l.length];};
    const e=dotwSoloRelease.createEngine({members:[{id:me,displayName:'x'}],settings:{hardMachineCards:n*2},edition,randomIndex:createReferenceRandomIndex(String(n).repeat(64).slice(0,64))}),seen=[];
    let v=e.view(me);
    const send=(kind,payload={})=>{const r=e.dispatch(me,{actorId:me,commandId:'c'+(++seq),expectedRevision:v.revision,kind,payload});assert.equal(r.status,'committed',JSON.stringify({kind,payload,r}));v=e.view(me);};
    for(let i=0;i<900&&!v.state.terminal;i++){
      const s=v.state;
      if(s.pendingChoice){assert.ok(s.pendingChoice.options.length,'the seat always sees its question');send('ANSWER_CHOICE',{choiceId:s.pendingChoice.choiceId,optionId:pick(s.pendingChoice.options).id});continue;}
      const acts=s.legalActions.filter(a=>a.enabled&&!['CLEAR_FACTION','END_ACTIONS'].includes(a.kind)),a=i%4&&acts.length?pick(acts):s.legalActions.find(a=>a.enabled&&a.kind==='END_ACTIONS')??pick(acts);
      assert.ok(a,'a solo game is never stuck: '+JSON.stringify(s.world.phase));if(a.kind==='SELECT_CARD')seen.push(s.world.phase.turnNumber);
      send(a.kind,a.targets?.length?{targetId:pick(a.targets).id}:{});
      const w=v.state.world;if(w.phase&&w.phase.kind!=='ended')assert.ok(['p1-active','p2-active'].every(k=>w.cards[k].cards.length<=1));
    }
    assert.equal(v.state.terminal,true);assert.ok(v.state.world.phase.outcome);assert.deepEqual(seen,seen.map((_,i)=>i),'every turn starts with one chosen card');
  }
});
