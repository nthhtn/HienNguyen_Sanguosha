# Remove Pass and Play Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove Pass and Play completely, so the local game is always one human on Seat 0 against bots, with no game-mode concept left.

**Architecture:** The local game service drops its mode and its hand-off state, and the board reads the viewer straight from `humanSeatId`. The online service stops faking a `'pass-and-play'` mode. An explicit `offersNewGame` flag replaces the one thing that relied on it.

**Order:** This plan removes the mode and the Setup option (Task 2) before the hand-off code (Task 3). The spec lists them the other way round. This order means Pass and Play can no longer be reached before its code is deleted, so the app works after every commit.

**Tech Stack:** Angular (standalone components, Signals), TypeScript, Jest.

**Spec:** `docs/superpowers/specs/2026-12-11-remove-pass-and-play-design.md`

## Global Constraints

- **Layers untouched:** No change to `projects/engine`, `projects/server`, `projects/protocol`, `projects/bots` or `projects/sim`. `redactStateForSeat` and `redactEventsForSeat` stay.
- **Vs Bots unchanged:** Playback, judgments, the decision clock, bot pacing and Identity privacy behave exactly as before.
- **Tests:** Tests that ran in Pass and Play only by default are rewritten to check the same thing. Only tests of the hand-off itself are deleted.
- **Historical docs:** Files under `docs/superpowers/plans/` and `docs/superpowers/specs/` (other than this plan and its spec) are not edited.
- **UI text:** Follows the casing rules in `CLAUDE.md`. Every key removed from `i18n/en.ts` is removed from `i18n/vi.ts` too (`Messages` is `Record<keyof typeof en, string>`).
- **Checks:** `npm run verify` and `npx jest` pass at the end of every task.
- **Git:** Commit on this branch only. Never push, never touch `main`.

## Review Focus

1. **Game over, local:** After the last move the board keeps showing Seat 0's view, plays the move out, then shows Game Over. Today this used `revealedSeatId`; it now uses `humanSeatId`. Test in Task 3.
2. **A judgment-change skill asked of the human:** The Judgment popup shows the ask or the card pick at once, with no hand-off step. Test in Task 3.
3. **Decision clock during a bot's turn:** Not timed. A settled judgment during a bot's turn is still timed. Test in Task 3.
4. **Online error banner:** Shows Dismiss but not New Game. The local one shows both while a game runs. Test in Task 2.
5. **Tutorial and dev scenarios:** They start through `startFromState` with no mode argument, and Seat 0 is the human. Test in Task 2.

---

### Task 1: Make Vs Bots the default and move the tests onto it

**Files:**
- Modify: `projects/app/src/app/game.service.ts:124,213`
- Create: `projects/app/src/app/all-human-state.testing.ts`
- Modify (tests): `projects/app/src/app/game.service.spec.ts`, `projects/app/src/app/decision-timer.service.spec.ts`, `projects/app/src/app/game-board/game-board.spec.ts`, `projects/app/src/app/game-board/game-board.layout.spec.ts`, `projects/app/src/app/game-board/game-board.vi.spec.ts`, `projects/app/src/app/game-board/game-board.identity.spec.ts`, `projects/app/src/app/play-redirect.spec.ts`, `projects/app/src/app/setup/setup.spec.ts`

**Interfaces:**
- Produces: `allHumanState(registry: ContentRegistry, seatCount: number, seed: number, rules?: GameRules): GameState`. It returns a fresh game whose players all have `kind: 'human'`, for service tests that must drive more than one seat by hand (with `service.startFromState(...)`).

- [ ] **Step 1: Flip the default.** In `game.service.ts`, `_mode` starts as `'vs-bots'` and `startGame`'s `mode` parameter defaults to `'vs-bots'`.
- [ ] **Step 2: Run the app tests and list the failures.**
  - Run: `npx jest projects/app`
  - Expected: Failures only in the spec files listed above.
