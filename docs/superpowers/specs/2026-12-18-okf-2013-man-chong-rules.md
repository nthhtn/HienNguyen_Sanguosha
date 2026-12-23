# OKF 2013 Man Chong Rules

Rules for the Identity General Man Chong (pack `okf`, year 2013). Written for the `add-general` gate on 2026-12-18; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Man Chong (满宠), title "Political and Military Strategist" (政法兵谋).
- **Force, HP, gender.** Wei, 3 HP, male (developer's answer, 2026-12-18).
- **Deck.** Identity, add-on pack `okf`, `year: 2013`. Id `man-chong`. No counterpart in either deck.
- **Sources.** Wording: English Sanguosha, okf2013-man-chong (fetched 2026-12-18). Chinese names: the same page.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** Skin and card from the English Sanguosha page (2026-12-21, see `assets-src/generals/`), with a face crop for the phone board. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (approved by the developer, 2026-12-18)

| Item | Vietnamese |
|---|---|
| Name | Mãn Sủng |
| Title | Mưu sĩ chính trị và quân sự |
| Corporal Punishment | **Tuấn hình:** Một lần mỗi lượt, Mãn Sủng có thể chọn một người chơi và bỏ bất kỳ số lá bài trên tay nào. Người đó phải bỏ một lá bài trên tay thuộc loại khác với mọi lá Mãn Sủng đã bỏ. Nếu không làm được, người đó lật mặt và rút X lá bài, X là số lá Mãn Sủng đã bỏ. |
| Defense Strategy | **Ngự sách:** Khi Mãn Sủng nhận sát thương, ông có thể cho xem một lá bài trên tay. Nguồn gây sát thương phải bỏ một lá bài thuộc loại khác, nếu không Mãn Sủng hồi 1 Sinh lực. |

English wording for the data file (the source text, with digits):

- **Corporal Punishment.** "Once per turn, Man Chong may select another character and discard any number of hand cards. The target must discard a hand card of a different type than the cards Man Chong discarded. If they fail to do so, they flip their character card and draw X cards, where X is the number of cards discarded by Man Chong."
- **Defense Strategy.** "When Man Chong is damaged, he may reveal 1 of his hand cards. The source of the damage must discard a card of a different type, or Man Chong recovers 1 unit of health."

New text, a draft for approval:

| Item | English | Vietnamese |
|---|---|---|
| Corporal Punishment hint | Discard cards: a seat discards a card of another type or turns over and draws as many | Bỏ bài: người chơi khác bỏ một lá khác loại, hoặc lật mặt và rút bấy nhiêu lá |
| Defense Strategy hint | Show a hand card: the damage source discards a card of another type, or you recover 1 HP | Cho xem một lá bài: nguồn sát thương bỏ lá khác loại, hoặc bạn hồi 1 Sinh lực |

## Corporal Punishment (峻刑)

- **Wording.** "Once per turn, Man Chong may select any character and discard any number of hand cards. The target must discard a hand card of a different type than the cards Man Chong discarded. If they fail to do so, they flip their character card and draw X cards, where X is the number of cards discarded by Man Chong."
- **Table.** Active skill in his Play Phase, once per turn (a turn mark, as Pity has). Two picks: another living seat, then the hand cards to discard. The use is spent when the cards are confirmed, so Cancel costs nothing.
- **Effect.**
  - He discards the chosen cards (at least 1; X is how many).
  - The target is asked to choose: discard a hand card whose type (Basic, Tool, Equipment) differs from every type he discarded, or turn over and draw X cards.
  - The first option is offered only when the target holds such a card; otherwise it fails and the second applies.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Target.** Another seat (developer, 2026-12-18), any distance.
  - **Frequency.** Once per turn; the mark is spent when the discard is confirmed.
  - **Choice, not force.** "Must" is read as the target's choice between the two options, as the original Chinese skill has it; with no card of a fresh type there is no choice.
  - **Types.** If he discards cards of all three types, no card can differ, so the target always turns over and draws.
  - **Turn over.** As Benevolence: turn-over toggles, a face-down target turns face up.
  - **Bots.** Use it on a foe with 1 spare card; a bot target discards a spare card of the fresh type if it has one, else turns over.

## Defense Strategy (御策)

- **Wording.** "When Man Chong is damaged, he may reveal one of his hand cards. The source of the damage must discard a card of a different type, or Man Chong recovers one unit of health."
- **Table.** Optional trigger after damage (`after:DamageDealtEvent`, as Feedback), asked first, only when he holds a hand card and the damage has a living source other than himself.
- **Effect.** He shows 1 hand card. The damage source chooses: discard 1 card of a different type from the shown card, hand or equipment (developer, 2026-12-18), or let Man Chong recover 1 HP. With no such card, he recovers.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency.** Once per damage event.
  - **No source.** Damage with no source, or from himself, does not trigger it (developer, 2026-12-18).
  - **Alive.** He must be alive for the recovery to apply; the shown card stays in his hand.
  - **Bots.** Use it against a non-ally source when he holds a hand card, showing the card he values least; the source discards a spare card of another type if it has one, else lets him recover.

## Preview films

- **Source.** `projects/content/preview-films/wei/man-chong_corporal-punishment/` and `man-chong_defense-strategy/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-18 for this session.
- **Made up.** Seats, cards and their types, HP, hand sizes.
- **Masters.** The rendered MP4s are in `assets-src/preview/wei/` with the index entries in the General's own commit.
