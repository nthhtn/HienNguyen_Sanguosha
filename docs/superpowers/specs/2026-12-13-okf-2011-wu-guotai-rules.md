# OKF 2011 Wu Guotai Rules

Rules for the Identity General Wu Guotai (pack `okf`, year 2011). Written for the `add-general` gate on 2026-12-13; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Wu Guotai (吴国太), title "Fierce and Strong Empress" (武烈皇后).
- **Force, HP, gender.** Wu, 3 HP, female (developer's answer, 2026-12-13).
- **Deck.** Identity, add-on pack `okf`, `year: 2011`. Id `wu-guotai`.
- **Sources.** Wording: English Sanguosha, okf2011-wu-guotai (the data file's English text follows the page and the developer's decisions below). Chinese names: the same page.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** None yet: placeholder portrait.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Ngô Quốc Thái |
| Title | Vũ Liệt hoàng hậu |
| Exposure | **Cam lộ:** Trong giai đoạn ra bài, mỗi lượt một lần, Ngô Quốc Thái có thể chọn hai người chơi và hoán đổi toàn bộ trang bị của họ. Chênh lệch số lá trang bị phải nhỏ hơn số Sinh lực bà đã mất. |
| Amend | **Bổ ích:** Khi một người chơi hấp hối, Ngô Quốc Thái có thể lật cho xem một lá bài trên tay của người đó (ngẫu nhiên, hoặc do bà tự chọn nếu là chính bà). Nếu không phải lá Cơ bản, lá đó bị bỏ và người đó hồi 1 Sinh lực. Nếu không, người đó giữ lá bài. |

English wording for the data file:

- **Exposure.** "Once per turn, during her Play Phase, she can choose two characters and swap all their equipment. The difference in the number of equipped cards must be less than the amount of health she is missing."
- **Amend.** "When any character is on the brink of death, she can reveal one of their hand cards (at random, or her choice if it is her own). If it is not a Basic card, it is discarded and that character recovers 1 health. Otherwise, the character keeps the card."

New texts, also drafts for approval:

| Item | English | Vietnamese |
|---|---|---|
| Exposure, first seat | Choose a seat to swap equipment | Chọn một người chơi để hoán đổi trang bị |
| Exposure, first seat button | Choose | Chọn |
| Exposure, other seat | Choose the other seat | Chọn người chơi còn lại |
| Amend, her own card | Choose one of your hand cards to reveal | Chọn một lá bài trên tay để lật cho xem |
| Amend, button | Reveal | Lật bài |

## Exposure (甘露)

- **Wording.** "Once per turn, Wu Guotai can choose two characters and swap all their equipment. The difference in the number of equipped items must be less than the amount of health Wu Guotai is missing."
- **Table.** Active skill, `usesPerTurn` 1, in her Play Phase, optional. Developer's decisions: Play Phase once per turn; the difference must be strictly less than her missing HP (the page's Clarification says "or equal", the developer chose the skill text).
- **Condition.** She is hurt and two living seats exist whose equipment counts differ by less than her missing HP (two seats with equal counts qualify). At full HP the skill is not offered.
- **Choice.** She picks a first seat among the living seats that have such a partner, then the other seat among its valid partners. Herself may be either.
- **Swap.** All equipment of one seat goes to the other and the reverse, as one instance each.
  - **Order.** The first seat's cards go to a temporary place, the second seat's cards to the first seat, then the temporary cards to the second seat, so no card replaces another and each seat's loss is one instance (Armed Consorts draws per card, Whirlwind asks once per instance).
  - **Empty side.** A seat with no equipment may receive all of the other's.
  - **Equal counts.** The swap still happens, even when it changes nothing visible.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** once per turn, counted when she starts it.
  - **Bots.** Use it to take a strong weapon or armor from a foe, or give a better set to an ally, within the limit.

## Amend (补益)

- **Wording.** "When any player is on the brink of death, Wu Guotai can reveal one of their hand cards. If it is not a basic card, it is discarded, and the target is healed for one health. Otherwise, the player keeps the card."
- **Table.** Optional trigger when a seat enters the Brink of Death, before the Peach round (`before:DyingEffect`, `entering`), once per dying instance, asked each time. Developer's decision: one ask on entering the dying round, then the round goes on as usual.
- **Who.** Any seat on the Brink of Death, herself included, as long as that seat has a hand card.
- **Card.** One hand card of the dying seat, shown to everyone.
  - **Another seat.** The card is random.
  - **Herself.** She chooses which of her own hand cards.
- **Result.** A card that is not Basic (a Tool or Equipment card) is discarded and the seat recovers 1 HP, as a heal by her (so Fa Zheng's Grudge sees it). A Basic card returns to the seat's hand.
  - **Not a Peach.** It heals only 1, and works in any turn, Complete Kill included.
  - **Still dying.** If the seat is still at 0 HP or less, the Peach round goes on as usual.
  - **Once per instance.** She is not asked again for the same Brink of Death.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** once per dying instance.
  - **Bots.** Use it for herself and allies, and for a foe never.

## Preview films

- **Source.** `projects/content/preview-films/wu/wu-guotai_exposure/` and `wu-guotai_amend/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-13.
- **Seat names.** The Vietnamese captions say "Người chơi n" as the app does.
- **Masters.** Rendered MP4s go into `assets-src/preview/wu/` with the index entries in the General's own commit.
