# OKF 2013 Jian Yong Rules

Rules for the Identity General Jian Yong (pack `okf`, year 2013). Written for the `add-general` gate on 2026-12-18; the developer confirms each block with "Correct" before it is committed.

## General

- **Name.** Jian Yong (简雍), title "Leisurely and Carefree as the Wind" (优游风议).
- **Force, HP, gender.** Shu, 3 HP, male (developer's answer, 2026-12-18).
- **Deck.** Identity, add-on pack `okf`, `year: 2013`. Id `jian-yong`. No counterpart in either deck.
- **Sources.** Wording: English Sanguosha, okf2013-jian-yong (fetched 2026-12-18). Chinese names: the same page.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** Skin and card from the English Sanguosha page (2026-12-21, see `assets-src/generals/`), with a face crop for the phone board. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (approved by the developer, 2026-12-18)

| Item | Vietnamese |
|---|---|
| Name | Giản Ung |
| Title | Ung dung bàn luận như gió |
| Persuade | **Xảo thuyết:** Khi giai đoạn ra bài của Giản Ung bắt đầu, ông có thể đấu điểm với một người chơi khác. Nếu thắng, ông có thể tăng hoặc giảm 1 số mục tiêu của lá bài Cơ bản hoặc Tool không trì hoãn kế tiếp ông dùng trong lượt này. Mục tiêu thêm không bị giới hạn khoảng cách. Nếu thua, ông không thể dùng Tool trong phần còn lại của lượt. |
| Ignore Formalities | **Túng thích:** Mỗi khi Giản Ung đấu điểm, ông có thể lấy lá bài đấu điểm của người thua. |

English wording for the data file (the source text with digits and the rule names of this game):

- **Persuade.** "At the beginning of his Play Phase, Jian Yong can compete with any other character. If he wins, he can increase or decrease the number of targets of his next Basic or non-delay Tool card by 1 for this turn. There are no range restrictions for the extra target. If he loses, he cannot use any Tool cards for the rest of his turn."
- **Ignore Formalities.** "Whenever Jian Yong competes, he can keep the loser's competition card."

New text, a draft for approval:

| Item | English | Vietnamese |
|---|---|---|
| Persuade hint | Compete at your Play Phase start: win, your next card gains or loses 1 target; lose, no Tool this turn | Đấu điểm: thắng thì lá bài kế tiếp được thêm hoặc bớt 1 mục tiêu; thua thì không dùng Tool trong lượt |
| Ignore Formalities hint | Keep the loser's competition card instead of discarding it | Giữ lá bài đấu điểm của người thua thay vì bỏ nó |
| Add Target / Remove Target | Add 1 Target / Remove 1 Target | Thêm 1 mục tiêu / Bớt 1 mục tiêu |

## Persuade (巧说)

- **Vietnamese term.** The glossary's "compete" is "đấu điểm"; the draft's "Đấu" was corrected to it so the glossary test holds.
- **Table.** Optional trigger when his Play Phase begins (`after:PhaseChangedEvent`, `ask`), then the shared compete code (`competeStart`, `competeStep`). Two engine hooks, both opt-in by turn flag, so every other card resolves as before:
  - **Target rewrite.** `REWRITE_TARGETS_FLAG`: while it is set, the turn owner's next Basic or non-delay Tool with chosen targets is not resolved when played. A `PlayCardEffectsEffect`, queued after the card's triggers, resolves it, at the targets in `turn.cardTargets` when a trigger set them (`SetCardTargetsEffect`).
  - **No Tools.** `NO_TOOLS_FLAG`: the turn owner is offered no Tool card for the rest of the turn.
- **Effect.**
  - He competes with another seat that holds a hand card (he needs one too). Win: the rewrite flag is set. Lose, a tie included: the no-Tools flag is set.
  - On the next qualifying card he plays, a choice follows its play: Add 1 Target, Remove 1 Target, or decline. The flag is spent at that point, whatever he picks.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Which cards.** Only a Basic or non-delay Tool he plays in his Play Phase with chosen targets (Sha, Duel, Steal, Break, Coerce, ...), not an answer, and not one with no chosen targets (Peach, Wine, Barbarians, Harvest) (developer, 2026-12-18).
  - **Add.** Any living seat other than the user that is not already a target and that the card is not barred from (an untargetable seat is not offered); no range limit.
  - **Remove.** Only when the card has 2 or more targets; at least 1 stays.
  - **Tools at every target.** (Added 2026-12-21 with Li Ru.) Duel, Steal, Break, Blaze, Ascertain and Ally Far Attack Near now resolve at every target their play carries, so an added target is hit; Coerce takes a pair and is never offered Add or Remove.
  - **When the flag is still up.** If he plays no qualifying card this turn the flag simply ends with the turn.
  - **Tie or no cards.** A tie loses. He is asked only while he and the other seat each hold a hand card.
  - **No Tools.** Bars playing, answering with Wuxie, and converting a card into a Tool, until the turn ends; Sha and other Basic cards are unaffected.
  - **Bots.** Use it with a card of rank 9 or more and a foe holding cards, competing with the foe that has the fewest; Add is always taken, Remove never.

## Ignore Formalities (纵适)

- **Table.** The skill has no trigger of its own: the shared compete code asks the seat before discarding the two competition cards, as the user or as the target (`COMPETE_KEEPER_SKILL`).
- **Effect.** He may keep the loser's competition card: the winner's card is discarded and the loser's card goes to his hand (if it was his own, it just stays in his hand). Declining discards both as always.
- **Edge cases.**
  - **Whose competes.** Any compete he takes part in, his own Persuade or another General's (Heaven's Justice, Rouse the Tiger, Ambush ...).
  - **Two keepers.** If both competing seats hold it, the user of the compete is asked first, and the second is not.
  - **Bots.** Always keep it.

## Preview films

- **Source.** `projects/content/preview-films/shu/jian-yong_persuade/` and `jian-yong_ignore-formalities/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-18 for this session.
- **Made up.** Seats, cards and ranks.
- **Masters.** The rendered MP4s are in `assets-src/preview/shu/` with the index entries in the General's own commit.
