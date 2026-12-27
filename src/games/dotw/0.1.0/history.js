import {dotwEventLabel,dotwEventAsset,dotwLossText} from './view-bindings.js';

// Turns the played events into short lines a player can read, filter and place on
// the board. It words what the events say and never works out a rule or an outcome.
const terrain={R:'Rừng',DB:'Đồng bằng',DL:'Đầm lầy',N:'Núi',core:'Lõi'};
const items={'item-maps':'Bản đồ','item-rockets':'Tên lửa','item-bread':'Bánh mì','item-potions':'Thuốc'};
const camps={order:'camp-orange',sect:'camp-purple',council:'camp-gold',coven:'camp-blue'};
const critterAssets={coven:'critter-dragonfly',order:'critter-bee',council:'critter-ant',sect:'critter-beetle'};
const arr=x=>Array.isArray(x)?x:[];
// Bookkeeping between the steps; what they lead to has its own event.
const silent=new Set(['EFFECT_BATCH_STARTED','EFFECT_STARTED','EFFECT_COMPLETED','EFFECT_BATCH_COMPLETED','EFFECT_BATCH_ORDERED','SETUP_SHUFFLED','SETUP_DEALT','SETUP_BOARD_READY','SETUP_PLACEMENT_OPENED','SETUP_FIRST_PLAYER_OPENED','SETUP_COMPLETED','PUBLIC_SELECTION_CHANGED','DIGITAL_SELECTION_OPENED','SELECTION_SUBMITTED','SELECTION_OWN_UPDATED','DECK_DRAW_STARTED','DECK_CARD_RESOLVED','DOTW_POLLUTION_RESERVED','DOTW_TOXIC_COMPLETED','DOTW_PURSUIT','CARD_RANDOM_SELECTED','DIGITAL_PASSIVES_CHANGED','DIGITAL_HAND_FALLBACK','ORDER_CHOICE_COMMITTED','PHASE_ENTERED','FIRST_PLAYER_VOTES_RESET','DOTW_MACHINE_LOSS']);

