# OKF 2013 Guo Huai Rules

Rules for the Identity General Guo Huai (pack `okf`, year 2013). Written for the `add-general` gate on 2026-12-18; the developer confirms the block with "Correct" before any code.

## General

- **Name.** Guo Huai (郭淮), title "Seeking Harmony" (垂问秦雍).
- **Force, HP, gender.** Wei, 4 HP, male (developer's answer, 2026-12-18).
- **Deck.** Identity, add-on pack `okf`, `year: 2013`. Id `guo-huai`. No counterpart in either deck.
- **Sources.** Wording: English Sanguosha, okf2013-guo-huai (fetched 2026-12-18). Chinese names: the same page.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** Skin and card from the English Sanguosha page (2026-12-21, see `assets-src/generals/`), with a face crop for the phone board. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (approved by the developer, 2026-12-18)

| Item | Vietnamese |
|---|---|
| Name | Quách Hoài |
| Title | Trấn giữ Tần Ung |
| Refined Strategy | **Tinh sách:** Khi giai đoạn bỏ bài của Quách Hoài bắt đầu, nếu trong lượt này ông đã dùng ít nhất X lá bài, ông có thể rút 2 lá bài. X là Sinh lực hiện có của ông khi giai đoạn bỏ bài bắt đầu. |
| Hint | Rút 2 lá bài nếu lượt này bạn đã dùng ít nhất bằng Sinh lực |

English wording for the data file (with digits, and "may" as the developer ruled):

- **Refined Strategy.** "At the beginning of his Discard Phase, Guo Huai may draw 2 cards if he has used at least X cards during his turn, X being his HP at the beginning of his Discard Phase."

| Item | English |
|---|---|
| Refined Strategy hint | Draw 2 cards if you used at least as many cards this turn as your HP |

## Refined Strategy (精策)

- **Wording.** "At the beginning of his discard phase, Guo Huai draws two cards if he has used at least X cards during his turn, X being his health level at the beginning of his discard phase."
- **Table.** Optional trigger at the start of his Discard Phase (`after:PhaseChangedEvent`, `ask`). No engine change: the count is his `CardPlayedEvent`s in the log since the Start Phase of the turn.
- **Effect.** He draws 2 cards when the count is at least his current HP.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency.** Once per turn, as the Discard Phase happens once. If his Discard Phase is skipped, it does not trigger.
  - **Obligation.** Optional, asked first (developer, 2026-12-18). He is asked only when the count already reaches X.
  - **What counts as used.** Every card he plays during his own turn, Play Phase plays and responses alike (developer, 2026-12-18). A card played through a skill conversion counts once, as the card it acts as. Cards discarded, given or set aside do not count.
  - **X.** His HP when the phase begins; with 0 HP or less he is not in play, so X is at least 1.
  - **Bots.** Use it whenever offered.

## Preview films

- **Source.** `projects/content/preview-films/wei/guo-huai_refined-strategy/` with `en` and `vi`. The storyboard was approved by the developer on 2026-12-18 for this session.
- **Made up.** The cards (♠7, ♥3, ♣9), HP 3, the hand of 4, the draw of 2.
- **Masters.** The rendered MP4s are in `assets-src/preview/wei/` with the index entry in the General's own commit.
