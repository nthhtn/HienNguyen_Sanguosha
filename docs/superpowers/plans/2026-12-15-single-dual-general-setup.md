# Single General and Dual General Setup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Setup (offline and online) lists modes with a Single General or Dual General badge and a legend, and the eight God Generals become an opt-in, development-only add-on pack dealt only to the Traitor in Identity.

**Architecture:** A `style` on each registered mode flows from the content registry through `ModeOffer` to a shared badge and legend in the Angular app. God Generals get `pack: 'god'`, so the existing add-on machinery (`generalPool`, `checkRoomSetup`, the Library) hides them until ticked. The engine's later deal gains an optional priority deal so the Traitor is dealt first from a pool that includes them.

**Tech Stack:** TypeScript, Angular standalone components with signals, Jest, the `content`, `engine`, `protocol`, `server` and `app` projects.

**Spec:** `docs/superpowers/specs/2026-12-15-single-dual-general-setup-design.md`

## Global Constraints

- **Terms:** Single General / Đơn tướng (Identity); Dual General / Song tướng (Kingdom Wars); God Generals / Thần tướng; OKF Vietnamese label "Nhất Tướng Thành Danh" (English stays "OKF").
- **Casing:** English labels in Title Case; Vietnamese in sentence case (except the OKF label as the developer wrote it); new Vietnamese is draft.
- **Pack:** `{ id: 'god', deckId: 'identity', production: false, addOn: true }`; accepted by `identity` only, never by `guozhan`.
- **Deal:** Lord, Loyalists and Rebels never see a God General; the Traitor is dealt first after the Lord chooses, 5 candidates drawn at random from the pool plus the God Generals.
- **Layering:** Deal rules in `content`/`engine`; the app only renders and sends choices.
- **No new modes shown:** 1 vs 1, 3 vs 3 and Hulao Gate are not registered or displayed.
- **Process:** Never push or merge to `main`; `npm run verify` and `npx jest` pass before the final commit.

## Review Focus

- **Unchanged seeded deals:** An Identity game without the `god` pack deals exactly what it dealt before this change (test in Task 3).
- **No duplicates or leaks:** No General appears twice across seats; the Lord's pick is in nobody else's list; no God General in a non-Traitor list for any seed (Task 3).
- **Pack rejected where it does not belong:** `god` is refused for `guozhan` (`pack_not_accepted`) and, with `production: true`, for any mode (`development_only`) (Task 1).
- **Production offers nothing new:** A production server's `modeOffers()` lists no `god` pack (Task 4).
- **Badge not color-only:** The badge always has the style's words and an icon, and the same accessible name (Task 5).
- **Ticks follow the mode:** Switching from Identity to Kingdom Wars drops ticked `okf` and `god` on both screens (Tasks 6 and 7).

---

### Task 1: Registry style, `god` pack and opt-in God data

**Files:**
- Modify: `projects/content/src/lib/modes/registry.ts`, `projects/content/src/lib/modes/index.ts`
- Modify: the eight `projects/content/data/generals/god/god-*.json` (add `"pack": "god"`)
- Test: `projects/content/src/lib/modes/registry.spec.ts` (create or extend), plus the count specs that assume 65 base Generals (`registry.spec.ts`, `wiki.spec.ts`, `modes/identity.spec.ts`, `app/src/app/wiki/wiki-pages.spec.ts` and their neighbors)

**Interfaces:**
- Produces: `export type ModeStyle = 'single' | 'dual'`; `ModeRegistration.style: ModeStyle`; `export function modeStyleOf(modeId: string): ModeStyle` (throws on an unknown mode); `PACKS.god`; `MODE_REGISTRATIONS.identity.packIds = ['identity','okf','god']`. All exported from `content`.

- [ ] **Step 1: Write failing tests** in the registry spec:
  - `modeStyleOf('identity')` is `'single'`, `modeStyleOf('guozhan')` is `'dual'`.
  - `checkRoomSetup({ modeId: 'identity', contentPackIds: ['identity','god'] }, { production: false })` is `{ ok: true }`.
  - The same with `{ production: true }` is `{ ok:false, reason:'development_only' }`.
  - `{ modeId: 'guozhan', contentPackIds: ['kingdomWars','god'] }` is `{ ok:false, reason:'pack_not_accepted' }`.
  - `generalPool(registry,'identity')` has no id starting `god-`; with `['god']` it has all eight.
