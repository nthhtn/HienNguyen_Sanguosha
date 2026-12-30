# Test Game Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A development-only page that starts a bot game with named Generals and roles.

**Architecture:** Pure line-up functions and a pure game starter in the app's `dev/test-game/`, using pools from `content` and `resolve` from `engine`. A page component holds the form, saves it, and shows the real board through `GameService.startFromState`.

**Tech Stack:** Angular (standalone, signals), Angular Material, Jest.

**Spec:** `docs/superpowers/specs/2026-12-28-test-game-page-design.md`

## Global Constraints

- Setup screen, game rules, bots and server unchanged.
- `content` gains only `identityLordPool` and the public export of `godGenerals`.
- Every visible text is an English and Vietnamese catalog key.
- The route exists only in `dev-routes.ts`; `dev-routes.prod.ts` stays empty.

## Review Focus

- A stored line-up that is corrupt or names a General that no longer exists: falls back, never breaks the page (Task 2).
- Many Guozhan seats drawing on one Force: a half-filled pair can always be completed (Task 1).
- A role swap that takes the Traitor role from a seat with a God General: that General goes back to Random (Task 1).
- Zuo Ci in play: his Forms are never a seated General (Task 1).
- Restart during a bot's turn: the old game's timer does not act on the new game (Task 2).

---

### Task 1: Line-up rules and the game starter

**Files:**
- Modify: `projects/content/src/lib/modes/identity.ts`, `projects/content/src/public-api.ts`
- Create: `projects/app/src/app/dev/test-game/line-up.ts`, `projects/app/src/app/dev/test-game/start-line-up.ts`
- Test: `projects/content/src/lib/modes/identity.spec.ts`, and a spec beside each new file

**Interfaces (produces):**
- `identityLordPool(registry, addOnPackIds?): string[]`: Generals with no Lord skill, or with a built one.
- `interface SeatPick { role?: string; main: string | null; deputy: string | null }`
- `interface LineUp { modeId: string; addOnPackIds: string[]; seats: SeatPick[] }`
- `defaultLineUp(modeId, registry): LineUp`, `normalizeLineUp(lineUp, registry): LineUp`
- `roleOptions(lineUp): string[]`, `withRole(lineUp, seatIndex, role): LineUp`
- `generalOptions(lineUp, seatIndex, slot: 'main' | 'deputy', registry): string[]`
- `fillLineUp(lineUp, registry, rng: RngState): LineUp`
- `startLineUp(lineUp, registry, seed: number, nameOf: (index: number) => string): GameState`

- [ ] **Step 1:** Write failing tests: options per mode and role, role swap (Identity, Landlord) and rotation (Hulao Gate), illegal picks cleared, one-Force exhaustion always fillable.
- [ ] **Step 2:** Write failing tests for the starter: for every mode and every legal seat count, seated Generals and roles equal the line-up, `generalSelection` is null, Seat 0 is the only human, `spareGenerals` and Zuo Ci's Forms hold no seated General, and the Lord's HP is printed HP + 1 at 5 seats.
- [ ] **Step 3:** Run `npx jest --selectProjects app content -t "line-up|identityLordPool"`; expect failures for missing modules.
- [ ] **Step 4:** Implement. `normalizeLineUp` rebuilds the line-up seat by seat, keeping a pick only when `generalOptions` offers it. A Guozhan Force is offered to an empty seat only while its free Generals cover every half-filled pair plus this one.
- [ ] **Step 5:** Run the same command; expect PASS.

### Task 2: The page

**Files:**
- Create: `projects/app/src/app/dev/test-game/general-picker.ts`, `projects/app/src/app/dev/test-game/test-game-page.ts`, `projects/app/src/app/dev/test-game/line-up-store.ts`, `projects/app/src/app/dev/test-game/test-game-page.spec.ts`
- Modify: `projects/app/src/app/dev/dev-routes.ts`, `projects/app/src/app/dev/dev-index.ts`, `projects/app/src/app/i18n/en.ts`, `projects/app/src/app/i18n/vi.ts`, `docs/architecture/frontend.md`

**Interfaces:**
- Consumes: Task 1.
- Produces: `loadLineUp(registry): LineUp`, `saveLineUp(lineUp): void`; `<app-general-picker [label] [options] [value] (picked)>`; route `preview/test-game`.

- [ ] **Step 1:** Write failing tests: the form shows a row per seat; Start shows the board with the named Generals; Restart starts a new game with the same line-up; Change Line-Up returns to the filled form; a reload restores it; corrupt storage falls back; the index links to the page; Vietnamese text shows.
- [ ] **Step 2:** Run `npx jest --selectProjects app -t "test game"`; expect FAIL.
- [ ] **Step 3:** Implement the store, picker (Material autocomplete, "Random" first), page, route, tile, catalog keys and docs.
- [ ] **Step 4:** Run the same command; expect PASS.
- [ ] **Step 5:** Run `npm test` and `npm run verify`; expect both to pass.
- [ ] **Step 6:** Start one game per mode in the browser.
