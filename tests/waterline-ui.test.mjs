import test from 'node:test';
import assert from 'node:assert/strict';
import { createWaterline } from '../packages/games/waterline/authority.js';
import { mount } from '../src/games/waterline/1.0.0/entry.js';

// Local-only structural DOM double; no rendering, browser process or network.
// Exercises the real runtime event handlers, not CSS, accessibility or viewport.
class Element {
  constructor(tag){
    this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.style={setProperty(){}};
    this.hidden=false;this.disabled=false;this.open=false;this.className='';this.listeners=new Map();this._text='';
    this.classList={
      contains:name=>this.className.split(/\s+/).includes(name),
      add:name=>this.className=[...new Set([...this.className.split(/\s+/).filter(Boolean),name])].join(' '),
      remove:name=>this.className=this.className.split(/\s+/).filter(x=>x!==name).join(' '),
      toggle:(name,enabled)=>enabled?this.classList.add(name):this.classList.remove(name)
    };
  }
  get textContent(){return this._text+this.children.map(n=>n.textContent).join('');}
  set textContent(text){this._text=String(text);this.children=[];}
  append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
  replaceChildren(...nodes){this._text='';this.children=[];this.append(...nodes);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);}
  setAttribute(key,value){this.attributes[key]=String(value);}
  addEventListener(kind,fn){this.listeners.set(kind,fn);}
  click(){assert.equal(this.disabled,false,'clicked disabled button');assert.equal(this.hidden,false,'clicked hidden button');this.listeners.get('click')?.();}
  showModal(){this.open=true;}
  close(){this.open=false;}
}
const find=(root,predicate)=>predicate(root)?root:root.children.map(child=>find(child,predicate)).find(Boolean);
const action=(root,id)=>find(root,node=>node.dataset.action===id);
const cell=(root,id)=>find(root,node=>node.dataset.cell===String(id));
const byClass=(root,name)=>find(root,node=>node.classList.contains(name));

test('real Waterline runtime handlers complete a winning two-seat match in a local DOM harness',async t=>{
  const originalDocument=globalThis.document,originalSetTimeout=globalThis.setTimeout;
  const waitMs=ms=>new Promise(resolve=>originalSetTimeout(resolve,ms));
  globalThis.document={head:new Element('head'),createElement:tag=>new Element(tag)};
  // Accelerate only the presentation/polling delays of this isolated test.
  globalThis.setTimeout=(callback,ms,...args)=>originalSetTimeout(callback,Math.min(ms,7),...args);
  const engine=createWaterline({members:[{id:'a',displayName:'A'},{id:'b',displayName:'B'}],settings:{stormStrength:1},randomIndex:()=>0});
  const players=new Map();
  function player(id){
    const root=new Element('section'), controller=new AbortController();
    const instance=mount(root,{sessionId:id,signal:controller.signal,
      read:async(afterRevision=0)=>({view:engine.view(id),events:engine.history(id,afterRevision)}),
      submit:async command=>({receipt:engine.dispatch(id,{...command,actorId:id})})});
    const p={root,controller,instance};players.set(id,p);return p;
  }
  t.after(()=>{
    for(const p of players.values()){p.controller.abort();p.instance.dispose();}
    globalThis.document=originalDocument;globalThis.setTimeout=originalSetTimeout;
  });
  const h=player('a');let g=player('b');
  async function wait(predicate,label){for(let i=0;i<1000;i++){if(predicate())return;await waitMs(3);}throw new Error('Timeout: '+label);}
  let rev=0;
  const sync=()=>wait(()=>h.root.dataset.revision===String(rev)&&g.root.dataset.revision===String(rev),'revision '+rev);
  const enabled=async(p,id)=>{await wait(()=>{const b=action(p.root,id);return !!b&&!b.disabled&&!b.hidden;},'action '+id);};
  const click=async(p,id)=>{await enabled(p,id);action(p.root,id).click();};
  const command=async(p,id,cellId)=>{
    await click(p,id);
    if(cellId!==undefined){await wait(()=>!cell(p.root,cellId).disabled,'legal cell '+cellId);cell(p.root,cellId).click();}
    rev++;await sync();
  };
  await sync();assert.equal(h.root.dataset.phase,'setup');
  await click(h,'choose-role');await click(h,'role-engineer');rev++;await sync();
  assert.match(byClass(g.root,'wl-roster').children[0].textContent,/Đã chọn kín/);
  assert.doesNotMatch(byClass(g.root,'wl-roster').children[0].textContent,/Kỹ thuật/);
  await click(g,'choose-role');await click(g,'role-engineer');rev++;await sync();
  assert.equal(h.root.dataset.phase,'action');
  await command(h,'pump',7);await command(h,'undo');
  await command(h,'repair',7);await command(h,'repair',17);await command(h,'repair',17);
  await command(h,'end_turn');
  await command(g,'repair',11);await command(g,'repair',13);await command(g,'move',11);
  await command(g,'end_turn');assert.equal(g.root.dataset.round,'2');
  // Mount a new guest view against the same room authority.
  g.controller.abort();g.instance.dispose();g=player('b');await sync();
  await command(h,'end_turn');await command(g,'repair',10);await command(g,'end_turn');
  for(const p of [h,g]){
    await wait(()=>!byClass(p.root,'wl-result').hidden,'terminal result');
    assert.equal(p.root.dataset.phase,'won');assert.equal(p.root.dataset.connected,'true');
    assert.match(byClass(p.root,'wl-result').textContent,/THẮNG/);
  }
});
