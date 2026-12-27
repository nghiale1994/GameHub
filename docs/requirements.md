> **27/12/2026:** Chơi một mình (Solo) đã có trong mã, dùng chung engine với Multiplayer và chạy không cần relay; các câu "hoãn Solo" bên dưới là lịch sử.

> **25/12/2026 — GameHub 0.27.0:** DOTW company design ownership confirmed by user; registered local Multiplayer 0.1.0 (2–4 seats) is the P2 Alpha candidate. Actual board/roster/actions/items/Machine/Factory/terminal wired. Solo, durable persistence/host migration and publication remain deferred. Physical device/browser acceptance and start-to-win human playtest are not yet verified; see [P2 candidate](dotw-multiplayer-alpha.md).
# Phạm vi hiện hành

> **Ưu tiên hiện tại (24/12/2026):** DOTW là game chính người dùng muốn phát triển; Mạch Nước chỉ là game tham chiếu kỹ thuật đã hoàn thành, không thay thế DOTW. Tiếp tục Multiplayer trước, từ phòng đến kết thúc ván, hoãn solo/checkpoint/history nâng cao. Không triển khai công khai theo yêu cầu mới; giữ khả năng host tĩnh. Các luật/nội dung/asset DOTW được triển khai phải là phần thiết kế nguyên bản của người dùng, không tái tạo trò chơi thương mại có sẵn.


## GameHub foundation (P00)

- Trang danh sách game và trang chi tiết chung hoạt động trên đường dẫn gốc hoặc project path của GitHub Pages. DOTW chỉ là metadata; thêm game mới không sửa shell/router.
- Catalog chỉ thông tin hiển thị/mode; runtime từng game và version đăng ký riêng. Chỉ tải game sau khi xác thực join thành công, không khi duyệt catalog/chi tiết, mở invite, đang chờ join hoặc bị từ chối. Chỉ tải release được room service xác nhận; không preload game khác.
- Hiển thị trạng thái thật: local có phòng chờ Multiplayer nhưng không có gameplay; GitHub Pages tĩnh không mở tạo phòng nếu chưa có API.
- Thiết kế mobile/desktop có liên kết rõ và nội dung đọc được. Source, tests, docs chuẩn tách khỏi build.
- Chỉ publish artifact đã được xét quyền. Không đưa tài liệu/asset review hoặc dữ liệu nội bộ công khai. Chuẩn bị cho GitHub Pages, chưa cần triển khai từ xa trước P0 theo user xác nhận.

## Kế hoạch gameplay

P0 chốt hợp đồng engine, room/protocol, quyền xem và chính sách luật còn mở. P1 thử một chuỗi lượt thật Multiplayer. P2 là Multiplayer Alpha chơi trọn ván, kiểm thử số người 2–4 theo từng cấu hình. P3 Solo; P4 Beta; P5 phát hành; P6 tính năng nâng cao.

Các quy tắc thiết kế đã được xác nhận cần giữ: cùng Rule Engine; lượt/phase/choice rõ, ngẫu nhiên đã xảy ra được giữ khi hoàn tác, khóa hoàn tác khi bước Máy bắt đầu hoặc chốt ô xây theo luật, animation mọi hiệu ứng tự động, lịch sử xem-only phân biệt undo, private/public projection, kiểm tra hồi quy G01–G13 khi thay đổi. Đây là baseline yêu cầu phát triển, không phải đặc tả đầy đủ luật hay gameplay đã thực hiện. Chi tiết canonical cần hoàn thiện và duyệt ở P0.

## 0.3.0 — Local lobby reference

Tạo theo game/mode, đúng 2–4 ghế, host chọn tường minh 0–7 lá Máy khó. Room option schema từ server, không mã hóa DOTW vào shell. Link mời ở fragment; seat token tách riêng, chỉ lưu trong cùng tab. API kiểm quyền, không nhận game version từ link, không công khai token trong snapshot. Chỉ chủ phòng được yêu cầu bắt đầu, đủ ghế là điều kiện cần; hiện không bao giờ bắt đầu vì chưa có gameplay. Thành viên rời phòng giải phóng ghế; host đóng phòng thử nghiệm rõ ràng, không tự chuyển chủ. Không gọi số ghế đã giữ là người đang online. Hệ thống production (identity, persistence, migration, TTL, HTTPS/WSS, game state/projection và idempotency) chưa chốt.

## 0.4.0 — P0 engine reference

