# Board Engine / action targeting — GameHub 0.9.0

Mốc tiếp theo sau [Rule Engine 0.8.0](rule-engine.md). Mục tiêu là domain bản đồ thực, không thêm game/scenario và không tự tạo bộ luật thay DOTW. Không nhập bản đồ, luật, hình, bài hay asset của trò chơi thương mại có sẵn. Các tọa độ/ô kiểm thử chỉ là dữ liệu unit test không được đăng ký trong catalog sản phẩm. Thiết kế bản đồ/asset nguyên bản của người dùng sẽ đi qua cấu hình và validation này.

## Luồng đi từ UI đến authority

```text
 Client: projection of board + legal actions
           |
   Select action -> select highlighted target
           |
   command { kind, targetId, revision }
           |
   Authority checks controller + current phase
           |
   Recompute legal target + path + exact cost
           |
   Atomic charge -> execute program -> validate board
           |
   Commit revision / event / new projection
             |         |
         PIECE_MOVED   undo restores board + AP
```

Client không truyền giá, đường đi hay kết quả RNG. Action schema và quote là do authority sinh từ domain state đang có, không suy từ hình ảnh hoặc ô DOM.

## Các module canonical

| Source | Contract |
|---|---|
| `packages/rule-engine/topology.js` | `compileTopology`, `axialEdges`, `axialDistance`: graph versioned, ID/tọa độ/link explicit, weighted path deterministic. |
| `packages/rule-engine/board-state.js` | `createBoardRules`: terrain/cell state, layered capacity, piece instance/owner/reserve, counters, mutation/query/projection. |
| `packages/rule-engine/board-actions.js` | `createMovementAction`: pair legal move offer + trusted movement effect; route/AP quote, revalidate, event. |
| `packages/rule-engine/game-adapter.js` | Target-specific costs, projection path/description/randomness/undo, atomic cost theo target, server-calculated authority quote trong program input. |
| `tests/board-engine.test.mjs` | 10 tests riêng, gồm real local HTTP integration test với 2 seats. |

### Topology

JSON `{schemaVersion:1,id,version,tiles:[{id,label,terrainId,x,y}],edges:[{id,from,to,kind,cost,bidirectional}]}`. Ô ID và tọa độ duy nhất; tọa độ integer. Link hai chiều hoặc một chiều, `kind` mở rộng theo game, chi phí integer dương. Không suy đoán hàng xóm từ ảnh/UI. `axialEdges` sinh các liên kết liền nhau từ danh sách axial coordinate do game cung cấp, tôn trọng ô khuyết; nó không tự sinh hình dạng map. Grid chữ nhật, map lục giác và link đặc biệt đều có thể khai báo rõ. Không sao chép map cụ thể nào.

`reachable(from,{maxCost,edgeKinds,canTraverse,canStop,costOf,includeOrigin})` dùng shortest path weighted, deterministic tie by tile ID và edge sort; trả `{tileId,cost,path,edgeIds}`. `canTraverse` và `canStop` khác nhau: có thể cho đi qua nhưng không được kết thúc tại ô đó. `path` trả null khi không tới được. `axialDistance` là khoảng cách tọa độ lý tưởng, không phải đường thực hoặc line-of-sight.

### Board state và invariant

`createBoardRules({topology,terrains,pieceTypes,counters,validatePieceData})`. Terrain định nghĩa `{moveExtra,capacities:{layerId:maxSize...}}`. Piece type `{layer,size,terrains:null|[terrainId,...]}`. Counter type `{min,max,visibility:'public'|'private'}`. Không mặc định tên địa hình/phe, số ô, loại quân, sức chứa hay tác động đặc biệt của trò chơi; adapter cung cấp dữ liệu riêng. Piece `{id,definitionId,ownerId,tileId,data}`; `tileId:null` là reserve/off-board. Cell `{terrainId,counters}`. State `{topologyId,topologyVersion,cells,pieces}`. Game release pin cả topology và content version; state kiểm topology ID/version, toàn bộ ô đúng schema, type exists, piece instance ID unique, không vượt sức chứa theo layer, terrain cho phép, counters đúng bounds. Own validator kiểm `data` riêng từng loại quân/kỹ năng.

- `movement` tìm legal destination, dùng link cost + extra terrain + domain extra cost, chặn terrain/occupancy. Mặc định không đi xuyên ô hết sức chứa; `passOccupied:true` chỉ cho phép xuyên khi terrain còn đủ sức chứa tĩnh, vẫn kiểm stop hợp lệ. Domain `canTraverse`/`extraCost` cấu hình điều kiện đặc biệt; không tự suy diễn hành lang, phe, loại địa hình ưu tiên hoặc kỹ năng.
- `move` tìm lại path từ board state và chỉ đi nếu đích hợp lệ, trả state mới/path/cost. `relocate` là primitive dịch chuyển trực tiếp hoặc reserve, vẫn kiểm occupancy/terrain; chỉ dùng trong chương trình hiệu ứng được luật cho phép, không phải command client mặc định. `addPiece/removePiece/setTerrain/setCounter/setPieceData` trả state mới, fail closed khi invariant sai; adapter chịu trách nhiệm hành động và owner permission. Không tự xóa quân khi đổi địa hình khiến chỗ đứng không hợp lệ: phải xử lý đúng sequence riêng của game.
- `queryTiles/queryPieces` hỗ trợ phạm vi theo `steps` (số link), `cost` (chi phí link tĩnh), hoặc `axial` (tọa độ, không coi là đường đi). Bộ lọc tile/piece do domain cung cấp. `axial` không nhận link/obstacle policy để tránh hiểu nhầm LOS; luật tầm đánh/LOS cụ thể cần adapter quyết định. `cost` query không phải movement quote vì chưa cộng terrain/ability cost.
- `project`: tile, links, placed pieces cơ bản; raw piece `data` không trả mặc định, off-board không trả. Counter private không trả mặc định. `visiblePiece`, `pieceData`, `visibleCounter` server quyết định quyền xem; board public mặc định hiển thị mọi quân đang đặt, game có hidden pieces phải cung cấp policy. Legal target/path và event cũng chỉ được cung cấp cho controller được phép, game phải tránh suy luận private info qua blocked path/cost nếu có hidden movement.

