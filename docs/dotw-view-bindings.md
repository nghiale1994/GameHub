# DOTW view bindings

Module: src/games/dotw/0.1.0/view-bindings.js.

mountDotwView receives a joined context, the approved pack and its release directory URL, a viewer-safe describe function, setup action names and optional session options. It delegates to the shared game view. The describe function supplies authoritative projection coordinates, pieces, roster, hand and phase. Terrain codes R, DB, DL, N bind to approved forest, plains, wetland and mountain assets. Unknown terrain fails closed. Setup board-ready payloads use the same binding before the visible placement deltas.

Resource IDs ap, hp and damage bind to HUD icons. A RANDOM_RESOLVED event may provide an explicit displayFace of target, double-slash or blank. The adapter does not calculate outcomes. Existing assets remain byte-identical.

Validation: three Node tests verify mapping, setup presentation and mounting with a DOM stand-in. Full suite 92/92 PASS. The module is unregistered and excluded from dist. Actual DOTW authority, complete domain content, room release and real viewport QA remain pending. No new game or scenario was created.

## Audit and extension in GameHub 0.13.0

0.12.2 implemented useful terrain mapping and a minimal view mount, verified by its original 3 tests. Gaps: an incomplete approved pack was accepted until a later resolver failure; a bad projection could leave old actions clickable; no actual authenticated HTTP setup through mountDotwView. The prior map/HUD bindings were limited to the 13 asset subset.

The existing unregistered development pack now contains all 63 original LOCKED shared assets (42,021,007 bytes). Each copy was verified against the source registry SHA-256 and original master bytes. No masters or art altered. Source package is intentionally excluded from dist until the real release contract exists.

Viewer-safe describe() may supply:
- board with equal axial coordinates, pieces with explicit assetId, optional count/rotationDeg, edgeMarkers with explicit id/from/to/assetId, and numeric tile counters. Marker endpoints must be axial neighbors. Dense board uses a compact token grid; robot counter uses one icon and numeric value. Edges are placed on side midpoints, scale to side length and rotate from geometry unless a supplied rotation overrides.
- hudCounters [{id,label?,assetId?,value,max?}] outside the map; X/Y if max is present. No fabricated counts or denominator.
- roster rows with flagAssetId, assetId, active, finished, goalAssetId, metrics, items [{assetId,label,available}], ongoing [{assetId,label,scope}]. Group icon is added only when scope === 'all'; other scopes never acquire this icon. Finished row fades except goal indicator. Availability is presentation only.
- private hand cards and public selection options can use explicit flagAssetId/assetId, hand cards habitatAssetId. No opponent hand access added.

EDGE_MARKER_CHANGED accepts a viewer-safe upsert/remove delta from authority. Unknown terrain, missing required assets and non-neighbor markers are rejected. On render failure, controls and stale board/hand are cleared and a later valid snapshot can recover. Public-selection and actual action legality remain server-owned. CSS desktop places map then guidance then roster; narrow screens use stacked regions.

Validation: 37 equal hex DOM/geometry stress with seven horizontal rows, crowded center, diagonal sides and compact HUD; actual authenticated 2/3/4-client HTTP setup with mountDotwView, deterministic presentation and neutral contract fixture; edge change and terrain change deltas; invalid projection recovery. 102/102 full suite PASS. Real Chromium/phone layout, scaling/readability, alpha margins and actual DOTW gameplay remain NOT_RUN. No new game/scenario registered.

### 25/12/2026 — UI-04 shared defender library / top-anchored dialog
Latest user decision supersedes auto-closing on draft. Use the existing faction library with its normal tabs and faces; own legal hand cards alone have a Choose button during private collection. Choosing only updates local draft/selection marker, retains modal/tab/scroll and never sends a command; close manually and confirm in the inline guide. Opponent and other tabs remain read-only; remote commits preserve valid draft and public status only. DOTW dialogs anchor at a fixed top offset, header stays visible, content scrolls. Responsive 3/2/1 card columns are a candidate. 17/17 targeted actual-engine DOM/action-session tests PASS, 158-file build PASS; real-browser visual and full regression NOT_RUN. No asset/rule/transport/release changes. See workspace docs/design/P2_UI04_SHARED_HAND_MODAL_20261225.md.
### 25/12/2026 — UI-03 compact horizontal faction cards
User requested larger faction flags and reduced whitespace. Dedicated flag style with existing approved assets, beside organizer portrait; existing status uses empty ability slot if no revealed/ongoing card; otherwise maintains heading and skill display. Four counters span full card width, gaps tightened, all metrics/items/active/goal/privacy and actions preserved. 17/17 focused DOTW DOM/action-session tests PASS; 158-file build PASS; browser visual/full regression NOT_RUN. No rule, artwork, transport or version change. See workspace docs/design/P2_UI03_COMPACT_FACTION_CARDS_20261225.md.
### 25/12/2026 — UI-03 counter and edge art refinement
Larger uniform perimeter HUD typography, one compact red token per 1–3 Mech/Pollution and one content-fitting icon+number token for ≥4, core one Mech as approved. Wall/breach constrained to exact side-length marker box; engine and gate scaled to compensate approved sprite transparent padding; fixed native-up Engine heading conversion and inward gate rotation independent of endpoint order. No PNG/game rules/authority changes. 17/17 focused DOTW DOM/session PASS incl both resources and six gate directions/reversed endpoints; 158-file build PASS. Actual browser dimensions, visual and full regression NOT_RUN. See workspace docs/design/P2_UI03_BOARD_COUNTER_EDGE_REFINEMENT_20261225.md.

