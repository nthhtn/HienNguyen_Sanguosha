# OKF 2012 Ma Dai Rules

Rules for the Identity General Ma Dai (pack `okf`, year 2012). Written for the `add-general` gate on 2026-12-15; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Ma Dai (马岱), title "Takes Charge in Danger" (临危受命).
- **Force, HP, gender.** Shu, 4 HP, male (developer's answer, 2026-12-15).
- **Deck.** Identity, add-on pack `okf`, `year: 2012`. Id `ma-dai`. Not a General in either deck; his Horsemanship is the existing skill of Ma Chao and Pang De.
- **Sources.** Wording and rulings: English Sanguosha, okf2012-ma-dai (the data file's English text follows the page with digits and the developer's decisions below). Chinese names: the same page and Baidu Baike.
- **Versions.** Baidu lists later versions of Sneak Attack (2013 on), which this slice does not use. The 2012 line there says distance 1, as the developer decided.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** The skin and card are crawled from the English Sanguosha page. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Mã Đại |
| Title | Lâm nguy thụ mệnh |
| Sneak Attack | **Tiềm tập:** Mỗi khi Mã Đại dùng Sát gây sát thương cho một người chơi ở khoảng cách 1, ông có thể phán xét. Nếu không phải cơ, thay vì chịu sát thương, mục tiêu bị giảm 1 Sinh lực tối đa. |
| Horsemanship | **Mã thuật:** Mã Đại luôn có Tọa kỵ công -1, tăng tầm đánh của ông thêm 1. |

English wording for the data file:

- **Sneak Attack.** "Whenever he damages someone at distance 1 with an attack, he can flip a judgment card. If it is not a heart, the target's maximum health is reduced by 1 rather than being damaged."
- **Horsemanship.** "He always has a -1 bonus, increasing his attack range by 1."

New texts, also drafts for approval:

| Item | English | Vietnamese |
|---|---|---|
| Sneak Attack hint | Judge: unless it is a heart, the target loses 1 max HP instead of taking damage | Phán xét: không phải cơ thì mục tiêu giảm 1 Sinh lực tối đa thay vì chịu sát thương |
| Judgment rule | Anything but a heart cuts the target's max HP by 1 instead of dealing damage. | Khác cơ thì mục tiêu giảm 1 Sinh lực tối đa thay vì chịu sát thương. |
| Outcome, not a heart | {source} loses 1 max HP instead of taking damage | {source} giảm 1 Sinh lực tối đa thay vì chịu sát thương |
| Outcome, heart | The damage goes ahead | Sát thương diễn ra |

## Sneak Attack (潜袭)

- **Wording.** "Whenever Ma Dai damages someone in range with an attack, he can flip a judgment card. If it is not a heart, the target's maximum health level is reduced by one rather than being damaged."
- **Table.** Optional trigger before his Sha's damage lands (`before:DamageEffect`, once per damage, with `acted` as Bare the Chest does). Built from existing patterns: a judgment ask, `ReduceMaxHpEffect`.
- **Developer's decisions (2026-12-15).**
  - **Range.** "In range" means distance 1 only.
  - **HP.** When the max HP cut leaves the HP above the new maximum, he loses 1 HP (an HP-loss event), as the page says.
  - **Attack.** "Attack" is his Sha.
- **When.** The damage is dealt by his own Sha (a Fire or Thunder Sha too), to the target the Sha was aimed at, and the target is at distance 1 from him. Distance counts his own modifiers, so Horsemanship brings a seat at distance 2 to distance 1. Not Duel, not a skill's damage, and not the damage a chain passes on to other seats.
- **Sequence.** He is asked before the damage; Use makes him judge (Chastity or Devil may change the card).
  - **Not a heart (as he counts suits).** The damage is cancelled, nothing is dealt, and no damage reaction fires.
    1. If the target's HP is above its new maximum, it loses 1 HP first, unless the new maximum is 0.
    2. Then its maximum HP drops by 1. At 0 it is eliminated at once, with no dying round, no rescue and no killer.
  - **A heart.** The damage goes ahead unchanged, Wine's extra damage included.
- **Declining.** The damage goes ahead and he is not asked again for it.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** once per damage.
  - **Max HP 1 target.** The max HP cut kills it (0 maximum), and the HP loss step is skipped.
  - **Bots.** Use it on a non-ally who would survive the damage; decline when the damage would kill.

## Horsemanship (马术)

- **Wording.** "Ma Dai always has a bonus -1, increasing his attack range by one."
- **Table.** Compulsory passive, the existing `horsemanship` skill (distance to other seats -1), as Ma Chao and Pang De have it. No new code; only his data file lists it.
- **Edge cases.** None beyond Ma Chao's.

## Preview films

- **Source.** `projects/content/preview-films/shu/ma-dai_sneak-attack/` and `ma-dai_horsemanship/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-15 for this session.
- **Made up.** The seats, cards, HP 4, the distances.
- **Masters.** Rendered MP4s go into `assets-src/preview/shu/` with the index entries in the General's own commit.
