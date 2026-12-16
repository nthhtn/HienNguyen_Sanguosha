# OKF 2012 Bu Lianshi Rules

Rules for the Identity General Bu Lianshi (pack `okf`, year 2012). Written for the `add-general` gate on 2026-12-16; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Bu Lianshi (步练师), title "Uncrowned Queen" (无冕之后).
- **Force, HP, gender.** Wu, 3 HP, female (developer's answer, 2026-12-16).
- **Deck.** Identity, add-on pack `okf`, `year: 2012`. Id `bu-lianshi`. No counterpart in either deck.
- **Sources.** Wording and rulings: English Sanguosha, okf2012-bu-lianshi (the data file's English text follows the page with digits and the developer's decisions below). Chinese names: the same page and Baidu Baike.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** The skin and card are crawled from the English Sanguosha page. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Bộ Luyện Sư |
| Title | Hậu không vương miện |
| Pity | **An tuất:** Một lần mỗi lượt, Bộ Luyện Sư có thể chọn hai người chơi khác có số bài trên tay khác nhau. Người có ít bài trên tay hơn lấy một lá bài trên tay của người có nhiều hơn và cho mọi người xem lá đó. Nếu lá đó không phải bích, Bộ Luyện Sư rút 1 lá bài. |
| Memory | **Truy ức:** Khi Bộ Luyện Sư chết, bà có thể chọn một người chơi bất kỳ không phải người giết bà. Người đó hồi 1 Sinh lực và rút 3 lá bài. |

English wording for the data file:

- **Pity.** "Once per turn, she can choose two other characters with different numbers of hand cards. The character with fewer hand cards takes a hand card from the character with more, and shows it. If it is not a spade, she draws 1 card."
- **Memory.** "When she dies, she can choose any character who did not kill her. That character recovers 1 HP and draws 3 cards."

New prompts, also drafts for approval:

| Item | English | Vietnamese |
|---|---|---|
| Pity hint | Two seats with different hand sizes: the smaller takes a random card from the larger and shows it; not a spade, you draw 1 | Hai người chơi có số bài khác nhau: người ít bài lấy ngẫu nhiên một lá của người nhiều bài và cho xem; không phải bích thì bạn rút 1 lá |
| Memory hint | Choose a seat that did not kill you: it recovers 1 HP and draws 3 cards | Chọn một người chơi không phải người giết bạn: người đó hồi 1 Sinh lực và rút 3 lá bài |
| First seat | Choose the seat that takes the card | Chọn người chơi sẽ lấy bài |
| Second seat | Choose the seat to take a card from | Chọn người chơi bị lấy bài |
| Memory pick | Choose a seat to recover and draw | Chọn một người chơi để hồi Sinh lực và rút bài |

## Pity (安恤)

- **Wording.** "Once per turn, Bu Lianshi can choose two other characters with different numbers of hand cards. The character with fewer hand cards displays and takes a hand card from the character with more hand cards. If it is not a spade, Bu Lianshi draws one card."
- **Table.** Active skill in her Play Phase (Baidu: once per Play Phase), optional, once per turn. Built from existing patterns: a seat pick, a random hand card taken, `ShowCardEffect`, `draw`.
- **Picks.** Two other living seats, never herself. She picks the first seat (the one that will take), then the second from the seats whose hand size differs from the first's. A first seat with no such partner is not offered. The use is spent only when both are confirmed; Cancel at either pick changes nothing.
- **Developer's decision (2026-12-16).** The card taken is a random hand card of the seat with more cards.
- **Effect.** In order:
  1. The seat with fewer hand cards takes that card into its hand (it may hold none).
  2. The card is shown to every seat.
  3. If it is not a spade (by the taking seat's count of suits), she draws 1 card.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** once per turn, spent at the last confirm.
  - **Allies or foes.** Any two other seats, as the page says; she may favour her own side.
  - **Bots.** Take from a non-ally into an ally's hand when both exist, else between allies for the card draw; at least one seat with a different hand size is needed.

## Memory (追忆)

- **Wording.** "When Bu Lianshi dies, she can choose any player that did not kill her. This player recovers one health and draws three cards."
- **Table.** Optional trigger after her death (`afterDeath`, as Bottomless Tears is): she is out, and her player chooses.
- **Who.** Any living seat except the one that killed her; with no killer (damage with no source), any living seat.
- **Effect.** The chosen seat recovers 1 HP, then draws 3 cards. At full HP it only draws.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** she dies once.
  - **No seat to choose.** Not asked.
  - **Bots.** Give it to an ally (the hurt one first); with no ally, decline.

## Preview films

- **Source.** `projects/content/preview-films/wu/bu-lianshi_pity/` and `bu-lianshi_memory/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-16 for this session.
- **Made up.** The seats, hand sizes, the cards, HP.
- **Masters.** Rendered MP4s go into `assets-src/preview/wu/` with the index entries in the General's own commit.
