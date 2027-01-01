# Quyết định có hiệu lực

| ID | Quyết định | Trạng thái |
|---|---|---|
| ADR-001 | Repository sản phẩm mới sạch, không chứa bản review cũ; tài liệu và mã chuẩn cập nhật cùng code | User xác nhận 24/12/2026 |
| ADR-002 | GitHub Pages trước, Multiplayer trước Solo; phát triển theo bản chơi được từng mốc | User xác nhận 24/12/2026 |
| ADR-003 | Tách source, artifact công khai và workbench review. Chỉ build từ allowlist; không tự công khai tài nguyên chưa quyền | Baseline bảo mật/triển khai |
| ADR-004 | Website foundation dùng HTML/CSS static, Node script không dependency, deploy thủ công; không khóa stack gameplay tương lai | Quyết định kỹ thuật P00 local, cần review trước publish |
| ADR-005 | GameHub nhiều game: DOTW chỉ là một mục catalog metadata, code game tách riêng và chỉ load khi tham gia phòng thành công; source/docs sạch | User xác nhận 24/12/2026 |
| ADR-006 | GitHub Pages-compatible trước, publish thật sau; không chặn P0 vì chưa có remote | User xác nhận 24/12/2026 |
| ADR-007 | Hash router cho static project path; catalog schema v1 và release manifest tách; exact version lazy import từ join receipt, loader adapter test trước backend | Thiết kế kỹ thuật foundation; kiểm thực tế qua P1 |
| ADR-008 | Reference local Node HTTP, polling, in-memory, game lobby option metadata riêng, invite fragment theo hash router; không pin release giả, không start gameplay | Quyết định triển khai increment 0.3.0, chưa phải kiến trúc production. Host đóng phòng chỉ áp dụng lobby local. |

Mở: tên/URL/visibility repository trên GitHub, quyền tài khoản, quyền publish tài nguyên, stack và authority multiplayer, canonical rule/choice/RNG policies còn mở. Chưa có quyết định final cho các mục này; không tự suy diễn.

**ADR-009 / P0 kỹ thuật (local, chưa chốt production):** packages/engine tách authority transaction từ game adapter; JSON-only, journal in-memory, slot ledger giữ qua undo, changed ordered candidate domain reject, undo top cùng controller/actor có adapter approve. HMAC_SHA256_SLOT_V0 là _spike_ Node riêng, không thay đề xuất D06. Không mặc định luật game hoặc chốt transport. Chi tiết [engine contract và các điểm mở](engine-contract.md).

**ADR-010 / local integration:** Registry versioned release + room/engine/runtime mount/dispose, API game/command, một seat = một actor trong lab. Signal Grid là fixture kỹ thuật nguyên bản và dev server tách riêng 4174, không game catalog production. Các luật kịch bản, HTTP polling, start/close và model giữ ghế chỉ là thiết kế local; không chốt transport/host migration/authority production hay luật DOTW.

**ADR-011 / local adapter flow:** module game-flow độc lập JSON, policy riêng adapter. Lab sealed setup cho phép đổi lựa chọn tới lúc đủ người, reveal/resolve atomic, animation theo queue; stale revision reject, không auto merge. Ordered queue hỗ trợ reorder, nested choice stack có validation/project. Không chốt policy gameplay/commit kín của DOTW, không thay luật, authority production hoặc dữ liệu phát hành.

**ADR-012 / lựa chọn triển khai:** user yêu cầu một ván đầu-cuối, hoãn save/checkpoint/history. Tạo riêng game nguyên bản Mạch Nước (waterline release 1.0.0) có luật mạng nước/storm/role khác nội dung DOTW thương mại. Các giá trị map/goal/role/difficulty do agent đặt để có game độc lập, chưa cân bằng rộng, không xem là luật DOTW đã chốt. Chỉ local, chưa public; giữ DOTW development.


**ADR-013 / điều chỉnh phạm vi theo user 24/12/2026 (ưu tiên hơn ADR-012):** DOTW là mục tiêu chính, Waterline chỉ là tham chiếu độc lập; không coi Waterline là DOTW đã hoàn thành. Không public/publish theo yêu cầu mới nhất; ưu tiên local/private. Giữ engine, flow, UI, room nền tảng và hoàn thiện ván Multiplayer bằng thiết kế nguyên bản của user, không tái tạo game thương mại. Không đổi/xóa Waterline khi chưa có yêu cầu. Hoãn solo, checkpoint/save và lịch sử nâng cao.


**ADR-014 / hướng engine-first (24/12/2026, user làm rõ):** không tạo thêm kịch bản/game riêng thay DOTW; phát triển core thực, code theo nhiều mốc, Multiplayer từ phòng đến terminal. Bỏ prototype DOTW chưa đăng ký của lượt bị gián đoạn (chỉ hai file agent tự đặt luật, không đụng source/asset thiết kế cũ). Tách generic `packages/rule-engine/` và versioned domain data, không nhập luật/nội dung có sẵn để sao nguyên game thương mại. Waterline giữ nguyên, chỉ baseline regression. UI/asset do user tự thiết kế sẽ được tích hợp khi domain adapter sẵn sàng. Phase/cost/choice/catalog constraints chưa đồng nghĩa đã thực hiện bộ luật DOTW.


**ADR-015 / board engine (0.9.0):** Graph explicit, link có hướng/2 chiều, data-driven terrain/layer và occupancy, weighted cost, axial helper không phải LOS. Authority target quote có base + target costs, lock hint chỉ củng cố lock, roll metadata không tự khóa. Program movement re-validate quote, emit event, atomic undo. Đây là chính sách generic, không tự chốt luật riêng về hành lang/địa hình phe/map, range/LOS, sức chứa hay kỹ năng DOTW. Không thêm game/kịch bản và không thay UI/asset.


**ADR-016 / generic effect and runtime contract (0.10.0):** Freeze initial trigger candidate membership; optional live ordering only for remaining jobs, explicit missing policy; stop locks and skips waiting jobs. Audience and event redaction required. Explicit lock staged before authority command; ordinary actions direct, staged quote invalidated on revision change. Local presentation defaults 350-900ms adjustable per view, not game rules. No game-specific rules inferred. [Effect engine](effect-engine.md).


**ADR-017 / user-confirmed public faction selection (2026-12-24):** Initial faction choices are public (who chose which faction/organizer) through room projection. Keep separate from sealed card choice. Implement exclusive group mapping, change/clear until explicit host START_SETUP. Existing user-confirmed no-confirm reversible and locked-boundary policy retained. Shared view baseline with separate roster/guide/map, generic coordinate grid and CSS event highlights; game-specific map/animations still pending. [Contract](public-setup-and-game-view.md).


**ADR-018 / 0.12.0:** Typed setup plan with public allocation finalization and atomic instance initialization; explicit presentation and order policy (no assumed game rule). Use 13 exact user-locked original terrain/UI PNGs in unregistered versioned pack; no reviews. Axial DOM renderer uses supplied coordinates/edge markers and asset IDs, not inferred topology. Real viewport/art/full DOTW release pending. [Contract](setup-and-approved-renderer.md).

**ADR-019 / 0.12.1:** Separate future authoritative legal-action/hand/choice/terminal projection from visible presentation while events remain queued, including roster/effect details. No controls or modal card DOM during resolving; public allocation remains live; reconnect renders current snapshot. Deterministic scheduler tests inspect each intermediate shared DOM render with real loopback HTTP and existing neutral 2/3/4-seat setup fixture. No changes to domain rules or art.

**ADR-020 / 0.12.2:** Bind approved DOTW terrain and UI assets through a versioned development view adapter. Supply board geometry and visible outcomes from authority. Keep the adapter unregistered until the actual domain release is ready.

**ADR-021 / 0.13.0:** Expand approved original UI pack to all 63 exact masters for development. Treat compact board/roster/HUD as optional projection presentation, not a gameplay authority. Reject incomplete pack, clear stale commands on render error, validate shared-side marker geometry. Implement mutable edge-marker authority separately from static topology and game-specific rules, with explicit viewer-safe projection/change, typed program effects and configured traversal. No new registered release until actual original domain and visual validation.

**ADR-022 / 0.14.0:** Compose generic authority via createGameAssembly(definition, policy). Pin exact setup/program/content versions, reserve setup-only instructions, require explicit trusted visibility/event policy and project own cards/resources without raw authority state; dynamic card-zone rules derive from finalized selection. Existing 2/3/4-seat HTTP/DOM tests run through this entry; no inferred domain rules. [Contract](game-assembly.md).

**ADR-023 / 0.15.0:** Inspired by turn-based state/moves, pure guards, explicit stacking policies and community ordered-effect architectures, retain the existing authority and add optional pure rule queries. No JS in data, no implicit type/stacking/priority, no automatic game-specific effect. Candidate snapshot conditions, deterministic layers, conflicts fail closed, authority trace private, query available to offer and program handlers. Existing source lifetime and choices remain explicit in domain code. [Research and contract](extensible-rules.md).

**ADR-024 / 0.16.0:** DOTW-specific digital flow on one versioned assembly and interpreter. Freeze sealed choices and jobs, order unfinished jobs live, separate public reveal snapshot and own-card projection, require continuation for nonterminal unfinished phases, lock entry and exit of automatic step. Precommit staging is changeable; committed edits not enabled (conservative pending explicit approval). Nonempty legal card options require authored policy; no inferred fallback. Same command in guide and modal. Domain catalog and release remain pending. [Contract](dotw-digital-flow.md).

**ADR-025 / 0.17.0:** Use bounded choose-order continuation, not repeated dynamic provider calls or client-built full order. Caller supplies actual eligibility and child effects. All committed ordered choices lock, ordinary nested choices keep their own policy. Empty policy explicit, singleton auto. Owner-only ordered projections and commit event; actual domain events explicitly redacted. Opt-in random transfer process event before move, no card identities in process; presentation 850/700/500ms engineering defaults with approved icons and reduced motion, not new game rules. Actual content and full match remain open. [Contract](dotw-ordered-choices.md).

**ADR-026 / 0.18.0:** Derive ongoing sources from revealed selection + configured assignment zone membership + current round, never stored toggle. Compose existing rule query resolver and reserve bound modifier IDs. Mandatory trigger event requires exact program allowlist, explicit affected actor, live remaining order and missing-source skip. Source change observer uses cloned snapshots and transactional emit; roster events redacted. Expiry at round end/terminal does not imply zone movement; other lifetimes and Solo not assumed. 550ms event duration engineering default. [Contract](dotw-passive-sources.md).

**ADR-027 / 0.19.0:** Opt-in participant retirement changes turn eligibility, not membership. Count actual turns, retain full seat permutation, skip retired seats in future digital selection and live waiting reveal jobs. Retired active actor can finish outgoing automatic phase using END_ACTIONS; no ordinary action/item offers, undo remains conditional before entry, ongoing skills keep explicit lifetime. Require authored terminal outcome if no eligible actors; generic adapter terminates all remaining program work automatically when terminal predicate becomes true. Timed neutral roster status, no inferred victory. [Contract](participant-lifecycle.md).