- [ ] **Step 3: Add `allHumanState`** in `all-human-state.testing.ts`. It builds the game with the engine's `createGame` the way `GameService.startGame` does for the deck in `rules` (`modeForDeck`, `rulesFor`), then sets every player's `kind` to `'human'`.
- [ ] **Step 4: Rewrite each failing test so it checks the same thing in Vs Bots.**
  - **Seat 0 only:** A test that only needs Seat 0 to act keeps `startGame` and drives Seat 0. It sets `service.botDelayMs = 0` and advances fake timers wherever bots must move, as the existing `'GameService in vs-bots mode'` block does.
  - **Several seats by hand:** A service-level test that drives several seats by hand (for example "completes general selection for every seat…") uses `service.startFromState(allHumanState(service.registry, n, seed, rules))`.
  - **Board tests:** These drive Seat 0 with bots. They do not use `allHumanState`, because the board always shows Seat 0.
  - **Leave for now:** Tests that pass `'pass-and-play'` explicitly or test `reveal`, `revealedSeatId`, `lastMoveStart` or the gate overlay stay unchanged until Task 3.
- [ ] **Step 5: Run the app tests.**
  - Run: `npx jest projects/app`
  - Expected: PASS
- [ ] **Step 6: Run the static checks.**
  - Run: `npm run verify`
  - Expected: Exit 0
- [ ] **Step 7: Commit:** `test: run local game tests in Vs Bots, the new default`

### Task 2: Remove the game mode and the Setup option

**Files:**
- Modify: `projects/app/src/app/game.service.ts` (lines 28, 124, 146, 151, 213-235, 239-244, 278-285)
- Modify: `projects/app/src/app/online/remote-game.service.ts` (the `Pick` list near line 20, lines 97-98)
- Modify: `projects/app/src/app/game-board/game-board.ts:90`
- Modify: `projects/app/src/app/setup/setup.ts` (template lines 30-58 and the name fields near 87; class lines 164, 179-182, 207)
- Modify: `projects/app/src/app/tutorial/tutorial.service.ts:83`, `projects/app/src/app/dev/dev-scenario-page.ts:72`, `projects/app/src/app/dev/lab/animation-lab-page.ts:246,263`
- Modify: `projects/app/src/app/i18n/en.ts`, `projects/app/src/app/i18n/vi.ts`
- Test: `game.service.spec.ts`, `online/remote-game.service.spec.ts`, `game-board/game-board.spec.ts`, `setup/setup.spec.ts`, `setup/setup.vi.spec.ts`, `tutorial/tutorial.service.spec.ts`

**Interfaces:**
- Consumes: `allHumanState` from Task 1.
- Produces:
  - `GameService.startGame(seatCount: number, seed?: number, names: string[] = [], rules?: GameRules): void`
  - `GameService.startFromState(state: GameState): void`
  - `GameService.humanSeatId: Signal<string | null>`, always `'seat-0'` (`HUMAN_SEAT_ID`).
  - `readonly offersNewGame: boolean` on both services: `true` on `GameService`, `false` on `RemoteGameService`, and listed in `RemoteGameService`'s `Pick` of `GameService`.
  - `GameMode`, `GameService.mode` and `RemoteGameService.mode` no longer exist.

- [ ] **Step 1: Write the failing tests.**
  - `game.service.spec.ts`: `it('offers a new game from the error banner', () => expect(service.offersNewGame).toBe(true))`.
  - `game.service.spec.ts`: `it('startFromState plays Seat 0 as the human', …)`. After `service.startFromState(state)`, `service.humanSeatId()` is `'seat-0'`. Every seat whose player is a bot is in `service.botSeatIds()`. (Review Focus 5.)
  - `remote-game.service.spec.ts`: `it('never offers a local new game', …)`. Expects `offersNewGame` to be `false`.
  - `game-board.spec.ts`: With a local game and a `lastError` set, the banner has a `New Game` button and a `Dismiss` button. With a `RemoteGameService` stand-in whose `offersNewGame` is `false`, it has only `Dismiss`. (Review Focus 4.)
  - `setup.spec.ts`: `it('has no mode toggle and starts a game against bots', …)`.
    - The page has no `.mode` toggle group, and one name field.
    - Typing "Hing", choosing 5 seats and pressing Start Game calls `startGame` with `(5, undefined, ['Hing'], undefined)`.
    - The subtitle reads "Guozhan · you against computer opponents".
- [ ] **Step 2: Run them to see them fail.**
  - Run: `npx jest projects/app/src/app/game.service.spec.ts projects/app/src/app/online/remote-game.service.spec.ts projects/app/src/app/setup/setup.spec.ts projects/app/src/app/game-board/game-board.spec.ts`
  - Expected: FAIL. `offersNewGame` is undefined, and the toggle still exists.
