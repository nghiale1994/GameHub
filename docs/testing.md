## 0.27.0 — DOTW actual local Multiplayer Alpha candidate (2026-12-25)

### UI-02 setup candidate (unreleased, 2026-12-25)

- Targeted `node --test --test-name-pattern='DOTW UI-02 setup' tests/dotw-view-bindings.test.mjs`: PASS 1/1, actual two-seat DOTW engine + DOM harness (draft, explicit claim, exclusivity conflict, vote consensus, host finalize, actual 37-cell handoff, top-right modal header). No gameplay change; event batch omitted in this targeted UI test.
- `npm test` rebuilt all 85 allowlisted files and initial tests passed; final suite receipt blocked by unexpected external telemetry connection, so full regression result NOT VERIFIED for this change. Real browser opened isolated localhost lobby and created a room; second player join was blocked by the same review. Browser setup screen/viewport validation NOT RUN. Do not mark UI acceptance complete. Existing GameHub lobby and protocol unchanged; no asset modifications, no public deployment.

Final full regression 270/270 PASS (after final Surveillance choice undo-scope and catalog text adjustment), plus one separately added two-factory batch scenario PASS; 271 distinct tests verified. 85 allowlisted output files. Actual production seed vectors: 2 seats/7 hard seed 1, 3 seats/3 hard seed 3, 4 seats/0 hard seed 5. Additional read-only smoke runs: 2/0 seed 2, 4/7 seed 4. All reached correct supply-shortage terminal via legal setup/card/choice/turn commands. All four Factory card types observed across cases, nested Difficult Reboot exercised. 7-card and 12-card conservation, all 37 tiles, one Furnace, walls/mechs/pollution/camp/factory supply and private hand verified per committed revision. D03 9 independent geometry reroute/collision vectors, 6 gate rotations/directions, 222 rays, all 8 difficulty counts exact. Real product HTTP registration, join, setup, duplicate receipt, private selection, same-seat token reconnect, shared board and exact browser asset endpoint; DOM harness uses actual release UI.

| Gate | Status at candidate |
|---|---|
| G01 | MP 2–4 full setup/turn/loss PASS; Solo deferred |
| G02/G03/G04 | Existing full catalog/hidden selection/live reorder/passive tests PASS; production private hands and card library DOM PASS |
| G05/G06/G07 | Actual base actions/items and sticky random undo tests PASS; entry lock and terminal tests PASS; broader integrated actions-to-win NOT_RUN |
| G08/G09 | Typed immutable ordered choices, actual construction and all four Factory types, nested Reboot, geometry vectors PASS; two-factory #8 then #3, Furnace returns #8 and invalid order choice pre-reveal rejection PASS (added targeted test); all nested terminal variants still need targeted fixtures |
| G10 | Event reducer, history and presentation duration tests PASS; real player animation timing NOT_RUN |
| G11 | Actual release DOM 37 hex and library/roster navigation PASS; real browser and physical viewport NOT_RUN |
| G12 | 63 locked original asset hashes PASS; candidate card images and CL-01 integration/final terminology review pending |
| G13 | Real production terminal losses, near-win test fixture, authenticated HTTP duplicate/reconnect, conservation PASS; complete winning playthrough from initial setup and durable crash/restart/migration NOT_RUN |

No public deploy; not final P2 acceptance. Dist rebuilt from source, no direct edits.
## 0.26.0 - actual company roster and skill gate (2026-12-25)

Full npm test: 240/240 PASS, exit 0. Scope: actual roster provenance and 72/36/27 counts; public four-faction selection and derived 12-card decks, private three-card hands, no automatic draw; all 18 reveal and nine ongoing skills exercised, including scoped board fixture targets, live Comrade order, camp trigger, combat query helpers, Reader test deck, automatic lock, sticky random burial and terminal habitat checks. No artificial round cap. Retained previous generic and fixture tests; synthetic roster is regression-only. G01-G13 are not full DOTW release evidence: production map/base actions/combat/machine/terminal and linked real DOTW room-to-end match remain OPEN. Actual browser/physical phone QA NOT_RUN. Existing approved development art and release allowlist unchanged.

# Kiểm thử sản phẩm

Chạy `npm test` (Node 24). Kiểm allowlist/manifest/hash, metadata extensibility/schema, link/route dưới project base path, 404 ngoài scope, loader join pending/rejected/cancelled, exact release version, đường dẫn allowlist. Test gameplay chưa có; không đánh dấu PASS đối với G01–G13 phần luật.

Chạy `npm run test:browser` để smoke test Chromium thật (cần Edge hoặc Chrome, hoặc cấu hình `DOTW_BROWSER`). Kiểm viewport desktop/mobile mô phỏng, catalog/chi tiết, phòng chưa mở, unknown route, network trace không tải runtime/manifest. Sau đó server test-only trả metadata game thứ hai và module fixture qua HTTP; join adapter mô phỏng xác nhận, browser dùng dynamic import thật và chỉ tải game được xác nhận. Không phát hành fixture hoặc gọi đó là phòng thật. Không đồng nghĩa đã kiểm trên điện thoại vật lý.

## Kết quả GameHub 0.2.0 — 24/12/2026 (local)

| Kiểm tra | Kết quả |
|---|---|
| `npm test` / 7 ca | PASS — artifact, metadata, route, loader, paths |
| `npm run test:browser` / Chromium 1280×800 và 390×844 | PASS — trình duyệt thật ở viewport mô phỏng, không phải điện thoại vật lý |
| Browser network trace không load game khi duyệt hoặc vào phòng chưa mở | PASS |
| Browser native import với fixture-only join và catalog thứ hai | PASS — chỉ entry đúng game/version, không tải entry game kia. Không có room backend thực |
| GitHub Actions runner, URL GitHub Pages, room backend, gameplay | NOT_RUN |