**ADR-028 / 0.20.0:** Optional actionQuotes compile named typed pre-payment facts using existing pure rule queries; apply guard, combined same-actor costs and explicit random/undo hints before debit. Preserve private facts in program binding across nested choices, never re-evaluate pre-payment facts after debit; domain still defines effects. Cost collision/negative amount/invalid reference fail closed. Typed bounded resource-set changes only explicitly named balances, with atomic batch validation. Approved item resource art and optional authored random label in guide. No actual content, new art or game registration implied. [Contract](action-quotes.md).

**ADR-029 / 0.21.0:** Compile independent public deck lanes into the existing interpreter with exact catalog trigger and authored refill/empty policy. Track active card instance and nesting depth in authority; generated close owns final discard, terminal retains active cards; hidden order never projected. Optional outcomeChecks use explicit mutation boundary and distinct priority, including atomic payment, and invoke existing terminal guard/phase-finish inside transaction. No inferred game-specific deck or win/loss rule. Show timed reveal/resolve/refill events and current card in separate guide; no new art. [Contract](automatic-decks.md).

**ADR-030 / 0.22.0:** Bind actual authored catalog card definitions to the fixed DOTW digital phase controller. One selected-card job calls its reveal abilities in declared order; preserve live remaining-seat order, existing passives, nested decisions and undo/terminal guards. Strict owner hand only; optional declared refill/draw with private identities, public count-only 750/700ms events and sealed singleton commit (engineering choices). Reject exhausted hand without authored resolution. Require settings-specific authored setup and verify hard-card count in the initial machine lane before constructing a room engine; no inferred deck recipe or release registration. [Contract](dotw-multiplayer-domain.md).

**ADR-031 / 0.23.0:** Add opt-in public consensus-first setup with revisable votes, reset on faction change, unanimous before host lock, stable seat rotation and no RNG. Add authored reserve placement in the existing continuation; one owner per prompt, map/list from same target offer, precommit staging, prompt even singleton and lock commit. Filter by current capacity and feasible remaining placements using bounded search; verify public visibility; emit board-built/open/placement/completed before sealed selection. Initial setup continuation may exist before first card collection; reject early ordinary actions. No implicit turn-order/physical placement rule; V09 full proposal still pending. [Contract](dotw-interactive-setup.md).

**ADR-032 / 0.24.0:** Optional DOTW roster binding derives profile group, labels and exact deck recipe from versioned authored factions/leaders/selectable cards; no fixed physical roster count, no cross-faction cards or manual initial duplicates. Public previews show definition-only recipe, allowlisted art/labels, own hand identity from viewer projection. Explicit setup trigger invokes selected faction then leader ability programs in one owner job before initial placement/selection, with completion event deferred if needed; reject other unbound timing. The historical reference catalog is derived from the commercial game, not imported; independent actual roster data still open. [Contract](dotw-roster-catalog.md).

**ADR-033 / 0.25.0:** Bind independent original DOTW roster v1 through existing catalog and controller: one source generates descriptions and typed/executable abilities, faction/leader setup, derived decks, explicit bounded resources, active-to-used lifecycle and count-only timed private draws. Public fallen zone is excluded from recycle; actual fall timing remains a domain decision. New independent names, effects, balance and hand sizes are provisional design choices. No reference roster/card text or historic review import, no additional game or release registration. [Content](dotw-original-roster.md).

**ADR-034 / 0.26.0 — corrected product scope:** Company ownership and internal digital-development assignment confirmed by user. Adopt the company's local 72-card / 27-skill source and digital amendments, keep source-provenance tags, do not invent replacements. Move former synthetic roster to test fixtures. Implement actual reveal, binary item, damage/burial, item variant and mandatory passive logic; opt-in before-action hook, explicit machine lane peek, actual after-camp hook and damage query helpers. Support explicit unbounded rounds for the actual game's terminal policy. G01–G13 remain release gates. [Actual roster](dotw-company-roster.md).

| ADR-035 | DOTW local Multiplayer 0.1.0 registered against actual company design; Machine/Factory composition uses fixed working catalog and D01/D03 geometry; 63 LOCKED assets only; no public deploy, Solo later | P2 implementation candidate 25/12/2026; acceptance gates remain |

**ADR-036 / UI candidate (2026-12-25):** Production DOTW opt-in simultaneous initial camp placement, replacing sequential placement and pre-board consensus for this release only. Authority validates each independent commitment and exposes public progress; explicit confirmation locks that camp. After all confirm, unanimous revisable first-player voting rotates the initial phase and opens private selection. Generic ordered fixture/setup-builder behavior unchanged. No asset, version or room protocol change.

## 2026-12-25 — UI-03 production renderer candidate

- Use approved V01–V07 artwork (unchanged) and D04 map-first layout. Opt-in renderer slots, shared-edge markers, separate machine/toxic/rewild/burial HUD; V07 latest feedback overrides per-engine lamps, toxic duplicate and warning styling. Actual geometry remains authority's. Initial simultaneous camps unchanged. No new gameplay, assets, release or publication.
- Per-flow UI gate (tài liệu nội bộ) is mandatory; exact bottom HUD placement, responsive sizes and visual density not yet user accepted. Browser evidence required before closure or explicit deferral.

### 2026-12-25 — UI-03 player feedback

User observed actual inverse map layout, damage HUD and missing pale terrain/card art. Fix CSS named-area override and DOM order; display HP 4/4 from damage counter (existing authority retains overflow/reset). Two-tab public recipe per faction/leader; map pale layer (40% white reference, target vs non-target). Bind 72 exact portrait master IDs/hashes plus current structured P3 text in a separate user-requested review pack, not a LOCKED addition. Machine/Factory cards remain outside initial setup flow. Browser/current user acceptance is pending; no claim of screenshot success. See UI-03 correction evidence in workspace and mandatory UI gate.

## UI-03 horizontal HUD correction — 2026-12-25
User confirmed horizontal, full faction cards and counters anchored to the true fitted board corners. Implemented in actual release; no changes to authority/assets/room flow or version. 12/12 targeted DOM and 158-file build PASS; real browser geometry and full regression remain pending. See workspace docs/design/P2_UI03_HORIZONTAL_FACTIONS_AND_MAP_CORNERS_20261225.md.

## UI-03/04 inline guidance and room header (2026-12-25)
User decision: mounted room chrome in GameHub header, no duplicate right nav; DOTW two-column board/roster, phase and short instructions in one header, selection confirm centrally; own hand counter only for sealed card selection, public status not identity. Other offers on Organizer/map/faction and no change to authority/transport. 17/17 focused DOM/action-session PASS; 158-file build PASS; browser/full regression/visual acceptance pending. See workspace docs/design/P2_UI03_INLINE_GUIDANCE_AND_HEADER_20261225.md.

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

### 25/12/2026 — UI-03 cỡ trại The Order, Engine theo V07, đề xuất lối vào Lõi

**IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING; lối vào Lõi: PROPOSAL_PENDING_USER_CHOICE.** User báo trại The Order nhỏ, Engine khác bản V đã duyệt, và xin đề xuất hình lối vào Lõi. (1) Trại cam chỉ chiếm 47% khung ảnh, ba phe kia khoảng 80%: phóng hiển thị ×1.702 như bản R15.2 camp-size đã làm, mọi nơi dùng camp-orange. (2) Engine: đúng master LOCKED nhưng game thiếu cách hiển thị V07 đã chốt; nay thu hẹp còn 0.4 × 1.012 cạnh, che dấu vàng ở mũi, xoay theo hướng tiến; **thay thế** cỡ 1.18 cạnh trước đó. (3) Lối vào Lõi: ba phương án A/B/C, đề xuất A (ảnh đã khóa, thu trọn trong Lõi), chưa sửa vào game. Không sửa PNG, luật, API, phiên bản. Đã xem trong ván thật 2 client; 20/20 test tập trung + site PASS, build 158 file PASS; full regression không chạy lại (chỉ đổi CSS). Hồ sơ: workspace `asset-library/v009/revisions/core-entry-proposal-r1/`.

### 25/12/2026 — UI-03 lối vào Lõi phương án A

**USER_DECISION (chọn A) / IMPLEMENTED_CANDIDATE.** Ảnh core-gate đã khóa nằm trọn trong Lõi, miệng đúng cạnh thật, đầu trong chạm mắt; **thay thế** cách đặt tâm giữa cạnh cỡ 1.04. Hướng Tây dời dấu cơ giáp của Lõi sang phải; hướng Đông Nam dời lò nung sang trái khi nó đứng một mình. Vị trí dời chỉ là hiển thị, không đổi luật, PNG, API, phiên bản. Trình duyệt thật: một hướng trong ván thật và đủ sáu hướng dựng lại từ bàn thật, không che ô kế bên, không trùng dấu. Test sáu hướng × hai thứ tự đầu mút PASS; build 158 file PASS; toàn bộ test chỉ còn 19 lỗi setup-builder có từ trước. Hồ sơ: workspace `asset-library/v009/revisions/core-entry-proposal-r1/`.

### 25/12/2026 — UI-03 bộ đếm góc, hình lá Máy, tab, Thủ vệ bấm được

**USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** Bộ đếm phủ bốn góc trống theo mép bàn; lá Máy/Nhà máy dùng 8 tranh R2 USER_APPROVED đúng byte (gói tranh 72 thành 80); tab phe có trạng thái đang mở; dòng Thủ vệ đang hoạt động bấm mở Tay bài (người khác: Đang hoạt động). Rà điện thoại nằm ngang 844×390: chữ đạt tối thiểu, bố cục và vùng chạm chưa đạt, chưa sửa. Bấm Thủ lĩnh không mở menu là hệ quả quyết định chọn trong khung hướng dẫn, không phải lỗi. Không đổi luật, API, phiên bản. Số dài nhất không chạm ô ở 1920×1080, 1310×910, 1280×600, 1024×768, 768×1024; hai dải nhỏ ổn ở 375×812 và 844×390. Ván thật 2 client đã xem thư viện, tab, modal và lá Xây dựng đang xử lý. Test: 114/114 ngoài setup-builder PASS; setup-builder 142 PASS, 19 lỗi có từ trước y hệt; build 166 file PASS. Hồ sơ: workspace `docs/design/P2_UI03_CORNER_HUD_MACHINE_ART_MOBILE_REVIEW_20261225.md`.

### 25/12/2026 — UI-03 chú thích bốn góc, icon tab, icon Khi lật

**USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING; icon Khi lật: PROPOSAL_PENDING_USER_CHOICE.** Bấm mỗi góc bản đồ mở modal neo trên, mỗi dòng có icon, tên, ghi chú và số đếm, câu chữ đối chiếu luật đang chạy; vùng bấm theo đúng viền khung, không chiếm ô nào (222 điểm kiểm trên 37 ô). Tab bài của Thủ vệ và Máy có icon chồng bài; "Đang hoạt động" dùng icon người chạy mới status-active-run (CANDIDATE_REVIEW), cả trên thẻ phe. Icon Khi lật: ba đề xuất A/B/C, đề xuất A, chưa thay con mắt đã LOCKED. Gói tranh 81 file. Máy chủ 4173 đã khởi động lại theo yêu cầu user, 8 tranh Máy và icon mới tải đúng hash. Không đổi luật, API, phiên bản. Test: 114/114 ngoài setup-builder PASS; setup-builder 142 PASS, 19 lỗi có từ trước y hệt; build 167 file PASS; đã xem ván thật ở 1310×910 và 375×812.

### 25/12/2026 — UI-03 icon Khi lật, cờ phe, cờ đi đầu và cờ về đích

**USER_DECISION / IMPLEMENTED_CANDIDATE.** (1) Icon Khi lật = quyển tập mở, thay con mắt; ability-reveal LOCKED theo PNG mới, registry vẫn 63 master, bản cũ được giữ. (2) Cờ phe ở góc trái trên mỗi thẻ; ngay dưới là một ô dùng chung cho cờ người đi đầu và cờ về đích, luôn chừa chỗ nên thẻ không đổi cỡ. Phe đã vào Lõi hiện cờ về đích; nếu phe đó đang đi đầu thì cờ đi đầu sang phe kế tiếp theo thứ tự lượt chưa vào Lõi. Luật đang chạy đã chuyển như vậy từ trước, lượt này chỉ thêm hiển thị; cờ đi đầu ẩn đến khi bỏ phiếu xong. Không đổi luật, API, phiên bản. Test: 114/114 ngoài setup-builder PASS (có ca vào Lõi thật và chuyển cờ); setup-builder 142 PASS, 19 lỗi cũ y hệt; build 167 file, resolver 63 hash PASS. Trình duyệt: cờ đi đầu trong ván thật ở 1310×910; cờ về đích xem bằng cách thay hình tại chỗ ở 1310×910 và 375×812, chưa chơi tới Lõi trên trình duyệt.

### 25/12/2026 — UI-05 menu hành động trên bản đồ và đối chiếu luật (CURRENT)

**USER_DECISION / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** Bấm icon phe mình trên bản đồ (hoặc ô đang đứng) mở menu 10 hành động và vật phẩm; **thay thế** danh sách hành động trong khung hướng dẫn và ghi chú "không mở menu là đúng" trước đó. Sửa thêm: ủng hộ hiện mức cần cho trại kế tiếp, dòng diễn biến có dấu. Đã đối chiếu PDF và luật digital, gộp 12 mục còn sai/thiếu (A1–D2) vào lộ trình; authority CHƯA sửa. Kiểm: 115/115 PASS ngoài setup-builder, setup-builder 19 lỗi cũ không đổi, build 167, trình duyệt desktop và điện thoại dọc. 4173 không khởi động lại. Tiếp theo: A1–A3 cần user đồng ý khởi động lại 4173 (mất phòng). Chi tiết: workspace docs/design/P2_RULES_AUDIT_AND_MAP_ACTION_MENU_20261225.md

### 25/12/2026 — UI-05 sửa A1–A3 trong authority, khởi động lại 4173 (CURRENT)

**USER_APPROVED (sửa và khởi động lại) / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** A1: Xâm nhập Lõi cần bấm Chốt lựa chọn, báo trước là kết thúc lượt và không thể quay lại. A2: phần thưởng phục hồi dùng tên vật phẩm. A3: nhãn không dấu đã có dấu; tường gọi theo hướng so với Thủ lĩnh; Đạn phá tường và Thư viện lưu động chọn thẳng tường/trại trên bản đồ thay danh sách mã. Kiểm: 117/117 PASS ngoài setup-builder, setup-builder 142 PASS và 19 lỗi cũ không đổi, build 167. 4173 đã khởi động lại với luật mới, mọi phòng cũ mất; còn một phòng thử của agent. Chưa thấy trên trình duyệt: bước chốt Xâm nhập Lõi và lượt dùng thật hai kỹ năng trên (mới qua bài kiểm thử; viền sáng tường xem bằng cách bật thử). Tiếp theo: B2–B4 và C1 tại hành động. Chi tiết: workspace docs/design/P2_RULES_AUDIT_AND_MAP_ACTION_MENU_20261225.md

### 25/12/2026 — UI-05 điểm trước/sau, sát thương có thể nhận, lý do chờ, luật tại hành động (CURRENT)

**USER_REQUEST (B2, B4, B3, C1 tại hành động; chưa làm B1) / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** B2: menu và khung hướng dẫn ghi điểm hành động trước → sau, loại xúc xắc sẽ tung, khoảng sát thương và Sinh lực thấp nhất. B4: nêu tên người đang chờ, việc họ đang quyết định, và lý do không quay lại được. B3: kỹ năng Khi lật không có mục tiêu thì bỏ qua kèm lý do, không hỏi. C1: liên kết Luật ở từng hành động, vật phẩm, kỹ năng mở một modal, đi tiếp qua 56 khái niệm, có Quay lại và Đóng. Chỉ có phần chữ, chưa có tab Khái quát/hình. Hai câu trong bản luật hiển thị khác fixture (THU_VE_NGA_XUONG, KY_NANG_KHI_LAT), ghi trong scripts/build-rule-concepts.mjs. Trên điện thoại dọc phần chữ của khung hướng dẫn cao thêm. Kiểm: 122/122 PASS ngoài setup-builder; setup-builder 142 PASS, 19 lỗi cũ không đổi; build 168; trình duyệt thật 2 client ở 1310×910, điện thoại dọc 375×812. Sự kiện bỏ qua kỹ năng mới qua kiểm thử, chưa gặp trong ván thử trên trình duyệt. **4173 CHƯA khởi động lại:** B3, dự báo sát thương và tra cứu luật chỉ có hiệu lực sau khi user cho phép (mất mọi phòng). Tiếp theo: B1 → UI-07 → UI-08. Chi tiết: docs/design/P2_RULES_AUDIT_AND_MAP_ACTION_MENU_20261225.md mục 8.

### 25/12/2026 — UI-05 lá Máy theo bản chốt, khái niệm gạch dưới, menu tách hành động chưa làm được

**USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** Đối chiếu mặt lá R14.3: game trước đó thiếu huy hiệu, bước đánh số, câu chữ chốt và liên kết; luật của lá khó vẫn chạy đủ bước thêm, chỉ hiển thị sai. Đã làm: (1) lá Máy/Nhà máy có huy hiệu Khó hoặc #N, tên, bước 1–4, bước của lá khó màu đỏ, chữ lấy từ fixture V009_R15_2_RULE_CONCEPTS_EDITORIAL_R1; áp dụng ở danh mục, lá kế tiếp, lá đang xử lý; danh mục Bài Máy chia Lá thường và Lá khó. (2) Khái niệm gạch dưới trên lá Máy/Nhà máy, lá Thủ vệ, bộ bài lúc chọn phe, menu, bốn modal bộ đếm và câu hỏi kỹ năng; đóng hoặc quay lại từ luật trả về đúng modal, tab và vị trí đang đọc. Chữ có liên kết của Thủ vệ chỉ dùng khi trùng nguyên văn với luật đang chạy. (3) Menu: hành động làm được là nút nền xanh có viền; hành động chưa làm được nằm trong nhóm xám "Chưa thực hiện được", có khóa, không phải nút, tên mở luật, kèm điều kiện còn thiếu. (4) Nút Thủ vệ hai hàng: tên trước dấu gạch; icon địa hình, điểm hành động còn lại, icon Khi lật/Duy trì; bỏ icon điểm hành động cạnh trái tim. (5) Dấu tròn vàng ở tab của phe đang tới lượt. Không đổi luật, packages/ hay ảnh master; không tạo ảnh mới (khóa và dấu tròn vẽ bằng CSS). Kiểm: 123/123 PASS ngoài setup-builder; setup-builder 142 PASS, 19 lỗi cũ không đổi; build 168; trình duyệt thật 2 client, 7 lá khó, 1310×910 và 375×812. Chưa thử trên điện thoại thật. 4173 dùng bản mới sau khi tải lại trang, không cần khởi động lại, phòng còn nguyên. Tiếp theo: B1 → UI-07 → UI-08.

### 25/12/2026 — UI-05 khái niệm có tab Khái quát/Chi tiết, menu hai mục, nguy cơ ngắn gọn, soát tên khái niệm

**USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.**
- **Modal khái niệm:** hai tab Khái quát (mặc định) và Chi tiết. Khái quát dùng nguyên byte 43 hình P1 đã duyệt cho 56 khái niệm, SHA-256 khớp approval-p1-user.json (cập nhật 25/12/2026: 10 hình có tường dùng bản concept-overview-metal-walls-r1, 33 hình còn lại dùng bản concept-overview-editorial-r1, mỗi bộ có approval-user.json riêng); không sửa master, không LOCKED thêm. Quay lại nhớ tab và vị trí cuộn. Thiếu gói hình thì chỉ hiện chữ.
- **Menu hành động:** mục đầu có Hành động và Dùng vật phẩm, mỗi mục một trang. Không ghi điểm hành động nếu giá như thường lệ; chỉ ghi khi giá bị đổi. Nguy cơ ghi ngắn theo từng hành động ("Nhận 0–2 sát thương cận chiến", "Nhận 0–1 sát thương tầm xa"); có thể ngã thì thêm khung đỏ "Thủ vệ có nguy cơ ngã xuống". Có tung hay không lấy từ chính hành động do authority đưa ra, không suy từ việc tốn điểm. **Thay thế** cách ghi điểm trước → sau và Sinh lực thấp nhất trong menu của mục B2; khung hướng dẫn sau khi chọn vẫn ghi điểm trước → sau.
- **Nút Thủ vệ đang hoạt động** trên thẻ phe có icon người chạy.
- **Tên khái niệm:** so 56 tên với bản chốt, một tên sai: Địa hình quê hương → Địa hình phe (sửa cả GAME_TERMINOLOGY_VI.md và chữ luật). Nhãn khác đã sửa: Hướng động cơ → Hướng Máy; Cây hồi sinh → Dấu phục hồi; lãnh thổ → địa hình; Đục tường → Đục lỗ tường; linh kiện → thành phần; Phe Người máy → Phe người máy; Nhận vật phẩm → Lấy vật phẩm tại trại; Lượt hành động → Pha hành động; Lượt Máy → Bước rút bài Máy.
- **Chưa sửa, chờ user quyết:** chữ cũ nằm trong hình đã duyệt: "quê hương" ở Địa hình, Di chuyển, Trại (game có dòng chú thích); "Fallback đúng phe" ở Thủ vệ ngã xuống; "D03-P6" ở Đưa Thủ vệ vào Đã dùng; "item/setup" ở Trại; "Reveal" và icon con mắt cũ trên lá ví dụ.
- **Kiểm chứng:** build 212 file; 123/123 PASS ngoài setup-builder; setup-builder 142 PASS và 19 lỗi cũ như trước. Trình duyệt cổng 4185, 1310×910 và 375×812, không lỗi console. Hai lỗi trình bày tìm thấy khi xem và đã sửa: khung đỏ bị cắt trong khung hướng dẫn, nút Kết thúc hành động tràn chữ ở 375. Ảnh: product/docs/evidence/ui-05-concept-tabs-20261225/. Chưa kiểm: điện thoại thật, màn nằm ngang, hành động có giá bị đổi trong ván thật (mới có phép thử).
- **4173 CHƯA khởi động lại:** cần khởi động lại để có hình Khái quát và nhãn mới trong authority; mọi phòng đang mở sẽ mất.

