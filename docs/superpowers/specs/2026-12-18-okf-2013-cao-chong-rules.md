# OKF 2013 Cao Chong Rules

Rules for the Identity General Cao Chong (pack `okf`, year 2013). Written for the `add-general` gate on 2026-12-18; the developer confirms the block with "Correct" before any code.

## General

- **Name.** Cao Chong (曹冲), title "Caring Child Prodigy" (仁爱的神童).
- **Force, HP, gender.** Wei, 3 HP, male (developer's answer, 2026-12-18).
- **Deck.** Identity, add-on pack `okf`, `year: 2013`. Id `cao-chong`. No counterpart in either deck.
- **Sources.** Wording: English Sanguosha, okf2013-cao-chong (fetched 2026-12-18). Chinese names: the same page.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** Skin and card from the English Sanguosha page (2026-12-21, see `assets-src/generals/`), with a face crop for the phone board. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Tào Xung |
| Title | Thần đồng nhân ái |
| Weigh the Elephant | **Xưng tượng:** Mỗi khi Tào Xung nhận sát thương, ông có thể lật 4 lá bài trên cùng của chồng bài rút, rồi chọn một tổ hợp bất kỳ trong số đó sao cho tổng điểm nhỏ hơn 13. Ông nhận các lá đã chọn vào bài trên tay, các lá còn lại bị bỏ. |
| Benevolence | **Nhân tâm:** Khi một người chơi khác hấp hối, nếu Tào Xung còn ít nhất 1 lá bài trên tay, ông có thể đưa toàn bộ bài trên tay cho người đó. Nếu làm vậy, ông lật mặt và người đó hồi 1 Sinh lực. |

English wording for the data file (the source text with digits, and the missing "takes the cards" and "discards the rest" made explicit as the developer ruled):

- **Weigh the Elephant.** "Whenever Cao Chong is damaged, he can reveal the top 4 cards of the deck. He may then choose any combination of these cards, as long as the sum of their numerical values is less than 13. He puts the chosen cards into his hand and discards the rest."
- **Benevolence.** "When another character is on the brink of death, Cao Chong can give them his entire hand, provided he has at least 1 card. If he does, he flips his character card and allows the other player to recover 1 unit of health."

New text, also a draft for approval:

| Item | English | Vietnamese |
|---|---|---|
| Weigh the Elephant hint | Reveal 4 cards, keep any whose ranks sum below 13 | Lật 4 lá, giữ các lá có tổng điểm dưới 13 |
| Benevolence hint | Give your whole hand to a dying seat, turn over, it recovers 1 HP | Đưa hết bài cho người hấp hối, lật mặt, người đó hồi 1 Sinh lực |

## Weigh the Elephant (称象)

- **Wording.** "Whenever Cao Chong is damaged, he can reveal the top 4 cards of the deck. He may then choose any combination of these cards, as long as the sum of their numerical values is less than 13."
- **Table.** Optional trigger after damage (`after:DamageEvent`, asked with `ask`). Reveals with `RevealToProcessingEffect` (count 4), then a pick loop of single choices (Study's pattern). No engine change.
- **Effect.**
  - He reveals the top 4 cards of the Draw Pile, face up for everyone.
  - He picks cards one at a time. A card's value is its rank: A is 1, J 11, Q 12, K 13.
  - A card that would bring the running sum to 13 or more is greyed out; a "Done" option ends the loop at any time, even with no card picked.
  - The picked cards go to his hand and the rest go to the Discard Pile.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency.** Once per damage event (developer, 2026-12-18): 2 damage from one Sha is one trigger. Chain damage and damage with no source count.
  - **Alive.** He must be alive when it resolves. If he went to a dying round and was rescued, it still triggers after the rescue; if he died, it does not.
  - **Short pile.** The Discard Pile is shuffled into the Draw Pile first when it runs out (developer, 2026-12-18); if there are still fewer than 4 cards, the skill reveals them all.
  - **Cards seen.** Revealed cards are public; the ones not picked are discarded, not returned to the pile.
  - **Bots.** Use it every time; pick the most valuable card that still fits (Peach, then Shan, then Sha, Wine and Draw Two, then Equipment), and Done once nothing fits.

## Benevolence (仁心)

- **Wording.** "When another character is on the brink of death, Cao Chong can give them his entire hand, provided he has at least 1 card. If he does, he flips his character card and allows the other player to recover 1 unit of health."
- **Table.** Optional trigger at the dying round (`before:DyingEffect`, asked with `ask`), offered to him when the dying seat is another seat and he has at least one hand card.
- **Effect.**
  - All his hand cards move to the dying seat's hand.
  - He then turns over (`TurnFaceDownEffect`; face down skips his next turn, as the existing turn-over rule).
  - The dying seat recovers 1 HP (a heal, not a Peach).
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency.** No limit, but the hand must hold a card each time, so once he gives it away he cannot use it again until he has cards.
  - **Already face down.** Still usable; turn-over toggles, so he turns face up (developer, 2026-12-18).
  - **Still dying.** If the dying seat is still at 0 HP or less after recovering 1, its rescue round goes on as usual; he is asked again only if he holds a card (he does not, having just given his hand).
  - **Equipment and judgment cards.** Only hand cards are given; equipment stays.
  - **Not himself.** He cannot use it on his own dying round.
  - **Bots.** Use it when the dying seat is a known ally (Lord for Loyalists, a partner for a Rebel) and he holds at least 1 card; never for an enemy.

## Preview films

- **Source.** `projects/content/preview-films/wei/cao-chong_weigh-the-elephant/` and `cao-chong_benevolence/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-18 for this session.
- **Made up.** Seats, ranks (4, 6, 2, Jack), HP, the hand size of 3.
- **Masters.** The rendered MP4s are in `assets-src/preview/wei/` with the index entries in the General's own commit.
