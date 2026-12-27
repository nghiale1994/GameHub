# Kiến trúc — GameHub foundation

- `src/index.html`, `src/hub/app.js`, `src/hub/contracts.js`, `src/assets/site.css`: shell chung, render danh sách/chi tiết từ data, hash router hỗ trợ GitHub Pages project subpath và reload. Không có HTML riêng cho DOTW hoặc game khác.
- `src/catalog/games.json`: metadata hiển thị (`id`, tên, mô tả, trạng thái, danh sách mode và số người). Không chứa runtime entry hoặc secret. Duyệt danh sách chỉ fetch catalog; trang chi tiết có thêm kiểm tra API capabilities chung, không fetch runtime.
- `src/hub/room-runtime.js`: loader chung kiểm receipt đã join, game/version chính xác, manifest và dynamic import. `src/hub/room-client.js` cung cấp HTTP adapter, sessionStorage và cầu nối prepareRoomRuntime; receipt lobby-only có gameVersion=null nên không import runtime. Tích hợp mount/dispose gameplay còn chờ P0/P1.
- `src/runtime/releases.json`: registry release độc lập với catalog, hiện rỗng. Runtime build của từng game sẽ có đường dẫn `games/<gameId>/<version>/...`, chỉ file explicit trong manifest. Không import game nào tại top-level của shell.
- `scripts/build.mjs`: validate metadata, đường dẫn và release; copy allowlist (hub + từng release thực tế được cho phép), ghi manifest SHA-256, từ chối output lạ trong `dist/`.
- `scripts/serve.mjs`: server local loopback, phục vụ allowlist; --rooms bật API reference `server/` không nằm trong dist.
- `tests/`: schema, routing, artifact, loader contract và browser network trace; test fixture ngoài `src/dist`.

## Vòng đời tải game

```text
HUB: shell + catalog metadata
            |
       game detail (metadata only)
            |
   create/join room (local lobby / future production)
            |
   server-confirmed joined receipt
      gameId + gameVersion + session
            |
   resolve exact published release
            |
   import() selected game runtime
            |
   mount room view / wait / play
            |
   leave -> dispose, release subscriptions/worker/timers
```

GameHub quản lý navigation, catalog, common lobby/room service transport; mỗi game sở hữu setup, config riêng, Rule Engine, UI, asset, schema và projection. `mount` của module phải trả handle `dispose` hoặc contract tương đương sẽ chốt P0/P1; module không có side effect khởi gameplay ở top level. Trong phòng chờ đã join thành công, runtime có thể được tải nếu cần UI phòng đặc thù; trước đó không tải (kể cả mở invite hoặc join đang pending). Rời phòng hủy instance/subscription, không hứa browser xóa cache ES modules. Ghim version phát hành theo phòng; không tự nâng version hoặc fallback sang latest nếu thiếu release. Cầu nối xác thực room-client -> release loader đã có; mount/dispose và kiểm thử phiên game thực còn chờ P1.

GitHub Pages cung cấp file JS/CSS tĩnh và các bundle đã xuất bản có thể bị truy cập trực tiếp. Lazy loading tiết kiệm tải và tách dependency, không phải access control hay mã hóa code. Server/authority phải kiểm room membership, quyền và projection; bundle không chứa token/hidden state/deck order/RNG secret. Không prefetch, modulepreload, service worker pre-cache hoặc bundler import tất cả game cùng hub. Không lấy trạng thái game từ metadata.

Tại P0, đặc tả common room protocol và adapter từng game; DOTW domain engine độc lập UI/network, state/choices/commands/events, RNG/undo/visibility, save/reconnect. Không khóa core vào framework khi chưa chốt spike. Thư mục canonical source từng game (ví dụ `packages/games/dotw/`) sẽ được chốt cùng stack, compiler xuất JS/assets runtime riêng sang tree build release; không duy trì hai bản luật/song song. Không đưa fixture review vào runtime.

## Phòng chờ reference 0.3.0

Hệ thống Node HTTP cùng origin, in-memory Map giới hạn 100 phòng, polling 1.5 giây. Không phụ thuộc runtime game. API POST /api/rooms/{create,join,resume,leave,start}, GET /api/capabilities, JSON no-store, giới hạn request 8 KiB, chặn cross-origin. ID phòng và invite random độc lập 128-bit, token ghế 256-bit; backend lưu digest SHA-256, xác thực token ở mỗi action. Invite hash #/room/<roomId>.<inviteSecret> giữ tương thích hash router GameHub (khác cú pháp đề xuất D05; cần đồng bộ nếu chọn protocol production). Receipt lobby gameVersion=null là membership hợp lệ nhưng không phải quyền load release. Snapshot chỉ chứa roster/setting/status/revision, không chứa bí mật. UI lưu token theo room trong sessionStorage và poll resume; không tự tạo ghế khi mạng mất. Host đóng phòng reference; guest leave giải phóng ghế. Tất cả start bị từ chối (NOT_PLAYABLE sau host/đủ ghế).

Giới hạn: chỉ chạy local, không persistence, TTL, hiện diện online, reconnect khác tab/thiết bị, replay, idempotency create/join khi response mất, host migration, WSS, room version thật, setup hay game authority. Đóng browser không tự giải phóng ghế; reload cùng tab dùng token. Mất tiến trình mất phòng; tab sao chép sessionStorage có thể dùng cùng một ghế. Đây không phải implementation D05/production. Không thay chính sách luật hoặc chốt backend production.

## 0.4.0 — engine reference P0

