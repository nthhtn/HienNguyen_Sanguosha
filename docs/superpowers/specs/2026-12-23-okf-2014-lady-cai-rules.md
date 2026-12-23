# OKF 2014 Lady Cai Rules

Rules for the Identity General Lady Cai (pack `okf`, year 2014). Written for the `add-general` gate and confirmed by the developer on 2026-12-23.

## General

- **Name.** Lady Cai (蔡夫人), title "Flower of the River" (襄江的蒲苇).
- **Force, HP, gender.** Qun, 3 HP, female (developer's answer, 2026-12-23).
- **Deck.** Identity, add-on pack `okf`, `year: 2014`. Id `lady-cai`. No counterpart in either deck.
- **Sources.** Wording: English Sanguosha, okf2014-lady-cai (fetched 2026-12-23). Chinese wording: Baidu Baike. A later revision is skipped.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** Skin and card from the English Sanguosha page, with a face crop. No death voice.

## Vietnamese (approved by the developer, 2026-12-23)

| Item | Vietnamese |
|---|---|
| Name | Thái phu nhân |
| Title | Cỏ lau sông Tương |

- **Thiết thính:** "Khi lượt của một người chơi khác kết thúc, nếu người đó không dùng lá bài nào chỉ định người chơi khác, Thái phu nhân có thể rút 1 lá hoặc chuyển 1 lá trang bị của người đó sang khu trang bị của bà."
- **Hiến châu:** "Kỹ năng giới hạn. Một lần mỗi ván, trong giai đoạn ra bài, Thái phu nhân có thể giao toàn bộ trang bị cho một người chơi khác. Người đó chọn: để bà hồi X Sinh lực, hoặc gây 1 sát thương cho tối đa X người trong tầm đánh của mình, do bà chọn. X là số lá đã giao."
  - **Changed after approval.** The developer then chose the receiver as the source of the damage, so "để bà gây" became "gây … do bà chọn".

## Eavesdrop (窃听)

- **Table.** Optional trigger at the end of another player's turn.
- **Effect.** Draw 1 card, or move 1 of their worn cards into her empty matching slot.
- **Edge cases.**
  - **Targeting.** Only a card whose chosen targets include another player counts. Barbarians, Arrows, Harvest and skills do not.
  - **When.** Asked as that player's End Phase begins.
  - **Slot.** A card whose slot she already fills cannot be moved.
  - **Bots.** Take a foe's equipment, else draw.

## Surrender (献州)

- **Table.** Limited skill, used in her Play Phase with at least 1 worn card.
- **Effect.** All worn cards go to another player's hand. That player chooses: she recovers X HP, or they deal 1 damage to each of up to X players in their attack range, chosen by her. X is the number of cards.
- **Edge cases.**
  - **Source.** The receiver deals the damage.
  - **No one in range.** She recovers the HP.
  - **Order.** Damage goes in turn order from the receiver.
  - **Bots.** Used when 2 HP down, with an ally to receive the cards.