- [ ] **Step 3: Change `GameService`.**
  - Delete `GameMode`, `_mode` and `mode`. `reset()` takes no argument.
  - `isBot` is `seatId !== HUMAN_SEAT_ID`.
  - `humanSeatId` is `signal<string | null>(HUMAN_SEAT_ID).asReadonly()`.
  - `keepMoveStart` and `lastMoveStart` lose their mode checks. Keep both as plain stubs, `_moveStart` always `null` and `lastMoveStart` always `null`, until Task 3 deletes them.
- [ ] **Step 4: Change `RemoteGameService`.** Delete `mode` and its `'mode'` `Pick` entry. Add `'offersNewGame'` to the `Pick` and `readonly offersNewGame = false`.
- [ ] **Step 5: Change the board.** Line 90 becomes `@if (gameService.offersNewGame && gameService.state() && !gameService.state()!.result)`.
- [ ] **Step 6: Change Setup.**
  - Remove the `mode` signal, the Mode field and toggle, and `nameSlots`.
  - Always show the `bots` subtitle, the `setup.how.bots` bullet and the `setup.hint.bots` hint.
  - Show one name field for Seat 0, with the label and `names()[0]` it uses today.
  - `startGame` calls `this.gameService.startGame(clamped, undefined, [this.names()[0] ?? ''], rules…)`.
- [ ] **Step 7: Update the callers.** Drop the `'vs-bots'` argument from `startFromState` in `tutorial.service.ts`, `dev-scenario-page.ts` and `animation-lab-page.ts`. Update every spec call of `startGame(n, seed, 'vs-bots' | 'pass-and-play', names?, rules?)` to the new signature; typecheck finds them all.
  - **Pass and Play tests:** A test that passed `'pass-and-play'` to test the hand-off is deleted now if its behaviour can no longer be reached. Otherwise it moves to `allHumanState`.
- [ ] **Step 8: Remove the strings** from `en.ts` and `vi.ts`: `setup.subtitle.pass`, `setup.how.pass`, `setup.hint.pass`, `setup.mode`, `setup.mode.pass`. Keep `setup.mode.bots`, which the online screens use.
- [ ] **Step 9: Run the tests and checks.**
  - Run: `npx jest projects/app && npm run verify`
  - Expected: PASS, exit 0
- [ ] **Step 10: Commit:** `refactor: remove the local game mode and the Pass and Play option`

### Task 3: Delete the hand-off code

**Files:**
- Modify: `projects/app/src/app/game.service.ts` (`_revealedSeatId`, `revealedSeatId`, `reveal`, `_moveStart`, `lastMoveStart`, `keepMoveStart`, `regate`, the `regate` parameter of `apply`, `visibleState`, `discardGame`, `adopt`)
- Modify: `projects/app/src/app/online/remote-game.service.ts` (`revealedSeatId`, `reveal`, `lastMoveStart` and their `Pick` entries)
- Modify: `projects/app/src/app/game-board/game-board.ts` (lines 23, 82, 110-113, 654, 682-684, 699-700, 716-717, 721-738, 749, 972)
- Delete: `projects/app/src/app/game-board/reveal-gate-overlay.ts`, `projects/app/src/app/game-board/reveal-gate-overlay.spec.ts`
- Modify: `projects/app/src/app/game-board/playback/playback-director.ts` (lines 63-64, 98-115)
- Modify: `projects/app/src/app/game-board/judgment-decision.ts`, `judgment-stage.ts:185-195,315-316`, `judgment-dialog.ts:21-22,59`
- Modify: `projects/app/src/app/decision-timer.service.ts:12-19,60-61`
- Modify: `projects/app/src/app/i18n/en.ts`, `projects/app/src/app/i18n/vi.ts`
- Test: `game.service.spec.ts`, `decision-timer.service.spec.ts`, `game-board/game-board.spec.ts`, `game-board/game-board.identity.spec.ts`, `game-board/judgment-decision.spec.ts`, `game-board/judgment-stage.spec.ts`, `game-board/judgment-dialog.spec.ts`, `game-board/playback/playback-director.spec.ts`, `online/remote-game.service.spec.ts`

