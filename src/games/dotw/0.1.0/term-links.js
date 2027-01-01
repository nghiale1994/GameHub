// Words of the guidance that open their rule. Longer phrases win over the words inside them;
// each rule is linked once per message, so a sentence stays easy to read.
const terms=[
  ['KY_NANG_KHI_LAT','kỹ năng khi lật'],['KY_NANG_DUY_TRI','kỹ năng duy trì'],
  ['HANH_DONG_AP','điểm hành động','\\d+ điểm','hành động'],
  ['THU_VE_NGA_XUONG','Thủ vệ ngã xuống','ngã xuống'],['RUT_THU_VE','rút (?:\\d+|một) lá Thủ vệ'],['THU_VE_DANG_HOAT_DONG','Thủ vệ đang hoạt động','Thủ vệ'],
  ['NGUOI_CHOI_DAU_TIEN','Người chơi đầu tiên','Phe đầu tiên','người đi đầu','đi đầu'],
  ['NHAN_VAT_PHAM','nhận (?:\\d+ |một )?vật phẩm(?: tùy chọn)?','\\d+ vật phẩm khác tùy chọn','\\d+ vật phẩm tùy chọn'],['DUNG_VAT_PHAM','dùng vật phẩm','vật phẩm'],
  ['XAY_TRAI','xây (?:\\d+ |một )?trại'],['CHUYEN_TRAI','chuyển (?:\\d+ |một )?trại'],['TRAI_VA_TRAI_KHOI_DAU','trại khởi đầu','trại'],
  ['DICH_CHUYEN_THU_LINH','dịch chuyển(?: thủ lĩnh)?'],['DI_CHUYEN','di chuyển'],['HANH_LANG','hành lang'],['DIA_HINH','địa hình phe','địa hình'],
  ['KEO_CO_GIAP','kéo (?:\\d+ |một )?cơ giáp'],['TRIEN_KHAI_CO_GIAP','triển khai(?: cơ giáp)?','thêm (?:\\d+ )?cơ giáp'],['TRUY_DUOI','truy đuổi'],['TIEU_DIET_CO_GIAP','tiêu diệt(?: (?:\\d+ |một )?cơ giáp)?','cơ giáp'],
  ['DUC_LO_TUONG','dấu đục lỗ','đục lỗ(?: (?:\\d+ |một )?tường)?','tường'],
  ['PHUC_HOI_NHA_MAY','phục hồi(?: nhà máy)?'],['DAU_PHUC_HOI','dấu phục hồi'],['XAY_NHA_MAY','xây (?:\\d+ |một )?nhà máy','dựng (?:\\d+ |một )?nhà máy','thêm (?:\\d+ |một )?nhà máy','nhà máy'],
  ['THANG_DOC_TO','thang độc tố'],['THAM_HOA_DOC_TO','thảm họa(?: độc tố)?'],['PHAT_TAN_O_NHIEM','phát tán ô nhiễm','tán ô nhiễm','phát tán','thêm (?:\\d+ )?ô nhiễm'],['DON_O_NHIEM','dọn(?: ô nhiễm)?','ô nhiễm'],
  ['XAM_NHAP_LOI','xâm nhập Lõi','vào (?:được )?Lõi'],['LOI_VA_CONG','cổng vào Lõi','Lõi','cổng'],
  ['SAT_THUONG_TAM_XA','xúc xắc sát thương tầm xa','sát thương tầm xa'],['XUC_XAC_SAT_THUONG','xúc xắc sát thương','xúc xắc'],['SAT_THUONG_CAN_CHIEN','sát thương cận chiến'],['HOI_PHUC_SINH_LUC','hồi (?:phục |\\d+ )?sinh lực'],['SAT_THUONG_VA_SINH_LUC','sát thương','sinh lực'],
  ['CUOI_DA_DUNG','đưa vào cuối Đã dùng'],['UNG_HO','ủng hộ'],['LINH_TRUNG','Linh trùng'],['TAP_HOP','tập hợp'],
  ['RUT_THEM_BAI_MAY','rút thêm (?:\\d+ |một )?(?:lá )?bài Máy'],['BUOC_RUT_BAI_MAY','lá bài Máy','bài Máy','lá Máy'],['XAO_LAI_BAI','xáo lại'],['CONG_KHAI_BAI_MAY','công khai'],
  ['HUONG_MAY','hướng Máy','hướng (?:Trái|Phải|trái|phải)','đảo hướng'],['DOI_TUYEN','đổi tuyến'],['TIEN_NHIP','tiến nhịp'],['DUA_BAI_DA_DUNG','Trạm giám sát'],
  // Item names carry a capital: "trên bản đồ" is the board, "Bản đồ" is the item.
  ['BAN_DO','=Bản đồ'],['TEN_LUA','=Tên lửa'],['BANH_MI','=Bánh mì'],['THUOC','=Thuốc'],
].flatMap(([id,...words])=>words.map(w=>({id,word:w})));
const source=w=>{if(w[0]==='=')return w.slice(1);const first=w[0],up=first.toLocaleUpperCase('vi'),low=first.toLocaleLowerCase('vi');return up===low?w:'['+low+up+']'+w.slice(1);};
const plainLength=w=>w.replace(/\(\?:[^()]*(?:\([^()]*\)[^()]*)*\)\??/g,'').length;
const ordered=[...terms].sort((a,b)=>plainLength(b.word)-plainLength(a.word));
// Names in quotes stay whole: a skill may be called after one of these words.
const pattern=new RegExp('“[^”]*”|(?<![\\p{L}\\d])(?:'+ordered.map(t=>'('+source(t.word)+')').join('|')+')(?!\\p{L})','gu');
export const termConcepts=Object.freeze([...new Set(terms.map(t=>t.id))]);
/** Plain text as runs; `seen` holds the rules this message already links. */
export function linkTerms(text,seen=new Set()){
  const runs=[],plain=t=>{if(!t)return;const last=runs.at(-1);if(last&&!last.conceptId)last.text+=t;else runs.push({text:t});};let at=0;
  for(const m of String(text??'').matchAll(pattern)){
    const index=m.slice(1).findIndex(x=>x!==undefined),id=ordered[index]?.id;plain(text.slice(at,m.index));at=m.index+m[0].length;
    if(!id||seen.has(id))plain(m[0]);else{seen.add(id);runs.push({text:m[0],conceptId:id});}
  }
  plain(String(text??'').slice(at));return runs;
}
