// The Machine side of the player list, and the help tab that explains the screen.
// Both only word and count what the state already shows; nothing here works out a rule.
const arr=x=>Array.isArray(x)?x:[];

export const machineKinds=['reboot','pollution','mechs','construction'];
const kindLabels={reboot:'Khởi động lại',pollution:'Ô nhiễm',mechs:'Cơ giáp',construction:'Xây dựng'};
const kindArt={reboot:['card-machine-reboot','engine-profile'],pollution:['card-machine-pollution','pollution'],mechs:['card-machine-mechs','mech'],construction:['card-machine-construction','wall']};
// What one card puts on the board: the least it adds, as printed on the card.
// 'warn' starts where the counter beside the board turns red (its own dangerAt); 'loss' is past the limit.
const adds={reboot:{base:{},hard:{}},pollution:{base:{pollution:6},hard:{pollution:9}},mechs:{base:{mech:2},hard:{mech:3}},construction:{base:{wall:4},hard:{wall:4,mech:1}}};
const words={reboot:{base:'Đảo hướng Máy',hard:'Đảo hướng Máy, rút thêm 1 lá'},construction:{base:'Xây nhà máy ở ô bị vây kín',hard:'Xây nhà máy ở ô bị vây kín'}};
const kindFace=type=>({assetId:kindArt[type][0],fallbackAssetId:kindArt[type][1],label:kindLabels[type]});

function kindRow(type,cards,counters){
  const of=cards.filter(c=>c.type===type),hard=of.filter(c=>c.hard===true).length,sorts=[...(of.length>hard?[false]:[]),...(hard?[true]:[])];
  return {type,...kindFace(type),count:of.length,hard,forecasts:sorts.map(isHard=>({hard:isHard,text:words[type]?.[isHard?'hard':'base']??null,
    parts:Object.entries(adds[type][isHard?'hard':'base']).flatMap(([id,n])=>{const c=counters.find(x=>x.id===id);return c?[{id,assetId:c.assetId,label:c.label,from:c.value,to:c.value+n,max:c.max,risk:c.value+n>c.max?'loss':c.value+n>=c.dangerAt?'warn':null}]:[];})}))};
}
/** left: the cards still in the Machine deck, in no order. counters: the figures beside the board. */
export function machinePanel({left,total,factoriesLeft,counters,board,ended}){
  const factory=counters.find(x=>x.id==='factory'),furnace=arr(board?.pieces).find(p=>p.definitionId==='furnace'),engines=arr(board?.edgeMarkers).filter(m=>m.definitionId==='engine');
  return {next:ended?null:{left:left.length,total,rows:machineKinds.map(type=>kindRow(type,left,counters))},
    factories:factory?{assetId:'factory',label:factory.label,value:factory.value,max:factory.max,left:factoriesLeft}:null,
    locate:[...(furnace?[{id:'furnace',label:'Tìm lò nung',assetId:'furnace',at:[{tileId:furnace.tileId,pieceId:furnace.id}]}]:[]),
      ...(engines.length?[{id:'engines',label:'Tìm hai động cơ',assetId:'engine-profile',at:engines.map(m=>({tileId:m.from,markerId:m.id}))}]:[])]};
}

/** The four kinds of Machine card, for the round tab. */
export const machineKindNotes=rich=>[
  {...kindFace('reboot'),text:rich('Đảo [hướng Máy|HUONG_MAY].')},
  {...kindFace('pollution'),text:rich('[Phát tán|PHAT_TAN_O_NHIEM] 6 ô nhiễm từ lò nung.')},
  {...kindFace('mechs'),text:rich('Mỗi động cơ [triển khai|TRIEN_KHAI_CO_GIAP] 1 cơ giáp, rồi cơ giáp [truy đuổi|TRUY_DUOI] các Thủ lĩnh.')},
  {...kindFace('construction'),text:rich('Hai động cơ [tiến 2 nhịp|TIEN_NHIP] và dựng tường, rồi [xây nhà máy|XAY_NHA_MAY] ở mỗi ô bị vây kín.')}];