export function dotwHistory(events,state,{roster=[]}={}){
  const w=state?.world??{},tiles=new Map(arr(w.board?.tiles).map(t=>[t.id,t])),pieces=new Map(arr(w.board?.pieces).map(p=>[p.id,p]));
  const people=new Map(roster.map(r=>[r.id,r])),name=id=>people.get(id)?.name??'Người chơi',where=id=>tiles.has(id)?'ô '+(terrain[tiles.get(id).terrainId]??'bàn cờ'):'một ô';
  const faction=id=>arr(w.publicSelection?.participants).find(p=>p.actorId===id)?.group,campAsset=id=>people.get(id)?.metrics?.find(m=>String(m.id)==='camp')?.assetId??camps[faction(id)]??null;
  const entries=[],rounds=[];let loss=null,round=0,phase='setup',active=null,effect=null,open=new Map(),number=0,acted=false;
  const solo=!!state?.solo,group=()=>!round?'Thiết lập ván':solo?'Lượt '+round+' · '+(phase==='act'?name(active):phase==='auto'?'Phe người máy phản công':'Chọn Thủ vệ'):'Vòng '+round+' · '+(phase==='act'?'Lượt của '+name(active):phase==='auto'?'Phe người máy phản công':'Chọn và lật Thủ vệ');
  function add(e,text,{asset=null,actor=null,side=null,details=[],at=[],tone=null,rank=0,key=null,drawn=null}={}){
    const machine=(side??(phase==='auto'?'machine':'defenders'))==='machine';
    const entry={id:String(++number),revision:e.revision,round,group:group(),side:phase==='setup'?'setup':machine?'machine':'defenders',actorAssetId:actor?people.get(actor)?.assetId??null:null,assetId:asset,text,details:[...details],tiles:[...new Set(at.filter(t=>tiles.has(t)))],tone,actor,drawn,filters:[...(machine?['machine']:[]),...(actor?['player-'+actor]:[])],rank,key,count:1};
    entries.push(entry);acted=true;return entry;
  }
  // One command of a player is one line; its lesser effects become details.
  function step(e,actor,text,{rank=1,detail=text,...rest}={}){
    if(phase==='auto'||!actor)return add(e,actor?name(actor)+': '+text:text,{actor,...rest});
    const key=e.revision+':'+actor,had=open.get(key);
    if(!had){const made=add(e,name(actor)+': '+text,{actor,rank,...rest});made.head=detail;open.set(key,made);return made;}
    if(rank>had.rank){if(had.rank>0||had.head!==undefined)had.details.unshift(had.head);Object.assign(had,{text:name(actor)+': '+text,assetId:rest.asset??had.assetId,rank,head:detail});}else had.details.push(detail);
    had.details.push(...arr(rest.details));had.tiles=[...new Set([...had.tiles,...arr(rest.at).filter(t=>tiles.has(t))])];if(rest.tone)had.tone=rest.tone;return had;
  }
  // Repeated steps of the Machine, such as six pollution tokens, share one line.
  const recent=(e,key)=>entries.slice(-2).find(x=>x.key===key&&x.revision===e.revision)??null;
  function repeat(e,key,textOf,{at=[],...rest}={}){
    const same=recent(e,key);
    if(same){same.count++;same.text=textOf(same.count);same.tiles=[...new Set([...same.tiles,...at.filter(t=>tiles.has(t))])];same.details.push(...arr(rest.details));return same;}
    return add(e,textOf(1),{...rest,at,key});
  }
  // Where the game stood when each step began: taking a step back returns there.
  const before=new Map();
  for(const e of events){
    if(!before.has(e.revision))before.set(e.revision,{phase,active,effect,acted});
    const p=e.payload??{},who=p.actorId??(phase==='act'?active:effect);
    if(e.kind==='PHASE_ENTERED'){
      // A turn without a deed still separates two answers of the Machine.
      if(phase==='act'&&active&&!acted)add(e,name(active)+' kết thúc lượt, không hành động',{actor:active});acted=false;
      phase=p.phaseId;active=p.actorId??active;open=new Map();effect=null;if(Number.isSafeInteger(p.round)&&p.round!==round){round=p.round;if(!rounds.includes(round))rounds.push(round);}continue;}
    if(e.kind==='EFFECT_STARTED')effect=arr(p.actorStatuses).find(x=>x.status==='processing')?.actorId??effect;
    if(e.kind==='DOTW_MACHINE_LOSS')loss=p;
    if(silent.has(e.kind))continue;
    switch(e.kind){
      case 'PUBLIC_SELECTION_FINALIZED':for(const x of arr(p.participants))add(e,name(x.actorId)+' chơi '+x.label,{actor:x.actorId,asset:people.get(x.actorId)?.flagAssetId??null});break;
      case 'SETUP_BOARD_BUILT':add(e,'Dựng bàn cờ',{details:arr(p.order).length?['Thứ tự ngồi: '+p.order.map(name).join(', ')]:[]});break;
      case 'SETUP_CAMP_CONFIRMED':add(e,name(p.actorId)+' đặt trại khởi đầu ở '+where(p.tileId),{actor:p.actorId,asset:campAsset(p.actorId),at:[p.tileId]});break;
      case 'SOLO_HAND_DEALT':add(e,'Rút tay bài đầu: '+arr(p.counts).map(x=>name(x.actorId)+' '+x.count+' lá').join(', '),{asset:'pile-hand'});break;
      case 'FIRST_PLAYER_VOTE_CHANGED':add(e,name(p.actorId)+' chọn '+name(p.candidateId)+' đi đầu',{actor:p.actorId,asset:'first-player'});break;
      case 'SELECTION_REVEALED':for(const x of arr(p.revealedCards)){const made=add(e,name(x.actorId)+' lật '+x.card.label,{actor:x.actorId,asset:x.card.habitatAssetId??'pile-hand',details:x.card.description?[x.card.description]:[]});made.head=undefined;made.rank=5;open.set(e.revision+':'+x.actorId,made);open.set('reveal:'+x.actorId,made);}break;
      case 'DOTW_REVEAL_SKIPPED':add(e,name(p.actorId)+' bỏ qua kỹ năng '+p.label,{actor:p.actorId,asset:'ability-reveal',details:['Lý do: '+p.reason]});break;
      case 'DIGITAL_REVEAL_USED':step(e,p.actorId,'dùng kỹ năng '+p.label,{rank:10,asset:'ability-reveal'});break;
      case 'DIGITAL_REVEAL_DECLINED':add(e,name(p.actorId)+' bỏ qua kỹ năng '+p.label,{actor:p.actorId,asset:'ability-reveal',details:[solo?'Bạn chọn không dùng kỹ năng này.':'Người chơi chọn không dùng kỹ năng này trong vòng.']});break;
      case 'DIGITAL_REVEAL_ACTIONS_DECLINED':add(e,name(p.actorId)+' bỏ qua Linh trùng',{actor:p.actorId,asset:critterAssets[faction(p.actorId)]??null,details:['Vẫn dùng được trong lượt của mình.']});break;
      case 'DOTW_CRITTER_USED':step(e,p.actorId,'dùng '+p.label,{rank:10,asset:critterAssets[p.critter]??null});break;
      case 'DOTW_ABILITY_BORROWED':step(e,p.actorId,'mượn kỹ năng '+p.label+' của '+name(p.fromActorId),{rank:11,asset:'ability-reveal'});break;
      case 'MACHINE_CARD_PEEKED':step(e,who,'xem lá Máy kế tiếp: '+(p.card?.label??''),{rank:3,asset:'pile-deck',details:p.card?.description?[p.card.description]:[]});break;
      case 'ROSTER_HAND_DRAWN':step(e,p.actorId,'rút '+p.count+' lá Thủ vệ',{asset:'pile-hand'});break;
      case 'DIGITAL_HAND_REFILLED':break;
      case 'TURN_ORDER_CHANGED':add(e,'Thứ tự lượt: '+arr(p.order).map(name).join(' → '),{asset:'first-player'});break;
      case 'RESOURCE_CHANGED':{
        const up=p.after>p.before,change=p.before+' → '+p.after;
        if(items[p.resourceId])step(e,p.actorId,(p.exchanged?up?'đổi lấy ':'đem đổi ':up?'nhận ':'dùng ')+items[p.resourceId],{rank:up?4:3,asset:p.resourceId});
        else if(p.resourceId==='critter'){if(up)step(e,p.actorId,'Linh trùng dùng được',{rank:1,asset:critterAssets[faction(p.actorId)]??null});}
        else if(p.resourceId==='damage'){if(up)step(e,p.actorId,'sinh lực '+(4-p.before)+' → '+(4-p.after),{rank:phase==='act'?2:3,asset:'hud-hp',tone:'danger'});else step(e,p.actorId,'hồi phục, sinh lực '+(4-p.before)+' → '+(4-p.after),{rank:5,asset:'hud-hp'});}
        else if(p.resourceId==='ap'){
          const shown=phase==='reveal'?open.get('reveal:'+p.actorId):null;
          // Unused points are cleared when a turn or a round ends; that is not a deed.
          if(shown)shown.details.push('Điểm hành động: '+p.after);else if(phase==='act'&&p.after!==0||open.has(e.revision+':'+p.actorId))step(e,p.actorId,'điểm hành động '+change,{rank:0,asset:'hud-ap'});
        }else if(p.resourceId==='support')step(e,p.actorId,'ủng hộ '+change,{rank:1,asset:'hud-support'});
        break;}
      case 'RANDOM_RESOLVED':step(e,who,dotwEventLabel(e).replace(/^X/,'x'),{rank:0,asset:dotwEventAsset(e),...(p.damage>0?{tone:'danger'}:{})});break;
      case 'PIECE_MOVED':step(e,who,'di chuyển đến '+where(p.to),{rank:6,asset:people.get(who)?.assetId??null,at:[p.from,p.to],details:arr(p.path).length>2?['Đường đi: '+p.path.map(t=>terrain[tiles.get(t)?.terrainId]??'?').join(' → ')]:[]});break;
      case 'PIECE_RELOCATED':{const piece=pieces.get(p.pieceId),kind=p.definitionId??piece?.definitionId;
        if(kind==='furnace')add(e,'Lò nung chuyển đến '+where(p.to),{asset:'furnace',at:[p.to]});
        else step(e,piece?.ownerId??who,kind==='camp'?'chuyển trại đến '+where(p.to):'thủ lĩnh dịch chuyển đến '+where(p.to),{rank:6,asset:kind==='camp'?campAsset(piece?.ownerId):people.get(piece?.ownerId)?.assetId??null,at:[p.from,p.to]});break;}
      case 'PIECE_PLACED':if(phase==='setup'||!round)break;
        if(p.definitionId==='camp')step(e,p.ownerId??who,'xây trại ở '+where(p.tileId),{rank:7,asset:campAsset(p.ownerId??who),at:[p.tileId]});
        else if(p.definitionId==='factory')add(e,'Máy xây nhà máy ở '+where(p.tileId),{asset:'factory',at:[p.tileId],tone:'danger'});
        else if(p.definitionId==='rewild')step(e,who,'phục hồi nhà máy ở '+where(p.tileId),{rank:8,asset:'rewild',at:[p.tileId]});break;
      case 'PIECE_REMOVED':break;
      case 'EDGE_MARKER_CHANGED':if(!round)break;if(p.marker?.definitionId==='wall'&&phase!=='auto')step(e,who,p.repaired?'gỡ dấu đục lỗ khỏi tường':'đục lỗ tường',{rank:6,asset:p.repaired?'wall':'hud-breach',at:[p.marker.from,p.marker.to]});break;
      case 'CELL_COUNTER_CHANGED':{const n=Math.abs(p.after-p.before),mech=p.counterId==='mech',asset=mech?'mech':'pollution';
        if(p.moved){if(p.after>p.before)step(e,who,'dời '+n+' '+(mech?'cơ giáp':'ô nhiễm')+' đến '+where(p.tileId),{rank:3,asset,at:[p.from,p.tileId]});break;}
        if(phase==='auto'){
          if(p.to==='toxic')repeat(e,'to-toxic',k=>k+' ô nhiễm của nhà máy chuyển lên thang độc tố',{asset,at:[p.tileId]});
          else if(p.to)repeat(e,'pursuit',k=>k+' cơ giáp truy đuổi Thủ lĩnh',{asset,at:[p.to]});
          else if(p.from)repeat(e,'spread',k=>'Lò nung phát tán '+k+' ô nhiễm',{asset,at:[p.tileId]});
          else if(mech&&p.after>p.before)repeat(e,'mech',k=>'Máy triển khai '+k+' cơ giáp',{asset,at:[p.tileId]});
          else if(!mech&&p.after>p.before)repeat(e,'pollution',k=>'Thêm '+k+' ô nhiễm',{asset,at:[p.tileId]});
        }else if(p.from)repeat(e,'spread',k=>'Lò nung phát tán '+k+' ô nhiễm',{asset,at:[p.tileId]});
        else if(round&&p.after<p.before)step(e,who,mech?'tiêu diệt '+n+' cơ giáp ở '+where(p.tileId):'dọn '+n+' ô nhiễm ở '+where(p.tileId),{rank:6,asset,at:[p.tileId]});
        else if(round)step(e,who,mech?'kéo '+n+' cơ giáp về '+where(p.tileId):'thêm '+n+' ô nhiễm ở '+where(p.tileId),{rank:7,asset,at:[p.tileId]});
        break;}
      case 'DECK_CARD_REVEALED':add(e,(p.sequenceId==='factory'?'Lá Nhà máy: ':p.sequenceId==='machine-child'?'Rút thêm lá Máy: ':'Lá Máy: ')+(p.card?.label??''),{side:'machine',asset:p.sequenceId==='factory'?'factory':'engine-profile',details:p.card?.description?[p.card.description]:[],tone:'card',drawn:p.sequenceId==='machine'?{definitionId:p.card?.definitionId??null,who:name(active)}:null});break;
      case 'DECK_REFILLED':add(e,p.sequenceId==='factory'?'Xáo lại bộ bài Nhà máy':'Xáo lại bộ bài Máy',{side:'machine',asset:'pile-deck'});break;
      case 'DOTW_DIRECTION_CHANGED':add(e,'Máy đổi hướng: '+(p.direction==='RIGHT'?'Phải':'Trái'),{asset:'engine-profile'});break;
      case 'DOTW_ENGINE_BEAT':{const walls=arr(p.markers).filter(m=>m.definitionId==='wall'),engines=arr(p.markers).filter(m=>m.definitionId==='engine');add(e,'Hai động cơ tiến một nhịp, để lại '+walls.length+' đoạn tường',{asset:'wall',at:engines.flatMap(m=>[m.from,m.to])});break;}
      case 'DOTW_ENCLOSURES_FROZEN':if(arr(p.tiles).length)add(e,p.tiles.length+' ô bị bao kín, sẽ có nhà máy',{asset:'factory',at:p.tiles});break;
      case 'DOTW_TOXIC_CHANGED':{const same=recent(e,'toxic');if(same){same.toxic.push(p.after);same.text='Thang độc tố: '+same.toxic.join(' → ');}else add(e,'Thang độc tố: '+p.before+' → '+p.after,{asset:'hud-toxic',key:'toxic'}).toxic=[p.before,p.after];break;}
      case 'DOTW_TOXIC_TRIGGERED':add(e,'Thảm họa độc tố: 6 ô nhiễm phát tán từ lò nung',{asset:'hud-toxic',at:[p.furnace],tone:'danger'});break;
      case 'DOTW_SURVEILLANCE_EXHAUSTED':add(e,name(p.actorId)+' đưa '+p.count+' Thủ vệ vào Đã dùng',{actor:p.actorId,asset:'pile-used'});break;
      case 'CARD_MOVED':if(p.displayDestination==='fallen')step(e,p.actorId,'mất Thủ vệ '+(p.label??''),{rank:9,asset:'pile-fallen',tone:'danger',details:terrain[p.habitat]?['Địa hình của Thủ vệ: '+terrain[p.habitat]]:[]});break;
      case 'ACTOR_RETIRED':step(e,p.actorId,'đã vào Lõi',{rank:9,asset:'status-goal'});break;
      case 'DOTW_CORE_RESTORED':add(e,'Lõi đã được phục hồi',{side:'defenders',asset:'core-restored',at:['core']});break;
      case 'GAME_ENDED':add(e,p.outcome==='all-in-core'?'Chiến thắng: mọi phe đã vào Lõi':(solo?'Bạn đã thua. ':'Cả nhóm thua. ')+(dotwLossText(p.outcome,loss)??''),{side:p.outcome==='all-in-core'?'defenders':'machine',asset:p.outcome==='all-in-core'?'status-goal':'hud-toxic',tone:p.outcome==='all-in-core'?'good':'danger'});break;
      case 'UNDONE':{const undone=entries.filter(x=>x.revision===p.revision),of=undone.find(x=>x.actor)?.actor??active,actor=solo?of:p.actorId??of;for(const x of undone)x.tone='undone';const back=before.get(p.revision);if(back)({phase,active,effect,acted}=back);open=new Map();add(e,name(actor)+' quay lại bước '+(actor===of?'trước':'của '+name(of)),{actor});break;}
      default:{const text=dotwEventLabel(e);if(text&&text!==e.kind)add(e,text,{asset:dotwEventAsset(e)});}
    }
  }
  // The last Machine card and what followed until a Defender did something again.
  const at=entries.findLastIndex(x=>x.drawn),after=at<0?[]:entries.slice(at+1),stop=after.findIndex(x=>x.side!=='machine'),lines=(stop<0?after:after.slice(0,stop)).filter(x=>x.tone!=='undone');
  const lastDraw=at<0?null:{...entries[at].drawn,lines:lines.reduce((out,x)=>{const text=x.text.replace(/\s+/g,' ').trim(),same=out.at(-1);if(same?.text===text)same.times++;else out.push({assetId:x.assetId,text,tone:x.tone,times:1});return out;},[]).map(({times,...x})=>times>1?{...x,text:x.text+' (×'+times+')'}:x)};
  return {lastDraw,...(solo?{roundName:'Lượt'}:{}),entries:entries.map(({id,round,group,side,actorAssetId,assetId,text,details,tiles,tone,filters})=>({id,round,group,side,actorAssetId,assetId,text:text.replace(/\s+/g,' ').trim(),details:details.filter(Boolean).map(d=>d[0].toUpperCase()+d.slice(1)),tiles,tone,filters})),rounds,
    filters:[{id:'all',label:'Tất cả'},...roster.map(r=>({id:'player-'+r.id,label:r.name,assetId:r.flagAssetId})),{id:'machine',label:'Phe người máy',assetId:'engine-profile'}]};
}
