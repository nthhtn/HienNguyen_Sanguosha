# Remove Pass and Play — Design

## Intent

- **Why:** Nobody uses Pass and Play, and there is no plan to. It is only code to maintain.
- **What:** Remove it completely. The local game (`/setup`, `/game`) is always one human on Seat 0 against bots.
- **Lifts a standing rule:** The 2026-10-13 instruction to keep the local Play and Game screens unchanged no longer covers Pass and Play. Removing it is allowed.

## Goals

- **No Pass and Play anywhere:** No Setup option, no hand-off screen, no code path, no strings, no docs describing it as current.
- **No game mode concept:** The local game has no mode at all, not a mode with one value.
- **Same behaviour for Vs Bots, online play and the tutorial:** Players see no change outside the removed option.

## Non-goals

- **Engine and server:** `redactStateForSeat`, `redactEventsForSeat` and the server's per-seat views stay. Online play needs them.
- **Historical docs:** Old plans and specs under `docs/superpowers/` stay as they are. They record what was built at the time.
- **Other refactors:** No other cleanup of the board, the playback director or the services beyond what the removal needs.

## Anti-goals

- **A behaviour change in Vs Bots:** Playback, judgments, the decision clock, bot pacing or Identity privacy acting differently afterwards.
- **Lost test coverage:** Tests that ran in Pass and Play only by default must keep checking the same thing in Vs Bots, not be deleted.

## Approaches

1. **Remove the mode concept altogether (picked).**
   - `GameMode`, the `mode` signal and the `mode` parameters go. Seat 0 is always the local human.
   - The online service stops pretending to be in `'pass-and-play'`. The one thing that relied on it gets an explicit replacement (below).
   - **Trade-off:** A few more files change, but nothing is left that misleads.
2. **Keep `GameMode` with only `'vs-bots'`.**
   - A smaller diff.
   - **Rejected:** It leaves a single-value type and a fake online mode, the dead weight this work is meant to remove.
3. **Hide the Setup option only.**
   - **Rejected:** It removes no code, so it misses the point.

The user asked for my recommendation and took Approach 1.

## The design

### Application layer (`game.service.ts`)

- **Mode:** Remove `GameMode`, `_mode`, `mode` and the `mode` parameter of `startGame` and `startFromState`.
- **Human seat:** `humanSeatId` is always Seat 0 while a game exists.
- **Hand-off:** Remove `reveal(seatId)`, `_moveStart` and `lastMoveStart`. `revealedSeatId` either goes or always equals the human seat, whichever leaves less code (builder's call).
- **Regate:** `regate()` no longer keeps a move-start state. What remains of it (if anything) keeps the bot scheduling as it is.

### Online service (`remote-game.service.ts`)

- **Mode:** Remove its `mode` signal and `lastMoveStart`.
- **New Game button:** Today the board shows "New Game" on the error banner after a failed bot move only when `mode() === 'vs-bots'`, which hides it online ([game-board.ts:90](../../../projects/app/src/app/game-board/game-board.ts)). Replace this with an explicit flag on both services, such as `canRestartLocally`: `true` on `GameService`, `false` on `RemoteGameService`. Its exact name is the builder's call.

### Board and its children

- **Viewer:** `viewerSeatId` is `humanSeatId`. Remove the fallback to `shownSeatId`, and `shownSeatId` itself if nothing else needs it.
- **Hand-off screen:** Delete `reveal-gate-overlay.ts`, its spec and its use in the board.
- **Playback director:** Remove the "gate up after a look" path and the replay from `lastMoveStart`.
- **Judgments:** Remove the `'gate'` kind from `judgment-decision.ts` and its case in `judgment-stage.ts` and `judgment-dialog.ts`, along with the `shown` parameter if it only served the gate.
- **Decision clock:** Remove the pause behind the hand-off gate in `decision-timer.service.ts`. The pause while playback runs stays.

### Setup screen

- **Option:** Remove the Vs Bots / Pass and Play toggle. Setup always starts a Vs Bots game.
- **Names:** Only the human's name field stays (Seat 0), as Vs Bots asks today.
- **Texts:** The subtitle and the how-to bullets are the Vs Bots ones.

### Strings

- **Remove in English and Vietnamese:** `reveal.pass`, `reveal.lookAway`, `reveal.tap`, `setup.subtitle.pass`, `setup.how.pass`, `setup.mode.pass`, and the mode toggle's Vs Bots label if it is no longer shown.
- **Check:** Any other key used only by the removed code goes too.

### Docs

- **Architecture:** Update `docs/architecture/backend.md`, `frontend.md` and `system-overview.md` where they describe Pass and Play as current.
- **Deferrals:** In `docs/deferrals.md`, drop the Pass and Play items from the manual-check lists, and reword lines that name both local modes.
- **CLAUDE.md:** Replace the "Pass the device to Hing" casing example with another sentence-case example from the app.

## Order of work

1. **Default to Vs Bots and fix the tests.** About 80 test calls in the app start a game without a mode and so run in Pass and Play today. Make each one check the same thing in Vs Bots. Remove tests that only test the hand-off.
2. **Remove the hand-off code** in the services, board, playback director, judgments and clock.
3. **Remove the mode concept** and add the restart flag.
4. **Remove the Setup option, the strings and the docs.**
5. **Verify:**
   - `npm run verify` and the full test suite.
   - One local Vs Bots game in the browser that includes a judgment and an error-free bot turn, plus one online game, to check that the board still looks and plays the same.

## Left to the builder

- **Names:** The restart flag's name, and whether `revealedSeatId` is removed or kept fixed on Seat 0.
- **Test rewrites:** How each affected test is rewritten, as long as it keeps checking the same thing.
- **Commit split:** Inside the order above.
