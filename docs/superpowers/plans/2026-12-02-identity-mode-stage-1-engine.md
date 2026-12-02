# Identity Mode, Stage 1: Engine and Rules Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A complete Identity game (roles, one-General seats, Lord-first selection, role wins, kill rewards, role redaction) that runs headless under the engine, 4 to 8 seats, with no UI, bots or server changes.

**Architecture:** Identity is a `GameModeDefinition` (`identityMode`) in `projects/content/src/lib/modes/`, beside `guozhanMode`. The engine core gets only generic seams: an optional Deputy, an opaque `role` on a seat that the mode owns, a Lord-first selection stage, and role redaction. Guozhan behavior must not change.

**Tech Stack:** TypeScript, Jest (`npx jest <path>`), the existing engine, content and sim projects.

**Spec:** `docs/superpowers/specs/2026-12-02-identity-mode-design.md`

**Scope of this plan:** Stage 1 of 4 only. Bots (Stage 2), the app (Stage 3) and the room contract with the production gate (Stage 4) each get their own plan once Stage 1 has landed, because they depend on the shapes this stage produces. Until Stage 3, nothing in the app can start an Identity game.

## Global Constraints

- **Layering.** The engine imports nothing from Angular or the browser. Roles are a mode concept: The engine sees `Seat.role` as an opaque string.
- **Guozhan unchanged.** Every existing spec passes at every task's end (`npx jest projects/engine projects/content projects/bots projects/sim`).
- **Role names.** `lord`, `loyalist`, `rebel`, `traitor` (display names: Lord, Loyalist, Rebel, Traitor).
- **Seats.** 4 to 8 only. Role sets: 4 = 0 Loyalist, 2 Rebel; 5 = 1, 2; 6 = 1, 3; 7 = 2, 3; 8 = 2, 4 (each with 1 Lord and 1 Traitor).
- **HP.** Stored in the existing `combinedHp` and `maxCombinedHp` fields: General max HP, plus 1 for the Lord at 5 or more seats. Renaming the fields is out of scope.
- **Hands.** 4 cards each. **Turn order.** The Lord takes turn 1, then the existing seat-index order.
- **Candidates.** Lord: every General with an implemented Lord skill plus random others, at least 3 in all. Others: 5 each, or 3 each when the pool is short.
- **Kill rules.** Killing a Rebel: killer draws 3. The Lord killing a Loyalist: Lord discards every hand and equipped card. Nothing else rewards or penalizes. If the kill ends the game, neither applies.
- **Docs style.** Bullets, capitalized, per `CLAUDE.md`.

## Review Focus

- **Last two seats die together** (Lord and Traitor): Rebels win, no crash.
- **Lord dies while only the Traitor lives:** The Traitor wins.
- **A seat dies with no killer** (Lightning, own skill): No reward, no penalty, no throw.
- **A 4-seat table with an inert Lord skill pool:** Setup still deals the Lord 3 candidates.
- **A viewer asks for the redacted state of a finished game:** Every role is shown.

## File Structure

- Create `projects/engine/src/lib/domain/seatGenerals.ts`: Helpers over an optional Deputy.
- Modify `projects/engine/src/lib/domain/types.ts`: `SeatGenerals.deputy?`, `Seat.role?`, `Seat.roleRevealed?`, `GeneralSelectionState` fields, `GameResult.winningSide?`.
- Modify `projects/engine/src/lib/pipeline/actions.ts`, `rules/generalSelection.ts`, `rules/activeSeat.ts`: Single-General choice and Lord-first stage.
- Modify `projects/engine/src/lib/domain/redact.ts`, `pipeline/effects.ts` (`eliminateIn`): Role masking and reveal on death.
- Modify `projects/engine/src/lib/skills/generalSkills.ts`, `skills/triggers.ts`: Lord skills work for a Lord seat.
- Create `projects/content/src/lib/modes/commonTriggers.ts`: Triggers shared by both modes, moved out of `guozhan.ts`.
- Create `projects/content/src/lib/modes/identityRules.ts`: Role table, role dealing, win check (pure).
- Create `projects/content/src/lib/modes/identity.ts`: `identityMode`, candidate dealing, kill triggers.
- Create `projects/content/src/lib/modes/index.ts`: `MODES` and `modeById`.
- Create `projects/content/src/lib/modes/identity.spec.ts`, `identityRules.spec.ts`, `identityPlay.spec.ts`.
- Modify `docs/architecture/rules-engine.md`, `docs/architecture/content-and-extensibility.md`, `docs/deferrals.md`.

---

### Task 1: Make the Deputy optional (no behavior change)

