# Identity Mode, Stage 3: The App (Pass and Play and Play vs Bots) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A person can set up and play a full Identity game in the local Pass and Play and Play vs Bots screens, in development builds: pick the mode, see their own role, choose one General (Lord first), play, and see every role at the end.

**Architecture:** The local screens (`setup.ts`, `GameService`, `game-board`) learn a second mode. Mode follows the chosen deck (Identity deck, Identity mode), picked through the existing deck picker behind a new development-only feature flag. The board's shared components gain one-General and role support; they behave exactly as before for Guozhan. One small engine redaction change hides non-Lord picks until everyone has chosen.

**Tech Stack:** Angular (standalone components, Signals), Jest (`npx jest <path>`), the existing engine, content, protocol and app projects.

**Spec:** `docs/superpowers/specs/2026-12-02-identity-mode-design.md` (section "App"). Earlier plans: `docs/superpowers/plans/2026-12-02-identity-mode-stage-1-engine.md`, `...-stage-2-bots.md`.

**Stacking.** Built in its own worktree, stacked on Stage 2:
- **Branch from** `claude/identity-mode-bots` (Stage 2, PR 112), for example `claude/identity-mode-app`.
- **PR base** is the Stage 2 branch while PR 112 is open, then retarget up the stack (PR 111, then `main`) as each merges.
- **Rebase** onto the base branch if a PR below changes.

## Decisions made with the developer (2026-12-02)

- **The local-screens freeze is lifted for Identity.** The 2026-10-13 rule (keep `setup.ts`, `game-board.ts`, `GameService` as they are) no longer applies to this stage. Guozhan behavior must still not change.
- **Pass and Play role reveal:** a seat's role is visible on its own board once the hand-off gate is cleared. No extra "Show My Role" step.
- **Picks hidden until all chosen:** only the Lord's pick is public while seats are choosing.

## Global Constraints

- **Guozhan unchanged.** Every existing app, server and engine spec passes at every task's end, and no Guozhan screen changes except where a task says so.
- **Dev only.** Identity appears in the local screens only behind `FEATURE_FLAGS.identity`, which follows `DEV_FEATURES`. The production build leaves it off. The online dialogs keep Identity disabled (Stage 4).
- **No rules in the UI.** The board never decides roles, wins or legality; it asks the engine (`getLegalActions`, `redactStateForSeat`, `GameResult`).
- **Hidden roles.** A view shows its own role, the Lord's and dead seats' roles. A test must prove another living seat's role is not in the DOM.
- **UI text style** (CLAUDE.md): English Title Case for names and labels (Lord, Loyalist, Rebel, Traitor, Show Roles), sentence case for sentences; Vietnamese is sentence case ("Chủ công", "Trung thần", "Phản tặc", "Nội gián" as drafts). Every new string is in the English and Vietnamese catalogs, and new Vietnamese stays draft (`npm run i18n:status`).
- **Seats.** Identity takes 4 to `identityMaxSeats(registry)` seats (at most 8).
- **Docs style.** Bullets, capitalized, per CLAUDE.md.

## Review Focus

- **Pass and Play** never shows seat B's role on seat A's board (including the history list and the final-over-the-shoulder case behind the gate).
- **Lord-first selection** shows the other seats a clear waiting state, and nobody can choose out of turn.
- **The Lord is a bot:** the human sees the Lord's pick and waits, with no stall.
- **Setup:** switching between Guozhan and Identity resets the seat range (2 to max versus 4 to 8) without leaving an invalid seat count selected.
- **A one-General seat** renders as one portrait everywhere it appears (round table, phone tile, details dialog, history), with no empty Deputy half.

---

## File Structure

