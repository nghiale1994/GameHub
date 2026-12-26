import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {dotwRelease} from '../packages/games/dotw/company-release.node.js';
import {companyRosterData,companyRosterStatus,companyPendingAbilities} from '../packages/games/dotw/company-roster.js';
import {createReferenceRandomIndex} from '../packages/engine/reference-rng.node.js';
import {describeDotw} from '../src/games/dotw/0.1.0/entry.js';
import {createDotwViewBindings} from '../src/games/dotw/0.1.0/view-bindings.js';
import {lobbyPolicies} from '../server/lobby-policies.mjs';

const actors=['a','b','c','d'],moon='critter-moon',json=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const seed=s=>createReferenceRandomIndex(s.repeat(64).slice(0,64));
const engine=(edition,s='c')=>dotwRelease.createEngine({members:actors.map(id=>({id,displayName:id})),settings:{hardMachineCards:0},...(edition?{edition}:{}),randomIndex:seed(s)});
function sender(e){let seq=0;return (a,kind,payload={})=>{const r=e.dispatch(a,{actorId:a,commandId:'moon-'+(++seq),expectedRevision:e.view(a).revision,kind,payload});assert.equal(r.status,'committed',JSON.stringify({a,kind,payload,r}));};}
const view=(e,a='a')=>e.view(a).state,offer=(e,a,kind)=>view(e,a).legalActions.find(x=>x.enabled&&x.kind===kind);
function seat(e,send,leaders){
  actors.forEach((a,i)=>send(a,'SELECT_FACTION',{targetId:leaders[i]}));send('a','START_SETUP');
  for(const a of actors)send(a,'PLACE_INITIAL_CAMP',{targetId:offer(e,a,'PLACE_INITIAL_CAMP').targets[0].id});
  if(offer(e,'a','VOTE_INITIAL_PLAYER'))for(const a of actors)send(a,'VOTE_INITIAL_PLAYER',{targetId:'a'});
}
const deckOf=(data,leader)=>{const f=data.factions.find(f=>f.leaders.some(l=>l.id===leader));return data.cards.filter(c=>c.factionId===f.id&&['core',leader].includes(c.group));};

