# Rule Engine dùng chung — GameHub 0.8.0

Mục tiêu mốc này là **engine thực để nhiều game sử dụng**, không tạo thêm game/kịch bản trong catalog. DOTW là ưu tiên của người dùng; giao diện, asset và quy tắc digital nguyên bản của người dùng sẽ được tích hợp qua adapter. Không nhập rulebook, bản đồ, bài, nhân vật hoặc asset của trò chơi thương mại có sẵn để tái tạo game. Chưa đăng ký release DOTW vì chưa có bộ content nguyên bản đầy đủ và adapter/UI hoàn chỉnh. Bản prototype DOTW do agent tự đặt luật ở lượt bị gián đoạn đã bỏ trước khi đăng ký/phát hành; giữ Waterline hiện có nguyên trạng chỉ để kiểm tra hồi quy GameHub.

## Kiến trúc

```text
                   GameHub / Room service
                           |
                 authenticated command
                           |
                createProgramGame adapter
                 /         |           \
         legal offers   programs      projection
         target + cost  effect runner  authorized view
                 |         |           |
          resource      phase cycle    event receipts
          card zones    content registry
                 \         |          /
                packages/engine transaction
                revision / ledger / undo / journal
                           |
                   authoritative state
```

Thư mục canonical: `packages/rule-engine/`. Chỉ chạy authority/server. Game module truyền state, catalogue, handler registry và quy tắc domain của chính game. Không truyền callback, hidden state, raw card definitions hay continuation frame cho browser. GameHub vẫn chỉ đọc metadata và tải đúng runtime sau join được xác thực.

## Module và contract

| File | Trách nhiệm |
|---|---|
| `programs.js` | Compile chương trình JSON schema 1, kiểm tham chiếu handler/program; DAG tĩnh, bounded stack và step count; continuation có owner, choice id, options riêng tư. |
| `content-catalog.js` | Registry danh mục định nghĩa versioned, ability trigger -> compiled program, liên kết đến collection khác, asset ID allowlist và domain validator; trả bản copy. |
| `resources.js` | Tài nguyên nguyên có min/max, batch delta kiểm tất cả rồi mới trả state; phí trùng resource cộng gộp. |
| `card-zones.js` | Card instance ID duy nhất thuộc đúng một zone; move/draw/top, shuffle và chọn random từ tập hợp lệ theo thứ tự nguồn; projection public/owner/count/hidden. |
| `phase-cycle.js` | Round stages, per-seat turn stages, dynamic order, active/completed, enter-undo policy, giới hạn vòng và terminal. |
| `game-adapter.js` | Factory `createProgramGame`, nối các primitive vào `createEngine`; authority validate legal targets/costs, authorize actor/phase, charge cost, dispatch program, pause/resume, undo, terminal. |
| `index.js` | Public authority exports; không phải runtime browser. |

### Chương trình hiệu ứng

Catalog: `{schemaVersion:1,id,version,programs:{programId:[step,...]}}`.

- `apply`: gọi handler tin cậy đã đăng ký; nhận draft `state`, binding `{actorId,input,iteration?,choice?}`, args, `sample`, `emit`, `reject`, `lock(reason)`; handler đồng bộ, không return giá trị. `lock` cho phép policy động từ phase cycle khóa transaction trước khi chuyển pha khi commit. Handler không tạo/RNG trực tiếp ngoài ledger, không tự gọi network, IO hoặc client UI.
- `call`: gọi program đã compile; `branch`: predicate tin cậy quyết định nhánh; `each`: đóng băng danh sách JSON lấy từ resolver, xử lý lần lượt trong cùng workflow (không sinh thêm phần tử từ thay đổi trong quá trình xử lý).
- `choose`: resolver trả `ownerId`, các option `{id,label,data?}`; chương trình continuation nhận option đã chọn. Tạm dừng authority tại choice; `undo` (allow/lock) explicit, `single` auto/prompt và `empty` skip/reject explicit. Chỉ owner thấy id/label, không thấy data/private binding/frames. Choice nested dùng program stack và các choice ID riêng. Sau undo, choice trước đó khôi phục bằng engine snapshot. Nếu domain cho phép state thay đổi bởi nguồn khác khi đang chờ, adapter cần revalidate choice phù hợp (mẫu factory hiện chặn action khác khi chờ).
- `lock`: barrier tường minh; bất kỳ barrier trong transaction khiến undo policy lock. Không suy diễn roll là lock. Mọi bước chưa chạy khi pause được giữ authority-side. Không có arbitrary JS trong JSON; reject program/handler reference lỗi, cycle, quá depth/step/list/choice limit.