### 25/12/2026 — UI-03/05 khung hướng dẫn cố định, chọn trong khung, badge giữa hình

**USER_DECISION / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** Theo ảnh và yêu cầu mới nhất: khung hướng dẫn cao cố định (81.6px desktop, 156px ≤900px), diễn biến một dòng, nội dung dài cuộn bên trong nên không đẩy bàn cờ; mọi phương án, hành động và phiếu người đi đầu chọn ngay trong khung (**thay thế** nút trên thẻ phe và menu ảnh Thủ lĩnh trước đây; ô/quân vẫn chọn trên bàn, lá vẫn chọn trong Tay bài); kết quả ván hiện trong khung; bỏ thanh cuộn trang thừa 4px; badge Đang hoạt động ở giữa hình Thủ vệ. Không đổi luật, asset, API, phiên bản; chỉ sửa nhãn thành "Kết thúc hành động" (cần restart server). Trình duyệt thật 2 client: 2199 mẫu đo cùng kích thước. 17/17 focused PASS, build 158 file PASS; full 275: 256 PASS / 19 FAIL trong setup-builder có từ trước (fixture đặt Trại tuần tự cũ), chưa sửa. Xem [chi tiết](../../docs/design/P2_UI03_FIXED_GUIDE_AND_IN_GUIDE_CHOICES_20261225.md).

### 25/12/2026 — UI-03 trạng thái trên thẻ phe là badge có nền màu

**USER_DECISION / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** Mọi trạng thái trên thẻ phe thành badge có nền: vàng đậm = Đến lượt (đè mép dưới ảnh Thủ lĩnh, không còn làm thẻ cao thêm); xanh dương = Đang xử lý; xanh lá = đã xong/đã chốt/đã bỏ phiếu; vàng nhạt = người chơi còn phải chọn; xanh xám = Chờ xử lý; xám = Bỏ qua/Không còn lượt. Màu đi theo dữ liệu tone, luôn kèm chữ; bảng màu là đề xuất, chờ user duyệt. Nhãn bỏ phiếu rút thành "Chưa bỏ phiếu"; sửa mã SETUP_CAMP_CONFIRMED lộ ra thành "Đã chốt trại khởi đầu". Không đổi luật, asset, API, phiên bản. Trình duyệt thật 2 client đã thấy các badge trại, chọn Thủ vệ, chờ/đang xử lý/đã xong, đến lượt; Bỏ qua và Không còn lượt chưa gặp khi chơi thử. 390px: thẻ của mình có thể cao thêm một dòng khi Đang xử lý. Focused 17/17 PASS, site 3/3 PASS, build 158 file PASS; full trước ba chỉnh nhỏ cuối: vẫn 19 lỗi setup-builder có từ trước. Xem [chi tiết](../../docs/design/P2_UI03_FACTION_STATUS_BADGES_20261225.md).

### 25/12/2026 — UI-06 lượt Máy, bộ bài Máy của phòng, nút "?" hướng dẫn

- describe() trả thêm help (modal hướng dẫn); game-view tự mở một lần ở bước chọn phe. eventNotice (dotwEventNotice) cấp nội dung thông báo giữa bàn; board-motion chỉ chiếu lại event.
- Trường trình bày: CELL_COUNTER_CHANGED.from/to, DOTW_TOXIC_CHANGED.from, PIECE_RELOCATED.definitionId. PHASE_ENTERED cập nhật giai đoạn và người đến lượt theo event đang chiếu.

### 25/12/2026 — UI-07 lịch sử, màn kết thúc, tra luật; modal cho mọi lựa chọn bằng nút

**USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** Không đổi luật, RNG hay thứ tự xử lý của game; không thêm asset, không đổi file LOCKED.
- **Nút "?":** nằm bên phải tên game (DOTW) trên đầu trang phòng.
- **Modal lựa chọn:** 10 tình huống chọn bằng nút nay mở modal có tiêu đề, giải thích, phương án và nút "Chốt lựa chọn" ngay trong modal: (1) người đi đầu; (2) Thủ vệ mỗi vòng; (3) dùng/bỏ qua kỹ năng khi lật; (4) người nhận vật phẩm; (5) chọn vật phẩm từ kỹ năng; (6) đưa Thủ vệ vào Đã dùng vì kỹ năng; (7) chịu 1 sát thương để nhận ủng hộ; (8) vật phẩm sau khi xây trại; (9) thưởng phục hồi nhà máy; (10) Thủ vệ vào Đã dùng vì Trạm giám sát. Chọn Thủ vệ hiện mặt lá như modal bộ bài. Modal tự mở một lần; đóng để xem bàn thì khung hướng dẫn giữ nút "Chọn …". Lựa chọn trên bản đồ vẫn ở bản đồ.
- **Nút Thủ vệ đang hoạt động:** lúc đang chiếu lật bài, dữ liệu thiếu mã mặt lá nên nút rơi về kiểu cũ ghi tên đầy đủ. Nay luôn dùng một kiểu.
- **Lịch sử (C2):** nhóm theo vòng và lượt, mới nhất trước; lọc theo người chơi, phe người máy và vòng; mở chi tiết; "Xem ô" khoanh cam trên bàn hiện tại khoảng 8 giây rồi quay lại đúng chỗ bằng "Về lịch sử"; bước đã quay lại bị gạch ngang.
- **Màn kết thúc (C3):** lý do, số vòng, tình trạng từng phe; nút Xem bàn chơi, Lịch sử, Ván mới (chỉ chủ phòng). Máy chủ phòng thêm lệnh `restart` và `gameNumber`: chỉ khi ván đã kết thúc, giữ phòng, người chơi và số lá khó; máy khách khác tự vào ván mới; lệnh của ván cũ bị từ chối.
- **Tra luật (C1):** modal "?" có hai tab Cách chơi / Tra luật; tab luật có điều kiện thắng/thua, 56 luật theo 6 nhóm, tìm không cần dấu.
- **File mới:** `src/games/dotw/0.1.0/history.js` (đã thêm vào releases.json).
- **Kiểm chứng (bản sao tạm, Node 24.13):** build 214 file; 297 phép thử: 278 PASS, 19 FAIL trùng đúng danh sách setup-builder cũ. Trình duyệt 4185 ở 1440×900 và 375×812; ván mới thử với hai tab, không có lỗi console. Ảnh: `docs/evidence/ui-07-history-choice-20261225/`.
- **Chưa xem trong trình duyệt:** modal của tình huống 4–9 (cùng khung với 1, 3, 10), màn thắng, giảm chuyển động, 1920×1080, điện thoại nằm ngang.
- **4173 và dist/:** chưa build, chưa khởi động lại; chạy `start-gamehub.cmd` để thấy bản mới (phòng đang mở sẽ mất).
- **Còn lại của UI:** UI-01 user hoãn; UI-02 đến UI-07 chờ nghiệm thu hình; UI-08: điện thoại nằm ngang (D1), 19 phép thử setup-builder cũ (D2), chơi trọn ván.

## 26/12/2026 — Phiên bản game, chỉ chỗ trên bàn, chọn phiên bản khi tạo phòng, quy trình Critter Moon (CURRENT)

**USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** Không đổi luật, RNG, asset hay file LOCKED. Critter Moon chưa chơi được.
- **Phiên bản game:** "v0.1.0" cạnh nút "?" trong phòng chơi; "Phiên bản game 0.1.0" ở trang game và phòng chờ.
- **Tìm Thủ lĩnh:** bấm hình Thủ lĩnh trên thẻ phe thì ba vòng tròn màu phe tỏa ra từ Thủ lĩnh trên bàn rồi mờ dần. Chỉ người bấm thấy. Thủ lĩnh không còn trên bàn thì hình không bấm được.
- **Chỉ một ô:** bấm hoặc chạm hai lần liền vào ô; cả phòng thấy vòng tròn màu phe của người chỉ. Đi qua máy chủ phòng (lệnh `ping`, giữ 5 giây, tối thiểu 400 ms giữa hai lần), không vào lịch sử hay bộ máy luật. Ô mà một lần bấm đã thực hiện ngay thì không chỉ được, để tránh nhầm.
- **Chọn phiên bản:** màn tạo phòng có "Tiêu chuẩn" và "Tiêu chuẩn + Critter Moon"; lựa chọn sau hiện nhưng bị khóa, ghi "Đang chuẩn bị, chưa chơi được". Phòng lưu `edition` và chuyển cho release.
- **Critter Moon:** [quy trình đưa vào game](../../docs/design/CRITTER_MOON_INTEGRATION_PLAN_20261226.md) (DESIGN_CANDIDATE, chờ user duyệt), [dữ liệu 48 lá](../../docs/rules/data/critter_moon_defenders.json) (nháp nghiên cứu: 40 lá đọc được địa hình, 5 suy ra, 3 chưa biết; 8 lá thiếu tên và loài), [luật gốc](../../references/DefWild2-CritterMoon-Rules-web.pdf).
- **Kiểm chứng (bản sao tạm, Node 24.13):** build 214 file; 300 phép thử: 281 PASS, 19 FAIL trùng đúng danh sách setup-builder cũ. Trình duyệt 4185 với hai người chơi ở 1440×900 và 375×812: tạo phòng, phòng chờ, tìm Thủ lĩnh, chỉ ô và người kia thấy, bấm hai lần vào ô đang chọn để đi thì đi một lần và không có vòng tròn; giảm chuyển động (giả lập) chỉ còn một vòng. Ảnh: `docs/evidence/edition-ping-20261226/`.
- **Chưa kiểm:** chạm hai lần bằng ngón tay trên điện thoại thật; vòng tròn màu vàng và xanh của Council và Coven trong trình duyệt; 1920×1080; điện thoại nằm ngang.
- **4173 và dist/:** chưa build, chưa khởi động lại; khởi động lại sẽ mất phòng đang mở.
- **Còn lại:** user xem và duyệt hình; trả lời 4 câu hỏi ở mục 7 của quy trình Critter Moon; UI-08.

## 26/12/2026 — Kỹ năng khi lật theo thứ tự bất kỳ, Quay lại chung cả bàn

**USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** User: "Bắt đầu" (bước 1b của quy trình Critter Moon), áp dụng cho bản tiêu chuẩn.
- **Kỹ năng khi lật theo thứ tự bất kỳ:** sau khi lật, mỗi người có quyết định Sử dụng / Bỏ qua của riêng mình; ai chốt trước, kỹ năng của người đó xử lý trước. Hết kỹ năng dùng được thì tự sang pha hành động. Kỹ năng bắt buộc (Pyromancy) vẫn tự xử lý ngay khi lật. Kỹ năng chưa có mục tiêu thì chờ, vì bước của người khác có thể tạo mục tiêu; cuối pha mới bỏ qua kèm lý do như trước.
- **Quay lại chung cả bàn:** trong pha này ai cũng bấm được, mỗi lần gỡ bước mới nhất của cả bàn; nút ghi rõ, ví dụ "Quay lại: Bình dùng Trao vật phẩm". Lịch sử ghi người bấm và bước của ai. Bước cuối của pha vẫn quay lại chung được cho tới khi có người hành động. Lệnh đến trễ bị từ chối. Pha hành động giữ luật cũ: chỉ chủ của bước.
- **Không quay lại được:** qua lúc lật bài; qua bước rút bài hoặc chọn bài ngẫu nhiên trong pha này; qua lúc xem trước lá Máy (Punch Card Reader).
- **Mã:** `packages/engine/index.js`, `packages/rule-engine/{game-adapter,game-assembly}.js`, `packages/games/dotw/{digital-authority,multiplayer-authority,company-roster}.js`, `src/runtime/{game-view,presentation}.js`, `src/games/dotw/0.1.0/{entry,history}.js`, `style.css`.
- **Kiểm chứng:** 304 phép thử, 285 đạt; 19 lỗi trùng đúng danh sách lỗi cũ của setup-builder. Có 4 phép thử mới (2 và 3 người, đảo thứ tự, quay lại bước của người khác, lệnh trễ, khóa sau khi rút bài, giao diện). Các phép thử cũ được sửa để trả lời theo nút mới. Trình duyệt hai người, 1440×900 và 375×812, có tải lại trang: đạt, không lỗi console.
- **Bằng chứng:** lưu trên máy phát triển (4 ảnh).
- **Chưa kiểm:** ván 4 người có thứ tự đảo; hai lệnh bấm cùng lúc thật qua mạng; 1920×1080; điện thoại nằm ngang.
- **4173 và dist/:** chưa build, chưa khởi động lại; khởi động lại sẽ mất phòng đang mở.
- **Còn lại:** user xem và duyệt; Critter Moon bước 2 trở đi; UI-08.

## 26/12/2026 — Critter Moon: tên 24 kỹ năng và danh mục 16 Thủ lĩnh

**USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** User: "Làm Critter Moon. Đặt tên 24 kỹ năng, thêm danh mục 16 Thủ lĩnh; lựa chọn vẫn khóa" (bước 1 và 2 của quy trình).
- **Kỹ năng:** 24 kỹ năng có tên và mô tả tiếng Việt, có liên kết khái niệm luật. Nguồn: `docs/rules/data/critter_moon_defenders.json` (mục `abilities`), bảng ở quy trình Critter Moon mục 3.
- **Danh mục:** tệp mới `product/packages/games/dotw/content/critter-moon-catalog-v1.json` (8 Thủ lĩnh, 48 lá). `companyRosterData(edition)` ghép vào danh mục tiêu chuẩn khi phòng là `critter-moon`: 16 Thủ lĩnh, 120 lá, 51 kỹ năng. Tệp danh mục tiêu chuẩn không đổi.
- **Phiên bản:** `edition` của phòng đi tới bộ máy qua `multiplayer-release.node.js` và `company-release.node.js`; phiên bản lạ bị từ chối.
- **Kỹ năng chưa có tác dụng:** cả 24 kỹ năng mới nằm trong `companyPendingAbilities`. Lá vẫn chia, lật và cho AP, kỹ năng chưa chạy. Lựa chọn Critter Moon ở trang tạo phòng vẫn khóa; có phép thử giữ khóa cho tới khi danh sách này rỗng.
- **Hình tạm:** chân dung và hình lá mới trỏ tới hình bản tiêu chuẩn đã duyệt (`assetId`, `artCardId` trong danh mục), không tạo hoặc sửa hình. Trong một phe, 4 Thủ lĩnh có 4 chân dung khác nhau; khác phe có thể trùng hình.
- **Giao diện chọn phe:** nhãn "Critter Moon" ở Thủ lĩnh mới; màn hình rộng xếp 4 Thủ lĩnh một hàng, điện thoại 2 cột.
- **Kiểm chứng:** 310 phép thử, 291 đạt; 19 lỗi trùng đúng danh sách lỗi cũ của setup-builder. 6 phép thử mới (`tests/critter-moon.test.mjs`): chọn và chia bài đủ 16 Thủ lĩnh, ván tiêu chuẩn không thấy Critter Moon, dữ liệu nội bộ không ra trình duyệt. So mã cũ và mới ở bản tiêu chuẩn: 6 ván, 318 bước, kết quả giống hệt. Trình duyệt hai người 1440×900 (chọn phe, xem bộ bài, lật bài) và 375×812 (chọn phe), trong bản sao tạm có mở khóa.
- **Bằng chứng:** lưu trên máy phát triển (4 ảnh).
- **Chưa kiểm:** 1920×1080; điện thoại nằm ngang; ván trọn vẹn có lá Critter Moon.
- **4173 và dist/:** chưa build, chưa khởi động lại; khởi động lại sẽ mất phòng đang mở.
- **Còn lại:** user duyệt tên kỹ năng; bước 3 (18 kỹ năng dễ), bước 4 (6 kỹ năng khó, Linh trùng), hình riêng, chơi trọn ván rồi mới mở khóa; UI-08.

