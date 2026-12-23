# OKF 2013 Empress Fu Rules

Rules for the Identity General Empress Fu (pack `okf`, year 2013). Written for the `add-general` gate on 2026-12-21; the developer confirms the block with "Correct" before it is committed.

## General

- **Name.** Empress Fu (伏皇后), title "Desperate Last Note" (孤注一掷).
- **Force, HP, gender.** Qun, 3 HP, female (developer's answer, 2026-12-21).
- **Deck.** Identity, add-on pack `okf`, `year: 2013`. Id `empress-fu`. No counterpart in either deck.
- **Sources.** Wording: English Sanguosha, okf2013-empress-fu (fetched 2026-12-21). Chinese names: the same page.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** Skin and card from the English Sanguosha page (2026-12-21, see `assets-src/generals/`), with a face crop for the phone board. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (approved by the developer, 2026-12-21)

| Item | Vietnamese |
|---|---|
| Name | Phục Hoàng hậu |
| Title | Canh bạc cuối cùng |
| Anxious Fear | **Chuế khủng:** Khi một người chơi khác bắt đầu lượt của họ, nếu Phục Hoàng hậu đã mất Sinh lực, bà có thể đấu điểm với người đó. Nếu thắng, người đó bỏ qua giai đoạn ra bài. Nếu không thắng, khoảng cách của người đó đến bà được tính là 1 cho đến hết lượt. |
| Plead | **Cầu viện:** Khi Phục Hoàng hậu là mục tiêu của một lá Sát, bà có thể chọn một người chơi thứ ba có bài trên tay. Người đó phải cho xem 1 lá bài và đưa nó cho bà. Nếu lá bài đó không phải Thiểm, người đó cũng trở thành mục tiêu của lá Sát. |

English wording for the data file (the source text with "attack" read as a Sha, "Escape" as Shan, digits):

- **Anxious Fear.** "If Empress Fu is hurt, she may compete with another character at the start of their turn. If she wins, they skip their Play Phase. If she loses, their distance to her counts as 1 until the end of that turn."
- **Plead.** "When Empress Fu is targeted by a Sha, she may choose a third character who has cards in their hand. This character must reveal 1 card and give it to Empress Fu. If the revealed card is not a Shan, this character also becomes a target of the Sha."

| Item | English | Vietnamese |
|---|---|---|
| Anxious Fear hint | Compete when another seat's turn starts: win, it skips its Play Phase; lose, its distance to you counts as 1 | Đấu điểm khi lượt người khác bắt đầu: thắng thì họ bỏ giai đoạn ra bài, thua thì họ tới được bạn |
| Plead hint | A third seat gives you 1 hand card; unless it is a Shan, that seat is also a target of the Sha | Một người chơi thứ ba đưa bạn 1 lá bài, nếu không phải Thiểm thì cũng bị Sát |

## Anxious Fear (惴恐)

- **Table.** Optional trigger when another seat's Start Phase begins (`after:PhaseChangedEvent`, `ask`), then the shared compete code. Both flags exist already: the Play Phase skip and the one-way distance flag.
- **Effect.** She competes with that seat. Win: it skips its Play Phase. Lose (a tie loses): that seat's distance to her counts as 1 until the turn ends (developer, 2026-12-21: the penalty runs from them to her, so they can reach her).
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Condition.** She is hurt (HP below maximum) when the Start Phase begins, and both she and that seat hold a hand card.
  - **Frequency.** Once per other seat's turn.
  - **Bots.** Only against a foe, with a card of rank 9 or more.

## Plead (求援)

- **Table.** Optional trigger at the Sha's aimed step (`atStep(['sha-targeted'])`), asked at the step; the step goes on whichever way she answers.
- **Effect.**
  - She picks a third seat that holds a hand card and is not the Sha's user. It picks 1 hand card, shows it to everyone, and gives it to her (developer, 2026-12-21).
  - Unless the card is a Shan, that seat is aimed at by the same Sha as well, after hers (a second aimed step for the same card, with the same extra damage).
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Which attack.** A Sha aimed at her, once per aimed step. A Sha that also hits the third seat can be dodged on its own.
  - **No candidate.** Not asked when no other seat holds a card.
  - **Bots.** Always; the foe holding the most cards is picked, never an ally.

## Preview films

- **Source.** `projects/content/preview-films/qun/empress-fu_anxious-fear/` and `empress-fu_plead/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-21 for this session.
- **Made up.** Seats, cards, ranks and HP.
- **Masters.** The rendered MP4s are in `assets-src/preview/qun/` with the index entries in the General's own commit.
