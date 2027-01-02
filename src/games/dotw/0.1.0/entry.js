import {mountDotwView,dotwLossText} from './view-bindings.js';
import {dotwHistory} from './history.js';
import {machineKindNotes,machinePanel,screenGuide,terrainTopic} from './screen-guide.js';
import {soloFlow,soloHand,soloPlacement,soloWelcome,soloWords} from './solo-view.js';
const portrait={burren:'portrait-boar',skarwen:'portrait-squirrel',guszper:'portrait-bear',urzai:'portrait-lizard',neztor:'portrait-fox',thexulia:'portrait-owl',zyrinn:'portrait-egret',aylitza:'portrait-turtle'};
const colors={order:'orange',sect:'purple',council:'gold',coven:'blue'};
const items=['item-maps','item-rockets','item-bread','item-potions'];
const habitatLabels={'habitat-forest-maple-r6':'Rừng','habitat-plains-rice-r6':'Đồng bằng','habitat-wetland':'Đầm lầy','habitat-mountain':'Núi'};
const itemLabels=['Bản đồ','Tên lửa','Bánh mì','Thuốc'];
// Eight illustrations the user approved for the Machine and Factory cards.
const machineCardArt={reboot:'card-machine-reboot',pollution:'card-machine-pollution',mechs:'card-machine-mechs',construction:'card-machine-construction',armory:'card-factory-armory',depot:'card-factory-engine-depot',chemical:'card-factory-chemical-plant',surveillance:'card-factory-surveillance-outpost'};
const machineArt={machine:'engine-profile',factory:'factory','machine-child':'engine-profile'};
// Critter Moon: one critter per faction, and what it does in one line.
const critters={coven:['critter-dragonfly','Chuồn chuồn','Dời toàn bộ [ô nhiễm|PHAT_TAN_O_NHIEM] ở 1 ô bất kỳ đến 1 ô liền kề.'],order:['critter-bee','Ong mật','Chọn 1 người chơi bất kỳ để [dịch chuyển|DICH_CHUYEN_THU_LINH] đến 1 ô liền kề không có cơ giáp.'],council:['critter-ant','Kiến','Chọn 1 người chơi bất kỳ để đổi 1 [vật phẩm|NHAN_VAT_PHAM] lấy 1 loại khác chưa có.'],sect:['critter-beetle','Bọ cánh cứng','Dời 1 cơ giáp ở ô bất kỳ đến 1 ô liền kề.']};
const critterName=id=>'Linh trùng '+critters[id]?.[1];
const arr=x=>Array.isArray(x)?x:[];
// Faction card only: which figures stand out, and why.
const flagged=(m,when,alert,alertLabel)=>when?{...m,alert,alertLabel}:m;
const metric=(id,value,max,assetId,label)=>({id,value,...(max===undefined?{}:{max}),assetId,label});
// Authority angles measure headings from +X; the approved Engine and Core
// gate sprites point upward in their native PNGs. The gate points inward.
function dotwEdgeArt(marker,tiles){
  const m={...marker,visualType:marker.definitionId};
  if(m.definitionId==='engine'&&Number.isFinite(m.rotationDeg))m.rotationDeg+=90;
  if(m.definitionId==='gate'){
    const a=tiles.find(t=>t.id===m.from),b=tiles.find(t=>t.id===m.to);
    const core=a?.terrainId==='core'?a:b?.terrainId==='core'?b:null,outer=core===a?b:a;
    if(core&&outer){const dy=core.y-outer.y,dx=core.x-outer.x+dy/2;m.rotationDeg=Math.round(Math.atan2(1.5*dy,Math.sqrt(3)*dx)*180/Math.PI)+90;}
  }
  return m;
}
// The entry lies wholly inside the Core. Two of its six directions meet a
// fixed Core slot, so that slot moves to the free side.
export function coreSlotLayout(gate,tiles){
  const a=tiles.find(t=>t.id===gate?.from),b=tiles.find(t=>t.id===gate?.to),core=[a,b].find(t=>t?.terrainId==='core'),outer=core===a?b:a;
  if(!core||!outer)return undefined;
  const dx=outer.x-core.x,dy=outer.y-core.y;
  return dx===-1&&dy===0?'counter-right':dx===0&&dy===1?'bottom-left':undefined;
}
// Authored text with explicit rule links: "[shown words|CONCEPT_ID]".
const rich=text=>text.split(/(\[[^\]|]+\|[A-Z_]+\])/).filter(Boolean).map(part=>{const m=/^\[([^\]|]+)\|([A-Z_]+)\]$/.exec(part);return m?{text:m[1],conceptId:m[2]}:grounded(part);}).flat();
// Every plain mention of terrain opens the one rule that explains it.
const grounded=text=>text.split(/(địa hình phe|địa hình)/iu).filter(Boolean).flatMap(part=>/^địa hình/iu.test(part)?{text:part,conceptId:'DIA_HINH'}:losses(part));
// Losing the game is the one word that must not be missed: "cả nhóm thua", "bạn sẽ thua".
const losses=text=>text.split(/(?<=(?:[Bb]ạn|[Cc]ả nhóm)(?: sẽ)? )(thua)(?!\p{L})/u).filter(Boolean).map(x=>x==='thua'?{text:x,tone:'loss'}:{text:x});
const richAll=map=>Object.fromEntries(Object.entries(map).map(([id,text])=>[id,rich(text)]));
// Welcome lines. "{asset}" puts an approved icon in the sentence, before the words it stands for.
const iconText=text=>text.split(/(\{[a-z0-9-]+\})/).filter(Boolean).flatMap(part=>/^\{/.test(part)?[{assetId:part.slice(1,-1)}]:rich(part));
function welcome(players,camp){
  const target=8-players,campIcon=camp?'{'+camp+'}':'{camp-orange}{camp-purple}{camp-gold}{camp-blue}';
  return {title:'Chào mừng đến với Defenders of the Wild',action:'Bắt đầu',intro:'Trong trò chơi này, chúng ta là những Thủ vệ của rừng xanh, cùng nhau đánh đuổi quân đoàn người máy xâm lược.',
    lead:iconText('Các phe Thủ vệ là một đội. Cả nhóm cùng thắng khi mọi phe vào được {core-active}[Lõi|LOI_VA_CONG], theo ba bước:'),
    steps:[
      iconText('Thu thập {hud-support}[ủng hộ|UNG_HO] bằng nhiều cách: [tiêu diệt|TIEU_DIET_CO_GIAP] {mech}cơ giáp, [đục lỗ|DUC_LO_TUONG] {wall}tường, [dọn|DON_O_NHIEM] {pollution}ô nhiễm hoặc [phục hồi|PHUC_HOI_NHA_MAY] {factory}nhà máy.'),
      iconText('Dùng ủng hộ để [xây|XAY_TRAI] '+campIcon+'trại ở [địa hình phe|DIA_HINH]. Ván '+players+' người: mỗi phe cần đủ '+target+' trại, tính cả trại khởi đầu.'),
      iconText('Đủ trại thì đến ô trước {core-gate}cổng và [xâm nhập Lõi|XAM_NHAP_LOI].')],
    note:iconText('Lưu ý: sau mỗi lượt, phe người máy phản công bằng một {pile-deck}[lá bài Máy|BUOC_RUT_BAI_MAY]: thêm {mech}cơ giáp, rải {pollution}ô nhiễm, dựng {wall}tường và {factory}nhà máy.'),
    goals:[losing]};
}
// How a game goes, round by round. The pictures show one example: these four real cards.
export const flowExample=[['order','defender-p01-home','habitat-forest-maple-r6',4,'Đồng đội','reveal'],['sect','defender-p17-other','habitat-wetland',3,'Nổ mìn','reveal'],['council','defender-p23-home','habitat-plains-rice-r6',2,'Tuyến tiếp tế','ongoing'],['coven','defender-p32-home','habitat-wetland',3,'Né tránh','ongoing']];
function gameFlow(critterMoon){
  const answers=['Sử dụng','Bỏ qua','Duy trì','Duy trì'],cell=([faction,card,habitatAssetId,ap],more)=>({assetId:'faction-flag-'+faction,...more({assetId:'card-art-'+card,habitatAssetId,ap})});
  return {lead:rich('Ván đấu gồm nhiều vòng. Mỗi vòng có 2 pha: pha lật [Thủ vệ|THU_VE_DANG_HOAT_DONG], rồi [pha hành động|HANH_DONG_AP].'),phases:[
    {title:'Pha 1: Lật Thủ vệ',who:rich('Cả nhóm làm cùng lúc.'),steps:[
      {text:rich('Mọi người cùng chọn kín 1 [Thủ vệ|THU_VE_DANG_HOAT_DONG] trong [Tay bài|RUT_THU_VE].'),
        key:rich('Bước này rất quan trọng: Thủ vệ bạn chọn quyết định bạn [đi xa|HANH_LANG] trên [địa hình|DIA_HINH] nào, có bao nhiêu [điểm hành động|HANH_DONG_AP] và có kỹ năng gì trong cả vòng.'),
        scene:{label:'Bốn phe cùng chọn một lá úp',cells:flowExample.map(x=>cell(x,()=>({card:{down:'pile-hand'}})))}},
      {text:rich('Khi mọi người đã chốt, tất cả các lá được lật cùng lúc. Không thể đổi lá sau khi chốt.'),
        scene:{label:'Bốn lá được lật cùng lúc',cells:flowExample.map(x=>cell(x,card=>({card})))}},
      {text:rich('Ai có [kỹ năng khi lật|KY_NANG_KHI_LAT] thì dùng hoặc bỏ qua, theo thứ tự bất kỳ. [Kỹ năng duy trì|KY_NANG_DUY_TRI] tự có hiệu lực tới hết vòng.'+(critterMoon?' Ai có [Linh trùng|LINH_TRUNG] dùng được cũng dùng hoặc bỏ qua ở bước này.':'')+' Khi cả nhóm quyết định xong, pha hành động tự bắt đầu.'),
        scene:{label:'Hai phe quyết định kỹ năng khi lật, hai phe có kỹ năng duy trì',cells:flowExample.map((x,i)=>cell(x,()=>({skill:{assetId:'ability-'+x[5],label:x[4]},tag:answers[i],tone:i===0?'good':i===1?'muted':'ongoing'})))}}]},
    {title:'Pha 2: Hành động',who:rich('Từng phe một, theo [thứ tự lượt|THU_TU_LUOT], bắt đầu từ [người chơi đầu tiên|NGUOI_CHOI_DAU_TIEN].'),steps:[
      {text:rich('Trong lượt của mình, bạn dùng [điểm hành động|HANH_DONG_AP] để [di chuyển|DI_CHUYEN], [xây trại|XAY_TRAI], [tiêu diệt cơ giáp|TIEU_DIET_CO_GIAP] và làm các hành động khác. Bạn cũng có thể [dùng vật phẩm|DUNG_VAT_PHAM] mà không tốn điểm.')},
      {text:rich('Khi di chuyển, bạn chọn ô thứ nhất, thứ hai, thứ ba… Mỗi lần chọn một ô tốn 1 [điểm hành động|HANH_DONG_AP]. Bấm Kết thúc chuỗi di chuyển để dừng. Bạn quay lại được từng bước.')},
      {text:rich('Khi bạn kết thúc lượt, phe người máy phản công bằng một [lá bài Máy|BUOC_RUT_BAI_MAY]. Sau đó tới lượt phe kế tiếp.'),
        scene:{label:'Bốn phe lần lượt hành động, sau mỗi lượt là một lá bài Máy',chain:true,end:'Vòng mới',cells:flowExample.map((x,i)=>cell(x,()=>({...(i?{}:{markerAssetId:'first-player'}),steps:[{assetId:'hud-ap',label:'Hành động'},{assetId:'pile-deck',label:'Lá bài Máy'}],tag:'Lượt '+(i+1)})))}},
      {text:rich('Lá bài Máy có 4 loại. Lá khó làm thêm một bước, có số đỏ trên lá.'),kinds:machineKindNotes(rich)},
      {text:rich('Khi mọi phe đã xong lượt, vòng mới bắt đầu và cả nhóm chọn [Thủ vệ|THU_VE_DANG_HOAT_DONG] mới.')}]}],
    end:rich('Các vòng nối tiếp cho tới khi cả nhóm thắng hoặc thua. Tab Cách chơi nói rõ khi nào thắng và khi nào thua.')};
}
// Short notes for the four corner counters, worded from the rules in force.
const hudNotes=richAll({mech:'Cơ giáp trên bàn cờ, tính cả ở Lõi. Một lá [triển khai cơ giáp|TRIEN_KHAI_CO_GIAP] thêm 2, lá khó thêm 1 nữa. Từ 19/20, bộ đếm có nền đỏ.',wall:'Mỗi khi động cơ [tiến một nhịp|TIEN_NHIP], Máy dựng thêm 2 đoạn tường. Một lá Xây dựng tiến 2 nhịp, thêm 4. Từ 31/34, bộ đếm có nền đỏ.',pollution:'Ô nhiễm trên bàn cờ và trên [thang độc tố|THANG_DOC_TO]. Một lá [phát tán ô nhiễm|PHAT_TAN_O_NHIEM] thêm 6 dấu, lá khó thêm 3 nữa. Từ 25/30, bộ đếm có nền đỏ.',factory:'Nhà máy đang ở trên bàn cờ. Máy [xây nhà máy|XAY_NHA_MAY] ở mỗi ô bị vây kín. Khi đủ 3/3, bộ đếm có nền đỏ.','machine-direction':'Ở ngã ba, động cơ rẽ theo hướng này nếu đường còn trống. Lá Khởi động lại đảo hướng.',toxic:'Khi đủ 6, [thảm họa độc tố|THAM_HOA_DOC_TO] xảy ra: thang về 0 và 6 ô nhiễm [phát tán|PHAT_TAN_O_NHIEM] từ lò nung. Nếu không đặt được ô nhiễm nào, cả nhóm thua.',rewild:'Mỗi lần [phục hồi nhà máy|PHUC_HOI_NHA_MAY], rút 1 dấu từ túi 12 dấu và đặt lên ô đó. Phe thực hiện nhận [ủng hộ|UNG_HO] và một phần thưởng.'});
const hudConcepts={'machine-direction':'HUONG_MAY',toxic:'THANG_DOC_TO',rewild:'DAU_PHUC_HOI'};
const hudInfo={inventory:{title:'Giới hạn cho phép',lead:rich('Số đang có / giới hạn. Nếu Máy thêm mà [vượt giới hạn cho phép|THIEU_KHO], cả nhóm thua. Chạm đúng giới hạn thì chưa thua.')},toxic:{title:'Thang độc tố',lead:'Số dấu trên thang / mức gây thảm họa.'},burial:{title:'Thủ vệ đã ngã xuống',lead:rich('Đếm riêng theo [địa hình|DIA_HINH] của Thủ vệ. Khi 2 Thủ vệ cùng địa hình [ngã xuống|THU_VE_NGA_XUONG], cả nhóm thua.'),iconAssetId:'pile-fallen'},rewild:{title:'Dấu phục hồi',lead:'Số dấu đã đặt / tổng số.'}};
// The same kind of note for the figures and items on a faction card.
const cardNotes=richAll({hp:'Mỗi sát thương trừ 1. Khi hết, một Thủ vệ [ngã xuống|THU_VE_NGA_XUONG] và sinh lực đầy lại.',support:'Khi đủ, thủ lĩnh có thể [xây trại|XAY_TRAI] ở ô có [địa hình phe|DIA_HINH], dù Thủ vệ đang hoạt động có địa hình nào. Xây xong, ủng hộ về 0.',camp:'Số trại đã xây / số trại cần để [xâm nhập Lõi|XAM_NHAP_LOI].',breach:'Số dấu đục lỗ đã đặt / tổng số của phe. Hết dấu thì không đục thêm được.','item-maps':'[Di chuyển|DI_CHUYEN] hoặc [tập hợp|TAP_HOP] thủ lĩnh. Lấy tại trại của The Order.','item-rockets':'[Tiêu diệt 1 cơ giáp|TIEU_DIET_CO_GIAP] cùng ô hoặc [đục lỗ 1 tường|DUC_LO_TUONG] cạnh ô. Lấy tại trại của The Sect.','item-bread':'Nhận thêm 1 [điểm hành động|HANH_DONG_AP] trong lượt này. Lấy tại trại của The Council.','item-potions':'[Hồi phục|HOI_PHUC_SINH_LUC] toàn bộ sinh lực hoặc [dọn ô nhiễm|DON_O_NHIEM] ở ô của mình. Lấy tại trại của The Coven.'});
const cardConcepts={hp:'SAT_THUONG_VA_SINH_LUC',support:'UNG_HO',camp:'TRAI_VA_TRAI_KHOI_DAU',breach:'DUC_LO_TUONG','item-maps':'BAN_DO','item-rockets':'TEN_LUA','item-bread':'BANH_MI','item-potions':'THUOC',critter:'LINH_TRUNG'};
const explained=(m,factionId)=>({...m,conceptId:cardConcepts[m.id],note:m.id==='critter'?[...rich(critters[factionId][2]),...rich(' Dùng được 1 lần sau mỗi lần [xây trại|XAY_TRAI].')]:cardNotes[m.id]});
const cardInfo=name=>({metrics:{title:'Chỉ số của '+name,lead:rich('Nền cam là bất lợi. Nền xanh lá là đã đủ để thực hiện.')},items:{title:'Vật phẩm của '+name,lead:rich('Mỗi loại có tối đa 1. [Dùng vật phẩm|DUNG_VAT_PHAM] trong lượt của mình, không tốn điểm hành động.')}});
// What one card adds at least: a counter warns as soon as the next card of its kind can lose the game.
const nextAdds={mech:[2,'một lá triển khai cơ giáp'],wall:[4,'một lá Xây dựng'],pollution:[6,'một lá phát tán ô nhiễm'],factory:[1,'một nhà máy']};
const limited=x=>{const [adds,what]=nextAdds[x.id],next=x.value+adds;return {...x,dangerAt:x.max-adds+1,remaining:x.max-x.value,...(next>x.max?{dangerLabel:'Nguy hiểm: thêm '+what+' là '+next+'/'+x.max+', cả nhóm thua.'}:{})};};
const noted=m=>m&&({...m,note:hudNotes[m.id],conceptId:hudConcepts[m.id]});
// Labels and conditions only. Availability always comes from the authority offers.
const actionRows=[['MOVE','Không có ô nào đi tới được.'],['BUILD_CAMP','Cần đủ [ủng hộ|UNG_HO], đứng ở [địa hình phe|DIA_HINH] và ô chưa có [trại|TRAI_VA_TRAI_KHOI_DAU].'],['HEAL','Cần đã mất [sinh lực|SAT_THUONG_VA_SINH_LUC] và đứng ở ô có [trại|TRAI_VA_TRAI_KHOI_DAU].'],['REGROUP','Cần có [trại|TRAI_VA_TRAI_KHOI_DAU] khác của phe mình.'],['CLEAR_POLLUTION','Ô này không có ô nhiễm.'],['DESTROY_MECH','Ô này không có cơ giáp.'],['BREACH_WALL','Cần tường chưa đục ở cạnh ô này và còn dấu đục lỗ.'],['GAIN_ITEM','Cần đứng ở ô có [trại|TRAI_VA_TRAI_KHOI_DAU] và chưa có vật phẩm của trại đó.'],['REWILD_FACTORY','Ô này không có nhà máy.'],['INFILTRATE_CORE','Cần xây đủ [trại|TRAI_VA_TRAI_KHOI_DAU] và đứng ở ô trước [cổng Lõi|LOI_VA_CONG].','Kết thúc lượt, không quay lại được.'],['BUILD_CAMP_NEAR','Cần đủ [ủng hộ|UNG_HO] và có ô Núi liền kề chưa có [trại|TRAI_VA_TRAI_KHOI_DAU].',undefined,'remote-assembly'],['DESTROY_MECH_NEAR','Cần đứng ở ô Núi và có cơ giáp ở ô liền kề.',undefined,'high-ground']];
const itemUses={'item-maps':[['USE_MAPS_MOVE','Di chuyển','Không có ô nào đi tới được.'],['USE_MAPS_REGROUP','Tập hợp','Cần có [trại|TRAI_VA_TRAI_KHOI_DAU] khác của phe mình.'],['USE_FIRE_SCROLL','Dùng như Tên lửa','Không có cơ giáp cùng ô hoặc tường kề bên để đục.','fire-scroll'],['USE_TRAVELLING_LIBRARY','Chuyển một trại đến ô Rừng','Không còn ô Rừng chưa có [trại|TRAI_VA_TRAI_KHOI_DAU].','travelling-library']],'item-rockets':[['USE_ROCKETS_DESTROY','Tiêu diệt cơ giáp','Ô này không có cơ giáp.'],['USE_ROCKETS_BREACH','Đục lỗ tường','Cần tường chưa đục ở cạnh ô này và còn dấu đục lỗ.'],['USE_ROCKETS_RIDE','Dịch chuyển đến ô bất kỳ','Không có ô nào đi tới được.','rocket-ride'],['USE_ROCKETS_DESTROY_NEAR','Tiêu diệt cơ giáp ở ô liền kề','Cần đứng ở ô Núi và có cơ giáp ở ô liền kề.','high-ground']],'item-bread':[['USE_BREAD','Nhận 1 điểm hành động',''],['USE_FEINT','Kéo 1 cơ giáp về ô này','Không có cơ giáp ở ô khác.','feint'],['USE_BREAD_REGROUP','Tập hợp đến trại bất kỳ','Không có [trại|TRAI_VA_TRAI_KHOI_DAU] nào ở ô khác.','meal-delivery']],'item-potions':[['USE_POTIONS_HEAL','Hồi phục','Chưa mất [sinh lực|SAT_THUONG_VA_SINH_LUC].'],['USE_POTIONS_CLEAR','Dọn ô nhiễm','Ô này không có ô nhiễm.']]};
const kindConcepts={MOVE:'DI_CHUYEN',BUILD_CAMP:'XAY_TRAI',HEAL:'HOI_PHUC_SINH_LUC',REGROUP:'TAP_HOP',CLEAR_POLLUTION:'DON_O_NHIEM',DESTROY_MECH:'TIEU_DIET_CO_GIAP',BREACH_WALL:'DUC_LO_TUONG',GAIN_ITEM:'LAY_VAT_PHAM_TAI_TRAI',REWILD_FACTORY:'PHUC_HOI_NHA_MAY',INFILTRATE_CORE:'XAM_NHAP_LOI',END_ACTIONS:'BUOC_RUT_BAI_MAY',USE_MAPS_MOVE:'DI_CHUYEN',USE_MAPS_REGROUP:'TAP_HOP',USE_FIRE_SCROLL:'TEN_LUA',USE_TRAVELLING_LIBRARY:'CHUYEN_TRAI',USE_ROCKETS_DESTROY:'TIEU_DIET_CO_GIAP',USE_ROCKETS_BREACH:'DUC_LO_TUONG',USE_BREAD:'HANH_DONG_AP',USE_FEINT:'KEO_CO_GIAP',USE_POTIONS_HEAL:'HOI_PHUC_SINH_LUC',USE_POTIONS_CLEAR:'DON_O_NHIEM',BUILD_CAMP_NEAR:'XAY_TRAI',DESTROY_MECH_NEAR:'TIEU_DIET_CO_GIAP',USE_ROCKETS_RIDE:'DICH_CHUYEN_THU_LINH',USE_ROCKETS_DESTROY_NEAR:'TIEU_DIET_CO_GIAP',USE_BREAD_REGROUP:'TAP_HOP',USE_CRITTER:'LINH_TRUNG'};
const itemConcepts={'item-maps':'BAN_DO','item-rockets':'TEN_LUA','item-bread':'BANH_MI','item-potions':'THUOC'};
const abilityConcepts={'break-bread':'NHAN_VAT_PHAM','fireworks-festival':'NHAN_VAT_PHAM',gather:'NHAN_VAT_PHAM','tidings-from-afar':'NHAN_VAT_PHAM','mushroom-trip':'DICH_CHUYEN_THU_LINH',solitude:'DICH_CHUYEN_THU_LINH','rain-of-rust':'TIEU_DIET_CO_GIAP','defend-the-commune':'TIEU_DIET_CO_GIAP','controlled-burn':'DON_O_NHIEM','crop-rotation':'DON_O_NHIEM','mystic-mending':'HOI_PHUC_SINH_LUC','tree-friends':'UNG_HO','harvest-festival':'RUT_THU_VE','sweet-treats':'RUT_THU_VE','repair-study':'DUC_LO_TUONG','give-item':'NHAN_VAT_PHAM','gain-items':'NHAN_VAT_PHAM','almanac-printing':'NHAN_VAT_PHAM',storehouse:'NHAN_VAT_PHAM',apothecary:'NHAN_VAT_PHAM',comrade:'NGUOI_CHOI_DAU_TIEN','tempered-by-flames':'SAT_THUONG_TRUC_TIEP','write-manifesto':'UNG_HO','friendly-fungi':'UNG_HO','mech-meltdown':'TIEU_DIET_CO_GIAP','mining-blast':'TIEU_DIET_CO_GIAP','sharp-shooter':'TIEU_DIET_CO_GIAP',ambush:'TIEU_DIET_CO_GIAP','witch-s-whirlpool':'TIEU_DIET_CO_GIAP','ballistic-breach':'DUC_LO_TUONG',tunnels:'DICH_CHUYEN_THU_LINH','kitchen-duty':'CUOI_DA_DUNG','strange-reflection':'THU_VE_DANG_HOAT_DONG'};
const rule=(text,conceptId)=>({text,conceptId});
// The authority says which offers roll and for how much; this only words it.
// Nothing here assumes that an action with a cost rolls, or that one without does not.
function rollRisk(risk,damage){
  if(!risk?.roll)return {note:[{text:'Có thể nhận sát thương'}],fall:null};
  const range=risk.min===risk.max?String(risk.max):risk.min+'–'+risk.max;
  return {note:[{text:'Nhận '+range+' sát thương '},risk.threat==='melee'?rule('cận chiến','SAT_THUONG_CAN_CHIEN'):rule('tầm xa','SAT_THUONG_TAM_XA')],fall:damage+risk.max>3?rich('Thủ vệ có nguy cơ [ngã xuống|THU_VE_NGA_XUONG]'):null};
}
// What a decision is for, in one line, and an icon for each option.
const itemHints=Object.fromEntries(Object.entries(itemUses).map(([id,uses])=>[id,uses.filter(u=>!u[3]).map(u=>u[1]).join(' hoặc ')]));
const gifts={'draw-support':'pile-hand','draw-bread':'pile-hand','support-bread':'hud-support'};
function choiceInfo(choice,{stage,asked,critter,me,roster}){
  const ids=arr(choice.options).map(o=>o.id),prompt=choice.presentation?.prompt??'',options={};
  for(const o of arr(choice.options)){
    const item=items.includes(o.id)?o.id:o.id==='item'?items[itemLabels.findIndex(l=>o.label==='Nhận '+l)]:null,person=roster.find(r=>r.id===o.id);
    if(item)options[o.id]={assetId:item,note:itemHints[item]+(me?.items?.find(i=>i.id===item)?.available&&!asked?' · Bạn đã có':'')};
    else if(person){const hp=asked?.abilityId==='mystic-mending'?person.metrics?.find(m=>m.id==='hp')?.value:null;options[o.id]={assetId:person.assetId,...(hp?{note:'Sinh lực hiện tại '+hp}:{})};}
    else if(gifts[o.id])options[o.id]={assetId:gifts[o.id]};
    else if(o.id==='draw')options[o.id]={assetId:'pile-hand',note:'Thêm 1 lá vào Tay bài của bạn'};
    else if(o.id==='yes')options[o.id]={assetId:'hud-hp',note:'Mất 1 sinh lực, nhận 1 ủng hộ'};
    else if(o.id==='skip')options[o.id]={note:'Không có gì thay đổi'};
  }
  if(critter){
    for(const o of arr(choice.options)){const person=roster.find(r=>r.id===o.id),held=arr(person?.items).filter(i=>items.includes(i.id)&&i.available).map(i=>i.label);if(person&&critter==='council')options[o.id].note='Đang có: '+held.join(', ');else if(!person)options[o.id]={...options[o.id],note:itemHints[o.id]};}
    return {title:prompt,openLabel:roster.some(r=>ids.includes(r.id))?'Chọn người chơi':'Chọn vật phẩm',options};
  }
  if(asked?.abilityId==='strange-reflection'){
    for(const o of arr(choice.options)){const person=roster.find(r=>r.id===o.id),face=person?.revealedCard?.cardFace;options[o.id]={assetId:person?.assetId,note:[person?.name+' · '+(face?.activation?.endsWith('_REVEAL')?'Kỹ năng khi lật':'Kỹ năng duy trì'),face?.abilityDescription].filter(Boolean).join('. ')};}
    return {title:'Chọn kỹ năng để mượn',openLabel:'Chọn kỹ năng để mượn',options};
  }
  if(ids.includes('reroll'))return {title:'Tung lại xúc xắc sát thương?',openLabel:'Chọn tung lại',purpose:rich('Mỗi lần tung [xúc xắc sát thương|XUC_XAC_SAT_THUONG], bạn có thể tung lại một lần.'),options:{reroll:{assetId:'hud-random-damage-r1',note:'Dùng kết quả mới, không quay lại được'},keep:{assetId:'hud-hp',note:'Áp dụng kết quả vừa tung'}}};
  if(ids.includes('yes'))return {title:'Chịu 1 sát thương để nhận 1 ủng hộ?',openLabel:'Chọn chịu sát thương',options};
  if(ids.includes('item')&&ids.includes('draw'))return {title:'Chọn phần thưởng phục hồi',openLabel:'Chọn phần thưởng',purpose:rich('Bạn vừa [phục hồi nhà máy|PHUC_HOI_NHA_MAY]. Nhận vật phẩm ghi trên [dấu phục hồi|DAU_PHUC_HOI], hoặc rút 1 lá Thủ vệ.'),options};
  if(stage==='auto')return {title:'Chọn một Thủ vệ đưa vào Đã dùng',openLabel:'Chọn Thủ vệ',purpose:rich('Trạm giám sát buộc mỗi phe chưa vào Lõi đưa một lá trong Tay bài vào [Đã dùng|DUA_BAI_DA_DUNG]. Lá này không ngã xuống.'),options};
  if(ids.length&&ids.every(id=>items.includes(id)))return {title:prompt||'Chọn vật phẩm',openLabel:'Chọn vật phẩm',purpose:asked?null:rich('Bạn vừa xây trại và kỹ năng của Thủ vệ đang hoạt động cho bạn [nhận một vật phẩm|NHAN_VAT_PHAM].'),options};
  return {title:prompt||'Chọn một phương án',openLabel:/^Chọn /.test(prompt)&&prompt.length<=28?prompt:'Mở lựa chọn',options};
}
// All 56 rules by subject.
export const ruleGroups=[
  {title:'Vòng chơi và lượt',ids:['THU_TU_LUOT','NGUOI_CHOI_DAU_TIEN','HANH_DONG_AP','THU_VE_DANG_HOAT_DONG','KY_NANG_KHI_LAT','KY_NANG_DUY_TRI','RUT_THU_VE','XAO_LAI_BAI','CUOI_DA_DUNG']},
  {title:'Hành động của Thủ vệ',ids:['DI_CHUYEN','XAY_TRAI','HOI_PHUC_SINH_LUC','TAP_HOP','DON_O_NHIEM','TIEU_DIET_CO_GIAP','DUC_LO_TUONG','LAY_VAT_PHAM_TAI_TRAI','PHUC_HOI_NHA_MAY','XAM_NHAP_LOI','DICH_CHUYEN_THU_LINH','CHUYEN_TRAI','KEO_CO_GIAP']},
  {title:'Bàn cờ và ủng hộ',ids:['DIA_HINH','TRAI_VA_TRAI_KHOI_DAU','UNG_HO','HANH_LANG','O_KIN_HOP_LE','LOI_VA_CONG','DAU_PHUC_HOI']},
  {title:'Vật phẩm',ids:['NHAN_VAT_PHAM','DUNG_VAT_PHAM','BAN_DO','TEN_LUA','BANH_MI','THUOC']},
  {title:'Sát thương',ids:['SAT_THUONG_VA_SINH_LUC','XUC_XAC_SAT_THUONG','SAT_THUONG_CAN_CHIEN','SAT_THUONG_TAM_XA','SAT_THUONG_TRUC_TIEP','THU_VE_NGA_XUONG']},
  {title:'Phe người máy',ids:['BUOC_RUT_BAI_MAY','CONG_KHAI_BAI_MAY','RUT_THEM_BAI_MAY','HUONG_MAY','TIEN_NHIP','DOI_TUYEN','TRANH_CHAP_DONG_CO','TRIEN_KHAI_CO_GIAP','TRUY_DUOI','PHAT_TAN_O_NHIEM','THANG_DOC_TO','THAM_HOA_DOC_TO','XAY_NHA_MAY','DUA_BAI_DA_DUNG','THIEU_KHO']}];
// Listed only in a room that plays with Critter Moon.
export const critterMoonRules={title:'Critter Moon',ids:['LINH_TRUNG']};
const losing={title:rich('Cả nhóm thua ngay khi'),tone:'danger',lines:[rich('Cơ giáp, tường, ô nhiễm hoặc nhà máy [vượt giới hạn cho phép|THIEU_KHO].'),rich('Hai Thủ vệ cùng địa hình đã [ngã xuống|THU_VE_NGA_XUONG].'),rich('[Thảm họa độc tố|THAM_HOA_DOC_TO] không đặt được ô nhiễm nào lên bàn.'),rich('Động cơ không còn đường để [đổi tuyến|DOI_TUYEN].')]};
function choiceRule(choice,stage){
  const ids=arr(choice.options).map(o=>o.id);
  if(stage==='auto')return [choice.ordered?'XAY_NHA_MAY':'DUA_BAI_DA_DUNG'];
  return !ids.length?[]:ids.includes('item')&&ids.includes('draw')?['DAU_PHUC_HOI']:ids.every(id=>items.includes(id))?['NHAN_VAT_PHAM']:ids.every(id=>id.startsWith('camp-'))?['CHUYEN_TRAI']:[];
}
// Who the table is waiting for, and for which decision. Public facts only.
function waitingNote(state,viewer,{rows,roster,stage,resolvingCards}){
  const choice=state.pendingChoice,ownerId=choice?.ownerId??(stage==='act'?state.world?.phase?.active:null);
  if(!ownerId||ownerId===viewer||state.terminal)return null;
  const name=id=>rows.find(r=>r.id===id)?.name??'người chơi khác',who=name(ownerId);
  if(!choice){const ap=state.world?.extra?.publicResources?.[ownerId]?.ap;return 'Chờ '+who+' hành động.'+(Number.isSafeInteger(ap)?' Còn '+ap+' điểm hành động.':'');}
  if(stage==='reveal'){
    if(!arr(state.effectBatches).length&&Number.isSafeInteger(state.world?.extra?.publicResources?.[ownerId]?.critter))return 'Chờ '+who+' dùng '+critterName(roster.find(r=>r.id===ownerId)?.factionId)+'.';
    // The first batch is the reveal order; a nested one may ask other players.
    const source=arr(state.effectBatches?.[0]?.actorStatuses).find(x=>x.status==='processing')?.actorId??ownerId,skill=roster.find(r=>r.id===source)?.revealedCard?.cardFace?.abilityLabel;
    return skill?'Chờ '+who+' quyết định kỹ năng khi lật “'+skill+'”'+(source===ownerId?'.':' của '+(source===viewer?'bạn':name(source))+'.'):'Chờ '+who+' quyết định kỹ năng khi lật.';
  }
  const card=resolvingCards.at(-1)?.card?.label;
  return stage==='auto'?'Chờ '+who+' chọn cách xử lý '+(card?'lá Máy “'+card+'”.':'hiệu ứng Máy.'):'Chờ '+who+' chọn tiếp để hoàn tất hành động vừa thực hiện.';
}
// Whether a critter has anything to act on, from the public board and items. Only for naming who is awaited.
const critterTarget=(factionId,state,roster)=>{
  const onBoard=id=>arr(state.world?.board?.tiles).some(t=>t.terrainId!=='core'&&(t.counters?.[id]??0)>0);
  if(factionId==='coven')return onBoard('pollution');if(factionId==='sect')return onBoard('mech');
  return factionId!=='council'||roster.some(r=>{const held=arr(r.items).filter(i=>items.includes(i.id)&&i.available).length;return !r.finished&&held>0&&held<items.length;});
};
// The reveal abilities still undecided. Whoever presses first is resolved first.
function revealStep(state,viewer,{rows,roster,stage}){
  if(stage!=='reveal'||state.terminal||state.pendingChoice)return {};
  const solo=!!state.solo;
  const offers=kind=>arr(state.legalActions).find(a=>a.kind===kind&&a.enabled),me=roster.find(r=>r.id===viewer),flow=state.world?.extra?.dotwDigitalFlow,pending=arr(flow?.pending),critter=offers('USE_CRITTER');
  // Whoever may still use a critter first decides on it; then the turns begin by themselves.
  const left=roster.filter(r=>!solo&&!r.finished&&r.id!==viewer&&!arr(flow?.passed).includes(r.id)&&state.world?.extra?.publicResources?.[r.id]?.critter===1&&critterTarget(r.factionId,state,roster)),held=left.length?'Chờ '+left.map(r=>r.name).join(', ')+' dùng hoặc bỏ qua Linh trùng.':'';
  if(critter&&!offers('USE_REVEAL'))return {prompt:[{text:'Dùng '},rule(critterName(me.factionId),'LINH_TRUNG'),{text:': '},...rich(critters[me.factionId][2]),{text:' Bỏ qua thì giữ lại cho lượt của mình.'}],waiting:null};
  if(!pending.length)return held?{waiting:held,waitingFor:left.map(r=>r.id)}:{};
  const name=id=>rows.find(r=>r.id===id)?.name??'người chơi khác',face=id=>roster.find(r=>r.id===id)?.revealedCard?.cardFace,others=pending.filter(id=>id!==viewer);
  const wait=others.length===1?'Chờ '+name(others[0])+' quyết định kỹ năng khi lật'+(face(others[0])?.abilityLabel?' “'+face(others[0]).abilityLabel+'”':'')+'.':others.length?'Chờ '+others.map(name).join(', ')+' quyết định kỹ năng khi lật.':'',both=[wait,held].filter(Boolean).join(' ');
  const waitingFor=[...new Set([...others,...left.map(r=>r.id)])];if(!pending.includes(viewer))return {waiting:both,waitingFor};
  const mine=face(viewer),offer=kind=>arr(state.legalActions).find(a=>a.kind===kind&&a.enabled);
  if(!offer('USE_REVEAL'))return {waiting:'Kỹ năng khi lật “'+(mine?.abilityLabel??'')+'” của bạn chưa có mục tiêu. '+both,waitingFor};
  const reflect=mine?.abilityId==='strange-reflection';
  return {decision:{key:'reveal-'+(flow.selection?.selectionId??flow.round)+(mine?.borrowed?'-borrowed':''),title:'Dùng kỹ năng khi lật: '+(mine?.abilityLabel??'')+'?',openLabel:'Chọn dùng kỹ năng',lock:!critter&&offer('USE_REVEAL').undo==='lock',
    prompt:'Bạn có kỹ năng khi lật “'+(mine?.abilityLabel??'')+'”.'+(others.length?' '+others.map(name).join(', ')+' cũng chưa quyết định.':''),
    lead:[...(mine?.abilityDescription?[mine.abilityDescription]:[]),...(solo?[]:[rich(others.length?'Cả nhóm dùng [kỹ năng khi lật|KY_NANG_KHI_LAT] theo thứ tự bất kỳ: ai chốt trước, kỹ năng của người đó xử lý trước.':'Bạn là người cuối cùng còn [kỹ năng khi lật|KY_NANG_KHI_LAT] trong vòng này.')])],
    options:[{id:'use',kind:'USE_REVEAL',label:reflect?'Mượn kỹ năng':'Sử dụng',assetId:'ability-reveal',note:reflect?'Dùng kỹ năng và điểm hành động của Thủ vệ được chọn':'Thực hiện kỹ năng ngay bây giờ'+(critter&&offer('USE_REVEAL').undo==='lock'?', không quay lại được':'')},{id:'skip',kind:'SKIP_REVEAL',label:reflect?'Dùng '+mine.ap+' điểm hành động của lá này':'Bỏ qua',...(reflect?{assetId:'hud-ap'}:{}),note:reflect?'Không mượn kỹ năng trong vòng này':'Không dùng kỹ năng này trong vòng này'},
      ...(critter?[{id:'critter',kind:'USE_CRITTER',label:'Dùng '+critterName(me.factionId)+' trước',assetId:critters[me.factionId][0],note:critters[me.factionId][2].replace(/\[([^\]|]+)\|[A-Z_]+\]/g,'$1')}]:[])]}};
}
// What the shared step back would take back, so nobody undoes a teammate unknowingly.
function undoText(state,viewer,{rows,roster}){
  const step=state.undoStep;if(!step)return null;
  const who=step.actorId===viewer?'bạn':rows.find(r=>r.id===step.actorId)?.name??'người chơi khác',face=roster.find(r=>r.id===step.actorId)?.revealedCard?.cardFace,skill=face?.abilityLabel??'kỹ năng';
  // A borrowed ability still open, or one that only lasts, means the step was the borrowing.
  const took=face?.borrowed&&(!face.activation?.endsWith('_REVEAL')||arr(state.world?.extra?.dotwDigitalFlow?.pending).includes(step.actorId));
  return 'Quay lại: '+(step.kind==='USE_CRITTER'?who+' dùng '+critterName(roster.find(r=>r.id===step.actorId)?.factionId):step.kind==='USE_REVEAL'&&took?who+' mượn '+skill:step.kind==='USE_REVEAL'?who+' dùng '+skill:step.kind==='SKIP_REVEAL'?who+' bỏ qua '+skill:step.kind==='SKIP_REVEAL_ACTIONS'?who+' bỏ qua Linh trùng':'lựa chọn của '+who);
}
export function describeDotw(state,viewer){
  const w=state.world??{},extra=w.extra??{},selection=w.publicSelection,catalog=extra.dotwRoster??{factions:[],leaders:[]};
  const factions=new Map(catalog.factions.map(f=>[f.id,f])),leaders=new Map(catalog.leaders.map(l=>[l.id,l])),byCard=new Map(catalog.leaders.flatMap(l=>l.deck.map(c=>[c.id,{...c,flagAssetId:factions.get(l.factionId)?.assetId}])));
  const rows=arr(w.roster),assignments=new Map(rows.map(r=>[r.id,leaders.get(selection?.participants.find(p=>p.actorId===r.id)?.selected)]));
  const coreLayout=w.board?coreSlotLayout(arr(w.board.edgeMarkers).find(m=>m.definitionId==='gate'),w.board.tiles):undefined;const board=w.board&&{...w.board,tiles:w.board.tiles.map(t=>t.terrainId==='core'&&coreLayout?{...t,slotLayout:coreLayout}:t),edgeMarkers:w.board.edgeMarkers?.map(m=>dotwEdgeArt(m,w.board.tiles)),pieces:w.board.pieces.map(p=>{
    const l=assignments.get(p.ownerId),f=factions.get(l?.factionId);
    return {...p,visualSlot:({organizer:'organizers',camp:'top',factory:'bottom',furnace:'bottom',rewild:'bottom'}[p.definitionId]??'organizers'),...(p.definitionId==='furnace'?{glowAssetId:'furnace-fire',effect:'smoke'}:{}),factionColor:colors[f?.id],visualActive:p.definitionId==='organizer'&&w.phase?.active===p.ownerId&&!state.terminal,assetId:p.definitionId==='organizer'?(portrait[l?.id]??l?.assetId):p.definitionId==='camp'?'camp-'+colors[f?.id]:({factory:'factory',furnace:'furnace',rewild:'rewild'}[p.definitionId]??p.assetId),label:p.definitionId==='organizer'?l?.label??'Thủ lĩnh':({camp:'Trại',factory:'Nhà máy',furnace:'Lò nung',rewild:'Dấu phục hồi'}[p.definitionId]??p.label)};
  })};
  const cards=w.cards??{},zone=id=>arr(cards[id]?.cards),count=id=>cards[id]?.count??0;
  const described=(c,active=false)=>({...byCard.get(c.definitionId),id:c.id,definitionId:c.definitionId,label:byCard.get(c.definitionId)?.label??c.label??c.definitionId,description:byCard.get(c.definitionId)?.description??c.description,active});
  // Strange Reflection: the card in play speaks with the borrowed ability, and says whose it is.
  const reflection=extra.dotwReflection??null,lending=(c,actorId)=>{
    const other=reflection?.actorId===actorId&&reflection.cardId===c.id?byCard.get(reflection.definitionId):null;if(!other?.cardFace||!c.cardFace)return c;
    const {ap,abilityId,abilityLabel,abilityDescription,activation}=other.cardFace;
    return {...c,description:other.description,cardFace:{...c.cardFace,ap,abilityId,abilityLabel,abilityDescription,activation,borrowed:{from:other.label+' ('+(rows.find(r=>r.id===reflection.fromActorId)?.name??'người chơi khác')+')',own:{abilityLabel:c.cardFace.abilityLabel,abilityDescription:c.cardFace.abilityDescription}}}};
  };
  // One person sees and plays both factions in a solo game.
  const solo=!!state.solo,pickable=new Set(solo?arr(arr(state.legalActions).find(a=>a.kind==='SELECT_CARD'&&a.enabled)?.targets).map(t=>t.id):[]);
  const shared=solo&&board?soloHand(rows.map((r,i)=>({r,flagAssetId:factions.get(assignments.get(r.id)?.factionId)?.assetId,active:zone('p'+(i+1)+'-active').map(c=>lending(described(c,true),r.id)),held:zone('p'+(i+1)+'-hand').map(c=>described(c))})),pickable):null;
  const fallen=zone('shared-burial').map(c=>described(c));
  let hand=null;
  const roster=rows.map((r,i)=>{
    const l=assignments.get(r.id),f=factions.get(l?.factionId),p='p'+(i+1)+'-',resources=extra.publicResources?.[r.id]??{},isOwn=solo||r.id===viewer,finished=arr(w.phase?.retired).includes(r.id);
    const active=zone(p+'active').map(c=>lending(described(c,true),r.id)),ownedHand=zone(p+'hand').map(c=>described(c)),used=arr(extra.usedCards?.[r.id]).map(c=>described(c)),campCount=board?.pieces.filter(p=>p.ownerId===r.id&&p.definitionId==='camp').length??0;
    const breachCount=board?.edgeMarkers?.filter(m=>m.assetId==='breach-'+colors[f?.id]).length??0,ownFallen=fallen.filter(c=>l?.deck.some(x=>x.id===c.definitionId));
    const excluded=new Set([...active,...used,...ownFallen,...(isOwn?ownedHand:[])].map(c=>c.definitionId));
    const recipe=arr(l?.deck).filter(c=>!excluded.has(c.id)).map(c=>({...c,flagAssetId:f?.assetId})),usedCount=count(p+'used');
    if(shared)hand=shared.hand;else if(isOwn&&board){hand={label:'Tay bài ('+ownedHand.length+')',actionKind:'SELECT_CARD',cards:[...active,...ownedHand],viewOnlyAllowed:true,assetId:'pile-hand'};}
    const library=l&&board?{label:f.label+' · '+l.label,skills:{leaderLabel:l.label,assetId:'ability-reveal',cards:arr(l.deck)},tabs:[
      ...(shared?[shared.tab]:isOwn?[{label:'Tay bài',cards:[...active,...ownedHand],pileAssetId:'pile-hand',count:active.length+ownedHand.length}]:[{label:'Đang hoạt động',pileAssetId:'status-active-run',cards:active,count:active.length}]),
      {label:'Bộ bài',cards:recipe,pileAssetId:'pile-deck',count:isOwn?count(p+'deck'):count(p+'deck')+count(p+'hand'),note:solo?'Các lá còn trong bộ bài của phe này, không theo thứ tự rút.':'Danh sách thành phần có thể còn trong bộ bài; không thể hiện thứ tự rút hoặc lá nào nằm trên tay phe khác.'},
      {label:'Đã dùng',cards:used,pileAssetId:'pile-used',count:usedCount,note:usedCount>used.length?'Một số lá được đưa vào Đã dùng mà không lật công khai.':undefined},
      {label:'Đã ngã xuống',cards:ownFallen,pileAssetId:'pile-fallen',count:ownFallen.length}]}:null;
    return {...r,assetId:(portrait[l?.id]??l?.assetId),flagAssetId:f?.assetId,factionId:f?.id,factionColor:colors[f?.id],active:w.phase?.active===r.id&&!state.terminal,finished,goalAssetId:finished?'status-goal':undefined,firstPlayerAssetId:!solo&&!finished&&w.phase?.order?.[0]===r.id?'first-player':undefined,library,
      info:board?cardInfo(r.name):undefined,metrics:board?[flagged(metric('hp',4-(resources.damage??0),4,'hud-hp','Sinh lực'),!finished&&4-(resources.damage??0)<=2,'warn','Sinh lực thấp'),flagged(metric('breach',breachCount,12/rows.length,'hud-breach','Đục lỗ tường'),!finished&&breachCount>=12/rows.length,'warn','Đã dùng hết lượt đục lỗ'),...(campCount<8-rows.length?[flagged(metric('support',resources.support??0,campCount+1,'hud-support','Ủng hộ cho trại kế tiếp'),!finished&&(resources.support??0)>=campCount+1,'ready','Đủ để xây trại')]:[]),flagged(metric('camp',campCount,8-rows.length,'camp-'+colors[f?.id],'Trại'),!finished&&campCount>=8-rows.length,'ready','Đủ trại để xâm nhập Lõi')].map(x=>explained(x)):[],
      items:board?items.map((id,i)=>({id,assetId:id,label:itemLabels[i],available:resources[id]===1})).concat(critters[f?.id]&&Number.isSafeInteger(resources.critter)&&!finished?[{id:'critter',assetId:critters[f.id][0],label:critterName(f.id),available:resources.critter===1}]:[]).map(x=>explained(x,f?.id)):[],revealedCard:active[0]??null};
  });
  const m=extra.dotwCompanyBoard,supply=m?.supply;
  const total=id=>arr(board?.tiles).reduce((n,t)=>n+(t.counters?.[id]??0),0);
  const hudCounters=supply?[metric('toxic',m.toxicTrack??0,6,'hud-toxic','Thang độc tố'),metric('mech',total('mech')+(m.coreRestored?1:0),20,'mech','Cơ giáp'),metric('wall',arr(board?.edgeMarkers).filter(x=>x.definitionId==='wall').length,34,'wall','Tường'),metric('pollution',total('pollution')+(m.toxicTrack??0)+(m.reservedPollution??0),30,'pollution','Ô nhiễm'),metric('factory',arr(board?.pieces).filter(p=>p.definitionId==='factory').length,3,'factory','Nhà máy')]:[];
  const burialHud=board?Object.entries(habitatLabels).map(([assetId,label],i)=>({...metric('burial-'+i,fallen.filter(c=>c.habitatAssetId===assetId).length,2,assetId,label),dangerAt:1})):[];
  const perimeterHud=board?{info:hudInfo,inventory:hudCounters.filter(x=>x.id!=='toxic').map(x=>noted(limited(x))),toxic:noted(hudCounters.find(x=>x.id==='toxic')),direction:m?.machineDirection?noted({id:'machine-direction',assetId:'engine-profile',label:'Hướng Máy',value:m.machineDirection==='RIGHT'?'Phải':'Trái'}):null,burial:burialHud,rewild:noted(metric('rewild',count('shared-rewild-placed'),count('shared-rewild-bag')+count('shared-rewild-placed'),'rewild','Dấu phục hồi'))}:null;
  const resolve=[...arr(w.resolvingCards)];const child=extra.machineChild;if(child&&!resolve.some(r=>r.sequenceId===child.sequenceId))resolve.splice(Math.min(1,resolve.length),0,child);

  const machineMeta=new Map([...(extra.machineCatalog?.machines??[]),...(extra.machineCatalog?.factories??[])].map(c=>[c.id,c]));
  // The approved faces name the card once; "Khó" and "#N" are badges, not part of the name.
  const cardArt=(definitionId,fallback)=>{const m=machineMeta.get(definitionId),art=machineCardArt[m?.type];return art?{assetId:art,illustrated:true,machineType:m.type,hard:m.hard===true,family:m.number?'factory':'machine',faceLabel:m.label.replace(/ · khó$| #\d+$/,''),badge:m.number?'#'+m.number:m.hard?'Khó':null}:{assetId:fallback};};
  const resolvingCards=resolve.map(r=>({...r,card:{...r.card,...cardArt(r.card?.definitionId,machineArt[r.sequenceId]??'pile-deck')}}));
  const next=extra.nextMachineCard,nextMachineCard=next?{...next,...cardArt(next.definitionId,'engine-profile')}:null;
  const displayMachine=(c,assetId)=>({...machineMeta.get(c.definitionId),id:c.id,definitionId:c.definitionId,...cardArt(c.definitionId,assetId),label:machineMeta.get(c.definitionId)?.label??c.definitionId});
  // The room's own 7 cards, chosen when it was created. A card leaves this list while
  // it resolves and once it is used; nothing here says in which order they will come.
  const roomDeck=arr(extra.machineDeck).map(id=>machineMeta.get(id)).filter(Boolean),machineOut=new Set(['shared-machine-active','shared-machine-child','shared-machine-discard'].flatMap(id=>zone(id).map(c=>c.definitionId)));
  const deckLeft=[false,true].flatMap(hard=>roomDeck.filter(c=>(c.hard===true)===hard&&!machineOut.has(c.id)).map(c=>({...c,...cardArt(c.id,'engine-profile'),section:hard?'Lá khó: thêm bước số đỏ':'Lá thường'})));
  const hardInRoom=roomDeck.filter(c=>c.hard).length,deckNote='Bộ bài Máy của phòng này có '+roomDeck.length+' lá: '+(roomDeck.length-hardInRoom)+' lá thường và '+hardInRoom+' lá khó, theo tùy chọn lúc tạo phòng. Trên đây là các lá còn trong bộ bài, không theo thứ tự rút.';
  // Every tab counts exactly the cards it lists. A card being resolved has left its deck and is
  // not used yet, so the note names it instead of leaving the numbers one short.
  const factories=arr(extra.machineCatalog?.factories),factoryOut=new Set(['shared-factory-active','shared-factory-discard'].flatMap(id=>zone(id).map(c=>c.definitionId)));
  const pile=(label,pileAssetId,cards,note,...open)=>{const now=open.flatMap(id=>zone(id)).map(c=>machineMeta.get(c.definitionId)?.label).filter(Boolean);return {label:label+' · '+cards.length,pileAssetId,cards,note:[note,now.length?'Đang xử lý, chưa tính vào tab nào: '+now.join(', ')+'.':''].filter(Boolean).join(' ')||undefined};};
  const machineLibrary=board?{label:'Phe người máy',tabs:[
    pile('Bài Máy','pile-deck',deckLeft,deckNote,'shared-machine-active','shared-machine-child'),
    pile('Máy đã dùng','pile-used',zone('shared-machine-discard').map(c=>displayMachine(c,'engine-profile'))),
    pile('Bài Nhà máy','pile-deck',factories.filter(c=>!factoryOut.has(c.id)).map(c=>({...c,...cardArt(c.id,'factory')})),'Bộ bài Nhà máy có '+factories.length+' lá. Trên đây là các lá còn trong bộ bài, không theo thứ tự rút.','shared-factory-active'),
    pile('Nhà máy đã dùng','pile-used',zone('shared-factory-discard').map(c=>displayMachine(c,'factory')))]}:null;
  const machineSide=machineLibrary?machinePanel({left:deckLeft,total:roomDeck.length,factoriesLeft:machineLibrary.tabs[2].cards.length,counters:hudCounters.filter(x=>x.id!=='toxic').map(limited),board,ended:!!state.terminal}):null;
  // The whole deck of this room in printed order, with what has already come out of it.
  if(machineSide)machineSide.deck=roomDeck.map(c=>({id:c.id,type:c.type,hard:c.hard===true,left:!machineOut.has(c.id),next:next?.definitionId===c.id}));
  const phase=w.phase,stage=phase?.phaseId;
  const me=roster.find(r=>r.id===viewer),leader=board?.pieces.find(p=>p.definitionId==='organizer'&&p.ownerId===viewer);let actionMenu=null;
  if(me&&leader&&stage==='act'&&phase.active===viewer&&!me.finished&&!state.terminal){
    const own=extra.publicResources?.[viewer]??{},ap=own.ap??0,damage=own.damage??0,change=(label,from,to)=>label+' '+from+' → '+to,effects={HEAL:change('Sinh lực',4-damage,4),USE_POTIONS_HEAL:change('Sinh lực',4-damage,4),USE_BREAD:change('Điểm hành động',ap,ap+1)},ability=me.revealedCard?.cardFace?.abilityId,
      // Why some lit tiles are far away, said with this turn's own card.
      ground=habitatLabels[me.revealedCard?.habitatAssetId],reach=ground?[{assetId:me.revealedCard.habitatAssetId},...rich(String(me.revealedCard.label).split(/\s[-–—]\s/)[0]+' đi được nhiều [ô '+ground+' liền nhau|HANH_LANG] trong một lần di chuyển.')]:null;
    actionMenu={pieceId:leader.id,label:leader.label,actionsLabel:'Hành động',actionsConcept:'HANH_DONG_AP',actionsReason:rich(ap>0?'Chưa có hành động nào đủ điều kiện.':'Đã hết [điểm hành động|HANH_DONG_AP].'),risk:rollRisk(extra.dotwActionRisk,damage),spent:ap===0,...(reach?{hints:{MOVE:reach,USE_MAPS_MOVE:reach}}:{}),itemsConcept:'DUNG_VAT_PHAM',effects,confirmNotes:ap>0?{END_ACTIONS:'Còn '+ap+' điểm hành động chưa dùng sẽ mất.'}:{},prompt:ap>0?'Bấm '+leader.label+' trên bản đồ để chọn hành động. Còn '+ap+' điểm hành động.':'Đã hết điểm hành động. Bấm '+leader.label+' trên bản đồ nếu muốn dùng vật phẩm.',
      ...(Number.isSafeInteger(own.critter)?{extras:[{kind:'USE_CRITTER',label:'Dùng '+critterName(me.factionId),assetId:critters[me.factionId][0],concept:'LINH_TRUNG',usualCost:{resourceId:'critter',amount:-1},note:critters[me.factionId][2].replace(/\[([^\]|]+)\|[A-Z_]+\]/g,'$1'),reason:rich(own.critter===1?'Chưa có mục tiêu hợp lệ.':'[Xây một trại|XAY_TRAI] để dùng được Linh trùng.')}]}:{}),
      actions:actionRows.filter(x=>!x[3]||x[3]===ability).map(([kind,reason,note])=>({kind,usualCost:{resourceId:'ap',amount:-1},note:note??effects[kind],concept:kindConcepts[kind],reason:rich(ap>0?reason:'Đã hết [điểm hành động|HANH_DONG_AP].')})),
      items:me.items.filter(i=>itemUses[i.id]).map(i=>({...i,concept:itemConcepts[i.id],uses:itemUses[i.id].filter(u=>!u[3]||u[3]===ability).map(([kind,label,reason])=>({kind,label,reason:rich(reason),note:effects[kind],concept:kindConcepts[kind],usualCost:{resourceId:i.id,amount:-1}}))}))};
  }
  const choosing=state.pendingChoice?.ownerId===viewer,critter=choosing&&/^Linh trùng /.test(state.pendingChoice.presentation?.prompt??'')?me?.factionId:null,source=choosing&&!critter&&stage==='reveal'?arr(state.effectBatches?.[0]?.actorStatuses).find(x=>x.status==='processing')?.actorId??viewer:null,asked=roster.find(r=>r.id===source)?.revealedCard?.cardFace;
  // Rules worth reading before answering the current question.
  const choiceNeeds=choosing?choiceInfo(state.pendingChoice,{stage,asked,critter,me,roster}):null;
  const target=8-rows.length,outcome=phase?.outcome,ending=state.terminal&&board?{won:outcome==='all-in-core',title:outcome==='all-in-core'?'Chiến thắng!':'Cả nhóm thua',reason:outcome==='all-in-core'?'Tất cả các phe đã xâm nhập Lõi.':dotwLossText(outcome,extra.machineLoss)??'Ván đã kết thúc.',summary:'Ván kết thúc ở vòng '+phase.round+'.',
    rows:roster.map(r=>({id:r.id,name:r.name,assetId:r.assetId,detail:assignments.get(r.id)?.label??'',reached:r.finished,status:r.finished?'Đã vào Lõi':'Chưa vào Lõi',metrics:r.metrics.filter(m=>['camp','support','hp'].includes(m.id)).map(({alert,alertLabel,...m})=>m)}))}:null;
  const reveal=revealStep(state,viewer,{rows,roster,stage}),critterMoon=(catalog.leaders??[]).some(l=>l.edition)||rows.some(r=>Number.isSafeInteger(extra.publicResources?.[r.id]?.critter));
  const choiceConcepts=!choosing?[]:critter?['LINH_TRUNG']:asked?[abilityConcepts[asked.abilityId]??'KY_NANG_KHI_LAT']:choiceRule(state.pendingChoice,stage);
  const help=rows.length?{...welcome(rows.length,me?.factionColor?'camp-'+me.factionColor:null),game:gameFlow(critterMoon),screen:screenGuide(rich,{critterMoon}),rules:{groups:critterMoon?[...ruleGroups,critterMoonRules]:ruleGroups}}:null;
  const view={help,ending,choiceInfo:choiceNeeds,firstPlayerNote:[rich('Người này đi trước trong [pha hành động|NGUOI_CHOI_DAU_TIEN]. Mọi người cần chọn cùng một người; có thể đổi phiếu tới khi cả nhóm thống nhất.')],handNote:rich('Thủ vệ bạn chọn quyết định [điểm hành động|HANH_DONG_AP] và kỹ năng của phe bạn trong vòng này. Mọi phe lật cùng lúc; không thể đổi lá sau khi chốt.'),turnSide:!board||state.terminal?null:stage==='auto'||resolve.length?'machine':['collect','reveal','act'].includes(stage)?'defenders':null,waiting:reveal.waiting??waitingNote(state,viewer,{rows,roster,stage,resolvingCards}),waitingFor:reveal.waiting?reveal.waitingFor:[state.pendingChoice?.ownerId??(stage==='act'?state.world?.phase?.active:null)].filter(id=>id&&id!==viewer),decision:reveal.decision??null,offerPrompt:reveal.prompt??null,offerLabels:me?.factionId?{USE_CRITTER:'Dùng '+critterName(me.factionId),SKIP_REVEAL_ACTIONS:'Bỏ qua'}:{},instantOffers:['SKIP_REVEAL_ACTIONS'],undoLabel:undoText(state,viewer,{rows,roster}),choiceNote:asked?asked.abilityDescription:null,choiceConcepts,kindConcepts,balances:extra.publicResources??{},publicSelection:selection,board,actionMenu,roster,hand,hudCounters,perimeterHud,phase:({collect:'Chọn Thủ vệ',reveal:'Lật Thủ vệ',act:'Pha hành động',auto:'Bước rút bài Máy'})[stage]??'Thiết lập',round:phase?.round?'Vòng '+phase.round:'',status:stage==='act'?(factions.get(assignments.get(phase?.active)?.factionId)?.label??''):'',resolvingCards,nextMachineCard,machineLibrary,machineSide,instructions:stage==='auto'?'Máy đang xử lý hiệu ứng trên bàn cờ.':stage==='act'?'Chọn hành động hoặc vật phẩm; kết thúc hành động để rút bài Máy.':'',result:phase?.outcome==='all-in-core'?'Chiến thắng! Tất cả các phe đã xâm nhập Lõi.':phase?.outcome?'Thất bại. '+(dotwLossText(phase.outcome,extra.machineLoss)??phase.outcome):undefined};
  if(!solo)return view;
  // Same view, worded for one person: turns instead of rounds, factions instead of players.
  return {...view,...Object.fromEntries(['choiceInfo','perimeterHud','decision','machineLibrary'].map(k=>[k,soloWords(view[k])])),undoLabel:null,
    help:help?{...soloWelcome(help,iconText),game:soloFlow(rich,flowExample,critterMoon),screen:screenGuide(rich,{critterMoon,solo:true}),rules:{groups:help.rules.groups.map(g=>({...g,title:g.title.replace('Vòng chơi và lượt','Lượt chơi'),ids:g.ids.filter(id=>!['THU_TU_LUOT','NGUOI_CHOI_DAU_TIEN'].includes(id))}))}}:null,
    ending:ending?{...ending,title:ending.won?ending.title:'Bạn đã thua',reason:ending.won?'Cả hai phe đã xâm nhập Lõi.':soloWords(ending.reason),summary:'Ván kết thúc ở lượt '+phase.round+'.',restartNote:'Ván mới giữ nguyên phiên bản chơi và số lá Máy khó; bạn chọn lại hai phe.'}:null,
    ...(choiceNeeds&&stage==='auto'&&!state.pendingChoice.ordered?{choiceInfo:{...soloWords(choiceNeeds),title:soloWords(choiceNeeds.title)+' · '+me?.name}}:{}),
    roster:roster.map(r=>({...r,metrics:soloWords(r.metrics),items:soloWords(r.items),info:soloWords(r.info)})),
    setupPlacementView:soloPlacement(extra.dotwSetupPlacement,roster,rich),
    handPrompt:'Chọn Thủ vệ cho lượt này từ Tay bài chung. Phe của lá đó sẽ hành động.',
    handNote:rich('Phe của lá bạn chọn hành động lượt này. Thủ vệ quyết định [điểm hành động|HANH_DONG_AP] và kỹ năng; không thể đổi lá sau khi chốt.'),
    waiting:null,firstPlayerNote:null,round:phase?.round?'Lượt '+phase.round:'',firstRound:'Lượt 1',result:view.result?soloWords(view.result):undefined};
}
// Rules told with steps and small pictures instead of one drawn page.
export const ruleTopics={DIA_HINH:terrainTopic(rich)};
export function mount(root,context){
  const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('style.css',import.meta.url).href;document.head.append(css);root.classList.add('dotw-release');
  let view=null,disposed=false;
  const fit=()=>{if(typeof window!=='undefined'&&root.getBoundingClientRect){root.style.setProperty('--dotw-available',Math.max(240,window.innerHeight-root.getBoundingClientRect().top-6)+'px');}};
  fit();css.addEventListener('load',fit,{once:true});if(typeof window!=='undefined'){window.addEventListener('resize',fit);window.visualViewport?.addEventListener('resize',fit);}
  const getPack=name=>fetch(new URL(name+new URL(import.meta.url).search,import.meta.url),{signal:context.signal}).then(r=>{if(!r.ok)throw Error('Không tải được tài nguyên DOTW');return r.json();});
  const ready=Promise.all([getPack('asset-pack.json'),getPack('card-art-pack.json'),getPack('rule-concepts.json').catch(()=>null),getPack('concept-overview-pack.json').catch(()=>null)]).then(([pack,cardArtPack,ruleConcepts,overviewPack])=>{if(!disposed){view=mountDotwView(root,context,{pack,cardArtPack,ruleConcepts,overviewPack,topics:ruleTopics,base:new URL('./',import.meta.url),describe:describeDotw,setupLayout:true,history:dotwHistory,setupActions:{select:'SELECT_FACTION',clear:'CLEAR_FACTION',finalize:'START_SETUP'}});}}).catch(e=>{if(!disposed)root.textContent=e.message;});
  function dispose(){disposed=true;css.removeEventListener('load',fit);if(typeof window!=='undefined'){window.removeEventListener('resize',fit);window.visualViewport?.removeEventListener('resize',fit);}view?.dispose();css.remove();root.classList.remove('dotw-release');context.signal?.removeEventListener('abort',dispose);}
  context.signal?.addEventListener('abort',dispose,{once:true});return {dispose,ready};
}
