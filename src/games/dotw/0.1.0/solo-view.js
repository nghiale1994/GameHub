// Solo: one person plays two factions from one shared hand. The board, the cards and every
// control are the same as with more players; only what is said about people and rounds differs.

// "Cả nhóm" is one person here, and "người chơi" on a card means each faction.
const word=text=>text.replace(/Cả nhóm/g,'Bạn').replace(/cả nhóm/g,'bạn').replace(/Người chơi/g,'Phe').replace(/người chơi/g,'phe').replace(/trong vòng này/g,'trong lượt này').replace(/(phòng này|tạo phòng)/g,m=>m==='phòng này'?'ván này':'tạo ván');
/** Same shape, reworded: plain text, linked runs and lists alike. Ids and assets stay. */
export function soloWords(x){
  if(typeof x==='string')return word(x);
  if(Array.isArray(x))return x.map(soloWords);
  if(!x||typeof x!=='object')return x;
  return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,/^(id|key|kind|conceptId|.*[Aa]ssetId|definitionId|cards|value|max)$/.test(k)?v:soloWords(v)]));
}
export function soloWelcome(base,iconText){
  return {...base,lead:iconText('Bạn điều khiển cả hai phe Thủ vệ. Bạn thắng khi cả hai phe vào được {core-active}[Lõi|LOI_VA_CONG], theo ba bước:'),
    steps:[base.steps[0],base.steps[1].map(r=>typeof r.text==='string'?{...r,text:r.text.replace('Ván 2 người','Ván Solo')}:r),base.steps[2]],
    note:soloWords(base.note),
    tip:{title:'Tìm Thủ lĩnh trên bàn cờ',lines:['Bấm hình Thủ lĩnh trên thẻ phe. Vòng sáng hiện quanh Thủ lĩnh đó.']}};
}
/** The "Ván đấu" tab. The pictures show one example, made of cards from the game. */
export function soloFlow(rich,example,critterMoon){
  const [order,sect]=example,cell=([faction,card,habitatAssetId,ap],more)=>({assetId:'faction-flag-'+faction,...more({assetId:'card-art-'+card,habitatAssetId,ap})});
  return {lead:rich('Ván Solo là một chuỗi lượt. Mỗi lượt chỉ một phe hành động, và bạn chọn phe đó bằng lá [Thủ vệ|THU_VE_DANG_HOAT_DONG] mình dùng.'),phases:[
    {title:'Phần 1: Chọn Thủ vệ',who:rich('Bạn giữ lá của cả hai phe trong một [Tay bài|RUT_THU_VE] chung.'),steps:[
      {text:rich('Chọn 1 [Thủ vệ|THU_VE_DANG_HOAT_DONG] trong Tay bài chung. Phe của lá đó hành động lượt này. Không thể đổi lá sau khi chốt.'),
        key:rich('Hai phe không cần luân phiên: một phe có thể đi nhiều lượt liền. Thủ vệ được chọn quyết định cách [di chuyển|DI_CHUYEN] theo [hành lang|HANH_LANG], số [điểm hành động|HANH_DONG_AP] và kỹ năng của phe đó.'),
        scene:{label:'Tay bài chung có lá của cả hai phe, chọn một lá',cells:[cell(order,card=>({card,tag:'Được chọn',tone:'good'})),cell(sect,card=>({card,tag:'Giữ lại',tone:'muted'}))]}},
      {text:rich('Nếu Tay bài chung không còn lá của một phe, bạn có thể dùng lá trên cùng [Bộ bài|RUT_THU_VE] của phe đó.')},
      {text:rich('[Kỹ năng khi lật|KY_NANG_KHI_LAT]: dùng hoặc bỏ qua ngay. [Kỹ năng duy trì|KY_NANG_DUY_TRI]: tự có hiệu lực tới khi phe đó dùng Thủ vệ mới, nên cả hai phe có thể cùng có kỹ năng duy trì.')}]},
    {title:'Phần 2: Hành động',who:rich('Chỉ phe vừa dùng Thủ vệ.'),steps:[
      {text:rich('Dùng [điểm hành động|HANH_DONG_AP] để [di chuyển|DI_CHUYEN], [xây trại|XAY_TRAI], [tiêu diệt cơ giáp|TIEU_DIET_CO_GIAP] và làm các hành động khác. [Dùng vật phẩm|DUNG_VAT_PHAM]'+(critterMoon?' và [Linh trùng|LINH_TRUNG]':'')+' không tốn điểm.')},
      {text:rich('Khi bạn kết thúc lượt, phe người máy phản công bằng một [lá bài Máy|BUOC_RUT_BAI_MAY]. Sau đó bạn chọn Thủ vệ cho lượt kế tiếp.'),
        scene:{label:'Một phe đi hai lượt liền rồi tới phe kia, sau mỗi lượt là một lá bài Máy',chain:true,end:'Lượt kế tiếp',cells:[order,order,sect].map((x,i)=>cell(x,()=>({steps:[{assetId:'hud-ap',label:'Hành động'},{assetId:'pile-deck',label:'Lá bài Máy'}],tag:'Lượt '+(i+1)})))}},
      {text:rich('Khi một phe [ngã xuống|THU_VE_NGA_XUONG] vì hết sinh lực, lá mất đi được chọn ngẫu nhiên trong cả Tay bài chung.')},
      {text:rich('Khi một phe [xâm nhập Lõi|XAM_NHAP_LOI], lá của phe đó trên tay vào Đã dùng và phe đó không đi nữa. Kỹ năng duy trì của phe đó vẫn còn tới hết ván. Phe còn lại chơi tiếp.')}]}],
    end:rich('Khi một lá bài nói “người chơi”, hãy hiểu là “phe”: mỗi phe chưa vào Lõi được tính riêng. Bạn thắng khi cả hai phe đã [xâm nhập Lõi|XAM_NHAP_LOI], hoặc thua vì [vượt giới hạn cho phép|THIEU_KHO], 2 Thủ vệ cùng địa hình [ngã xuống|THU_VE_NGA_XUONG], [thảm họa độc tố|THAM_HOA_DOC_TO] hay động cơ không thể [đổi tuyến|DOI_TUYEN].')};
}
/** Before the first turn: how many of the three starting cards come from each deck. */
export function soloPlacement(placement,roster,rich){
  if(!placement?.stage)return placement;
  const [a,b]=roster,done=placement.participants.filter(p=>!p.remaining).length,next=roster.find(r=>r.id===placement.participants.find(p=>p.remaining)?.actorId);
  return {...placement,campPrompt:next?'Đặt trại khởi đầu cho '+next.name+' ('+(done+1)+'/2).':undefined,
    deal:{kind:'DEAL_SOLO_HAND',title:'Rút 3 lá cho Tay bài chung',openLabel:'Chọn cách rút',prompt:'Chọn số lá rút từ bộ bài của mỗi phe, tổng cộng 3 lá.',
      lead:[rich('Bạn chưa được xem lá nào trước khi chốt. Ba lá này vào [Tay bài|RUT_THU_VE] chung của hai phe.')],
      options:[[0,3],[1,2],[2,1],[3,0]].map(([x,y])=>({id:x+'-'+y,label:a.name+': '+x+' lá · '+b.name+': '+y+' lá',assetId:'pile-hand'}))}};
}
/** The shared hand: both factions' cards, and a deck where the hand has none of that faction. */
export function soloHand(rows,targets,described){
  const cards=rows.flatMap(({r,active,held},i)=>{
    const top='deck-top-'+i,section=r.name;
    return [...active,...held,...(targets.has(top)?[{id:top,label:'Lá trên cùng bộ bài',description:'Tay bài chung không có lá của '+r.name+'. Bạn chỉ biết đây là lá nào sau khi chốt.',assetId:'pile-deck',active:false}]:[])].map(c=>({...c,section}));
  }),count=rows.reduce((n,x)=>n+x.held.length,0);
  return {cards,count,hand:{label:'Tay bài chung ('+count+')',actionKind:'SELECT_CARD',cards,viewOnlyAllowed:true,assetId:'pile-hand'},tab:{label:'Tay bài chung',cards,pileAssetId:'pile-hand',count}};
}
