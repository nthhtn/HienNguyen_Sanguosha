# God Zhou Yu Rules

Rules for the Identity General God Zhou Yu (pack `fire`). Written for the `add-general` gate on 2026-12-14; the developer confirms the block with "Correct" before any code.

## General

- **Name.** God Zhou Yu (神周瑜), title "Fire God of Red Cliffs" (赤壁的火神).
- **Force, HP, gender.** God, 4 HP, male (developer's answer, 2026-12-14).
- **Deck.** Identity, pack `fire`. Id `god-zhou-yu`.
- **Sources.** Wording: English Sanguosha, `expansions/original/fire/fire-zhou-yu`, fetched 2026-12-14.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** None yet: placeholder portrait and the God cry fallback.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Thần Chu Du |
| Title | Xích Bích chi hỏa thần (draft) |
| Qin Music | **Cầm âm:** Khi Thần Chu Du bỏ từ hai lá bài trở lên, ông có thể khiến mọi người chơi hồi hoặc mất một Sinh lực. |
| Searing Flame | **Nghiệp viêm:** Một lần mỗi ván, Thần Chu Du có thể chia tối đa ba điểm sát thương lửa. Nếu có người chơi nhận nhiều hơn một điểm, Thần Chu Du phải bỏ mỗi chất một lá bài và mất ba Sinh lực. |

## Qin Music (琴音)

- **Wording.** "When Zhou Yu discards two or more cards, he can make all players regain or lose one unit of health."
- **Table.** A trigger after a phase, optional. It heals or hurts every living seat. No card moves except the discard that triggers it.
- **Trigger (developer's answer).** At the end of his own Discard Phase, when he discarded 2 or more cards in that phase because of the hand limit. Cards he discards for his skills or card effects do not count. Once per Discard Phase.
- **Effect (developer's answer).** Zhou Yu picks one for every living seat, himself included, in seat order from him:
  - Each seat recovers 1 HP (not above its maximum), or
  - Each seat loses 1 HP (a seat at 0 HP enters the dying round as usual).
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** HP loss has no source, so no kill reward and no Tribute-style damage trigger.
  - **Frequency:** once per Discard Phase, only on his turn.
  - **Fewer than 2 discarded:** not asked. **Empty hand:** nothing to discard, not asked.
- **Bots.** A bot picks recover when it and its allies are hurt more than its foes, else lose; asked only when it would help.

## Searing Flame (业炎)

- **Wording.** "Once per game, Zhou Yu can distribute up to three units of fire damage. If any player receives more than one, Zhou Yu must discard one card from every suit and lose three health."
- **Table.** Active, optional, once per game (a seat mark), in his Play Phase (developer's answer). Targets: living seats. Cost, only when a seat gets 2 or more units: one card of each suit and 3 HP.
- **Distribution (developer's answer).** He gives up to 3 units, one at a time, each to any living seat (himself included). A unit may go to a seat that already has one. He can stop after 1 or 2 units with a "Done" option.
- **The cost.** If any seat holds 2 or more units, before any damage:
  - He discards one card of each of the four suits, from his hand or his equipment area (developer's answer), picking which when a suit has several cards.
  - Then he loses 3 HP.
  - Stacking is offered only while he can pay: he holds a card of every suit across hand and equipment. With a suit missing, each seat may get only 1 unit.
- **Dying from the cost.** If losing 3 HP brings him to the dying round, it resolves first. If he does not survive, the flame is not dealt. If he does, it resolves next.
- **The damage.** Every unit is 1 fire damage with Zhou Yu as the source, to each seat in seat order from him, one unit at a time. A seat that dies stops taking further units. Chains and fire effects apply as for any fire damage.
- **Once per game.** The use is counted when he starts the skill, even if he stops after 1 unit or cannot finish it.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** always Zhou Yu.
  - **Frequency:** once per game.
  - **Empty hand or no suits:** he can still give 1 unit each to up to 3 seats.
  - **Full equipment slot:** not applicable.
- **Bots.** A bot uses it when 3 foes are within reach of its game plan: 1 unit each to the foes with the lowest HP, never stacking.

## Engine and content changes the rules need

- **Engine.** None expected: fire damage (`nature: 'fire'`), seat marks and HP loss exist.
- **Content.** Qin Music and Searing Flame in the Fire pack file; the id in the Fire list.
- **Tables:** bots, `ABILITY_HINTS` (Qin Music), `SELECTION_TEXT`, Vietnamese files, the Fire simulator spec.

## Preview films

- **Source.** `projects/content/preview-films/god/god-zhou-yu_qin-music/` and `god-zhou-yu_searing-flame/`, `en` and `vi`.
- **Storyboards.** Under the developer's standing approval of 2026-12-14. Vietnamese captions are draft.
