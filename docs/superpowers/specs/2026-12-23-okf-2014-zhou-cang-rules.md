# OKF 2014 Zhou Cang Rules

Rules for the Identity General Zhou Cang (pack `okf`, year 2014). Written for the `add-general` gate and confirmed by the developer on 2026-12-23.

## General

- **Name.** Zhou Cang (周仓), title "Devotion and Dedication" (披肝沥胆).
- **Force, HP, gender.** Shu, 4 HP, male (developer's answer, 2026-12-23).
- **Deck.** Identity, add-on pack `okf`, `year: 2014`. Id `zhou-cang`. No counterpart in either deck.
- **Sources.** Wording: English Sanguosha, okf2014-zhou-cang (fetched 2026-12-23). Chinese wording: Baidu Baike.
- **Synergistic Partners.** Not applicable (Identity only).
- **Bot names.** Zhou Cang left the bot name pool.
- **Art and voice.** Skin and card from the English Sanguosha page, with a face crop. No death voice.

## Vietnamese (approved by the developer, 2026-12-23)

| Item | Vietnamese |
|---|---|
| Name | Chu Thương |
| Title | Phi can lịch đảm |
| Loyal Bravery | **Trung dũng:** Trong giai đoạn ra bài của mình, khi Sát của Chu Thương bị Thiểm của mục tiêu hóa giải, ông có thể giao lá Thiểm đó cho một người chơi khác ngoài mục tiêu. Nếu người nhận không phải Chu Thương, ông có thể dùng thêm 1 Sát lên cùng mục tiêu đó. |

## Loyal Bravery (忠勇)

- **Table.** Optional trigger when his Sha is dodged.
- **Effect.** He gives the Shan card to any living seat but the target; given to another seat, he may use a Sha on the same target.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **When.** Only in his own Play Phase.
  - **The card.** A real Shan card the target played. Eight Trigrams gives no card and a converted card is not a Shan, so neither triggers.
  - **Recipient.** Any living seat but the target, himself included.
  - **Follow-up.** Only when the recipient is not himself. A Sha from his hand, the target still in range; it does not count toward the limit and may repeat.
  - **Bots.** Hands the Shan to an ally when he holds a spare Sha against a foe, else keeps it.