- Modify `projects/engine/src/lib/domain/redact.ts` (+ spec): hide non-Lord picks during one-General selection.
- Modify `projects/content/src/lib/modes/index.ts` (+ spec): `modeForDeck`.
- Modify `projects/app/src/app/feature-flags.ts`, `game.service.ts`, `setup/setup.ts`, `deck-picker.ts` (+ specs).
- Create `projects/app/src/app/identity-state.ts` (+ spec): `isIdentityState`, `roleOf`.
- Modify `projects/app/src/app/game-board/general-selection.ts`, `seat-avatar.ts`, `seat-portrait.ts`, `round-table.ts`/`seat-tile`, `phone/phone-seat-tile.ts`, `phone/seat-details-dialog.ts`, `victory-board.ts`, `victory-columns.ts` (+ specs).
- Create `projects/app/src/app/game-board/role-badge.ts` (+ spec).
- Modify `projects/protocol/src/finalSeats.ts` (+ spec): `role` on `FinalSeatView`.
- Modify `projects/app/src/app/i18n/messages.ts`, `en.ts`, `vi.ts` (+ catalog specs).
- Modify `docs/architecture/frontend.md`, `docs/deferrals.md`.

---

### Task 1: Hide non-Lord picks until everyone has chosen

**Files:**
- Modify: `projects/engine/src/lib/domain/redact.ts`, `redact.spec.ts`

**Interfaces:**
- Consumes: `GeneralSelectionState.generalsPerSeat`, `Seat.roleRevealed`, `Seat.generals`.
- Produces: while `state.generalSelection !== null && generalSelection.generalsPerSeat === 1`, `redactStateForSeat(state, viewer)` masks every other seat's `generals`, `kingdom` and HP (`combinedHp`, `maxCombinedHp`) unless that seat has `roleRevealed` (the Lord). The viewer's own seat is never masked. When selection ends, nothing is masked. A Guozhan table is unchanged.

- [ ] **Step 1: Write the failing tests** (names are the assertions): `a viewer sees its own pick and the Lord's pick, not the others'`; `masked seats show general id 'hidden', kingdom 'hidden' and zero HP`; `after selection ends every pick shows`; `a Guozhan selection state is unchanged (no new masking)`; `a seat that has not chosen yet has nothing to mask (generals null)`.
- [ ] **Step 2: Run** `npx jest projects/engine/src/lib/domain/redact.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the masking inside the existing per-seat redaction, reusing the `HIDDEN_GENERAL_ID` constant already in the file.
- [ ] **Step 4: Run** `npx jest projects/engine projects/bots projects/sim`. Expected: PASS (the sim leak checks may need `findRoleLeaks`-style updates only if they flag the new masking; fix the checker, not the masking).
- [ ] **Step 5: Commit** `feat: hide non-Lord Generals until every seat has chosen`.

### Task 2: Mode follows the deck, behind a development flag

**Files:**
- Modify: `projects/content/src/lib/modes/index.ts`, `index.spec.ts`; `projects/app/src/app/feature-flags.ts`, `feature-flags.spec.ts`; `projects/app/src/app/deck-picker.ts`, `deck-picker.spec.ts`
- Create: `projects/app/src/app/identity-state.ts`, `identity-state.spec.ts`

**Interfaces:**
- Produces:
  - `modeForDeck(deck: string | undefined): GameModeDefinition` in `content` (`'identity'` gives `identityMode`; anything else `guozhanMode`).
  - `FeatureFlags.identity: boolean` (`featureFlagsFor(dev)` sets it to `dev`).
  - `DeckPicker` input `includeIdentity = input(false)`; the Identity radio is enabled only when it is true. Other callers keep today's behavior (disabled).
  - `isIdentityState(state: Pick<GameState, 'seats'>): boolean` (some seat has a `role`) and `roleOf(state, seatId): string | undefined`.

- [ ] **Step 1: Write the failing tests:** `modeForDeck maps identity to the Identity mode and everything else to Guozhan`; `featureFlagsFor(true).identity is true and featureFlagsFor(false).identity is false`; `the deck picker disables Identity unless includeIdentity is set` (replaces the old always-disabled click test, which must be updated and not weakened: the Identity radio stays disabled by default); `isIdentityState is false for a Guozhan state and true once a seat has a role`.
- [ ] **Step 2: Run** `npx jest projects/content/src/lib/modes projects/app/src/app/feature-flags.spec.ts projects/app/src/app/deck-picker.spec.ts projects/app/src/app/identity-state.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the four pieces; export `modeForDeck` from `public-api.ts`.
- [ ] **Step 4: Run** the same command and `npx jest projects/app`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: pick the game mode from the deck, behind a dev flag`.

### Task 3: GameService starts and plays an Identity game

**Files:**
- Modify: `projects/app/src/app/game.service.ts`, `game.service.spec.ts`

**Interfaces:**
- Consumes: `modeForDeck` (Task 2), `identityMaxSeats`, `botViewOf`.
- Produces:
  - `ctx` follows the game: `startGame(seatCount, seed, mode, names, rules)` creates the game with `modeForDeck(rules?.deck)` and resolves every later action with the same mode (the `ctx` field becomes per-game).
  - Identity games do not receive `firstRevealDraw` or `partnerReward`; they keep `judgmentNotice` and `logPasses`.
  - `GameService.maxSeats` becomes a function of the deck, or a new `maxSeatsFor(deck)`; `minSeatsFor(deck)` returns 2 for Guozhan and 4 for Identity.

- [ ] **Step 1: Write the failing tests:** `an Identity vs-bots game starts with roles dealt and the human's own role visible in its view`; `the Lord chooses first (activeSeatId is the Lord seat); bots then choose`; `a vs-bots Identity game plays to a result with the human passing every optional decision` (drive with fake timers like the existing service specs; the result's `winningSide` and `seatRoles` are present); `a Guozhan game is created exactly as before` (existing cases stay green); `maxSeatsFor and minSeatsFor give 2..max for Guozhan and 4..identityMaxSeats for Identity`.
- [ ] **Step 2: Run** `npx jest projects/app/src/app/game.service.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the per-game mode and the rule differences; keep the seat-count error handling that sets `lastError`.
- [ ] **Step 4: Run** `npx jest projects/app`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: GameService plays Identity games`.