Lần smoke fixture mới đầu tiên gặp CDP reload race, đổi sang navigation đầy đủ và chạy lại thành công exit 0. Một profile Chromium tạm có thể còn trong thư mục temp hệ thống do file lock; không thuộc product/source/build. npm báo warning cấu hình proxy môi trường, không làm fail build/test.

Mỗi increment phát sinh rule/data/UI/network phải được rà G01–G13, lưu test case, expected độc lập, actual evidence, version, giới hạn. Tách test fixture và secret debug khỏi build. Chỉ tuyên bố full game sau khi chơi được đúng mode từ setup đến thắng/thua và qua kiểm thử bắt buộc.

## 0.3.0 — Local lobby reference (24/12/2026)

| Kiểm tra | Kết quả |
|---|---|
| npm test (10 ca) | PASS: 7 cũ + 3 room tests, gồm 2/3/4 ghế, setting range, token, full, quyền host, resume, leave/close, HTTP 2 client, cross-origin, không load runtime khi lobby-only |
| npm run test:browser | PASS: 1280x800 / 390x844 static; Chromium local UI tạo phòng, guest HTTP độc lập, đủ ghế, Chơi khóa, reload/resume, guest leave, không overflow/no runtime. Native import fixture-only vẫn PASS. |
| Artifact | PASS: 10 file allowlist, không server hay test fixture |
| G01 lobby capacity/mode và G13 auth/resume | PASS phần lobby đã test, không phải gameplay |
| G01 setup/Solo; G02–G12 gameplay và G13 terminal, idempotency, persistence, migration, replay | NOT_RUN/BLOCKED: chưa có engine/production authority; không sửa rule, card, asset, bàn chơi |
| GitHub Pages thực, backend từ xa, điện thoại vật lý | NOT_RUN |

CDP profile temp có thể còn do browser file lock; npm warning môi trường không làm test fail.

## 0.4.0 — P0 engine reference

- npm test: 19/19 PASS (9 engine + 10 cũ). Kiểm codec; atomic reject & controller; idempotency receipt; undo nhiều bước và giữ RNG với command ID mới/xen hành động phi RNG; thay ordered candidate domain fail closed; lock boundary; choice/visibility/owner; reproducible checkpoint; reference seed/HMAC vector đối chiếu độc lập .NET (sample 739742458, bound 37, index 15); invalid RNG/event không commit.
- npm run test:browser: PASS Chromium desktop 1280x800, mobile viewport 390x844, lobby UI + HTTP guest/reload/leave, fixture-only native import, không import runtime khi browse/join lobby-only. 10 file dist allowlist; engine source không xuất bản hoặc serve trực tiếp.
- Chỉ primitive và fixture tổng hợp. Không có gameplay adapter, ability/card/setup, durable storage, checkpoint restore/hash chain, animation thực, authority remote hay điện thoại vật lý. Không đánh dấu full-game pass. G01–G13 chi tiết tại [engine contract](engine-contract.md).
- Browser temp profile có thể còn do lock; npm warning môi trường không phải lỗi. Python launcher không dùng được cho phép tính vector; đối chiếu bằng .NET HMACSHA256 thành công.

## 0.5.0 — Multiplayer integration Lab

- npm test: 21/21 PASS (19 cũ + 2 scenario). HTTP hai seat độc lập: pin version từ authority, create/join/full/host start, retry start giữ ván, prestart/game/auth gate, actor spoof reject, đúng lượt, stale revision, duplicate, undo và logical RNG khi đổi trạm/chen steady, lock boundary, terminal win, terminal loss, close, private data không lộ. Public catalog/manifest/entry không chứa Signal Grid; fixture authority file 404.
- npm run test:browser: PASS toàn bộ smoke 0.4.0, gồm desktop/mobile viewport, lobby-only, fixture release native import.
- npm run test:scenario-browser: PASS hai tab Chromium thật, desktop 1280x800 và mobile viewport 390x844, create/share/join/start, không load game runtime trước join, host thử tín hiệu và undo, guest cùng thấy giá trị, thử lại trạm khác giữ giá trị, giao lượt, guest thao tác host thấy state, reload ghế, không overflow, không exception. Lần đầu test script lỗi quoting selector CDP; đã sửa test và chạy lại thành công hai lần.
- Lab UI có event queue ngắn, không làm thay đổi commit. Đây không phải test game DOTW, điện thoại vật lý, remote HTTPS, durable storage hay host migration. G01–G13 phạm vi tại docs/multiplayer-lab.md.
- Artifact 10 allowlisted files; no engine/fixture source. Một số temp profile có thể còn do file lock; npm môi trường có warning, test thành công.

## 0.6.0 — Game-flow adapter primitives / setup Lab