### Action và projection

`createProgramGame({actors,initialState,programs,actions,offers,validate,project,terminal,authorizeAction,allowUndo,resources?,randomIndex})` trả chuẩn engine (`dispatch/view/history/checkpoint`) dùng được bởi room release registry. Không tự xuất bản game. Action definition `{kind,label,description,offer,program,target:'none'|'id',undo:'allow'|'lock'}`. Offer resolver từ bản copy domain state trả `{enabled,targets:[{id,label}],costs:[{actorId,resourceId,amount}]}`; chi phí chỉ giảm tài nguyên, kiểm đủ trước thực thi. `ANSWER_CHOICE` phải đúng top choice/owner/option, payload exact. `UNDO` cần domain policy và engine top owner/checkpoint; terminal khóa hết action. `project` của adapter chỉ gửi world view đã lọc riêng theo người chơi, `legalActions`, `pendingChoice`, `canUndo`, `terminal`. Cost events mặc định private cho owner account là seat, không lộ số dư người khác; tài nguyên công khai/đội cần game emit chính sách public phù hợp. Mọi phát hiện validation fail trước commit hủy chi phí, state, RNG record và event.

### Data mở rộng

Content catalog `{schemaVersion:1,gameId,version,collections:{collectionId:[definition,...]}}`. Definition gồm `{id,label,abilities:[{id,trigger,program}]}` và tùy chọn `description,assetId,references,data,tags`. `triggerIds`, `assetIds`, validator domain collection đến từ game release; asset ID phải resolve allowlist, chưa phải kiểm quyền hoặc xác minh nội dung file. Không có ability thiếu program hoặc tham chiếu definition không tồn tại. `triggered(trigger,instances)` thu thập tất cả ability đúng trigger theo thứ tự active instances do authority cung cấp, không có toggle passive trong hàm. Domain adapter còn cần xác định eligibility/condition và thực thi trigger batch phù hợp với thứ tự tác động. Không tự coi tất cả definition trong toàn bộ collection là đang active.

Card zones dùng ID instance, không dùng ID definition thay cho ID instance. Rút bài từ top, transfer/discard; random/free shuffle qua `sample(slot,candidates)` hiện có. Nếu domain RNG đã lộ thay đổi qua undo, core hiện fail closed `RANDOM_SCOPE_CONFLICT`, không đổi thành reroll. Semantic random slot/ordinal do handler game quyết định, phải nằm trong state undo, không dựa vào commandId/target/time. Scope random của từng loại hiệu ứng cần test khi thêm content.

Phase cycle là cấu hình round/turn stage, không áp đặt tên pha hay điều kiện thắng/thua. Adapter thực sự kiểm policy vào pha bằng `lock(reason)` hoặc instruction lock, emit event. `advance` yêu cầu đúng phase hiện tại, giữ completed seat khi reorder; `finish` khóa terminal. Khi giới hạn vòng hết, terminal outcome `round-limit`, game có thể map thành kết quả phù hợp. Game riêng phải quyết định cả thắng/thua, lựa chọn và event trước/sau từng boundary.

## Gate 0.8.0