### Task 4: Role names and the new messages

**Files:**
- Modify: `projects/app/src/app/i18n/messages.ts`, `en.ts`, `vi.ts`, `projects/app/src/app/labels.ts` (+ specs `catalogs.spec.ts`, `labels.spec.ts`, `labels.vi.spec.ts`)

**Interfaces:**
- Produces: `roleDisplayName(role: string, tr: Translator): string` in `labels.ts`; message keys (English / Vietnamese draft): `role.lord` Lord / Chủ công, `role.loyalist` Loyalist / Trung thần, `role.rebel` Rebel / Phản tặc, `role.traitor` Traitor / Nội gián, `role.yourRole` Your Role: {role} / Vai của bạn: {role}, `role.hidden` Hidden Role / Vai ẩn, `setup.identity.hint` and the selection and result strings Tasks 5 to 8 use (each task lists its keys; this task adds the role keys and any key a later task asks for in its own commit).

- [ ] **Step 1: Write the failing tests:** `roleDisplayName gives the four names in English and Vietnamese`; `an unknown role id is never shown as raw text` (falls back to a title-cased label, not the id); the catalog completeness specs for the new keys.
- [ ] **Step 2: Run** `npx jest projects/app/src/app/i18n projects/app/src/app/labels.spec.ts projects/app/src/app/labels.vi.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the keys and `roleDisplayName` following how `kingdomDisplayName` is built.
- [ ] **Step 4: Run** the same command and `npm run i18n:status`. Expected: PASS; the new Vietnamese strings show as draft.
- [ ] **Step 5: Commit** `feat: role names in English and Vietnamese`.

### Task 5: Choosing one General

**Files:**
- Modify: `projects/app/src/app/game-board/general-selection.ts`, `general-selection.spec.ts`, `game-board.ts` (only the selection hand-over)

**Interfaces:**
- Consumes: `ChooseGeneralsAction` without `deputyId` (Stage 1), `isIdentityState`.
- Produces: when the offered actions have no `deputyId` the component shows a single-pick screen: one General is selected at a time, a "Choose" button confirms, no Main or Deputy slots and no swap button; the summary shows the General's HP. While another seat is choosing (the Lord first), the board shows a waiting line naming that seat ("Waiting for <name> to choose a General") and the Lord's pick once made. Guozhan pair selection is unchanged.

- [ ] **Step 1: Write the failing tests:** `with one-General actions the screen offers a single pick and no deputy slot`; `confirming dispatches a ChooseGeneralsAction without deputyId`; `a seat that may not act yet sees the waiting line naming the Lord`; `the Guozhan pair screen is unchanged` (existing specs stay green).
- [ ] **Step 2: Run** `npx jest projects/app/src/app/game-board/general-selection.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the single-pick mode inside the same component (no copy of the card layout); add the new message keys in Task 4's files.
- [ ] **Step 4: Run** `npx jest projects/app`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: choose one General at the start of an Identity game`.

### Task 6: Roles and one-General seats on the board

**Files:**
- Create: `projects/app/src/app/game-board/role-badge.ts`, `role-badge.spec.ts`
- Modify: `seat-avatar.ts`, `seat-portrait.ts`, the round-table seat tile, `phone/phone-seat-tile.ts`, `phone/seat-details-dialog.ts` (+ specs)

**Interfaces:**
- Produces: `<app-role-badge [role]="..." [you]="...">` shows the role name with a Lord mark; used on your own seat, the Lord's seat and any dead seat whose role is known, and absent for hidden seats. A one-General seat renders one portrait (no empty Deputy half) in the avatar, portrait, phone tile and details dialog; a Guozhan seat renders as before.

- [ ] **Step 1: Write the failing tests:** `the badge shows the role name and marks the Lord`; `your own seat and the Lord show a badge, another living seat shows none` (Review Focus: the DOM holds no other living seat's role); `a dead seat shows its role`; `a one-General seat shows one portrait and no Deputy slot` for each of avatar, phone tile and details dialog; `Guozhan seats are unchanged`.
- [ ] **Step 2: Run** `npx jest projects/app/src/app/game-board`. Expected: FAIL.
- [ ] **Step 3: Implement** the badge and the one-General guards; read roles only from the view the board already holds (`redactStateForSeat` output), never from a second source.
- [ ] **Step 4: Run** `npx jest projects/app`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: show roles and one-General seats on the board`.