- npm test: 27/27 PASS (21 cũ + 6 mới). Sealed choice private projection, revisions policy, reveal gate, queue dynamic order đang xử lý không gián đoạn/không lặp completed, nested choice ownership/top + parent restored, undo child transaction và private history, setup/calibration bonus/đổi target giữ RNG base. HTTP scenario cập nhật kiểm tra peer selection không lộ trước reveal và thứ tự resolve trước action, terminal win/loss còn PASS.
- npm run test:browser: PASS smoke desktop/mobile viewport, lobby/manifest-loading, fixture release native import.
- npm run test:scenario-browser: PASS hai tab Chromium thật: desktop host chọn setup từ modal, mobile viewport guest chọn lưới; peer selection hidden, reload host lúc đang chọn vẫn giữ lựa chọn, ordered processing status/presentation gate, đồng bộ action, RNG/undo, chuyển lượt, reload khi chơi, không overflow/exception. Chạy lại sau khi lịch sử trình bày theo event queue: PASS.
- Artifact 10 file allowlist, gameplay=false; không có packages/game-flow, engine, Signal Grid runtime hoặc dữ liệu DOTW mới. Lab 0.2.0-lab chỉ server local 4174. G01–G13 phạm vi tại docs/game-flow-contract.md; chưa test phase riêng của DOTW, passive, factory, map thật, animation thật, backend remote/phone vật lý/durable/migration.
- npm warning môi trường không làm fail; có thể còn temp Chromium profile do file lock. Lần đầu lệnh patch browser test gặp lỗi quoting PowerShell (không đổi source), sửa và chạy test thành công.

## 0.7.0 — Mạch Nước original product release

- npm test: 33/33 PASS (27 cũ + 6 mới). Full HTTP room/setup/auth/hidden choice/legal targets/undo RNG/turn/storm/victory deterministic 2-seat; actual registered product release 2, 3, 4 seats đều loss hết 5 vòng khi pass; role supplies/free move/lock; 2-runtime DOM harness thực thi handlers gồm modal/actions/storm/undo/remount/terminal, accelerated timer, no browser/network rendering.
- build: 12 files allowlist, gameplay=true vì waterline 1.0.0; server authority/source và fixture không công khai. Static metadata and version gating regressions PASS trong npm test.
- test:waterline-browser: chưa xác nhận; security auto-review dừng Chromium do external vendor telemetry, không được phép gửi metadata ra ngoài. Không rerun, không báo responsive/device hay browser win PASS. Script opt-in guard. Previous browser smoke evidence remains version-specific; no new browser run.
- No production backend/durable saves/checkpoint/replay/modal history/phone. G01–G13 và rule spec: docs/waterline.md.


## GameHub 0.8.0


pm test` PASS 45/45 (12 rule-engine contract mới, 33 regression cũ). Artifact 12 file allowlist, không ship authority. Không có browser test mới vì UI không đổi, không claim DOTW playable. Xem [bảng gate chi tiết](rule-engine.md).


## 0.9.0


pm test` PASS 55/55 (10 board-engine tests mới, 45 regression cũ). Có test local HTTP thật với hai room clients, movement/cost/undo/terminal/projection. UI không đổi, browser NOT_RUN. Artifact 12 allowlist. [Board Engine / gate](board-engine.md).


## 0.10.0 - Effects and runtime action session
npm test: 72/72 PASS (55 existing + 17 new: 9 effects, 3 presentation, 5 action session); 14 allowlisted build files. Real three-seat local HTTP test goes from sealed selection through reveal, reordered triggers, owner-only choice, automatic random card movement, next phase and terminal. Tests also cover explicit visibility, missing/changed jobs, fixed/singleton no RNG, rollback, undo preserves outcome, timed event ordering, stale staged quote, uncertain/malformed receipt exact retry and lifecycle disposal. Browser/actual DOM animation, physical phone and DOTW content/terminal NOT_RUN. No new game release. See [gate evidence](effect-engine.md).


## 0.11.0 - Public allocation and game view
npm test 77/77 PASS (72 + 5). Real two-seat HTTP authority and actual view handlers through local DOM harness: public assignment and group exclusivity, clear/reselect, stale/taken reject, host-only setup finalize, sealed card privacy, reveal, legal board target, undo, terminal. Visible board delta test avoids hidden counters. Build 16 files, no new game/release. Real browser/viewport/physical device, DOTW domain/setup/map and game-specific animations NOT_RUN. [Gates](public-setup-and-game-view.md).


## 0.12.0 - Setup assembly / approved assets / axial view
npm test 86/86 PASS (77+9); 18 allowlisted files. Setup assembly refs and zone/board/resource validation; actual authenticated 2-client finalize rollback/correction/draw/turn/terminal and 3/4-seat initial allocation; explicit setup presentation and hidden-zone redaction. 13 PNG exact copied hashes checked; packaged manifest/path/hash and unregistered release exclusion verified. Geometry and real DOM handler/asset URL/edge target tested in harness; no browser visual or phone run. [Evidence](setup-and-approved-renderer.md).

## GameHub 0.12.1 — setup presentation integration (24/12/2026, local)

Baseline before change: npm test 86/86 PASS. Found shared view was reading future authoritative modal/action/choice/roster/terminal fields while display state was still processing events. Fixed the timing in src/runtime/game-view.js. Public faction selection remains live by design.

| Gate | Actual evidence |
|---|---|
| G01/G05/G09/G10 | Three separate authenticated HTTP rooms of 2, 3 and 4 seats; real setup builder and shared DOM event handlers. Manually step presentation scheduler: redacted empty axial board, one visible piece per placement, setup deal event per seat, no future AP detail/control before queue drain. Approved terrain asset binding. |
| G02 | Opponent owner zones and decks count-only; hidden shared zone not even count; setup event stream contains no card IDs; own modal contains only its own two dealt cards. |
| G06/G07/G08/G13 | Only host can stage/start after picks; locked setup revision, real active-seat card move into public zone, reversible move undo restores prior zone; terminal result appears only after visible event; undo disabled at lock and terminal. First read on reconnect projects current state without replaying history. Existing atomic failed-overlap HTTP test remains PASS. |
| G11/G12 | Actual Chromium/physical phone and final game-specific visual QA NOT_RUN. Existing original asset hashes/path and DOM binding verification PASS; no new art. |