**Files:**
- Create: `projects/engine/src/lib/domain/seatGenerals.ts`, `seatGenerals.spec.ts`
- Modify: `projects/engine/src/lib/domain/types.ts:66-69`, and every site the compiler then flags: engine (`pipeline/resolve.ts:332`, `pipeline/effects.ts:496-500`, `rules/phaseSequence.ts:24`, `domain/redact.ts:194,222,243`, `domain/factories.ts`), content (`shared/kingdom.ts`, `shared/gender.ts`, `modes/guozhan.ts`, `generals/kingdom-wars-qun.ts`, `wikiDistance.ts`), bots (`table.ts`, `skills.ts`, `rules/wuxie-guo.ts`, `rules/skills.ts`), sim (`tournament.ts`, `leaks.ts`, `fitGenerals.ts`), protocol (`finalSeats.ts`), app (31 sites)
- Public API: export from `projects/engine/src/public-api.ts`

**Interfaces:**
- Produces:
  - `generalSlots(generals: SeatGenerals): ('main' | 'deputy')[]`: `['main']` or `['main','deputy']`.
  - `generalInstances(generals: SeatGenerals): GeneralInstance[]`.
  - `anyRevealed(generals: SeatGenerals): boolean` and `allRevealed(generals: SeatGenerals): boolean`.

- [ ] **Step 1: Write the failing test** in `seatGenerals.spec.ts`: A one-General value (`{ main }`) gives `generalSlots` `['main']`, `allRevealed` true when main is revealed, `anyRevealed` false when unrevealed; a two-General value gives both slots and `allRevealed` false when only main is revealed.
- [ ] **Step 2: Run** `npx jest projects/engine/src/lib/domain/seatGenerals.spec.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** the four helpers in `seatGenerals.ts`; change `SeatGenerals.deputy` to optional.
- [ ] **Step 4: Fix every type error.** Run `npm run typecheck` and replace each `.deputy.x` read with the helpers (or `deputy?.x` where the code reads one named slot). Where behavior needs a Deputy (a rule about two Generals), the one-General case takes the "nothing to reveal" branch. No Guozhan behavior may change.
- [ ] **Step 5: Verify.** Run `npm run typecheck`, then `npx jest projects/engine projects/content projects/bots projects/sim`. Expected: all PASS.
- [ ] **Step 6: Commit** `refactor: make the Deputy optional on a seat`.

### Task 2: Generic seams in the engine types

**Files:**
- Modify: `projects/engine/src/lib/domain/types.ts` (`Seat`, `GeneralSelectionState`, `GameResult`), `pipeline/actions.ts:10`, `pipeline/events.ts:146`
- Test: `projects/engine/src/lib/domain/types.spec.ts` (new, type-level compile check plus a runtime fixture)

**Interfaces:**
- Produces:
  - `Seat.role?: string` (the mode's opaque role) and `Seat.roleRevealed?: true`.
  - `GeneralSelectionState.generalsPerSeat?: 1` (absent means 2) and `GeneralSelectionState.firstSeatId?: string` (while set, only that seat may choose).
  - `GameResult.winningSide?: string`.
  - `ChooseGeneralsAction.deputyId?: string`.

- [ ] **Step 1: Write the failing test**: A fixture seat `{ role: 'lord', roleRevealed: true }` and a selection `{ candidates: {}, generalsPerSeat: 1, firstSeatId: 'seat-0' }` and a `ChooseGeneralsAction` without `deputyId` all typecheck (`npx tsc -p projects/engine/tsconfig.spec.json --noEmit`).
- [ ] **Step 2: Run** that command. Expected: FAIL (unknown properties).
- [ ] **Step 3: Add the fields** exactly as listed in Produces, each with a one-line comment saying a mode owns it.
- [ ] **Step 4: Verify** `npm run typecheck` and `npx jest projects/engine`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add role and one-General seams to the engine types`.

### Task 3: One-General choice and Lord-first selection

**Files:**
- Modify: `projects/engine/src/lib/rules/generalSelection.ts`, `projects/engine/src/lib/rules/activeSeat.ts:14-45`, `projects/engine/src/lib/pipeline/resolve.ts:666`
- Test: `projects/engine/src/lib/rules/generalSelection.spec.ts` (extend)

**Interfaces:**
- Consumes: `generalSlots` from Task 1; `GeneralSelectionState` fields from Task 2.
- Produces: When `generalSelection.generalsPerSeat === 1`, `getLegalGeneralChoices` returns one `ChooseGeneralsAction` per candidate with no `deputyId`, and `applyGeneralChoice` seats that General with `revealed: true`, `kingdom` from it, and `combinedHp`/`maxCombinedHp` equal to its `maxHp`. When `firstSeatId` is set, `getActiveSeatId` and `getActingSeatIds` return only that seat; choosing clears `firstSeatId`.

