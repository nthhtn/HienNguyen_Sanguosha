# OKF 2013 Yu Fan Rules

Rules for the Identity General Yu Fan (pack `okf`, year 2013). Written for the `add-general` gate on 2026-12-21; the developer confirms the block with "Correct" before it is committed.

## General

- **Name.** Yu Fan (虞翻), title "Crazy Scholar" (狂直之士).
- **Force, HP, gender.** Wu, 3 HP, male (developer's answer, 2026-12-21).
- **Deck.** Identity, add-on pack `okf`, `year: 2013`. Id `yu-fan`. No counterpart in either deck.
- **Sources.** Wording: English Sanguosha, okf2013-yu-fan (fetched 2026-12-21). Chinese names: the same page.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** Skin and card from the English Sanguosha page (2026-12-21, see `assets-src/generals/`), with a face crop for the phone board. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (approved by the developer, 2026-12-21)

| Item | Vietnamese |
|---|---|
| Name | Ngu Phiên |
| Title | Kẻ sĩ cuồng trực |
| Release Into Abyss | **Túng huyền:** Mỗi khi Ngu Phiên bỏ bài, ông có thể đặt các lá bài đó lên đầu chồng bài rút thay vì bỏ chúng. |
| Blunt Words | **Trực ngôn:** Khi lượt của Ngu Phiên kết thúc, ông có thể chọn một người chơi bất kỳ. Người đó lật lá bài trên cùng của chồng bài rút. Nếu là lá trang bị, người đó trang bị nó và hồi 1 Sinh lực. Nếu không, lá bài vào bài trên tay người đó. |

English wording for the data file (the source text with digits):

- **Release Into Abyss.** "Whenever Yu Fan discards cards, he may place them on the top of the deck instead of discarding them."
- **Blunt Words.** "At the end of his turn, Yu Fan may choose any character. That character reveals the top card of the deck. If it is an equipment card, they equip it and recover 1 unit of health. Otherwise, the card is placed in their hand."

| Item | English | Vietnamese |
|---|---|---|
| Release Into Abyss hint | Put a card of yours that is about to be discarded on top of the Draw Pile | Đặt lá bài của bạn sắp bị bỏ lên đầu chồng bài rút |
| Blunt Words hint | Pick a seat: it turns up the top card; Equipment is worn and heals 1 HP, any other card goes to its hand | Chọn một người chơi: lật lá trên cùng, trang bị thì trang bị và hồi 1 Sinh lực, không thì vào tay |

## Release Into Abyss (纵玄)

- **Table.** Optional rewrite before a discard (`before:MoveCardEffect`, `ask`). One small engine marker: `MoveCardEffect.discard`, set by the shared `discardMoves`, the discard-selection continuation, the Discard Phase and the Tools that discard a seat's card (`seatCardOptions`), so a skill can tell a discard from a card being used.
- **Effect.** The card goes on top of the Draw Pile (`toTop`) instead of the Discard Pile.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Which cards.** His own hand and equipment cards, however discarded: as a cost, in the Discard Phase, or forced by another seat's Tool or skill (developer, 2026-12-21). Not cards he uses, nor his Judgment area.
  - **How asked.** One ask per card (developer, 2026-12-21); declining discards that card as usual and it is not asked again. A discard of 2 cards asks twice; the last one placed ends up on top.
  - **Known limit.** A random hand card taken by Break (the "hand" option of a pick-a-card Tool) moves without passing through the rewrite, so it is not offered; a worn card taken that way is.
  - **Bots.** Always use it.

## Blunt Words (直言)

- **Table.** Optional trigger when his End Phase begins (`after:PhaseChangedEvent`, `ask`), then a seat pick (any living seat, himself included) and one revealed card (`RevealToProcessingEffect`).
- **Effect.** The picked seat turns up the top card of the Draw Pile. An Equipment card is equipped at once and the seat recovers 1 HP if it is hurt; any other card goes to its hand.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Full slot.** The new card replaces the worn card of the same slot, which is discarded (developer, 2026-12-21).
  - **Hurt.** The recovery happens only when the seat is hurt.
  - **Dead seat.** If the picked seat is gone by then, the card is discarded.
  - **Bots.** He picks an ally (a hurt one first, the one with the fewest cards next), himself otherwise, never a foe.

## Preview films

- **Source.** `projects/content/preview-films/wu/yu-fan_release-into-abyss/` and `yu-fan_blunt-words/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-21 for this session.
- **Made up.** Seats, cards, HP and the equipment card.
- **Masters.** The rendered MP4s are in `assets-src/preview/wu/` with the index entries in the General's own commit.