Final npm test **89/89 PASS** (86 baseline + 3 new cases), 18 allowlisted dist files, 0 failures. No new registered scenario/game/release; all new test data is neutral existing in-memory fixture. No actual DOTW full-match claim. Browser run not attempted; prior auto-review telemetry restriction remains in force. No deploy or commit.

## 0.12.2 DOTW view bindings

Three new tests verify approved terrain/HUD/face mappings, unknown terrain rejection, setup board delta binding and shared DOM mount with approved image URLs. Full npm test 92/92 PASS. DOM stand-in only; browser and phone visual QA remain pending. Development module is excluded from dist.

## 0.13.0 — audit and extension

- 0.12.2's three tests retained. 4 additional DOTW view tests: complete pack + neighbor rejection, visible terrain/edge delta, dense 37-cell geometry and DOM, malformed later projection clears controls and recovers.
- 3 additional authenticated HTTP tests (2, 3, 4 seats) repeat existing neutral setup contract through mountDotwView, with real room commands, deterministic event playback, private owner hand, reconnect, card move/undo and terminal. Original shared view integration tests remain.
- 3 new edge marker authority tests: validation, configured traversal and safe projection/change, program effects + redacted DOM delta + undo/atomic rollback.
- Verify 63/63 asset copies against registry paths and SHA-256, 42,021,007 bytes identical. Build 18 allowlisted public files; development pack excluded. Final npm test 102/102 PASS, zero fail. G01/G02/G05/G06/G07/G08/G09/G10/G13 generic evidence strengthened, G11 real viewport and G12 final actual game visual still NOT_RUN. Actual DOTW domain/full match pending.

## GameHub 0.14.0 - 2026-12-24
- Baseline agent handoff 0.13.0 independently rerun: 102/102 PASS.
- Final npm test: 105/105 PASS; 18 allowlisted files.
- Six existing authenticated loopback HTTP + DOM tests (2/3/4 seats x shared and DOTW dev adapter) and the invalid setup rollback test now run on createGameAssembly.
- Three new tests: fail closed version/program/asset/content and setup reservations; public exclusive change/clear/host gate and privacy; random card + AP undo with identical sample, owner edge projection, phase lock and terminal.
- Real Chromium/physical phone, actual DOTW map and full game: NOT_RUN / blocked on actual original domain definitions. No registered game/release changes. See [assembly contract](game-assembly.md).

## GameHub 0.15.0 - 2026-12-24
- 4 query tests: layered/conditional/stacked values and live source removal; invalid references/types/sources, ordering/group conflicts, bounds and overflow; isolated synchronous callbacks; 500 seeded combinations compared to independent oracle, all 32 combinations of five modifier flags covered, permuted source ordering matches full result/trace.
- 2 assembly tests: live owner edge source alters the legal cost and fixed/random query; fixed outcome consumes no sample, undo restores cost/source/board and preserves committed random sample; private sanitized query event; ambiguous order after cost and state changes rolls back entire checkpoint. Existing 105 tests retained.
- Full npm test: 111/111 PASS; 18 allowlisted build files. No real DOTW match, physical phone or browser visual run. [Research and contract](extensible-rules.md).

## GameHub 0.16.0 - 2026-12-24

- Four new DOTW digital authority tests: simultaneous private choice, public reveal and live reordered per-seat jobs, nested choice, no-op skill, automatic entry/exit undo locks, next-round selection; invalid phase bypass/hidden options; authenticated 3-seat loopback HTTP plus actual development DOM guide and modal, timed reveal/status; reserved program references, disallowed reveal metadata and nonterminal interrupted automatic rollback.
- Full npm test: 115/115 PASS, zero failures; 18 allowlisted build files, approved 63 original asset regression retained. Existing neutral fixture only, no actual complete DOTW match. No browser/physical phone run.
- No registered release, no commercial rule/card catalog import, no master change or public deploy. [Contract](dotw-digital-flow.md).

## GameHub 0.17.0 - 2026-12-24

- Five new tests: choose-order compile/continuation tampering; real 3-seat authenticated HTTP + game-view DOM through card transfer and timed icon stages, undo, map/guide staging, nested locked order, final auto; authority reject wrong owner/stale/new options and terminal stop/atomic child failure; empty/singleton; random hand selection replay/sole candidate.
- Full npm test: 120/120 PASS; 18 allowlisted public files. 63 approved assets unchanged. Actual CSS animation in real browser and physical phone NOT_RUN; neutral fixture only, actual domain content and complete DOTW match pending.

## GameHub 0.18.0 - 2026-12-24

- Seven new tests: authenticated 3-seat HTTP + DOTW view scope/lifetime/timing/quote and undo; authority passive immediately after reveal, owner/all, fixed/random/source change, ledger and round; invalid refs/duplicate/spoof/actor; atomic failure; mandatory trigger child choice + lost waiting source + undo; unwired/partial/bad refs; terminal expiration.
- Full npm test 127/127 PASS, 18 allowlisted files. 63 approved assets unchanged; neutral test definition, not actual DOTW card effects or a complete match. Browser/phone visual QA NOT_RUN.

## GameHub 0.19.0 - 2026-12-24

