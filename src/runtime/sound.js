/** Sound for a mounted game. Everything is drawn from code: a game hands over a bank of
 * short sounds and the layers of one looping tune; no file is loaded and nothing is recorded.
 * It follows what the page already shows and never changes a game or its timing. */
const RATE=32000,KEY='gamehub-sound',DEFAULTS=Object.freeze({music:40,effects:70,muted:false});
const level=v=>Number.isFinite(v)?Math.min(100,Math.max(0,Math.round(v))):null;
// The ear hears loudness in steps, so half the slider is about half as loud.
const gainOf=v=>(v/100)**2*1.05;
// The same noise every time, so a sound never changes between two plays.
function noiseOf(ctx,seconds,seed=7){const b=ctx.createBuffer(1,Math.floor(RATE*seconds),RATE),d=b.getChannelData(0);for(let i=0;i<d.length;i++){seed=seed*16807%2147483647;d[i]=seed/1073741823.5-1;}return b;}
/** The five strokes a bank writes with: t tone, n filtered noise, w wood, k kalimba, b bell. */
export function soundKit(ctx,out,t0,noise){
  const env=(g,t,d,v,a=.005)=>{g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+a);g.gain.exponentialRampToValueAtTime(.0004,t+Math.max(d,a+.02));};
  const t=(at,f,f2,d,v,type='sine',a)=>{const o=ctx.createOscillator(),g=ctx.createGain(),s=t0+at;o.type=type;o.frequency.setValueAtTime(f,s);if(f2!==f)o.frequency.exponentialRampToValueAtTime(f2,s+d);env(g,s,d,v,a);o.connect(g).connect(out);o.start(s);o.stop(s+d+.05);};
  const n=(at,type,f,f2,q,d,v,a)=>{const o=ctx.createBufferSource(),l=ctx.createBiquadFilter(),g=ctx.createGain(),s=t0+at;o.buffer=noise;o.loop=true;l.type=type;l.Q.value=q;l.frequency.setValueAtTime(f,s);l.frequency.exponentialRampToValueAtTime(f2,s+d);env(g,s,d,v,a);o.connect(l).connect(g).connect(out);o.start(s,at*.37%2);o.stop(s+d+.05);};
  return {t,n,w:(at,f,v=.5)=>{t(at,f,f*.8,.09,v);t(at,f*2.7,f*2.2,.04,v*.35,'triangle');},k:(at,f,v=.3)=>{t(at,f,f,.9,v);t(at,f*3,f*3,.18,v*.25);n(at,'bandpass',f*4,f*4,3,.03,v*.5);},b:(at,f,v=.2)=>{t(at,f,f,1.5,v);t(at,f*2.76,f*2.76,.7,v*.35);}};
}
/** One small room for every sound, and a limiter so many at once never crackle. */
function room(ctx,dest){
  const input=ctx.createGain(),wet=ctx.createGain(),echo=ctx.createConvolver(),limit=ctx.createDynamicsCompressor(),tail=ctx.createBuffer(2,Math.floor(ctx.sampleRate*.9),ctx.sampleRate);let seed=99;
  for(let h=0;h<2;h++){const d=tail.getChannelData(h);for(let i=0;i<d.length;i++){seed=seed*16807%2147483647;d[i]=(seed/1073741823.5-1)*Math.pow(1-i/d.length,3.2);}}
  echo.buffer=tail;wet.gain.value=.16;limit.threshold.value=-14;limit.ratio.value=5;input.connect(limit);input.connect(echo).connect(wet).connect(limit);limit.connect(dest);return input;
}
/** `bank[id]` is {draw(kit,info), gap?, duck?, hush?}: the shortest time between two plays, how long
 * the tune steps back, and sounds kept quiet after this one. `music` is {loop, layers, mixes}. */