### Tích hợp action và guidance

`createMovementAction` trả `{offer,effect}` để đăng ký cùng ID trong `createProgramGame` và `compilePrograms`. Game cung cấp `selectPiece` (chọn instance đang điều khiển), `canControl` (mặc định owner === actor), `policy` (edgeKinds, passOccupied, canTraverse, extraCost, maxCost), resource ID và hệ số phí, account, label. `selectPiece`/policy chỉ đọc board copy, không phụ thuộc AP đã trừ. Offer sinh target route và chi phí; adapter lọc theo AP/đồ; effect tính lại route và so với quote server. Nếu mismatch toàn transaction rollback. `PIECE_MOVED` payload `{actorId,pieceId,from,to,path,movementCost}`. Default event audience chỉ acting actor; game board public có thể khai báo explicit public audience. UI chưa được nối animation ở 0.9.0; event đủ path để trình bày theo thứ tự.

Offer schema mở rộng backwards-compatible:

```text
{ enabled, costs: [base deltas], targets: [
    { id, label, costs?: [additional deltas], path?, description?,
      randomness?, undo? } ], description?, randomness?, undo? }
```

Target projection `costs` là **tổng chi phí thực trả** (base + target add; adapter resource batch cộng gộp cùng account/resource). Chỉ trả target đủ tài nguyên; `enabled` false khi không có đích hợp lệ. `path` là đường đi từ authority, không chấp nhận client quote. `randomness`: `none`, `roll`, `sample`, `conditional`; nếu adapter cũ không khai báo thì `unspecified`. Đây là metadata hướng dẫn, không can thiệp RNG ledger; roll vẫn undoable nếu program/phase/target không khóa. `undo`: `allow` hoặc `lock`; offer/target chỉ có thể củng cố lock, không vô hiệu hóa lock của định nghĩa hay chương trình. Lựa chọn có lock cần hiển thị cảnh báo tương ứng theo UI riêng, không thêm confirmation cho action allow. Program receives `binding.input.authority = {costs,target}` do server sinh lại từ offer, không do client gửi. Action target payload vẫn chính xác `{targetId}` hoặc `{}` cho no-target. Dynamic lock của chương trình trong khi chạy luôn có hiệu lực kể cả guide trước action cho phép undo; domain phải khai báo hint phù hợp các tình huống đã biết trước.

## Kiểm thử và gate

`npm test`: **55/55 PASS**, 10 test board mới + 45 test trước (bao gồm generic engine, room API, Waterline regression). Kiểm: topology schema và duplicate/missing reference, deterministic weighted path, directed bridge, edge filter, transit/stop, axial hole/distance, layered occupancy/terrain/setup, reserve, bounds, movement + weighted terrain + blocker, target range và private projection, per-target AP, spoofed payload/unauthorized, undo board/AP, reject quote mismatch atomic rollback, dynamic guide/base cost/lock, test room HTTP thật 2 clients đồng bộ di chuyển, undo, transfer, terminal. Metadata game phục vụ test chỉ in-memory, không có product release mới. `dist` vẫn 12 file allowlist, không ship authority. Không chạy browser mới vì không sửa UI.

| Gate | Bằng chứng tại 0.9.0 |
|---|---|
| G01 / G13 | PASS room/auth/board lifecycle/terminal qua local HTTP; domain setup DOTW, save/remote vẫn chưa nối. |
| G05 | PASS generic geometry, path, range, target, ownership, terrain, costs, atomic state. Luật di chuyển/target/địa hình cụ thể DOTW chưa triển khai. |
| G06–G08 | PASS movement undo/AP + target lock metadata/authority + regressions RNG/choice/phase từ 0.8. Không suy diễn roll là lock. |
| G10 | PIECE_MOVED event payload/visibility PASS; trình bày animation thật NOT_RUN. |
| G11–G12 | NOT_RUN UI/asset integration; không tạo/chỉnh UI, source review hay asset. |
| G02–G04, G09 | Regression 0.8.0 PASS trong phạm vi primitive/adapter, content/effect cụ thể chưa thay đổi. |

## Mốc tiếp theo

Nối domain effect handlers và UI projection/command bridge vào cùng engine, không tạo game thay thế: action guide / roster / map / hand modal; geometry path và per-target cost; automatic event presentation queue có thời lượng, không dùng animation làm authority; selection/reveal ordering và pending choice. Dữ liệu/skill riêng của DOTW được đưa vào registry theo phần thiết kế nguyên bản của người dùng, qua validation + test tương tác. Sau khi authority và runtime hợp lệ mới đăng ký release DOTW ở room service. Chưa có ván DOTW chạy thật; không coi contract test là game hoàn chỉnh, không publish.


## Update 0.10.0
[Effect engine](effect-engine.md) now uses board operations as checked effect handlers and exposes timed event presentation and a runtime action session. The real game renderer and domain-specific board still remain to be connected.


## Update 0.12.0
[Setup and approved renderer](setup-and-approved-renderer.md) compiles initial placement through board rules and renders explicit axial coordinates/edge markers without deriving adjacency. Selected original terrain PNG masters pinned. No specific map copied or shipped.