- [ ] **Step 1: Write the failing tests** in `generalSelection.spec.ts`:
  - `one-General table offers one choice per candidate`: Three candidates give three actions, none with `deputyId`.
  - `choosing seats a revealed General with its printed HP`.
  - `firstSeatId limits who may act`: With candidates for seats 0 to 2 and `firstSeatId: 'seat-1'`, `getActingSeatIds` is `['seat-1']`; after seat-1 chooses, it is `['seat-0','seat-2']`.
  - `a seat other than firstSeatId cannot choose first`: `resolve` throws.
  - Guozhan selection tests stay green.
- [ ] **Step 2: Run** `npx jest projects/engine/src/lib/rules/generalSelection.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** in `generalSelection.ts` and `activeSeat.ts`; `applyGeneralChoice` keeps its `(state, action, registry)` signature. The Lord's seat HP bonus is applied by the mode after selection (Task 8), not here.
- [ ] **Step 4: Run** `npx jest projects/engine`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: one-General choice and Lord-first selection in the engine`.

### Task 4: Role redaction and reveal on death

**Files:**
- Modify: `projects/engine/src/lib/domain/redact.ts` (the seat redaction near line 194-243), `projects/engine/src/lib/pipeline/effects.ts:490` (`eliminateIn`)
- Test: `projects/engine/src/lib/domain/redact.spec.ts` (extend), `projects/engine/src/lib/pipeline/effects.spec.ts` or a new `eliminationRole.spec.ts`

**Interfaces:**
- Consumes: `Seat.role`, `Seat.roleRevealed` (Task 2).
- Produces: `redactStateForSeat(state, viewer)` drops `role` from every other seat unless `roleRevealed`, or the game has a `result`; a viewer always sees its own `role`. `eliminateIn` sets `roleRevealed: true` on a seat that has a `role`.

- [ ] **Step 1: Write the failing tests:**
  - `a viewer sees its own role and a revealed role, not the rest`.
  - `after the game ends every role is shown`.
  - `elimination reveals the dead seat's role`.
  - `a table with no roles is unchanged` (no `role` key appears).
- [ ] **Step 2: Run** `npx jest projects/engine/src/lib/domain/redact.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the masking and the `eliminateIn` change.
- [ ] **Step 4: Run** `npx jest projects/engine`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: hide roles from other viewers and reveal them on death`.

### Task 5: Lord skills work for a Lord seat

**Files:**
- Modify: `projects/engine/src/lib/skills/generalSkills.ts:39,66`, `projects/engine/src/lib/skills/triggers.ts:49`
- Test: `projects/engine/src/lib/skills/generalSkills.spec.ts` (extend)

**Interfaces:**
- Consumes: `Seat.role`.
- Produces: A skill with `lord: true` is skipped unless the owning seat's `role === 'lord'`. A table without roles behaves as before (Lord skills stay inert).

- [ ] **Step 1: Write the failing tests:**
  - `a Lord skill is held by a Lord seat`.
  - `a Lord skill is not held by a Loyalist seat`.
  - `a Lord skill is not held by a seat with no role` (Guozhan).
