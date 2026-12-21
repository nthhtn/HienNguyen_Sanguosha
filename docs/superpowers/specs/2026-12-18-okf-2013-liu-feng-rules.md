# OKF 2013 Liu Feng Rules

Rules for the Identity General Liu Feng (pack `okf`, year 2013). Written for the `add-general` gate on 2026-12-18; the developer confirms the block with "Correct" before any code.

## General

- **Name.** Liu Feng (刘封), title "Shamed Tiger Walking to his Death" (骑虎之殇).
- **Force, HP, gender.** Shu, 4 HP, male (developer's answer, 2026-12-18).
- **Deck.** Identity, add-on pack `okf`, `year: 2013`. Id `liu-feng`. No counterpart in either deck.
- **Sources.** Wording: English Sanguosha, okf2013-liu-feng (fetched 2026-12-18). Chinese names: the same page.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** Skin and card from the English Sanguosha page (2026-12-21, see `assets-src/generals/`), with a face crop for the phone board. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (approved by the developer, 2026-12-18)

| Item | Vietnamese |
|---|---|
| Name | Lưu Phong |
| Title | Hổ nhục đi đến cái chết |
| Fallen Heir | **Hãm tự:** Khi lượt của Lưu Phong bắt đầu, ông có thể chọn tối đa 2 người chơi khác, lấy từ mỗi người 1 lá bài và đặt lên thẻ Tướng của mình, gọi là "Nghịch". Người chơi khác có thể bỏ 2 lá "Nghịch" để tấn công Lưu Phong. |
| Hint | Lấy 1 lá bài của tối đa 2 người chơi khác làm "Nghịch"; người khác bỏ 2 "Nghịch" để dùng Sát vào ông |

English wording for the data file (the source text, with digits and "uses a Sha" for "attack"):

- **Fallen Heir.** "At the beginning of his turn, Liu Feng can select up to 2 other players. He takes 1 card from each and places them on his character card, representing Betrayals. Other characters can discard 2 Betrayals to use a Sha on Liu Feng."

| Item | English |
|---|---|
| Fallen Heir hint | Take 1 card from up to 2 seats as Betrayals; another seat may discard 2 Betrayals to use a Sha on you |

## Fallen Heir (陷嗣)

- **Wording.** "At the beginning of his turn, Liu Feng can select up to two other players. He takes 1 card from each and places them on his character card, representing Betrayals. Other characters can discard two Betrayals to attack Liu Feng."
- **Table.** Two parts. First, an optional trigger at the start of his Start Phase (`after:PhaseChangedEvent`, `ask`): pick up to 2 other seats that hold a card, then take 1 card from each. Second, the active part other seats use, below.
- **Where Betrayals lie.** In his stash zone (face up), never his pile: a seat with cards in its pile does not die at 0 HP, and Betrayals must not do that. A General's stash never counts toward dying.
- **Taking.** For each chosen seat, he picks 1 card as Feedback does: the hand as one face-down option (a random card), or any worn card, face up. The card moves to his stash.
- **The Betrayal Sha (other seats' use).** The same skill carries an active part that other seats use in their own Play Phase (`active.forOthers`, as Amber Sky and Takeover do), so no grant and no second skill are needed:
  - **Use.** A seat other than him, in its Play Phase, may discard 2 of his Betrayals (it picks which two) and use a Sha on Liu Feng.
  - **Sha.** A Sha with no physical card (like Whirlwind's), played through `UseCardEffect` so it is counted toward the user's Sha limit (developer, 2026-12-18), at normal attack range; it can be dodged and Wine does not apply (no card).
  - **Legality.** Offered only while he is alive, holds at least 2 Betrayals, the user's attack range reaches him, he can be targeted by a Sha, and the user's Sha limit allows one more.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency.** The take is once per turn (his Start Phase). The attack may be used as often as there are 2 Betrayals and Sha allowance.
  - **Fewer than 2 seats with a card.** He takes from as many as there are (0 seats: not asked).
  - **His own use of Betrayals.** He never uses them: they only serve attackers.
  - **Death.** When he is eliminated, the Betrayals go to the Discard Pile.
  - **Seats with no cards.** Cannot be picked.
  - **Bots.** He takes from the 2 foes holding the most cards (never an ally). A foe attacks him with Betrayals when the Sha is in range and a Sha is not better spent elsewhere (he is the weakest foe or below 3 HP).

## Preview films

- **Source.** `projects/content/preview-films/shu/liu-feng_fallen-heir/` with `en` and `vi`. The storyboard was approved by the developer on 2026-12-18 for this session.
- **Made up.** Seats, cards, hand sizes.
- **Masters.** The rendered MP4s are in `assets-src/preview/shu/` with the index entry in the General's own commit.