### 25/12/2026 — UI-05 menu một danh sách, bỏ chữ Luật; kiểm khái niệm trên lá Máy

**USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.**
- **Menu:** bỏ chữ Luật cạnh nút; bỏ nhóm "Chưa thực hiện được", nền xám và ổ khóa. Một danh sách theo thứ tự cố định: làm được thì khung xanh, bấm cả khung; không làm được thì chữ mờ kèm lý do ngắn. **Thay thế** nhóm khóa và nút Luật của các mục trước.
- **Khái niệm trong menu:** gạch dưới ở dòng nguy cơ, tên và lý do của hành động chưa làm được. Tên hành động làm được không gạch dưới vì bấm vào là chọn; sau khi chọn, tên có gạch dưới trong khung hướng dẫn. Hành động không cần mục tiêu (ví dụ Hồi phục) không qua bước chọn mục tiêu nên khi đang làm được chưa có lối đọc luật từ tên.
- **Lá Máy:** thử mọi liên kết trong danh mục: 90 lần bấm trên 28 lá Máy/Nhà máy (kể cả lá đã dùng), 10 khái niệm, đều mở modal có tab và hình, đóng thì về đúng danh mục. Lá đang xử lý trong lượt Máy cũng mở được, modal không bị đóng khi game chạy tiếp.
- **Kiểm chứng:** build 212 file; 123/123 PASS ngoài setup-builder; setup-builder 142 PASS và đúng 19 lỗi cũ. Trình duyệt cổng 4185, 1310×910 và 375×812 (menu), không lỗi console ở lượt máy tính. Ảnh: product/docs/evidence/ui-05-menu-one-list-20261225/. Chưa kiểm: điện thoại thật, màn nằm ngang.
- **4173 CHƯA khởi động lại:** hình Khái quát và nhãn mới trong authority cần khởi động lại; mọi phòng đang mở sẽ mất.

### 25/12/2026 — UI-05 chuyển động lượt Thủ vệ (B1), tên hành động gạch dưới, cách dùng vật phẩm theo kỹ năng

**USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.**
- **Tên hành động khung xanh có gạch dưới:** bấm chữ gạch dưới mở khái niệm, bấm chỗ khác trong khung thì chọn; có dấu › ở mép phải. Áp dụng cả trang vật phẩm; hai mục mở trang ở menu đầu không gạch dưới. **Thay thế** quyết định "tên hành động làm được không gạch dưới" ở mục trước.
- **Cách dùng thêm của vật phẩm:** chỉ hiện khi Thủ vệ đang hoạt động có kỹ năng Cuộn sách lửa, Thư viện lưu động hoặc Đánh lạc hướng. Mã đã lọc như vậy từ trước; nay có phép thử giữ lại.
- **B1 lượt Thủ vệ:** module mới product/src/runtime/board-motion.js. Thủ lĩnh và quân bay theo đường đi, quay lại thì bay ngược về; xúc xắc lăn rồi mới hiện mặt và câu kết quả, dòng trạng thái không lộ kết quả trước; trại và dấu đục lỗ hiện dần, cơ giáp/ô nhiễm mất đi mờ dần; số vừa đổi trên thẻ phe nháy sáng. Mặt xúc xắc và đường đi lấy từ event, không tính lại. Bật giảm chuyển động thì chỉ hiện kết quả.
- **UI-05:** xong phần mã, chờ nghiệm thu. Chuyển sang UI-06: trình diễn lượt Máy (ô nhiễm rải từng dấu, động cơ, lò nung). Tạm dừng/chỉnh tốc độ là đề xuất chưa chốt, chưa làm.
- **Kiểm chứng:** build 213 file; giao diện và các nhóm khác 110/110, release 14/14; setup-builder 142 PASS và đúng 19 lỗi cũ. Trình duyệt 4185: xúc xắc, di chuyển, quay lại và gạch dưới chạy đúng. Chưa xem riêng chuyển động của trại, dấu đục lỗ, cơ giáp, ô nhiễm; chưa kiểm điện thoại.
- **4173 CHƯA khởi động lại:** có file mới board-motion.js, cần khởi động lại mới chạy đúng; trước đó đừng tải lại trang trên 4173.

### 25/12/2026 — UI-06 lượt Máy, bộ bài Máy của phòng, nút "?" hướng dẫn

- User yêu cầu: phe người máy chỉ hiện bộ bài của phòng (extra.machineDeck, thứ tự in, không lộ thứ tự rút); nút "?" và modal chào mừng tự mở ở bước chọn phe; hoàn thành UI-06.
- Lựa chọn triển khai, chờ user xem: tab Phe thủ vệ không tự đổi sang Phe người máy trong lượt Máy; không có nút tạm dừng hay chỉnh tốc độ.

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

## 26/12/2026 — Sửa cấu trúc để chơi qua GitHub Pages: chủ phòng chạy luật, Cloudflare chuyển tin

**User chọn Cloudflare: "sửa theo cloudflare toàn diện cho tôi / mục tiêu là deploy github pages xong dùng được ngay".** Mã đã xong và thử trên máy. **Chưa đưa gì lên mạng, chưa commit; chưa chạy trên Cloudflare thật.**
- **Lõi luật** (`packages/`) hết phụ thuộc Node: băm và ngẫu nhiên thuần JavaScript, cùng kết quả với bản cũ. File `*.node.js` chỉ còn là vỏ cho 4173 và phép thử.
- **Chủ phòng** (`src/hub/host-worker.js`, `room-host.js`, `room-store.js`): phòng và luật chạy trong Web Worker, lưu vào IndexedDB trước khi trả lời; tải lại trang thì chơi tiếp. Hai thẻ không cùng chạy một phòng.
- **Khách** (`hosted-rooms.js`, `room-channel.js`, `relay-link.js`): cùng yêu cầu như trước, đi qua trạm; tự nối lại và gửi lại an toàn; không có thay đổi thì không gửi gì.
- **Trạm** (`relay/`): Cloudflare Worker, một Durable Object mỗi phòng, không có luật, không giữ ván. Chỉ nhận trang `*.github.io`; phòng gắn với khóa của chủ phòng.
- **Giao diện:** dải báo mất kết nối và "Đang chờ chủ phòng", mục "Phòng gần đây", nút "Tiếp tục với tên …" khi mở lại link mời.
- **Đưa lên:** `setup-relay.cmd` đưa trạm lên, thử thật rồi ghi địa chỉ vào `src/hub/connection.json`; workflow Pages dừng nếu chưa có địa chỉ. Hướng dẫn: `product/docs/deployment.md`.
- **19 phép thử cũ:** 18 cái viết theo trình tự cũ (bầu trước khi đặt trại), 1 cái chờ chữ không dấu; đã sửa phép thử, không sửa luật.
- **Hai phép thử đổi có chủ ý:** trước đây cấm phát file luật ra trang, nay trang phải có luật cho chủ phòng; vẫn cấm file của máy chủ.
- **Kiểm chứng:** 359/359 đạt trên bản xuất từ git. Bản tiêu chuẩn: 318 bước giống hệt trước. Trình duyệt, trang tĩnh trong thư mục con: tạo phòng, khách vào, chủ phòng rời rồi mở lại, ván 2 người tới kết thúc với luật trong trình duyệt. Ván 3 và 4 người tới kết thúc qua trạm trên máy, chủ phòng chạy bằng Node với cùng mã. Bằng chứng: lưu trên máy phát triển.
- **Còn lại:** thử với Cloudflare thật và trên điện thoại thật; đổi chủ phòng giữa ván chưa có. Trong lúc làm có một lần build nhầm vào `product/dist/`; 4173 vẫn chạy bình thường.

## 26/12/2026 — Đổi chủ phòng, kết nối từng người chơi, một file đưa game lên

**User yêu cầu: "thêm cơ chế đổi chủ phòng, game dùng api của hub cập nhật trạng thái kết nối từng player, ..." và "deploy code là thông qua 1 file cmd".** Mã đã xong và thử trên máy. **Chưa đưa gì lên mạng; chưa chạy với Cloudflare và GitHub thật.**
- **Trao quyền:** chủ phòng mở "Người chơi" → "Trao quyền" cho người đang kết nối, ở phòng chờ hoặc giữa ván. Ván, bài, chỗ ngồi giữ nguyên.
- **Chủ phòng mất kết nối:** sau 8 giây hiện nút "Nhận quyền chủ phòng"; không ai bấm thì sau 45 giây người còn kết nối theo thứ tự chỗ ngồi tự nhận, người sau chờ thêm 10 giây. Chủ phòng cũ quay lại thành người chơi.
- **Không có hai chủ phòng:** mỗi thay đổi được gửi lên trạm trước khi trả lời. Trạm giữ bản lưu mới nhất (nén, không đọc) và khóa của chủ phòng; đổi quyền là đổi khóa. Chủ phòng mất mạng thì không đi tiếp được một mình.
- **Quyền riêng tư:** bản lưu có cả bài kín, nằm trên trạm Cloudflare của user tới khi phòng đóng hoặc 30 ngày không ai mở; người có chỗ trong phòng nhận được nó khi làm chủ phòng.
- **API của hub cho game** (`src/hub/room-players.js`): `context.players.list()`, `get(id)`, `watch(fn)`; `context.host` và `context.restart` đổi theo quyền hiện tại. DOTW hiện "Mất kết nối" ở màn chọn phe và thẻ phe; Waterline dùng cùng API. Luật không phụ thuộc kết nối.
- **4173** có cùng tính năng qua máy chủ trên máy (cần khởi động lại): không hỏi trong 10 giây là mất kết nối.
- **Giao diện:** nút "Người chơi 2/2" trên thanh tên game; "Đóng phòng" chuyển vào cửa sổ này.
- **`deploy.cmd`** thay `setup-relay.cmd` (đã xóa): đưa trạm lên khi trạm đổi, commit, push, chờ GitHub thử và phát, mở trang. Push lên `main` nay tự phát trang; phép thử hỏng thì trang cũ giữ nguyên.
- **Kiểm chứng:** 366/366 đạt trên bản sao sạch; bản tiêu chuẩn 318 bước giống hệt trước. Trình duyệt, hai thẻ: trao quyền, đóng thẻ chủ phòng, nhận quyền, mở lại ván cũ, cỡ 375 và 1280. Tự chuyển và chủ phòng im lặng: phép thử tự động. `deploy.cmd`: thử với kho Git giả trên máy và Wrangler giả. Bằng chứng: lưu trên máy phát triển.
- **Còn lại:** chạy thật lần đầu với tài khoản của user; thử điện thoại thật.