**Interfaces:**
- Consumes: `humanSeatId` and `offersNewGame` from Task 2.
- Produces:
  - `judgmentDecision(state: GameState, viewerSeatId: string, legal: readonly Action[], tr?: Translator): JudgmentDecisionView | null`. It has no `shown` parameter, and `JudgmentDecisionView` has no `'gate'` kind.
  - `JudgmentDialogData` has no `reveal`, and `JudgmentStage` has no `revealed` output.
  - `GameService.visibleState` is `redactStateForSeat(state, HUMAN_SEAT_ID)`, or `null` without a game.
  - `revealedSeatId`, `reveal` and `lastMoveStart` no longer exist on either service.

- [ ] **Step 1: Write the failing tests.**
  - `game-board.spec.ts`: `it('shows Seat 0's view through the last move and then Game Over', …)`. Play a Vs Bots game to a result with bots at 0 ms and fake timers. While playback runs, the board's own hand is Seat 0's. Once idle, `app-game-over` shows. (Review Focus 1.)
  - `judgment-decision.spec.ts`: `it('asks the viewer at once when the viewer is the asked seat', …)`. With a pending `judgmentChange` choice for `seat-0`, `judgmentDecision(state, 'seat-0', legal)` returns `kind: 'mine'` with step `'ask'`. (Review Focus 2.)
  - `decision-timer.service.spec.ts`: On a bot's turn, `decision` is `null`. With a settled judgment during a bot's turn, there is a clock. (Review Focus 3. Keep the existing tests if they already pin this, and point at them in the commit message.)
- [ ] **Step 2: Run them.**
  - Run: `npx jest projects/app/src/app/game-board/game-board.spec.ts projects/app/src/app/game-board/judgment-decision.spec.ts projects/app/src/app/decision-timer.service.spec.ts`
  - Expected: The Game Over test may already pass. That's fine, because it pins behaviour this task must keep. The others pass or fail only on the `shown` argument.
- [ ] **Step 3: Remove the hand-off from `GameService`.**
  - Delete `_revealedSeatId`, `revealedSeatId`, `reveal`, `_moveStart`, `lastMoveStart`, `keepMoveStart` and `regate`.
  - `apply` loses its `regate` parameter, and `submitAll` loses its `before` and `keepMoveStart` lines.
  - `visibleState` redacts for `HUMAN_SEAT_ID`.
  - `adopt`, `discardGame` and the `startGame` error path no longer set a revealed seat.
- [ ] **Step 4: Remove the same from `RemoteGameService`.** Delete `revealedSeatId`, `reveal` and `lastMoveStart`, and their entries in the `Pick`.
- [ ] **Step 5: Change the board.**
  - Remove the overlay import, its entry in `imports`, and the gate branch at lines 111-112. `@else if (visibleState(); as visible)` becomes the direct child of the `shownSeatId` block.
  - `shownSeatId` is `this.activeSeatId() ?? (this.gameService.state()?.result ? this.gameService.humanSeatId() : null)`.
  - `viewerSeatId` is `this.gameService.humanSeatId()`.
  - In `decisionOwed`, `seatId` is `this.gameService.humanSeatId()`.
  - `judgmentDecisionView` reads `this.visibleState() ?? this.gameService.publicState()` and calls `judgmentDecision(state, viewer, this.legalActions(), this.i18n.translator)`.
  - Remove `reveal:` from the dialog data.
  - Remove the Pass and Play wording from the comments at lines 654, 699-700, 716 and 730-732.
- [ ] **Step 6: Delete `reveal-gate-overlay.ts`** and its spec.
- [ ] **Step 7: Change `PlaybackDirector`.**
  - Delete `hiddenAfterLook` and the `moveStart` replay branch. The `!visible` branch keeps everything except the `hiddenAfterLook` line, and its comment says "no game".
  - The first `else if` becomes the `if`. Its comment drops "a reveal with no move to replay".
- [ ] **Step 8: Change the judgment code.**
  - `judgment-decision.ts`: Drop the `'gate'` kind, the `shown` parameter and its line.
  - `judgment-stage.ts`: Drop the `@case ('gate')` block and the `revealed` output.
  - `judgment-dialog.ts`: Drop `reveal` and the `(revealed)` binding.
