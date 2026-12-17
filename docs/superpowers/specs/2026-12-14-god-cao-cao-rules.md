# God Cao Cao Rules

Rules for the Identity General God Cao Cao (pack `forest`). Written for the `add-general` gate on 2026-12-14; the developer confirms the block with "Correct" before any code.

## General

- **Name.** God Cao Cao (神曹操), title "Hero that Transcends the World" (超世之英杰).
- **Force, HP, gender.** God, 3 HP, male (developer's answer, 2026-12-14).
- **Deck.** Identity, pack `forest`. Id `god-cao-cao`.
- **Sources.** Wording: English Sanguosha, `expansions/original/forest/forest-cao-cao`, fetched 2026-12-14.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** None yet: placeholder portrait and the God cry fallback.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Thần Tào Tháo |
| Title | Tuyệt Thế Anh Hùng (developer's answer, 2026-12-14) |
| Tribute | **Quy tâm:** Với mỗi điểm sát thương Thần Tào Tháo phải chịu, ông có thể lấy một lá bài của mỗi người chơi khác còn bài. Sau đó ông lật Tướng của mình. |
| Flying Shadow | **Phi ảnh:** Thần Tào Tháo luôn có thêm một Ngựa +1. |

## Tribute (归心)

- **Wording.** "For each unit of damage Cao Cao receives, he can draw one card from every character. He then flips his character card."
- **Table.** A trigger after damage, optional, once for each unit of damage. It moves cards from other seats to his hand, then flips his seat. No judgment, no Compete.
- **Trigger.** After damage dealt to him, while he is still living. A damage of N units asks N times, one after the other (developer's answer).
- **Each ask.** "Use" or "Don't". Don't skips that unit's take and flip.
- **Which cards (developer's answer).** One card from each other living seat that has any card in its hand, equipment area or Judgment area:
  - A seat's hand cards: one is taken at random.
  - Equipment and Judgment cards: he picks one among those, or a random hand card, for each seat.
  - A seat with no cards is skipped. His own seat is never a target.
  - The seats are taken in seat order from him, and every taken card goes to his hand.
- **The flip.** After the cards, his seat turns face down, or face up if it is face down already.
  - A face-down seat may still use Tribute. It skips its turns as the face-down rule says.
  - Each unit of damage flips once, so a damage of 2 can turn him down and then up again.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** any, or none. The cards are never taken from the source in particular.
  - **Frequency:** once for each unit of damage.
  - **He dies of the damage:** Tribute does not trigger.
  - **No other seat has a card:** nothing is taken, and the flip still happens if he used it.
  - **Chained or elemental damage:** the same, each unit asks.
- **Bots.** A bot always uses it (`wantsForest`), face down or not, since turning back up is as good as turning down.

## Flying Shadow (飞影)

- **Wording.** "Cao Cao always has a bonus +1 horse."
- **Table.** Passive, compulsory, always on. Seats other than Cao Cao count 1 more for the distance from them to him.
- **Rule.** Every other seat's distance to Cao Cao is 1 higher, as a defensive horse gives. It adds to a real +1 horse (two +1s).
- **Build (developer's answer).** A new modifier, `distanceToMe`, added to the engine's distance rule.
- **Edge cases.**
  - **Hidden seat, reveal timing:** not applicable in Identity.
  - **Lifted range:** a Tool that ignores distance still ignores it; a Sha still needs the target in attack range, so the +1 counts there.
  - **Not his own reach:** it does not change his distance to others, only theirs to him.
  - **Frequency:** always on. **Damage source, empty hand, no target:** not used.
- **Bots.** Nothing to decide. A compulsory skill.

## Engine and content changes the rules need

- **Engine.** `distanceToMe` modifier in the distance rule.
- **Content.** Tribute and Flying Shadow in the Forest pack file; the id in the Forest list.
- **Tables:** bots, `ABILITY_HINTS` (Tribute), Vietnamese files and the Forest simulator spec.

## Preview films

- **Source.** `projects/content/preview-films/god/god-cao-cao_tribute/` and `god-cao-cao_flying-shadow/`, `en` and `vi`.
- **Look.** God palette, as God Zhao Yun's films.
- **Storyboards.** Under the developer's standing approval of 2026-12-14. Vietnamese captions are draft.
