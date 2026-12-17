# OKF 2012 Hua Xiong Rules

Rules for the Identity General Hua Xiong (pack `okf`, year 2012). Written for the `add-general` gate on 2026-12-17; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Hua Xiong (华雄), title "Devil General" (魔将).
- **Force, HP, gender.** Qun, 6 HP, male (developer's answer, 2026-12-17).
- **Deck.** Identity, add-on pack `okf`, `year: 2012`. Id `hua-xiong`. No counterpart in either deck.
- **Sources.** Wording and rulings: English Sanguosha, okf2012-hua-xiong (the data file's English text follows the page with digits). Chinese names: the same page and Baidu Baike, which agrees.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** The skin and card are crawled from the English Sanguosha page. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Hoa Hùng |
| Title | Ma tướng |
| Reliant on Valor | **Thị dũng:** Kỹ năng bắt buộc. Mỗi khi Hoa Hùng chịu sát thương từ một lá Sát đỏ hoặc một lá Sát có Tửu, ông giảm 1 Sinh lực tối đa. |

English wording for the data file:

- **Reliant on Valor.** "Compulsory. Whenever he is damaged by a red Sha or by a Sha with Wine, he must reduce his maximum HP by 1."

New text, also a draft for approval:

| Item | English | Vietnamese |
|---|---|---|
| Hint | Damaged by a red Sha or a Sha with Wine: lose 1 max HP | Chịu sát thương từ Sát đỏ hoặc Sát có Tửu: giảm 1 Sinh lực tối đa |

## Reliant on Valor (恃勇)

- **Wording.** "Whenever Hua Xiong is damaged by either a red attack or an attack with wine, he must reduce his maximum health level by one unit."
- **Table.** Compulsory trigger after damage is dealt to him (`after:DamageDealtEvent`), once per damage instance. Built from existing patterns plus one small engine addition (developer's decision, 2026-12-17).
- **Which damage.** Damage to him whose cause is a Sha that is either red or boosted by Wine, from any source, a chained pass-along of such damage included (developer's decision).
  - **Red.** The Sha as used: a red physical card, or a converted card that counts as red (the colour the used card carries). A Fire Attack of a red suit counts.
  - **Wine.** The Sha was boosted by Wine, which the damage cause records (`cause.wine`), set by the Sha card when Wine added its 1 extra damage. Not any other extra damage (Bare the Chest).
- **Effect.** His maximum HP drops by 1. His HP is capped at the new maximum (no HP loss); at 0 maximum HP he is out at once with no dying round and no killer.
- **Once.** A red Sha with Wine, or several points of damage from one Sha, cost 1 maximum HP in all.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** every such damage instance; he cannot decline it.
  - **Other colours.** A black Sha without Wine, a Duel, a Tool and a skill's damage do not trigger it.
  - **Bots.** Nothing to decide; they avoid nothing special.

## Preview films

- **Source.** `projects/content/preview-films/qun/hua-xiong_reliant-on-valor/`, with `en` and `vi`. The storyboard was approved by the developer on 2026-12-17 for this session.
- **Made up.** The seats, the cards, HP 6.
- **Masters.** The MP4s go into `assets-src/preview/qun/` with the index entries in the General's own commit.