- Six new tests: variable participant turn count and explicit terminal; reversible active retirement, next-round selection and all-retired atomic rejection; live reveal skip and terminal batch cleanup; authenticated 3-seat HTTP + development DOM timed neutral retirement UI and undo; ongoing lifetime retained; early authored terminal before initial/next selection. Existing ordered choice terminal test now has a deliberately invalid following effect rather than manual stop.
- Full npm test: 133/133 PASS, 18 allowlisted files. Existing 63 approved art regression retained. No real-browser/phone QA, original domain definition or complete DOTW match. No game registration or publication.

## GameHub 0.20.0 - 2026-12-24
- Seven new tests: authenticated three-seat HTTP/DOM actual costs, approved item icon, lock label/staging and direct no-roll commit/undo; pre-payment quote when live guard changes after debit, AP/item affordability and guard filters, spoof reject; reversible sample replay vs explicit fixed lock; release validation, reserved flow, quote collision and invalid refresh rollback; targetless action with owner-only nested choice and two-stage undo; exact bounded atomic set; compatible mandatory owner/all passive pricing without custom pricing callback.
- Full npm test: 140/140 PASS, 18 allowlisted files. Existing 63 approved art regression retained. Neutral test-only definitions; no actual full DOTW game, release registration, public deploy or real browser/phone visual QA.

## GameHub 0.21.0 - 2026-12-25
- Eight new tests: authenticated three-seat HTTP/DOM automatic card draw/reveal, visible guide, timed choice gating and discard; hidden source order, card ability sequence, refill and next-round/round-limit; immediate authored terminal with priority in nested target before later ability or cleanup; explicit empty skip/reject and singleton shuffle; invalid declarations, DAG, erroneous child rollback and active card substitution rejection; outcome on atomic action payment before first effect; two independent nested decks with LIFO close; invalid outcome scope/priority/predicate and atomic rollback.
- Full npm test: 148/148 PASS, 18 allowlisted files, 63 approved original art regression retained. Neutral in-memory integration definitions only. Actual DOTW card catalog, real complete match, browser/phone visual QA, release registration and public deployment remain open.

## GameHub 0.22.0 - 2026-12-25

- Eight new tests: catalog-driven hand-only options, no hidden identity, refill and multi-ability live reveal; authored machine deck/terminal from new entry; binding/visibility/reserved callback validation; exhausted-hand atomic rejection; authenticated room-to-terminal via server release (difficulty 7 exact count; mismatch and invalid version rejected); round 2 fallback and undo boundary; precise timed refill/draw queue gating; approved event assets.
- Full `npm test`: 156/156 PASS; build 18 allowlisted files; existing 63 approved development asset regression retained. Neutral in-memory original test definitions only. No complete actual DOTW match; real browser/physical phone QA NOT_RUN; no release registration/publication.
- Change ID DOTW-0.22.0. Source: D04 original digital interaction/visibility/animation decisions and existing lobby hardMachineCards setting; user requested domain integration. Scoped G01-G13: G01 MP room/settings/setup versions and next round PASS, actual setup/solo BLOCKED; G02 hand ownership/private options and existing shared guide/modal tests PASS; G03 ordered reveal + existing live reorder PASS; G04 existing passive tests PASS (actual card interactions BLOCKED); G05/G06 existing quotes/costs/undo RNG PASS, actual action rules BLOCKED; G07 pre-machine boundary PASS; G08 existing ordered-choice regression PASS; G09 actual machine/factory sequence BLOCKED, generic deck tests PASS; G10 timed fallback and existing random-transfer/machine event tests PASS, full actual gameplay visuals BLOCKED; G11 DOM guide/modal/board regressions PASS, real browser/phone NOT_RUN; G12 asset regression PASS, no art change; G13 invalid/terminal/transaction/HTTP tests PASS, actual end-to-end DOTW content BLOCKED. No claim of overall game release gate pass.

## GameHub 0.23.0 - 2026-12-25

- Six new tests: public first-player disagreement/revision/reset/host gate/no RNG; 3/4-seat stable identity and rotation; owned map choice with feasibility filtering and ordered presentation; impossible setup and invalid authored declarations rollback; alternate turn-order setup and hidden-piece atomic rejection; authenticated two-seat HTTP + development DOM room-to-terminal with public votes, map staging/cancel/commit, guide, sealed selection and machine lock.
- Full `npm test`: 162/162 PASS, exit 0; 18 allowlisted files; 63 approved original development assets unchanged. No real browser/physical phone QA, actual DOTW content or release registration. V09 setup proposals opt-in, not marked fully approved.
- Change ID DOTW-0.23.0, source V09 digital setup proposal + user-confirmed public faction selection and request to implement. Scoped regression: G01 public allocation/consensus/2-4 seat identities/placement/round gate PASS, exact authored board and Solo BLOCKED; G02 sealed choice/privacy/guide tests PASS; G03 live-order reveal PASS; G04 existing passive tests PASS, actual interactions BLOCKED; G05 current placement capacity and feasibility/normal quote tests PASS, actual action rules BLOCKED; G06 no first-player RNG and prior undo/random cases PASS; G07 locked automatic boundary in HTTP/DOM PASS; G08 existing factory-order primitive regression PASS, actual factory content BLOCKED; G09 generic deck tests PASS, specific machine/factory rules BLOCKED; G10 timed public setup/placement and existing automatic effects PASS within contract, actual complete visual sequence BLOCKED; G11 DOM map/guide/roster and legal targets PASS, real viewport/phone NOT_RUN; G12 approved asset test PASS, no art changes; G13 authorization/rejections/terminal/continuation PASS within fixture, full actual multiplayer match BLOCKED. No overall release gate PASS.

## 0.24.0 GameHub - 2026-12-25

