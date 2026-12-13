# OKF 2011 Yu Jin Rules

Rules for the Identity General Yu Jin (pack `okf`, year 2011). Written for the `add-general` gate on 2026-12-13; the developer confirms the block with "Correct" before any code.

## General

- **Name.** Yu Jin (于禁), title "Wei Military Mainstay" (魏武之刚).
- **Force, HP, gender.** Wei, 4 HP, male (developer's answer, 2026-12-13).
- **Deck.** Identity, add-on pack `okf`, `year: 2011`. Id `yu-jin`.
- **Sources.** Wording: English Sanguosha, okf2011-yu-jin. Chinese names and version history: Baidu Baike (三国杀一将成名扩充包).
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** None yet: placeholder portrait.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Vu Cấm |
| Title | Ngụy Vũ chi cương |
| Heavy Resolve | **Nghị trọng:** Khi Vu Cấm không có giáp trong ô trang bị, Sát đen không có hiệu lực với ông. |

## Heavy Resolve (毅重)

- **Wording.** "When Yu Jin has no armor equipped, black-suited Attacks have no effect on him."
- **Table.** Passive and compulsory (the wording has no "can"), always on, any phase. It acts on a card aimed at him and moves no card. No engine change.
- **Trigger.** A Sha used by another seat is aimed at Yu Jin, at the Sha's armor step (`sha-armor`, where Black Shield acts), while no armor card is in his equipment area.
- **Which Sha (developer's decision: same as Black Shield).**
  - Any Sha whose colour is black, fire and lightning Attacks included.
  - A Sha with no colour (two cards used as one) still hits, as do red Sha.
  - A Duel is not affected: this reads Sha only.
- **Effect.** The Sha has no effect on him: it is logged as "no effect", he is not asked for a Shan, and he takes no damage. The Sha was used, so it still counts toward its user's limits and its card goes to the discard pile as usual. The Sha does not go on to other targets' effects it already had.
- **Not armor.** The skill is not an armor, so a Black Pommel, which ignores armor, does not bypass it.
- **Condition.** "No armor equipped" is read when the Sha reaches the armor step. If he equips armor, the skill is off from that moment, and it is on again when the armor leaves.
- **Always on.** It works while he is face down. Compulsory skills need no reveal in Identity.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** another seat's Sha only; he cannot be his own Sha's target.
  - **Frequency:** every black Sha, with no limit.
  - **Empty hand or no target:** the skill needs neither.
- **Bots.** The skill declares what it stops (as Black Shield does), so a bot does not waste a black Sha on him while he wears no armor.

## Preview films

- **Source.** `projects/content/preview-films/wei/yu-jin_heavy-resolve/`, `en` and `vi`. The captions were approved by the developer on 2026-12-13.
- **Masters.** Rendered MP4s are kept out of `assets-src` commits until the General's own commit adds their index entries.
