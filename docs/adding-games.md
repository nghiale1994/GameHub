# Thêm game vào GameHub

## 1. Bổ sung danh mục (metadata only)

Thêm object vào `src/catalog/games.json`: `id` duy nhất dạng slug, `title`, `description`, `status` (`development`, `planned`, `available`), `modes` gồm `id`, `label`, `availability`, `minPlayers`, `maxPlayers`. Schema v1 strict: không nhúng JS, URL runtime, thông tin phòng, credentials, secret hay nội dung private. Không sửa `index.html`, `app.js` hoặc tạo trang HTML riêng mỗi game. Metadata `development`/`planned` không cho thấy game đã hoạt động.

## 2. Khi game có runtime thật

1. Viết game source độc lập theo contract và version, không import ngược vào hub. Giữ các docs/test/data/assets riêng theo game, không review bản bỏ. Chọn source layout/compiler tại P0.
2. Build entry/chunks/asset đã được duyệt vào release path `games/<gameId>/<version>/`; build foundation hiện đọc file từ `src/` theo allowlist, sẽ tích hợp build game ở mốc tiếp theo. Manifest `src/runtime/releases.json` liệt kê chính xác `gameId`, `version`, `entry` và danh sách `files` gồm entry. Không thêm wildcard hoặc asset không được phép. Không để build game này đi qua đường import tĩnh trong hub.
3. Chỉ chuyển trạng thái metadata sang `available` khi release và room service tương ứng thật sự nghiệm thu. Build từ chối metadata available thiếu runtime và runtime của game chưa available. Chỉ thực sự phát hành bundle sau kiểm quyền. Có thể giữ release cũ thực tế cho phòng/version đang hoạt động; không giữ review tạm trong runtime manifest.
4. Khi create/join room, server xác định `gameId`, version, quyền controller, session; validate và pin. Hub nhận receipt `joined` và mới dùng `createRoomRuntimeLoader`. Client không được chọn file entry từ query/link hay giả receipt. Module `mount` nhận context được phép và trả handle cleanup theo contract sẽ chốt P0/P1. Không gửi full hidden state/tokens vào catalog hoặc bundle. Lazy load không thay thế quyền server.
5. Kiểm thử game riêng (DOTW áp G01–G13), tương tác room, mạng, restart/reconnect, version compatibility, artifact allowlist; kiểm network browser duyệt game A/B nhưng chỉ import bundle đã join, lỗi/hủy không import. Update canonical docs và changelog cùng code.

Mốc hiện tại có metadata DOTW, manifest rỗng và room service reference thật chỉ dùng local. Không có game runtime giả. Thêm policy tùy chọn lobby trong server/lobby-policies.mjs bằng schema integer (id/label/min/max); không thêm logic riêng vào hub. Production adapter phải xác thực các thiết lập và ghim release thật.

## Người chơi và kết nối

Hub đưa cho `mount` trong `context`:

- `players.list()` → `[{ id, displayName, host, status }]`, `status` là `online` hoặc `offline`; `players.get(id)`; `players.watch(fn)` gọi ngay và sau mỗi thay đổi, trả về hàm dừng. Gọi hàm dừng trong `dispose`.
- `host` và `restart` đổi khi quyền chủ phòng đổi: đọc lại mỗi lần dùng, đừng giữ bản sao.

Đây là thông tin của phòng, chỉ để hiển thị. Luật chơi không được phụ thuộc vào nó.

## Ảnh giới thiệu

`media` trong `src/catalog/games.json` là tùy chọn. `cover` hiện trong danh sách game; `shots` hiện ở trang game, mỗi hình có `thumb` và `caption`. Tệp là WebP trong `src/catalog/media/<game>/`: bìa 960x540, hình 1600x900, hình nhỏ 240x135. `sha256` phải khớp tệp, nếu không bản dựng dừng lại.
