# Strategic Advantage Part 4 (Alliance Marks) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Once per Play Phase a player may give 1 to 3 marked hand cards to a player of another Kingdom, or with none shown, and draws as many if that player shows a Kingdom.

**Architecture:**

- **One whole action:** The engine offers `GiveAllianceCardsAction` as a template that carries what may be picked, as a Sha at several targets does. The player picks in a window and sends the filled action.
- **Why no question opened by the game:** A question on the table would tell every seat that this player holds a marked card, even if they then cancel.
- **The rule stays in content:** How many cards, how often, who may receive and who makes the giver draw come from a rule object on the content registry. The engine knows only the mark, the move and the count.

**Tech Stack:** TypeScript, Jest (projects `engine`, `content`, `bots`, `sim`, `server`, `protocol`, `app`), Angular standalone components with signals.

**Spec:** `docs/superpowers/specs/2026-12-23-strategic-advantage-pack-design.md`. This is the last of its four parts, built on part 3 (`claude/strategic-advance-part-3-7c7a59`, pull request nthhtn/HienNguyen_Sanguosha#145).

## Global Constraints

- **Pack:** `strategicAdvantage` stays `production: false`.
- **Without the pack nothing moves:** The same seed gives the same game and the same `stateHash`. An unmarked card has no `alliance` key at all, and `phaseUses` is absent until used.
- **Layering:** No game rule in an Angular component. The window shows only what the template carries, "You draw 2 cards" included.
- **Secrecy:** Nothing sent to another seat says that a hidden card is marked, or that a player may give one.
- **UI text:** English labels in Title Case, sentences in sentence case. Vietnamese in sentence case, all of it draft. Ids are never shown.
- **Docs:** Follow the documentation style in `CLAUDE.md`.
- **Git:** Never push to or merge into `main`. Commit messages end with the attribution line the session gives.

## Review Focus

- **The clock runs out, or the turn ends, while the window is open:** It closes and nothing is given (Task 4).
- **A remote player sends a bad gift** (an unmarked card, a card under Wooden Ox, the same card twice, four cards, no cards, an ally, a value that is no list): It is refused and the game is unchanged (Task 1).
- **Giving the last hand card:** Skills that react to an empty hand still act, and the giver still draws for the gift (Task 2).
- **A marked card used, discarded, worn or judged with:** The badge shows on it wherever its face shows, and goes when it is drawn face down by someone else (Tasks 1 and 4).
- **A marked fire or thunder Sha:** The badge and the nature sign both show, at the small size too (Task 4).

## Decisions

The spec settles the rules. These are the smaller points it leaves open.

- **Wooden Ox:** Cards under it cannot be given, as the spec says they are not hand cards. The gift reads the real hand.
- **Order:** The gift is logged, the cards move, then the giver draws. Whether the receiver shows a Kingdom is read when the gift is made.
- **Cancel:** Closing the window costs nothing, and no other seat learns of it.
- **Ambitionists:** Another Ambitionist shows a Kingdom of one, so giving to them draws.
- **The window:** One window with two steps, first the cards, then the player. Each player shows what the giver would draw.
- **The badge** shows wherever a marked card's face does: The hand, windows, equipment, discard pile and Info. The Info window adds one line that says what the mark does, and the Wiki's list of copies shows it too.
- **Bots:** "The last foe" is read as: With only one living player left who is not an ally, a bot gives nothing.
- **Protocol:** `ActionSchema` checks only `kind` and `seatId`, and the server accepts only what the engine offered. The schema needs no change and `PROTOCOL_VERSION` stays 4, as in parts 1 to 3. A test covers the new action.

## File Map

| File | Responsibility |
|---|---|
| `projects/engine/src/lib/domain/types.ts`, `cards/deck.ts`, `domain/redact.ts` | The mark on a card, its deal and its masking |
| `projects/engine/src/lib/rules/allianceGift.ts` | What may be given now, and the check of a filled action |
| `projects/engine/src/lib/registry/types.ts` | `AllianceGiftRule` on `ContentRegistry` |
| `projects/engine/src/lib/pipeline/{actions,events,resolve}.ts`, `rules/{legality,offered,playbackTiming}.ts` | The action, its event and its resolution |
| `projects/content/src/lib/shared/alliance.ts` | The rule itself |
| `projects/bots/src/lib/rules/alliance-marks.ts` | The bot rule |
| `projects/app/src/app/game-board/alliance-gift-dialog.ts` | The window |
| `projects/app/src/app/game-board/{action-list,playing-card,card-info-pane,action-history}.ts` | Button, badge, Info line, history line |

Specs sit beside the file they test.

---

### Task 1: The mark and the action in the engine

**Files:**
- Create: `projects/engine/src/lib/rules/allianceGift.ts` and spec
- Modify: The engine files in the File Map, `public-api.ts`, `domain/redact.spec.ts`, `cards/deck.spec.ts`, `rules/offered.spec.ts`

**Interfaces:**
- Produces: `CardInstance.alliance?: true` and `DeckSpecEntry.alliance?: true`.
- Produces, on `ContentRegistry`: `allianceGift?: AllianceGiftRule`.

```ts
export interface AllianceReceiver { seatId: string; draws: boolean } // draws: the giver draws 1 per card given
export interface AllianceGiftRule {
  maxCards: number;
  usesPerPlayPhase: number;
  receivers(state: GameState, seatId: string, registry: ContentRegistry): AllianceReceiver[];
}
export interface AllianceGiftPick { cardIds: string[]; max: number; receivers: AllianceReceiver[] }
```

- Produces: Action `{ kind: 'GiveAllianceCardsAction'; seatId: string; cardInstanceIds: string[]; toSeatId: string; pick?: AllianceGiftPick }`. The offer has no ids, an empty `toSeatId` and its `pick`. Free keys: `cardInstanceIds`, `toSeatId`, `pick`.
- Produces: `allianceGiftPick(state, seatId, registry): AllianceGiftPick | null` and `validateAllianceGift(state, action, registry): string | null`.
- Produces: `AllianceCardsGivenEvent { kind; seatId; toSeatId; count }`, played for 900 ms.

- [ ] **Step 1: Record today's games** before any change: Final `stateHash` of seeds 1 to 5 with `random` and `rule-based` bots, in Guozhan (both decks, and with the pack), Identity, Landlord and Hulao Gate. Already done, in the session's scratchpad. The throwaway spec is not committed.
- [ ] **Step 2: Write the failing tests:**
  - `buildDeck` copies `alliance: true`, and a card without it has no such key.
  - For another seat, `redactStateForSeat` drops `alliance` from a hand card, a draw pile card, a card in a secret pile and a hidden card inside a queued effect. The owner keeps it, and so does a face-up card for everyone.
  - The offer appears only in the seat's own Play Phase with nothing pending, with at least one marked card in the hand and one receiver. Without `registry.allianceGift` there is none.
  - `cardIds` leaves out unmarked cards and a marked card under a Treasure. `max` is the lower of `maxCards` and the number of marked cards.
  - Giving 2 cards to a receiver that draws: Both change hands, the giver draws 2, the log holds the event with `count: 2`, then the moves, then the draw. To one that does not draw: No draw.
  - After it `turn.phaseUses` is `{ 'seat-a/alliance-gift': 1 }` and nothing is offered. An extra Play Phase offers it again.
  - Each bad gift in Review Focus makes `resolve` throw. A gift out of turn, and a second one in the phase, throw too.
  - `isOfferedAction` accepts the filled template with and without `pick`, and refuses another `seatId`.
- [ ] **Step 3: Run** `npx jest allianceGift redact deck offered --selectProjects engine`. Expected: FAIL.
- [ ] **Step 4: Implement.** `maskCard` drops the key rather than setting it to `undefined`. The draw is one `DrawCardsEffect`, queued behind the moves.
- [ ] **Step 5: Run** `npx jest --selectProjects engine` and `npm run typecheck`. Expected: PASS, once `actionLabel` in the app has a case for the new action (Task 4 words it).
- [ ] **Step 6: Commit** as `feat(engine): alliance marks, and an action to give marked cards`.

### Task 2: The rule, and the marks in the deal

**Files:**
- Create: `projects/content/src/lib/shared/alliance.ts` and spec
- Modify: `projects/content/src/lib/{registry,wiki}.ts`, `modes/guozhan.ts` (`buildDeckSpec`), `packs.spec.ts`; `projects/protocol/src/schemas/game.spec.ts`, `projects/server/src/views/game.spec.ts`

**Interfaces:**
- Consumes: `AllianceGiftRule`.
- Produces: `allianceGiftRule: AllianceGiftRule` with `maxCards: 3`, `usesPerPlayPhase: 1`. `buildContentRegistry()` carries it.
- Produces: `alliance?: true` on a printing in the Wiki's cards.

- [ ] **Step 1: Write the failing tests:**
  - A dealt game with the pack holds exactly 13 marked cards, the ones the data names. Without the pack no card has the key, with either deck.
  - Receivers, for a giver who shows Wei: Shu (draws), hidden (does not draw), an Ambitionist (draws). Not another Wei player, an eliminated one or the giver.
  - An Ambitionist giver, from a Wei General: Everyone else, Wei players included.
  - A giver with no Kingdom shown: Nobody, so there is no offer.
  - A player under Lure Tiger may receive, and still draws for the giver if they show a Kingdom.
  - Giving the last hand card with Linked Camps in play: The skill draws 1 and the gift draws as well.
  - Playing Wuxie is never asked for, and the receiver is asked nothing.
  - The server refuses a gift filled with a card the seat was not offered, and another seat's view and events name no `alliance` on a hidden card.
- [ ] **Step 2: Run** `npx jest alliance packs --selectProjects content server protocol`. Expected: FAIL.
- [ ] **Step 3: Implement** with `exposedGroup`: Null for the giver means no receivers. A receiver is a living other seat whose group differs, and `draws` is that its group is not null.
- [ ] **Step 4: Run** `npx jest --selectProjects content server protocol`. Expected: PASS.
- [ ] **Step 5: Compare hashes** with Step 1 of Task 1. Every game without the pack must match.
- [ ] **Step 6: Commit** as `feat(content): the Strategic Advantage pack deals alliance marks`.

### Task 3: Bots

**Files:**
- Create: `projects/bots/src/lib/rules/alliance-marks.ts` and spec
- Modify: `projects/bots/src/lib/rules/kingdom-wars.ts`, `projects/bots/src/lib/random.ts` and its spec

**Interfaces:**
- Consumes: The template and its `pick`.
- Produces: `allianceMarksRule`, id `alliance-marks`, `when: 'late'`, placed before `woodenOxRule`.

- [ ] **Step 1: Write the failing tests:**
  - It gives up to 3 marked cards, least useful first, to a receiver with `draws: true`.
  - It never gives a Peach. With only a marked Peach it gives nothing.
  - With no receiver that draws, it gives nothing.
  - With one living player left who is not an ally, it gives nothing.
  - Among receivers it takes a truce partner first, then the one its ranker would attack last.
  - It gives after its other plays, and ends its turn as usual afterwards.
  - `random` fills the template with 1 to `max` cards and one receiver, and the engine accepts it over 200 seeds.
- [ ] **Step 2: Run** `npx jest alliance-marks random --selectProjects bots`. Expected: FAIL.
- [ ] **Step 3: Implement both.**
- [ ] **Step 4: Run** `npx jest --selectProjects bots`. Expected: PASS.
- [ ] **Step 5: Commit** as `feat(bots): give alliance cards when it draws in return`.

### Task 4: The badge, the button and the window

**Files:**
- Create: `projects/app/src/app/game-board/alliance-gift-dialog.ts` and spec
- Modify: `game-board/{playing-card,card-info-pane,action-list,action-history}.ts`, `game-board/playback/{beats,seat-cues}.ts`, `labels.ts`, `wiki/wiki-card-entry.ts`, `i18n/{en,vi}.ts` and their specs, all under `projects/app/src/app`

**Interfaces:**
- Produces: `AllianceGiftDialog`, opened with `{ pick: AllianceGiftPick; state: GameState }`. It closes with `{ cardInstanceIds: string[]; toSeatId: string }`, or nothing on Cancel.

- [ ] **Step 1: Write the failing tests:**
  - A card with `alliance` shows `连` in `.alliance` with a readable name. One without, and a hidden one, does not. A marked Lightning Attack shows its nature sign as well.
  - `ActionList` shows one "Give Alliance Cards" button for the offer, in normal and compact form, and none without it.
  - The window: Next is disabled with no card picked. A 4th card cannot be picked. The second step lists the receivers with "You draw 2 cards" or "You draw nothing". Back keeps the cards picked. Give closes with the picks.
  - The button sends the filled action without `pick`. Cancel sends nothing.
  - When the offer goes away while the window is open, the window closes and nothing is sent.
  - The history says "Seat 1 gave 2 alliance cards to Seat 2" and names no card, for the giver and receiver too.
  - The Info window of a marked card has the line about the mark. The Wiki's copies show the mark beside their number.
- [ ] **Step 2: Run** `npx jest alliance-gift playing-card action-list action-history card-info wiki-card seat-cues --selectProjects app`. Expected: FAIL.
- [ ] **Step 3: Implement** with these texts:

| Key | English | Vietnamese (draft) |
|---|---|---|
| `label.action.giveAlliance` | Give Alliance Cards | Trao bài hợp tung |
| `allianceGift.cards` | Choose up to {n} cards to give | Chọn tối đa {n} lá để trao |
| `allianceGift.player` | Choose who receives them | Chọn người nhận |
| `allianceGift.draws` | You draw {n} (one / other forms) | Bạn rút {n} lá |
| `allianceGift.drawsNothing` | You draw nothing | Bạn không rút bài |
| `allianceGift.give` | Give | Trao |
| `card.allianceMark` | Alliance Mark | Dấu hợp tung |
| `card.allianceText` | Alliance mark: Once per Play Phase, you may give up to three such cards to one player of another Kingdom, or with none shown. | Dấu hợp tung: Mỗi giai đoạn ra bài một lần, bạn có thể trao tối đa ba lá như vậy cho một người chơi khác thế lực hoặc chưa có thế lực. |
| `history.gaveAlliance` | {seat} gave {n} alliance cards to {target} (one / other forms) | {seat} trao {n} lá hợp tung cho {target} |
| `cue.gaveAlliance` | Gives {n} cards (one / other forms) | Trao {n} lá |

- [ ] **Step 4: Run** `npx jest --selectProjects app`. Expected: PASS.
- [ ] **Step 5: Commit** as `feat(app): alliance badge, and a window to give marked cards`.

### Task 5: The rules page

**Files:**
- Modify: `projects/app/src/app/wiki/rules/strategic-advantage.ts`, `i18n/{en,vi}.ts`, the rules page snapshot

- [ ] **Step 1: Add an "Alliance Marks" section** after Treasures, with one marked card shown beside the text, and draft Vietnamese:
  - "Some cards carry an alliance mark, shown as 连. The pack has 13 of them."
  - "Once per Play Phase, a player who shows a Kingdom may give up to three marked hand cards to one player of a different Kingdom, or with none shown."
  - "If the receiver shows a Kingdom, the giver draws as many cards as they gave. If not, they draw nothing."
  - "An Ambitionist may give to anyone."
  - "Giving is not using a card: {card:wuxie} cannot stop it, and the receiver cannot refuse. A lured player can receive cards."
  - "Everyone sees how many cards were given. Only the receiver sees which."
  - "Cards under {card:wooden-ox} are not hand cards, so they cannot be given."
- [ ] **Step 2: Run** `npx jest rules --selectProjects app`, updating the snapshot after reading its diff. Expected: PASS.
- [ ] **Step 3: Commit** as `feat(app): rules for alliance marks`.

### Task 6: Whole games, docs and a look

**Files:**
- Modify: `projects/sim/src/{strategicAdvantage.spec,leaks,leaks.spec}.ts`, `docs/deferrals.md`, `docs/architecture/{content-and-extensibility,rules-engine,how-bots-decide}.md`, the spec (Status, and a "Part 4" list under "Changes during the build")

- [ ] **Step 1: Extend the leak finder:** A hidden card shown with `alliance` is a leak, with a test that a tampered view is caught.
- [ ] **Step 2: Extend the simulation.** Count gifts, gifts that drew and gifts that did not. Each must be above 0 over the 20 seeds. If a count is 0, add seeds rather than drop the check.
- [ ] **Step 3: Compare hashes** again, then delete the throwaway spec.
- [ ] **Step 4: Docs.** The pack is complete. What is left before it can be switched on: 12 pictures, voices, the native Vietnamese review and the developer's decision.
- [ ] **Step 5: Run** `npm test`, `npm run verify` and `npm run i18n:status`. Expected: All pass, with the new Vietnamese counted as draft.
- [ ] **Step 6: Look in the browser** on a wide window and on the phone board (`?display=`): The badge, the button, both steps of the window, a gift that draws and one that does not, and the history line. Say plainly what was not seen.
- [ ] **Step 7: Commit** as `test(sim): whole games with alliance gifts`, then `docs: part 4 of the Strategic Advantage pack`.
- [ ] **Step 8: One fresh reviewer** reads the whole branch. Fix what matters.
