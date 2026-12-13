# OKF 2011 Fa Zheng Rules

Rules for the Identity General Fa Zheng (pack `okf`, year 2011). Written for the `add-general` gate on 2026-12-13; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Fa Zheng (法正), title "Auxiliary Wing of Shu" (蜀汉的辅翼).
- **Force, HP, gender.** Shu, 3 HP, male (developer's answer, 2026-12-13).
- **Deck.** Identity, add-on pack `okf`, `year: 2011`. Id `fa-zheng`.
- **Sources.** Wording: English Sanguosha, okf2011-fa-zheng (the wordings below follow the page's summary, not a verbatim quote; the app's English text in the data file uses digits and states the developer's decisions: per HP healed, and the take is required, so that the Vietnamese text and the English text carry the same numbers). Chinese names and version history: Baidu Baike (三国杀一将成名扩充包).
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** None yet: placeholder portrait.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Pháp Chính |
| Title | Thục Hán phụ dực |
| Grudge | **Ân oán:** Khi người chơi khác gây sát thương cho Pháp Chính, người đó phải đưa cho ông 1 lá Cơ (♥) từ bài trên tay hoặc mất 1 Sinh lực. Khi người chơi khác hồi Sinh lực cho ông, người đó rút 1 lá bài cho mỗi điểm Sinh lực được hồi. |
| Dazzle | **Huyễn hoặc:** Trong giai đoạn ra bài, mỗi lượt một lần, Pháp Chính có thể đưa cho người chơi khác 1 lá Cơ (♥) từ bài trên tay. Sau đó ông phải lấy 1 lá bài trên tay (ngẫu nhiên) hoặc 1 lá bài đang trang bị của người đó, rồi đưa lá bài ấy cho một người chơi bất kỳ, trừ chủ cũ của nó. |

## Grudge (恩怨)

- **Wording.** "When someone damages him, they must give him a heart card from their hand or lose one health. When another character heals him, that character draws a card."
- **Table.** Two triggers, both compulsory. The damage half is an `after:DamageDealtEvent` trigger. The healing half is a `before:HealEffect` trigger. The healing half needs one engine change: an optional `source` on `HealEffect` (effect only, never in an event, so stored games replay unchanged).
- **Damage half.**
  - **Who.** Only another seat that damages him. His own damage to himself and damage without a source do nothing.
  - **Choice.** The damager chooses: give him one ♥ card from hand, or lose 1 HP. With no ♥ card in hand, the damager loses 1 HP.
  - **Per instance.** Each damage instance asks again (two points from one Sha are one instance; two Shas are two).
  - **Dying.** If the damage brings him to the Brink of Death, the choice waits until the dying round ends. If he dies, nothing is asked.
  - **HP loss.** The damager's lost HP is plain HP loss, not damage, so it triggers no damage reaction.
- **Healing half.**
  - **Who.** Another seat that heals him (a Peach, a dying rescue, Peach Garden, a healing skill). Self-healing does nothing.
  - **Amount.** The healer draws 1 card per HP he actually recovers (capped by his maximum HP), not per Peach.
  - **Source.** Set by the code that heals another seat: the dying-round rescue, Peach Garden, Green Vesicle, Marriage and similar sites. A heal without a source does nothing.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** every time, with no limit.
  - **Empty hand (damager):** loses 1 HP.
  - **Bots.** The damager gives its least useful ♥ card, else loses the HP.

## Dazzle (眩惑)

- **Wording.** "Once during his turn, he can give another character one heart from his hand. Then he may take any of that character's cards and give it to any character."
- **Table.** Active skill, `usesPerTurn` 1, in his Play Phase; the effect gives, then takes, then gives. Developer's decision: the take is required once he has used it (the page says "may"; the developer chose required).
- **Cost.** One ♥ card from his hand, given to another seat. He needs at least one ♥ card and another living seat.
- **Take.** He must take one card of that seat: a hand card (chosen at random, he does not see it first) or a worn card (equipment) of his choice. The gifted card is already in that seat's hand, so a take always exists, and the random pick can return the gifted card.
- **Give away.** The taken card goes to any seat except the one he took it from. He may keep it himself.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Once per turn:** counts when he uses it; the take and the give are part of the same use.
  - **Frequency:** once per Play Phase.
  - **Bots.** Give the least useful ♥ card; take a worn card if it is better than a random hand card; give the card to the seat that gains most (ally), else keep it.

## Preview films

- **Source.** `projects/content/preview-films/shu/fa-zheng_grudge/` and `fa-zheng_dazzle/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-13.
- **Seat names.** The Vietnamese captions say "Người chơi 1" as the app does, not "Ghế" as the storyboard did.
- **Masters.** Rendered MP4s are kept out of `assets-src` commits until the General's own commit adds their index entries.