- [ ] **Step 2: Run** `npx jest projects/content/src/lib/modes/registry.spec.ts`; expected FAIL.
- [ ] **Step 3: Implement** the type, field, helper and pack in `registry.ts`, export from `modes/index.ts`, add `"pack": "god"` to the eight records (the `generalPool` filter already hides tagged Generals).
- [ ] **Step 4: Fix the count specs** that now see 57 base Identity Generals (65 minus eight God): `registry.spec.ts`, `wiki.spec.ts`, `identity.spec.ts`, `wiki-pages.spec.ts` and the God tab specs (the Wiki shows God only where the pack is shown). Keep each assertion's intent: base count 57, base plus add-ons as before.
- [ ] **Step 5: Run** `npx jest projects/content projects/app/src/app/wiki`; expected PASS.
- [ ] **Step 6: Commit** `feat(content): style on each mode and the opt-in God Generals pack`.

### Task 2: Engine priority deal

**Files:**
- Modify: `projects/engine/src/lib/domain/types.ts` (the `laterDeal` type, line ~89), `projects/engine/src/lib/rules/generalSelection.ts` (the `later` block, line ~123)
- Test: `projects/engine/src/lib/rules/generalSelection.spec.ts` (extend)

**Interfaces:**
- Produces: `laterDeal?: { seatIds: string[]; pool: string[]; perSeat: number; priority?: { seatId: string; pool: string[]; perSeat: number } }`. `priority.seatId` is not in `seatIds`.
- `redact.ts` needs no change (it drops the whole `laterDeal`).

- [ ] **Step 1: Write the failing test:** a state whose `laterDeal` has a priority seat and a rest group; after the first seat chooses, the priority seat's candidates are the first `perSeat` ids of `priority.pool` (less the first seat's pick), and the rest group's candidates come from `pool` less the pick and less the ids just dealt to the priority seat. Assert no id is dealt twice and that spare Generals are the remainder of `pool`.
- [ ] **Step 2: Run** `npx jest projects/engine/src/lib/rules/generalSelection.spec.ts`; expected FAIL.
- [ ] **Step 3: Implement** in the `later` block: deal `priority` first (filter out `action.mainId`), remove its ids from `rest`, then the existing slicing for `seatIds`. With no `priority`, behavior is byte-identical.
- [ ] **Step 4: Run** the engine tests; expected PASS.
- [ ] **Step 5: Commit** `feat(engine): an optional priority deal for the later seats`.

### Task 3: Identity deal gives God Generals to the Traitor only

**Files:**
- Modify: `projects/content/src/lib/modes/identity.ts` (`identityPool` line ~20, `dealCandidates` line ~60, the call near line ~150)
- Test: `projects/content/src/lib/modes/identity.spec.ts`

**Interfaces:**
- Consumes: Task 1's `pack: 'god'`; Task 2's `laterDeal.priority`.
- Produces: `identityPool(registry, addOnPackIds)` never contains a General with `pack === 'god'`; `godGenerals(registry, addOnPackIds): string[]` (sorted ids tagged `god` when the pack is listed, else `[]`); `dealCandidates(..., roles: Record<string,string>)` gets the roles dealt just before it.
- `identityMaxSeats` keeps using `identityPool`, so the limits do not change.

- [ ] **Step 1: Write failing tests** (use the existing helpers that start an Identity game with `rules.addOnPackIds`):
  - With `['god']`, the Lord's candidates contain no `god-` id for 20 seeds.
  - After the Lord chooses, for 20 seeds, no non-Traitor seat's candidates contain a `god-` id; the Traitor's has 5 ids; no id appears in two seats' lists or equals the Lord's pick.
  - Over 200 seeds at least one Traitor list contains a God General (the draw is random, so it is not 0 for all).
  - With no `god` pack, `generalSelection` (including `laterDeal`) equals what the same seed gave before this change: snapshot-compare against a stored fixture seed from the existing spec.
  - `identityMaxSeats(registry, ['god'])` equals `identityMaxSeats(registry)`.
