# Strategic Advantage Part 3 (Table Rules) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Strategic Advantage pack deals all 52 of its cards: Burning Camps, Lure Tiger, Imperial Order, Threaten Emperor, Green Dragon Blade and Sky Scorcher join it.

**Architecture:**

- **Three general tools in the engine, none naming a card:** Seats away from the table this turn, reveal blocks held while something resolves, and a target pick with at most one seat per group.
- **Rules stay in content:** Formations are a helper in `shared/kingdom.ts`. The two weapons are modifiers that Sha's own code reads.
- **Everything else reuses what exists:** `toolOnTargets`, `endFlagOf('Play')`, `GrantExtraTurnEffect`, selections and choices.

**Tech Stack:** TypeScript, Jest (projects `engine`, `content`, `bots`, `sim`, `server`, `app`), Angular standalone components with signals.

**Spec:** `docs/superpowers/specs/2026-12-23-strategic-advantage-pack-design.md`. This is part 3 of its four parts, built on part 2 (`claude/strategic-advantage-part-2-391fdd`, pull request nthhtn/HienNguyen_Sanguosha#142).

## Global Constraints

- **Pack:** `strategicAdvantage` stays `production: false`.
- **Without the pack nothing moves:** The same seed gives the same game and the same `stateHash`. New state fields are absent until a pack card sets them, and no existing event changes.
- **Identity's weapons:** `green-dragon-blade` and `sky-scorcher` do not change.
- **Layering:** No game rule in an Angular component, no card id in the engine, no central switch over card ids.
- **Secrecy:** No option, label or log line tells other seats what a hand holds.
- **UI text:** English labels in Title Case, sentences in sentence case. Vietnamese in sentence case, all of it draft. Ids are never shown.
- **Docs:** Follow the documentation style in `CLAUDE.md`.
- **Git:** Never push to or merge into `main`. Commit messages end with the attribution line the session gives.

## Review Focus

- **A lured player who is dying:** Nobody is asked for a Peach, the lured player included, and the game goes on (Task 1).
- **A skill asks a lured player for a Sha** (Descend into Chaos): They cannot give one and lose 1 HP, nobody can aim a Sha at them, and the game goes on (Task 1).
- **A Sha moved to another player by Displace:** The new target cannot reveal either while it resolves (Task 5).
- **A skill or Coerce makes someone wearing Green Dragon Blade use a Sha:** The block applies, against the turn owner too, and is gone afterwards (Task 5).
- **Threaten Emperor in an extra turn:** Another extra turn can follow, and the order then resumes after the right player (Task 4).

## Decisions

The spec settles the rules. These are the smaller points it leaves open.

- **Lure Tiger:**
  - **Harvest, Peach Garden and Lightning** pass over a lured player, as nothing can target them.
  - **Giving Wooden Ox** to a lured player stays allowed, as that is not targeting with a card.
  - **Skills that replace a judgment** still work for a lured player, as they do not use the card.
- **Burning Camps:** A player in the row whom a skill protects (Curtain) is left out, and the others still burn. With nobody left it cannot be played.
- **Imperial Order:** The choice is secret, so other players do not see its options. A reveal that is barred is left out. "Discard an Equipment Card" is always listed, and disabled for a player who has none.
- **Threaten Emperor:** The question is asked once per turn, by a turn flag, even if an extra Play Phase lets a player use a second one.
- **Green Dragon Blade:** The block starts before any skill reacts to the Sha, so a hidden General cannot answer to being targeted.
- **Sky Scorcher:**
  - **"Dodges"** means the Sha is really dodged. If the user makes it hit anyway, the rest are still reached.
  - **The Kingdoms** are compared when the Sha is used. A later reveal changes nothing.

## File Map

| File | Responsibility |
|---|---|
| `projects/engine/src/lib/domain/away.ts` | `isAway` |
| `projects/engine/src/lib/domain/types.ts` | `Turn.away`, `Turn.revealBlocks` |
| `projects/engine/src/lib/pipeline/{effects,events,resolve}.ts` | The new effects and event |
| `projects/engine/src/lib/skills/generalSkills.ts` | `revealBlockedFor` reads the blocks |
| `projects/engine/src/lib/registry/types.ts`, `rules/legality.ts` | `TargetPick.groups` and the new modifiers |
| `projects/content/src/lib/shared/kingdom.ts` | `formationOf` |
| `projects/content/src/lib/cards/{lure-tiger,burning-camps,imperial-order,threaten-emperor}.ts` | The four Tools |
| `projects/content/src/lib/cards/equipment/strategic-weapons.ts` | The two weapons |
| `projects/content/src/lib/cards/sha.ts` | The block and the "stop at a dodge" steps |
| `projects/bots/src/lib/rules/strategic-advantage.ts` | Bot rules |

Every card task also registers its cards in `projects/content/src/lib/registry.ts`, adds its bot rules to the list in `projects/bots/src/lib/rules/kingdom-wars.ts` (`woodenOxRule` stays last), and shortens the missing list in `projects/content/src/lib/packs.spec.ts`. Specs sit beside the file they test.

---

### Task 1: Away from the table, and Lure Tiger

**Files:**
- Create: `projects/engine/src/lib/domain/away.ts`, `projects/content/src/lib/cards/lure-tiger.ts` and their specs
- Modify, engine: `domain/types.ts`, `pipeline/{effects,events,resolve}.ts`, `rules/{usableCards,legality,playbackTiming}.ts`, `public-api.ts`
- Modify, content: `shared/abilities.ts` (`untargetableBy`), `shared/queries.ts` (`getSeatDistance`, `seatDistance`), `cards/{harvest,peach-garden,lightning}.ts`
- Modify, app: `game-board/action-history.ts`, `i18n/{en,vi}.ts`

**Interfaces:**
- Produces: `Turn.away?: string[]`. A new turn is built without it.
- Produces: `isAway(state: GameState, seatId: string): boolean`, exported by the engine.
- Produces: Effect `{ kind: 'SetAwayEffect'; seatId: string }`, which logs `SeatAwayEvent { kind: 'SeatAwayEvent'; seatId: string }`. A seat already away or out of play changes nothing.

- [ ] **Step 1: Record today's games** before any change. A throwaway spec in `projects/sim/src` plays seeds 1 to 5 with `random` bots in Guozhan (both decks, and with the pack), Identity, Landlord and Hulao Gate, and writes each final `stateHash` (`projects/server/src/game/engineGame.ts`) to a file in the scratchpad. Task 8 compares with it. Do not commit it.
- [ ] **Step 2: Write the failing engine tests** in `away.spec.ts`, on a state with `turn.away: ['seat-b']`:
  - `usableHandCards(state, 'seat-b')` is `[]`, and the seat's hand zone still holds its cards.
  - `conversionsOf` gives `seat-b` nothing.
  - A `DyingEffect` for `seat-b`, with a Peach in every hand, opens no window and eliminates it.
  - A `DyingEffect` for `seat-c` asks `seat-a` and `seat-d`, never `seat-b`.
  - A `UseCardEffect` by `seat-b` logs no `CardPlayedEvent`. One by `seat-a` at `seat-b` and `seat-c` logs `seat-c` as its only target. One at `seat-b` alone logs nothing.
  - After the turn passes, `turn.away` is `undefined`.
- [ ] **Step 3: Write the failing card tests** in `lure-tiger.spec.ts`, on six seats in seat order a to f:
  - The pick is `{ eligibleIds: [the five others], min: 1, max: 2 }`.
  - Lured `seat-b`: `seatDistance` from a to c is 1, and from a to b and b to a is `Infinity`, also when `distanceOneFlag` is set.
  - Lured `seat-b` is in no Sha, Duel, Steal, Harvest or Peach Garden target list. Lightning moves from a to c.
  - It cannot answer Barbarians aimed earlier or a Wuxie window, and is not asked.
  - It counts in `bigKingdoms`, and chain damage still reaches it.
  - The user draws exactly 1 after two targets, after one, and when every target is cancelled by Wuxie. The draw comes after both checks.
  - Descend into Chaos with a lured seat: It loses 1 HP without using a card, and is in nobody else's choice of targets.
- [ ] **Step 4: Run both specs.** `npx jest away lure-tiger --selectProjects engine content`. Expected: FAIL.
- [ ] **Step 5: Implement the engine part.** `usableHandCards` and `conversionsOf` return `[]` for an away seat. `applyDying` finds no asker when the dying seat is away, and skips away seats otherwise. The `UseCardEffect` branch in `resolveEffect` drops the use of an away user, removes away targets, and drops a use that had targets and has none left. `SeatAwayEvent` plays for 900 ms.
- [ ] **Step 6: Implement the content part.** `untargetableBy` returns `true` for an away seat. The two distance functions leave away seats out of the ring and give `Infinity` to or from one. Harvest, Peach Garden and `nextLightningSeat` filter with `isAway`. Lure Tiger's `play` returns `toolOnTargets(...)`, then a `DrawCardsEffect` of 1.
- [ ] **Step 7: Bot rule** `lureTigerRule` with its test: Played only when the bot holds a usable Sha, has no foe in Sha range, and luring one or two seats brings one in. It lures the fewest seats. It works this out by asking `shaTargetIds` on a copy of the view with `turn.away` set.
- [ ] **Step 8: History line** for `SeatAwayEvent`: `history.luredAway` = "{seat} is away from the table until the end of the turn" / "{seat} rời khỏi bàn đến hết lượt".
- [ ] **Step 9: Run** `npx jest --selectProjects engine content bots` and `npx jest action-history --selectProjects app`. Expected: PASS.
- [ ] **Step 10: Commit** as `feat(content): Lure Tiger takes players away from the table`.

### Task 2: Formations and Burning Camps

**Files:**
- Create: `projects/content/src/lib/cards/burning-camps.ts` and spec
- Modify: `projects/content/src/lib/shared/kingdom.ts` and spec

**Interfaces:**
- Consumes: `isAway`.
- Produces: `formationOf(state: GameState, seatId: string): string[]`, in seat order around the table and including `seatId`.

- [ ] **Step 1: Write the failing helper tests:** Wei, Wei, Shu, Wei on four seats gives d, a, b for each of them, across the table's end. A hidden seat and an Ambitionist are rows of one, also next to each other. An eliminated and a lured seat between two Wei seats are skipped. A table of one Kingdom gives every seat once.
- [ ] **Step 2: Write the failing card tests:**
  - With b and c Wei and a (the user) Shu, the only target list is b, c.
  - With a, b and c Wei it is a, b, c: The user first, then turn order.
  - A lured next player is passed over, and the row starts from the one after.
  - A black Burning Camps leaves out a revealed Curtain owner and still burns the rest. With only that owner it is not offered.
  - Each target loses 1 HP to `nature: 'fire'` damage whose source is the user. A Wuxie saves one target only.
  - Iron Armor cancels it for its wearer.
  - A General revealed by the first damage adds nobody.
- [ ] **Step 3: Run** `npx jest kingdom burning-camps --selectProjects content`. Expected: FAIL.
- [ ] **Step 4: Implement both.** The damage's `cause` is built as in `drowning.ts`.
- [ ] **Step 5: Bot rule** `burningCampsRule` with its test: Early. Played when more foes than allies are targets, the bot counted as an ally, and never when it is a target with 1 HP, or when `spreadsToOwnSide` says a chained target would burn its side.
- [ ] **Step 6: Run** `npx jest --selectProjects content bots`. Expected: PASS.
- [ ] **Step 7: Commit** as `feat(content): formations and Burning Camps`.

### Task 3: Imperial Order

**Files:**
- Create: `projects/content/src/lib/cards/imperial-order.ts` and spec
- Modify: `projects/app/src/app/game-board/choice-description.ts`, `projects/app/src/app/i18n/{en,vi}.ts`

**Interfaces:**
- Produces: Choice options `order-reveal-main`, `order-reveal-deputy`, `order-discard`, `order-lose-hp`.

- [ ] **Step 1: Write the failing tests:**
  - Targets are the living seats with no `exposedGroup`, in turn order, the user first when hidden. A revealed Ambitionist is not one. With none it is not offered.
  - Revealing Main or Deputy turns that General up, then draws 1.
  - A target barred from revealing (`revealBlockedFor`, here by Femme Fatale) gets neither reveal option. One face-up General cannot occur, as the target would then show a Kingdom or be an Ambitionist.
  - Discard lists Equipment in the hand and worn, not under a Treasure. One card is discarded with no second question; with several, a selection of exactly 1 that cannot be cancelled opens.
  - With no Equipment the option is there and disabled, and `redactStateForSeat` for another seat shows neither the options nor which is disabled.
  - Lose HP takes 1 HP and can bring on dying.
  - A target who shows a Kingdom by the time it is reached is skipped.
- [ ] **Step 2: Run** `npx jest imperial-order --selectProjects content`. Expected: FAIL.
- [ ] **Step 3: Implement** with a `PendingChoice` marked `secret: true`, in `onTarget`.
- [ ] **Step 4: Labels**, as `choice.label.*` keys mapped from the four ids:

| Option | English | Vietnamese |
|---|---|---|
| `order-reveal-main` | Reveal Main General, Draw 1 | Lật Chủ tướng, rút 1 lá |
| `order-reveal-deputy` | Reveal Deputy General, Draw 1 | Lật Phó tướng, rút 1 lá |
| `order-discard` | Discard an Equipment Card | Bỏ một lá trang bị |
| `order-lose-hp` | Lose 1 HP (the existing `choice.label.loseHp`) | As today |

- [ ] **Step 5: Bot rule** `imperialOrderRule` with its test: Early, when a foe or unknown seat is a target and the bot is not. As a target: Main, else Deputy, else discard, else lose HP. Its `select` picks the card it would discard first.
- [ ] **Step 6: Run** `npx jest --selectProjects content bots` and `npx jest choice-description --selectProjects app`. Expected: PASS.
- [ ] **Step 7: Commit** as `feat(content): Imperial Order`.

### Task 4: Threaten Emperor

**Files:**
- Create: `projects/content/src/lib/cards/threaten-emperor.ts` and spec
- Modify: `projects/content/src/lib/modes/guozhan.ts` (`triggers`), `projects/content/src/lib/display.ts`, `projects/engine/src/lib/pipeline/{effects,events}.ts`, `projects/app/src/app/game-board/action-history.ts`, `projects/app/src/app/i18n/{en,vi}.ts`

**Interfaces:**
- Produces: `threatenEmperorAsk`, a trigger on `after:PhaseChangedEvent`, listed in `guozhanMode.triggers`.
- Produces: Optional `cardId?: string` on `GrantExtraTurnEffect`, copied to `ExtraTurnGrantedEvent`. Absent for every existing use, so old logs do not change.

- [ ] **Step 1: Write the failing tests** with `kwMode`:
  - Offered to a seat of a big Kingdom, at itself only. Not to a small one, a hidden one, or when no Kingdom is big. A lone Jade Seal wearer may play it.
  - It ends the Play Phase. The Discard Phase runs, then the End Phase opens a selection of 1 hand card that can be cancelled.
  - Discarding gives the same seat the next turn, and the turn after that goes to the seat it would have gone to.
  - Played again in that extra turn, it gives one more, and the order still resumes after the same seat.
  - Two played in one turn (an extra Play Phase) ask once.
  - Cancelling the selection, or an empty hand, gives no extra turn. With an empty hand nothing is asked.
  - A Wuxie on it leaves the Play Phase open and asks nothing at the end.
  - Losing the big Kingdom after playing it changes nothing.
  - A game that never plays it has no new turn flag.
- [ ] **Step 2: Run** `npx jest threaten-emperor --selectProjects content`. Expected: FAIL.
- [ ] **Step 3: Implement.** `onTarget` sets `endFlagOf('Play')` and the turn flag `threaten-emperor`. The trigger reads that flag, not the card. `resumeAfterSeatId` is the turn owner: The effect itself keeps an earlier mark, so extra turns can follow each other.
- [ ] **Step 4: Texts.** The prompt goes in `STEP_SELECTION_TEXT`'s style: "Discard a hand card to take an extra turn" / "Bỏ một lá trên tay để có thêm một lượt". The history line `history.extraTurnBy`, shown only when the event has a `cardId`: "{seat} takes an extra turn ({card})" / "{seat} có thêm một lượt ({card})".
- [ ] **Step 5: Bot rule** `threatenEmperorRule` with its test: Last, after every other play, when at least one hand card is left besides it. Its `select` gives the card it would discard first.
- [ ] **Step 6: Run** `npx jest --selectProjects engine content bots` and `npx jest action-history --selectProjects app`. Expected: PASS.
- [ ] **Step 7: Commit** as `feat(content): Threaten Emperor`.

### Task 5: Green Dragon Blade

**Files:**
- Create: `projects/content/src/lib/cards/equipment/strategic-weapons.ts` and spec
- Modify: `projects/engine/src/lib/domain/types.ts`, `pipeline/effects.ts`, `skills/generalSkills.ts`, `registry/types.ts`; `projects/content/src/lib/cards/{sha,coerce}.ts`; `projects/content/src/lib/generals/{wu,forest,mountain,okf2011,okf2013,okf2014}.ts` (callers of `shaAt`)

**Interfaces:**
- Produces: `Turn.revealBlocks?: { key: string; seatIds: string[] }[]`, and effects `{ kind: 'BlockRevealsEffect'; key: string; seatIds: string[] }` (adds to that key's seats) and `{ kind: 'UnblockRevealsEffect'; key: string }`. Removing the last block removes the field.
- Produces: Modifier `shaBlocksReveals?: true`.
- Changes: `shaAt(state, registry, card, userSeatId, targets, extra?)`. When the user has the modifier it returns the block, the targets' steps, then the unblock. Otherwise it returns what it does today.
- Produces: `ShaStepData.blockKey?: string`, kept by `shaStep`; `movedSha(step: CardStep, seatId: string): Effect[]` in `sha.ts`, used by Displace. It also blocks the new target when the step has a `blockKey`.

- [ ] **Step 1: Write the failing engine tests:** `revealBlockedFor` is true for a blocked seat even when it owns the turn. Two keys that hold the same seat need both removed. `RevealGeneralEffect` from a death still works.
- [ ] **Step 2: Write the failing card tests:**
  - It is a weapon of range 3 named "Green Dragon Blade", and logs its use on a Sha.
  - A hidden target is offered no skill of its face-down Generals at any step of the Sha: When targeted, to answer with Shan, and after damage. A face-up General's skills still work.
  - The same seat is offered them again once the Sha is over, and while a second Sha by a user without the weapon resolves.
  - With two targets both are blocked until the second one's steps are done.
  - A target killed by the Sha has its Generals revealed.
  - Displace moves the Sha to a hidden seat: That seat is blocked too.
  - Coerce makes the wearer use a Sha at the turn owner: The owner is blocked, then free.
  - `turn.revealBlocks` is `undefined` after each case.
  - The same Sha without the weapon queues exactly the items it did before.
- [ ] **Step 3: Run** `npx jest strategic-weapons generalSkills --selectProjects engine content`. Expected: FAIL.
- [ ] **Step 4: Implement.** The key is `sha:${state.log.length}`. `revealBlockedFor` checks the blocks before its shortcut for the turn owner.
- [ ] **Step 5: Coverage:** The weapon is worn by the general equip rule. Record it in `projects/bots/src/lib/rules/coverage.ts` as the other weapons are.
- [ ] **Step 6: Run** `npx jest --selectProjects engine content bots`. Expected: PASS, with no change to an existing test's expectations.
- [ ] **Step 7: Commit** as `feat(content): Green Dragon Blade of the Strategic Advantage pack`.

### Task 6: Sky Scorcher

**Files:**
- Modify: `projects/engine/src/lib/registry/types.ts`, `projects/engine/src/lib/rules/legality.ts` and spec; `projects/content/src/lib/cards/sha.ts`; `projects/content/src/lib/cards/equipment/strategic-weapons.ts` and spec

**Interfaces:**
- Produces: `TargetPick.groups?: { of: Record<string, string>; extra: number; far?: { ids: string[]; extra: number } }`. `of` names each eligible seat's group. `extra` is how many picks may repeat a group. `far.extra` is how many of those may come from `far.ids`.
- Produces: Modifier `shaDistinctKingdoms?: true`; step `sha-next`; `ShaStepData.left?: string[]` and `stopFlag?: string`.

- [ ] **Step 1: Write the failing engine tests** for `fitsPick` and `pickAllows` with groups Wei (b, c), Shu (d) and one of its own (e):
  - `extra: 0`: b, d, e fits; b, c does not; after b, `pickAllows` refuses c.
  - `extra: 1`: b, c, d, e fits.
  - `extra: 1` with `far: { ids: ['c'], extra: 0 }`: b, c still fits, as c takes the group's own place and b repeats it. With b far too it does not.
- [ ] **Step 2: Write the algorithm** in `legality.ts`. A valid pick stays valid when a seat is removed, so a picker can go seat by seat:

```ts
// Within a group the first place goes to a far seat, so that near ones use up the repeats only they may take.
const withinGroups = ({ groups }: TargetPick, ids: string[]): boolean => {
  if (!groups) return true;
  let far = 0;
  let near = 0;
  for (const group of new Set(ids.map((id) => groups.of[id]))) {
    const members = ids.filter((id) => groups.of[id] === group);
    const farHere = members.filter((id) => groups.far?.ids.includes(id)).length;
    const farRepeats = Math.max(0, farHere - 1);
    far += farRepeats;
    near += members.length - 1 - farRepeats;
  }
  return far + near <= groups.extra && far <= (groups.far?.extra ?? groups.extra);
};
```

- [ ] **Step 3: Write the failing card tests:**
  - Range 4, named "Sky Scorcher". With b and c Wei, d Shu, e hidden, all in range, the pick allows b, d, e and `max` is 3. Two hidden seats may both be picked. An Ambitionist differs from everyone.
  - A seat out of range or protected from Sha is not eligible. With one eligible seat there is no pick.
  - It does not need to be the last hand card.
  - Heaven's Justice raises `max` by 1 and allows b, c, d, e. Close Combat allows a repeat only for a near seat.
  - b takes damage, d dodges, e is not reached: e loses no HP, is asked for no Shan, and b's damage stays.
  - A dodge by the last target stops nothing. A target saved by armor, with no Shan, does not stop it.
  - A Sha at one target is as today, and leaves no turn flag behind.
  - A target who dies does not stop the rest.
- [ ] **Step 4: Run** `npx jest legality strategic-weapons --selectProjects engine content`. Expected: FAIL.
- [ ] **Step 5: Implement in `sha.ts`.**
  - `targetPick`: With the modifier, `groups.of` is `exposedGroup` or `hidden:<seatId>`. `extra` is the sum of the other bonuses, and `far.extra` leaves out Close Combat's. `max` is the largest size that `withinGroups` allows.
  - `shaAt`: With the modifier and several targets it returns the first target's steps, then `sha-next` carrying `left`. `sha-dodged` sets `stopFlag`. `sha-next` clears the flag and logs that the weapon stopped the Sha, or goes on with the next target. It runs before the check that its own target is alive.
- [ ] **Step 6: Bot test:** Wearing it, a bot picks every foe it may, and never an ally. Change `fillPick` only if this fails.
- [ ] **Step 7: `packs.spec.ts`:** All 52 cards are dealt and the missing list is empty. Rename the test to "deals all 52 cards".
- [ ] **Step 8: Run** `npx jest --selectProjects engine content bots`. Expected: PASS.
- [ ] **Step 9: Commit** as `feat(content): Sky Scorcher of the Strategic Advantage pack`.

### Task 7: The board and the rules page

**Files:**
- Modify: `projects/app/src/app/game-board/{seat-tile,hand-card-actions}.ts`, `game-board/phone/{phone-seat-tile,seat-details-dialog}.ts`, `game-board/playback/displayed-state.ts`, the parents that build the tiles (`game-board`, `round-table`, `phone/phone-board`), `wiki/rules/strategic-advantage.ts`, `i18n/{en,vi}.ts`

**Interfaces:**
- Consumes: `isAway`, `SeatAwayEvent`.
- Produces: Input `away = input(false)` on both tiles; key `seat.luredAway` = "Lured Away" / "Bị dụ đi".

- [ ] **Step 1: Write the failing tests:**
  - Both tiles with `away` show the label and the class `lured`. An eliminated seat shows only its own label. Seat Details names the state.
  - The fold for `SeatAwayEvent` adds the seat to `turn.away`, and the fold for `TurnAdvancedEvent` drops the field.
  - A lured viewer still sees every hand card, with Info and no Play.
  - Burning Camps in the hand opens a menu that names every target before it is played.
  - Lure Tiger opens the Choose Targets window with at most 2 to pick.
- [ ] **Step 2: Run** `npx jest seat-tile seat-details displayed-state hand-card-actions --selectProjects app`. Expected: FAIL.
- [ ] **Step 3: Implement.** The lured look dims the tile as `retreating` does, without its grey HP or its turn count.
- [ ] **Step 4: The rules page.** Remove `rules.strategicAdvantage.partial`. Add a "Formations" section with one example table, and a "Lure Tiger" section. English texts, with draft Vietnamese beside them:
  - "Formation: Players of the same Kingdom who sit next to each other in an unbroken row. A player with no such neighbor is a row of one."
  - "Eliminated players and players lured away are skipped, so those on either side count as neighbors."
  - "Ambitionists and players with no Kingdom shown are always a row of one."
  - "A lured player does not count for distance or seating, cannot use cards, and cannot be the target of any card, until the end of the turn."
  - "Not even {card:peach} can save a lured player who is dying, as it would target them."
  - "Skills that are not cards, and damage passed along chains, still reach a lured player. They still count for Kingdom sizes and for winning."
- [ ] **Step 5: Run** `npx jest --selectProjects app`, updating the rules snapshot after reading its diff. Expected: PASS.
- [ ] **Step 6: Commit** as `feat(app): lured players, and rules for formations`.

### Task 8: Whole games, docs and a look

**Files:**
- Modify: `projects/sim/src/strategicAdvantage.spec.ts`, `projects/sim/src/invariants.ts`, `docs/deferrals.md`, `docs/architecture/{content-and-extensibility,rules-engine,how-bots-decide}.md`, the spec (Status, and a "Part 3" list under "Changes during the build")

- [ ] **Step 1: Extend the simulation.** Add the four Tools to `PACK_CARDS`. Count Sha used with each weapon, extra turns from Threaten Emperor, and lured seats; each must be above 0 over the 20 seeds. `checkRestingState` reports a `revealBlocks` left when nothing is resolving, and a lured seat being asked for a card.
- [ ] **Step 2: Run** `npx jest strategicAdvantage --selectProjects sim`. Expected: PASS. If a count is 0, add seeds rather than drop the check.
- [ ] **Step 3: Compare hashes** with Task 1's file. Every game without the pack must match. Games with the pack differ, as it deals 11 more cards. Delete the throwaway spec.
- [ ] **Step 4: Docs.** The pack deals all 52 cards; describe the away state, reveal blocks and grouped picks; list the pack's Tools still without pictures and voices.
- [ ] **Step 5: Run** `npm test`, `npm run verify` and `npm run i18n:status`. Expected: All pass, with the new Vietnamese counted as draft.
- [ ] **Step 6: Look in the browser** at a wide window and at phone size: Play Lure Tiger, Burning Camps and a Sha with Sky Scorcher, and be asked by Imperial Order and Threaten Emperor. Say plainly which of these were not seen.
- [ ] **Step 7: Commit** as `test(sim): whole games with every Strategic Advantage card`, then `docs: part 3 of the Strategic Advantage pack`.
