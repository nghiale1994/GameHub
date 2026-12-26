/** Synthetic roster v1, TEST ONLY. Not the approved DOTW product roster.
 * Records exercise the authority, never use as product definitions.
 * Balance values are provisional until whole-game playtesting. */
const gain=(resource,amount)=>({kind:'gain',resource,amount});
const choice=(a,b,amount)=>({kind:'choice',resources:[a,b],amount});
const aid=(resource,amount)=>({kind:'aid',resource,amount});
const trade=(resource,amount)=>({kind:'trade',resource,amount});
const low=(resource,amount)=>({kind:'low-health',resource,amount});
const passive=(resource,amount,scope='owner')=>({kind:'passive',resource,amount,scope});
const lead={kind:'initiative'};
const card=(id,label,ap,...effects)=>({id,label,ap,effects});
const leader=(id,label,setup,cards)=>({id,label,setup,cards});
const faction=(id,label,setup,base,leaders)=>({id,label,setup,base,leaders});

export const rosterVersion='1.0.0';
export const startingHandSize=3;
export const rosterResources=Object.freeze({
  ap:{min:0,max:5},hp:{min:0,max:6},guard:{min:0,max:3},supply:{min:0,max:4},focus:{min:0,max:3}
});
const data=[
  faction('mist-arch','Vòm Sương',gain('guard',1),[
    card('mist-sentinel','Người Gác Vòm',2,gain('guard',2)),
    card('mist-medic','Người Vá Áo Sương',3,low('hp',2)),
    card('mist-guide','Kẻ Đọc Gió',3,choice('guard','focus',1))
  ],[
    leader('mist-van','Vân Mộc',gain('hp',1),[
      card('mist-weaver','Thợ Dệt Màn',2,passive('guard',1)),
      card('mist-well','Người Giữ Giếng',3,aid('hp',2)),
      card('mist-anchor','Người Neo Mây',4,trade('guard',2))
    ]),
    leader('mist-ngan','Ngân Lam',gain('focus',1),[
      card('mist-crossing','Người Canh Lối',3,lead),
      card('mist-rain','Người Hứng Mưa',2,passive('hp',1,'all')),
      card('mist-shelter','Thợ Dựng Mái',3,gain('guard',1),gain('hp',1))
    ])
  ]),
  faction('lumen-works','Xưởng Lưu Quang',gain('supply',1),[
    card('lumen-salvage','Thợ Gom Mảnh',3,gain('supply',2)),
    card('lumen-calibrate','Thợ Chỉnh Kim',2,choice('supply','focus',2)),
    card('lumen-rivet','Thợ Đóng Chốt',4,gain('guard',1))
  ],[
    leader('lumen-khoi','Khôi Tinh',gain('supply',1),[
      card('lumen-circuit','Người Nối Dây',3,aid('supply',2)),
      card('lumen-battery','Người Giữ Pin',2,passive('supply',1)),
      card('lumen-pump','Thợ Bơm Nước',3,trade('hp',3))
    ]),
    leader('lumen-anh','Ánh Sa',gain('guard',1),[
      card('lumen-compass','Thợ Chế La Bàn',4,lead),
      card('lumen-workshop','Người Trực Xưởng',2,passive('guard',1,'all')),
      card('lumen-lens','Thợ Mài Kính',3,gain('focus',2))
    ])
  ]),
  faction('red-cloud','Đoàn Mây Đỏ',gain('focus',1),[
    card('cloud-signal','Người Phất Cờ',3,lead),
    card('cloud-runner','Người Chạy Dốc',4,gain('focus',1)),
    card('cloud-courier','Người Giữ Túi Tin',2,aid('supply',1))
  ],[
    leader('cloud-lac','Lạc Diệp',gain('focus',1),[
      card('cloud-lookout','Người Canh Vách',2,passive('focus',1)),
      card('cloud-sprint','Người Vượt Dốc',4,trade('focus',2)),
      card('cloud-beacon','Người Châm Đèn',3,aid('guard',2))
    ]),
    leader('cloud-dao','Đào Thạch',gain('hp',1),[
      card('cloud-navigator','Người Vạch Đường',3,gain('focus',1),lead),
      card('cloud-rescue','Người Đỡ Vai',3,aid('hp',1)),
      card('cloud-relay','Người Chuyền Tin',2,passive('focus',1,'all'))
    ])
  ]),
  faction('far-relay','Mạng Nối Xa',gain('hp',1),[
    card('relay-helper','Người Chia Lương',3,aid('supply',2)),
    card('relay-repair','Người Vá Trạm',3,choice('hp','guard',1)),
    card('relay-watcher','Người Trực Đèn',2,passive('supply',1,'all'))
  ],[
    leader('relay-phi','Phi Hà',gain('supply',1),[
      card('relay-cook','Người Nhóm Bếp',2,aid('hp',2)),
      card('relay-porter','Người Gánh Hộ',4,gain('supply',1),gain('guard',1)),
      card('relay-radio','Người Bắt Sóng',3,lead)
    ]),
    leader('relay-thuy','Thủy Đăng',gain('guard',1),[
      card('relay-rope','Người Bện Dây',3,aid('guard',2)),
      card('relay-remedy','Người Pha Thuốc',3,low('hp',3)),
      card('relay-night','Người Chờ Bình Minh',2,passive('focus',1,'all'))
    ])
  ])
];
export function originalRoster(){return structuredClone(data);}
