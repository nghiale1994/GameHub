# Mạch Nước (Waterline) — bản Multiplayer 1.0.0

Mạch Nước là game chiến thuật hợp tác nguyên bản mới, độc lập với trò chơi thương mại Defenders of the Wild. Không sao chép nội dung luật, nhân vật, map, bài, artwork hay music của trò chơi đó. DOTW vẫn development/lobby-only; không đánh dấu playable giả. Mạch Nước là release thật của GameHub local, không phải Signal Grid Lab, không phải bản review tạm, chưa publish GitHub Pages.

User đã xác nhận chọn hướng game chiến thuật hợp tác nguyên bản dùng chung GameHub (24/12/2026).

## Chơi thử từ phòng tới terminal

1. Nếu GameHub đang chạy bản trước, dừng cửa sổ cũ (mất phòng trong RAM), mở lại start-gamehub.cmd, giữ cửa sổ mở; vào http://127.0.0.1:4173/.
2. Chọn Mạch Nước > Multiplayer; tên, số người 2–4, cường độ bão 1–3. Tạo phòng.
3. Sao chép link gửi người cùng PC; mở browser khác/InPrivate (không clone sessionStorage). Mỗi người nhập tên và join. Đủ số ghế, host bấm Chơi.
4. Mỗi người mở modal chọn kín chuyên môn: Điều hướng, Kỹ thuật hoặc Tiếp vận. Có thể trùng chuyên môn; đổi trước khi tất cả chọn. Khi đủ người game tự lật và phân công theo thứ tự ghế.
5. Mỗi lượt chọn hành động rồi chạm ô hợp lệ (hành động không chọn ô thực hiện ngay). Bảng trái hiển thị đội, AP/vật tư; hướng dẫn giữa giải thích mục tiêu/chi phí; lưới 5x5 chiếm vùng chính. Lượt người khác không thể gửi action.
6. Kết thúc lượt trực tiếp, khóa undo trước bão/chuyển lượt. Qua hết lượt của tất cả người trong vòng, game làm bão rồi vào vòng mới. Đủ mục tiêu khi kết thúc lượt thì thắng; hết vòng 5 không đủ thì thua. Màn hình kết quả cho cả đội; host có thể đóng phòng, người chơi quay về danh sách để lập ván khác.
7. Ván nằm trong RAM. Reload cùng tab lấy state đã commit nếu server vẫn chạy. Không checkpoint/save/import/replay, không modal lịch sử nâng cao; journal internal authority vẫn giữ để undo, idempotency và event presentation.

## Luật nguyên bản của Mạch Nước

Bàn 5x5 gồm hai hồ ở ô số 3 và 23 (index 2,22), trạm gốc ô 13 (index 12), còn lại 22 ô dự án với độ hư hỏng 0,1,2. Hai ô dự án ban đầu ổn định (index 6,18); tất cả đội xuất phát ở trạm gốc, có thể cùng đứng một ô. Kết nối orthogonal, không đi chéo, các hồ/trạm luôn stress 0.

Mục tiêu chung: ít nhất 7 / 9 / 11 ô dự án ổn định tương ứng 2 / 3 / 4 người và có đường liền kề orthogonal toàn stress 0 nối hai hồ. Kiểm điều kiện thắng ở boundary kết thúc lượt, vì vậy có thể undo action trước khi chốt thắng. Tối đa 5 vòng; người chơi theo thứ tự ghế, mỗi lượt 3 AP, vật tư ban đầu 3, tối đa 4. Không tự bỏ lượt, có thể chốt sớm.