## 26/12/2026 — Nút ? hướng dẫn cách ping

**User yêu cầu: "bổ sung vào ? dùm tôi: thao tác bấm vào thủ lĩnh trên thẻ phe hoặc double click / double tap trên ô để ping".** Trước đây chỉ có một dòng chữ nhỏ ở cuối cửa sổ ?. Nay là mục riêng "Chỉ vị trí trên bàn cờ (ping)" trong thẻ Cách chơi.
- **Nội dung:** bấm hình Thủ lĩnh trên thẻ phe để tìm Thủ lĩnh (chỉ mình thấy); bấm đúp hoặc chạm hai lần liền vào ô để cả nhóm thấy; khi đang chọn ô cho hành động, bấm ô hợp lệ là chọn ô đó. Cách ping không đổi.
- **File:** `product/src/games/dotw/0.1.0/entry.js`, `product/src/runtime/game-view.{js,css}`, một phép thử mới trong `product/tests/dotw-view-bindings.test.mjs`.
- **Kiểm chứng:** toàn bộ phép thử đạt trên bản sao tạm. Đã xem ở cỡ 375 và 1280, không tràn ngang: `product/docs/evidence/ping-help-20261226/`. Chưa thử điện thoại thật.
- **Còn lại:** 4173 cần user khởi động lại để có bản mới.

## 26/12/2026 — deploy.cmd tự tìm Git

**User chạy `product/deploy.cmd` lần đầu và gửi ảnh: "DỪNG: Chưa có Git trên máy".** Chưa có gì được đưa lên mạng.
- **Nguyên nhân:** Git 2.52 có ở `C:\Program Files\Git`, nhưng không nằm trong PATH của Windows. Lần kiểm tra trước chạy trong Git Bash, nơi luôn thấy Git, nên bỏ sót.
- **Sửa:** `deploy.cmd` tự tìm Git ở hai chỗ cài thông thường và chỉ thêm đường dẫn cho cửa sổ đang chạy; không đổi cài đặt Windows.
- **Kiểm chứng:** với đúng PATH lấy từ Windows, file cũ báo lại đúng lỗi của user, file mới qua bước tìm Git (thử trong thư mục tạm có dấu cách và ngoặc). Phần đăng nhập Git và `npx` cũng chạy được với PATH đó. Không chạy file thật; mã game không đổi nên không chạy lại toàn bộ phép thử.
- **Còn lại:** user chạy lại `deploy.cmd`; các bước với Cloudflare và GitHub thật chưa được kiểm.

## 26/12/2026 — Chặn file riêng của Wrangler

`.gitignore` có thêm `.wrangler/` và `.dev.vars*`, vì Wrangler ghi thông tin tài khoản vào đó khi đăng nhập. `tests/deploy.test.mjs` kiểm ba dòng này còn trong `.gitignore`.

## 26/12/2026 — Mở lựa chọn Critter Moon

**User báo trên điện thoại: "không chọn được critter moon".** Lựa chọn này trước đây bị khóa cho tới khi chơi thử trọn ván. Đã chơi thử bằng máy và mở khóa. **USER_REQUEST / IMPLEMENTED_CANDIDATE.** Không đổi luật.
- **Mở khóa:** `src/hub/lobby-policies.js`; bỏ câu "Đang chuẩn bị, chưa chơi được".
- **Tra luật:** mục Linh trùng nay có từ màn chọn phe, chỉ trong phòng Critter Moon.
- **Chơi thử:** người chơi giả chọn ngẫu nhiên, ván 2, 3 và 4 người, độ khó 0 đến 7. Mọi ván tới kết thúc: không kẹt, không lỗi, đủ số quân, không lộ bài của người khác, mở lại ván đã lưu và Quay lại đều chạy. Phép thử mới: `tests/critter-moon-playthrough.test.mjs` (`MOON_GAMES=9` để chơi nhiều hơn).
- **Đường thắng:** người chơi giả toàn thua, nên thắng được kiểm bằng ván dựng sẵn vị trí cho cả hai phiên bản.
- **Kiểm chứng:** 375/375 phép thử đạt trên bản sao tạm. Trình duyệt cỡ 375, trang tĩnh qua trạm trên máy: tạo phòng, chọn Fazyl và Kixx, đi hết lượt đầu tới bước rút bài Máy; không lỗi, không tràn ngang. Bằng chứng: `product/docs/evidence/critter-moon-open-20261226/`.
- **Còn lại:** user chạy `deploy.cmd` để trang có bản mới. Chưa có người thật chơi hết ván; độ cân bằng chưa đánh giá; 48 lá vẫn mượn hình Thủ vệ cũ; vài cách hiểu luật là tự đặt.

## 26/12/2026 — Điện thoại để ngang hai cột và cỡ chữ nhỏ nhất

**User gửi ảnh điện thoại để ngang: "không thể có layout 2 cột ư?", "không thấy tab phe thủ vệ và phe máy luôn"; sau đó: chữ hướng dẫn và nơi khác lấy cỡ nhỏ nhất bằng số đếm máu trong thẻ phe, màn hình lớn hơn thì chữ lớn hơn, tiêu đề giữ nguyên.** **USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** Không đổi luật.
- **Để ngang (rộng từ 560, cao tới 560):** bàn cờ bên trái cao hết màn hình, bộ đếm đứng hai bên bàn; đầu phòng, hướng dẫn và người chơi ở cột phải, chỉ cột phải cuộn. Đầu và chân hộp thoại thấp hơn.
- **Hai tab phe** hiện cả khi chọn trại khởi đầu và bầu người đi đầu, ở mọi cỡ màn hình (trước đây bị ẩn).
- **Cỡ chữ:** biến `--gh-text` = 0,78rem (cỡ số máu) tới khoảng 800px, 0,875rem ở 1280, 1rem ở 1920. Chữ nhỏ hơn được nâng lên 0,78rem; tiêu đề giữ cỡ riêng. Ngoại lệ: số trong vòng tròn bước và số trên quân ở bàn cờ. Ô tìm luật giữ 1rem để iPhone không tự phóng to.
- **Sửa kèm:** nhãn "Đã chốt trại khởi đầu" không còn đè hàng vật phẩm; nút chốt trại ghi "Chốt trại khởi đầu"; dòng trong menu hành động không bị ép; màn hình từ 1500px có chỗ cho nút Quay lại dài.
- **Kiểm chứng:** 375/375 phép thử đạt trên bản sao tạm. Trình duyệt, hai người qua trạm trên máy: 756×293 (đúng cỡ trong ảnh) từ chọn trại tới bước Máy và sang vòng 2; bố cục ngang xem ở 667×331, 932×380, 568×270; sau khi đổi cỡ chữ xem lại 756×293, 375×740, 1920×1080. Không lỗi console, không tràn ngang. Đo ở 756×293: không chữ nào dưới 12,48px trong các màn đã mở. Bằng chứng: `product/docs/evidence/phone-landscape-20261226/`.
- **Còn lại:** chưa xem trên iPhone thật; hộp kết thúc ván và ván 3, 4 người chưa xem khi để ngang. Chưa commit, chưa đưa lên trang.

## 26/12/2026 — Cột phải cuộn chung khi để ngang

**User: "cho nguyên phần gồm hướng dẫn và list phe cuộn dọc được luôn đi".** **USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** Chỉ đổi bố cục điện thoại để ngang; thay câu "chỉ cột phải cuộn" ở mục ngay trước.
- Hướng dẫn, tab phe và danh sách phe là một vùng cuộn chung. Bàn cờ và dòng tên phòng đứng yên; hai tab phe dính lại phía trên khi cuộn qua.
- Hướng dẫn dài thì khung cao thêm, không còn thanh cuộn riêng bên trong. Bàn cờ không đổi cỡ theo.
- **Kiểm chứng:** trình duyệt 756×293, hai người: chọn trại, chọn Thủ vệ, lượt hành động hai nút, chọn đích di chuyển, tab Máy; 375×740 không đổi. Không lỗi console, không tràn ngang. 375/375 phép thử đạt. Bằng chứng: hình 07 và 08 trong `product/docs/evidence/phone-landscape-20261226/`.
- **Còn lại:** chưa vuốt trên iPhone thật; khi đang cuộn xuống mà tới lượt thì phải tự cuộn lên để thấy hướng dẫn. Chưa commit, chưa đưa lên trang.

## 26/12/2026 — Tab Kỹ năng trong hộp bài

**User: "trong modal bộ bài, tay bài... có thêm tab kỹ năng", "render giống hệt tab khái quát của phe khi chọn phe".** **USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** Không đổi luật.
- Hộp bài của mọi phe có tab cuối "Kỹ năng": kỹ năng chung, rồi kỹ năng riêng của Thủ lĩnh. Có cả trong hộp chọn Thủ vệ. Hộp bài của phe người máy không có tab này.
- Dùng chung một hàm vẽ với tab Khái quát ở màn chọn phe (`drawDeckGroups` trong `src/runtime/game-view.js`), nên hai nơi luôn giống nhau. Chỉ dùng danh mục công khai của Thủ lĩnh, không lộ bài trên tay.
- **Kiểm chứng:** 375/375 phép thử đạt (phép thử hộp bài kiểm thêm tab này cho phe mình và phe khác). Trình duyệt: nội dung tab của Celaz trùng từng ký tự HTML với tab Khái quát lúc chọn phe; xem ở 756×293, 375×740, 1280×800; không lỗi console. Bằng chứng: `product/docs/evidence/abilities-tab-20261226/`.
- **Còn lại:** tab trong hộp chọn Thủ vệ chưa xem trên trình duyệt. Chưa commit, chưa đưa lên trang.

## 26/12/2026 — Điện thoại ngang: cột nút hẹp trong khung hướng dẫn

**User: điện thoại ngang, cột nút bên phải trong khung hướng dẫn cho chữ hai hàng, giữ chiều cao khung và tăng chiều rộng phần hướng dẫn.** **USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** Chỉ đổi `src/games/dotw/0.1.0/style.css`, không đổi luật.
- Lịch sử, nút chốt, Kết thúc hành động và Quay lại nằm chung một cột rộng 6rem (96px) bên phải; chữ nút được xuống hàng.
- Tiêu đề pha tự co để không đẩy cột nút ra ngoài. Từ 820px trở xuống, dòng tiêu đề không ghi tên phe; thẻ phe đã có nhãn "Đến lượt".
- **Đo ở 756×293:** khung cao 120–121px ở các bước đã xem. Vùng chữ rộng 209px; khi có một nút chốt thì rộng hơn trước (khoảng 183px, ước từ ảnh cũ). Khi có hai nút thì hẹp hơn trước (311px) nhưng dùng được cả chiều cao, vì nút không còn chiếm hàng dưới.
- **Kiểm chứng:** 375/375 phép thử đạt. Trình duyệt: 756×293, 667×331, 568×270, 932×380 không cắt nút; 375×740 và 1280×800 không đổi; không lỗi console. Bằng chứng: `product/docs/evidence/phone-landscape-20261226/09-*.jpg`, `10-*.jpg`.
- **Còn lại:** chưa thử iPhone thật. Tên kỹ năng dài làm nút Quay lại cao thêm hàng thì khung có thể cao hơn. Chưa commit, chưa đưa lên trang.

