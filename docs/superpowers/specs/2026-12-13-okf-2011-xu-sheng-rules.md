# OKF 2011 Xu Sheng Rules

Rules for the Identity General Xu Sheng (pack `okf`, year 2011). Written for the `add-general` gate on 2026-12-13; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Xu Sheng (徐盛), title "Iron Arm of Jiang Dong" (江东的铁臂).
- **Force, HP, gender.** Wu, 4 HP, male (developer's answer, 2026-12-13).
- **Deck.** Identity, add-on pack `okf`, `year: 2011`. Id `xu-sheng`.
- **Sources.** Wording: English Sanguosha, okf2011-xu-sheng (the data file's English text follows the page with digits, so the Vietnamese and English texts carry the same numbers). Chinese names: the same page.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** None yet: placeholder portrait.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Từ Thịnh |
| Title | Cánh tay sắt của Giang Đông |
| Broken Arms | **Phá quân:** Khi Sát của Từ Thịnh gây sát thương cho một người chơi, ông có thể bắt người đó lật mặt, và người đó rút số lá bài bằng Sinh lực còn lại của họ sau sát thương, tối đa 5. |

English wording for the data file:

- **Broken Arms.** "Whenever his Sha damages a character, he can make that character turn over, and it draws as many cards as its health after the damage, at most 5."

New texts: none beyond the skill text (the ask uses the generic Use and Don't buttons, and the skill's hint is added if the hint test asks for it, as a draft for approval).

## Broken Arms (破军)

- **Wording.** "When Xu Sheng damages a player with an attack, he can flip their character card, and they draw X cards, where X is how much health they have after the damage."
- **Table.** Optional trigger after damage he deals, asked once per damaged seat (`after:DamageDealtEvent`, source him), with the offer made after any dying round, as Grudge's damage half does.
- **Damage that counts.** Damage caused by a Sha of his, played, converted or made by a skill (developer's decision), including a Sha with an element.
  - **Chain.** Each seat damaged along a chain by his Sha counts; he is asked for each and may pick any or all (the page's Clarification).
  - **Not counted.** Tool damage, skill damage, damage the Sha takes back, and damage to himself.
- **Offer.** Asked when the damage has resolved and the target is alive and not dying.
  - **Dying.** If the damage brings the target to the Brink of Death the offer waits for the dying round; if it dies, nothing is asked.
  - **Face.** Use and Don't.
- **Effect.** In order: the target's General turns over (developer's decision: either way, so a face-down target turns face up), then it draws X cards, X being its current HP, at most 5.
  - **X.** The HP it has when the offer resolves, never below 1 since a dead or dying target gets no offer.
  - **Short pile.** The draw uses the usual reshuffle.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** every damaging Sha, with no limit.
  - **Bots.** Use it on a non-ally; on an ally only when it is face down, since turning it over frees it.

## Preview films

- **Source.** `projects/content/preview-films/wu/xu-sheng_broken-arms/`, with `en` and `vi`. The storyboard was approved by the developer on 2026-12-13.
- **Vietnamese terms.** After approval I changed the captions' "lật Tướng" to the app's "lật mặt".
- **Masters.** Rendered MP4s go into `assets-src/preview/wu/` with the index entries in the General's own commit.
