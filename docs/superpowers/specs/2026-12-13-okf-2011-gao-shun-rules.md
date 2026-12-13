# OKF 2011 Gao Shun Rules

Rules for the Identity General Gao Shun (pack `okf`, year 2011). Written for the `add-general` gate on 2026-12-13; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Gao Shun (高顺), title "Attacks Never Overcome" (攻无不克).
- **Force, HP, gender.** Qun, 4 HP, male (developer's answer, 2026-12-13).
- **Deck.** Identity, add-on pack `okf`, `year: 2011`. Id `gao-shun`.
- **Sources.** Wording: English Sanguosha, okf2011-gao-shun (the data file's English text follows the page and the developer's decisions below). Chinese names: the same page.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** None yet: placeholder portrait.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Cao Thuận |
| Title | Công vô bất khắc |
| Ambush | **Hãm trận:** Trong giai đoạn ra bài, mỗi lượt một lần, Cao Thuận có thể đấu điểm với một người chơi khác. Nếu thắng, cho đến hết lượt, Sát của ông vào người đó bỏ qua giáp và tầm, và không tính vào giới hạn số Sát. Nếu không thắng (hòa tính là thua), ông không thể đánh Sát trong lượt này. |
| Forbid Drink | **Cấm tửu:** Mọi lá Tửu của Cao Thuận đều được coi là Sát, và ông không thể dùng chúng như Tửu. |

English wording for the data file:

- **Ambush.** "Once per turn, during his Play Phase, he can compete with another character. If he wins, until the end of the turn his Sha at that character ignore its armor and distance and do not count toward his Sha limit. If he does not win (a tie is a loss), he cannot play a Sha this turn."
- **Forbid Drink.** "All of his Wine cards count as Sha, and he cannot use them as Wine."

New texts, also drafts for approval:

| Item | English | Vietnamese |
|---|---|---|
| Compete pick | Choose a seat to compete with | Chọn một người chơi để đấu điểm |
| Compete outcome, won | {user}'s Slash at {target} ignore armor and distance and are not limited this turn | Sát của {user} vào {target} bỏ qua giáp và tầm, và không bị giới hạn trong lượt này |
| Compete outcome, lost | {user} can't play a Slash this turn | {user} không thể đánh Sát trong lượt này |

## Ambush (陷阵)

- **Wording.** "Once per turn, Gao Shun can compete with any player. If he wins the competition, he can ignore the target's armor and distance limits, and Gao Shun has no attack limit against the player during this turn. However, if he loses, Gao Shun cannot attack at all during this turn."
- **Table.** Active skill, `usesPerTurn` 1, in his Play Phase, optional, with a Compete as Heaven's Justice has. Developer's decisions: against the opponent only; Sha at others as normal; a loss forbids playing a Sha as an attack, not answering with one.
- **Condition.** He has a hand card and another living seat has one.
- **Compete.** Each picks a hand card face down; both are shown and discarded; he wins only with a strictly higher rank, so a tie is a loss.
- **Win.** For the rest of the turn, against that opponent only:
  - **Armor.** His Sha ignore its armor, the way Black Pommel does (a skill that acts like armor, such as Yu Jin's Heavy Resolve, is not bypassed).
  - **Distance.** His Sha may target it at any distance.
  - **Limit.** His Sha at it are not counted toward his one Sha a turn, and may be played after the limit is reached with Sha at others. Sha at other seats follow the normal rules.
  - **Earlier Sha.** A Sha played before the Compete keeps counting as before.
  - **Mechanics (gap A, Option 1).** A turn flag names the opponent; three content places read it: the Sha target distance, the armor-ignore test (now given the target) and the Sha play limit (Sha at the opponent are tallied apart). No engine change.
- **Loss or tie.** He cannot play a Sha as an attack for the rest of the turn (the same flag as Heaven's Justice). He can still answer with a Sha (a Duel, Barbarians) and use Sha from skills.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** once per Play Phase, counted when he starts it.
  - **Bots.** Use it when he holds a high card and more than one Sha; pick the foe with the weakest hand.

## Forbid Drink (禁酒)

- **Wording.** "All of Gao Shun's wine is considered an Attack."
- **Table.** Compulsory passive skill: a conversion of a Wine card into a Sha, plus a bar on using Wine as Wine. Developer's decision: enforced.
- **As a Sha.** Each Wine card in his hand can be played as a Sha and can answer as one (a Duel, Barbarians). It counts as a normal Sha: toward his one Sha a turn when played, and it is colourless as converted cards are.
- **Not as Wine.** He cannot play Wine for its boost and cannot use it to save himself in his own dying round (gap B, Option 1).
  - **Mechanics.** A new optional field `cannotUseAsSelf?: string[]` on `AbilityModifiers` (a type only); the Wine card's own play and dying-answer checks read it. Existing games are unaffected.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** always.
  - **Wine already boosting.** A Wine boost set before he gained the skill is not affected.
  - **Bots.** Treat each Wine as a Sha.

## Preview films

- **Source.** `projects/content/preview-films/qun/gao-shun_ambush/` and `gao-shun_forbid-drink/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-13.
- **Seat names.** The Vietnamese captions say "Người chơi n" as the app does.
- **Masters.** Rendered MP4s go into `assets-src/preview/qun/` with the index entries in the General's own commit.