- [ ] **Step 2: Run** `npx jest projects/engine/src/lib/skills`. Expected: FAIL.
- [ ] **Step 3: Replace each `skill.lord` guard** with `skill.lord && seat.role !== 'lord'`, reading the seat that owns the skill.
- [ ] **Step 4: Run** `npx jest projects/engine projects/content`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: Lord skills belong to the Lord seat`.

### Task 6: Share the common triggers

**Files:**
- Create: `projects/content/src/lib/modes/commonTriggers.ts`
- Modify: `projects/content/src/lib/modes/guozhan.ts` (move, do not change, the triggers)
- Test: existing `guozhan.spec.ts` and `partnerReward.spec.ts` stay green

**Interfaces:**
- Produces, exported from `commonTriggers.ts` with the bodies now in `guozhan.ts`: `discardEliminatedSeatTrigger: SkillTrigger` (the `after:SeatEliminatedEvent` discard of hand, equipment, judgment, pile, stash), `drawPhaseTrigger: SkillTrigger`, `hpDropTriggers(point: TriggerPoint): SkillTrigger[]`, and re-exports of `judgmentPhaseTrigger`.

- [ ] **Step 1: Move** the three triggers and their helpers (`droppedSeatId`, `turnOrderFrom`, `RESCUE_CARD_IDS`) into `commonTriggers.ts`; `guozhan.ts` imports them. No logic edits.
- [ ] **Step 2: Run** `npx jest projects/content projects/sim projects/bots`. Expected: PASS (unchanged).
- [ ] **Step 3: Commit** `refactor: move shared mode triggers to commonTriggers`.

### Task 7: Roles, dealing and the win check (pure)

**Files:**
- Create: `projects/content/src/lib/modes/identityRules.ts`, `identityRules.spec.ts`

**Interfaces:**
- Produces:
  - `type IdentityRole = 'lord' | 'loyalist' | 'rebel' | 'traitor'`.
  - `IDENTITY_MIN_SEATS = 4`, `IDENTITY_MAX_SEATS = 8`.
  - `roleSet(seatCount: number): IdentityRole[]` (throws outside 4 to 8).
  - `dealRoles(seatIds: string[], rng: RngState): { roles: Record<string, IdentityRole>; rng: RngState }` (seeded `shuffle` of `roleSet`).
  - `identityResult(state: GameState): GameResult | null`: `winningSide` is `'lord'`, `'rebel'` or `'traitor'`; `winningSeatIds` holds every seat of the winning side, dead included.

- [ ] **Step 1: Write the failing tests** (names are the assertions):
  - `roleSet counts match the table for 4 to 8 seats`, and `roleSet throws for 3 and 9`.
  - `dealRoles is deterministic for a seed and uses every role once`.
  - `all Rebels and the Traitor dead: the Lord side wins` (Loyalists included in `winningSeatIds`).
  - `the Lord dead with a Rebel alive: Rebels win`.
  - `the Lord dead and only the Traitor alive: the Traitor wins`.
  - `the Lord and the Traitor die together, nobody else alive: Rebels win` (Review Focus).
  - `the Lord alive and a Traitor alive after the Rebels are dead: no result yet`.
- [ ] **Step 2: Run** `npx jest projects/content/src/lib/modes/identityRules.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `identityResult` from the Winning rules in the spec: Check the Lord first; with the Lord dead, the Traitor wins only if it is the sole survivor, otherwise Rebels win; with the Lord alive, the Lord side wins when no Rebel or Traitor lives.
- [ ] **Step 4: Run** the spec. Expected: PASS.
- [ ] **Step 5: Commit** `feat: Identity roles, dealing and win check`.

### Task 8: The Identity mode setup

**Files:**
- Create: `projects/content/src/lib/modes/identity.ts`, `identity.spec.ts`

