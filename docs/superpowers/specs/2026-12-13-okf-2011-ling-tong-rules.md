# OKF 2011 Ling Tong Rules

Rules for the Identity General Ling Tong (pack `okf`, year 2011). Written for the `add-general` gate on 2026-12-13; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Ling Tong (凌统), title "Bold Passion and Strong Courage" (豪情烈胆).
- **Force, HP, gender.** Wu, 4 HP, male (developer's answer, 2026-12-13).
- **Deck.** Identity, add-on pack `okf`, `year: 2011`. Id `ling-tong`.
- **Sources.** Wording: English Sanguosha, okf2011-ling-tong (the data file's English text follows the page with digits and the developer's decisions below, so the Vietnamese and English texts carry the same numbers). Chinese names: the same page.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** None yet: placeholder portrait.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Lăng Thống |
| Title | Hào tình liệt đảm |
| Whirlwind | **Toàn phong:** Mỗi khi Lăng Thống mất bài trang bị, ông có thể chọn một: tấn công một người chơi khác mà không cần lá Sát, hoặc gây 1 sát thương cho người chơi ở khoảng cách 1 trở xuống. Mất nhiều lá trang bị cùng lúc chỉ tính một lần. |

English wording for the data file:

- **Whirlwind.** "Whenever he loses equipment, he can choose one: attack any other character without a Sha card, or deal 1 damage to a character at distance 1 or less. Losing several equipment cards at the same time counts once."

New texts, also drafts for approval:

| Item | English | Vietnamese |
|---|---|---|
| Option, attack | Attack Someone | Tấn công một người chơi |
| Option, damage | Deal 1 Damage | Gây 1 sát thương |
| Seat pick | Choose a target seat | Chọn một người chơi làm mục tiêu |

## Whirlwind (旋风)

- **Wording.** "Whenever Ling Tong loses equipment, he can either immediately attack someone or deal damage to a character within range."
- **Table.** Optional trigger after a card moves out of his equipment, once per instance (the `lastOfInstance` check Armed Consorts' Kingdom Wars variant uses). The effect is a choice of two options and a seat.
- **Trigger.** Any card leaving his equipment area for another zone: taken, broken, replaced, given or discarded as a cost (developer's decision). Cards leaving together are one instance.
  - **Replacement.** The old card is discarded and the skill is asked before the new card is equipped.
  - **Dying.** It is not asked once he is out of the game.
- **Choice.** Attack, Damage, or Don't.
  - **Attack.** A Sha used by him at any other living seat, at any distance (developer's decision), with no Sha card used up. It is not played, so it does not count toward his one Sha a turn, and it carries no element. Seats a Sha cannot target are not offered.
  - **Damage.** 1 damage from him to another living seat at distance 1 or less, never a Sha, so it cannot be answered (developer's decision).
  - **No target.** An option with no seat to aim at is not offered; with neither, he is not asked.
- **Sha rules.** The Sha resolves like any Sha: the target may answer with a Shan, armor and skills apply. Wine, if he used it earlier this turn, boosts it as the engine's Wine rule says.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** every instance of equipment loss, with no limit.
  - **Bots.** Take the attack on a foe that is hurt or weak, else the damage on a foe at distance 1, and decline when only allies are available.

## Preview films

- **Source.** `projects/content/preview-films/wu/ling-tong_whirlwind/`, with `en` and `vi`. The storyboard was approved by the developer on 2026-12-13.
- **Seat names.** The Vietnamese captions say "Người chơi 2" as the app does.
- **Masters.** Rendered MP4s go into `assets-src/preview/wu/` with the index entries in the General's own commit.
