# Đưa GameHub lên GitHub Pages

> Cách chạy hiện hành (26/12/2026). Phần cũ ở dưới là lịch sử.

```
Khách ──┐
Khách ──┼── trạm chuyển tin (Cloudflare) ── trình duyệt chủ phòng
Khách ──┘   chỉ chuyển tin, không có luật    chạy luật, tự lưu ván
GitHub Pages: phát trang và hình cho mọi người
```

## Cách làm: bấm đúp `deploy.cmd`

Mỗi lần sửa game xong, bấm đúp `deploy.cmd`. File này đưa trạm lên Cloudflare nếu trạm có thay đổi, lưu mã, đẩy lên GitHub, chờ GitHub chạy phép thử và phát trang, rồi mở trang. Phép thử hỏng thì trang cũ giữ nguyên.

**Lần đầu** cần thêm, file sẽ hỏi từng bước:

1. Tài khoản Cloudflare (gói miễn phí) và tài khoản GitHub.
2. Địa chỉ một kho **trống** trên GitHub. Với GitHub Free, kho phải công khai.
3. Tên và email ghi trong lịch sử mã (công khai; nên dùng địa chỉ `noreply` của GitHub).
4. Đăng nhập Cloudflare và GitHub khi trình duyệt mở. Wrangler có thể hỏi tên cho địa chỉ `workers.dev`.
5. Trong trang Pages vừa mở: Source → **GitHub Actions**.

Trạm chỉ nhận trang `https://TEN.github.io` của bạn. `relay/deployed.json` ghi bản trạm đã đưa lên; xóa file này thì lần sau trạm được đưa lên lại.

## Từ con số 0

Chuẩn bị (làm một lần, trên trình duyệt):

1. Tạo tài khoản GitHub ở https://github.com/signup và xác nhận email. Tên tài khoản sẽ nằm trong địa chỉ trang: `https://TEN.github.io/KHO/`.
2. Tạo tài khoản Cloudflare ở https://dash.cloudflare.com/sign-up và xác nhận email. Dùng gói Free; không cần mua tên miền hay tạo gì trong trang quản lý.
3. Máy cần Git và Node.js (máy hiện tại đã có Git 2.52 và Node 24).

Chạy lần đầu: bấm đúp `deploy.cmd`, rồi trả lời theo thứ tự.

| Cửa sổ hỏi | Bạn làm |
| --- | --- |
| Địa chỉ kho | Trang tạo kho tự mở. Đặt tên (ví dụ `gamehub`), chọn Public, không thêm README, .gitignore hay license, bấm Create repository. Dán địa chỉ `https://github.com/TEN/KHO` |
| Gõ co để tiếp tục | Gõ `co` nếu đồng ý công khai mã và hình |
| Tên, Email | Tên bất kỳ; email dạng `...@users.noreply.github.com` lấy trong trang vừa mở |
| Đăng nhập Cloudflare | Trình duyệt mở, đăng nhập, bấm Allow |
| Hỏi đăng ký địa chỉ workers.dev | Trả lời đồng ý, nhập một tên ngắn chưa ai dùng |
| Ghi chú cho lần này | Nhấn Enter |
| Đăng nhập GitHub | Đăng nhập trong cửa sổ của Git |
| Chọn xong thì nhấn Enter | Trong trang Pages vừa mở: Source → GitHub Actions, rồi quay lại nhấn Enter |

Đợi tới dòng `XONG`. Nếu dừng giữa chừng, sửa theo dòng `DỪNG` rồi chạy lại; phần đã xong không hỏi lại. Lần đầu lỗi ở bước Pages: chọn Source là GitHub Actions, chạy lại, gõ `co` khi được hỏi "Phát lại trang?". Dán nhầm địa chỉ kho: chạy `git remote remove origin` trong thư mục `product`, rồi chạy lại.

## Cần biết khi chơi

- Chủ phòng giữ trang mở. Đóng nhầm thì mở lại từ "Phòng gần đây"; ván tiếp tục từ bước cuối.
- Muốn nghỉ: "Người chơi" → "Trao quyền". Chủ phòng mất kết nối thì người khác nhận quyền, hoặc quyền tự chuyển trong khoảng một phút.
- Cần ít nhất một người mở trang. Mọi người đều rời thì ván đợi; trạm giữ bản lưu 30 ngày.
- Máy chủ phòng giữ cả bài kín, và bản lưu trên trạm cũng vậy, nên chỉ chơi với người tin nhau.
- Mọi người nên dùng Chrome/Edge 123, Safari 17.2 hoặc Firefox 138 trở lên, vì ai cũng có thể thành chủ phòng.

## Kiểm tra trên máy

`npm run relay:local` mở trạm ở `ws://127.0.0.1:8787`. Build với `RELAY_URL=ws://127.0.0.1:8787` rồi `npm run start:static` thì trang chạy như trên Pages. `start-gamehub.cmd` (4173) vẫn dùng máy chủ trên máy, kể cả khi đã có địa chỉ trạm.

---

# GitHub Pages

User xác nhận chỉ cần thiết kế tương thích GitHub Pages để triển khai sau. Mốc hiện tại chưa có GitHub remote/URL đã xác nhận và không yêu cầu publish trước P0. Khi đến lúc deploy, cần chọn repository GameHub mới sạch, visibility phù hợp quyền/gói GitHub, quyền publish. Không đưa workspace cha hoặc review lên remote.

1. Sau khi user xác nhận tài khoản/repo và quyền, commit product source/docs/tests/workflow (không `dist/`, secrets hoặc file lịch sử). Audit danh sách staged trước khi push.
2. Trong Settings → Pages, chọn GitHub Actions. Workflow `Product checks` chạy test khi push/PR, không deploy. Workflow `Deploy product to Pages (manual)` chỉ chạy thủ công từ `main`; test trước, upload `dist/` duy nhất và deploy thông qua environment `github-pages`.
3. Truy cập URL thực của Pages, kiểm link project path, hash route, điện thoại và desktop. Shell dùng đường dẫn tương đối để hoạt động ở root/project path. Pages là frontend tĩnh; room service triển khai riêng khi P1 được duyệt. Không publish toàn bộ repo/private docs thay cho `dist/`.
4. Giữ version đã nghiệm thu để rollback; không hot-migrate save/room chưa kiểm. Không mua dịch vụ hoặc mở công khai source/tài nguyên khi chưa duyệt.

Official: [Pages overview](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages), [Create Pages site](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site), [Custom workflow](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

0.3.0: npm start khởi động reference server trên 127.0.0.1 với backend lobby trong RAM. npm run start:static kiểm tra môi trường Pages không có API. Pages chỉ nhận dist, không chứa server code; chưa có backend HTTPS triển khai hoặc cấu hình endpoint từ xa. Không expose reference server lên Internet hoặc Tailscale; production transport, persistence và access control cần thiết kế/kiểm tra riêng.
