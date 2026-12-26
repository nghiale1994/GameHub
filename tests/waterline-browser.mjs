import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, isAbsolute } from 'node:path';
import { createPreviewServer } from '../scripts/serve.mjs';
import { createRoomService } from '../server/room-service.mjs';
import { lobbyPolicies } from '../server/lobby-policies.mjs';
import { waterlineRelease,createWaterline } from '../packages/games/waterline/authority.js';
// Optional real browser test: not part of default local-only testing.
if (process.env.GAMEHUB_ALLOW_BROWSER_TEST !== '1') throw new Error('Browser verification is opt-in: the installed Chromium may send vendor telemetry. Use npm test for local-only tests.');
const scenarioEntry='games/waterline/1.0.0/entry.js';

const browserPath = process.env.DOTW_BROWSER ?? [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe'
].find(existsSync);
if (!browserPath) throw new Error('Set DOTW_BROWSER to installed Chromium executable');
const profile = await mkdtemp(join(tmpdir(), 'waterline-game-browser-'));
const catalog=JSON.parse(await readFile(new URL('../src/catalog/games.json',import.meta.url),'utf8'));
const server=createPreviewServer({roomService:createRoomService({catalog,policies:lobbyPolicies,releases:[
  {...waterlineRelease,createEngine:input=>createWaterline({...input,randomIndex:()=>0})}
]})});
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
  await h.wait(ready('[data-game-id="waterline"]'));
  assert.equal(hasRuntime(h),false);
  await click(h,'[data-game-id="waterline"] a');
  await h.wait(ready('form.room-form'));
  assert.equal(hasRuntime(h),false);
  await h.evalJs('document.querySelectorAll("form select")[1].value="1"; true');
  await submitName(h,'Host UI');
  await h.wait(ready('.occupancy'));
  await h.wait('document.querySelector(".occupancy").textContent.startsWith("1/2")');
  const invite=await h.evalJs('document.querySelector("input[readonly]").value');
  const startButton='[...document.querySelectorAll("button")].find(b=>b.textContent==="Chơi")';
  assert.equal(await h.evalJs(startButton+'.disabled'),true);
  await g.send('Page.navigate',{url:invite});
  await g.wait(ready('form.room-form'));
  assert.equal(hasRuntime(g),false,'no runtime before auth');
  await submitName(g,'Guest UI');await g.wait(ready('.occupancy'));
  await h.wait('!'+startButton+'.disabled');
  assert.equal(hasRuntime(h),true);
  await g.wait('document.body.textContent.includes("Chờ chủ phòng bắt đầu")');assert.equal(hasRuntime(g),true);
  await h.evalJs(startButton+'.click(); true');
  await Promise.all([revision(h,0),revision(g,0)]);
  assert.equal(await h.evalJs('document.querySelectorAll(".wl-tile").length'),25);
  assert.equal(await g.evalJs('document.querySelector(".game-runtime").dataset.phase'),'setup');
  const noOverflow=p=>p.evalJs('document.documentElement.scrollWidth <= document.documentElement.clientWidth');
  assert.equal(await noOverflow(h),true);assert.equal(await noOverflow(g),true);
  await enabled(h,'[data-action="choose-role"]');await click(h,'[data-action="choose-role"]');
  await h.wait('document.querySelector(".game-runtime dialog").open');await click(h,'[data-action="role-engineer"]');
  await Promise.all([revision(h,1),revision(g,1)]);
  assert.equal(await g.evalJs('document.querySelectorAll(".wl-person")[0].textContent.includes("Đã chọn kín")'),true);
  assert.equal(await g.evalJs('document.querySelectorAll(".wl-person")[0].textContent.includes("Kỹ thuật")'),false);
  await enabled(g,'[data-action="choose-role"]');await click(g,'[data-action="choose-role"]');
  await g.wait('document.querySelector(".game-runtime dialog").open');await click(g,'[data-action="role-engineer"]');
  await Promise.all([revision(h,2),revision(g,2)]);
  assert.equal(await h.evalJs('document.querySelector(".game-runtime").dataset.phase'),'action');
  let rev=2;
  const sync=async()=>{rev++;await Promise.all([revision(h,rev),revision(g,rev)]);};
  async function target(p,kind,cell){
    const action='[data-action="'+kind+'"]', target='[data-cell="'+cell+'"]';
    await enabled(p,action);await click(p,action);await enabled(p,target);await click(p,target);await sync();
  }
  async function simple(p,kind){const action='[data-action="'+kind+'"]';await enabled(p,action);await click(p,action);await sync();}
  await target(h,'pump',7);
  assert.equal(await g.evalJs('document.querySelectorAll(".wl-tile")[7].dataset.stress'),'2');
  await simple(h,'undo');
  await target(h,'repair',7);
  await target(h,'repair',17);
  await target(h,'repair',17);
  await simple(h,'end_turn');
  await target(g,'repair',11);await target(g,'repair',13);await target(g,'move',11);
  await simple(g,'end_turn');
  await h.wait('document.querySelector(".game-runtime").dataset.round==="2"');
  // Reload with committed progress, then play on from both seats to a genuine terminal.
  await g.send('Page.reload');await revision(g,rev);
  await simple(h,'end_turn');
  await target(g,'repair',10);
  await simple(g,'end_turn');
  for(const p of [h,g]){
    await p.wait('document.querySelector(".game-runtime").dataset.phase==="won"');
    await p.wait('!document.querySelector(".wl-result").hidden');
    assert.equal(await p.evalJs('document.querySelector(".game-runtime").dataset.connected'),'true');
    assert.equal(await noOverflow(p),true);
  }
  assert.equal(h.faults.length+g.faults.length,0,JSON.stringify([...h.faults,...g.faults]));
  console.log('PASS Waterline full browser win: catalog/lazy load, create/share/join/start, private role setup, grid/action/legal guidance, RNG+undo, storm, turn transfer, reload, terminal victory; desktop/mobile viewport');
  await h.send('Browser.close').catch(()=>{});
} finally {
  for(const ws of sockets) if(ws.readyState===WebSocket.OPEN) ws.close();
  if(browser && browser.exitCode===null){ const exited=new Promise(resolve=>browser.once('exit',resolve)); browser.kill(); await Promise.race([exited,sleep(3000)]); browser.unref(); }
  if(server.listening)await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
  // Delete only the verified disposable Chromium profile under system temp.
  const resolvedTmp=await realpath(tmpdir()), resolvedProfile=await realpath(profile);
  const rel=relative(resolvedTmp,resolvedProfile);
  if(rel.startsWith('waterline-game-browser-')&&!rel.includes('..')&&!isAbsolute(rel)){
    for(let i=0;i<3;i++){try{await rm(resolvedProfile,{recursive:true,force:true});break;}catch{if(i===2)console.warn('Temporary browser profile left in system temp.');else await sleep(500);}}
  }
}