Lõi giao dịch độc lập, JSON state/command, authorize theo controller từ authority, revision monotonic, idempotent retry trong RAM, validate before commit, event/projection đúng quyền, undo bảo toàn RNG/event đã phát và lock barrier. Đây là primitive thử nghiệm; các policy identity/randomness/choice, luật riêng, save/load, durable receipt, recovery, multiplayer game và animation thực chưa hoàn thiện. Không phát hành test fixture. Xem [engine contract](engine-contract.md).

## 0.5.0 — integration lab

Kịch bản thử nghiệm nguyên bản hai ghế, host start khi đủ ghế, đồng bộ state, public history, undo/RNG và turn lock; win/loss, refresh/rejoin cùng ghế. Test-only server riêng, không sản phẩm DOTW và không public artifact. Không coi fixture là luật đã duyệt, không ghi lại các review cũ. Tiêu chí cho game thật vẫn cần nguyên bản/được phép + P0/G01–G13 và Multiplayer Alpha hoàn chỉnh.

## 0.6.0 — adapter flow primitives

Lựa chọn kín phải đúng quyền, có status công khai và chỉ reveal tại boundary đã định. Xử lý theo order hiện hành, không chạy lại người đã hoàn thành; stack lựa chọn parent/child chỉ cho owner của top frame. UI tự động hiển thị event theo nhịp. Đã kiểm cơ chế tổng hợp trong lab, luật chi tiết của DOTW chưa triển khai. [Game-flow contract](game-flow-contract.md).

## 0.7.0 — playable original alternative

Thực hiện flow end-to-end Mạch Nước độc lập, 2–4 local MP, room/setup/action/bão/turn/terminal, undo/RNG và guidance, no checkpoint/history modal. Không tái tạo nội dung trò chơi thương mại Defenders of the Wild; adapter game DOTW chưa triển khai, cần phần thiết kế nguyên bản do user sở hữu. Test HTTP và DOM harness; kiểm browser thật bị block do telemetry.


## 0.8.0 — Rule Engine data-driven (generic)

Đã compile content/program registry, authority adapter, AP/item/resource delta, vùng bài, phase cycle, choice continuation, RNG/undo/lock và terminal. Không thêm game mẫu, không thay nội dung UI/game. Chi tiết [rule engine](rule-engine.md). Mục tiêu kế: domain data/adapter nguyên bản DOTW rồi nối UI project; không public.


## 0.9.0 — Board domain và action targeting

Tách topology/terrain/layer, quản lý piece/counter, weighted movement, target query, AP theo đích, guidance metadata, undo và HTTP integration. Không coi đây là bộ luật DOTW đã hoàn thành. Xem [board engine](board-engine.md).


## 0.10.0 - Effect/runtime contract
One sealed selection command for multiple UI entry points; ordered trigger status, live waiting-job order; explicit event visibility; reversible actions dispatch immediately, explicit lock can be staged; automatic effect events queued with duration, no input until current authority revision is displayed. Shared runtime support is implemented; actual game view/content and DOTW terminal gameplay still required. No checkpoint, advanced history or solo in this milestone. [Contract](effect-engine.md).


## 0.11.0 - Public faction choice (user-confirmed)
Faction/organizer choices are visible to all room participants before setup finalization; do not use sealed selection for this phase. Exclusive faction group, revisions/clear until host locks when all selected. The card choice phase remains sealed. [Implementation and gate](public-setup-and-game-view.md).


## 0.12.0
Setup must validate profile/group, placement, zone conservation, initial balances and configured order before publishing a world. Finalizing public selection and initializing setup are atomic; board/placement and card setup events are redacted and queued. Use version-pinned approved assets, never historical review paths; board display geometry must not infer rules. [Implementation](setup-and-approved-renderer.md). Domain content and final playable DOTW release remain incomplete.

## Presentation timing refinement (0.12.1)

- Trong lúc hàng đợi hiệu ứng hiển thị còn chạy, không hiện tay bài/nút hành động/lựa chọn chờ sẵn từ trạng thái authority tương lai. Bàn cờ, chi tiết roster và trạng thái hiệu ứng bám display projection; lệnh vẫn bị khóa. Mục chọn phe công khai là ngoại lệ đã chốt: thông tin phân phe hiện hành luôn công khai. Modal bài đóng và bỏ nội dung cũ khi bắt đầu xử lý; hiện lại khi đã đồng bộ. Kết quả cuối ván chỉ xuất hiện sau hiệu ứng cuối. Khi kết nối lại, hiển thị projection hiện tại thay vì phát lại lịch sử.
- Yêu cầu này áp dụng cho trình bày engine chung, không thêm luật gameplay hoặc quyền xem bài của đối thủ.