- Six new tests: faction/leader recipe and exclusive public selection; invalid ownership/double-populated decks/unbound abilities; correct selected (non-host) setup ability actor before placement; no-placement setup completion order; four-seat roster with alternate leader and exact selected instances; authenticated HTTP + development DOM leader preview, public exclusivity, placement and own hand. Full npm test 168/168 PASS, rerun after final guard, build 18 allowlisted files. Existing 63 approved development assets unchanged. Actual original roster/complete match/real browser and phone QA/release registration remain open. Historical reference catalog not imported.
- Change ID DOTW-0.24.0. G01 catalog setup and MP seats/contracts PASS, actual content/solo BLOCKED; G02 owner hand/definition preview privacy PASS; G03 existing live reveal regression PASS; G04 existing passive resolver PASS, actual ability interactions BLOCKED; G05/G06 existing target/cost/resource/undo/RNG regressions PASS, actual action rules BLOCKED; G07/G08 existing automatic/ordered locks PASS; G09 generic deck tests PASS, actual machine rules BLOCKED; G10 setup and automatic event regression PASS, actual complete animation sequence BLOCKED; G11 HTTP/DOM preview/guide/map/hand PASS, real browser/phone NOT_RUN; G12 existing approved asset regression PASS, no changes; G13 input validation, auth, atomic/terminal/continuation regressions PASS, actual full game BLOCKED. No overall release gate claim.

## GameHub 0.25.0 — 2026-12-25

`npm test` exit 0: **209/209 PASS**, 18 allowlisted dist files. 41 new tests: 36 actual original card-by-card execution tests, one roster catalog coverage, one four-seat five-round conservation / private hand / recycle, one random fallen transfer (no fallen recycling), one authenticated two-seat HTTP room using the production original roster with neutral board/terminal, one timed draw presentation test. The rest of the existing G01–G13-related engine/UI/room regression suite passed unchanged. Actual DOTW board/action/machine/outcome behavior, all full-game gate cases, browser physical-phone play and publication are NOT_RUN/not implemented. No game release added. [Content and assumptions](dotw-original-roster.md).

## UI-02/03 simultaneous initial camp (2026-12-25)
- Actual-engine shared-view DOM: 10/10 PASS (including reverse camp confirmation, private local draft preserved, public Vietnamese status, vote gated until both confirm).
- Four-seat production authority targeted test: 1/1 PASS (C-D-B-A placement, invalid/duplicate/stale/early vote rejection, identical public state, D first, private selection opened).
- Production full-game and HTTP fixtures migrated to new setup sequence; combined result not verified because auto-review rejected external telemetry. Browser and visual/phone QA remain NOT_RUN; no bypass.

## UI-03 board renderer (2026-12-25)

- Workspace registry and master PNG vs active release pack and actual bytes: 63/63 PASS. Pack sha256 `3388b7393fcfaae0533383be94a3194d8c63f54117c8db6644f05a6750e3db10` unchanged.
- `node --test tests/dotw-view-bindings.test.mjs`: 12/12 PASS. Production release test uses actual engine setup then explicitly non-legal visual-stress projection; 37 equal cells, six angles, no visible labels, organizer/camp/factory slots, mech and pollution icon counts, active/restored Core, furnace uniqueness, one direction/toxic, warning thresholds, private libraries/dual-client simultaneous setup. CSS map-first/fit structural check only.
- `node scripts/build.mjs`: 85 allowlisted files PASS. Full G01–G13 suite / actual browser 1440×900, 1920×1080, narrow/phone and screenshots NOT_RUN after this change. No visual acceptance claim; last full-suite attempt had blocked external telemetry, no bypass. [Acceptance protocol](ui-flow-acceptance.md).
- Follow-up checked the Hub's 1080px catalogue container: only mounted DOTW opts into wide layout/compact existing header, CSS load/resize fit; focused 12/12 + build 85 files re-run PASS. `node --test --test-name-pattern='simultaneous camps:' tests/dotw-company-release.test.mjs`: 1/1 PASS (four-seat authority). Actual viewport and full regression still NOT_RUN.

### 2026-12-25 — UI-03 feedback correction

- `node --test tests/dotw-view-bindings.test.mjs`: 12/12 PASS (expanded to all 8 leader previews 3+3/6+6, each ID/portrait/P3 description; exact 63 shared + 72 card art bytes, actual hand images, HP 4/4→1/4→4/4, valid/invalid tile state, DOM order + CSS area checks, previous setup/privacy). P3 72/72 text and master hash verified; card-art-pack SHA `731f4c1068e589af2ef18d31410f14e46b30b69e4b78c37f03aeacb0c6be4ef1`.
- `node --test --test-name-pattern='company DOTW mandatory Pyromancy overflow' tests/setup-builder.test.mjs`: 1/1 PASS (actual random hand death/burial and damage reset). `node --test --test-name-pattern='simultaneous camps:' tests/dotw-company-release.test.mjs`: 1/1 PASS. `node scripts/build.mjs`: 158 allowlisted files PASS.
- Full suite and post-fix actual browser layout/image/viewport QA NOT_RUN; independent local QA server auto-review blocked external Azure telemetry unknown payload. No bypass; old active user room not modified. Need restart old local server to load added route allowlist and authority metadata; warn room state lost. No visual acceptance claim; UI-03 remains open.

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

### 25/12/2026 — Khởi động lại 4173 với B2, B3, B4 và luật tại hành động (CURRENT)

