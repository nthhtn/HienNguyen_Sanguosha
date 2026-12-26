# OKF 2015 Sun Xiu Rules

Rules for the Identity General Sun Xiu (pack `okf`, year 2015). Written for the `add-general` gate and confirmed by the developer on 2026-12-25. The slice decisions are in the Zhu Zhi rules.

## General

- **Name.** Sun Xiu (孙休), title "The Lord of Lost Glory" (弥殇的景君).
- **Force, HP, gender.** Wu, 3 HP, male.
- **Deck.** Identity, add-on pack `okf`, `year: 2015`. Id `sun-xiu`. No counterpart in either deck.
- **Sources.** The Chinese card (YJ407), on English Sanguosha, okf2015-sun-xiu (fetched 2026-12-25).
- **Synergistic Partners.** Not applicable (Identity only).

## Vietnamese (approved by the developer, 2026-12-25)

| Item | Vietnamese |
|---|---|
| Name | Tôn Hưu |
| Title | Di thương cảnh quân |

- **Yến tru:** "Một lần mỗi giai đoạn ra bài, Tôn Hưu có thể yêu cầu một người chơi khác có bài chọn một: bỏ 1 lá bài, hoặc để ông lấy toàn bộ bài trong khu trang bị của họ và ông mất kỹ năng Yến tru đến hết trận."
- **Hưng học:** "Khi bắt đầu giai đoạn kết thúc, Tôn Hưu có thể chọn tối đa X người chơi; lần lượt mỗi người rút 1 lá bài rồi đặt 1 lá bài lên đỉnh bộ bài (X là Sinh lực của ông; nếu đã mất Yến tru, X là Sinh lực tối đa)."
- **Chiếu phược:** "Kỹ năng Chủ công, bắt buộc: Những người chơi cách Tôn Hưu khoảng cách 1 được xem là nằm trong tầm đánh của những người thuộc Ngô khác."

## Banquet of Treachery (宴诛)

- **Table.** Used by him, optional, once per Play Phase, on another seat with a card.
- **Effect.** That seat discards 1 card of its pick (hand or equipment), or gives him all its equipment and he loses this skill for the game.
- **Edge case.** The equipment option is offered only when the seat wears something (a developer call).

## Promote Learning (兴学)

- **Table.** Optional, as his End Phase starts.
- **Effect.** Up to X living seats, himself included, in turn order from him, each draw 1 and then put 1 card (hand or equipment) on top of the Draw Pile. X is his HP, or his maximum HP once Banquet of Treachery is lost.

## Imperial Command (诏缚)

- **Table.** Lord skill, compulsory.
- **Effect.** Each seat at distance 1 from him is in the attack range of every other Wu seat.
- **Engine.** A new `putsInRange` modifier, read by `inAttackRange`.