- [ ] **Step 9: Change `DecisionTimer`.**
  - Line 61 becomes `if (this.game.humanSeatId() !== seatId && !awaitsAcknowledgement(state.judgmentView)) return null;`.
  - The comment at line 60 reads "A bot to move; a settled judgment is public, so it is clocked on a bot's turn too."
  - The header comment drops the hand-off and the Pass and Play gate.
- [ ] **Step 10: Remove the strings** `reveal.pass`, `reveal.lookAway` and `reveal.tap` from `en.ts` and `vi.ts`.
- [ ] **Step 11: Delete the hand-off tests.** These are the tests of `reveal`, `revealedSeatId`, `lastMoveStart`, the gate overlay, the `'gate'` judgment kind, `hiddenAfterLook` replay and clock pauses behind the gate. Any other test that used them only to set up a view switches to `humanSeatId` or the board's own view.
- [ ] **Step 12: Check nothing is left.**
  - Run: `grep -rniE "pass[- ]and[- ]play|revealedSeatId|lastMoveStart|reveal-gate|hiddenAfterLook|reveal\.(pass|tap|lookAway)" projects`
  - Expected: No output.
- [ ] **Step 13: Run the tests and checks.**
  - Run: `npx jest && npm run verify`
  - Expected: PASS, exit 0
- [ ] **Step 14: Commit:** `refactor: delete the Pass and Play hand-off`

### Task 4: Update the docs

**Files:**
- Modify: `docs/architecture/backend.md:5,373`, `docs/architecture/frontend.md:34,99,101,105,112,130,142,188,358,402,515,548,563`, `docs/architecture/system-overview.md:14` (if its row mentions Pass and Play)
- Modify: `docs/deferrals.md:236,453,569,571,588`
- Modify: `CLAUDE.md:104`

- [ ] **Step 1: Architecture docs.** Describe the local game as Vs Bots only:
  - Remove the Pass and Play column at `backend.md:373` and the Pass and Play row at `frontend.md:142`.
  - Drop `revealedSeatId`, `reveal(seatId)` and `lastMoveStart` from the `GameService` tables and lists.
  - Remove the `mode` entry and add `offersNewGame` ("`true` locally: the error banner offers New Game; `false` online").
  - Remove `reveal-gate-overlay` from the component table.
  - Reword the judgment hand-off line (`frontend.md:358`), the clear-on-gate line (`:402`), the "You" tag line (`:515`), the local Identity line (`:548`) and the privacy bullet (`:563`) for a single viewer.
  - Follow the doc style rules in `CLAUDE.md`.
- [ ] **Step 2: Deferrals.**
  - Reword `deferrals.md:236` to name only the local Play vs Bots screen.
  - Drop "Pass and Play" from the untested list at `:453`.
  - Remove the Pass and Play setup and gate checks at `:569`, `:571` and `:588`, keeping the Vs Bots parts of those bullets.
- [ ] **Step 3: CLAUDE.md.** In the sentence-case examples, replace "Pass the device to Hing" with "Hing is dying".
- [ ] **Step 4: Check nothing current still mentions it.**
  - Run: `grep -rniE "pass[- ]and[- ]play|pass the device|revealedSeatId|lastMoveStart" docs/architecture docs/deferrals.md README.md CLAUDE.md`
  - Expected: No output.
- [ ] **Step 5: Commit:** `docs: describe the local game as Vs Bots only`

### Task 5: Check the whole branch

- [ ] **Step 1: Run everything.**
  - Run: `npm run verify && npx jest`
  - Expected: Exit 0, all suites pass.
- [ ] **Step 2: Play in the browser.** Start the app with the project's run setup and play a local Vs Bots Guozhan game. Check that:
  - Setup shows no Mode field and one name field.
  - The board opens on Seat 0 with no hand-off screen.
  - A judgment (Lightning or Indulgence) plays and closes, and the clock shows on your own decisions only.
  - The game reaches Game Over.
- [ ] **Step 3: Check online in the browser.** Open one online Play vs Bots room. The board still shows your own seat. Note whether a failed-move banner appeared; if none did, say it was not seen.
- [ ] **Step 4: Report.** Say what passed and what was not seen. Don't open a PR or push unless the user asks.