## 26/12/2026 — Critter Moon: 18 kỹ năng và chân dung 8 Thủ lĩnh mới

**USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** User: "làm 18 kỹ năng; ngoài ra, tôi không muốn 8 thủ lĩnh mới giống hình 8 thủ lĩnh cũ" (bước 3 của quy trình; lựa chọn vẫn khóa).
- **15 kỹ năng khi lật:** Chia bánh, Hội pháo hoa, Hội mùa gặt, Phép chữa lành, Nấm du mộng, Ẩn cư, Mưa gỉ sét, Bảo vệ công xã, Đốt có kiểm soát, Luân canh, Thu nhặt, Bạn của cây, Tin từ phương xa, Quà ngọt, Nghiên cứu sửa chữa. Không có mục tiêu thì tự bỏ qua và ghi lý do.
- **3 kỹ năng duy trì:** Tán rừng che chở, Thu gom phế liệu, Muôn hoa nở. Tự áp dụng, không có nút bật hay tắt.
- **Cách hiểu tự đặt (chưa đối chiếu nhà phát hành):** dọn ô nhiễm hoặc tiêu diệt cơ giáp bằng kỹ năng vẫn cho ủng hộ như hành động; Hội mùa gặt rút bài nên không quay lại được; Muôn hoa nở dọn ở ô đến khi dùng hành động di chuyển, không dọn các ô đi qua và không tính khi kỹ năng khác dịch chuyển Thủ lĩnh; ô nhiễm của Mưa gỉ sét lấy từ kho, đủ 6 thì gây thảm họa độc tố ngay, hết kho thì thua.
- **Còn chờ:** `companyPendingAbilities` còn 6 kỹ năng (Strange Reflection, Flickering Shadow, Meal Delivery, Rocket Ride, High Ground, Remote Assembly). Các lá đó chỉ cho AP.
- **Sửa ở cả bản tiêu chuẩn:** dự báo sát thương công khai trước đây không đọc kỹ năng duy trì, nên Né tránh và Trạm cứu thương vẫn hiện mức sát thương thường; nay khớp với lần tung thật. Lịch sử ghi "Lò nung phát tán" khi thảm họa xảy ra trong pha lật.
- **Chân dung:** 8 hình mới, đúng màu phe, cắt từ hình Thủ vệ có sẵn, CANDIDATE_REVIEW: `asset-library/v009/revisions/critter-moon-leaders-r1/`. 16 Thủ lĩnh dùng 16 hình khác nhau. Mỗi Thủ lĩnh mới còn giống nhân vật trên một lá Thủ vệ cùng phe. Hình trên 48 lá mới vẫn mượn của bản tiêu chuẩn.
- **Kiểm chứng:** 328 phép thử, 309 đạt; 19 lỗi trùng đúng danh sách lỗi cũ của setup-builder. 18 phép thử mới (`tests/critter-moon-abilities.test.mjs`). So mã cũ và mới ở bản tiêu chuẩn: 6 ván, 318 bước giống hệt, trừ dự báo sát thương vừa sửa. Trình duyệt 1440×900 (chọn phe, chọn ô, chọn quà, lịch sử) và 375×812 (chọn phe), không lỗi console, trong bản sao tạm có mở khóa.
- **Bằng chứng:** lưu trên máy phát triển (5 ảnh).
- **Chưa kiểm trên trình duyệt:** 16 kỹ năng còn lại (đã có phép thử); 1920×1080; ván trọn vẹn.
- **4173 và dist/:** chưa build, chưa khởi động lại; khởi động lại sẽ mất phòng đang mở.
- **Tiếp:** user xem chân dung; bước 4 (6 kỹ năng khó, Linh trùng), hình riêng cho 48 lá, chơi trọn ván rồi mới mở khóa.

## 26/12/2026 — Critter Moon: đủ 24 kỹ năng và 4 Linh trùng

**USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** User: "Duyệt, làm tiếp — Ghi duyệt 8 hình, rồi làm 6 kỹ năng khó và 4 Linh trùng" (bước 4 của quy trình; lựa chọn vẫn khóa).
- **Chân dung 8 Thủ lĩnh mới: USER_APPROVED.** Lời duyệt và hash: `asset-library/v009/revisions/critter-moon-leaders-r1/approval-user.json`. Thay trạng thái CANDIDATE_REVIEW ở mục trước.
- **6 kỹ năng:** Ảnh phản chiếu lạ, Bóng lửa chập chờn, Giao cơm, Cưỡi tên lửa, Chiếm điểm cao, Lắp ráp từ xa. `companyPendingAbilities` đã trống.
- **Ảnh phản chiếu lạ:** chọn Thủ vệ của người khác để mượn cả kỹ năng lẫn điểm hành động, hoặc dùng 4 điểm hành động của lá. Kỹ năng khi lật mượn được hỏi thêm một lần cho người mượn. Kỹ năng duy trì mượn còn tới hết vòng. Mặt lá ghi "Kỹ năng mượn", "Mượn từ", nội dung cũ nằm dưới, màu nhạt.
- **4 Linh trùng:** Chuồn chuồn (The Coven), Ong mật (The Order), Kiến (The Council), Bọ cánh cứng (The Sect). Xây trại thì dùng được 1 lần, không cộng dồn; trại khởi đầu không tính. Dùng được sau khi lật Thủ vệ hoặc trong lượt mình. Không tốn điểm hành động, không tung xúc xắc.
- **Hết pha lật:** còn người có Linh trùng dùng được thì người đi đầu bấm "Bắt đầu lượt"; không còn thì tự chuyển. Kỹ năng thiếu mục tiêu chờ tới lúc đó mới tự bỏ qua.
- **Cách hiểu tự đặt (chưa đối chiếu nhà phát hành):** không mượn được từ một lá Ảnh phản chiếu lạ khác; tung lại chỉ hỏi khi lần đầu gây sát thương, kết quả mới là cuối cùng và không quay lại được; tiêu diệt cơ giáp ở ô liền kề vẫn cho ủng hộ; Kiến chỉ đổi lấy loại chưa có; Bọ cánh cứng dời cơ giáp không cho ủng hộ.
- **Giao diện:** biểu tượng Linh trùng cạnh 4 vật phẩm trên thẻ phe (xám khi chưa dùng được), mục trong menu Thủ lĩnh, nút trong pha lật, câu lịch sử, luật "Linh trùng" chỉ hiện trong Tra luật của phòng Critter Moon (57 luật, bản tiêu chuẩn vẫn 56).
- **Biểu tượng:** 4 PNG vẽ mới, CANDIDATE_REVIEW: `asset-library/v009/revisions/critter-tokens-r1/`.
- **Kiểm chứng:** 349 phép thử, 330 đạt; 19 lỗi trùng đúng danh sách lỗi cũ của setup-builder. 21 phép thử mới. Bản tiêu chuẩn: 318 bước của 6 ván giống hệt trước. Build trong bản sao tạm: 226 file.
- **Trình duyệt:** 1440×900 (mượn kỹ năng khi lật, dùng Chuồn chuồn, tải lại trang giữa lúc chọn, "Bắt đầu lượt") và 375×812 (menu, chọn ô của Bọ cánh cứng, đọc luật, thẻ phe), không tràn ngang. Bản sao tạm có mở khóa và cho Linh trùng dùng được ngay từ đầu để xem nhanh.
- **Bằng chứng:** lưu trên máy phát triển (6 ảnh).
- **Chưa kiểm trên trình duyệt:** 5 kỹ năng còn lại, Ong mật, Kiến (đã có phép thử); ván 3 và 4 người; 1920×1080; ván trọn vẹn.
- **4173 và dist/:** chưa build, chưa khởi động lại; khởi động lại sẽ mất phòng đang mở.
- **Tiếp:** user xem 4 biểu tượng; bước 5 (hình riêng cho 48 lá), bước 6 (chơi trọn ván 2, 3, 4 người) rồi mới mở khóa khi user đồng ý.

## 26/12/2026 — Hình Khái quát Linh trùng đã nối vào game; thiết kế đưa lên GitHub Pages

**Hình: USER_APPROVED ("hình này ok rồi, nối vào game cho tôi"), đã nối vào mã nguồn. Không LOCKED.** Lời duyệt: `asset-library/v009/revisions/concept-overview-critter-r1/approval-user.json`.
- **Nối hình:** `product/scripts/build-rule-concepts.mjs` đọc lời duyệt mới và kiểm hash; thêm `concept-overview-57.png`. Đủ 57/57 khái niệm có hình (44 hình). Hình và chữ cũ không đổi. Build 227 file.
- **Kiểm chứng:** 349 phép thử, 330 đạt; 19 lỗi trùng đúng danh sách cũ của setup-builder. Lần chạy chung có 1 file hết giờ và 1 phép thử mới viết sai; đã chạy lại riêng, đạt 17/17 và 27/27. Bản tiêu chuẩn: 318 bước giống hệt trước.
- **Trình duyệt:** 1211×908 và 375×812 trong bản sao tạm có mở khóa Critter Moon; không tràn ngang, không lỗi console. Bằng chứng: lưu trên máy phát triển (2 ảnh).
- **Còn thiếu:** trong màn chọn phe, Tra luật chưa có mục Linh trùng; mục này hiện từ khi ván bắt đầu.
- **4173:** user tự chạy lại. Critter Moon vẫn khóa nên phòng tiêu chuẩn chưa thấy hình này.
- **GitHub Pages:** user hỏi đã đủ để đưa lên chưa, và nhắc hướng: chủ phòng chạy luật, người khác gửi và nhận qua chủ phòng (khớp D05). Chưa đủ. Thiết kế: `docs/design/D08_GITHUB_PAGES_DEPLOY_PLAN_20261226.md`, chờ user chọn điểm trung gian. Chưa sửa cấu trúc, chưa đưa gì lên mạng.

## 27/12/2026 — Giới hạn cho phép, bỏ qua Linh trùng, tab Ván đấu, điểm mạnh phe

- `help.game` (entry.js `gameFlow`) là nội dung tab Ván đấu; `game-view` vẽ, `withFlowArt` bỏ hình lá khi không có bộ hình lá.
- `extra.machineLoss {resource,required,available}` (tùy chọn) và `dotwLossText(outcome,detail)` tạo câu thua có số.
- `dangerAt` là mốc báo đỏ, `dangerLabel` là câu cảnh báo; `nextAdds` trong entry.js là số mỗi loại lá thêm vào.
- `SKIP_REVEAL_ACTIONS` thay `START_ACTIONS`; `instantOffers` là hành động làm ngay sau một lần bấm.

