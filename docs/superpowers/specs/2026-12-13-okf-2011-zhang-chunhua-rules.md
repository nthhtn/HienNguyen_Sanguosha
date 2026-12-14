# OKF 2011 Zhang Chunhua Rules

Rules for the Identity General Zhang Chunhua (pack `okf`, year 2011). Written for the `add-general` gate on 2026-12-13; the developer confirms each block with "Correct" before any code. These are the 2011 skills; OKF 2012 reworks her, and that version is a later slice.

## General

- **Name.** Zhang Chunhua (张春华), title "Cold Blooded Empress" (冷血皇后).
- **Force, HP, gender.** Wei, 3 HP, female (developer's answer, 2026-12-13).
- **Deck.** Identity, add-on pack `okf`, `year: 2011`. Id `zhang-chunhua`.
- **Sources.** Wording: English Sanguosha, okf2011-zhang-chunhua. Chinese names and version history: Baidu Baike (三国杀一将成名扩充包).
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** None yet: placeholder portrait.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Trương Xuân Hoa |
| Title | Lãnh huyết hoàng hậu |
| Unfeeling | **Tuyệt tình:** Mọi sát thương Trương Xuân Hoa gây ra đều được coi là mục tiêu mất Sinh lực. |
| Mourning | **Thương thệ:** Mỗi khi số bài trên tay của Trương Xuân Hoa ít hơn số Sinh lực nàng đã mất, nàng có thể rút bài cho đến khi số bài trên tay bằng số Sinh lực đã mất. Kỹ năng này không kích hoạt trong giai đoạn bỏ bài của nàng. |

## Unfeeling (绝情)

- **Wording.** "All of Zhang Chunhua's damage is considered to be the target losing health."
- **Table.** Passive and compulsory, always on, any phase; a `before:DamageEffect` trigger rewrites the damage into HP loss. No engine change.
- **Effect.** Any damage she deals, from a card or a skill, is applied as the target losing that many HP, not as damage. She cannot choose to avoid it.
- **What follows from HP loss (from the page's clarifications).**
  - **Not elemental.** It never carries a nature, so it never starts or passes along a chain.
  - **No damage reactions.** Skills that react to damage do not trigger: Evil Hero, Feedback, Bestowed Rouse, Unyielding, Exile, Wine Poems' flip-up and the like.
  - **Armor and weapons.** Damage-only effects do nothing to it: Wood Armor and Silver Lion (they act on damage), and her own Ice Sword, Ancient Scimitar and Longbow (they need damage to be dealt).
  - **No kill reward or penalty.** If she kills a Rebel she draws no cards, and as Lord, killing a Loyalist costs her no hand: the reward and penalty read damage.
  - **A bigger Sha.** A Wine-boosted Sha still takes the extra point, as HP loss.
- **Timing.** The rewrite happens before the damage is applied, so nothing records damage.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** only damage with her seat as its source. Damage dealt to her is not rewritten.
  - **Frequency:** every time, with no limit.
  - **Empty hand or no target:** the skill needs neither.

## Mourning (伤逝)

- **Wording.** "Whenever the number of cards in Zhang Chunhua's hand falls below the number of units of health that she has lost, she may draw cards until she has as many hand cards as she has units of health missing. This ability does not activate during her discard phase."
- **Table.** Trigger, optional (developer's decision), any phase except her own Discard Phase; the effect draws.
- **Trigger.** Her hand holds fewer cards than her lost HP (maximum HP minus current HP), when
  - a card leaves her hand (used, discarded or taken): once per instance of cards leaving (one effect moving several cards asks once);
  - or her lost HP grows by damage;
  - or her lost HP grows by plain HP loss (developer's decision: any HP loss counts).
- **Effect.** She may draw until her hand equals her lost HP. If her hand is already as large, nothing is asked.
- **Timing.** A used Peach leaves her hand before its effect resolves, so Mourning triggers before the HP is recovered: at 2 cards and 1 HP lost it draws at once, leaving 2 cards and 2 HP.
- **Not in her Discard Phase.** While it is her own turn's Discard Phase, discarding does not trigger it. A trigger that comes later (such as damage in another phase) works as usual.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** not read.
  - **Frequency:** every time the condition becomes true, with no limit.
  - **Empty hand:** she draws as many as her lost HP.
  - **At full HP:** nothing is lost, so nothing triggers.

## Preview films

- **Source.** `projects/content/preview-films/wei/zhang-chunhua_unfeeling/` and `zhang-chunhua_mourning/`, each with `en` and `vi`. The captions were approved by the developer on 2026-12-13.
- **Masters.** Rendered MP4s are kept out of `assets-src` commits until the General's own commit adds their index entries.