**Interfaces:**
- Consumes: Tasks 2, 3, 6, 7; `generalPool(registry, 'identity')` and `buildDeckSpec` logic from `guozhan.ts` (export `buildDeckSpec` from `guozhan.ts` unchanged, or move it to `commonTriggers.ts`'s sibling `deckSpec.ts`).
- Produces:
  - `IMPLEMENTED_LORD_SKILL_IDS: ReadonlySet<string>` (empty in Stage 1).
  - `identityCandidateCounts(seatCount: number, poolSize: number, lordGenerals: number): { lord: number; others: number } | null`: `null` when the pool cannot deal 3 to every seat.
  - `identityMaxSeats(registry: ContentRegistry): number`.
  - `identityMode: GameModeDefinition` with `id: 'identity'` whose `setup` seats `role`/`roleRevealed` (Lord public), sets `generalSelection: { candidates, generalsPerSeat: 1, firstSeatId: <lord seat> }`, `turn.ownerSeatId` to the Lord seat, deals 4 cards each, and rejects fewer than 4 or more than `identityMaxSeats` seats.

- [ ] **Step 1: Write the failing tests:**
  - `setup deals one Lord, the table's role set, and reveals only the Lord's role`.
  - `the Lord has 3 candidates when no Lord skill is implemented`; `others have 5 candidates`, and `3 when the pool is short`.
  - `turn 1 belongs to the Lord seat wherever it sits`.
  - `setup throws for 3 seats and for 9`.
  - `after every seat chooses, the Lord has +1 max HP at 5 seats and not at 4`, driving `resolve` with `getLegalActions` (`ChooseGeneralsAction`s).
  - `selection starts with the Lord alone`: `getActingSeatIds` is `[lordSeatId]`.
- [ ] **Step 2: Run** `npx jest projects/content/src/lib/modes/identity.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `setup` following `guozhanMode.setup` (zones, deck, hands) with the differences above. The Lord HP bonus is a trigger on `after:GeneralsChosenEvent` for the Lord seat that adds 1 to `maxCombinedHp` and `combinedHp` at 5 or more seats (an `Effect` that already exists for max-HP changes, or a small new `GrantMaxHpEffect` if none fits).
- [ ] **Step 4: Run** the spec. Expected: PASS.
- [ ] **Step 5: Commit** `feat: Identity mode setup and selection`.

### Task 9: Kill rules, registration and the mode lookup

**Files:**
- Modify: `projects/content/src/lib/modes/identity.ts`, `projects/content/src/index.ts` (public exports)
- Create: `projects/content/src/lib/modes/index.ts`
- Test: extend `identity.spec.ts`

**Interfaces:**
- Produces:
  - `identityMode.checkWinCondition = identityResult`.
  - `identityMode.triggers`: the common triggers, plus two `after:SeatEliminatedEvent` triggers for the kill rules, both gated on `identityResult(state) === null`.
  - `MODES: Record<string, GameModeDefinition>` and `modeById(id: string): GameModeDefinition` (throws on an unknown id), exported from `content` with `identityMode`.

- [ ] **Step 1: Write the failing tests** (build states directly, then `resolve` an elimination):
  - `killing a Rebel draws 3 for the killer, whatever its role`.
  - `killing a Loyalist or the Traitor gives nothing`.
  - `the Lord killing a Loyalist discards every hand and equipped card`.
  - `a Rebel killing a Loyalist has no penalty`.
  - `a death with no killer gives no reward and no penalty` (Review Focus).
  - `a kill that ends the game pays no reward`.
  - `modeById returns guozhan and identity and throws on 'nope'`.
- [ ] **Step 2: Run** `npx jest projects/content/src/lib/modes`. Expected: FAIL.
- [ ] **Step 3: Implement** the two triggers (modelled on the Guozhan kill trigger, using `killerSeatId`), the `MODES` table and the exports.
- [ ] **Step 4: Run** `npx jest projects/content projects/engine`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: Identity kill rules and the mode lookup`.

### Task 10: Full games, the Deputy audit and docs

**Files:**
- Create: `projects/content/src/lib/modes/identityPlay.spec.ts`
- Modify: whatever the audit finds (content skills that need a Deputy, a Force or a reveal)
- Modify: `docs/architecture/rules-engine.md`, `docs/architecture/content-and-extensibility.md`, `docs/deferrals.md`

**Interfaces:**
- Consumes: everything above; the engine's `getLegalActions`, `defaultActionsFor`, `resolve`.

- [ ] **Step 1: Write the failing test** `identity games finish`: For seat counts 4 to 8 and seeds 1 to 20, create a game, play by always submitting the first legal action (or `defaultActionsFor` for a timed decision) until `state.result` is set or 3000 steps pass; assert it never throws, a result exists, every `winningSeatIds` seat's role belongs to `winningSide`, and `redactStateForSeat` on the final state shows every role.
- [ ] **Step 2: Run** it. Expected: FAIL or throw. Each failure is the audit: Fix the offending skill or card so a one-General seat works (a guard, never an Identity `if` in the card), or keep that General out of the Identity pool with a comment naming the reason. Repeat until the test passes.
- [ ] **Step 3: Add the leak check**: A second test plays 5 games and asserts that for every step and every seat, `redactStateForSeat` and `redactEventsForSeat` never expose another living seat's unrevealed `role` (Review Focus; mirror `projects/sim/src/leaks.ts`).
- [ ] **Step 4: Docs.** In `rules-engine.md` add the optional Deputy, `Seat.role`, Lord-first selection and role redaction. In `content-and-extensibility.md` add `modes/identity.ts`, `modeById` and "Modes, content packs and variants". In `docs/deferrals.md` record: Lord skills inert until each has rule text, Identity has no app, bots or server support yet, HP uses the `combinedHp` fields, and role-reveal events are not logged.
- [ ] **Step 5: Verify** `npm run verify` and `npx jest`. Expected: PASS, with no Guozhan spec changed.
- [ ] **Step 6: Commit** `feat: Identity games play to a result` (docs in the same commit).

---

## Self-review

- **Spec coverage.** Roles and role sets: Tasks 7, 8. Reveal rule: Task 4. Turn order: Task 8. General selection (Lord first, 3 and 5 candidates, 3 when short): Tasks 3, 8. HP and hands: Tasks 3, 8. Lord skills for the Lord only: Task 5; the Lord pool rule: Task 8. Wins, simultaneous deaths and the Traitor fallback: Task 7. Kills and their order: Task 9. Redaction: Task 4. Deputy audit: Tasks 1, 10. Stages 2 to 4, the room contract and the production gate are outside this plan by design.
- **Deviations to confirm.** HP stays in the `combinedHp` fields (the spec said "plain HP"). Role-reveal events are not logged; the seat's `roleRevealed` carries the fact. `Seat.role` is an opaque string, not an Identity-typed field.
