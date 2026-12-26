# OKF 2015 Zhang Yi Rules

Rules for the Identity General Zhang Yi (pack `okf`, year 2015). Written for the `add-general` gate and confirmed by the developer on 2026-12-24. The slice decisions are in the Zhu Zhi rules.

## General

- **Name.** Zhang Yi (张嶷), title "Strength and Power Surpassing the Ancients" (通壮逾古).
- **Force, HP, gender.** Shu, 4 HP, male.
- **Deck.** Identity, add-on pack `okf`, `year: 2015`. Id `zhang-yi`. No counterpart in either deck.
- **Sources.** English Sanguosha, okf2015-zhang-yi (fetched 2026-12-24), matching the Chinese card.
- **Synergistic Partners.** Not applicable (Identity only).

## Vietnamese (approved by the developer, 2026-12-24)

| Item | Vietnamese |
|---|---|
| Name | Trương Nghi |
| Title | Thông tráng du cổ |

- **Vũ nhung:** "Một lần mỗi giai đoạn ra bài, Trương Nghi có thể chọn 1 người chơi khác để hai bên cùng lật 1 lá bài trên tay. Nếu ông lật Sát và họ không lật Thiểm, ông bỏ lá Sát đó và gây 1 sát thương cho họ. Nếu ông không lật Sát và họ lật Thiểm, ông bỏ lá đã lật và lấy 1 lá bài của họ."
- **Thỉ chí:** "Kỹ năng bắt buộc. Khi Sinh lực của Trương Nghi là 1, mọi lá Thiểm của ông được xem là Sát."

## Warrior's Regret (怃戎)

- **Table.** Used by him, optional, once per Play Phase.
- **Effect.** He and another seat each show 1 hand card. His Sha against anything but a Shan: the Sha is discarded and he deals 1 damage. Anything but a Sha against a Shan: his card is discarded and he takes 1 of that seat's cards.
- **Edge cases.**
  - **Targets.** Any other living seat with a hand card; he needs one too.
  - **Simultaneous.** He picks first, unseen; the target picks without seeing it.
  - **Card taken.** From their hand (face down) or equipment.
  - **Other results.** Nothing happens.

## Determination (矢志)

- **Table.** Compulsory.
- **Effect.** At exactly 1 HP, each Shan in his hand is only a Sha: he cannot dodge with it, and it counts as a Sha when shown.
- **Bots.** They use Warrior's Regret with a card to spare against a foe; as the target they show a Shan only with more than 2 cards.