export function createSound({bank={},music=null,storage=null,Context=globalThis.AudioContext??globalThis.webkitAudioContext,Offline=globalThis.OfflineAudioContext??globalThis.webkitOfflineAudioContext,doc=globalThis.document,now=()=>performance.now(),later=(fn,ms)=>setTimeout(fn,ms),onChange=()=>{}}={}){
  if(typeof Context!=='function')return null;
  let set={...DEFAULTS};try{const s=JSON.parse(storage?.getItem(KEY)??'null');if(s)set={music:level(s.music)??set.music,effects:level(s.effects)??set.effects,muted:s.muted===true};}catch{/* a private window keeps the defaults */}
  let ctx=null,effects=null,into=null,tune=null,noise=null,layers=null,loading=false,mix=null,disposed=false,quietUntil=0;const last=new Map();
  const hidden=()=>doc?.visibilityState==='hidden';
  function volumes(){
    if(!ctx)return;const t=ctx.currentTime;effects.gain.setTargetAtTime(set.muted?0:gainOf(set.effects),t,.02);
    const duck=now()<quietUntil;tune.gain.setTargetAtTime(set.muted||hidden()?0:gainOf(set.music)*(duck?.12:1),t,duck?.08:.5);
  }
  function mixing(){if(layers)layers.forEach((g,i)=>g.gain.setTargetAtTime(mix===null?0:music.mixes[mix]?.[i]??0,ctx.currentTime,mix===null?.3:1.2));}
  async function compose(){
    if(loading||layers||!music||!Offline||mix===null||set.muted||!set.music)return;loading=true;
    try{
      const parts=[];
      // Played twice and cut from the second round, so the end of the tune rings into its start.
      for(const draw of music.layers){const off=new Offline(1,RATE*music.loop*2,RATE),hall=room(off,off.destination),hiss=noiseOf(off,3);for(const at of [0,music.loop])draw(soundKit(off,hall,at,hiss));const all=await off.startRendering();if(disposed)return;const cut=ctx.createBuffer(1,RATE*music.loop,RATE);cut.copyToChannel(all.getChannelData(0).slice(RATE*music.loop,RATE*music.loop*2),0);parts.push(cut);}
      const at=ctx.currentTime+.1;layers=parts.map(buffer=>{const o=ctx.createBufferSource(),g=ctx.createGain();o.buffer=buffer;o.loop=true;g.gain.value=0;o.connect(g).connect(tune);o.start(at);return g;});mixing();
    }catch{/* a game without its tune is still a whole game */}
  }
  // Browsers stay silent until the first press, and a phone may pause sound after a call.
  function wake(){
    if(disposed)return;
    try{
      if(!ctx){ctx=new Context();noise=noiseOf(ctx,3);const out=ctx.createGain();effects=ctx.createGain();tune=ctx.createGain();effects.gain.value=tune.gain.value=0;out.connect(ctx.destination);effects.connect(out);tune.connect(out);into=room(ctx,effects);volumes();}
      if(ctx.state!=='running')Promise.resolve(ctx.resume()).catch(()=>{});void compose();
    }catch{ctx=null;}
  }
  const presses=['pointerup','keydown','click'],shown=()=>{volumes();if(!hidden()&&ctx&&ctx.state!=='running')Promise.resolve(ctx.resume()).catch(()=>{});};
  for(const p of presses)doc?.addEventListener?.(p,wake,true);doc?.addEventListener?.('visibilitychange',shown);
  if(globalThis.navigator?.userActivation?.hasBeenActive)wake();
  function play(id,info={}){
    const s=bank[id],t=now();if(disposed||!s||!ctx||ctx.state!=='running'||set.muted||!set.effects||hidden()&&!s.away||t<(last.get(id)??-1e9))return false;
    last.set(id,t+(s.gap??.12)*1000);for(const [other,seconds] of Object.entries(s.hush??{}))last.set(other,Math.max(last.get(other)??0,t+seconds*1000));
    if(s.duck){quietUntil=Math.max(quietUntil,t+s.duck*1000);volumes();later(()=>{if(!disposed)volumes();},s.duck*1000+20);}
    try{s.draw(soundKit(ctx,into,ctx.currentTime+.02,noise),info);return true;}catch{return false;}
  }
  function change(next){
    set={music:level(next.music)??set.music,effects:level(next.effects)??set.effects,muted:typeof next.muted==='boolean'?next.muted:set.muted};
    try{storage?.setItem(KEY,JSON.stringify(set));}catch{/* kept for this visit only */}
    volumes();if(ctx)void compose();onChange({...set});
  }
  return Object.freeze({play,change,settings:()=>({...set}),
    /** Which mix of the tune fits the table now; null stops it. */
    tune(next){const m=next===null||next===undefined||!music?.mixes[next]?null:next;if(m===mix)return;mix=m;mixing();if(ctx)void compose();},
    state:()=>({running:ctx?.state==='running',mix,ready:!!layers}),
    dispose(){if(disposed)return;disposed=true;for(const p of presses)doc?.removeEventListener?.(p,wake,true);doc?.removeEventListener?.('visibilitychange',shown);if(ctx)Promise.resolve(ctx.close?.()).catch(()=>{});ctx=null;layers=null;}});
}