**USER_APPROVED (khởi động lại) / VISUAL_ACCEPTANCE_PENDING.** 4173 đã khởi động lại, mọi phòng cũ mất. Mục này **thay thế** câu "4173 CHƯA khởi động lại" ở mục ngay trước. Kiểm trên 4173 bằng ván hai người, chơi tới vòng 3: dữ liệu luật tải đúng byte, menu ghi 4 → 3 điểm và 0–1 sát thương, liên kết Luật mở/đi tiếp/quay lại/đóng đúng, dòng chờ nêu tên và kỹ năng, không có lỗi console. Sự kiện bỏ qua kỹ năng không có mục tiêu vẫn chưa gặp trên trình duyệt, chỉ qua kiểm thử tự động. Không sửa mã trong lượt này. Tiếp theo: B1 → UI-07 → UI-08.

### 25/12/2026 — UI-05 lá Máy theo bản chốt, khái niệm gạch dưới, menu tách hành động chưa làm được

**USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.** Đối chiếu mặt lá R14.3: game trước đó thiếu huy hiệu, bước đánh số, câu chữ chốt và liên kết; luật của lá khó vẫn chạy đủ bước thêm, chỉ hiển thị sai. Đã làm: (1) lá Máy/Nhà máy có huy hiệu Khó hoặc #N, tên, bước 1–4, bước của lá khó màu đỏ, chữ lấy từ fixture V009_R15_2_RULE_CONCEPTS_EDITORIAL_R1; áp dụng ở danh mục, lá kế tiếp, lá đang xử lý; danh mục Bài Máy chia Lá thường và Lá khó. (2) Khái niệm gạch dưới trên lá Máy/Nhà máy, lá Thủ vệ, bộ bài lúc chọn phe, menu, bốn modal bộ đếm và câu hỏi kỹ năng; đóng hoặc quay lại từ luật trả về đúng modal, tab và vị trí đang đọc. Chữ có liên kết của Thủ vệ chỉ dùng khi trùng nguyên văn với luật đang chạy. (3) Menu: hành động làm được là nút nền xanh có viền; hành động chưa làm được nằm trong nhóm xám "Chưa thực hiện được", có khóa, không phải nút, tên mở luật, kèm điều kiện còn thiếu. (4) Nút Thủ vệ hai hàng: tên trước dấu gạch; icon địa hình, điểm hành động còn lại, icon Khi lật/Duy trì; bỏ icon điểm hành động cạnh trái tim. (5) Dấu tròn vàng ở tab của phe đang tới lượt. Không đổi luật, packages/ hay ảnh master; không tạo ảnh mới (khóa và dấu tròn vẽ bằng CSS). Kiểm: 123/123 PASS ngoài setup-builder; setup-builder 142 PASS, 19 lỗi cũ không đổi; build 168; trình duyệt thật 2 client, 7 lá khó, 1310×910 và 375×812. Chưa thử trên điện thoại thật. 4173 dùng bản mới sau khi tải lại trang, không cần khởi động lại, phòng còn nguyên. Tiếp theo: B1 → UI-07 → UI-08.

### 25/12/2026 — UI-05 khái niệm có tab Khái quát/Chi tiết, menu hai mục, nguy cơ ngắn gọn, soát tên khái niệm

**USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.**
- **Modal khái niệm:** hai tab Khái quát (mặc định) và Chi tiết. Khái quát dùng nguyên byte 43 hình P1 đã duyệt cho 56 khái niệm, SHA-256 khớp approval-p1-user.json; không sửa master, không LOCKED thêm. Quay lại nhớ tab và vị trí cuộn. Thiếu gói hình thì chỉ hiện chữ.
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

### 25/12/2026 — Khởi động lại 4173 với tab khái niệm, menu một danh sách và nhãn mới

**USER_APPROVED (khởi động lại) / VISUAL_ACCEPTANCE_PENDING.** 4173 đã khởi động lại, mọi phòng cũ mất. Mục này **thay thế** câu "4173 CHƯA khởi động lại" ở hai mục ngay trước. Kiểm trên 4173: 48 file (mã, chữ luật, gói hình, 43 hình Khái quát) và game-view.js khớp từng byte với bản build; ván hai người mở được menu hai mục, danh sách khung xanh/chữ mờ, khái niệm từ lá Máy có hai tab và hình; không lỗi console. Chưa kiểm: điện thoại thật, màn nằm ngang.

### 25/12/2026 — UI-05 chuyển động lượt Thủ vệ (B1), tên hành động gạch dưới, cách dùng vật phẩm theo kỹ năng

**USER_REQUEST / IMPLEMENTED_CANDIDATE / VISUAL_ACCEPTANCE_PENDING.**
- **Tên hành động khung xanh có gạch dưới:** bấm chữ gạch dưới mở khái niệm, bấm chỗ khác trong khung thì chọn; có dấu › ở mép phải. Áp dụng cả trang vật phẩm; hai mục mở trang ở menu đầu không gạch dưới. **Thay thế** quyết định "tên hành động làm được không gạch dưới" ở mục trước.
- **Cách dùng thêm của vật phẩm:** chỉ hiện khi Thủ vệ đang hoạt động có kỹ năng Cuộn sách lửa, Thư viện lưu động hoặc Đánh lạc hướng. Mã đã lọc như vậy từ trước; nay có phép thử giữ lại.
- **B1 lượt Thủ vệ:** module mới product/src/runtime/board-motion.js. Thủ lĩnh và quân bay theo đường đi, quay lại thì bay ngược về; xúc xắc lăn rồi mới hiện mặt và câu kết quả, dòng trạng thái không lộ kết quả trước; trại và dấu đục lỗ hiện dần, cơ giáp/ô nhiễm mất đi mờ dần; số vừa đổi trên thẻ phe nháy sáng. Mặt xúc xắc và đường đi lấy từ event, không tính lại. Bật giảm chuyển động thì chỉ hiện kết quả.
- **UI-05:** xong phần mã, chờ nghiệm thu. Chuyển sang UI-06: trình diễn lượt Máy (ô nhiễm rải từng dấu, động cơ, lò nung). Tạm dừng/chỉnh tốc độ là đề xuất chưa chốt, chưa làm.
- **Kiểm chứng:** build 213 file; giao diện và các nhóm khác 110/110, release 14/14; setup-builder 142 PASS và đúng 19 lỗi cũ. Trình duyệt 4185: xúc xắc, di chuyển, quay lại và gạch dưới chạy đúng. Chưa xem riêng chuyển động của trại, dấu đục lỗ, cơ giáp, ô nhiễm; chưa kiểm điện thoại.
- **4173 CHƯA khởi động lại:** có file mới board-motion.js, cần khởi động lại mới chạy đúng; trước đó đừng tải lại trang trên 4173.