| Hành động | Chi phí/hiệu ứng |
|---|---|
| Di chuyển | 1 AP tới ô kề cạnh, không bị cản bởi stress. Điều hướng miễn AP lần di chuyển đầu mỗi lượt. |
| Sửa ổn định | 1 AP + 1 VT, giảm 1 hư hỏng ô dự án tại vị trí hoặc kề cạnh; Kỹ thuật sửa ổn định đầu mỗi lượt giảm 2. |
| Bơm thử nghiệm | 1 AP + 1 VT; giảm ngẫu nhiên 0, 2 hoặc 3 hư hỏng (stress không thấp hơn 0). Kết quả cơ sở có thể được giữ qua undo. |
| Thu hồi vật tư | 1 AP, khi đang đứng ô stress <=1; +1 VT (Tiếp vận +2), cap 4. |
| Hoàn tác | Hoàn lại action, vị trí/AP/VT/role bonus/stress và ordinal chưa chốt. RNG ledger và sự kiện đã phát không mất. |
| Kết thúc lượt | Chốt boundary không thể undo; kiểm thắng, chuyển ghế hoặc bão nếu hết vòng; hết lượt cuối vòng 5 không đạt => thua. |

Bão ảnh hưởng 1–3 ô khác nhau có stress<2, authority chọn random từ danh sách hợp lệ và tăng 1 stress; không ảnh hưởng hồ/trạm. Không có bão sau khi win/loss. UI hiển thị event theo nhịp và khóa action local khi trình bày; state authoritative đã commit. Bơm random semantic slot theo ordinal của hành động ngẫu nhiên trong lượt, không phụ thuộc target hay commandId/timestamp; chèn action không random không thay ordinal, undo giữ kết quả. Tổng giảm stress có thể khác do stress ô khác nhau. Các thiết kế luật/hạn mức riêng này do agent đề xuất cho game nguyên bản để có ván chơi đầu-cuối, chưa kiểm cân bằng rộng.

## Code / architecture

- packages/game-flow/grid.js: grid topology/adjacency/connectivity chung.
- packages/games/waterline/rules.js: original board generation and role/action registry, server-projected legal options.
- packages/games/waterline/authority.js: engine adapter, sealed setup, phases, resources, resolution, terminal/undo/RNG.
- server/game-releases.mjs: registry product release thật kiểm match manifest/capability; server authority load ở Node, browser không tải trước auth join.
- src/games/waterline/1.0.0/{entry.js,style.css}: runtime nhận view/action options, gửi command qua wrapper, polling/animation, không chứa seed/authority logic hoặc code game khác.
- src/catalog/games.json và src/runtime/releases.json là metadata/versioned registry; hub không import tĩnh game. Dist có 12 file allowlist, game authority không publish. GitHub Pages frontend tĩnh vẫn chưa có remote backend.
- Signal Grid chỉ lab 4174, không public; để test isolated, dev lab catalog không liệt kê game product available. Không thêm phiên bản review/historical assets.

## Giới hạn

Multiplayer local cùng PC; chưa hỗ trợ liên thiết bị/remote, Solo, host migration, durable room/save, replay import/export, checkpoint, ranking, sản phẩm production. Không claim đã cân bằng hết độ khó hay gameplay của DOTW. Các test end-to-end HTTP và DOM harness không thay thế kiểm thử browser hình ảnh/thao tác thiết bị thật. Browser test tự động bị security review chặn vì Chromium gọi vendor telemetry ngoài phạm vi ủy quyền local; không chạy lại. Script browser opt-in không nằm trong npm test; cần review privacy/cho phép trước khi thực thi. Chỉ npm test local đã xác nhận; user có thể mở browser bằng cách tự khởi động GameHub. Chưa commit/push/publish.

## Regression

G01 setup/full MP 2–4 PASS trên authority HTTP; 2 seat win/loss, 3/4 seat loss. Solo NOT_RUN.
G02 sealed role setup PASS; no game-specific private hand. G03 ordered reveal và status queue primitive, không có DOTW effect. G04 role perk original PASS (scout/engineer/supply). G05 adjacency/targets/AP/VT PASS. G06 undo/RNG base reuse PASS. G07/G08 end-turn lock PASS primitive, policy bài Máy/ô xây DOTW NOT_RUN. G09 không có bài/nhà máy, bão original PASS; G10 event queue handlers PASS DOM harness, real-browser animation NOT_RUN. G11 map/guidance/roster có source responsive, DOM harness PASS hành động terminal, CSS/viewport chưa xác minh 0.7.0 do browser block. G12 không thay data/assets/thuật ngữ DOTW. G13 auth/receipt/terminal/turn order/reload session ref PASS; durable/remote/recovery NOT_RUN.
