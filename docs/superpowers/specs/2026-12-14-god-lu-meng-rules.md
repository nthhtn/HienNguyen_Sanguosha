# God Lu Meng Rules

Rules for the Identity General God Lu Meng (pack `wind`). Written for the `add-general` gate on 2026-12-14; the developer confirmed the table and every answer below in the same session.

## General

- **Name.** God Lu Meng (神吕蒙), title "Enlightened Knight of the Country" (圣光之国士).
- **Force, HP, gender.** God, 3 HP, male (developer's answer, 2026-12-14).
- **Deck.** Identity, pack `wind`. Id `god-lu-meng`.
- **Sources.** Wording: English Sanguosha, `expansions/original/wind/wind-lu-meng`, fetched 2026-12-14.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** None yet: placeholder portrait and the God cry fallback.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Thần Lã Mông |
| Title | Thánh quang chi quốc sĩ (draft) |
| Study | **Thiệp liệp:** Trong giai đoạn rút bài, Thần Lã Mông có thể bỏ việc rút bài để lật năm lá trên cùng của chồng bài rút và lấy vào tay mỗi chất một lá. Các lá còn lại bị bỏ. |
| Strike at the Heart | **Công tâm:** Mỗi lượt một lần, Thần Lã Mông có thể xem bài trên tay của một người chơi khác. Ông có thể chọn một lá ♥ trong đó và lật ra. Sau đó ông bỏ lá đó, hoặc đặt nó lên đầu chồng bài rút. |

## Study (涉猎)

- **Wording.** "During his drawing phase, Lu Meng can forgo drawing to flip over the top five cards of the deck and place one card from each suit into his hand. The rest are discarded."
- **Table.** Replaces the draw, optional, once per Draw Phase. Cost: the draw. Moves cards from the Draw Pile to his hand and the discard pile.
- **Trigger.** At his own Draw Phase, through `atDrawPhase` (the Use or Don't question). Don't draws as usual.
- **Flip.** The top 5 cards of the Draw Pile are turned face up for every seat (fewer if the pile holds fewer after the reshuffle rule).
- **Pick (developer's answer).** He chooses one card of each suit that appears among them. He must take one of every suit present, and no more than one of a suit.
- **The rest.** Every flipped card he did not take goes to the discard pile.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** not used. **Frequency:** every Draw Phase, with no limit.
  - **Fewer than 4 suits appear:** he takes the suits that do. **A draw that Impasse or another skill already changed:** the skill that is asked first applies; this one replaces what is left.
  - **Cancelling the pick** goes back to the normal draw.
- **Bots.** A bot uses it when it would take 3 or more cards.

## Strike at the Heart (攻心)

- **Wording.** "Once per turn, Lu Meng can look at another player's hand. He can choose a heart card from their hand and display it. Lu Meng then either discards that card or puts it on the top of the deck."
- **Table.** Active, optional, once per turn in his Play Phase (developer's answer). Target: another living seat with at least one hand card.
- **Look.** A secret choice: only Lu Meng sees the whole hand, face up. Hearts can be picked, every other card is shown but cannot be picked. A "Done" option is always there, so he may pick none.
- **Heart.** The suit is read by `suitOf` for the target's card holder. The picked ♥ card is displayed to every seat (`ShowCardEffect`), it stays in the target's hand for the moment of the choice.
- **Then (developer's answer: chosen after the display).** He picks one:
  - **Discard:** the card goes from the target's hand to the discard pile.
  - **Top of the deck:** the card goes to the top of the Draw Pile, face down.
- **No heart (developer's answer).** He still looks. It counts as used for the turn, and nothing else happens.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** not used. **Frequency:** once per turn.
  - **Empty hand:** that seat is not a legal target. **No other seat has a hand:** the skill is not offered.
  - **Own seat:** never a target. **Full equipment slot:** not used.
- **Bots.** A bot targets the seat with the most hand cards that may be harmed, and discards a picked heart from a foe; from an ally it puts the card on top.

## Engine and content changes the rules need

- **Engine.** None expected: secret choices and disabled options exist.
- **Content.** Study and Strike at the Heart in the Wind pack file; the id in the Wind list.
- **Tables:** bots, `ABILITY_HINTS` (Study), `SELECTION_TEXT` (Strike's seat pick), Vietnamese files, the Wind simulator spec.

## Preview films

- **Source.** `projects/content/preview-films/god/god-lu-meng_study/` and `god-lu-meng_strike-at-the-heart/`, `en` and `vi`.
- **Storyboards.** Under the developer's standing approval of 2026-12-14. Vietnamese captions are draft.