## 26/12/2026 — Điện thoại ngang: mỗi phe một dải

**User: "làm kiểu dải mỗi phe một hàng, chưa commit".** **USER_APPROVED_DIRECTION / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** Chỉ cho điện thoại ngang, không đổi luật.
- Mỗi phe một dải cao 44px: hàng trên là tên, vật phẩm, nút Bài; hàng dưới là máu, ủng hộ X/Y, trại X/Y, đục lỗ X/Y, Thủ vệ và điểm hành động còn lại.
- Nút Bài: phe mình mở Tay bài, phe khác mở Bộ bài. Các tab còn lại nằm trong hộp bài. "Đến lượt" thành viền và chấm vàng; dấu người đi đầu / đã vào Lõi ở góc hình.
- Khi dải có nhãn trạng thái ở hàng trên (bỏ phiếu, đang xử lý), nhãn tạm thay chỗ hàng vật phẩm.
- Thanh tab phe thấp hơn (24px). Vùng chạm của nút Bài và Thủ vệ rộng hơn mép nút 4px.
- Mã: `src/games/dotw/0.1.0/style.css`, `src/runtime/game-view.js` (`gh-metric-max`, `gh-pile-main`).
- **Kiểm chứng:** 375/375 phép thử đạt, sau đó thêm kiểm tra vào phép thử thẻ phe và chạy lại tệp đó đạt. Trình duyệt 756×293: 2 phe trọn vẹn, đáy dải thứ hai ở 284/293px. 667×331, 932×380: đủ 2 phe. 568×270: phe thứ hai chỉ thấy một phần, tên Thủ vệ gần như bị cắt hết. 375×740, 1280×800: thẻ đầy đủ như cũ. Không lỗi console.
- Ảnh `12-*` là trạng thái và phe 3–4 GIẢ LẬP bằng cách chèn vào trang, không phải ván 4 người thật.
- **Còn lại:** chưa thử iPhone thật, chưa thử ván 3–4 người thật. Ở 667px tên Thủ vệ bị cắt ngắn. Chưa commit, chưa đưa lên trang.

## 26/12/2026 — Điện thoại ngang: khu đếm sát bàn cờ, cột phải rộng hơn

**User: khu đếm mộ dịch sang trái cho sát mép bàn cờ để cột bên phải rộng thêm.** **USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** Chỉ điện thoại ngang, chỉ đổi `src/games/dotw/0.1.0/style.css`, không đổi luật.
- Bốn khu đếm lùi vào khoảng trống ở góc bàn cờ; tổng chỗ chừa hai bên giảm từ 6.6rem còn 5rem. Khung bàn cờ rộng đúng bằng bàn cờ theo chiều cao màn hình cộng chỗ chừa đó, phần còn lại là cột phải (ít nhất 280px và 45% bề ngang).
- **Đo cột phải (trước → sau):** 756×293: 325 → 346px, bàn cờ giữ cỡ. 932×380: 401 → 427px. 667×331: 287 → 300px, bàn cờ cũng to hơn (khoảng 253 → 266px). 844×340: 383px.
- Từ 640px trở xuống chừa 6.2rem vì ô quá nhỏ.
- **Kiểm chứng:** 375/375 phép thử đạt. Đo từng điểm ảnh: không khu đếm nào đè lên ô ở 756×293, 667×331, 568×270, 844×340, 932×380. Bấm khu mộ mở đúng phần giải thích, menu Thủ lĩnh mở đúng. 375×740, 1280×800 không đổi. Không lỗi console. Bằng chứng: `product/docs/evidence/phone-landscape-20261226/13-*.jpg`, `14-*.jpg`.
- **Còn lại:** chưa thử iPhone thật. Chưa commit, chưa đưa lên trang.

## 26/12/2026 — Tô nền bộ đếm trên thẻ phe; khảo sát thư viện xúc xắc

**User: bộ đếm trên thẻ phe có nền màu, chữ trắng đậm khi gặp số bất lợi hoặc đủ điều kiện.** **USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** Không đổi luật. Áp dụng mọi cỡ màn hình.
- Nền cam `#c2540a`: sinh lực từ 2 trở xuống; đục lỗ tường đã đạt mức tối đa (hết lượt đục, "pháo cối" theo cách gọi của user).
- Nền xanh lá `#1f7a45`: ủng hộ đủ để xây trại kế tiếp; đủ trại để xâm nhập Lõi.
- Phe đã vào Lõi không tô. Hình của bộ đếm nằm trên ô nền sáng. Lời nhắc có trong chú thích và nhãn đọc màn hình.
- Mã: `entry.js` (`flagged`), `game-view.js` (`data-alert`), `style.css`.
- **Kiểm chứng:** 375/375 phép thử đạt, gồm kiểm tra mới ngay trước và tại từng ngưỡng. Trình duyệt 756×293, 1280×800 (và 375×740 trước khi thêm ô nền sáng): số trong ảnh `product/docs/evidence/metric-alerts-20261226/` là GIẢ LẬP để xem màu.

**User hỏi thư viện xúc xắc mượt hơn, tùy chỉnh 6 mặt.** **ANSWERED / CHỜ USER CHỌN.** Chưa cài, chưa đổi xúc xắc.
- Hiện tại: ảnh phẳng 2D xoay và đổi mặt (`board-motion.js`, hàm `die`).
- `@3d-dice/dice-box-threejs` 0.0.12 (MIT, bản cuối 10/2022): định trước được kết quả, có vật lý; tệp 681KB, nén gzip khoảng 154KB. Bản nhánh `@drdreo/dice-box-threejs` 1.1.0 (MIT, 05/2025): 764KB, gzip khoảng 170KB. Tài liệu không nói cách dùng ảnh riêng cho từng mặt.
- `@3d-dice/dice-box` 1.1.4 (MIT, 08/2024): dùng BabylonJS, tài liệu không có định trước kết quả.
- Đề xuất: tự dựng khối lập phương 3D bằng CSS, dùng lại 3 ảnh mặt đã duyệt (4 nhắm mục tiêu, 1 hai vết chém, 1 trống), không thêm thư viện.
- Chưa commit, chưa đưa lên trang.

## 26/12/2026 — Xúc xắc 3D và modal giải thích trên thẻ phe

**User: "thử tự dựng 3D rồi quay video cho tôi xem"; khi dừng nhìn thẳng từ trên xuống mặt kết quả.** **USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.**
- Khối 3D bằng CSS, dùng lại 3 ảnh mặt đã duyệt: 4 nhắm mục tiêu, 1 hai vết chém đối diện 1 trống. Không thêm thư viện, không đổi ảnh gốc, không đổi luật.
- Kết quả vẫn do bộ luật quyết định trước; đường lăn tính ngược từ mặt đó. Dừng thì mặt kết quả nằm phẳng, chỉ thấy đúng mặt đó. Người bật giảm chuyển động thấy ngay kết quả.
- Ảnh mặt được tải sẵn khi vào ván (đã gặp lúc thử: mặt chưa tải thì trống). Thời lượng 1700 → 2300 ms: lăn 1380 ms, còn lại để đọc.
- Mã: `board-motion.js` (`dieSides`, `die`), `game-view.css` (`gh-die-*`), `game-view.js` (`rollFaces`), `view-bindings.js` (`dieFaces`).

**User: bấm vật phẩm, bộ đếm trên thẻ phe hiện modal giải thích như bộ đếm 4 góc bàn.** **USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.**
- Bấm vùng bộ đếm mở "Chỉ số của …": số hiện tại, giải thích, lý do tô màu. Bấm vùng vật phẩm mở "Vật phẩm của …": Đang có / Chưa có, công dụng, lấy ở trại nào, kèm Linh trùng nếu ván có. Dùng cho thẻ của mọi người. Tên luật bấm được và quay lại đúng modal.

**Kiểm chứng:** 375/375 phép thử đạt (hai tệp nặng bị cắt giờ ở lượt đầu vì chạy cùng trình duyệt, chạy lại riêng thì đạt). Trình duyệt ẩn, ván thật 2 người: một lần tung thật chạy khối mới, khung chậm nhất 12 ms trên máy này. Vùng bấm đúng ở 756×293, 568×270, 375×740, 1280×800, không che nút khác. Ba lần tung trong video là mẫu, dựng từng khung trên bàn cờ thật. Chưa thử trên iPhone thật.
- Bằng chứng: `product/docs/evidence/dice-3d-20261226/`; video `docs/evidence/dice-3d-20261226/dice.mp4` (ngoài kho mã).
- Chưa commit, chưa đưa lên trang.

## 26/12/2026 — Duyệt giao diện; dọn kho mã trước khi đẩy lên

**User: "duyệt giao diện, đẩy lên github cho tôi"; rà và bỏ thứ không cần khỏi mã nguồn, ví dụ evidence.** **USER_APPROVED (giao diện đợt này: bố cục điện thoại ngang, tab Kỹ năng, bộ đếm tô nền, xúc xắc 3D, modal trên thẻ phe).**
- Không đưa lên GitHub nữa, vẫn giữ trên máy: ảnh minh chứng, nhật ký kiểm thử, nhật ký duyệt giao diện, công cụ sinh lời giải thích luật (chỉ chạy được khi có thư mục thiết kế). Danh sách trong `.gitignore`.
- Bỏ bản DOTW 0.1.0-dev.1: 63 hình (39,7 MB) trùng từng byte với 0.1.0. Phép thử nay kiểm bản đang phát hành; đoạn nối cũ nhỏ chuyển vào `tests/fixtures/dotw-adapter/`.
- README viết lại theo sản phẩm hiện tại.
- Giữ: Mạch Nước, kịch bản thử Signal Grid, bộ máy luật dùng chung và tài liệu kỹ thuật.
- **Kiểm chứng:** 375/375 phép thử đạt trên bản xuất sạch từ git; 288 tệp phát hành như trước.

## 26/12/2026 — UI-08: chơi trọn ván qua giao diện thật

