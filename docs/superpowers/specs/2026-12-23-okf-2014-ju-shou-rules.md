# OKF 2014 Ju Shou Rules

Rules for the Identity General Ju Shou (pack `okf`, year 2014). Written for the `add-general` gate and confirmed by the developer on 2026-12-23.

## General

- **Name.** Ju Shou (沮授), title "Military Inspector with Ambitions for the Nation" (监军谋国).
- **Force, HP, gender.** Qun, 3 HP, male (developer's answer, 2026-12-23).
- **Deck.** Identity, add-on pack `okf`, `year: 2014`. Id `ju-shou`. No counterpart in either deck.
- **Sources.** Wording: English Sanguosha, okf2014-ju-shou (fetched 2026-12-23). Chinese wording: Baidu Baike.
- **Conflict settled.** The English page says Progressive Strategy matches "color or number"; the Chinese says suit or number in the Play Phase. The developer chose suit or number.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** Skin and card from the English Sanguosha page, with a face crop. No death voice.

## Vietnamese (approved by the developer, 2026-12-23)

| Item | Vietnamese |
|---|---|
| Name | Thư Thụ |
| Title | Giám quân mưu quốc |
| Progressive Strategy | **Tiệm doanh:** Trong giai đoạn ra bài của mình, khi Thư Thụ dùng một lá bài cùng chất hoặc cùng số với lá bài ông dùng ngay trước đó trong giai đoạn này, ông có thể rút 1 lá bài. |
| Arrow of the North | **Thỉ bắc:** Kỹ năng bắt buộc. Lần đầu tiên Thư Thụ chịu sát thương trong một lượt, ông hồi 1 Sinh lực. Mỗi lần chịu sát thương sau đó trong lượt ấy, ông mất 1 Sinh lực. |

## Progressive Strategy (渐营)

- **Table.** Optional trigger after he uses a card in his own Play Phase.
- **Effect.** He draws 1 card.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Previous card.** The card he used just before in the same Play Phase; the first card of the phase has none.
  - **Match.** The same suit or the same number. A card made from several cards has neither and never matches.
  - **Uses.** Answers he uses (such as Negate) count. A Sha played to answer a Duel or Barbarians is played, not used.
  - **Frequency.** Every match.
  - **Bots.** Always used.

## Arrow of the North (矢北)

- **Table.** Compulsory trigger after damage to him.
- **Effect.** The first damage of a turn: he recovers 1 HP. Each later damage of that turn: he loses 1 HP.
- **Edge cases.**
  - **Turn.** Any seat's turn.
  - **Amount.** One damage of any amount counts once.
  - **Dying.** It resolves after the damage, so a dying round comes first.