const grounds=[
  {label:'Rừng',faction:'The Order',flag:'faction-flag-order',tile:'terrain-forest',icon:'habitat-forest-maple-r6'},
  {label:'Núi',faction:'The Sect',flag:'faction-flag-sect',tile:'terrain-mountain',icon:'habitat-mountain'},
  {label:'Đồng bằng',faction:'The Council',flag:'faction-flag-council',tile:'terrain-plains',icon:'habitat-plains-rice-r6'},
  {label:'Đầm lầy',faction:'The Coven',flag:'faction-flag-coven',tile:'terrain-wetland',icon:'habitat-wetland'}];
/** The terrain rule in pictures: a short version, and one picture beside each line of the full rule text. */
export const terrainTopic=rich=>{
  const [forest,mountain]=grounds,path=(...stops)=>[{assetId:forest.tile,pieceAssetId:'portrait-boar'},...stops.map(stop=>({assetId:forest.tile,stop}))];
  const factions={badge:'Bốn phe',label:'địa hình phe của mỗi phe, hình trên ô và biểu tượng trên lá',cells:grounds.map(g=>({assetId:g.flag,steps:[{assetId:g.tile,label:''},{assetId:g.icon,label:g.label}],tag:g.faction}))};
  const deck={badge:'Ví dụ: The Order',label:'bộ 12 lá theo địa hình, 6 lá Rừng và 2 lá mỗi địa hình còn lại',cells:grounds.map((g,i)=>({steps:[{assetId:g.icon,label:g.label}],tag:i?'2 lá':'6 lá',tone:i?'muted':'good'}))};
  const reach={label:'đi qua hai ô Rừng: Thủ vệ Rừng cần 1 lần đi, Thủ vệ Núi cần 2 lần',cells:[],trails:[{assetId:forest.icon,label:'Thủ vệ Rừng',tiles:path(undefined,1),cost:'1 lần đi',tone:'good'},{assetId:mountain.icon,label:'Thủ vệ Núi',tiles:path(1,2),cost:'2 lần đi',tone:'muted'}]};
  const camp={badge:'Ví dụ: The Order, Thủ vệ Núi',label:'phe Rừng dùng Thủ vệ Núi: xây trại được ở ô Rừng, không xây được ở ô Núi',cells:[],trails:[forest,mountain].map((g,i)=>({assetId:g.icon,label:'Ô\u00a0'+g.label,tiles:[{assetId:g.tile,pieceAssetId:i?'portrait-boar':'camp-orange'}],cost:i?'Không xây được':'Xây được trại',tone:i?'bad':'good'}))};
  const fallen={label:'một lá Núi của The Order và một lá Núi của The Council cùng ngã xuống thì thua',cells:[...[grounds[0],grounds[2]].map(g=>({assetId:g.flag,steps:[{assetId:mountain.icon,label:'Lá Núi'}],tag:'Ngã xuống',tone:'muted'})),{assetId:'pile-fallen',steps:[{assetId:mountain.icon,label:'2/2'}],tag:'Thua',tone:'bad'}]};
  return {lead:rich('Địa hình trên lá Thủ vệ giúp bạn đi xa. Địa hình phe cho biết bạn được xây trại ở đâu.'),
    overview:[
      {text:rich('Có bốn loại địa hình. Mỗi phe có một địa hình phe cố định.'),scene:factions},
      {text:rich('Trong một lần [di chuyển|DI_CHUYEN], [Thủ vệ đang hoạt động|THU_VE_DANG_HOAT_DONG] đi được nhiều ô liền nhau có cùng địa hình với lá đó. Đó là [hành lang|HANH_LANG].'),
        key:rich('Trước khi chọn Thủ vệ, hãy nhìn đường bạn cần đi trên bản đồ. Lá có địa hình trùng với đường đó giúp tiết kiệm [điểm hành động|HANH_DONG_AP].'),scene:reach},
      {text:rich('Bạn chỉ [xây trại|XAY_TRAI] được ở ô có địa hình phe, dù Thủ vệ đang hoạt động có địa hình nào.'),scene:camp}],
    // In the order of the rule's lines.
    scenes:[factions,deck,reach,camp,fallen]};
};

const figure=(id,value,max,assetId,label,dangerAt)=>({id,value,max,assetId,label,...(dangerAt?{dangerAt}:{})});
// One made-up moment of a game. Its figures agree with each other in all three pictures.
const example=[figure('mech',7,20,'mech','Cơ giáp',19),figure('wall',12,34,'wall','Tường',31),figure('pollution',22,30,'pollution','Ô nhiễm',25),figure('factory',1,3,'factory','Nhà máy',3)];
const exampleLeft=[{type:'pollution',hard:false},{type:'mechs',hard:false},{type:'construction',hard:false},{type:'construction',hard:true}];

