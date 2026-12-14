# God Zhuge Liang Rules

Rules for the Identity General God Zhuge Liang (pack `fire`). Written for the `add-general` gate on 2026-12-14; the developer confirms the block with "Correct" before any code.

## General

- **Name.** God Zhuge Liang (神诸葛亮), title "The Sorcerer of Red Cliffs" (赤壁的妖术师).
- **Force, HP, gender.** God, 3 HP, male (developer's answer, 2026-12-14).
- **Deck.** Identity, pack `fire`. Id `god-zhuge-liang`.
- **Sources.** Wording: English Sanguosha, `expansions/original/fire/fire-zhuge-liang-god`, fetched 2026-12-14.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** None yet: placeholder portrait and the God cry fallback.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Thần Gia Cát Lượng |
| Title | Xích Bích chi yêu thuật sư (draft) |
| Seven Stars | **Thất tinh:** Vào đầu ván, Thần Gia Cát Lượng rút thêm bảy lá bài. Ông chọn bảy lá bài của mình và đặt úp xuống, gọi là Sao. Sau giai đoạn rút bài, ông có thể đổi số lá bài trên tay bất kỳ lấy cùng số Sao. |
| Fierce Wind | **Cuồng phong:** Vào cuối lượt của mình, ông có thể chọn một người chơi và bỏ một Sao. Mỗi lần người chơi đó nhận sát thương lửa, sát thương tăng thêm một. Hiệu ứng kéo dài đến đầu lượt kế tiếp của ông. |
| Heavy Fog | **Đại vụ:** Vào cuối lượt của mình, ông có thể chọn số người chơi bất kỳ và bỏ một Sao cho mỗi người. Những người này miễn nhiễm mọi sát thương trừ sát thương sét. Hiệu ứng kéo dài đến đầu lượt kế tiếp của ông. |

## Seven Stars (七星)

- **Wording.** "At the beginning of the game, Zhuge Liang draws seven more cards. He chooses seven of his cards and places them face down. These are referred to as his Stars. After his drawing phase, Zhuge Liang can exchange any number of cards in his hand for the same number of Stars."
- **Table.** Two parts. A game-start trigger, compulsory: it draws and files cards. An optional exchange after his Draw Phase. The Stars live in his stash zone, not in his hand.
- **Game start (developer chose "as his General is chosen"; built at the first Start Phase).** Filing in the middle of General selection would leave a selection pending that blocks the other seats' choices, so it happens at the first Start Phase of the game, before any seat acts. Then:
  - He draws 7 cards from the Draw Pile.
  - He then picks 7 of the cards he holds (the 7 drawn or any dealt at the start) to place face down as Stars.
  - Only he sees which cards are Stars. Every other seat sees the number of Stars.
- **Stars are not hand cards.** They do not count toward the hand limit, cannot be taken or discarded by Steal, Break or other hand effects, and are not "in his hand" for any skill. They are not equipment.
- **Exchange.** After his Draw Phase, at the start of his Play Phase, he may exchange cards. Optional.
  - He picks any number of hand cards, then the same number of Stars. The picked cards swap places. Picking none exchanges nothing.
  - He sees his Stars as he picks.
- **Death.** His Stars are discarded when he dies, with the rest of his cards.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** not used. **Frequency:** the game-start part once, the exchange once per turn.
  - **Empty hand or no Stars:** nothing to exchange, not asked.
  - **Fewer than 7 cards held:** every card he holds becomes a Star.
- **Bots.** A bot files its 7 least useful cards as Stars, and never exchanges unless it holds a spare card it would like to swap.

## Fierce Wind (狂风)

- **Wording.** "At the end of his turn, Zhuge Liang can select any player and discard one Star. Each time this player receives fire damage, the damage is increased by one. This effect lasts until the beginning of Zhuge Liang's next turn."
- **Table.** A trigger at the end of his turn, optional. Cost: one Star. Target: any living player, himself included.
- **Trigger.** At the start of his End Phase, like Entrench. He may use it and Heavy Fog in the same End Phase, each as its own question; declining the first still leaves the second (developer's answer). Their effects are independent, so the order does not change a result.
- **Effect.** The chosen seat is marked. Every fire damage that seat receives while the mark stands is 1 more. This counts each damage, not each card.
- **End.** The mark is removed at the start of Zhuge Liang's next turn, or when he dies.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** any. **Frequency:** once per End Phase; a seat holds at most one mark.
  - **No Stars:** not asked. A seat already marked can be marked again: nothing stacks.
- **Bots.** A bot marks the foe most likely to take fire damage (one in range of a fire card in a bot's hand), else skips.

## Heavy Fog (大雾)

- **Wording.** "At the end of his turn, Zhuge Liang can select any number of players and discard one Star for each. These players are immune to all damage except lightning damage. This effect lasts until the beginning of Zhuge Liang's next turn."
- **Table.** A trigger at the end of his turn, optional. Cost: one Star for each chosen seat.
- **Effect.** Each chosen seat is marked. While the mark stands, any damage to it that is not lightning (thunder) damage is prevented: no HP lost, no damage triggers. HP loss that is not damage is not prevented.
- **End.** The mark is removed at the start of Zhuge Liang's next turn, or when he dies.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** any. **Frequency:** once per End Phase.
  - **More seats than Stars:** he picks as many seats as he has Stars. He may include himself.
  - **Fierce Wind and Heavy Fog on one seat:** fire damage is prevented by Fog, so Wind then has nothing to add; lightning damage is not prevented.
- **Bots.** A bot protects itself and its allies when they are hurt and a foe could hit them, using Stars it can spare.

## Engine and content changes the rules need

- **Engine.** None expected: the stash zone, seat marks, `before:DamageEffect` triggers and the game-start event exist.
- **Content.** Three skills in the Fire pack file; the id in the Fire list.
- **Tables:** bots, `ABILITY_HINTS`, `SELECTION_TEXT` and `STEP_SELECTION_TEXT`, Vietnamese files, the Fire simulator spec.

## Preview films

- **Source.** `projects/content/preview-films/god/god-zhuge-liang_seven-stars/`, `_fierce-wind/` and `_heavy-fog/`, `en` and `vi`.
- **Storyboards.** Under the developer's standing approval of 2026-12-14. Vietnamese captions are draft.
