# Multiplayer Lab — 0.6.0

## Mục đích/phạm vi

Signal Grid là một kịch bản nguyên bản nhỏ để kiểm thử từ đầu đến cuối: room authority -> engine -> runtime loader -> trình duyệt. Không phải DOTW, không sao chép luật, bản đồ, bài, chữ hoặc artwork của trò chơi khác; không phải bản review HTML bị loại. Đây là fixture tích hợp có UI thật, dùng lại cho automated regression. Chỉ xuất hiện trong server lab local 4174; catalog và release manifest public source/dist không có Signal Grid. Không ghi bất kỳ game release giả cho DOTW.

## Cách dùng

- Windows: bấm đúp start-multiplayer-lab.cmd. Đợi Local Multiplayer Lab: http://127.0.0.1:4174/. Giữ cửa sổ mở.
- Terminal: npm run start:scenario.
- Browser 1: GameHub > Signal Grid - Multiplayer Lab > Multiplayer > tên > Tạo phòng > copy link.
- Browser 2/tab không sao chép sessionStorage (tốt nhất cửa sổ InPrivate hoặc browser khác) mở link, nhập tên và vào phòng.
- Host chọn Chơi khi đủ 2 người và tải đúng runtime. Browser khách tự chuyển vào setup. Mỗi người chọn kín một trạm trực tiếp hoặc trong modal danh sách. Khi đủ hai, tự lật và xử lý từng người, rồi vào action.
- Chơi hết ván; reload cùng tab giữ seat token và lấy lại state từ engine. Đóng phòng do host, có xác nhận; guest điều hướng khỏi game không tự xóa ghế. Host có thể đóng ván đang chơi; không chuyển host tự động. Server dừng thì phòng trong RAM mất.
- GameHub thường trên 4173 vẫn chạy như cũ bằng start-gamehub.cmd; DOTW vẫn ở lobby-only. Không dùng 127.0.0.1 từ điện thoại.

## Kịch bản nguyên bản

Bàn lưới 3x3, chín trạm trống; setup chọn kín một trạm hiệu chỉnh cho mỗi người, được đổi lựa chọn trước khi đủ hai người. Khi lộ lựa chọn, phân công theo thứ tự host/guest. Hai người thay nhau, tối đa 4 lượt, mỗi lượt 2 hành động. Chọn một cách kích hoạt rồi chạm trạm chưa sử dụng:
- Ổn định: nhận 1 tín hiệu.
- Thử tín hiệu: kết quả 0, 2 hoặc 3, seed authority; ngay khi hiện kết quả, animation minh họa event. Mỗi trạm chỉ kích hoạt một lần.
- Kích hoạt đúng trạm hiệu chỉnh của chính mình: thêm 1 tín hiệu. Nếu hai người chọn cùng trạm thì chỉ người kích hoạt nó khi tới lượt mình được bonus.
- Hoàn tác: cùng lượt, trả trạm và hành động; nếu thử tín hiệu lại kể cả đổi trạm, giữ kết quả RNG cơ sở theo logical random ordinal; bonus có thể đổi nếu target đổi.
- Kết thúc lượt: commit lock ngay trước việc đổi lượt; nếu đạt 12 tín hiệu thì cả đội thắng, nếu đã hết 4 lượt và không đạt thì thua. Không hoàn tác qua boundary/terminal. Được kết thúc sớm lượt khi còn hành động.

Lựa chọn luật kịch bản chỉ dùng để dễ kiểm thử, không đề xuất thay đổi luật DOTW.

## Cơ chế dùng chung

```text
create -> pin release (server) -> joined authenticated
                 |                       |
         wait all seats             import exact game
                 |                       |
           host start --------------> runtime mount
                 |
  authenticated command (seat binds actor)
                 |
   engine receipt + projected view/events
                 |
       poll & animate on each client
                 |
        back/reload -> dispose/resume
```

Room service register releases theo gameId/modeId/version và createEngine; chỉ game/mode available có adapter được đăng ký mới được start. Game version do authority chọn lúc tạo, không dùng version client khai. Start host-only/full và idempotent trong RAM; không reset engine nếu retry. Sau start, không nhận khách mới; guest không leave xóa ghế trong lúc ván đang tồn tại, chủ có thể close. Lifecycle waiting/playing là room; terminal ở projected engine state. Một seat = một actor trong lab; mapping controller/faction của game đầy đủ còn phải triển khai.

API chung bổ sung POST /api/rooms/game (roomId, seatToken, afterRevision) trả view + projected events; /api/rooms/command (roomId, seatToken, command: commandId/expectedRevision/kind/payload) trả receipt. Không cho client khai actorId; authority gán seatId. Không đưa seed, checkpoint, token hay ledger vào view. Retry sử dụng cùng command ID; stale revision reject. Runtime được import do receipt đã join, mount khi đang chơi: mount(root,{roomId,sessionId,signal,read,submit}) -> {dispose()}. Không trao seat token trực tiếp qua context; API wrapper xác thực mỗi request. Route abort dừng polling/animation, không hủy state. Animation không có quyền commit. Public runtime không phải ranh giới bảo mật, chỉ là loading gate.

Lab tests/scenario-server.mjs phục vụ makeup catalog/manifest/entry bằng allowlist riêng, không copy fixture vào dist, bình thường Pages 404. Server standard/local static/lobby không register adapter này. Cùng Node HTTP loopback, no-store, chống cross-origin, room memory; chưa phải backend production. Game state poll khoảng 600ms + queue animation, lobby poll 1.5s. Không WSS, storage, TTL, reconnect khác tab/thiết bị, host migration, durable receipt, replay import/export, anti-cheat production. Khi mất response trước khi reload, giữ command ID trong mounted runtime; reload chỉ phục hồi state đã commit, không khôi phục command pending. Không kiểm thử điện thoại vật lý hoặc mạng từ xa.

## Regression

- G01: PASS phòng/lobby/start/setup nhỏ/turn fixture; DOTW setup/Solo NOT_RUN.
- G02: giữ projection core đã test; lab không có bài kín; DOTW NOT_RUN.
- G03/G04/G09: NOT_RUN, chưa có adapter gameplay tương ứng.
- G05: PASS legality, tài nguyên hành động/trạm fixture; AP/item/geometry DOTW NOT_RUN.
- G06: PASS undo giữ kết quả qua target/command ID khác, xen deterministic action (HTTP), đồng bộ 2 tab.
- G07/G08: PASS lock boundary trong lab; phase Máy và lựa chọn ô xây thật NOT_RUN.
- G10: PASS event queue animation thử tín hiệu/trạm trong lab; cơ chế riêng và animation hoàn chỉnh NOT_RUN.
- G11: responsive desktop/mobile viewport lab PASS, UI bàn DOTW NOT_RUN.
- G12: không sửa thuật ngữ, artwork hoặc dữ liệu game DOTW.
- G13: PASS room auth, start idempotency, command owner, stale/retry, resume, terminal win/loss fixture, không lộ token/ledger; durable/recovery/migration NOT_RUN.

0.6.0: Nếu lab 0.1.0-lab đang chạy, đóng cửa sổ server cũ (sẽ mất phòng trong RAM) rồi mở start-multiplayer-lab.cmd lại. Bản Lab 0.2.0-lab setup và ordered resolver, xem [game-flow contract](game-flow-contract.md).
