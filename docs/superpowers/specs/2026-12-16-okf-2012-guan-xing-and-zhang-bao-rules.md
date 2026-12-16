# OKF 2012 Guan Xing and Zhang Bao Rules

Rules for the Identity General Guan Xing and Zhang Bao (pack `okf`, year 2012), one card showing two people. Written for the `add-general` gate on 2026-12-16; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Guan Xing and Zhang Bao (关兴 & 张苞), title "General Family's Tiger Sons" (将门虎子).
- **Force, HP, gender.** Shu, 4 HP, male (developer's answer, 2026-12-16).
- **Deck.** Identity, add-on pack `okf`, `year: 2012`. Id `guan-xing-and-zhang-bao`, as `yan-liang-and-wen-chou`. No counterpart in either deck. Roar is Zhang Fei's skill and Fighting Saint is Guan Yu's; both are reused as they are.
- **Sources.** Wording and rulings: English Sanguosha, okf2012-guan-xing-and-zhang-bao (the data file's English text follows the page with digits). Chinese names: the same page and Baidu Baike.
- **Versions.** Baidu lists a later version (a Sha from 2 hand cards), which this slice does not use.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** The skin and card are crawled from the English Sanguosha page. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Quan Hưng & Trương Bao |
| Title | Hổ tử nhà tướng |
| Paternal Souls | **Phụ hồn:** Trong giai đoạn rút bài, Quan Hưng và Trương Bao có thể bỏ qua việc rút bài để lật 2 lá trên cùng của chồng bài rút, và lấy cả hai vào bài trên tay. Nếu hai lá khác màu, họ có Bào hao và Võ thánh cho đến hết lượt. |

English wording for the data file:

- **Paternal Souls.** "They can skip their Draw Phase to flip over the top 2 cards of the draw pile and keep them. If the 2 cards are not the same color, they gain Roar and Fighting Saint for the rest of their turn."

New text, also a draft for approval:

| Item | English | Vietnamese |
|---|---|---|
| Hint | Instead of drawing, flip the top 2 cards and keep them; if they differ in colour, gain Roar and Fighting Saint this turn | Thay vì rút bài, lật 2 lá trên cùng và lấy chúng; nếu khác màu, có Bào hao và Võ thánh trong lượt này |

## Paternal Souls (父魂)

- **Wording.** "Guan Xing and Zhang Bao can skip their drawing phase to flip over the top two cards of the deck. If the two cards are not the same color, they acquire 'Roar' and 'Fighting Saint' for the rest of their turn. Regardless of the result, they keep the cards they revealed."
- **Table.** Optional trigger at his Draw Phase draw (`atDrawPhase`, once per Draw Phase), built from Resurgence's reveal and take. Developer's decision (gap, 2026-12-16): a small engine hook for skills that last until the end of the turn.
- **Sequence.** If he uses it instead of drawing:
  1. The top 2 cards of the draw pile are turned face up for every seat.
  2. Both go to his hand, whatever they are.
  3. If one is red and the other black (as he counts suits), he gains Roar and Fighting Saint for the rest of this turn. Same colour: he gains nothing.
- **Not judgment cards.** The 2 cards are not judgments: Devil, Chastity and the other changers cannot touch them.
- **The granted skills.** They are the existing Roar (no limit on his Sha) and Fighting Saint (a red hand card as a Sha, to play or to answer). They work only this turn and clear when the turn ends, an extra turn included.
- **The hook.** The turn gets an optional list of granted skills and a new effect adds to it; skills in play read it like skills gained for good. The turn is rebuilt on every new turn, so the grant clears itself. Nothing changes for any other game state.
- **Draw count.** It replaces the whole draw, whatever the count; not offered when the draw is skipped (Starvation) or 0.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** once per Draw Phase.
  - **Short draw pile.** The cards are revealed after the usual reshuffle; with fewer than 2 left, he takes what there is and gains nothing unless 2 differ.
  - **Bots.** Always use it.

## Preview films

- **Source.** `projects/content/preview-films/shu/guan-xing-and-zhang-bao_paternal-souls/`, with `en` and `vi`. The storyboard was approved by the developer on 2026-12-16 for this session.
- **Made up.** The cards (a red ♥9 and a black ♠6 Sha), the seats, HP 4.
- **Masters.** The MP4s go into `assets-src/preview/shu/` with the index entries in the General's own commit.
