# OKF 2012 Zhong Hui Rules

Rules for the Identity General Zhong Hui (pack `okf`, year 2012; designed for 2011, released in 2012). Written for the `add-general` gate on 2026-12-17; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Zhong Hui (钟会), title "With Unruly Ambition" (桀骜的野心家).
- **Force, HP, gender.** Wei, 4 HP, male (developer's answer, 2026-12-17).
- **Deck.** Identity, add-on pack `okf`, `year: 2012`. Id `zhong-hui`. No counterpart in either deck.
- **Sources.** Wording and rulings: English Sanguosha, okf2012-zhong-hui (the data file's English text follows the page with digits). Chinese names: the same page and Baidu Baike, which agrees.
- **Skills on the card.** Three: Plotting for Power, Insurrection and Rejection, as Deng Ai lists Strategic Pass. Rejection is listed from the start but can be used only once Insurrection has awakened (the Strategic Pass pattern); no skill is gained by effect.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** The skin and card are crawled from the English Sanguosha page. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Chung Hội |
| Title | Kẻ dã tâm ngạo mạn |
| Plotting for Power | **Quyền kế:** Với mỗi 1 sát thương Chung Hội chịu, ông có thể rút 1 lá bài rồi đặt úp 1 lá bài trên tay cạnh thẻ Tướng, gọi là "Quyền". Giới hạn bài trên tay của ông được cộng thêm 1 cho mỗi "Quyền". |
| Insurrection | **Tự lập:** Giác tỉnh kỹ. Khi Chung Hội bắt đầu lượt với 3 "Quyền" trở lên, ông phải chọn: hồi 1 Sinh lực hoặc rút 2 lá bài. Sau đó ông giảm 1 Sinh lực tối đa và có kỹ năng "Bài dị". |
| Rejection | **Bài dị:** Một lần mỗi lượt, Chung Hội có thể bỏ 1 "Quyền" và chọn một người chơi bất kỳ rút 2 lá bài. Nếu người đó có nhiều bài trên tay hơn Chung Hội, ông gây 1 sát thương cho họ. |

English wording for the data file:

- **Plotting for Power.** "For each 1 point of damage he takes, he can draw 1 card and then set 1 hand card face down beside his General card. These are called Rites. His hand limit is increased by 1 for each Rite."
- **Insurrection.** "Awakened Ability: When he begins his turn with 3 or more Rites, he must either recover 1 HP or draw 2 cards. He then reduces his maximum HP by 1 and gains Rejection."
- **Rejection.** "Once per turn, he can discard 1 Rite and choose any character to draw 2 cards. If that character then has more hand cards than he does, he deals 1 damage to that character."

New prompts and texts, also drafts for approval:

| Item | English | Vietnamese |
|---|---|---|
| Plotting hint | Draw 1 card, then set 1 hand card aside as a Rite | Rút 1 lá bài, rồi đặt 1 lá trên tay làm Quyền |
| Insurrection hint | Recover 1 HP or draw 2 cards, then lose 1 max HP and gain Rejection | Hồi 1 Sinh lực hoặc rút 2 lá bài, rồi giảm 1 Sinh lực tối đa và có Bài dị |
| Rejection hint | Discard 1 Rite: a seat draws 2 cards, and takes 1 damage if it then has more hand cards than you | Bỏ 1 Quyền: một người chơi rút 2 lá bài, nếu có nhiều bài hơn bạn thì chịu 1 sát thương |
| Rite pick | Choose a hand card to set aside as a Rite | Chọn một lá bài trên tay để đặt làm Quyền |
| Rite pick button | Set Aside | Đặt làm Quyền |
| Insurrection choice prompt | Choose how Insurrection helps you | Chọn cách Tự lập giúp bạn |
| Seat pick (Rejection) | Choose a seat to draw 2 cards | Chọn một người chơi để rút 2 lá bài |
| Insurrection choices | Recover 1 HP / Draw 2 Cards | Hồi 1 Sinh lực / Rút 2 lá bài |

## Plotting for Power (权计)

- **Wording.** "For each unit of damage that Zhong Hui receives, he can choose to draw one card and then set one hand card face down next to his character card. These are called Rites. At the end of his turn, Zhong Hui's hand limit is increased by one for each Rite."
- **Table.** Optional trigger after damage dealt to him (the engine fires it before the dying round, so he may be asked at 0 HP before rescue), once for each point of damage (`after:DamageDealtEvent`). The Rites lie in his stash pile (developer's decision, 2026-12-17: face up and visible to all, since only hands and the draw pile are hidden in this engine). The stash never counts for dying, and a Rite is not a hand card.
- **Sequence, per point.** He is asked; if he uses it, he draws 1 card, then must set 1 hand card of his choice aside as a Rite (the pick cannot be cancelled). Several points of one damage are asked one after another, each drawing and setting aside before the next.
- **Rites.** Other cards cannot target them (Break and Steal reach only hand, equipment and judgment). He cannot use them except by discarding with Rejection.
- **Hand limit.** His hand limit is raised by the number of Rites (`handLimitBonus`).
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** once per point of damage.
  - **He dies of the damage.** Not asked.
  - **Bots.** Always use it; set aside the least useful hand card.

## Insurrection (自立)

- **Wording.** "Awakened Ability: When Zhong Hui begins his turn with three or more Rites, he must either recover one health or draw two cards. He then decreases his maximum health by one and gains the ability 'Rejection.'"
- **Table.** Compulsory awakening at the start of his turn (`awakeningAtTurnStart`, as Strategic Pass and Follow the Master are), once; condition: 3 or more Rites.
- **Effect, in order.**
  1. He chooses: recover 1 HP (only offered when he is hurt) or draw 2 cards. At full HP he draws 2.
  2. His maximum HP drops by 1 (HP capped at the new maximum).
  3. He is awakened: Rejection can be used from now on.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** once per game.
  - **Bots.** Recover when hurt, else draw.

## Rejection (排异)

- **Wording.** "Once per turn, Zhong Hui can discard one Rite and force any character to draw two cards. If this character then has more hand cards than Zhong Hui, Zhong Hui deals one damage to them."
- **Table.** Active skill, once per turn, in his Play Phase (Baidu: once per Play Phase), optional, usable only after Insurrection.
- **Sequence.** He picks any living seat; the first Rite is discarded (Rites are identical and face up, so there is no Rite pick). The seat (himself included) draws 2 cards; then, if it holds more hand cards than he does (after the Rite went), he deals 1 damage to it. The damage comes after the draw and cannot be dodged. Targeting himself never damages him.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** once per turn, spent at the last confirm; Cancel costs nothing.
  - **No Rite.** Not offered.
  - **Bots.** On a foe whose hand plus 2 exceeds his, for the damage; else on an ally with few cards; else on himself when his hand is small.

## Preview films

- **Source.** `projects/content/preview-films/wei/zhong-hui_plotting-for-power/`, `zhong-hui_insurrection/` and `zhong-hui_rejection/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-17 for this session.
- **Made up.** HP, the hands and the Rites shown.
- **Masters.** Rendered MP4s go into `assets-src/preview/wei/` with the index entries in the General's own commit.

## Changes after approval

- **Insurrection choice prompt.** "Choose how Insurrection helps you" / "Chọn cách Tự lập giúp bạn" was added in code, after the "Correct, both" of 2026-12-17: it needs the developer's approval in the PR.
- **Rejection Rite pick.** Dropped: Rites are identical, so the first is discarded.