### Task 7: Pass and Play keeps roles private

**Files:**
- Test: `projects/app/src/app/game-board/game-board.identity.spec.ts` (new)
- Modify: `game-board.ts` only if a failure shows it is needed

**Interfaces:**
- Consumes: Tasks 1, 3, 5, 6; the existing reveal gate (`reveal-gate-overlay.ts`) and `GameService.visibleState`.

- [ ] **Step 1: Write the failing tests** (a real Identity Pass and Play game through `GameService`, rendered in the board): `behind the gate nothing shows a role`; `after the gate seat A sees its own role and the Lord's, never seat B's` (assert on the DOM text and on the action history list); `when the turn passes to seat B the gate returns and A's role is gone from the DOM`; `selection in Pass and Play shows each human their own candidates only, Lord first`.
- [ ] **Step 2: Run** `npx jest projects/app/src/app/game-board/game-board.identity.spec.ts`. Expected: FAIL for any gap.
- [ ] **Step 3: Fix** whatever the tests show (most likely a place that reads the full state instead of the visible view).
- [ ] **Step 4: Run** `npx jest projects/app`. Expected: PASS.
- [ ] **Step 5: Commit** `test: Pass and Play never shows another seat's role`.

### Task 8: The result screen for Identity

**Files:**
- Modify: `projects/protocol/src/finalSeats.ts`, `finalSeats.spec.ts`, `projects/app/src/app/game-board/victory-columns.ts`, `victory-board.ts` (+ specs), message keys

**Interfaces:**
- Produces: `FinalSeatView.role: string | null` (from `seat.role`, null when absent), additive to the protocol. When a result has `winningSide`, `victoryColumns` groups seats by side (Lord side: Lord and Loyalists; Rebels; Traitor) instead of by Kingdom, marks the winning side, and every seat shows its role. Kingdom-based results keep today's columns.

