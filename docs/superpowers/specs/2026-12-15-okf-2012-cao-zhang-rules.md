# OKF 2012 Cao Zhang Rules

Rules for the Identity General Cao Zhang (pack `okf`, year 2012). Written for the `add-general` gate on 2026-12-15; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Cao Zhang (曹彰), title "Yellowed Bearded Man" (黄须儿).
- **Force, HP, gender.** Wei, 4 HP, male (developer's answer, 2026-12-15).
- **Deck.** Identity, add-on pack `okf`, `year: 2012`. Id `cao-zhang`. No counterpart in either deck.
- **Sources.** Wording: English Sanguosha, okf2012-cao-zhang (the data file's English text follows the page with digits and the developer's decisions below). Chinese names: the same page and Baidu Baike.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** The skin and card are crawled from the English Sanguosha page. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Tào Chương |
| Title | Hoàng tu nhi |
| Galloping General | **Tương trì:** Trong giai đoạn rút bài, Tào Chương có thể chọn một trong hai: rút thêm 1 lá bài, nhưng không thể dùng Sát trong lượt này; hoặc rút ít hơn 1 lá bài, được dùng thêm 1 Sát trong lượt, và Sát của ông không bị giới hạn khoảng cách. |

English wording for the data file:

- **Galloping General.** "During his Draw Phase, he can select one of the following options: draw 1 extra card, but he cannot play Sha during this turn; or draw 1 fewer card, and he can use Sha 1 additional time during his turn. Additionally, his Sha have no range restrictions."

New prompts, also drafts for approval:

| Item | English | Vietnamese |
|---|---|---|
| Option 1 | Draw 1 extra card, no Sha this turn | Rút thêm 1 lá bài, không dùng Sát trong lượt |
| Option 2 | Draw 1 fewer card, 1 extra Sha, no range limit | Rút ít hơn 1 lá bài, thêm 1 Sát, không giới hạn khoảng cách |

## Galloping General (将驰)

- **Wording.** "During Cao Zhang's drawing phase, he can select one of the following options: Draw one extra card, but he cannot play Attack cards during this turn. Draw one fewer card, and he can attack an additional time during his turn. Additionally, Cao Zhang's Attacks have no range restrictions."
- **Table.** Optional trigger on his own Draw Phase draw (`atDrawPhase`, once per Draw Phase). No target, no card moved, no Compete, no conversion.
- **Choice.** He may pick option 1, option 2 or neither. With neither he draws normally.
- **Option 1.** He draws 1 extra card, and for the rest of the turn he cannot play a Sha and cannot answer with one.
  - **Play.** The existing turn flag `SHA_FLAGS.none` (Heaven's Justice uses it).
  - **Answer (developer's decision, 2026-12-15).** He also cannot answer with a Sha, for example to a Duel, Barbarians or Coerce. A new turn flag `SHA_FLAGS.noAnswer`, read by the Sha card's own `answerCondition`; engine change: none beyond the flag and that check.
  - **Conversions.** A card played as a Sha counts as a Sha, so it is barred too (a Wine of Gao Shun's, a Dragon Courage card).
- **Option 2.** He draws 1 fewer card. For the rest of the turn:
  - **Extra Sha.** He may play 1 more Sha than usual (`SHA_FLAGS.extraPlay`).
  - **Range.** His Sha have no range restriction (`SHA_FLAGS.anyDistance`), the distance and the attack range alike. Developer's decision: the range part belongs to option 2 only. It does not apply with option 1 or with neither.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** once per Draw Phase, asked as the draw starts.
  - **Draw count.** Option 2 takes the draw count down by 1 and never below 0. If the count is already 0 (for example another skill skips the draw), the skill is not offered.
  - **Turn flags.** They last until the end of that turn and are cleared with the other turn flags.
  - **Already played Sha.** A Sha played earlier in the turn is not undone.
  - **Bots.** Pick option 2 when the hand holds 2 or more Sha and an enemy is out of reach; pick option 1 when the hand holds no Sha; otherwise decline.

## Preview films

- **Source.** `projects/content/preview-films/wei/cao-zhang_galloping-general/`, with `en` and `vi`. The storyboard was approved by the developer on 2026-12-15 (one film, both options as alternative turns).
- **Made up.** Seats Người chơi 1 and 2, a starting hand of 1 Sha, then 2 Sha in the second turn, HP 4, distance 3.
- **Masters.** Rendered MP4s go into `assets-src/preview/wei/` with the index entry in the General's own commit.
