# OKF 2012 Han Dang Rules

Rules for the Identity General Han Dang (pack `okf`, year 2012), in his original 2012 version. Written for the `add-general` gate on 2026-12-17; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Han Dang (韩当), title "Marquis of the Stone City" (石城侯).
- **Force, HP, gender.** Wu, 4 HP, male (developer's answer, 2026-12-17).
- **Deck.** Identity, add-on pack `okf`, `year: 2012`. Id `han-dang`. No counterpart in either deck.
- **Version (developer's decision, 2026-12-17).** The English Sanguosha page shows the 2013 rework (equipment as Sha, and a dying-round Relief). The developer chose the 2012 original, which is on Baidu Baike (三国杀一将成名扩充包) only. The English wording below is the project's translation of Baidu's Chinese, for the developer to confirm.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** The skin and card are crawled from the English Sanguosha page. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Hàn Đương |
| Title | Thạch Thành hầu |
| Horsebow | **Cung kỵ:** Trong giai đoạn ra bài, một lần mỗi lượt, Hàn Đương có thể bỏ 1 lá bài; tầm đánh của ông là vô hạn cho đến hết lượt. Nếu lá bài bỏ là trang bị, ông có thể bỏ 1 lá bài của một người chơi khác. |
| Relief | **Giải phiền:** Kỹ năng dùng một lần. Trong giai đoạn ra bài, Hàn Đương có thể chọn một người chơi. Mọi người chơi có người đó trong tầm đánh lần lượt phải chọn: bỏ 1 lá vũ khí, hoặc cho người đó rút 1 lá bài. |

English wording for the data file:

- **Horsebow.** "Once per Play Phase, he can discard 1 card, and his attack range is unlimited until the end of the turn. If the card he discarded is an Equipment card, he can discard 1 card of another character."
- **Relief.** "Single-use ability. During his Play Phase, he can choose a character. Every character with that character in their attack range must in turn choose: discard 1 Weapon card, or let that character draw 1 card."

New prompts and texts, also drafts for approval:

| Item | English | Vietnamese |
|---|---|---|
| Horsebow hint | Discard 1 card: your Sha reaches any distance this turn; an Equipment card also lets you discard 1 card of another seat | Bỏ 1 lá bài: Sát của bạn tới mọi khoảng cách trong lượt; nếu là trang bị, bạn còn bỏ 1 lá của người chơi khác |
| Relief hint | Once per game: choose a seat; each seat with it in range discards 1 Weapon or lets it draw 1 card | Một lần mỗi ván: chọn một người chơi; ai có người đó trong tầm bỏ 1 lá vũ khí hoặc cho người đó rút 1 lá bài |
| Discard pick | Choose a card to discard | Chọn một lá bài để bỏ |
| Seat pick (Relief) | Choose the seat | Chọn người chơi |
| Choice: discard a Weapon | Discard a Weapon | Bỏ một lá vũ khí |
| Choice: let it draw | Let That Seat Draw 1 Card | Cho người đó rút 1 lá bài |

## Horsebow (弓骑)

- **Wording (Baidu).** 弓骑：出牌阶段限一次，你可以弃置一张牌，令你的攻击范围无限直到回合结束；若你以此法弃置的牌为装备牌，你可以弃置一名其他角色的一张牌。
- **Table.** Active skill, once per Play Phase (a per-turn counter, spent at the last confirm), optional.
- **Cost.** He discards 1 card of his own, from his hand or his equipment.
- **Range (developer's decision, 2026-12-17).** Unlimited range is the Sha distance rule only: his Sha reach any seat this turn (the existing turn flag that lifts the Sha distance, as Heaven's Justice uses it). Other readers of attack range (Coerce, other seats' ranges) are unchanged.
- **Equipment bonus.** If the discarded card is an Equipment card (Weapon, Armor or Mount), he may then discard 1 card of another seat: a hand card at random, or one equipped card of his choice (`seatCardOptions`, as Sudden Attack does). Optional.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** once per Play Phase.
  - **No other seat holds a card.** The bonus is skipped.
  - **Bots.** Use it with a spare Equipment card or a spare card and a far foe.

## Relief (解烦)

- **Wording (Baidu).** 解烦：限定技，出牌阶段，你可以指定一名角色，攻击范围内含有该角色的所有角色须依次选择一项：弃置一张武器牌；或令该角色摸一张牌。
- **Table.** Active skill, once per game (a seat mark, spent at the confirm), optional, in his Play Phase.
- **Developer's decisions (2026-12-17).**
  - **The chosen seat.** Any living seat, himself included.
  - **Who chooses.** Every living seat whose attack range contains the chosen seat, Han Dang himself included when his range reaches it. The chosen seat is never in its own range.
  - **Weapons.** A Weapon from the hand or the equipment area counts.
- **Sequence.** In seat order starting with Han Dang, each affected seat chooses: discard 1 Weapon (and which one, when it holds several), or let the chosen seat draw 1 card. A seat with no Weapon can only let it draw. Each choice resolves before the next.
- **Range.** A seat's attack range is the usual one (Horsebow's unlimited-distance Sha flag does not change it).
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** once per game; declining does not spend it.
  - **Nobody affected.** If no seat has the chosen seat in range, it is not offered (not spent).
  - **Bots.** Choose a hurt ally who is in the range of several foes; each bot answers by discarding a spare Weapon, else letting the chosen seat draw when it is an ally, else discarding when it is a foe.

## Preview films

- **Source.** `projects/content/preview-films/wu/han-dang_horsebow/` and `han-dang_relief/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-17 for this session.
- **Made up.** The seats, ranges and the cards.
- **Masters.** Rendered MP4s go into `assets-src/preview/wu/` with the index entries in the General's own commit.