`npm test`: **45/45 PASS**, 12 bài mới ở `tests/rule-engine.test.mjs`. Kiểm compile/invalid reference/recursion, frozen list/branch, nested continuation hai actor và privacy, auto-single/empty/limit, atomic cost, zones/random/shuffle, phase/reorder, adapter unauthorized/invalid target/undo RNG, transaction reject rollback toàn bộ, undo choice, lock phase+choice, card random không reroll, content/trigger registry, chạy mọi turn đến terminal và khóa action; 33 test GameHub trước đó cũng qua. `npm run build` tạo 12 file allowlisted, không xuất authority packages. Không chạy browser tự động lần này (không thay UI). Các test mới là unit/transaction contract và một test HTTP room thật (metadata test in-memory, không đăng ký game mới vào catalog), không là game mới hoặc một ván DOTW thực.

| Gate | Phạm vi bằng chứng 0.8.0 |
|---|---|
| G01 | PASS generic room/phase/order/terminal contract; DOTW setup thực chưa nối. |
| G02 | PASS sealed selection primitive cũ và pending private choice; modal tay bài DOTW chưa nối. |
| G03 | PASS reorder completed/active và runtime each snapshot; hiệu ứng reveal DOTW chưa nối. |
| G04 | PASS registry trigger lookup/validation, không toggle; passive cụ thể chưa test. |
| G05 | PASS resource/target/authority batch; geometry và luật hành động DOTW chưa nối. |
| G06 | PASS random ordinal qua undo/đổi target, nested choices, random zone; chỉ fixture contract. |
| G07–G08 | PASS policy dynamic lock on phase entry và lock on committed choice; domain card/factory rule chưa nối. |
| G09 | PASS generic ordered execution; trình tự Máy cụ thể chưa test. |
| G10 | PASS random card zone/emit separate events; animation thực của DOTW NOT_RUN. |
| G11–G12 | NOT_RUN UI layout, copy/asset integration; không thay UI/asset. |
| G13 | PASS atomic transaction, permissions, stale/retry tests cũ, terminal; durable/checkpoint/reconnect nhiều thiết bị chưa làm. |

Đây không phải gate PASS toàn bộ DOTW. Không đánh dấu playable khi còn thiếu content, authority rule adapter và runtime được kiểm thử. Mỗi lần thêm definition mới phải chạy catalog validation, handler/interaction tests, end-to-end và gate thiết kế tương ứng.

## Tiếp theo (không tạo game mẫu)

1. Kết nối domain state/geometry, action contract và trigger registry cho những phần thiết kế nguyên bản DOTW do người dùng cung cấp; giữ schema rõ/versioned và gate mở rộng. Không tự tạo bộ luật/nội dung khác thay DOTW.
2. Tích hợp UI riêng của dự án: roster / guidance / map, modal tay bài cùng một selection command, legal target từ server; queue animation trình bày event tự động và trạng thái xử lý từng phe, throttle nhập trong lúc animation. Không nhúng nguồn review cũ hay tài nguyên chưa xác minh.
3. Tích hợp lifecycle qua assembly adapter và release registry: phòng -> setup -> phase -> action -> terminal; xác minh kịch bản thật cho các phần luật nguyên bản đã được triển khai, 2–4 seats, browser thủ công rồi test tự động khi có điều kiện an toàn. Multiplayer trước Solo, không checkpoint/save, không history nâng cao; local/private, không publish.

Hệ thống engine có thể dùng cho game nguyên bản khác sau này, nhưng không tự tạo thêm game trong catalog để thay mục tiêu DOTW.


## Cập nhật 0.9.0

Xem [Board Engine và action targeting](board-engine.md) cho topology/terrain/occupancy/movement/range, per-target cost, guidance metadata và movement action kit. Offer schema mở rộng tương thích 0.8.0; program input có authority quote. 55/55 test PASS của 0.9.0, không thêm game output.


## Update 0.10.0
[Effect engine](effect-engine.md) adds typed domain handlers, safe reference resolution, trigger provider and continuation, sealed selection action, explicit audience and the shared runtime bridge. 72/72 tests. This builds on the existing adapter; no specific game content added.

## 0.17.0 choose-order
Order selection freezes candidates once and locks each committed option before running its child program. Supports nested choices and singleton auto, explicit empty policy and owner-safe projection. See [contract](dotw-ordered-choices.md).