- [ ] **Step 2: Run** `npx jest projects/content/src/lib/modes/identity.spec.ts`; expected FAIL.
- [ ] **Step 3: Implement:** filter `pack === 'god'` out of `identityPool`; add `godGenerals`; in `dealCandidates`, when `godGenerals` is non-empty shuffle `pool + godGenerals` for the Traitor and put it in `laterDeal.priority`, leaving `seatIds` as the seats that are neither Lord nor Traitor; when it is empty return the old shape untouched.
- [ ] **Step 4: Run** `npx jest projects/content projects/sim`; expected PASS (God sim specs may need `addOnPackIds: ['god']` where they relied on the base pool).
- [ ] **Step 5: Commit** `feat(content): only the Traitor is dealt God Generals`.

### Task 4: Protocol and server offer the style

**Files:**
- Modify: `projects/protocol/src/rooms.ts` (`ModeOffer`), `projects/server/src/rooms/roomService.ts` (`modeOffers`, line ~198), `projects/app/src/app/online/testing.ts` (fixtures)
- Test: `projects/server/src/rooms/roomService.spec.ts` (or the spec that covers `modeOffers`), `projects/app/src/app/online/mode-picker.spec.ts`

**Interfaces:**
- Produces: `ModeOffer.style: 'single' | 'dual'` (required; protocol keeps its own union, no import from `content`).

- [ ] **Step 1: Write failing tests:** a dev server's offers give `identity` style `single` with a `god` pack marked `developmentOnly: true, addOn: true`, and `guozhan` style `dual`; a production server's offers list no `god` pack.
- [ ] **Step 2: Run** `npx jest projects/server/src/rooms`; expected FAIL.
- [ ] **Step 3: Implement** the field, copy `mode.style` in `modeOffers()`, update the app fixtures.
- [ ] **Step 4: Run** `npx jest projects/server projects/protocol projects/app/src/app/online`; expected PASS. Add a server test that creating a dev room with `['identity','god']` works and the same for `guozhan` is refused.
- [ ] **Step 5: Commit** `feat(protocol): each mode offer carries its style`.

### Task 5: Shared badge, legend, labels and translations

**Files:**
- Create: `projects/app/src/app/mode-style-badge.ts`, `projects/app/src/app/mode-style-legend.ts` (+ specs)
- Modify: `projects/app/src/app/i18n/en.ts`, `vi.ts`, `projects/app/src/app/online/room-labels.ts` (`roomPackLabel`), `projects/app/src/styles.scss` (two color variables)

**Interfaces:**
- Produces: `<app-mode-style-badge [modeStyle]="'single' | 'dual'">` and `<app-mode-style-legend />`, both standalone; message keys `modeStyle.single` ("Single General" / "Đơn tướng"), `modeStyle.dual` ("Dual General" / "Song tướng"), `modeStyle.legend.single` ("One General per player" / "Mỗi người một Tướng"), `modeStyle.legend.dual` ("Two Generals per player, a Main and a Deputy" / "Mỗi người hai Tướng: Chủ tướng và Phó tướng"), `roomPack.god` ("God Generals" / "Thần tướng"); `roomPack.okf` Vietnamese becomes "Nhất Tướng Thành Danh"; `roomPackLabel('god')` returns `roomPack.god`.
- Colors: `--style-single` teal, `--style-dual` purple.

- [ ] **Step 1: Write failing specs:** the badge renders the style's words and an icon (`person` for single, `group` for dual) and sets the same text as its accessible name; the legend always renders both entries; `roomPackLabel('god')` and `roomPackLabel('okf')` in English and Vietnamese.
- [ ] **Step 2: Run** the specs; expected FAIL.
- [ ] **Step 3: Implement** the two components (text plus icon plus color; colors only on the border and icon so contrast holds), the keys, the label case and the variables.
- [ ] **Step 4: Run** `npx jest projects/app/src/app --testPathPattern="mode-style|room-labels|labels"`, then `npm run i18n:status` (new Vietnamese shows as draft).
- [ ] **Step 5: Commit** `feat(app): mode style badge and legend`.