## DOTW view binding 0.12.2

Development view binds approved asset IDs to viewer-safe board and explicit event data. Unknown terrain is rejected. Full DOTW authority and playable release remain pending.

## 0.13.0 developer view and edge markers

- Compact board and HUD use explicit viewer-safe state, equal hex geometry, icon/count, side markers at shared edges, and a clear active/finished status. Group icons reflect explicit all-player scope. Render failures clear stale commands. No artwork changes.
- Generic edge-marker engine validates topology references and slot uniqueness and supports hidden/owner/public redacted changes. Movement and edge rules must be configured by original user-designed domain programs. G11/G12 visual verification and actual DOTW match remain pending.

## 0.14.0 - versioned assembly gate
The shared assembly is the canonical authority integration path for the next game release. Test every new game-specific definition or change against public selection, private cards, legal actions and quotes, random-sample preservation, choices, phase locks, presentation and terminal conditions (G01-G13). Actual DOTW gameplay remains unverified: [release gate](game-assembly.md).

## Extensible effects gate (0.15.0)
Every new effect must identify source lifetime, scope, timing, stacking/layer/priority, choice ownership, randomness and undo, visibility, animation and terminal behavior. Preserve shared resolver for quotes and execution; add interaction regression tests. [Checklist](extensible-rules.md).

## 0.16.0 - DOTW digital orchestration

Public faction setup stays separate from private selected cards. One selection action supports guide and hand modal, reveal together, process skills in current turn order and update remaining-job order, show per-seat waiting/processing/done, queue visible automatic events and lock undo before automatic effects and transition to next actor. Actual card/skill/machine/terminal definitions and playable release remain open. [Contract and change gate](dotw-digital-flow.md).

## 0.17.0 - committed order and automatic card selection

Fix the candidate set at sequence entry, stage any remaining tile in map or guide, commit once without undo, finish its child program including choices and visible events before offering the next; auto if a single tile remains. Explicit order warning. Random hand transfer is chosen by authority, no player choice of the card; process event precedes redacted move, fixed singleton consumes no sample, action quote before click. Preserve independent nested-choice undo policy. [Contract](dotw-ordered-choices.md).

## 0.18.0 - mandatory ongoing source lifecycle
Ongoing skills activate from revealed, still-live sources before each ordered reveal job. Scope owner/all and source zone/round expiration explicit; no player toggle. Same authority-derived source set in legal quote and effect; mandatory triggered child programs allow real target choices without opt-out. UI displays viewer-safe source events and group icon only for all scope. Other lifetimes and actual card content remain explicit authored domain work. [Contract](dotw-passive-sources.md).

## 0.19.0 - participant and terminal lifecycle

Retain public seat/faction assignment but exclude retired participants from future sealed choice, waiting reveal processing and scheduled turns. Retired active actor may finish outgoing automatic phase, cannot perform ordinary actions, and can undo retirement before a locked boundary if allowed by the action. Ongoing source duration is not shortened merely by retirement. Every terminal mutation interrupts all remaining program/choice/trigger work; explicit domain outcome required when no eligible participants remain. Use timed neutral roster status, not an inferred goal. [Contract](participant-lifecycle.md).

## 0.20.0 - declarative action quote and resource refresh
Show legal per-target or targetless AP/item costs, random requirement and correct undo warning from one pre-payment authority snapshot. Bind named private facts to the action continuation; prevent accidental repricing after debit. Mandatory ongoing modifiers participate through existing query sources. Explicit bounded resource-set handles authored refill/grant with atomic validation and visible change events. No implicit item behavior or auto refresh. [Contract](action-quotes.md).

## 0.21.0 - authored automatic resolution
Independent shared decks have explicit source/active/discard zones, card catalog trigger, and empty/refill policy; no hidden deck order disclosure, nested choices/order continue on one interpreter. Terminal conditions checked at explicit intermediate mutation boundaries (including payment), with authored outcome priority. Immediate terminal stop cancels remaining effects, draws, discard, grants and turn transfer; active card stays visible. Timed draw/reveal/refill/discard presentation in guide, no future controls. [Contract](automatic-decks.md).

## 0.22.0 - DOTW multiplayer domain composition
Catalog binding is the source for owned-hand selection, public card label and ordered reveal abilities; no manually duplicated per-actor reveal switch. Optional declared empty-hand fallback with safe timed refill/draw, no deck peek when hand nonempty, no invented exhaustion rule. Room release factory requires exact member count/range, version, explicit difficulty and matching authored machine deck count. No registration or complete actual gameplay claim until original independent authored content and end-to-end release gate pass. [Contract](dotw-multiplayer-domain.md).

