# GameHub

Trang chơi board game nhiều người trên trình duyệt: https://nghiale1994.github.io/GameHub/

- **DOTW** — game hợp tác 2–4 người, chọn bản tiêu chuẩn hoặc Critter Moon khi tạo phòng.
- **Mạch Nước** — game hợp tác nhỏ 2–4 người, [luật và cách chơi](docs/waterline.md).

Không cần tài khoản. Trình duyệt của chủ phòng chạy luật và tự lưu ván; trạm Cloudflare trong `relay/` chỉ chuyển tin giữa các máy.

## Chạy trên máy

Cần Node.js 24 (xem `.node-version`). Không có thư viện npm nào phải cài.

```sh
npm test
npm start
```

Mở http://127.0.0.1:4173/. Trên Windows có thể bấm đúp `start-gamehub.cmd`; giữ cửa sổ mở khi chơi.

## Đưa lên trang

Đẩy lên nhánh `main` thì GitHub chạy phép thử rồi phát trang. Phép thử hỏng thì trang cũ giữ nguyên. Trên Windows, `deploy.cmd` làm trọn các bước; xem [hướng dẫn](docs/deployment.md).

## Trong kho có gì

| Thư mục | Nội dung |
| --- | --- |
| `src/hub` | Trang chủ, phòng chơi, kết nối |
| `src/runtime` | Giao diện bàn chơi dùng chung |
| `src/games` | Giao diện và hình của từng game, theo phiên bản |
| `packages` | Bộ máy luật dùng chung và luật từng game |
| `relay` | Trạm chuyển tin Cloudflare |
| `server` | Máy chủ phòng khi chạy trên máy |
| `scripts` | Dựng, phục vụ và đưa trang lên |
| `tests` | Phép thử |

`dist/` do `npm run build` tạo ra theo danh sách cho phép; không sửa tay.

## Tài liệu

- [Kiến trúc](docs/architecture.md) · [Phạm vi](docs/requirements.md) · [Quyết định](docs/decisions.md)
- [Thêm game mới](docs/adding-games.md) · [Đưa lên GitHub Pages](docs/deployment.md)
- [Bộ máy luật](docs/rule-engine.md) · [Bàn cờ](docs/board-engine.md) · [Luồng chơi](docs/game-flow-contract.md)
- [Lịch sử thay đổi](CHANGELOG.md)