packages/engine/ là source authority-level riêng, không nằm trong dist và không import bởi hub. Contract transaction, state/command/event, revision/receipt, projection, logical RNG ledger, undo barrier được thử bằng fixture tổng hợp độc lập, không phải game runtime. Xem [engine contract](engine-contract.md) về giới hạn, API, policy còn mở và G01–G13. Local lobby vẫn không gọi engine và không start; chỉ nối khi có game adapter, authority và runtime release đã kiểm thử.

## 0.5.0 — room/engine/runtime bridge P1 reference

Room service có registry engine release, pin version, start full host-only idempotent; game/command xác thực seat, authority gán actor, trả projection/receipt chứ không full checkpoint. Hub chỉ tải runtime sau join xác thực, mount khi room playing, dispose trên route abort. Signal Grid là fixture tích hợp nguyên bản, chạy dev-only port 4174 và route allowlist trong tests/scenario-server.mjs; normal catalog/dist không có game này. Chưa đổi DOTW thành available, chưa có engine adapter của DOTW, WSS hoặc production coordinator. Xem [lab contract](multiplayer-lab.md).

## 0.6.0 — reusable game flow

packages/game-flow/ chứa sealed selection projection, ordered resolution có reorder và nested choice stack, JSON thuần authority. Signal Grid 0.2.0-lab nối setup thật vào engine, emit từng bước để UI trình bày; modal/grid chung command, không lộ lựa chọn người khác. Không ship module/fixture vào dist. Xem [game-flow contract](game-flow-contract.md).

## 0.7.0 — first original playable product release

Waterline 1.0.0 registered thật ở server/game-releases.mjs và browser release manifest. Bộ game adapter source/server tách khỏi public UI. Grid, connected objective, role/action registry, stress/AP/supply, storm, terminal và setup sealed. Browser runtime riêng load sau joined receipt. Không đổi DOTW thành playable, không deploy. [Game spec](waterline.md).


## Rule Engine 0.8.0

`packages/rule-engine/` nằm ở authority, trên `packages/engine/`, cung cấp compiled JSON program, content registry, phase cycle, card zones, resource costs, choice continuation và `createProgramGame`. Không đưa vào static build. Game release sử dụng adapter thông qua server registry; runtime browser chỉ đọc projection và gửi lệnh. [Contract](rule-engine.md).


## Board Engine 0.9.0

Topology/board-state/board-actions authority primitives được nối bằng game adapter với per-target quote, path, cost, randomness và undo metadata. Renderer tương lai chỉ dùng projection và gửi targetId; server xác thực lại. [Contract](board-engine.md).


## 0.10.0 - Effect and view pipeline
Authority programs use trigger-batch, domain-effects and selection-action under packages/rule-engine; state and visible events commit via the same engine. Shared runtime/presentation.js and runtime/action-session.js are lazy-importable static modules, not hub imports. Game view supplies the DOM, display reducer, animation and rendering; authority remains server-side. See [effect engine](effect-engine.md). No DOTW release yet.


## 0.11.0 - Public setup and view
The public-selection authority primitive and action adapter are distinct from sealed card selection. Shared runtime/game-view.js and game-view.css implement the generic DOM view over action-session/presentation; see [contract](public-setup-and-game-view.md). Only joined game runtimes import these modules.


## 0.12.0 - Setup and assets
setup-builder.js creates authority world from finalized public selection and typed content/board/zone/resource/phase data. Future versioned game runtime binds asset-pack.js and board-layout.js through game-view.js. The approved DOTW subset lives only in unregistered src/games/dotw/0.1.0; it is not in dist. Build verifies declared pack version/hash/file membership when a release registers it. [Contract](setup-and-approved-renderer.md).

## Authority composition (0.14.0)
For the next game release, create a version-pinned JSON definition and explicit trusted server policy, then use createGameAssembly to produce the room authority. See [game assembly contract and release gate](game-assembly.md). It is server-side only; the hub still loads an exact registered browser runtime after room join.

## Derived rule values (0.15.0)
A pure server-side query layer evaluates active modifiers for action legality/quotes and effect resolution from the same snapshot, with explicit layers and conflict policy. This complements, not replaces, typed programs and continuation/trigger batches. [Contract](extensible-rules.md).

## DOTW-specific orchestration (0.16.0)

packages/games/dotw/digital-authority.js composes the shared assembly/interpreter. Private choice, live reveal ordering and automatic boundaries belong to this adapter; src/games/dotw/0.1.0/view-bindings.js presents viewer-safe deltas. Authored domain effects and terminal conditions remain separate. [Contract](dotw-digital-flow.md).

## 0.17.0 ordered choice and random transfer
Versioned programs accept choose-order as bounded frozen owner/options continuation. DOTW digital-instructions helpers compose it and opt-in card-random. Same game view stage in map and guide, shared presentation scheduler and transaction/RNG ledger remain authority. [Contract](dotw-ordered-choices.md).

## 0.18.0 source-derived ongoing effects
packages/games/dotw/passive-sources.js compiles optional flow.passiveBindings and derives live query/trigger sources from authority. Shared assembly supports optional synchronous observeEffect using detached snapshots and transactional events. Existing trigger/choice/RNG boundaries preserved. DOTW runtime consumes only revealed-source projections and timed events. [Contract](dotw-passive-sources.md).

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

## Giữ ảnh trên máy người chơi

`src/sw.js` giữ ảnh đã tải trong kho `gamehub-pictures-1` của trình duyệt. Địa chỉ ảnh có `?v=` là 10 ký tự đầu của SHA-256, nên ảnh đổi thì địa chỉ đổi và bản cũ bị bỏ. Chỉ giữ byte khớp mã đó. Trang, mã và dữ liệu không đi qua kho này, nên bản mới vẫn hiện như trước. Trình duyệt không cho dùng kho thì ảnh vẫn tải bình thường.
