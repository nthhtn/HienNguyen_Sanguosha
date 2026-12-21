# OKF 2013 Pan Zhang and Ma Zhong Rules

Rules for the Identity General Pan Zhang and Ma Zhong (pack `okf`, year 2013), one combined General like Guan Xing and Zhang Bao. Written for the `add-general` gate on 2026-12-21; the developer confirms the block with "Correct" before it is committed.

## General

- **Name.** Pan Zhang and Ma Zhong (潘璋 & 马忠), title "Tigers that Capture Dragons" (擒龙伏虎).
- **Force, HP, gender.** Wu, 4 HP, male (developer's answer, 2026-12-21).
- **Deck.** Identity, add-on pack `okf`, `year: 2013`. Id `pan-zhang-and-ma-zhong`. No counterpart in either deck.
- **Sources.** Wording: English Sanguosha, okf2013-pan-zhang-and-ma-zhong (fetched 2026-12-21). Chinese names: the same page.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** Skin and card from the English Sanguosha page (2026-12-21, see `assets-src/generals/`), with a face crop for the phone board. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (approved by the developer, 2026-12-21)

| Item | Vietnamese |
|---|---|
| Name | Phan Chương và Mã Trung |
| Title | Bắt rồng hàng hổ |
| Seize Weapon | **Đoạt đao:** Khi Phan Chương và Mã Trung bị sát thương do một lá Sát, họ có thể bỏ 1 lá bài để lấy vũ khí của người tấn công vào bài trên tay. |
| Silent Arrow | **Ám tiễn:** Kỹ năng bắt buộc. Khi Phan Chương và Mã Trung gây sát thương cho một người chơi không có họ trong tầm công kích, sát thương tăng thêm 1. |

English wording for the data file (the source text, with "attack" read as a Sha and "Weapon" as the card type):

- **Seize Weapon.** "When Pan Zhang and Ma Zhong are damaged by a Sha, they may discard 1 card to take the Weapon of the attacker and place it in their hand."
- **Silent Arrow.** "Compulsory. When Pan Zhang and Ma Zhong deal damage to a character who does not have them in their attack range, the damage is increased by 1."

| Item | English | Vietnamese |
|---|---|---|
| Seize Weapon hint | Discard 1 card: take the Weapon of the seat whose Sha damaged you | Bỏ 1 lá bài: lấy vũ khí của người vừa dùng Sát gây sát thương cho bạn |
| Silent Arrow hint | Damage to a seat whose attack range does not reach you is 1 more | Gây sát thương cho người không tới được bạn bằng tầm công kích: sát thương tăng thêm 1 |

## Seize Weapon (夺刀)

- **Table.** Optional trigger after damage (`after:DamageDealtEvent`, `ask`), then a card selection whose discard continues into a move of the Weapon.
- **Effect.** They discard any 1 card, hand or equipment (developer, 2026-12-21), and the attacker's Weapon moves from its equipment into their hand.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Which damage.** Damage from a Sha (developer, 2026-12-21), chain pass-along included since the cause travels with it. Damage from a Duel or a skill does not count.
  - **Asked only when** the source is another living seat wearing a Weapon and they hold a card to discard.
  - **Their own Weapon.** They may discard the Weapon they wear as the cost.
  - **Frequency.** Once per damage event.
  - **Bots.** Use it with a spare card (value below 3), never spending a Peach or Shan.

## Silent Arrow (暗箭)

- **Table.** Compulsory trigger before damage (`before:DamageEffect`, once per damage by `acted`): the amount goes up by 1.
- **Effect.** When the damage's source is them and the victim's attack range does not reach them (the victim's distance to them is above the victim's attack range, as the victim counts it), the damage is 1 more.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Which damage.** Any damage they deal, not only a Sha's (developer, 2026-12-21).
  - **Self-damage.** Damage to themselves is never increased.
  - **Frequency.** Once per damage instance.
  - **Bots.** Nothing to decide.

## Preview films

- **Source.** `projects/content/preview-films/wu/pan-zhang-and-ma-zhong_seize-weapon/` and `..._silent-arrow/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-21 for this session.
- **Made up.** Seats, cards, HP and ranges.
- **Masters.** The rendered MP4s are in `assets-src/preview/wu/` with the index entries in the General's own commit.
