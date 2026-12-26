> **Đưa lên GitHub Pages:** xem [hướng dẫn](docs/deployment.md). Chủ phòng chạy luật trong trình duyệt, trạm Cloudflare trong `relay/` chỉ chuyển tin.

> **0.27.0 (current):** [DOTW Multiplayer Alpha candidate](docs/dotw-multiplayer-alpha.md): local registered DOTW 0.1.0, actual company board, roster, actions, Machine/Factory, terminal and room UI. `npm start` to test locally. Browser/phone QA and complete win playthrough from initial setup still pending; no publication.
# GameHub — Product


> **0.26.0 (previous):** [Company DOTW roster and skills](docs/dotw-company-roster.md): authorized company design; 72 actual defenders (36 pairs), 4 factions, 8 leaders and 27 executable skills; company roster regression and 240/240 tests passing. Synthetic roster moved to test fixtures. Actual board, base actions, machine deck and complete playable DOTW integration remain open.

> **0.25.0 (superseded content milestone):** [DOTW original roster v1](docs/dotw-original-roster.md): 4 factions, 8 leaders, 36 executable original defenders, derived decks, real setup/reveal/choices/mandatory passives and timed hand lifecycle. 209/209 tests PASS. Independently authored provisional balance/content; actual board/actions/machine/outcomes and playable release remain open.

> **0.24.0:** [DOTW roster composition](docs/dotw-roster-catalog.md): catalog-derived public faction/leader options, starting defender decks, setup abilities and public preview/own hand binding. 168/168 tests PASS. Actual independent roster content and full-match release remain open.

> **0.23.0:** [DOTW interactive setup](docs/dotw-interactive-setup.md): opt-in public first-player agreement and actual owned map placement before the first round, with feasibility checks and sequenced events. 162/162 tests PASS. Original domain data and actual full-match release remain open.

> **0.22.0:** [DOTW multiplayer domain composition](docs/dotw-multiplayer-domain.md): catalog-driven owned-hand selection/reveal effects and timed empty-hand fallback, settings-specific machine deck count validation and server release factory. 156/156 tests PASS. Independent original domain content, initial placement, full-match release and real browser/phone QA remain open.

> **0.21.0:** [Automatic decks and outcome checks](docs/automatic-decks.md): authored shared deck resolution, nested decisions and immediate terminal priority. 148/148 tests PASS.

> **0.20.0:** [Action quotes](docs/action-quotes.md): typed prepayment costs/guard/roll facts, atomic resource updates. 140/140 tests PASS.

> **0.19.0:** [Participant lifecycle](docs/participant-lifecycle.md): retirement and terminal interruption. 133/133 tests PASS.

> **0.18.0:** [DOTW mandatory ongoing effects](docs/dotw-passive-sources.md): revealed-card source lifetime, owner/all scope, shared pure quotes and execution, mandatory trigger batches with genuine child choices, redacted event-driven roster. 127/127 tests PASS. Actual original content and full-match release remain open.


> **0.17.0:** [DOTW ordered choices and random hand transfer](docs/dotw-ordered-choices.md): immutable candidate set, irreversible per-option commit, nested resolution, automatic singleton, board choice and timed redacted card-selection/move events. 120/120 tests PASS. Actual domain content and playable release remain open.


> **0.16.0:** [DOTW digital flow authority](docs/dotw-digital-flow.md) adds per-game sealed choice, simultaneous reveal, live ordered reveal jobs, shared guide/hand modal and automatic-turn boundary. 115/115 tests PASS. Actual domain rules, cards and full-match release remain open.


> **0.15.0:** [Extensible rule and effect resolution](docs/extensible-rules.md) adds deterministic passive/conditional queries to the existing program engine and action quotes. 111/111 tests PASS. New rules declare scope, stacking, order, visibility and tests; actual DOTW content remains an open release gate.

> **0.14.0:** [Versioned game assembly and release gate](docs/game-assembly.md) integrates public setup, board, cards, resources, random effects, phase/terminal and viewer-safe events. The existing 2/3/4-seat authenticated HTTP + DOM tests use the assembly directly; 105/105 tests PASS. DOTW original art/view pack (63 approved copies) stays unregistered until its actual original gameplay definitions and end-to-end release are verified. No replacement game.

> **0.12.0:** [Setup assembly + approved asset pack + axial renderer](docs/setup-and-approved-renderer.md): validated board/card/resource setup, public selection finalize integration, timed setup events, 13 exact original locked PNGs, hex/edge view. 86/86 PASS. DOTW remains unregistered/development.

> **0.11.0:** [Public faction setup + reusable game view](docs/public-setup-and-game-view.md): live public allocations, faction-group exclusivity, separate sealed card selection, roster/guidance/map/hand modal and shared event view. 77/77 tests PASS; DOTW remains development.

> **0.10.0:** [Effect engine + runtime action session](docs/effect-engine.md): sealed selection, ordered/live trigger effects, explicit event visibility, random/fixed outcomes, event presentation and action/undo input gate. 72/72 tests PASS. DOTW remains development; no new game/release or rendered UI.

> **0.9.0:** [Board Engine và action targeting](docs/board-engine.md): topology, terrain/layer occupancy, movement/range, per-target AP, guidance metadata và HTTP room integration. 55/55 test PASS. DOTW chưa playable, không thêm game/scenario.

