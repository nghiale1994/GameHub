import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, isAbsolute } from 'node:path';
import { createScenarioServer } from './scenario-server.mjs';
import { scenarioEntry } from './fixtures/signal-grid/scenario.mjs';

const browserPath = process.env.DOTW_BROWSER ?? [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe'
].find(existsSync);
if (!browserPath) throw new Error('Set DOTW_BROWSER to installed Chromium executable');
const profile = await mkdtemp(join(tmpdir(), 'gamehub-lab-browser-'));
const server = await createScenarioServer();
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let browser; const sockets = [];
async function connect(target) {
  const ws = new WebSocket(target.webSocketDebuggerUrl); sockets.push(ws);
  await new Promise((resolve,reject) => {
    ws.addEventListener('open', resolve, {once:true}); ws.addEventListener('error', reject,{once:true});
  });
  let id = 0; const pending = new Map(); const requests = []; const faults = [];
  ws.addEventListener('message', e => {
    const data = JSON.parse(e.data);
    if (data.method === 'Network.requestWillBeSent') requests.push(data.params.request.url);
    if (data.method === 'Runtime.exceptionThrown') faults.push(data.params.exceptionDetails.text);
    const item = pending.get(data.id);
    if (!item) return;
    pending.delete(data.id); clearTimeout(item.timer);
    if (data.error) item.reject(new Error(data.error.message)); else item.resolve(data.result);
  });
  const send = (method, params = {}) => new Promise((resolve,reject) => {
    const key = ++id; const timer = setTimeout(()=>{pending.delete(key); reject(new Error('CDP timeout '+method));}, 6000);
    pending.set(key,{resolve,reject,timer}); ws.send(JSON.stringify({id:key,method,params}));
  });
  const evalJs = async expression => {
    const r = await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  async function wait(expression, limit = 12000) {
    const until = Date.now()+limit;
    while (Date.now()<until) {
      if (await evalJs(expression)) return;
      await sleep(80);
    }
    throw new Error('Wait timed out: '+expression+' body: '+(await evalJs('document.body.textContent'))?.slice(0,500));
  }
  await send('Runtime.enable'); await send('Network.enable'); await send('Network.setCacheDisabled',{cacheDisabled:true});
  return { send, evalJs, wait, requests, faults };
}
try {
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const home = 'http://127.0.0.1:'+server.address().port+'/';
  browser = spawn(browserPath,['--headless=new','--disable-gpu','--disable-extensions','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
  let port;
  for(let i=0;i<100&&!port;i++){try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0];}catch{await sleep(100);}}
  assert.ok(port);
  const endpoint='http://127.0.0.1:'+port+'/json';
  const first=(await (await fetch(endpoint+'/list')).json()).find(x=>x.type==='page');
  const second=await (await fetch(endpoint+'/new?about:blank',{method:'PUT'})).json();
  const h=await connect(first), g=await connect(second);
  await h.send('Emulation.setDeviceMetricsOverride',{width:1280,height:800,mobile:false,deviceScaleFactor:1});
  await g.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,mobile:true,deviceScaleFactor:1});
  const hasRuntime = p => p.requests.some(x=>new URL(x).pathname.endsWith('/'+scenarioEntry));
  const ready = selector => '!!document.querySelector('+JSON.stringify(selector)+')';
  const click = (p,selector) => p.evalJs('document.querySelector('+JSON.stringify(selector)+').click(); true');
  const submitName = (p,name) => p.evalJs('document.querySelector("input[name=displayName]").value='+JSON.stringify(name)+'; document.querySelector("form").requestSubmit(); true');
  const revision = (p,r) => p.wait('document.querySelector(".game-runtime")?.dataset.revision==='+JSON.stringify(String(r)));
  const enabled = (p,selector) => p.wait('!!document.querySelector('+JSON.stringify(selector)+')&&!document.querySelector('+JSON.stringify(selector)+').disabled');
  await h.send('Page.navigate',{url:home});
  await h.wait(ready('[data-game-id="signal-grid"]'));
  assert.equal(hasRuntime(h),false);
  await click(h,'[data-game-id="signal-grid"] a');
  await h.wait(ready('form.room-form'));
  assert.equal(hasRuntime(h),false);
  await submitName(h,'Host UI');
  await h.wait(ready('.occupancy'));
  await h.wait('document.querySelector(".occupancy").textContent.startsWith("1/2")');
  const invite=await h.evalJs('document.querySelector("input[readonly]").value');
  const startButton='[...document.querySelectorAll("button")].find(b=>b.textContent==="Chơi")';
  assert.equal(await h.evalJs(startButton+'.disabled'),true);
  await g.send('Page.navigate',{url:invite});
  await g.wait(ready('form.room-form'));
  assert.equal(hasRuntime(g),false,'no runtime before guest auth');
  await submitName(g,'Guest UI');
  await g.wait(ready('.occupancy'));
  await h.wait('!'+startButton+'.disabled');
  await g.wait('document.querySelector(".occupancy").textContent.startsWith("2/2")');
  assert.equal(hasRuntime(h),true);
  await g.wait('document.body.textContent.includes("Chờ chủ phòng bắt đầu")');
  assert.equal(hasRuntime(g),true);
  await h.evalJs(startButton+'.click(); true');
  await Promise.all([revision(h,0),revision(g,0)]);
  assert.equal(await h.evalJs('document.querySelector(".game-runtime").dataset.outcome'),'setup');
  assert.equal(await g.evalJs('document.querySelector("[data-action=pulse]").disabled'),true);
  await enabled(h,'[data-action="setup-list"]');
  await click(h,'[data-action="setup-list"]');
  await h.wait('document.querySelector(".game-runtime dialog").open');
  await click(h,'[data-action="setup-option-7"]');
  await Promise.all([revision(h,1),revision(g,1)]);
  assert.equal(await h.evalJs('document.querySelectorAll("[data-cell]")[7].classList.contains("selected")'),true);
  assert.equal(await g.evalJs('document.querySelectorAll("[data-cell]")[7].classList.contains("selected")'),false);
  assert.equal(await g.evalJs('document.querySelectorAll("[data-setup-status=submitted]").length'),1);
  await h.send('Page.reload');
  await revision(h,1);
  assert.equal(await h.evalJs('document.querySelectorAll("[data-cell]")[7].classList.contains("selected")'),true);
  await enabled(g,'[data-cell="8"]');
  await click(g,'[data-cell="8"]');
  await Promise.all([revision(h,2),revision(g,2)]);
  await h.wait('!!document.querySelector("[data-setup-status=processing]")');
  assert.equal(await h.evalJs('document.querySelector("[data-action=pulse]").disabled'),true);
  await enabled(h,'[data-action="pulse"]');
  assert.equal(await h.evalJs('document.querySelector(".game-runtime").dataset.outcome'),'playing');
  assert.equal(await g.evalJs('document.querySelectorAll("[data-cell]")[0].disabled'),true);
  const noOverflow = p => p.evalJs('document.documentElement.scrollWidth <= document.documentElement.clientWidth');
  assert.equal(await noOverflow(h),true); assert.equal(await noOverflow(g),true);
  await enabled(h,'[data-action="pulse"]'); await click(h,'[data-action="pulse"]');
  await click(h,'[data-cell="0"]');
  await Promise.all([revision(h,3),revision(g,3)]);
  const original=await h.evalJs('document.querySelector(".game-runtime").dataset.signal');
  assert.equal(await g.evalJs('document.querySelector(".game-runtime").dataset.signal'),original);
  await enabled(h,'[data-action="undo"]'); await click(h,'[data-action="undo"]');
  await Promise.all([revision(h,4),revision(g,4)]);
  assert.equal(await g.evalJs('document.querySelector(".game-runtime").dataset.signal'),'0');
  await enabled(h,'[data-cell="1"]'); await click(h,'[data-cell="1"]');
  await Promise.all([revision(h,5),revision(g,5)]);
  assert.equal(await g.evalJs('document.querySelector(".game-runtime").dataset.signal'),original);
  assert.equal(await g.evalJs('document.querySelectorAll("[data-cell]")[0].classList.contains("activated")'),false);
  await enabled(h,'[data-action="end-turn"]'); await click(h,'[data-action="end-turn"]');
  await Promise.all([revision(h,6),revision(g,6)]);
  await enabled(g,'[data-cell="2"]'); assert.equal(await h.evalJs('document.querySelector("[data-action=undo]").disabled'),true);
  await click(g,'[data-cell="2"]');
  await Promise.all([revision(h,7),revision(g,7)]);
  const expected=String(Number(original)+1);
  assert.equal(await h.evalJs('document.querySelector(".game-runtime").dataset.signal'),expected);
  await g.send('Page.reload');
  await revision(g,7);
  assert.equal(await g.evalJs('document.querySelector(".game-runtime").dataset.signal'),expected);
  assert.equal(await noOverflow(g),true);
  assert.equal(h.faults.length+g.faults.length,0,JSON.stringify([...h.faults,...g.faults]));
  console.log('PASS two Chromium tabs (desktop + mobile viewport): game source only after join, create/share/join/start, sealed setup modal and board, hidden peer choice, reconnect in setup, ordered resolution, RNG, undo same outcome, turn gate, two-way actions, reload/resume, layout');
  await h.send('Browser.close').catch(()=>{});
} finally {
  for(const ws of sockets) if(ws.readyState===WebSocket.OPEN) ws.close();
  if(browser && browser.exitCode===null){ const exited=new Promise(resolve=>browser.once('exit',resolve)); browser.kill(); await Promise.race([exited,sleep(3000)]); browser.unref(); }
  if(server.listening)await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
  // Delete only the verified disposable Chromium profile under system temp.
  const resolvedTmp=await realpath(tmpdir()), resolvedProfile=await realpath(profile);
  const rel=relative(resolvedTmp,resolvedProfile);
  if(rel.startsWith('gamehub-lab-browser-')&&!rel.includes('..')&&!isAbsolute(rel)){
    for(let i=0;i<3;i++){try{await rm(resolvedProfile,{recursive:true,force:true});break;}catch{if(i===2)console.warn('Temporary browser profile left in system temp.');else await sleep(500);}}
  }
}