## 0.23.0 - interactive setup
Support an opt-in public unanimous first-player selection (no implicit host or random choice), mutable until host finalizes, reset on faction changes; preserve stable seat assignment. Opt-in authored reserved-piece placement on map, check capacity and feasible completion, prompt/commit by the correct owner, no sealed card selection until all placements complete. Actual placement/first-player rule approval and content remain open; no assumed physical rules. [Contract](dotw-interactive-setup.md).

## 0.24.0 - roster content integration
Use one original versioned catalog for factions/leaders/defenders; derive exact starting recipe from faction base plus selected leader additions, no manually duplicated profile deck counts. Public setup preview uses descriptions/art/definition counts only; actual hand remains private. Optional explicitly triggered setup abilities for selected actor only; reject other unbound leader/faction timing. Actual independent roster definitions and specific card effects remain open. [Contract](dotw-roster-catalog.md).

## Rule provenance clarification (2026-12-25)

The user clarified that DOTW combines the PDF baseline with their digital rules. Treat the PDF as the reference baseline for understanding the design and the explicitly approved digital amendments as the authoritative interaction/timing decisions where they differ. Retain the distinction between physical-reference facts, user-authored digital changes and implementation choices; do not replace unrelated approved behavior, re-use abandoned review artifacts or silently guess missing definitions. This clarification does not turn the commercial reference roster or illustrations into independent authored product content. Integrate the user's original domain definitions and digital decisions in the existing DOTW project rather than reproducing the commercial game or switching to another project. Record the source and regression tests for future changes.

## 0.25.0 — original executable roster
Use the existing DOTW game ID and multiplayer authority. Independent original roster v1 provides 4 factions, 8 leaders, 36 executable defender definitions, six cards per leader and starting hand size three, including setup, reveal, resource choices, teammate aid, trade, live initiative, conditional and mandatory automatic passive effects. These content and balance choices are provisional and independently authored, not a reproduction of the reference PDF catalog. Keep private hand/hidden order, public selection, original digital turn/undo locks, count-only animated refills/draws and non-recycling fallen zone. Do not register playable DOTW until the real board/actions/machine/terminal domain and G01–G13 release tests pass. [Content](dotw-original-roster.md).

## 0.26.0 — company DOTW roster
Use company-owned PDF baseline and supplied working data with approved digital overrides. Exact stable card IDs, faction/leader recipes, AP, habitat provenance and skills come from supplied records. Preserve 72 definitions; 36 synthetic records are test-only, never the product selection. Use live ordered reveal, binary items, random hand casualties, sealed hands, no automatic round draw, no artificial round limit, mandatory ongoing effects, actual before-action Reader peek and after-build card hooks, fixed/roll logic per existing digital rules. Complete real board, machine, terminal and runtime gates remain open. [Actual roster](dotw-company-roster.md).

## DOTW starting camp flow (user confirmed 2026-12-25)
All selected players may choose an eligible initial camp tile concurrently. No placement order. Each confirms explicitly; public progress shows each player waiting/confirmed. Paired camp and organizer commit atomically, local drafts stay private. Only after all confirm, select the first player by consensus and open initial private defender selection. Preserve approved placement rules and shared room protocol.

## Per-flow UI acceptance (mandatory)

Apply UI flow acceptance protocol (tài liệu nội bộ) before and after any new/changed UI flow. Requires scope/state matrix, approved-version and exact master/pack/render asset mapping, ASCII for new/unclear decisions before implementation, product code, relevant regression and actual visual/browser QA, explicit acceptance or deferral. This applies to new content as well; no historical review build imports.

### 2026-12-25 UI-03 user QA correction

- Fix named areas and actual DOM order; HP display uses existing `damage` as `4-damage` with LOCKED `hud-hp`, not damage 0/3; pale terrain on render layer only, distinct target/ineligible states. Setup deck modal has two tabs: Khái quát 3 core/3 leader skills; Chi tiết 6 core/6 leader cards. All existing visible card consumers must use correct artwork in their flow.
- 72 exact current portrait masters from P3 mapping integrated into separate review pack, with current P3 text and structured AP/faction/habitat/ability rendered in HTML. Do not designate candidate images LOCKED or import historical face PNGs with stale wording. Shared 63 LOCKED pack unchanged. Lazy load displayed portraits only. Keep room/game rules, initial camps consensus unchanged.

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
