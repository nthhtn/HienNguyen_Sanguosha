# OKF 2014 Zhang Song Rules

Rules for the Identity General Zhang Song (pack `okf`, year 2014). Written for the `add-general` gate and confirmed by the developer on 2026-12-23.

## General

- **Name.** Zhang Song (张松), title "Awaiting with Treasure for a Worthy Match" (怀璧待凤仪).
- **Force, HP, gender.** Shu, 3 HP, male (developer's answer, 2026-12-23).
- **Deck.** Identity, add-on pack `okf`, `year: 2014`. Id `zhang-song`. No counterpart in either deck.
- **Sources.** Wording: English Sanguosha, okf2014-zhang-song (fetched 2026-12-23). Chinese wording: Baidu Baike.
- **Conflict settled.** The English page speaks of turns, the Chinese of the Play Phase. The developer chose the Play Phase.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** Skin and card from the English Sanguosha page, with a face crop. No death voice.

## Vietnamese (approved by the developer, 2026-12-23)

| Item | Vietnamese |
|---|---|
| Name | Trương Tùng |
| Title | Hoài bích đãi phượng nghi |
| Keen Insight | **Cường thức:** Khi giai đoạn ra bài của mình bắt đầu, Trương Tùng có thể lật mở 1 lá bài trên tay của một người chơi khác. Trong giai đoạn này, mỗi khi ông dùng một lá bài cùng loại, ông có thể rút 1 lá bài. |
| Image Offering | **Hiến đồ:** Khi giai đoạn ra bài của một người chơi khác bắt đầu, Trương Tùng có thể rút 2 lá bài rồi giao 2 lá bài cho người đó. Nếu người đó không giết được ai trước khi giai đoạn đó kết thúc, Trương Tùng mất 1 Sinh lực. |

## Keen Insight (强识)

- **Table.** Optional trigger at the start of his Play Phase; a second optional trigger on each use.
- **Effect.** A random hand card of a picked seat is shown. In that phase, using a card of its type draws 1.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Types.** Basic, Tool, Equipment.
  - **Empty hands.** Not offered when no other seat holds a hand card.
  - **Answers.** A card he uses as an answer in his Play Phase counts; a Sha played to a Duel does not.
  - **Bots.** Always used, on the seat holding the most cards.

## Image Offering (献图)

- **Table.** Optional trigger at the start of another seat's Play Phase.
- **Effect.** He draws 2 and gives 2 cards (hand or equipment) to that seat. When that phase ends, he loses 1 HP unless that seat killed someone in it.
- **Edge cases.**
  - **Skipped Play Phase.** Not offered.
  - **That seat dies in its phase.** No HP is lost: its phase does not end.
  - **Kill.** The elimination's killer is that seat.
  - **Bots.** Only for an ally, while he has 3 HP or more.