> **0.8.0:** Đã thêm [Rule Engine data-driven dùng chung](docs/rule-engine.md). Không thêm game/kịch bản mới, DOTW vẫn development. 45/45 test PASS. Tiếp tục đúng hướng Multiplayer và local/private.

> **Ưu tiên hiện tại (24/12/2026):** DOTW là game chính người dùng muốn phát triển; Mạch Nước chỉ là game tham chiếu kỹ thuật đã hoàn thành, không thay thế DOTW. Tiếp tục Multiplayer trước, từ phòng đến kết thúc ván, hoãn solo/checkpoint/history nâng cao. Không triển khai công khai theo yêu cầu mới; giữ khả năng host tĩnh. Các luật/nội dung/asset DOTW được triển khai phải là phần thiết kế nguyên bản của người dùng, không tái tạo trò chơi thương mại có sẵn.


Source sạch của nền tảng nhiều game. DOTW là một mục catalog. Phiên bản 0.7.0 có game Multiplayer nguyên bản Mạch Nước chơi hết ván trên local, cùng lobby DOTW development và Multiplayer Lab chạy riêng. DOTW chưa có gameplay; backend production chưa có.

## Chạy local

**Windows:** bấm đúp `start-gamehub.cmd` trong File Explorer để build và chạy server trong cửa sổ riêng. Đợi dòng `Local product site: http://127.0.0.1:4173/`, giữ cửa sổ mở rồi truy cập link. Đóng cửa sổ hoặc Ctrl+C sẽ dừng server và mất phòng RAM. Tiến trình được ChatGPT khởi động trong một phiên công cụ có thể bị dừng sau khi lượt kết thúc.

Yêu cầu Node.js 24.13.0 (xem `.node-version`). Không có dependency npm bên ngoài ở mốc website.

```sh
npm test
npm start
```

Mở `http://127.0.0.1:4173/` sau khi server báo sẵn sàng. Đây là URL local, chỉ truy cập từ PC đang chạy server. Chọn DOTW > Multiplayer > điền tên, số người và số lá bài Máy khó > Tạo phòng > sao chép link mời. Mở bằng browser khác để tham gia bằng tên khác. Nút Chơi vẫn khóa vì chưa có runtime gameplay. Reload trong cùng tab giữ ghế; chủ phòng có thể đóng phòng. npm run start:static chạy bản Pages tĩnh (không API).

`npm run build` tạo `dist/` từ allowlist trong `scripts/build.mjs`. `dist/` là output sinh lại, không chỉnh tay; không đẩy thư mục workbench chứa review lên GitHub.

Thêm game vào `src/catalog/games.json` để xuất hiện trong danh sách, ở trạng thái chưa phát hành. Không cần sửa HTML hoặc router. Khi game được triển khai thật, runtime versioned được đăng ký riêng tại `src/runtime/releases.json` và chỉ load sau khi room service xác nhận join. Xem [cách mở rộng game](docs/adding-games.md).

## Tài liệu canonical

- [Phạm vi hiện hành](docs/requirements.md)
- [Kiến trúc website và ranh giới runtime](docs/architecture.md)
- [Thêm game mới và quản lý bản phát hành](docs/adding-games.md)
- [Kiểm thử](docs/testing.md)
- [GitHub Pages và triển khai](docs/deployment.md)
- [Quyết định sản phẩm](docs/decisions.md)
- [P0 engine contract](docs/engine-contract.md)
- [Multiplayer Lab — cách chơi thử 2 browser](docs/multiplayer-lab.md)
- [Game-flow adapter contract](docs/game-flow-contract.md)
- [Mạch Nước — luật và cách chơi Multiplayer](docs/waterline.md)
- [Changelog](CHANGELOG.md)

Ưu tiên tiếp theo: P0 đặc tả room service dùng chung và Rule Engine DOTW, Multiplayer trước Solo. GitHub Pages triển khai sau theo quyền/nhu cầu người dùng; không cần remote để tiếp tục thiết kế local. Các tài liệu gameplay chi tiết sẽ được chuẩn hóa khi qua P0; không chép bản review cũ vào repository.

## Chơi thử Multiplayer Lab (Windows)

Bấm đúp start-multiplayer-lab.cmd, giữ cửa sổ mở, truy cập http://127.0.0.1:4174/. Chọn Signal Grid - Multiplayer Lab, lập phòng và dùng cửa sổ InPrivate/browser thứ hai để join. Đây là kịch bản kiểm thử nguyên bản, không phải DOTW; không xuất hiện tại GameHub thường 4173 hay dist/GitHub Pages. Xem docs/multiplayer-lab.md.

## Mạch Nước: chơi hết ván (0.7.0)

Mở lại start-gamehub.cmd và http://127.0.0.1:4173/, chọn Mạch Nước, tạo phòng 2–4 người, mở link bằng InPrivate/browser khác. Host start -> chọn chuyên môn kín -> 5 vòng tối đa phục hồi mạng nước -> thắng/thua. Không phải DOTW. Phòng chỉ RAM; đóng server mất ván. Xem [luật và hướng dẫn](docs/waterline.md).
