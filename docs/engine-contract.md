# P0 — Engine reference 0.4.0

## Mục tiêu

Lõi giao dịch dùng chung, không phụ thuộc DOM, room service hay nội dung game. Phiên bản này là **spike kỹ thuật P0**, không phải bản gameplay DOTW hoặc đặc tả luật cuối cùng. Chỉ adapter kiểm thử tổng hợp (tài nguyên, lựa chọn, kết quả ngẫu nhiên) để kiểm tra cơ chế. Không có board, bộ bài, hình ảnh, hay luật của một game thương mại trong core/fixture. Không có game runtime được phát hành.

```text
Authenticated room authority (future)
                 |
      controllerId + command
                 |
     validate / authorize / revision
                 |
    Game-specific adapter (not built)
                 |
    candidate state + events + RNG
                 |
         invariant validation
                 |
      atomic in-memory commit
       /        |           \
  receipt    journal    projected view
                 |
      UI event queue (future)
```

## Module và contract

- packages/engine/codec.js: JSON canonical subset (key order, safe integers, plain data only, no executable data, cycles, sparse arrays or prototype keys). Chưa có manifest hash chain, signed checkpoint.
- packages/engine/index.js: createEngine({initialState, adapter, randomIndex}). Adapter synchronous/trusted/deterministic: validate(state) === true, authorize({state,context,command}) === true, reduce({state,context,command,sample,emit,reject}) -> {state,undo}, project(state,controllerId), canUndo(...). Không gọi HTTP, DOM, timer hoặc randomness tự do trong adapter.
- command chính xác {commandId,expectedRevision,actorId,kind,payload}. Controller phải được transport xác thực ngoài command. Authority gọi dispatch(controllerId,command); UI không được tự gửi controllerId đáng tin. advance(command) là nội bộ, actorId=null; mẫu này chỉ dùng cho ranh giới khóa.
- validate toàn bộ candidate, events, random records trước commit. Lỗi giữ nguyên revision, state, journal, receipts, ledger. Receipt tối thiểu, không kèm state private; retry cùng controller và envelope trả receipt đã commit, đổi payload/revision dưới cùng ID bị từ chối. Không có retry guarantee khi tiến trình mất.
- view(controllerId), history(controllerId,afterRevision) chỉ trả projection và event công khai/đúng controller. Xác thực controller và kiểm quyền xem là trách nhiệm coordinator; không expose các method raw qua HTTP. Adapter chịu trách nhiệm không phát nội dung riêng trong public event. Event ID revision:index; UI tương lai chạy animation trên event, không thay đổi state/RNG.
- checkpoint(): snapshot **private của authority** gồm state, revision, journal, undo stack, receipts, ledger. Chưa có import/restore/save format, encryption, storage, replay/hash-chain, pruning hay kiểm tính toàn vẹn. Không gửi checkpoint đến client.
- packages/engine/reference-rng.node.js: thử nghiệm Node HMAC-SHA256 theo epoch + logical slot và bound, rejection sampling không modulo bias; 32 byte seed CSPRNG. Đây là HMAC_SHA256_SLOT_V0 riêng cho spike, không thay D06 HMAC counter được đề xuất. Chưa ghim làm RNG production, chưa có browser provider hay lược đồ seed save. Provider phải deterministic/pure đối với input.

## Undo / RNG

```text
Rev 1: Action A   -> result X, state S1
Rev 2: UNDO A    -> state S0, ledger X kept
Rev 3: Action B  -> no random
Rev 4: Retry A   -> same X, not a new sample
Rev 5: BOUNDARY  -> clear undo stack / new epoch
Rev 6: UNDO      -> rejected
```

- Adapter phải khai báo chính sách từng transaction: allow (undoable), lock (clear undo stack, next epoch). Core không suy diễn tác vụ game. Undo là command mới; snapshot nội dung quay lại, revision + journal tăng; chỉ top transaction cùng controller/actor, và adapter canUndo xác nhận. Không xóa event đã lộ.
- sample(slot, candidates) dùng semantic logical slot do **adapter** gán (không lấy commandId, thời gian hoặc tên target tùy ý từ client). Giữ record trong ledger khi undo; trả cùng giá trị khi cùng epoch, slot và ordered candidate domain. Candidate thay đổi dù cùng số lượng: reject RANDOM_SCOPE_CONFLICT, không sinh kết quả mới. Từ vòng lock trở đi epoch mới được phép sample mới. Chưa giải quyết identity của tất cả hiệu ứng, đổi target/phạm vi và random thuộc các nhánh khác nhau; adapter phải hoàn tất policy trước gameplay.
- Ranh giới do game adapter quyết định; core chỉ cung cấp lock ngay khi commit (trước animation). Phần đã user chốt: khi bắt đầu bước bài Máy của lượt cũ và khi commit lựa chọn ô xây nhà máy. Chưa triển khai các cơ chế riêng này. Không mở lại giao dịch cũ qua history.
- Tác vụ tự động trong cùng transaction tạo event riêng, vẫn có thể được undo cùng transaction khi adapter cho phép. Reference advance() chỉ dành cho lock boundary. Quy tắc frame stack, nhóm nhiều micro-step tự động + choice, dependency qua người chơi/chọn kín/terminal, hoặc undo đa actor cần đặc tả, không được mặc định tất cả auto effect đều khóa. Không giả định luật game.
- Ledger giữ kết quả và journal giữ thông tin đã phát; không có cơ chế cố xóa tri thức người chơi. Điều chỉnh candidate hoặc cửa sổ khác phải qua quyết định thiết kế.

## P0 gate và tiến độ

| Gate | Mức kiểm tra 0.4.0 |
|---|---|
| G01 Lobby/setup/round | Lobby cũ vẫn PASS; setup/round/solo NOT_RUN |
| G02 lựa chọn riêng | PASS cơ chế projection/choice tổng hợp; game riêng NOT_RUN |
| G03 thứ tự reveal | NOT_RUN |
| G04 passive | NOT_RUN |
| G05 legality/resources | PASS validate/authorize/atomic fixture tổng hợp; AP/item/geometry NOT_RUN |
| G06 undo/RNG | PASS logical slot reuse sau undo, command ID mới, thao tác phi RNG xen giữa; changed domain fail closed. Chưa kiểm hiệu ứng game thật |
| G07 khóa bước Máy | PASS abstraction lock tại commit; phase mapping NOT_RUN |
| G08 commit ô xây | PASS abstraction lock choice; luật xây/điều kiện NOT_RUN |
| G09 trình tự Machine/Factory | NOT_RUN |
| G10 random/death/animation | PASS event/RNG primitive tổng hợp; death, animation NOT_RUN |
| G11 UI map/hướng dẫn | NOT_RUN; không đổi UI |
| G12 thuật ngữ/asset | NOT_APPLICABLE: không sửa asset/text/game rules |
| G13 state/authority | PASS revision, owner, idempotency in-process, private view, deterministic checkpoint, rejection atomicity; durable/replay/recovery/migration/terminal NOT_RUN |

Mốc tiếp theo P0: hoàn tất đặc tả adapter, pending choices, group undo/slot identity, pinned manifest, thật sự chốt authority + persistence; chọn kịch bản Multiplayer nhỏ dựa trên thiết kế nguyên bản/được phép của người dùng, kiểm thử từ đầu đến cuối trước khi nối lobby. Không mở Chơi cho bản fixture kỹ thuật.
