# Game-flow adapter primitives — 0.6.0

## Phạm vi

P1 tăng dần khả năng adapter, chưa phải game DOTW. Source trung lập game nằm trong packages/game-flow/; thành phần này chỉ chạy authority. Kết nối vào state/command/project/validate của engine hiện có. Không import vào hub, không đưa fixture/game code vào dist. Signal Grid Lab 0.2.0-lab thay thế bản lab trước để kiểm thử từ setup đến terminal, không phải bản review cũ của DOTW.

```text
Host START
    |
SETUP: independent private options
    |
   A chooses   B chooses
    |             |
 Public submitted status, private option
    +-------------+
           |
     All submitted
           |
        REVEAL
           |
 Queue (waiting / processing / done)
           |
  Resolve by current ordered actors
           |
  ACTION: commands, resource & RNG
           |
  END TURN: undo barrier
           |
  Next turn / terminal
```

## Primitives

### Sealed choice batch (selection.js)

- createSealedSelection({selectionId,participants:[{actorId,options:[optionId,...]}],allowRevisions}) nhận option ID do adapter authority tạo. Mỗi ID/owner hợp lệ, duy nhất. State JSON riêng của authority.
- submitSealedSelection xác thực phase collecting, selectionId, actorId, option hợp lệ và policy allowRevisions. Không đụng state đầu vào. selectionReady chỉ true khi đủ đáp án. revealSealedSelection chỉ gọi khi tất cả chọn, duy nhất một lần.
- selectionView khi collecting: tất cả thấy status waiting/submitted, chỉ viewer tương ứng thấy option/selected của chính họ. Khi revealed, mọi selected được công khai theo contract của batch này; không dùng nếu game yêu cầu luôn kín. Không gửi raw selection hoặc cả checkpoint.
- Adapter chịu trách nhiệm lock/reveal atomic ở đúng boundary. Lab allowRevisions=true trước khi cả hai submit, commit cuối cùng đồng thời reveal; không có bước xác nhận bổ sung. Đây là lựa chọn lab, không coi là chính sách final cho bài/choice bí mật DOTW.
- Nếu hai browser submit cùng revision, authority serialize và reject stale thứ hai, user thấy thông báo rồi thử lại. Chưa merge đồng thời hoặc retry tự động xuyên revision.

### Ordered resolution (selection.js)

createOrderedResolution -> beginNext -> finishActive -> tiếp tục đến resolutionDone. Entries waiting/processing/done, completed lưu thứ tự thực tế. reorderResolution nhận permutation toàn bộ actor; active vẫn đang xử lý, done không xử lý lại, lượt tiếp theo lấy người waiting mới nhất theo order mới. Có thể dùng nhiều game/hiệu ứng; adapter tự quyết thực thi thay đổi thứ tự, không hardcode tên kỹ năng nào.

Lab xử lý hết sequence setup trong một transaction (các event RESOLUTION_STARTED, CALIBRATION_ASSIGNED, RESOLUTION_COMPLETED), UI đọc event từng nhịp khoảng 420–700 ms, hiển thị trạng thái mỗi người và giữ nút action khóa tới khi queue xong. Lịch sử trình bày thêm dần event đã phát, DOM không làm authority. Sau reload cho phép view cuối đã commit, không phát lại toàn bộ animation cũ. Các engine micro-step dài, choice interruptions, pause/barrier qua action thực và persistence chưa nối vào lab.

### Nested choice stack (choices.js)

- createChoiceStack; pushChoice({choiceId,ownerId,parentId,options}); chỉ quan hệ parent = top, ID duy nhất trong stack.
- answerTopChoice kiểm choiceId/top, đúng owner và option; trả stack mới + answered value cho adapter tiếp tục xử lý. Parent còn pending sau khi child xong.
- choiceStackView chỉ trả top ID/owner/depth; option private chỉ owner. Game phải cấp choiceId unique toàn ván, tái validate option/legal targets khi state đổi. Không tự thực thi hiệu ứng hoặc gộp undo nhiều actor; đây chỉ là stack primitive.
- Đã thử trong engine transaction tổng hợp: child trả lời, parent hiện lại, undo của owner khôi phục pending child, lịch sử không lộ option người khác; người khác không undo được. Chưa có nested-choice UI riêng của một game.

## Lab: setup hiệu chỉnh

- Host bấm Chơi -> cả hai chọn kín một trong chín trạm. Có thể chọn trực tiếp trên lưới hoặc mở modal danh sách trạm; cùng command SELECT_CALIBRATION, không thêm bước confirm. Được đổi lựa chọn khi chưa đủ hai người.
- Đủ hai người: reveal, phân công trạm theo thứ tự host/guest, hiển thị mỗi trạng thái. Hai người có thể chọn chung một trạm; chỉ người sở hữu lượt kích hoạt đúng trạm hiệu chỉnh của mình nhận +1 tín hiệu. Node chỉ được kích hoạt một lần.
- PULSE random base 0/2/3 hoặc STEADY base 1, sau đó bonus +1 nếu đúng trạm. Khi undo và đổi target, base random được giữ nguyên; tổng nhận có thể khác do bonus riêng target, không tạo random mới. Giữ 4 lượt, 2 hành động/lượt, thắng tại end turn nếu đạt 12.
- Lab setup choice và flow là nguyên bản, chỉ để kiểm chứng lớp adapter. Không dùng dữ liệu, map, bài hay artwork của game thương mại. Ngoài lab, DOTW vẫn development/chưa playable.

## G01–G13

| Gate | Kiểm thử 0.6.0 |
|---|---|
| G01 | Lobby, setup riêng lab, turn/terminal lab PASS; DOTW setup/Solo NOT_RUN |
| G02 | PASS projection sealed choice và hai đường chọn modal/grid, không lộ peer selection |
| G03 | PASS ordered resolver reorder trong lúc xử lý (synthetic 4 actor) và UI trạng thái lab; hiệu ứng riêng DOTW NOT_RUN |
| G04 | NOT_RUN passive riêng game |
| G05 | PASS resource/target validation và bonus trạm lab; luật thực NOT_RUN |
| G06 | PASS undo choice frame, RNG base giữ qua đổi target/bonus; các policy identity/domain phức tạp NOT_RUN |
| G07/G08 | PASS abstraction lock; boundary riêng của DOTW NOT_RUN |
| G09 | NOT_RUN machine/factory sequence riêng game |
| G10 | PASS automatic setup presentation queue lab; death/poison/real effects NOT_RUN |
| G11 | PASS lab modal/grid desktop + mobile viewport; UI map DOTW NOT_RUN |
| G12 | Không sửa terminology/asset/data DOTW, không tái tạo nội dung thương mại |
| G13 | PASS authorization/private option/atomic journal/restore pending choice và reconnect cùng tab; terminal lab trước đó; durable/host migration NOT_RUN |

## Còn thiếu

Adapter đầy đủ cho game nguyên bản hoặc nội dung có quyền sử dụng; board geometry, component zones/decks, ability registry và legality từng game, authority migration, durable state/receipt, restore+replay, event cursor đầy đủ, group undo liên effect và các luật choice liên nhiều người cần đặc tả/test, không suy diễn. Multiplayer Lab là reference local, không mở chơi DOTW hay triển khai từ xa.


## Update 0.11.0
The initial faction/organizer selection uses public-selection.js, separate from sealed card commitments. All room participants see selections, exclusive group ownership, and setup readiness; host locks once all selected. [Public setup and view](public-setup-and-game-view.md).
