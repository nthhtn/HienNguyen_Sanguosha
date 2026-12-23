# OKF 2014 Han Hao and Shi Huan Rules

Rules for the Identity General Han Hao & Shi Huan (pack `okf`, year 2014). Written for the `add-general` gate and confirmed by the developer on 2026-12-23.

## General

- **Name.** Han Hao & Shi Huan (韩浩&史涣), title "King's Main Army" (中军之主).
- **Force, HP, gender.** Wei, 4 HP, male (developer's answer, 2026-12-23).
- **Deck.** Identity, add-on pack `okf`, `year: 2014`. Id `han-hao-shi-huan`. No counterpart in either deck.
- **Sources.** Wording: English Sanguosha, okf2014-han-hao-and-shi-huan (fetched 2026-12-23). Chinese wording: Baidu Baike. A later revision is skipped.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** Skin and card from the English Sanguosha page, with a face crop. No death voice.

## Vietnamese (approved by the developer, 2026-12-23)

| Item | Vietnamese |
|---|---|
| Name | Hàn Hạo & Sử Hoán |
| Title | Trung quân chi chủ |

- **Thận đoán:** "Khi lá bài cơ bản đen của Hàn Hạo & Sử Hoán bị bỏ vào chồng bỏ, họ có thể đặt nó làm Binh Lương Thốn Đoạn lên một người chơi khác."
- **Dũng lược:** "Khi giai đoạn phán xét của một người chơi khác trong tầm đánh của họ bắt đầu, họ có thể bỏ 1 lá trong khu phán xét của người đó, coi như dùng Sát lên người đó. Nếu Sát này không gây sát thương, họ rút 1 lá."

## Reckless Abandon (慎断)

- **Table.** Optional trigger when a black Basic card of theirs is discarded from hand or equipment.
- **Effect.** The card is placed in another player's judgment area as Starvation.
- **Edge cases.**
  - **Distance.** Any distance.
  - **Target.** A living seat without a Starvation that may be targeted by it.
  - **Cause.** A cost, the Discard Phase or another player's discard. A card used or lost when a seat is cleared does not count.
  - **Count.** One ask per card.
  - **Bots.** Place it on the foe with the fewest cards.

## Bold Strategy (勇略)

- **Table.** Optional trigger when the Judgment Phase of another seat in attack range begins and it holds a judgment card.
- **Effect.** Discard 1 of those cards; it counts as a Sha on that seat. If the Sha deals no damage, draw 1.
- **Edge cases.**
  - **Sha.** No card, no suit or colour, not counted against the Sha limit.
  - **Frequency.** Once per Judgment Phase.
  - **Targeting.** A seat that cannot be the target of a Sha is not offered.
  - **Bots.** Used on foes only.