**User: "làm tiếp phần còn lại của UI-08".** **IMPLEMENTED_CANDIDATE / MACHINE_PLAYED — chưa có người thật nghiệm thu.**
- Một chương trình chơi tám ván trọn từ phòng tới kết thúc bằng chuột trên trang thật, mỗi ghế một trình duyệt và một cỡ màn hình. Thắng: 2, 3, 4 người bản thường và 2 người Trăng Linh Trùng (0 lá Máy khó). Thua: 3 người (4 lá khó), 4 người (7 lá khó), cả hai bản. Không ván nào kẹt, tràn trang, lộ tay bài hay báo lỗi.
- Trong ván có quay lại, tải lại trang của khách và của chủ phòng. Ván mới sau khi kết thúc được thử ở ba ván: cả bàn cùng sang, chỉ chủ phòng thấy nút.
- Sửa: nhãn "Đang chọn trại khởi đầu" bị cắt ở điện thoại ngang; nút ở màn kết thúc phải cuộn mới thấy, nay luôn nằm dưới; bộ đếm ở màn kết thúc bị tô nền khó đọc, nay chữ thường.
- Bộ máy luật chép trạng thái nhanh hơn khoảng 4,5 lần (1,9 ms xuống 0,4 ms), kết quả giống hệt; nhẹ hơn cho máy chủ phòng.
- Ba bài thử trình duyệt cũ (Mạch Nước, Signal Grid, sảnh) đã lỗi thời, nay chạy đạt: chọn đúng hộp thoại, tắt tiện ích của trình duyệt, không nối ra máy chuyển tiếp thật.
- **Kiểm chứng:** 376/376 phép thử; ba bài thử trình duyệt đạt; 288 tệp phát hành.
- **Giới hạn:** hoạt ảnh và thời gian chờ được tăng tốc; ván thắng dùng hạt giống chọn sẵn; chưa có ván thắng 3–4 người Trăng Linh Trùng; chưa thử iPhone thật.

## 26/12/2026 — Chơi toàn màn hình và dán link mời

**User: "làm toàn màn hình trước rồi đẩy lên github".** **IMPLEMENTED_CANDIDATE — chưa thử trên điện thoại thật.**
- Trình duyệt không cho trang tự ẩn thanh địa chỉ khi vừa mở link; phải có một lần bấm, hoặc mở từ biểu tượng.
- Android và máy tính: nút Toàn màn hình ở đầu trang và trong ván (cạnh Người chơi), bấm lại để thoát.
- iPhone chưa cho trang bật toàn màn hình: nút ở ngoài ván mở hướng dẫn Thêm vào MH chính; trong ván không hiện nút.
- GameHub có thể cài lên màn hình chính, mở ra không có thanh trình duyệt. Biểu tượng bảy ô lục giác đã được user duyệt ("duyệt biểu tượng này").
- Trang đầu có ô "Vào phòng bằng link mời", nhận cả đoạn tin nhắn có chứa link; mở từ biểu tượng thì ô này nằm trên cùng.
- Điện thoại ngang hẹp tới 760 px có nút mới thì đầu trang trong ván bỏ số phiên bản; số này vẫn có ở trang game và phòng chờ.
- **Kiểm chứng:** 379/379 phép thử; trình duyệt giả lập 10 cỡ từ 360 đến 1280 px, bật/tắt toàn màn hình, mở modal khi đang toàn màn hình, dán link vào phòng; 293 tệp phát hành.
- **Giới hạn:** chỗ ngồi trong Safari không chuyển sang biểu tượng, nên cần cài trước khi vào phòng.

## 26/12/2026 — Điện thoại ngang: bản đồ luôn cao hết khung

**USER_DECISION:** "khi app layout ngang ở kích thước điện thoại, luôn ưu tiên bản đồ chiếm hết chiều dọc khung, rồi mới tới 4 counter 4 góc và cột phải"; tablet và máy tính giữ rộng rãi như cũ. **IMPLEMENTED_CANDIDATE — chưa xem trên điện thoại thật.**
- Bản đồ luôn cao hết khung ở mọi cỡ điện thoại ngang. Trước đây 80 px bề ngang chừa cho bộ đếm và cột phải tối thiểu 45% màn hình làm bản đồ thấp đi.
- Bốn bộ đếm nằm trong góc trống của lưới lục giác, tự thu nhỏ tối đa 20% trên máy thấp và không đè lên ô nào.
- Cột phải dùng phần còn lại (tối thiểu 12rem) và tự xếp theo bề rộng của chính nó, không theo từng cỡ máy: đầu trang rút gọn, nút chốt xuống dưới hướng dẫn, thẻ phe thêm hàng, dòng thông báo có hàng riêng.
- Nhãn trên thẻ phe rút thành "Đang chọn trại" / "Đã chốt trại" ở mọi cỡ màn hình.
- **Kiểm chứng:** 379/379 phép thử; đo 16 cỡ điện thoại ngang từ 568x260 đến 932x430 cùng điện thoại dọc, tablet và máy tính: không tràn ngang, bộ đếm không đè ô; chơi thử 2 và 4 người qua trang thật.
- **Giới hạn:** cửa sổ gần vuông mà thấp (như 800x560, không phải điện thoại) thì bản đồ vẫn phải nhỏ lại để cột phải đủ chỗ.

## 26/12/2026 — Điện thoại không còn nhận layout PC; tự nhận bản mới và hiện số bản

**User báo:** mở lại trên điện thoại thì ra layout PC, và số phiên bản vẫn 0.1.0. **IMPLEMENTED_CANDIDATE — chưa xem trên điện thoại thật.**
- Layout PC: trang bị thu nhỏ còn 75% nên trình duyệt báo 1085x573 thay vì 814x430, trong khi giao diện nhận điện thoại theo chiều cao tối đa 560. Nay còn nhận theo cỡ thật của màn hình (cạnh ngắn tới 500), nên thu phóng không làm mất bố cục điện thoại. Chưa rõ vì sao trang bị thu nhỏ.
- Bản cũ: GitHub Pages cho trình duyệt giữ tệp tới 10 phút. Nay mỗi bản dựng có một mã riêng gắn sau địa chỉ mọi tệp mã, kiểu dáng và dữ liệu, nên một trang không trộn hai bản. Khi mở trang mà đã có bản mới, trang tự tải lại một lần; đang trong phòng thì không tự tải lại giữa chừng.
- Số phiên bản hiện thêm số lần phát trang của GitHub, ví dụ v0.1.0.8. Số này tự tăng sau mỗi lần đẩy; bản chạy trên máy không có số cuối. Phiên bản luật game vẫn là 0.1.0.
- **Kiểm chứng:** 382/382 phép thử; ba bài thử trình duyệt; phát bản mới khi trình duyệt còn giữ bản cũ thì trang chuyển hẳn sang bản mới; chơi thử ở cỡ máy của user khi thu nhỏ 75%; 295 tệp phát hành.

## 26/12/2026 — Thông báo kết nối nằm trong cột phải trên điện thoại ngang

**User báo:** trên điện thoại ngang, thông báo mất kết nối bị đầu cột phải che. **IMPLEMENTED_CANDIDATE — chưa xem trên điện thoại thật.**
- Nguyên nhân: thông báo nằm trên đầu trang theo cả bề ngang, còn đầu cột phải đặt đè lên góc đó; thông báo cũng đẩy bản đồ xuống khỏi màn hình.
- Nay ở điện thoại ngang, thông báo và nút "Nhận quyền chủ phòng" nằm trong cột phải, giữa đầu trang và khung hướng dẫn. Bản đồ giữ nguyên chỗ và chiều cao; khung hướng dẫn và danh sách phe lùi xuống đúng bằng chiều cao thông báo. Điện thoại dọc, máy tính bảng và PC giữ thanh ngang như cũ, nhưng bản đồ tính lại chiều cao khi thanh hiện hoặc mất.
- Câu báo đỏ "Chưa thực hiện được. Hãy thử lại." trước bị cắt giữa chừng, nay hiện đủ ở mọi cỡ.
- **Kiểm chứng:** 383/383 phép thử; ba bài thử trình duyệt; đóng hẳn trang chủ phòng trong ván thật rồi đo ở 10 cỡ màn hình: thông báo không đè lên đầu trang, hướng dẫn, bản đồ hay danh sách; bấm được nút nhận quyền và thông báo biến mất sau đó.

## 26/12/2026 — Chạm đúp không phóng to trang

**User yêu cầu:** chạm đúp không được làm phóng to trang web. **IMPLEMENTED_CANDIDATE — chưa thử trên iPhone thật.**
- Toàn trang, không chỉ bản đồ, nay tắt phóng to khi chạm đúp (`touch-action: manipulation`), và chặn thêm sự kiện nhấn đúp vì Safari có thể vẫn phóng to. Chụm hai ngón vẫn được phép phóng to; không khóa thu phóng trong thẻ viewport.
- Chạm đúp trên ô vẫn ping như cũ.
- **Kiểm chứng:** 384/384 phép thử; ba bài thử trình duyệt; chạm đúp giả lập trong ván thật: ping hiện ở cả hai người chơi, sự kiện nhấn đúp đã bị chặn ở ô bản đồ và khung hướng dẫn. Chrome trên máy tính không phóng to khi chạm đúp kể cả khi bỏ phần sửa, nên hành vi trên Safari: NOT_RUN.

## 26/12/2026 — Vật phẩm 2 hàng, linh trùng to, viền màu phe

**User yêu cầu:** ở máy tính bảng, PC và điện thoại dọc, vật phẩm hiện 2 hàng (4 vật phẩm cơ bản là 4 hình vuông), linh trùng to bằng 2 hàng; vật phẩm dùng được, kể cả linh trùng, có viền khá dày màu phe. **USER_APPROVED (user: "duyệt và đẩy", 26/12/2026).**
- Cụm vật phẩm nằm bên phải thẻ phe, cao bằng hàng chỉ số cộng hàng Thủ vệ. Linh trùng là hình vuông lớn cạnh 4 vật phẩm; chế độ không có linh trùng chỉ có 4 ô.
- Viền dùng màu phe của thẻ (người đang có vật phẩm), không phải màu phe gốc của vật phẩm. Vật phẩm chưa có vẫn xám, không viền. "Dùng được" theo dữ liệu hiện có: phe đang có vật phẩm đó.
- Điện thoại ngang giữ một hàng như cũ, có thêm viền màu phe mảnh hơn (2px so với 3px).
- Trên thẻ hẹp có linh trùng, hàng chỉ số có thể xuống dòng (điện thoại dưới 390px, hoặc khi chỉ số được tô nền cảnh báo), thẻ cao thêm khoảng 15px.
- **Kiểm chứng:** 385/385 phép thử; ba bài thử trình duyệt; đo thẻ 4 người ở nhiều cỡ PC, máy tính bảng, điện thoại; chơi thử hai ván 2 người: không chồng, không tràn. Ảnh minh họa có bật thử một số vật phẩm để xem viền.

## 26/12/2026 — Câu giới thiệu trong hộp chào mừng

**User yêu cầu:** phần chào mừng có câu giới thiệu người chơi là các thủ vệ của rừng xanh, đánh đuổi quân đoàn robot xâm lược. **USER_APPROVED (user: "đẩy", 26/12/2026).**
- Câu đầu hộp chào mừng: "Trong trò chơi này, chúng ta là những Thủ vệ của rừng xanh, cùng nhau đánh đuổi quân đoàn người máy xâm lược." Dùng "người máy" thay "robot" cho khớp các câu còn lại trong hộp. Chữ đậm, màu xanh; các câu cũ giữ nguyên.
- **Kiểm chứng:** 385/385 phép thử; ba bài thử trình duyệt; đo hộp ở 6 cỡ màn hình (1440x900, 1024x768, 390x740, 375x667, 814x360, 667x335): không tràn ngang; màn hình thấp cuộn dọc như trước. Điện thoại thật: NOT_RUN.