- [ ] **Step 1: Write the failing tests:** `finalSeatViews carries each seat's role and null for a Guozhan seat`; `victoryColumns for an Identity result: three columns, the winning side marked, dead winners included`; `the Traitor-only and Rebels-only wins headline correctly`; `a Guozhan result renders exactly as before`.
- [ ] **Step 2: Run** `npx jest projects/protocol projects/app/src/app/game-board/victory`. Expected: FAIL.
- [ ] **Step 3: Implement** the columns by side and the headline/subline keys in English and Vietnamese (Task 4's files).
- [ ] **Step 4: Run** `npx jest projects/protocol projects/app projects/server`. Expected: PASS (the server and online result pages must still type-check with the new optional field).
- [ ] **Step 5: Commit** `feat: Identity result screen with every role`.

### Task 9: The Setup screen offers Identity

**Files:**
- Modify: `projects/app/src/app/setup/setup.ts`, `setup.spec.ts`, `projects/app/src/app/deck-picker.ts` hint text, message keys

**Interfaces:**
- Consumes: `FEATURE_FLAGS.identity`, `DeckPicker.includeIdentity`, `maxSeatsFor`/`minSeatsFor` (Task 3).
- Produces: Setup passes `includeIdentity` from the flag; the seat toggle range follows the chosen deck; switching decks clamps the seat count into the new range; for Identity the Guozhan-only rows (Generals dealt hint, First Reveal checkbox) are hidden and a one-line Identity hint is shown; Start passes the deck rule so `GameService` picks the mode. With the flag off nothing about Identity appears.

- [ ] **Step 1: Write the failing tests:** `with the flag on, Identity is selectable and Start creates an Identity game`; `choosing Identity moves the seats to 4 to the maximum and clamps a seat count of 2`; `choosing Guozhan again restores 2 to the maximum`; `the Guozhan-only rows are hidden for Identity`; `with the flag off the Identity option is disabled as today`.
- [ ] **Step 2: Run** `npx jest projects/app/src/app/setup/setup.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** in `setup.ts` (the freeze is lifted for this change); keep every Guozhan path identical.
- [ ] **Step 4: Run** `npx jest projects/app`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: choose Identity in Pass and Play and Play vs Bots`.

### Task 10: Docs, deferrals and the full check

**Files:**
- Modify: `docs/architecture/frontend.md`, `docs/deferrals.md`

- [ ] **Step 1: Docs.** In `frontend.md` describe the mode-follows-deck rule, `FEATURE_FLAGS.identity`, the one-General selection, the role badge, the Identity result columns and the Pass and Play privacy rule, in the doc style.
- [ ] **Step 2: Deferrals.** Update "The Identity deck (`identity`) in Game Setup" (local Pass and Play and Play vs Bots now play Identity in development builds; online rooms and production stay off until Stage 4); remove the entry about chosen Generals being visible while others choose (Task 1 resolves it); keep the one-General seat entry only for what was not checked in a browser after Task 11; add: the Vietnamese role names are drafts, and the dev scenarios (`/preview`) have no Identity scenario.
- [ ] **Step 3: Verify** `npm run verify` and `npx jest`. Expected: PASS with no Guozhan spec changed.
- [ ] **Step 4: Commit** `docs: Identity in the local screens`.

### Task 11: Look at it in a browser (controller step)

Not given to an implementer. The controller runs the app and checks, with screenshots, the items below, then records the outcome in the report.

- [ ] **Step 1: Start the dev server** (`npm start`, or the repo's way; see `.claude/launch.json` if present) and open `/setup`.
- [ ] **Step 2: Check** Identity is offered; Start a 5-seat Play vs Bots Identity game; the Lord chooses first, the waiting line shows, your role badge shows, the board plays, bots act, the game ends with every role visible. Repeat on the phone layout (resize to mobile) and in Pass and Play with 4 seats (the gate hides roles).
- [ ] **Step 3: Record** anything wrong as a fix list for one fix subagent; remove "not checked in a browser" from the deferrals only for what was actually seen.

---

## Self-review

- **Spec coverage.** Mode picker and setup: Tasks 2, 9. Roles on the board and the result screen with every role: Tasks 6, 8. Dev flag and production off: Tasks 2, 9. Role privacy in Pass and Play: Task 7. Hidden picks (spec call, developer decided): Task 1. Strings in both languages: Task 4 plus each task. Online rooms, the room contract and the server gate stay in Stage 4.
- **Open for the builder.** The exact tile component names in the round table (read `round-table.ts` to find the seat tile), the shape of the waiting line, and whether `maxSeatsFor` is a method or a computed.
- **Risk to watch.** The board is shared with the online game screen (`RemoteGameService`), which still runs `guozhanMode`; every shared component change must keep that screen rendering.
