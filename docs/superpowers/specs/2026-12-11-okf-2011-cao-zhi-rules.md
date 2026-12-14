# OKF 2011 Cao Zhi Rules

Rules for the Identity General Cao Zhi (pack `okf`, year 2011). Written for the `add-general` gate on 2026-12-11; the developer confirms each block with "Correct" before any code.

## General

- **Name.** Cao Zhi (曹植), title "Eight Cups of Talent" (八斗之才).
- **Force, HP, gender.** Wei, 3 HP, male (developer's answer, 2026-12-11).
- **Deck.** Identity, add-on pack `okf`, `year: 2011`. Id `cao-zhi`.
- **Sources.** Wording: English Sanguosha, okf2011-cao-zhi. Chinese names and version history: Baidu Baike (三国杀一将成名扩充包).
- **Synergistic Partners.** Not applicable (Identity only).
- **Art and voice.** None yet: placeholder portrait, and `cao-zhi` goes into `NO_DEATH_VOICE`.

## Vietnamese (draft, pending the developer's approval)

| Item | Vietnamese |
|---|---|
| Name | Tào Thực |
| Title | Bát đẩu chi tài |
| Fallen Bloom | **Lạc anh:** Khi một người chơi khác bỏ hoặc lật một lá phán xét chuồn vào chồng bài bỏ, Tào Thực có thể lập tức lấy lá bài đó vào bài trên tay. |
| Wine Poems | **Tửu thi:** Khi mặt Tướng của Tào Thực đang ngửa, ông có thể lật mặt để dùng Tửu. Khi ông chịu sát thương lúc mặt Tướng đang úp, ông có thể lật mặt lại cho ngửa. |

## Engine changes these skills need

- **Cardless conversion (built).** `Conversion.cards` may be `0`, with `payable` and `cost` hooks. Using it pays the cost (Wine Poems: turn face down) and makes the card with no physical card, in the Play Phase or answering a window.
- **Fallen Bloom reads the log (changed from the confirmed plan).** The plan was an optional `reason` on `MoveCardEffect`. That cannot work here: moves of judgment and dead seats' cards run inside `applyEffect` and never reach a trigger, triggers on `after:CardMovedEvent` see only the event, and a reason on the event would change logged events and break the state-hash check that replays stored games. Fallen Bloom tells a discard from a use as Kingdom Wars Comity does: a used card goes to the pile right behind its `CardPlayedEvent` (a Recast is a play, so it counts as used), a Compete's cards right behind their `CardShownEvent`s, and a judgment card is credited to the seat of its `JudgmentEvent`. No engine change, no replay risk.

## Fallen Bloom (落英)

- **Wording.** "Whenever another character discards or flips a judgment card into the discard pile that is a club, Cao Zhi can immediately place this card into his hand."
- **Table.** Trigger, several times per turn, optional, any phase; the effect moves a card from the discard pile to his hand.
- **Trigger.** A club card enters the discard pile with `reason` `'discard'`, `'judgment'` or `'death'`, and the character who discarded it (or whose judgment it was, or who died) is not Cao Zhi.
  - **Clubs.** A card's printed suit is read as it lies in the pile.
  - **Judgment.** A judgment card that ends in the discard pile counts, including one a skill flips for another seat.
  - **Death.** Every card of a dead seat that goes to the discard pile counts.
- **Prompt (developer's decision).** One optional prompt per batch: Cao Zhi is asked once for each discard action that put club cards in the pile. Answering yes takes every club card of that batch. He may decline.
- **Not taken.**
  - A club card another character *used*, including a card used as another card (a club Sha, Yuan Shao's Random Strike, a converted card).
  - A card exchanged through Chains, or a card used in a Compete.
  - Any card Cao Zhi discarded himself, or his own judgment card.
- **Taken.** A replaced club equipment card; a club card discarded by Break; a club card discarded to pay a skill or card cost; a club card discarded during the Discard Phase.
- **Timing.** Immediately, before the next effect resolves. If another skill already took the card out of the pile, it is no longer there to take.
- **Face down.** It works while Cao Zhi is face down. It does not work while he is eliminated.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** not involved.
  - **Frequency:** once per batch, with no per-turn limit.
  - **Empty hand or no target:** the card goes to his hand whatever his hand holds; there is no target.

## Wine Poems (酒诗)

- **Wording.** "When Cao Zhi is face up, he can choose to flip face down to use Wine. When Cao Zhi takes damage while face down, he can flip face up."
- **Table.** Part 1: a cardless conversion with a flip cost, in the Play Phase and his own dying round, optional. Part 2: a trigger after damage, optional.
- **Part 1, flip to use Wine.**
  - **When.** Only while he is face up. Offered in his Play Phase and in his own dying round.
  - **Cost.** He turns face down. A face-down seat skips its next turn, and turns face up at the moment the engine would have started it (the existing face-down rule; Wine Poems does not change it).
  - **Effect.** He uses a Wine with no card (nothing leaves his hand).
    - In the Play Phase it sets the Wine turn flag: his next Sha this turn deals 1 extra damage.
    - In his dying round it heals him 1 HP, as a Wine used to rescue himself does.
  - **Limit (developer's decision).** A Wine used through Wine Poems in the Play Phase counts toward Wine's once-per-turn limit, as a Wine from his hand does. The rescue has no turn limit.
  - **Dying (developer's decision).** He may flip face down to use Wine to save himself.
  - **Optional.** He may decline.
- **Part 2, flip face up.**
  - **Condition (developer's decision).** He was face down when the damage was dealt. A seat that is face up when hit, then flips down to rescue itself, does not flip up afterwards.
  - **Timing (developer's decision).** After the damage resolves; a dying round that damage causes is settled first. If he died, nothing happens.
  - **Damage.** Any damage, from any source or none. A loss of HP is not damage.
  - **Frequency.** Each damage gives a chance; once he is face up the condition is false.
  - **Optional.** He may decline and stay face down.
- **Edge cases.**
  - **Hidden seat, reveal timing, lifted range:** not applicable in Identity.
  - **Damage source:** Part 2 does not read it.
  - **Empty hand, no legal target:** Part 1 needs no card and Wine has no target.
  - **Already face down at his turn:** unchanged engine rule.

## Preview films

- **Source.** `projects/content/preview-films/wei/cao-zhi_fallen-bloom/` and `cao-zhi_wine-poems/`, each with `en` and `vi`. The captions were approved by the developer on 2026-12-11.
- **Masters.** Rendered MP4s are kept out of `assets-src` until Cao Zhi's own commit adds their index entries.