/** The "Giao diện" tab: the board, a faction card and the Machine side, each with a numbered example. */
export function screenGuide(rich,options={}){const older=olderGuide(rich,options);return {...older,stage:stageGuide(rich,older,options)};}
/** The same tab for the one-screen layout: the picture follows that screen, the legend and the Machine part stay. */
function stageGuide(rich,older,{critterMoon=false,solo=false}){
  const everyone=solo?'bạn':'cả nhóm',[map,,machine]=older.parts,hp=[1,1,1,0].map(on=>({assetId:'hud-hp',off:!on}));
  return {lead:rich('Bấm vào con số, hình hoặc nút trong ván để đọc chú thích. Chữ gạch chân mở luật. Hình dưới đây chỉ là ví dụ.'),parts:[
    {id:'board',title:'Phần trên và bàn chơi',scene:{kind:'stage',label:'Thanh lượt ở trên, bộ đếm của Máy, bàn chơi, mục tiêu và '+(solo?'phe còn lại':'đồng đội'),rows:map.scene.rows,rowsMark:4,groups:[
      {mark:1,area:'track',art:[{assetId:'portrait-boar',face:true}],text:'Lượt của '+(solo?'The Order':'bạn'),after:[{assetId:'mech'},...(solo?[]:[{assetId:'portrait-bear',face:true},{assetId:'mech'}])]},
      {mark:2,area:'counters',metrics:[...example,figure('toxic',3,6,'hud-toxic','Thang độc tố'),figure('rewild',1,12,'rewild','Dấu phục hồi'),figure('fallen',1,2,'pile-fallen','Ngã xuống'),{id:'direction',value:'Trái',assetId:'engine-profile',label:'Hướng Máy'}]},
      {mark:3,area:'goals',lines:['Xây trại 2/6','Vào Lõi']},{mark:5,area:'menu',lines:['☰']},
      {mark:6,area:'mate',art:[{assetId:'portrait-bear',face:true}],metrics:[figure('support',1,2,'hud-support','Ủng hộ'),figure('camp',2,6,'camp-purple','Trại'),figure('breach',1,6,'hud-breach','Tường đã đục')]}]},
      items:[
        {mark:1,text:rich('Thứ tự lượt: ai đang đi, ai đi tiếp. Sau mỗi '+(solo?'lượt':'người')+', Máy [rút một lá|BUOC_RUT_BAI_MAY]. Bấm một mặt: Thủ lĩnh đó trên bàn nhấp nháy, thanh dưới hiện Thủ vệ đang hoạt động, chỉ số và vật phẩm của người đó; bấm hình lớn ở thanh dưới để vòng sáng chỉ ô người đó đang đứng. Thanh dài thì vuốt ngang để xem tiếp.'+(solo?'':' Mặt mờ có chấm đỏ là người đang mất kết nối.'))},
        {mark:2,text:rich('Bộ đếm của Máy. Mỗi số có một [giới hạn|THIEU_KHO], vượt quá thì '+everyone+' thua. Nền đỏ là sắp tới giới hạn. Dòng cuối là [hướng Máy|HUONG_MAY]. Bấm một dòng để đọc ý nghĩa.')},
        {mark:3,text:rich('Mục tiêu: [xây đủ trại|XAY_TRAI], rồi [xâm nhập Lõi|XAM_NHAP_LOI].')},
        {mark:4,text:rich('Bàn chơi. Ô viền vàng là chỗ bấm được. Khi bạn chọn Thủ vệ, ô viền trắng là nơi Thủ vệ đó đi 1 điểm là tới.')},
        {mark:5,text:rich('Menu: Hướng dẫn, Lịch sử, Phe người máy, âm thanh và phòng chơi.'+(solo?'':' Chấm đỏ trên nút này báo có người mất kết nối; mở Menu để biết là ai.'))},
        {mark:6,text:rich((solo?'Phe còn lại':'Đồng đội')+': sinh lực, Thủ vệ, ủng hộ, trại, tường đã đục và vật phẩm. '+'Bấm từng phần để xem bài, chỉ số, vật phẩm hoặc tìm Thủ lĩnh. Trên điện thoại để dọc, bấm nút có các mặt ở cạnh phải bàn để mở danh sách Thẻ phe.')}],
      legend:{title:map.legend.title,items:map.legend.items.map(i=>i.assetId==='portrait-boar'?{...i,text:rich('Thủ lĩnh của mỗi phe.')}:i.assetId==='pollution'?{...i,text:rich('Ô nhiễm là lớp bùn xanh dâng từ đáy ô, có ghi số. Mỗi ô tối đa 3.')}:i)}},
    {id:'mine',title:'Khung của bạn',scene:{kind:'stage',label:'Thanh dưới với Thủ vệ, chỉ số, vật phẩm, hành động, bài và nút kết thúc lượt',groups:[
      {mark:1,area:'face',art:[{assetId:'portrait-boar',card:true}]},
      {mark:2,area:'figures',metrics:[figure('support',1,2,'hud-support','Ủng hộ'),figure('camp',2,6,'camp-orange','Trại'),figure('breach',1,6,'hud-breach','Tường đã đục')],after:[...hp,{assetId:'hud-ap'},{assetId:'hud-ap'}]},
      {mark:3,area:'items',art:[['item-maps',1],['item-rockets',0],['item-bread',1],['item-potions',0],...(critterMoon?[['critter-bee',1]]:[])].map(([assetId,on])=>({assetId,item:true,off:!on}))},
      {mark:4,area:'tools',tools:[{assetId:'status-active-run',text:'Di chuyển'},{assetId:'pollution',text:'Dọn ô nhiễm'},{assetId:'factory',off:true}]},
      {mark:5,area:'cards',tools:[{assetId:'pile-hand',text:'Bài'}]},{mark:6,area:'end',tools:[{text:'Kết thúc lượt'}]}]},
      items:[
        {mark:1,text:rich('[Thủ vệ đang hoạt động|THU_VE_DANG_HOAT_DONG], hoặc Thủ lĩnh khi chưa có Thủ vệ. Bấm hình: vòng sáng chỉ ô bạn đang đứng'+(solo?'. ':', chỉ bạn thấy. ')+'Trên máy tính, bấm tên để đọc lá.')},
        {mark:2,text:rich('[Ủng hộ|UNG_HO], [trại|TRAI_VA_TRAI_KHOI_DAU], tường đã [đục|DUC_LO_TUONG], [sinh lực|SAT_THUONG_VA_SINH_LUC] và [điểm hành động|HANH_DONG_AP]. Bấm để đọc ý nghĩa từng số.')},
        {mark:3,text:rich('[Vật phẩm|DUNG_VAT_PHAM]'+(critterMoon?' và [Linh trùng|LINH_TRUNG]':'')+'. Hình mờ là chưa có; bấm để biết công dụng và chỗ lấy.')},
        {mark:4,text:rich('Hành động. Bấm một nút: bàn có chỗ sáng thì bấm tiếp vào đó, không có thì game làm ngay tại ô đang đứng. Nút thu gọn chỉ còn hình thì bấm lần đầu để hiện tên, bấm lần nữa mới làm. Nút đang chọn có dấu ×, bấm lại để thôi. Nút mờ là chưa làm được; bấm để biết lý do.')},
        {mark:5,text:rich('Bài của bạn: Tay bài, Bộ bài, Đã dùng và Đã ngã xuống.')},
        {mark:6,text:rich('Kết thúc lượt. Sau đó Máy rút một lá.')}]},
    {...machine,note:rich('Mở phần này bằng nút “Bài Máy” cạnh bộ đếm, hoặc trong Menu.')}],
    tip:{...older.tip,lines:['Tìm Thủ lĩnh: bấm mặt người đó. Hình nhấp nháy tới khi bạn xem người khác'+(solo?'.':', và chỉ bạn thấy.'),'Chỉ ô đang đứng: bấm hình Thủ lĩnh hoặc Thủ vệ ở thanh dưới. Vòng sáng hiện ở ô đó, bấm lại để xem lần nữa.','Bấm Máy trên thanh lượt để tìm lò nung và hai động cơ, xem lá Máy nào còn, lá nào đã rút, và bấm một lá để xem trước trên bàn.']}};
}
function olderGuide(rich,{critterMoon=false,solo=false}={}){
  const everyone=solo?'bạn':'cả nhóm',panel=machinePanel({left:exampleLeft,total:7,factoriesLeft:11,counters:example,board:null,ended:false});
  return {lead:rich('Bấm vào một nhóm số hoặc biểu tượng trong ván để đọc chú thích của nhóm đó. Hình dưới đây chỉ là ví dụ.'),parts:[
    {id:'board',title:'Bản đồ',scene:{kind:'board',label:'Bản đồ với bốn nhóm số ở bốn góc',
      corners:[{mark:1,metrics:[...example,{id:'direction',value:'Trái',assetId:'engine-profile',label:'Hướng Máy'}]},{mark:2,metrics:[figure('toxic',3,6,'hud-toxic','Thang độc tố')]},{mark:3,metrics:[figure('rewild',1,12,'rewild','Dấu phục hồi')]},{mark:4,metrics:[figure('r',1,2,'habitat-forest-maple-r6','Rừng'),figure('db',0,2,'habitat-plains-rice-r6','Đồng bằng'),figure('dl',0,2,'habitat-wetland','Đầm lầy'),figure('n',0,2,'habitat-mountain','Núi')]}],
      rows:[[['terrain-forest','portrait-boar','camp-orange'],['terrain-wetland','mech']],[['terrain-plains','pollution'],['core-active'],['terrain-mountain','portrait-bear']],[['terrain-wetland','factory','furnace'],['terrain-forest']]]},
      items:[
        {mark:1,text:rich('[Giới hạn cho phép|THIEU_KHO]: số cơ giáp, tường, ô nhiễm và nhà máy đang có / tối đa. Nền đỏ nghĩa là một lá bài nữa có thể làm '+everyone+' thua. Dòng cuối là [hướng Máy|HUONG_MAY].')},
        {mark:2,text:rich('[Thang độc tố|THANG_DOC_TO]: khi đủ 6, [thảm họa độc tố|THAM_HOA_DOC_TO] xảy ra.')},
        {mark:3,text:rich('[Dấu phục hồi|DAU_PHUC_HOI]: số nhà máy đã được phục hồi / tổng số dấu.')},
        {mark:4,text:rich('Thủ vệ đã [ngã xuống|THU_VE_NGA_XUONG], đếm theo địa hình. Khi có 2 lá cùng địa hình, '+everyone+' thua.')}],
      legend:{title:'Trên các ô',items:[
        ...grounds.map(g=>({assetId:g.tile,text:rich('Ô '+g.label+', [địa hình phe|DIA_HINH] của '+g.faction+'.')})),
        {assetId:'portrait-boar',text:rich('Thủ lĩnh của mỗi phe. Trong lượt của bạn, bấm Thủ lĩnh để chọn hành động.')},
        {assetId:'camp-orange',text:rich('[Trại|TRAI_VA_TRAI_KHOI_DAU], theo màu phe.')},
        {assetId:'mech',text:rich('Cơ giáp, có thể gây [sát thương|XUC_XAC_SAT_THUONG] khi bạn hành động ở gần.')},
        {assetId:'pollution',text:rich('Ô nhiễm, mỗi ô tối đa 3.')},
        {assetId:'wall',text:rich('Tường, chặn đường đi của Thủ lĩnh.')},
        {assetId:'breach-orange',text:rich('Tường đã [đục lỗ|DUC_LO_TUONG], đi qua được.')},
        {assetId:'engine-profile',text:rich('Động cơ, vừa đi vừa dựng tường. Có hai động cơ trên bàn.')},
        {assetId:'factory',text:rich('Nhà máy, có thể [phục hồi|PHUC_HOI_NHA_MAY].')},
        {assetId:'furnace',text:rich('Lò nung, nơi ô nhiễm [phát tán|PHAT_TAN_O_NHIEM] ra.')},
        {assetId:'core-active',text:rich('[Lõi|LOI_VA_CONG], đích đến của mọi phe.')}]}},
    {id:'faction',title:'Thẻ phe',scene:{kind:'faction',label:'Một thẻ phe với năm phần',flagAssetId:'faction-flag-order',assetId:'portrait-boar',name:'The Order',color:'orange',
      metrics:[figure('hp',3,undefined,'hud-hp','Sinh lực'),figure('breach',1,6,'breach-orange','Dấu đục lỗ'),figure('support',1,2,'hud-support','Ủng hộ'),figure('camp',2,6,'camp-orange','Trại')],
      defender:{label:'Ristol',habitatAssetId:'habitat-forest-maple-r6',ap:4,abilityAssetId:'ability-reveal'},
      items:[['item-maps',true],['item-rockets',false],['item-bread',true],['item-potions',false],...(critterMoon?[['critter-bee',true]]:[])].map(([assetId,available])=>({assetId,available})),
      piles:[['pile-deck',6],['pile-hand',3],['pile-used',2],['pile-fallen',1]].map(([assetId,count])=>({assetId,count}))},
      items:[
        {mark:1,text:rich('Chân dung Thủ lĩnh. Bấm để tìm Thủ lĩnh đó trên bản đồ.')},
        {mark:2,text:rich('[Sinh lực|SAT_THUONG_VA_SINH_LUC], dấu [đục lỗ|DUC_LO_TUONG], [ủng hộ|UNG_HO] và [trại|TRAI_VA_TRAI_KHOI_DAU]. Nền cam là bất lợi, nền xanh lá là đã đủ.')},
        {mark:3,text:rich('[Thủ vệ đang hoạt động|THU_VE_DANG_HOAT_DONG]: địa hình, [điểm hành động|HANH_DONG_AP] còn lại và loại kỹ năng. Bấm để xem lá.')},
        {mark:4,text:rich('[Vật phẩm|DUNG_VAT_PHAM]'+(critterMoon?' và [Linh trùng|LINH_TRUNG]':'')+'. Viền đậm màu phe nghĩa là có thể dùng; hình mờ là chưa có.')},
        {mark:5,text:rich('Bộ bài, Tay bài, Đã dùng và Đã ngã xuống. Bấm để xem lá. Trên điện thoại để ngang, thẻ chỉ hiện một chồng; bấm vào đó để mở đủ các tab.')}],
      note:rich('Chấm vàng trên tab “Phe thủ vệ” hoặc “Phe người máy” cho biết bên nào đang tới lượt.')},
    {id:'machine',title:'Phe người máy',scene:{kind:'opponent',label:'Tab Phe người máy với ba phần',panel,last:{...kindFace('pollution'),badge:'Khó',who:null,lines:[{assetId:'pollution',text:'Lò nung phát tán 6 ô nhiễm'},{assetId:'hud-toxic',text:'Thang độc tố: 0 → 3'}],more:0}},
      items:[
        {mark:1,text:rich('Lá Máy rút gần nhất và những gì lá đó đã gây ra. Bấm “Xem lại” để mở Lịch sử.')},
        {mark:2,text:rich('Các lá còn trong Bộ bài Máy, gom theo loại, không theo thứ tự rút. Mỗi dòng ghi bộ đếm sẽ tăng ít nhất tới đâu. Nền đỏ nghĩa là bộ đếm tới mức nguy hiểm: thêm một lá cùng loại nữa là '+everyone+' thua. Nếu chính lá đó đã vượt giới hạn, số có thêm chữ “thua”.')},
        {mark:3,text:rich('Số nhà máy trên bản đồ và số lá còn trong Bộ bài Nhà máy. Hai nút “Tìm” hiện vòng sáng trên bản đồ, chỉ bạn thấy.')}]}],
    tip:solo?{title:'Tìm Thủ lĩnh trên bản đồ',lines:['Bấm hình Thủ lĩnh trên thẻ phe. Vòng sáng hiện quanh Thủ lĩnh đó.'],pingLines:[]}:
      {title:'Chỉ vị trí trên bản đồ (ping)',lines:['Tìm Thủ lĩnh: bấm hình Thủ lĩnh trên thẻ phe. Vòng sáng hiện quanh Thủ lĩnh đó, chỉ bạn thấy.'],pingLines:[
        'Chỉ một ô cho cả nhóm: bấm đúp (máy tính) hoặc chạm hai lần liền (điện thoại) vào ô. Mọi người đều thấy vòng sáng màu phe của bạn.',
        'Khi bạn đang chọn ô cho một hành động, bấm vào ô hợp lệ là chọn ô đó.']}};
}
