// Regenerates the in-game rule reference from the editorial registry. Run by
// hand after that registry changes; the release only ships the JSON output.
import {createHash} from 'node:crypto';
import {copyFile,readFile,writeFile} from 'node:fs/promises';
const source=new URL('../../docs/design/fixtures/V009_R15_2_RULE_CONCEPTS_EDITORIAL_R1.json',import.meta.url),output=new URL('../src/games/dotw/0.1.0/rule-concepts.json',import.meta.url);
const registry=JSON.parse(await readFile(source,'utf8'));
// Wording that the digital rules in force replace. Each entry must still match.
const edits=[
  // The game itself draws the fallen card at random; no other player picks it.
  ['THU_VE_NGA_XUONG',' (người khác chọn kín theo quy tắc lựa chọn)',''],
  // An ability with nothing to act on is passed over without a question.
  ['KY_NANG_KHI_LAT','Người sở hữu có thể chọn không kích hoạt, trừ kỹ năng ghi bắt buộc.','Người sở hữu có thể chọn không kích hoạt, trừ kỹ năng ghi bắt buộc. Nếu kỹ năng không có mục tiêu hợp lệ, game bỏ qua và nêu lý do.']
];
// The user's fixed name for a faction's own terrain is "địa hình phe".
const terms=[['địa hình quê hương của phe','địa hình phe'],['đúng quê hương của phe','đúng địa hình phe'],['quê hương của phe','địa hình phe'],['địa hình quê hương','địa hình phe'],['Địa hình quê hương','Địa hình phe'],['ô quê hương','ô địa hình phe'],['quê hương','địa hình phe'],['trên UI','trên giao diện']];
const agreed=text=>terms.reduce((t,[from,to])=>t.replaceAll(from,to),text);
const concepts=Object.entries(registry.concepts).map(([id,c])=>({id,title:agreed(c.titleVi),rules:c.rules.map(line=>line.map(run=>({text:run.text,...(run.conceptId?{conceptId:run.conceptId}:{})})))}));
for(const [id,from,to] of edits){const hits=concepts.find(c=>c.id===id).rules.flat().filter(r=>r.text.includes(from));if(hits.length!==1)throw new Error('Rule wording changed at the source: '+id);hits[0].text=hits[0].text.replace(from,()=>to);}
// The link splits "địa hình quê hương" from its "của phe"; the new name already says it.
for(const c of concepts)for(const line of c.rules){line.forEach((r,i)=>{r.text=agreed(r.text);if(i&&/địa hình phe$/i.test(line[i-1].text)&&r.text.startsWith(' của phe'))r.text=r.text.slice(8);});}
if(/quê hương|quê nhà/i.test(JSON.stringify(concepts)))throw new Error('Old terrain name left in the rules');
// Approved card wording: one numbered step per line, with its linked rule names.
const defenders=JSON.parse(await readFile(new URL('../../docs/design/fixtures/V009_R15_2_DEFENDER_COPY_P3.json',import.meta.url),'utf8'));
const lines=list=>list.map(line=>line.map(run=>({text:run.text,...(run.conceptId?{conceptId:run.conceptId}:{})}))),mapped=(source,names,pick)=>Object.fromEntries(Object.entries(names).map(([from,to])=>[to,pick(source[from])]));
const abilities=new Map(defenders.cards.map(c=>{const [runs]=lines([c.proposed.effectRuns]);return [runs.map(r=>r.text).join(''),runs];}));
// Critter Moon abilities come from its own data file, already written with their links.
const critterMoon=JSON.parse(await readFile(new URL('../../docs/rules/data/critter_moon_defenders.json',import.meta.url),'utf8'));
for(const a of critterMoon.abilities){const [runs]=lines([a.effectRuns]);abilities.set(runs.map(r=>r.text).join(''),runs);}
const cards={
  machine:mapped(registry.machine,{Reboot:'reboot',Pollution:'pollution',Mechs:'mechs',Construction:'construction'},m=>({base:lines(m.base),extra:lines(m.extra)})),
  factoryCommon:lines(registry.factoryCommon),
  factory:mapped(registry.factory,{'Armory':'armory','Engine Depot':'depot','Chemical Plant':'chemical','Surveillance Outpost':'surveillance'},lines),
  abilities:[...abilities.values()]
};
// Critter Moon rules follow the 56 standard ones; their pictures have their own approval.
const expansion=Object.entries(critterMoon.concepts).map(([id,c])=>({id,title:c.titleVi,rules:lines(c.rules)}));concepts.push(...expansion);
const ids=new Set(concepts.map(c=>c.id));
const cardRuns=[...Object.values(cards.machine).flatMap(m=>[...m.base,...m.extra]),...cards.factoryCommon,...Object.values(cards.factory).flat(),...cards.abilities].flat();
if(cardRuns.some(r=>!r.text||r.conceptId&&!ids.has(r.conceptId)))throw new Error('Invalid card wording');
if(ids.size!==concepts.length||concepts.some(c=>!c.title||!c.rules.length||c.rules.flat().some(r=>!r.text||r.conceptId&&!ids.has(r.conceptId))))throw new Error('Invalid rule registry');
// Overview pictures: exactly the pages the user approved, copied byte for byte.
// A later approval replaces the pages it lists and must name the picture it supersedes.
// The top of each picture is a drawn title and tab bar; the dialog draws its own.
const project=new URL('../../',import.meta.url),release=new URL('../src/games/dotw/0.1.0/',import.meta.url),json=async path=>JSON.parse((await readFile(new URL(path,project),'utf8')).replace(/^\uFEFF/,''));
const approval=await json('asset-library/v009/revisions/concept-modal-r15-2-consolidated-r1/approval-p1-user.json'),layout=await json('source/ui/rule-reference/rule-data.json'),overviews=[],assets=[];
const updates=await Promise.all(['metal-walls','editorial'].map(name=>json('asset-library/v009/revisions/concept-overview-'+name+'-r1/approval-user.json')));
if([approval,...updates].some(a=>a.status!=='USER_APPROVED_STATIC_OVERVIEW'))throw new Error('Overview pictures are not approved');
for(const update of updates)for(const page of update.pages){
  const i=approval.pages.findIndex(p=>p.number===page.number&&p.id===page.id);
  if(i<0||approval.pages[i].sha256.toLowerCase()!==page.supersedes.sha256.toLowerCase()||page.includes.join()!==approval.pages[i].includes.join())throw new Error('Approved update does not match: '+page.id);
  approval.pages[i]=page;
}
const added=await json('asset-library/v009/revisions/concept-overview-critter-r1/approval-user.json');
if(added.status!=='USER_APPROVED_STATIC_OVERVIEW'||added.pages.some(p=>approval.pages.some(o=>o.number===p.number)||!expansion.some(c=>c.id===p.id)))throw new Error('Critter Moon pictures are not approved');
for(const page of [...approval.pages,...added.pages]){
  const path=new URL(page.path,project),bytes=await readFile(path),sha256=createHash('sha256').update(bytes).digest('hex'),assetId='concept-overview-'+String(page.number).padStart(2,'0'),shown=layout.pages[page.id]??page;
  if(sha256!==page.sha256.toLowerCase())throw new Error('Approved picture changed: '+page.path);
  const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20),conceptIds=[page.id,...page.includes];if(width!==shown.width||height!==shown.height)throw new Error('Picture size changed: '+page.path);
  await copyFile(path,new URL('assets/'+assetId+'.png',release));assets.push({id:assetId,file:'assets/'+assetId+'.png',sha256});
  // An included concept opens at its own part of the shared picture.
  overviews.push({assetId,width,height,cropTop:shown.cropTop,concepts:conceptIds.map((id,i)=>({id,top:i?layout.concepts[id].anchor:shown.cropTop}))});
}
const covered=overviews.flatMap(o=>o.concepts.map(c=>c.id));if(covered.length!==ids.size||new Set(covered).size!==covered.length||covered.some(id=>!ids.has(id)))throw new Error('Overview pictures do not cover every concept once');
// These pictures were drawn before the name was fixed; the note translates it.
for(const id of ['DI_CHUYEN','DIA_HINH','TRAI_VA_TRAI_KHOI_DAU'])overviews.find(o=>o.concepts[0].id===id).note='Trong hình, “quê hương” là địa hình phe.';
await writeFile(new URL('concept-overview-pack.json',release),JSON.stringify({schemaVersion:1,packId:'dotw-concept-overviews',version:'0.1.0',approvalVersion:'r15-2-p1-metal-walls-r1-editorial-r1-critter-r1-user-approved',assets},null,2)+'\n');
await writeFile(output,JSON.stringify({packId:'dotw-rule-concepts',version:'0.1.0',source:registry.version+' editorial-r1',concepts,overviews,cards})+'\n');
console.log(concepts.length+' concepts, '+cards.abilities.length+' abilities, '+overviews.length+' overview pictures');
