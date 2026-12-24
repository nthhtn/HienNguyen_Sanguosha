# OKF 2015 Cao Xiu Rules

Rules for the Identity General Cao Xiu (pack `okf`, year 2015). Written for the `add-general` gate and confirmed by the developer on 2026-12-25. The slice decisions are in the Zhu Zhi rules.

## General

- **Name.** Cao Xiu (曹休), title "Thousand Mile Rider" (千里骐骥).
- **Force, HP, gender.** Wei, 4 HP, male.
- **Deck.** Identity, add-on pack `okf`, `year: 2015`. Id `cao-xiu`. No counterpart in either deck.
- **Sources.** The Chinese card (YJ402), on English Sanguosha, okf2015-cao-xiu (fetched 2026-12-25).
- **Synergistic Partners.** Not applicable (Identity only).

## Vietnamese (approved by the developer, 2026-12-25)

| Item | Vietnamese |
|---|---|
| Name | Tào Hưu |
| Title | Thiên lý kỳ câu |

- **Thảo tập:** "Một lần mỗi giai đoạn ra bài, sau khi Tào Hưu dùng một lá bài chỉ định một người chơi khác làm mục tiêu duy nhất, ông có thể lật 1 lá bài trên tay người đó đến hết lượt, và trong lượt này có thể dùng lá đó như bài trên tay mình. Khi lượt kết thúc, nếu người đó vẫn còn giữ lá này, Tào Hưu mất 1 Sinh lực."

## Trap (讨袭)

- **Table.** Optional, once per Play Phase, after a card of his names one other seat alone, that seat holding a hand card.
- **Effect.** A card of that hand, picked unseen (at random), is shown. It stays where it is, and he may use it this turn as his own.
- **Use, not play.** It answers a Sha (as Shan), Coerce or a rescue, not a Duel, Barbarians or Hail of Arrows.
- **Not for.** Discards, gifts or another skill's material.
- **Penalty.** He loses 1 HP if that seat still holds it as the turn ends.
- **Engine.** `Turn.borrowed` and `BorrowCardEffect`.