### Solo

- `state.solo {viewerId, actors}` có mặt khi một ghế điều khiển hai phe; `viewerId` là phe đang hành động. Mọi chỗ so với ghế của người xem phải dùng `viewerOf(state)`, còn quyền trả lời lựa chọn thì xét `actors`.
- `solo-view.js` giữ phần chữ và Tay bài chung: `soloHand`, `soloFlow`, `soloWelcome`, `soloPlacement`, `soloWords`. Lá `deck-top-<i>` là lá trên cùng bộ bài, chưa biết mặt.
- `placement.deal` mô tả bước rút 3 lá (`DEAL_SOLO_HAND`); `placement.campPrompt` nêu phe đang đặt trại.
- `reduceDotwDigitalFlowPresentation` giữ lá đang hoạt động và kỹ năng duy trì của phe kia khi mở lượt mới.
- `roundName` của lịch sử là "Lượt" trong Solo.

### 27/12/2026 — Số lá trong hộp bài Phe người máy

- Nhãn mỗi tab của `machineLibrary` ghi đúng số lá trong `cards`. Lá đang xử lý không thuộc tab nào; `note` nêu tên lá đó.

### 27/12/2026 — Tab Phe người máy và tab hướng dẫn Giao diện

- `screen-guide.js`: `machinePanel` tạo `view.machineSide` (`next.rows` theo loại lá, `factories`, `locate`); `screenGuide` tạo `help.screen`; `machineKindNotes` cho tab Ván đấu.
- Dự báo là mức thêm in trên lá: Ô nhiễm 6 (khó 9), Cơ giáp 2 (khó 3), Xây dựng 4 tường (khó thêm 1 cơ giáp). `risk` là `warn` từ `dangerAt` của bộ đếm góc bản đồ, `loss` khi vượt giới hạn. Chỉ dùng thành phần bộ bài đã công khai.
- `dotwHistory(...).lastDraw`: lá Máy gần nhất và các diễn biến tới khi Thủ vệ làm việc khác.
- Vòng sáng tìm vị trí nhận thêm `markerId` cho động cơ; chỉ hiện ở máy của người bấm.
- `rich()` tách chữ "thua" trong "cả nhóm / bạn (sẽ) thua" thành đoạn `tone:'loss'`; giao diện vẽ đỏ đậm (`gh-tone-word`).
- `chains`: các hành động đi thành chuỗi (`MOVE`). `createActionSession({chainKinds})` giữ hành động đang chọn sau mỗi lệnh; `snapshot().chain={kind,steps}`. Câu hỏi giữa chừng hoặc hết điểm hành động chỉ làm chuỗi tạm nghỉ, trả lời hoặc quay lại thì chuỗi tiếp tục.

### 27/12/2026 — Vị trí hướng dẫn và gợi ý địa hình