## 27/12/2026 — Giới hạn cho phép, bỏ qua Linh trùng, tab Ván đấu, điểm mạnh phe

**User yêu cầu:** bỏ cách nói "kho Máy"; nút bỏ qua Linh trùng (quay lại được) và tự vào lượt; tab Ván đấu; ghi điểm mạnh cạnh tên phe; ô nhiễm từ 25/30, cơ giáp từ 19/20, tường từ 31/34 báo nền đỏ chữ trắng và giải thích trong modal. **USER_APPROVED (user: "Duyệt và đẩy", 27/12/2026).**
- **Giới hạn cho phép:** bộ đếm là "Số đang có / giới hạn". Khi thua, game báo rõ, ví dụ "Đã vượt quá giới hạn ô nhiễm cho phép: 31/30." (thông báo, màn kết thúc, lịch sử). Khái niệm "Thiếu kho" thành "Vượt giới hạn cho phép"; các khái niệm và lá bài liên quan đổi theo. Luật không đổi: 20 cơ giáp, 34 tường, 30 ô nhiễm, 3 nhà máy; chạm giới hạn chưa thua.
- **Cảnh báo:** bộ đếm nguy hiểm có nền đỏ chữ trắng, trên bàn và trong modal. Báo từ lúc chỉ thêm một lá là thua: ô nhiễm 25/30 (một lá thêm 6), cơ giáp 19/20 (thêm 2), tường 31/34 (thêm 4), nhà máy 3/3. Lá khó còn thêm 3 ô nhiễm hoặc 1 cơ giáp nên có thể thua sớm hơn mốc này; modal có ghi. Dấu Thủ vệ đã ngã xuống dùng cùng kiểu.
- **Linh trùng:** ở pha lật, ai còn Linh trùng dùng được thì dùng hoặc bấm "Bỏ qua"; bỏ qua vẫn giữ Linh trùng cho lượt của mình, quay lại được. Ngoại lệ theo quy ước có sẵn: nếu lần bỏ qua cuối mở lượt có kỹ năng Đọc thẻ đục lỗ, lá Máy kế tiếp đã lộ nên không quay lại được. Cả nhóm quyết định xong thì lượt đầu tự bắt đầu; bỏ nút "Bắt đầu lượt" của người đi đầu (thay quy ước 26/12). Ván lưu cũ vẫn mở được.
- **Tab Ván đấu:** hai pha của một vòng, bốn hình "Ví dụ" ghép từ icon và lá bài có sẵn, khái niệm gạch dưới mở modal và quay lại được. Câu về Linh trùng chỉ có trong phòng Critter Moon.
- **Điểm mạnh (suy ra từ vật phẩm và kỹ năng của phe):** The Order đi xa, gom ủng hộ nhanh; The Sect diệt cơ giáp, phá tường; The Council thêm hành động, nhiều vật phẩm; The Coven hồi phục, dọn ô nhiễm.
- **Hình:** 9 hình Khái quát có chữ "kho" đã được user duyệt bản mới và nối vào game (26, 28, 35, 41, 42, 50, 53, 54, 55).
- **Kiểm chứng:** 392/392 phép thử; ba bài thử trình duyệt đạt; đo tab Ván đấu, màn chọn phe và bộ đếm nền đỏ (đặt giả 25/30) ở 1440x900, 1024x768, 390x740, 814x360: không tràn ngang; chơi thử 2 người Critter Moon tới lúc cả hai bấm Bỏ qua: lượt đầu tự bắt đầu, còn quay lại được. Điện thoại thật: NOT_RUN.

### 27/12/2026 — Chơi một mình (Solo)

Trạng thái: chờ user xem bản chạy.
- **Luật:** theo Rulebook 2nd Edition: hai phe, một Tay bài chung, rút 3 lá theo tỉ lệ chọn trước khi xem, mỗi lượt một lá của phe bất kỳ rồi một lá Máy.
- **Một ghế, hai phe:** `solo-release.js` bọc engine nhiều người; mỗi "vòng" trong engine là một lượt. Giao diện luôn nói "lượt" và "phe".
- **Phe vào Lõi:** lá trên tay nằm dưới lá đang hoạt động; kỹ năng duy trì của phe đó còn tới hết ván.
- **Quy ước tạm:** trong Solo có Critter Moon, mỗi phe giữ Linh trùng riêng và chỉ dùng khi phe đó hành động hoặc đang xử lý kỹ năng khi lật.
- **Không cần kết nối:** phòng một người không mở relay; ván lưu trong trình duyệt.

## 27/12/2026 — Giữ ảnh trên máy, tải khi cần, ảnh giới thiệu game

**USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.**
- Ảnh có mã nội dung trong địa chỉ và được `sw.js` giữ lại; mã và dữ liệu không giữ, tránh trộn hai bản.
- Hình lá bài trong hộp dài chỉ tải khi cuộn tới. Trang game chỉ tải hình lớn đang xem.
- Ảnh giới thiệu là ảnh chụp từ ván thật, không vẽ mới: DOTW 6 hình, Mạch Nước 4 hình.

## 27/12/2026 — Xóa ván và phòng gần đây

**USER_REQUEST / IMPLEMENTED_CANDIDATE.** Danh sách giữ 20 mục mới nhất, không tự hết hạn. Nút "Xóa" có hỏi lại: ván Solo và phòng mình làm chủ thì xóa hẳn dữ liệu, đóng phòng với mọi người; phòng mình là khách thì chỉ bỏ khỏi danh sách và mất chỗ ngồi. Phòng đã có người khác làm chủ thì ván của họ vẫn chạy. Mất mạng thì phòng mình làm chủ chưa xóa được, dòng đó còn nguyên.

## 27/12/2026 — Chuỗi di chuyển

**USER_REQUEST / IMPLEMENTED_CANDIDATE.** Chọn Di chuyển một lần rồi đi từng ô, mỗi ô vẫn là một hành động riêng: 1 điểm hành động, xúc xắc, vật phẩm và một dòng lịch sử như trước. "Kết thúc chuỗi di chuyển", chọn hành động khác hoặc hết điểm hành động thì dừng. Quay lại được từng bước, cả sau khi kết thúc. Không đổi luật, engine hay giao thức; chuỗi chỉ nằm ở màn hình của người đang chơi. Bản đồ (vật phẩm) không nối thành chuỗi.

## 27/12/2026 — Hướng dẫn ở đầu cột phải, giải thích địa hình

**USER_DECISION (đồng ý A) / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.**
- **Thay chỉ dẫn 24/12** (không để hướng dẫn cùng cột danh sách phe) và khung ngang 25/12: PC và máy tính bảng ngang có hướng dẫn ở đầu cột phải, "Lịch sử" lên thanh trên cùng. Điện thoại dọc và máy tính bảng dọc có thanh dính đáy. Điện thoại ngang giữ nguyên bố cục.
- **Ít chữ hơn:** câu luật của hành động nằm sau tên hành động gạch chân; nguy cơ vẫn hiện ngay. Chỉ một nút tô đậm: nút chốt, Kết thúc chuỗi di chuyển, hoặc Kết thúc hành động khi hết điểm.
- **Địa hình (user, 28/12/2026):** giải thích nằm trong khái niệm "Địa hình và địa hình phe", không nằm trong tab Ván đấu. Khái niệm này có bản Khái quát (3 bước) và Chi tiết (5 bước), mỗi bước một hình ghép từ asset của game, thay cho ảnh Khái quát số 07. Mọi chữ "địa hình" trong hướng dẫn, luật và lá bài đều mở khái niệm này. Tab Giao diện chỉ rõ bốn loại ô. Khi chọn Di chuyển, khung hướng dẫn nêu địa hình mà Thủ vệ đang hoạt động đi được xa. Vẫn dùng một từ "địa hình" cho ô, phe và lá.
- **Ô báo màu (user, 28/12/2026):** mọi ô báo đỏ, cam, xanh có nền nhạt, viền đậm, chữ đậm, bao cả biểu tượng; không còn miếng trắng dưới biểu tượng. Thay quyết định "nền đỏ chữ trắng" trước đó; ngưỡng báo giữ nguyên. Điểm hành động bằng 0 trên thẻ phe cũng là ô đỏ.
- **Màn chọn phe (user, 28/12/2026):** thanh ghi lựa chọn và nút chốt luôn dính ở đáy màn hình; thông báo lỗi của lựa chọn nằm trong thanh này.
- **Thẻ phe (user yêu cầu cùng ngày):** bốn bộ đếm thành hai dòng ngang hai dòng vật phẩm: sinh lực và đục lỗ, rồi ủng hộ và trại. Thủ vệ đang hoạt động nằm trọn một dòng bên dưới. Điện thoại ngang vẫn mỗi phe một dải, chỉ đổi thứ tự số.

## 01/01/2027 — Bố cục một màn hình

User duyệt ("chốt hết, đưa vào game"): có thanh dưới trên máy tính (thay quyết định 24/12 "không có thanh dưới"); ô nhiễm là bùn kèm số, cơ giáp không có thẻ đỏ; công trình ở bên phải ô; thang độc tố ở danh sách trái; lò nung R2. Điện thoại xoay ngang và màn chọn phe giữ bố cục cũ. Giao diện chỉ hiện và chuyển lựa chọn; hành động nào được phép vẫn do máy chủ của ván quyết định.

Xem trước lá Máy và tầm đi của Thủ vệ do máy chủ của ván tính (`extra.machineForecast`, `extra.dotwCardReach`), dùng chung hàm với lúc xử lý thật. Dữ liệu chỉ nói từng loại lá làm gì với bàn hiện tại, không cho biết lá nào sắp rút.

Xem trước nằm ở thanh Máy, theo từng lá bài của phòng. Bấm các chỉ số Máy chỉ mở bảng Giới hạn cho phép.

Màn hình dọc mở danh sách thẻ phe bằng ngăn ở cạnh phải bàn; không có nút Chỉ số riêng, bấm vào chính các số để xem giải thích. Mỗi thay đổi chỉ số hiện thành số bay lên tại Thủ lĩnh hoặc tại ô.

**Âm thanh (01/01/2027, user duyệt):** Lấy cả 20 tiếng, nhạc nền đổi theo mức nguy hiểm, mặc định bật cả hai. Âm thanh tạo bằng Web Audio trong mã, không có tệp âm thanh hay nguồn ngoài. Mức nguy hiểm chỉ đọc thông tin công khai: 2 khi một lá Máy còn lại có thể làm cả nhóm thua, 1 khi cơ giáp, tường hoặc ô nhiễm đạt 80% giới hạn, nhà máy 60%, Thủ vệ ngã 50%, còn lại là 0. Âm lượng và trạng thái tắt lưu trong trình duyệt của từng người.
