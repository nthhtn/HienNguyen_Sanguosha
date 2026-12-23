# OKF 2013 Guan Ping Rules

Rules for the Identity General Guan Ping (pack `okf`, year 2013). Written for the `add-general` gate on 2026-12-18; the developer confirms the block with "Correct" before any code.

## General

- **Name.** Guan Ping (关平), title "Loyal and Dutiful Son" (忠臣孝子).
- **Force, HP, gender.** Shu, 4 HP, male (developer's answer, 2026-12-18).
- **Deck.** Identity, add-on pack `okf`, `year: 2013`. Id `guan-ping`. No counterpart in either deck.
- **Sources.** Wording: English Sanguosha, okf2013-guan-ping (fetched 2026-12-18). Chinese names: the same page.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** Skin and card from the English Sanguosha page (2026-12-21, see `assets-src/generals/`), with a face crop for the phone board. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (approved by the developer, 2026-12-18)

| Item | Vietnamese |
|---|---|
| Name | Quan Bình |
| Title | Trung thần hiếu tử |
| Dragon Roar | **Long ngâm:** Mỗi khi một người chơi dùng Sát trong giai đoạn ra bài của mình, Quan Bình có thể bỏ một lá bài bất kỳ để người chơi đó được dùng thêm 1 lá Sát trong lượt. Nếu lá Sát đó màu đỏ, Quan Bình rút 1 lá bài. |
| Hint | Bỏ 1 lá bài: người vừa dùng Sát được dùng thêm 1 Sát; Sát đỏ thì bạn rút 1 lá bài |

English wording for the data file (the source text, with "attacks" read as using a Sha and digits):

- **Dragon Roar.** "Whenever any player uses a Sha during their Play Phase, Guan Ping can discard any card to allow that player to use 1 additional Sha during that turn. If that Sha is red, Guan Ping draws 1 card."

| Item | English |
|---|---|
| Dragon Roar hint | Discard 1 card: the Sha's user may use 1 more Sha; if it is red, draw 1 card |

## Dragon Roar (龙吟)

- **Wording.** "Whenever any player attacks, Guan Ping can discard any card to allow that player to attack again during that turn. If Guan Ping activates this ability in response to a red-suited Attack, he draws one card."
- **Table.** Optional trigger after a Sha is played (`after:CardPlayedEvent`, `ask`). No engine change: the extra Sha is made by not counting the triggering Sha toward the turn's limit, with the same uncounted-plays tally Ambush uses (`AMBUSH_PLAYS`), so it stacks.
- **Effect.** He discards 1 card of his choice; the Sha's user may use 1 more Sha this turn; if that Sha is red, he draws 1 card.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Which Sha.** A Sha played by a seat in its own Play Phase (developer, 2026-12-18), any seat, himself included. A Sha used as an answer (to a Duel or Barbarians) or outside the Play Phase does not trigger it.
  - **Frequency.** Each Sha can trigger it once; with more cards he may do it again for the next Sha. Several uses stack.
  - **Cost.** Any 1 card, hand or equipment (developer, 2026-12-18). He needs at least 1 card to be asked.
  - **Red.** The colour of the Sha as its user used it (a converted card counts as it was used); a Fire Attack is red or black by its card. He draws 1 (developer, 2026-12-18).
  - **When the Sha is cancelled.** The trigger is on the play, so it still counts if the Sha is later dodged.
  - **Bots.** Use it for an ally or himself when he holds a spare card (keep value below 3), never for a foe.

## Preview films

- **Source.** `projects/content/preview-films/shu/guan-ping_dragon-roar/` with `en` and `vi`. The storyboard was approved by the developer on 2026-12-18 for this session.
- **Made up.** Seats, cards, the hand sizes.
- **Masters.** The rendered MP4s are in `assets-src/preview/shu/` with the index entry in the General's own commit.
