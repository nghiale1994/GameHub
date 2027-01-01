// The sounds and the tune of DOTW, chosen by the user on 2027-01-01. They are written as short
// strokes for src/runtime/sound.js; which one plays is read from public events only.
const SCALE=[1,9/8,5/4,3/2,5/3]; // support climbs a major scale without half steps
const bank={
  // Chọn
  tap:{gap:.06,draw:k=>k.w(0,620,.6)},
  // Lật lá Thủ vệ
  card:{draw:k=>{k.n(0,'bandpass',1800,5200,1.2,.16,.5,.05);k.n(.17,'highpass',2600,1800,.7,.06,.7);k.w(.18,260,.25);}},
  // Di chuyển
  step:{draw:(k,{tiles=1})=>{const ms=tiles>1?Math.min(1.5,.45+.25*tiles):.42;for(let i=0;i<tiles*2;i++){const a=i*ms/(tiles*2);k.n(a,'bandpass',i%2?900:1200,500,1.4,.1,.75);k.t(a,120,70,.08,.35);}}},
  // Tung xúc xắc sát thương
  dice:{draw:k=>[[.41,1],[.86,.6],[1.16,.38],[1.38,.22]].forEach(([a,v],i)=>{k.w(a,420+i*45,v*.7);k.n(a,'bandpass',2600,1800,2,.04,v*.5);})},
  // Tới lượt bạn
  turn:{away:true,draw:k=>{k.k(0,523,.4);k.k(.16,784,.45);}},
  // Nhận ủng hộ
  support:{draw:(k,{count=1})=>{const up=SCALE[Math.min(SCALE.length,Math.max(1,count))-1];k.k(0,659*up,.32);k.k(.09,988*up,.3);}},
  // Dọn ô nhiễm
  clean:{gap:.5,draw:k=>{k.n(0,'bandpass',500,3600,.9,.55,.5,.2);k.t(.5,700,1500,.1,.35);k.t(.64,900,1900,.09,.25);}},
  // Xây trại
  camp:{draw:k=>{[0,.17,.34].forEach((a,i)=>{k.w(a,250+i*35,.75);k.n(a,'lowpass',900,300,1,.06,.5);});[392,494,587].forEach((f,i)=>k.k(.55+i*.05,f,.28));}},
  // Hồi phục sinh lực
  heal:{gap:.3,draw:k=>[392,440,587,784].forEach((f,i)=>k.t(i*.11,f,f,.6,.2,'sine',.06))},
  // Phục hồi nhà máy
  rewild:{duck:1.6,draw:k=>{k.t(0,110,38,.6,.9);k.n(0,'lowpass',2600,160,.8,.7,.9);[.07,.19,.3].forEach((a,i)=>{k.t(a,310-i*47,250-i*40,.3,.14,'square');});[523,659,784,1047].forEach((f,i)=>k.k(.95+i*.09,f,.3));k.b(1.3,1568,.1);}},
  // Lật lá Máy
  mcard:{draw:k=>{k.t(0,92,46,.5,.9);k.n(.02,'bandpass',3200,2600,6,.03,.9);k.n(.14,'bandpass',2400,2000,6,.03,.7);k.t(.14,220,207,.4,.09,'sawtooth',.03);}},
  // Ô nhiễm lan ra
  toxic:{gap:.75,draw:k=>{k.n(0,'bandpass',3000,700,.8,.8,.6,.06);[.15,.28,.36,.52,.62].forEach((a,i)=>k.t(a,170+i*40,420+i*50,.08,.3));}},
  // Cơ giáp tới
  mech:{gap:.6,draw:k=>{[0,.26].forEach(a=>{k.t(a,135,48,.2,.9);k.n(a,'bandpass',1300,600,3,.09,.6);});k.t(.52,1180,1180,.07,.14,'square');k.t(.63,1180,1180,.07,.14,'square');}},
  // Dựng tường
  wall:{gap:.5,draw:k=>{k.n(0,'bandpass',700,1500,4,.26,.6,.05);k.t(.27,160,62,.26,.9);k.t(.27,523,515,.35,.11,'triangle');k.t(.27,741,735,.25,.08,'triangle');}},
  // Nhà máy mọc lên
  factory:{draw:k=>{[0,.13,.24,.34,.43].forEach((a,i)=>{k.t(a,90+i*5,55,.1,.7);k.n(a,'lowpass',600,250,1,.08,.5);});[147,156].forEach(f=>k.t(.58,f,f*.97,.75,.17,'sawtooth',.08));}},
  // Mất sinh lực
  hurt:{draw:k=>{k.t(0,190,62,.24,.95);k.n(0,'lowpass',1700,300,1,.12,.7);k.t(.05,311,277,.3,.11,'triangle');}},
  // Thảm họa độc tố
  disaster:{duck:1.6,draw:k=>{[0,.32].forEach(a=>k.t(a,440,620,.27,.17,'sawtooth',.03));k.t(.72,120,32,1,.6);k.n(.72,'lowpass',3200,120,.8,1.1,.45);}},
  // Thủ vệ ngã xuống
  fall:{duck:2.4,hush:{heal:3},draw:k=>{k.b(0,196,.5);k.b(.55,165,.42);k.n(.1,'bandpass',500,260,1.2,1.7,.28,.5);}},
  // Chiến thắng
  win:{duck:4,draw:k=>{[[0,392],[.16,494],[.32,587],[.48,784]].forEach(([a,f])=>k.k(a,f,.34));[196,294,392,494,587].forEach(f=>k.t(.72,f,f,2.1,.13,'triangle',.25));[1.1,1.32,1.9].forEach((a,i)=>{k.t(a,2400+i*200,3300,.08,.09);k.t(a+.1,3200,2500,.07,.08);});}},
  // Cả nhóm thua
  lose:{duck:4,draw:k=>{[[0,330],[.3,294],[.6,233]].forEach(([a,f])=>k.t(a,f,f*.985,.7,.26,'triangle',.03));k.t(.9,105,30,1.4,.42,'sawtooth',.05);}}
};
// Three layers of one 16 second tune: kalimba and birds, drums, machines.
const layers=[
 k=>{const s=[392,440,494,587,659,784];[0,2,4,3,1,2,5,3,0,1,4,2,3,1,2,0].forEach((i,b)=>{k.k(b,s[i],.2);if(b%3===1)k.k(b+.5,s[(i+2)%6],.11);});[[0,196,294],[4,165,247],[8,131,196],[12,147,220]].forEach(([a,x,y])=>{k.t(a,x,x,4.4,.13,'sine',1);k.t(a,y,y,4.4,.09,'sine',1.2);});[2.3,7.6,8.1,13.4].forEach(a=>{k.t(a,2600,3400,.09,.035);k.t(a+.13,3300,2500,.1,.03);});},
 k=>{for(let b=0;b<16;b++){k.t(b,95,50,.28,b%4?.28:.5);if(b%2)k.w(b+.5,190,.2);}[0,8].forEach(a=>k.t(a,98,98,7,.1,'triangle',2));},
 k=>{for(let b=0;b<32;b++){k.n(b/2,'bandpass',2800,2200,5,.05,b%2?.2:.34);k.t(b/2,b%8===7?78:73.4,73,.22,.16,'sawtooth',.01);}[3,11].forEach(a=>k.t(a,233,220,3.6,.055,'sawtooth',1.2));}
];
export const dotwSound=Object.freeze({bank,music:{loop:16,layers,mixes:[[.8,0,0],[.62,.7,0],[.34,.75,.6]]}});
/** What is heard when an event is shown. `seats` are the actors this player decides for. */
export function dotwEventSounds(event,seats=[]){
  const p=event?.payload??{},by=Number.isSafeInteger(p.before)&&Number.isSafeInteger(p.after)?p.after-p.before:0;
  switch(event?.kind){
    case 'SELECTION_REVEALED':return [['card']];
    case 'DECK_CARD_REVEALED':return [['mcard']];
    case 'PHASE_ENTERED':return p.phaseId==='act'&&seats.includes(p.actorId)?[['turn']]:[];
    case 'PIECE_MOVED':return [['step',{tiles:Math.max(1,(Array.isArray(p.path)?p.path.length:2)-1)}]];
    case 'PIECE_RELOCATED':return p.definitionId==='furnace'?[]:[['step',{tiles:1}]];
    case 'RANDOM_RESOLVED':return p.displayFace&&Number.isFinite(p.damage)?[['dice']]:[];
    case 'RESOURCE_CHANGED':return p.resourceId==='support'&&by>0?[['support',{count:p.after}]]:p.resourceId==='damage'&&by?[[by>0?'hurt':'heal']]:[];
    case 'CELL_COUNTER_CHANGED':return p.counterId==='pollution'?by>0?[['toxic']]:by<0&&!p.to?[['clean']]:[]:p.counterId==='mech'&&by>0?[['mech']]:[];
    case 'PIECE_PLACED':return ['camp','factory','rewild'].includes(p.definitionId)?[[p.definitionId]]:[];
    case 'EDGE_MARKER_CHANGED':return p.operation==='upsert'&&p.marker?.assetId==='wall'?[['wall']]:[];
    case 'DOTW_ENGINE_BEAT':return (p.markers??[]).some(m=>m.definitionId==='wall')?[['wall']]:[];
    case 'DOTW_TOXIC_CHANGED':return by>0?[['toxic']]:[];
    case 'DOTW_TOXIC_TRIGGERED':return [['disaster']];
    case 'CARD_MOVED':return p.displayDestination==='fallen'?[['fall']]:[];
    case 'GAME_ENDED':return [[p.outcome==='all-in-core'?'win':'lose']];
    default:return [];
  }
}
/** How tense the table is, for the tune: 0 calm, 1 when a shared counter nears its limit,
 * 2 when one more Machine card could end the game, null when there is nothing to play for. */
export function dotwTension(view,state){
  if(state?.terminal)return null;
  const cards=view?.stage?.preview?.cards??[],left=cards.filter(c=>c.left),next=left.length?left:cards;
  if(next.some(c=>c.now?.lethal))return 2;
  const close={mech:.8,wall:.8,pollution:.8,factory:.6,fallen:.5};
  return (view?.stage?.counters??[]).some(m=>m.max>0&&close[m.id]&&m.value/m.max>=close[m.id])?1:0;
}
