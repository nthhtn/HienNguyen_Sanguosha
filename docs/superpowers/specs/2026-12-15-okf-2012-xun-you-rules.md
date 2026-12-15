# OKF 2012 Xun You Rules

Rules for the Identity General Xun You (pack `okf`, year 2012). Written for the `add-general` gate on 2026-12-15; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Xun You (荀攸), title "Cao Wei's King of Strategy" (曹魏的谋主).
- **Force, HP, gender.** Wei, 3 HP, male (developer's answer, 2026-12-15).
- **Deck.** Identity, add-on pack `okf`, `year: 2012`. Id `xun-you`. No counterpart in either deck (Xun Yu, `xun-yu`, is a different General).
- **Sources.** Wording and rulings: English Sanguosha, okf2012-xun-you (the data file's English text follows the page with digits). Chinese names: the same page and Baidu Baike.
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** The skin and card are crawled from the English Sanguosha page. No death voice: the id goes into `NO_DEATH_VOICE`.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Tuân Du |
| Title | Mưu chủ của Tào Ngụy |
| Element of Surprise | **Kỳ sách:** Trong giai đoạn ra bài, một lần mỗi lượt, nếu Tuân Du còn ít nhất 1 lá bài trên tay, ông có thể dùng toàn bộ bài trên tay như một lá cẩm nang không trì hoãn bất kỳ. |
| Wisdom and Foolishness | **Trí ngu:** Mỗi khi Tuân Du chịu sát thương, ông có thể rút 1 lá bài rồi cho mọi người xem bài trên tay. Nếu tất cả cùng màu, nguồn sát thương phải bỏ một lá bài trên tay. |

English wording for the data file:

- **Element of Surprise.** "Once during his Play Phase, if he has at least 1 hand card, he can use his entire hand as any non-delay Tool."
- **Wisdom and Foolishness.** "Whenever he is damaged, he can draw 1 card and then show his hand. If all the cards are the same color, the source of damage must discard a hand card."

New prompts, also drafts for approval:

| Item | English | Vietnamese |
|---|---|---|
| Tool pick | Choose a Tool to use with your whole hand | Chọn một cẩm nang để dùng bằng toàn bộ bài trên tay |
| Target pick | Choose the targets | Chọn mục tiêu |
| Discard pick | Choose a hand card to discard | Chọn một lá bài trên tay để bỏ |

## Element of Surprise (奇策)

- **Wording.** "Once during his Action Phase, if Xun You has at least one hand card, he can use his entire hand as any non-delay tool card."
- **Table.** Active skill, `usesPerTurn` 1, in his Play Phase, optional. Developer's decision (gap, 2026-12-15): built as an active skill with no engine change, so his whole hand stays as the Tool's real cards.
- **Offered when.** He has at least 1 hand card and at least 1 non-delay Tool that his whole hand could be used as has a legal target (or needs none).
- **Which Tools.** Every non-delay Tool of the game's deck that can be used in the Play Phase: Barbarians, Hail of Arrows, Peach Garden, Harvest, Draw Two, Duel, Break, Steal and Coerce. Not Wuxie or Wuxie Kingdom (not used in a Play Phase), not a delayed Tool.
- **Sequence.**
  1. He picks the Tool, then its targets (none for Barbarians, Hail of Arrows, Peach Garden, Harvest and Draw Two).
  2. On the last confirm, the use is spent and his entire hand moves to the processing zone.
  3. The Tool is used with those cards as its cards, so a Wuxie can answer it as for any Tool.
  4. When it has resolved, the cards go to the discard pile.
  - **Cancel.** Backing out at any pick changes nothing and does not spend the use.
- **Colour (page's ruling).** The Tool is red when all the cards are red, black when all are black, and has no colour when they are mixed. It has no suit and no rank.
- **Hand only.** Equipped cards are not part of it.
- **Counts as a Tool.** Not a Sha, and with no play limit of its own.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** once per Play Phase, counted when he confirms.
  - **No legal target.** A Tool with no legal target is not offered (Duel with no other living seat, for example).
  - **Few cards.** One card is enough, and he is left with an empty hand.
  - **Bots.** Use it with 3 or more cards: Barbarians or Hail of Arrows when foes outnumber allies, Peach Garden when allies are hurt and foes are not, else Duel at the weakest foe.

## Wisdom and Foolishness (智愚)

- **Wording.** "Whenever Xun You is damaged, he can draw a card and then show his hand. If all the cards are the same color, the source of damage must discard a hand card."
- **Table.** Optional trigger after the damage is dealt (`after:DamageDealtEvent`, as Counterstrike and Evil Hero are), once per damage instance. Built from existing patterns.
- **Instance.** Several points from one action (a Wine Sha) are one damage instance: he draws once and the source discards once.
- **Sequence.** He is asked once the damage has landed. If he uses it:
  1. He draws 1 card.
  2. He shows every hand card to all seats, which are hidden again afterwards.
  3. If every card is the same colour, the damage source discards a hand card of its own choice.
- **Same colour.** All red or all black, by the colour as its owner counts it (a suit-changing skill applies). A hand of one card is always the same colour, so with no cards when damaged (he draws 1) the source discards.
- **No source.** Damage with no source (Lightning) makes nobody discard. He still draws and shows.
- **Source is himself.** A source of his own damage discards a hand card as any source does.
- **Source with no hand cards.** Nothing happens to it.
- **Death.** He is still asked while in the Brink of Death (the damage has not killed him yet, and a card he draws can help); he is not asked once he is eliminated.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Frequency:** every time he is damaged.
  - **Short draw pile.** He draws what is there after the usual reshuffle.
  - **Bots.** Always use it.

## Preview films

- **Source.** `projects/content/preview-films/wei/xun-you_element-of-surprise/` and `xun-you_wisdom-and-foolishness/`, each with `en` and `vi`. The storyboards were approved by the developer on 2026-12-15 for this session.
- **Made up.** Seats Người chơi 2 and 3, three red cards in the hand, HP 3.
- **Masters.** Rendered MP4s go into `assets-src/preview/wei/` with the index entries in the General's own commit.