### Task 6: Offline Setup list, legend and add-ons

**Files:**
- Modify: `projects/app/src/app/deck-picker.ts`, `projects/app/src/app/setup/setup.ts` (`addOnChoices`, line ~154)
- Test: `projects/app/src/app/deck-picker.spec.ts`, `projects/app/src/app/setup/setup.spec.ts`, `setup.vi.spec.ts`

**Interfaces:**
- Consumes: `modeStyleOf`, `modeForDeck`, `MODE_REGISTRATIONS` (Task 1); the two components (Task 5).

- [ ] **Step 1: Write failing tests:** each deck radio shows its badge (Identity: Single General, Kingdom Wars: Dual General) and the legend appears under the group; with Identity chosen the add-on checkboxes are "OKF" and "God Generals"; with Kingdom Wars chosen neither shows; ticking `god` then switching to Kingdom Wars drops it from the request the screen builds (`addOnPackIds`); the Vietnamese screen shows "Nhất Tướng Thành Danh" and "Thần tướng".
- [ ] **Step 2: Run** the three specs; expected FAIL.
- [ ] **Step 3: Implement:** badge per option and legend in `DeckPicker` (style from `modeStyleOf(modeForDeck(id).id)`); in `Setup`, offer a pack as an add-on only when it is in `MODE_REGISTRATIONS[modeForDeck(deck).id].packIds`.
- [ ] **Step 4: Run** `npx jest projects/app/src/app/setup projects/app/src/app/deck-picker`; expected PASS.
- [ ] **Step 5: Commit** `feat(app): style badges and God Generals tick on the offline Setup`.

### Task 7: Online mode picker badge, legend and add-ons

**Files:**
- Modify: `projects/app/src/app/online/mode-picker.ts`; the lobby label in `room-labels.ts` only if a badge is wanted there (not required)
- Test: `projects/app/src/app/online/mode-picker.spec.ts`, `create-room-dialog.spec.ts`, `play-vs-bots-dialog.spec.ts`, `online.vi.spec.ts`

**Interfaces:**
- Consumes: `ModeOffer.style` (Task 4); the components (Task 5).

- [ ] **Step 1: Write failing tests:** each mode radio shows its badge from `offer.style`; the legend shows under the radios; with a dev offer for `god` the add-on checkbox "God Generals" shows under Identity and a switch to `guozhan` drops it (the existing tick-drop effect); a production-style offer without `god` shows no such checkbox; the Vietnamese picker shows the translated labels.
- [ ] **Step 2: Run** `npx jest projects/app/src/app/online`; expected FAIL.
- [ ] **Step 3: Implement** the badge inside each `mat-radio-button` and the legend after the group in `mode-picker.ts`.
- [ ] **Step 4: Run** `npx jest projects/app/src/app/online`; expected PASS.
- [ ] **Step 5: Commit** `feat(app): style badges and legend in the online mode picker`.

### Task 8: Verify, document and look

**Files:**
- Modify: `docs/architecture/content-and-extensibility.md` (a short "Mode style and opt-in add-on packs" note), `docs/superpowers/specs/2026-12-15-single-dual-general-setup-design.md` (Status line to Implemented)

- [ ] **Step 1: Run** `npm run verify`, `npx jest`, `npm run i18n:status`; expected: all pass, new Vietnamese listed as draft.
- [ ] **Step 2: Look in the dev app** (`npm start`, http://localhost:4200): the offline Setup and the online create-room dialog show both badges and the legend; ticking God Generals in Identity and starting a game with a few seeds gives only one seat a God General among its candidates; the Dual General choice shows no God tick. Report anything not looked at.
- [ ] **Step 3: Update the docs** as listed and commit `docs: Single General and Dual General setup`.
- [ ] **Step 4: Hand over** a summary with what was and was not verified; do not push or merge.