### 25/12/2026 — UI-06 lượt Máy, bộ bài Máy của phòng, nút "?" hướng dẫn

- **Kiểm chứng (bản sao tạm, Node 24.13):** build 213 file; 292 phép thử: 273 PASS, 19 FAIL trùng đúng danh sách setup-builder cũ. Trình duyệt 4185: 1440×900 đã xem lá Máy, động cơ, ô bao kín, nhà máy, độc tố, thảm họa, bộ bài; 375×812 đã xem modal, lá Máy, màn thua. Ảnh: `product/docs/evidence/ui-06-machine-turn-20261225/`.
- **Chưa xem trong trình duyệt:** cơ giáp truy đuổi khi đang bay, chế độ giảm chuyển động, 1920×1080, điện thoại nằm ngang.
- Phép thử mới: tests/machine-turn-presentation.test.mjs (4) và ba bài trong tests/dotw-view-bindings.test.mjs (bộ bài của phòng, modal hướng dẫn, đọc dồn lúc dựng bàn).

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
- **Bằng chứng:** [evidence/reveal-order-20261226/](evidence/reveal-order-20261226/) (4 ảnh).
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
- **Bằng chứng:** [evidence/critter-moon-catalog-20261226/](evidence/critter-moon-catalog-20261226/) (4 ảnh).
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
- **Bằng chứng:** [evidence/critter-moon-abilities-20261226/](evidence/critter-moon-abilities-20261226/) (5 ảnh).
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
- **Bằng chứng:** [evidence/critter-moon-critters-20261226/](evidence/critter-moon-critters-20261226/) (6 ảnh).
- **Chưa kiểm trên trình duyệt:** 5 kỹ năng còn lại, Ong mật, Kiến (đã có phép thử); ván 3 và 4 người; 1920×1080; ván trọn vẹn.
- **4173 và dist/:** chưa build, chưa khởi động lại; khởi động lại sẽ mất phòng đang mở.
- **Tiếp:** user xem 4 biểu tượng; bước 5 (hình riêng cho 48 lá), bước 6 (chơi trọn ván 2, 3, 4 người) rồi mới mở khóa khi user đồng ý.

## 26/12/2026 — Hình Khái quát Linh trùng đã nối vào game; thiết kế đưa lên GitHub Pages

**Hình: USER_APPROVED ("hình này ok rồi, nối vào game cho tôi"), đã nối vào mã nguồn. Không LOCKED.** Lời duyệt: `asset-library/v009/revisions/concept-overview-critter-r1/approval-user.json`.
- **Nối hình:** `product/scripts/build-rule-concepts.mjs` đọc lời duyệt mới và kiểm hash; thêm `concept-overview-57.png`. Đủ 57/57 khái niệm có hình (44 hình). Hình và chữ cũ không đổi. Build 227 file.
- **Kiểm chứng:** 349 phép thử, 330 đạt; 19 lỗi trùng đúng danh sách cũ của setup-builder. Lần chạy chung có 1 file hết giờ và 1 phép thử mới viết sai; đã chạy lại riêng, đạt 17/17 và 27/27. Bản tiêu chuẩn: 318 bước giống hệt trước.
- **Trình duyệt:** 1211×908 và 375×812 trong bản sao tạm có mở khóa Critter Moon; không tràn ngang, không lỗi console. Bằng chứng: [evidence/critter-overview-20261226/](evidence/critter-overview-20261226/) (2 ảnh).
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
- **Kiểm chứng:** 359/359 đạt trên bản xuất từ git. Bản tiêu chuẩn: 318 bước giống hệt trước. Trình duyệt, trang tĩnh trong thư mục con: tạo phòng, khách vào, chủ phòng rời rồi mở lại, ván 2 người tới kết thúc với luật trong trình duyệt. Ván 3 và 4 người tới kết thúc qua trạm trên máy, chủ phòng chạy bằng Node với cùng mã. Bằng chứng: [evidence/github-pages-20261226/](evidence/github-pages-20261226/).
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
- **Kiểm chứng:** 366/366 đạt trên bản sao sạch; bản tiêu chuẩn 318 bước giống hệt trước. Trình duyệt, hai thẻ: trao quyền, đóng thẻ chủ phòng, nhận quyền, mở lại ván cũ, cỡ 375 và 1280. Tự chuyển và chủ phòng im lặng: phép thử tự động. `deploy.cmd`: thử với kho Git giả trên máy và Wrangler giả. Bằng chứng: [evidence/host-migration-20261226/](evidence/host-migration-20261226/).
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