- `gh-game-head` là khối đầu cột phải (`min-width:901px`), thanh dính đáy (màn hình dọc), hoặc như trước (điện thoại ngang). Nút `history` do `placeHistory()` chuyển giữa `headerSlot` và khung hướng dẫn theo `matchMedia`.
- `actionMenu.hints[kind]`: câu gợi ý thay cho `description` khi chọn hành động; ẩn khi đang đi trong chuỗi. `actionMenu.spent`: hết điểm hành động, nút Kết thúc hành động được tô đậm (`data-main`).
- `ruleTopics` (entry.js) gắn `terrainTopic()` của `screen-guide.js` vào khái niệm `DIA_HINH`: `overview` là các bước ngắn, `scenes` là một hình cho mỗi dòng luật trong `rule-concepts.json`; số hình phải bằng số dòng, nếu không game báo lỗi khi nạp. Khái niệm có topic thì không dùng ảnh Khái quát. `rich()` tự nối link cho chữ "địa hình" chưa có link. Cảnh `trails` vẽ các ô kèm kết quả.
- Dòng Thủ vệ đang hoạt động: điểm hành động bằng 0 nhận lớp `gh-metric-danger`. Mọi ô báo dùng chung ba biến `--gh-alert-fill`, `--gh-alert-edge`, `--gh-alert-ink` trong `style.css`; mặc định đỏ, `data-alert=warn` cam, `data-alert=ready` xanh.
- Màn thiết lập: `.dotw-setup-footer` dính đáy (`position:sticky`), nên phần tử cha không được đặt `overflow` khác `visible`. Lỗi và nút `setup-retry` nằm trong thanh.
- Bố cục một màn hình: `stage-model.js` tạo `view.stage` (thanh lượt, bộ đếm, mục tiêu, khay hành động); `src/runtime/stage-view.js` vẽ. Chỉ bật khi có `matchMedia`, không phải điện thoại xoay ngang và đã qua màn chọn phe. `fillCounters` chọn bộ đếm vẽ thành lớp dâng trong ô. Trang chủ đưa `context.roomMenu` (`version`, `compact(on)`, `items()`); không có thì menu chỉ còn mục của game.
- `screenGuide()` trả thêm `stage`: nội dung thẻ Giao diện cho bố cục này. Khi phát lại, `PHASE_ENTERED` sang `auto` ghi người vừa xong vào `completed` để thanh lượt chỉ đúng bước của Máy.
- `view.machineSide.deck` là 7 lá Máy của phòng, mỗi lá ghi còn hay đã rút; xếp theo loại, không theo thứ tự rút. `next` chỉ có khi kỹ năng đang công khai lá đó. Các chỉ số Máy chỉ mở bảng Giới hạn cho phép; xem trước mở từ Máy trên thanh lượt.
- `view.stage.preview` (từ `machineForecast`) và `view.stage.reach` (từ `dotwCardReach`) chỉ là dấu vẽ lên bàn; `src/runtime/board-marks.js` vẽ ô viền, tường mờ và mũi tên. Đang xem trước thì bàn không nhận bấm, lựa chọn đang dở vẫn giữ.
- Thẻ phe (`mate-<id>`, `mate-cards-<id>`, `mate-metrics-<id>`, `mate-items-<id>`) là một bộ nút, nằm ở cột phải khi màn hình rộng và trong ngăn `gh-drawer` (nút `stage-mates`) khi màn hình dọc. Khi xem người khác, thanh dưới hiện `revealedCard` của người đó (`watch-card-name` mở lá), chưa có Thủ vệ thì hiện Thủ lĩnh; `watch-metrics` và `watch-items` là chính các số và vật phẩm.
- `dotwEventChanges(event)` đổi sự kiện thành `{actorId hoặc color hoặc tileId, resource, amount}`; `board-motion.js` cho số bay lên trong 1,7 giây, cùng một ô thì cách nhau 0,68 giây. Chỉ đọc sự kiện công khai, không tính lại luật.
- `sound` (từ `sounds.js`) gồm `bank` (20 tiếng), `music` (ba lớp nhạc và ba mức trộn), `events(event, seats)` trả `[[id, thông tin]]` và `tension(view, state)` trả 0, 1, 2 hoặc `null` khi hết ván. `src/runtime/sound.js` phát tiếng lúc sự kiện được hiện lên, không đổi nhịp hay luật. Trình duyệt không có Web Audio thì game chạy không tiếng.
- Thẻ xem (`gh-watch`) không che dòng `gh-dock-say`. `mine` của `stage.render` nhận `'turn'`, `'task'` hoặc `false`, quyết định chữ và màu của nút `watch-close`. Bấm mặt của chính người xem không mở thẻ.
- `linkTerms(text,seen)` (`term-links.js`) đổi câu thường thành các đoạn có `conceptId`. `game-view.js` gọi nó khi xếp vùng hướng dẫn; khái niệm đã có liên kết trong cùng câu thì không nối lại. Câu mới không cần tự gắn liên kết; từ mới thì thêm vào bảng này.
- Khay hành động luôn là hai hàng `.gh-tray-row` theo đúng thứ tự `tray.actions`, chiều cao nút lấy từ `--tool`. Chỉ nút được bấm có `data-open` và hiện tên; nút sáng hay tối do `enabled`. Lý do của nút tối nằm đè lên dòng nhắc nên bàn cờ không đổi cỡ.
- `tray.armed`: nút chỉ có hình của hành động có `instant` (không cần mục tiêu, không khóa hoàn tác) gọi `api.arm(kind)` thay vì `api.choose(kind)`. Nút mở đủ chữ, lần bấm sau mới gửi lệnh. Trạng thái này chỉ sống trong đúng `revision` lúc bấm và không đi qua máy chủ.
- `flagAssetId` có trên lá để chọn, lá trên cùng bộ bài khi chơi một người, màn lật và `stage-me`; lớp `gh-card-flag`.
- `stage-me` và `watch-face` gọi `api.ping(id)`: vòng sáng ở ô có Thủ lĩnh của `id`, chỉ hiện trên máy người bấm, không gửi lên phòng.
- `stage.render` nhận `away`: câu nêu ai mất kết nối (rỗng khi đủ người), lấy từ `context.players`. Mục của `roomMenu.items()` có thêm `icon` (`people`, `solo`, `screen`, `games`); `menuIcon(id)` ở `stage-view.js` vẽ hình.
- `waitingFor`: id của những người mà câu `waiting` đang chờ. Runtime dùng nó để đổi câu thành "Chờ … kết nối lại." khi họ mất kết nối. Kết nối là thông tin của phòng; không luật nào đọc nó.

## 02/01/2027 — 16 chân dung Thủ lĩnh mới

Chỉ thay nội dung ảnh; mã ảnh và tên tệp giữ nguyên để người đang mở bản cũ trong cùng phòng không gặp mã lạ. Vì vậy **tên tệp không còn nói đúng loài** ở các Thủ lĩnh Critter Moon: `portrait-hare` là Mozkya (nai sừng tấm), còn Loavio (thỏ rừng) dùng `portrait-llama`.

| Thủ lĩnh | Mã ảnh |
|---|---|
| Burren | `portrait-boar` |
| Skarwen | `portrait-squirrel` |
| Fazyl | `portrait-woodpecker` |
| Celaz | `portrait-lynx` |
| Neztor | `portrait-fox` |
| Thexulia | `portrait-owl` |
| Erb | `portrait-hedgehog` |
| Loavio | `portrait-llama` |
| Guszper | `portrait-bear` |
| Urzai | `portrait-lizard` |
| Vrodyn | `portrait-raven` |
| Kixx | `portrait-marten` |
| Aylitza | `portrait-turtle` |
| Zyrinn | `portrait-egret` |
| Darxa | `portrait-toad` |
| Mozkya | `portrait-hare` |
