# OKF 2014 Gu Yong Rules

Rules for the Identity General Gu Yong (pack `okf`, year 2014). Written for the `add-general` gate and confirmed by the developer ("Correct") on 2026-12-23.

## General

- **Name.** Gu Yong (顾雍), title "The Jade Chime of the Temple Hall" (庙堂的玉磬).
- **Force, HP, gender.** Wu, 3 HP, male (developer's answer, 2026-12-23).
- **Deck.** Identity, add-on pack `okf`, `year: 2014`. Id `gu-yong`. No counterpart in either deck.
- **Sources.** Wording: English Sanguosha, okf2014-gu-yong (fetched 2026-12-23). Chinese wording: Baidu Baike 三国杀一将成名扩充包.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** Skin and card from the English Sanguosha page (2026-12-23, see `assets-src/generals/`), with a face crop for the phone board. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (approved by the developer, 2026-12-23)

| Item | Vietnamese |
|---|---|
| Name | Cố Ung |
| Title | Ngọc khánh miếu đường |
| Cautious Action | **Thận hành:** Trong giai đoạn ra bài của mình, Cố Ung có thể bỏ 2 lá bài để rút 1 lá bài. |
| Uphold Unity | **Bỉnh nhất:** Khi giai đoạn kết thúc của mình bắt đầu, Cố Ung có thể lật mở toàn bộ bài trên tay. Nếu tất cả cùng màu, ông có thể chọn tối đa X người chơi, mỗi người rút 1 lá bài. X là số lá bài trên tay ông. |

## Cautious Action (慎行)

- **Table.** Active in his Play Phase, any number of times, cost 2 cards.
- **Effect.** He discards 2 cards and draws 1.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Cost.** Hand or equipment. Not offered with fewer than 2 cards.
  - **Frequency.** No limit per turn.
  - **Bots.** Only while the hand is 2 or more over his HP, paying the least useful cards.

## Uphold Unity (秉壹)

- **Table.** Optional trigger when his End Phase begins (after his Discard Phase).
- **Effect.** He shows all his hand cards. If they are all one colour, he picks up to X seats and each draws 1 card.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Colour.** Red (heart, diamond) or black (spade, club).
  - **X.** The number of cards shown, capped by the living seats. He may pick himself.
  - **Empty hand.** Not offered.
  - **Mixed colours.** The hand is shown and nobody draws.
  - **Order.** The picked seats draw in turn order, starting with his own.
  - **Bots.** Always used; he picks himself and allies, fewest cards first.