test('Critter Moon catalog: 16 leaders, 48 new cards and 24 named abilities on top of an unchanged standard catalog',async()=>{
  const standard=companyRosterData(),all=companyRosterData(moon),own=await json('../packages/games/dotw/content/critter-moon-catalog-v1.json'),base=await json('../packages/games/dotw/content/defender-catalog-v1.json');
  assert.deepEqual(standard,base);assert.deepEqual(all.cards.slice(0,72),base.cards);
  assert.deepEqual(all.factions.map(f=>f.leaders.length),[4,4,4,4]);assert.equal(new Set(all.factions.flatMap(f=>f.leaders.map(l=>l.id))).size,16);
  assert.equal(all.cards.length,120);assert.equal(new Set(all.cards.map(c=>c.id)).size,120);assert.equal(new Set(all.cards.map(c=>c.label)).size,120);
  assert.deepEqual([...companyPendingAbilities],[]);assert.deepEqual(companyRosterStatus().pending,[]);assert.deepEqual(companyRosterStatus(moon).pending,[...companyPendingAbilities]);
  const portraits=e=>e.assetId,oldOnes=['boar','squirrel','bear','lizard','fox','owl','egret','turtle'].map(x=>'portrait-'+x),fresh=own.leaders.map(portraits);assert.equal(new Set([...oldOnes,...fresh]).size,16);
  const names=new Map(all.cards.map(c=>[c.abilityId,c.abilityLabel]));assert.equal(names.size,51);assert.equal(new Set(names.values()).size,51);
  for(const c of own.cards){assert.ok(c.abilityLabel&&c.description.endsWith('.'),c.id);assert.doesNotMatch(c.abilityLabel+c.description+c.label,/tạm|chưa/i);assert.ok(base.cards.some(x=>x.id===c.artCardId),c.id);}
  for(const f of all.factions)for(const l of f.leaders){const cards=deckOf(all,l.id);assert.equal(cards.length,12);assert.deepEqual([...new Set(cards.map(c=>c.habitat))].sort(),['DB','DL','N','R']);assert.equal(cards.filter(c=>c.habitat===f.terrain).length,6);}
  assert.throws(()=>companyRosterData('other'),e=>e.code==='UNKNOWN_DOTW_EDITION');
});
test('every one of the 16 leaders can be chosen in a Critter Moon game and is dealt from its own 12 cards',()=>{
  const data=companyRosterData(moon);
  for(let n=0;n<4;n++){
    const e=engine(moon,String(n+1)),send=sender(e),leaders=data.factions.map(f=>f.leaders[n].id);
    assert.equal(offer(e,'a','SELECT_FACTION').targets.length,16);seat(e,send,leaders);
    const w=view(e).world;assert.equal(w.extra.dotwRoster.leaders.length,16);
    actors.forEach((a,i)=>{
      const wanted=deckOf(data,leaders[i]).map(c=>c.id).sort(),leader=w.extra.dotwRoster.leaders.find(l=>l.id===leaders[i]),p='p'+(i+1)+'-',mine=view(e,a).world.cards;
      assert.deepEqual(leader.deck.map(c=>c.id).sort(),wanted);assert.equal(leader.edition,n<2?undefined:moon);
      assert.equal(mine[p+'deck'].count,9);assert.equal(mine[p+'hand'].cards.length,3);assert.equal(new Set(mine[p+'hand'].cards.map(c=>c.definitionId)).size,3);
      assert.ok(mine[p+'hand'].cards.every(c=>wanted.includes(c.definitionId)));
    });
  }
});
test('the standard game never sees Critter Moon, with or without the edition named',()=>{
  const plain=engine(),named=engine('standard');assert.deepEqual(plain.view('a'),named.view('a'));
  assert.equal(offer(plain,'a','SELECT_FACTION').targets.length,8);assert.equal(plain.dispatch('a',{actorId:'a',commandId:'x',expectedRevision:plain.view('a').revision,kind:'SELECT_FACTION',payload:{targetId:'darxa'}}).status,'rejected');
  assert.doesNotMatch(JSON.stringify(plain.view('a')),/critter|darxa|artCardId/i);assert.throws(()=>engine('other'),e=>e.code==='UNKNOWN_DOTW_EDITION');
});
test('Critter Moon cards show finished text and approved pictures; working notes stay on the server',async()=>{
  const e=engine(moon),send=sender(e),[pack,cardArtPack,ruleConcepts]=await Promise.all(['asset-pack','card-art-pack','rule-concepts'].map(n=>json('../src/games/dotw/0.1.0/'+n+'.json')));
  assert.doesNotMatch(JSON.stringify(e.view('a')),/provisional|INVENTED|INFERRED|ART_READING|PRINTED_TITLE/i);
  const bind=createDotwViewBindings(pack,'https://example.test/',describeDotw,cardArtPack,ruleConcepts.cards),options=bind.describe(view(e),'a').publicSelection.options;
  assert.equal(options.length,16);assert.deepEqual(options.filter(o=>o.editionLabel==='Critter Moon').map(o=>o.leaderLabel).sort(),['Celaz','Darxa','Erb','Fazyl','Kixx','Loavio','Mozkya','Vrodyn']);
  for(const o of options){assert.ok(o.assetId);for(const c of o.previewCards){assert.ok(bind.assetResolver.resolve(c.assetId));assert.ok(Array.isArray(c.cardFace.abilityRuns)&&c.cardFace.abilityRuns.some(r=>r.conceptId),c.cardFace.abilityLabel);}}
  for(const factionId of new Set(options.map(o=>o.factionId)))assert.equal(new Set(options.filter(o=>o.factionId===factionId).map(o=>o.assetId)).size,4);
  seat(e,send,['fazyl','kixx','loavio','mozkya']);const shown=bind.describe(view(e),'a');
  assert.ok(shown.board.pieces.filter(p=>p.definitionId==='organizer').every(p=>p.assetId?.startsWith('portrait-')));assert.ok(shown.hand.cards.every(c=>c.assetId?.startsWith('card-art-')&&c.cardFace));
});
test('a round with Critter Moon cards of all four factions reaches the action phase with the printed action points',()=>{
  const e=engine(moon,'7'),send=sender(e),data=new Map(companyRosterData(moon).cards.map(c=>[c.id,c]));seat(e,send,['celaz','vrodyn','erb','darxa']);
  const picked=new Map();for(const a of actors){const hand=view(e,a).world.cards['p'+(actors.indexOf(a)+1)+'-hand'].cards,o=offer(e,a,'SELECT_CARD'),card=hand.find(c=>data.get(c.definitionId).group!=='core')??hand[0];picked.set(a,data.get(card.definitionId));send(a,'SELECT_CARD',{targetId:o.targets.find(t=>t.id===card.id).id});}
  assert.ok([...picked.values()].some(c=>c.id.startsWith('defender-cm')));
  for(let i=0;i<40&&view(e).world.phase.phaseId!=='act';i++){const c=view(e).pendingChoice;if(c){const p=view(e,c.ownerId).pendingChoice;send(c.ownerId,'ANSWER_CHOICE',{choiceId:p.choiceId,optionId:p.options[0].id});continue;}const late=actors.find(a=>offer(e,a,'SKIP_REVEAL'));assert.ok(late);send(late,'SKIP_REVEAL');}
  const w=view(e).world;assert.equal(w.phase.phaseId,'act');for(const [a,c] of picked)assert.equal(w.extra.publicResources[a].ap,c.ap);
});
test('the edition stays locked in the lobby while any of its abilities is unfinished',()=>{
  const edition=lobbyPolicies.find(p=>p.gameId==='dotw').editions.find(e=>e.id===moon);
  assert.ok(edition);if(companyRosterStatus(moon).pending.length)assert.equal(edition.available,false);
});
