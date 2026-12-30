# OKF 2013 Zhu Ran Rules

Rules for the Identity General Zhu Ran (pack `okf`, year 2013). Written for the `add-general` gate on 2026-12-21; the developer confirms the block with "Correct" before it is committed.

## General

- **Name.** Zhu Ran (朱然), title "Motionless Commander" (不动之督).
- **Force, HP, gender.** Wu, 4 HP, male (developer's answer, 2026-12-21).
- **Deck.** Identity, add-on pack `okf`, `year: 2013`. Id `zhu-ran`. No counterpart in either deck.
- **Sources.** Wording: English Sanguosha, okf2013-zhu-ran (fetched 2026-12-21). Chinese names: the same page.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** Skin and card from the English Sanguosha page (2026-12-21, see `assets-src/generals/`), with a face crop for the phone board. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (approved by the developer, 2026-12-21)

| Item | Vietnamese |
|---|---|
| Name | Chu Nhiên |
| Title | Đô đốc bàn thạch |
| Nerves of Steel | **Đảm thủ:** Mỗi khi Chu Nhiên gây sát thương, ông có thể rút ngay 1 lá bài và kết thúc lượt hiện tại. Mọi hiệu ứng còn lại bị bỏ qua khi kỹ năng này được kích hoạt. |

English wording for the data file (the source text with a digit):

- **Nerves of Steel.** "Whenever Zhu Ran deals damage, he may immediately draw 1 card and end the current turn. All remaining effects are ignored when this ability is activated."

| Item | English | Vietnamese |
|---|---|---|
| Nerves of Steel hint | Draw 1 card and end the current turn after you deal damage | Rút 1 lá bài và kết thúc lượt hiện tại sau khi bạn gây sát thương |

## Nerves of Steel (胆守)

- **Table.** Optional trigger after damage (`after:DamageDealtEvent`, `ask`). One new engine effect, `EndTurnEffect`, so every other turn runs as before.
- **Effect.** He draws 1 card, then the turn ends at once.
- **`EndTurnEffect`.**
  - The dying rounds that the damage caused and that are still queued are finished first (developer, 2026-12-21).
  - Then everything else still queued is dropped: the rest of a Tool's targets, a Sha's remaining steps, chain waves, later triggers.
  - Cards left in the processing zone go to the Discard Pile.
  - No later phase of that turn runs, not Discard and not End; the next turn begins.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Which damage.** Any damage he deals to another seat, from any source: a Sha, a Duel, a skill (developer, 2026-12-21). Damage to himself does not trigger it. Chain damage he caused counts for each seat it reaches, but only the first is asked since the first use ends the turn.
  - **Whose turn.** Any turn, his own or another seat's: it is the current turn that ends.
  - **Frequency.** Once per damage; the turn ending makes a second use impossible.
  - **Dying.** If the damage put the target at 0 HP, the rescue round and any elimination run before the turn ends, so a death is never skipped.
  - **Bots.** Use it to end a foe's turn, never an ally's; on his own turn only when he holds 1 card or fewer, or the Play Phase is over.

## Preview films

- **Source.** `projects/content/preview-films/wu/zhu-ran_nerves-of-steel/` with `en` and `vi`. The storyboard was approved by the developer on 2026-12-21 for this session.
- **Made up.** Seats, cards, HP and the phase shown.
- **Masters.** The rendered MP4s are in `assets-src/preview/wu/` with the index entry in the General's own commit.
