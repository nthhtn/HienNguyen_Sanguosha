# Identity Mode, Stage 4: Online Rooms (Development Only) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A person can create, join and play an Identity room online in local development, and the production server and the production app both refuse it.

**Architecture:** A room carries `{ modeId, contentPackIds, rules }`. Two registries in `content` (modes and content packs) say what exists, which packs a mode accepts and whether each may run in production. The server validates every room setup against the registries, builds the engine context from the room's mode, and refuses a development-only setup when `NODE_ENV` is production. The app replaces the deck picker online with a mode picker and a pack choice, offers Identity only with `FEATURE_FLAGS.identity`, and `RemoteGameService` plays under the room's mode. Storage gets nullable columns, so a row without a mode is a Guozhan room and every stored game replays unchanged.

**Tech Stack:** TypeScript, Fastify, `ws`, Kysely on Postgres, TypeBox, Angular (standalone, Signals), Jest (`npx jest <path>`).

**Spec:** `docs/superpowers/specs/2026-12-02-identity-mode-design.md` (sections "Modes, content packs and variants", "Server and protocol", "App", "Stages"). Earlier plans: `docs/superpowers/plans/2026-12-02-identity-mode-stage-1-engine.md`, `...-stage-2-bots.md`, `...-stage-3-app.md`. Backend design: `docs/architecture/backend.md`.

**Stacking.**
- **Branch from** `claude/identity-mode-app` (Stage 3, equivalent to `claude/identity-mode-game-0664ad`, PR 111 open to `main`). This worktree is `claude/identity-mode-online-86b2a4`.
- **PR base** is the PR 111 branch while it is open; retarget up the stack as it merges. The agent never merges or pushes to `main`.

## Decisions made with the developer (2026-12-03)

- **One flag.** Online Identity reuses `FEATURE_FLAGS.identity` (it follows `DEV_FEATURES`). The server's `NODE_ENV` gate is the real protection; the app flag only hides the UI.
- **Legacy rows stay Guozhan.** A room or game with no `modeId` is Guozhan and its pack comes from `rules.deck`. Only `modeId: 'identity'` plays Identity. Guozhan accepts both packs.
- **Mode display.** The room list and the lobby summary show the mode and the pack. My Games gets no change.
- **No Identity-specific bot or reconnect code.** Bots, takeover and reconnection already run on each seat's redacted view; this stage proves it with tests.
- **Decided in this plan (no question needed).**
  - The Identity pack is registered development-only, like the Identity mode, so Guozhan with the Identity pack is also refused in production on the server. The online dialogs already disabled it, so no production behavior changes.
  - A mode with one accepted pack hides the pack choice.
  - Identity games write no seat results: Identity stays outside the profile stats (spec "Saved data").

## Global Constraints

- **Guozhan unchanged.** Every existing engine, content, bots, sim, protocol, server and app spec passes at every task's end. No stored Guozhan game or room changes: a row without a mode replays and lists as before.
- **Production gate in both places.** `NODE_ENV=production` makes the server refuse to create a room (HTTP, solo and `lobby.setRules`) and to start one whose mode or pack is development-only. The production app build leaves `FEATURE_FLAGS.identity` off and never lists Identity.
- **Hidden roles.** A seat's role never reaches another viewer: not in a `SeatView`, an event slice, the room snapshot, the room list or a bot's view. After the game ends every role is public (`FinalSeatView.role`).
- **Axes stay separate.** Mode, content pack and variant are three fields. The protocol names no mode or pack literal: the registries decide.
- **Persistence is additive.** New columns are nullable; the protocol mapping layer stays (`views/`, `persistence/mappers`).
- **Protocol.** `PROTOCOL_VERSION` moves from 3 to 4 (the room contract changes shape).
- **UI text style** (CLAUDE.md): Title Case for labels, sentence case for sentences; every new string in the English and Vietnamese catalogs, Vietnamese stays draft (`npm run i18n:status`).
- **Docs style.** Bullets, capitalized, per CLAUDE.md.
- **Agent rules.** Never merge or push to `main`. Database specs skip without Postgres (`npm run test:db` needs Postgres on port 5433).

## Review Focus

- **Production gate bypass:** Each way a setup reaches the server (`POST /api/rooms`, the solo-room route, `lobby.setRules`, `lobby.start` after a restore) refuses a development-only mode or pack in production and accepts it otherwise, with `mode_not_available`.
- **Old rows and replays:** A stored room or game with no `mode_id` and `rules.deck: 'identity'` still replays as Guozhan with matching hashes after restart.
- **Staged selection clock:** A human Lord who times out must not leave the other humans with no time; a Lord bot picks at once and the humans then get a full clock.
- **Role leaks online:** No `game.update`, `welcome`, `room.updated` or room-list payload holds another living seat's role during play; a takeover bot and a resync do not change that.
- **Seat limits per mode:** Switching a lobby from Guozhan to Identity (4 to `identityMaxSeats`) with a seat count or member count outside the range is refused or clamped, never stored invalid.
- **Stale or hostile clients:** An unknown `modeId`, an unknown or unaccepted pack, an empty `contentPackIds` and a leftover `deck` key are refused with a clear error, never stored.

---

## Batches

Tasks grouped by dependency, so each batch can run with its own strategy. Tasks inside a batch are numbered as below; "parallel" means disjoint files and no shared interface.

- **Batch A: Independent foundations (parallel).** Tasks 1, 3, 6, 7.
  - **Why:** They touch different projects and files (`content/modes`, `server/persistence`, `server/game/gameRunner.ts`, `engine/redact.ts`) and need nothing from each other.
  - **Gate:** `npx jest projects/content projects/engine projects/bots projects/sim projects/server` passes; Task 6's tests build the Identity context directly with `identityMode`.
- **Batch B: Contract and server wiring (sequential, one writer).** Tasks 2, 4, 5, in that order.
  - **Why:** Task 2 changes shared types, so other projects do not compile until Tasks 4 and 9 land; Task 4 needs Tasks 1 to 3; Task 5 needs Tasks 3 and 4. Both edit `roomService.ts`.
  - **Gate:** `npx jest projects/protocol projects/server` passes and the server compiles.
- **Batch C: Server proof (sequential).** Task 8.
  - **Needs:** Batches A and B. Runs in parallel with Batch D (server files only).
- **Batch D: App (mostly sequential).** Tasks 9, 10, 11, 12.
  - **Needs:** Task 2 (Batch B) only; it can start as soon as the protocol types exist.
  - **Order:** Task 9, then Task 10 (it uses Task 9's `roomModeLabel` and `roomPackLabel`, so they do not run in parallel), then Task 11 (needs both), then Task 12.
  - **Gate:** `npx jest projects/app` passes.
- **Batch E: Close (controller).** Tasks 13 and 14.
  - **Needs:** Everything above. Task 13 runs the full check; Task 14 is the browser check and is never given to an implementer.

---

## File Structure

- Create `projects/content/src/lib/modes/registry.ts` (+ spec): mode and pack registrations, `checkRoomSetup`, `seatLimitsFor`.
- Modify `projects/content/src/lib/modes/index.ts`, `projects/content/src/public-api.ts`.
- Modify `projects/protocol/src/rooms.ts`, `schemas/rooms.ts`, `schemas/game.ts`, `schemas/socket.ts`, `errors.ts`, `version.ts` (+ specs).
- Create `projects/server/src/persistence/migrations/0009_room_mode.ts`; modify `records.ts`, `repositories.ts`, `postgres/schema.ts`, `postgres/mappers.ts`, `postgres/postgresRepositories.ts`, `memory/memoryRepositories.ts`, `repositoryContract.ts`.
- Create `projects/server/src/rooms/setup.ts` (+ spec): `RoomSetup`, `roomSetupOf`, `validateSetup`, `rulesForSetup`.
- Modify `projects/server/src/rooms/roomService.ts`, `errors.ts`, `views/room.ts`, `game/engineGame.ts`, `game/gameRunner.ts`, `backfillSeatResults.ts`, `server.ts`, `http/errors.ts`, `http/roomRoutes.ts` (+ specs).
- Modify `projects/engine/src/lib/domain/redact.ts` (+ spec).
- Create `projects/server/src/rooms/identityRoom.spec.ts`.
- Modify `projects/app/src/app/online/rooms.service.ts`, `remote-game.service.ts`, `create-room-dialog.ts`, `play-vs-bots-dialog.ts`, `lobby-page.ts`, `rooms-page.ts`, `room-labels.ts`, `testing.ts`, `online-result.ts` (+ specs).
- Create `projects/app/src/app/online/mode-picker.ts` (+ spec).
- Modify `projects/app/src/app/i18n/messages.ts`, `en.ts`, `vi.ts` (+ catalog specs).
- Modify `docs/architecture/backend.md`, `frontend.md`, `projects/server/README.md`, `docs/deferrals.md`.

---

### Task 1: Mode and content pack registries

**Files:**
- Create: `projects/content/src/lib/modes/registry.ts`, `registry.spec.ts`
- Modify: `projects/content/src/lib/modes/index.ts`, `projects/content/src/public-api.ts`

**Interfaces:**
- Consumes: `guozhanMode`, `identityMode`, `guozhanMaxSeats`, `identityMaxSeats`, `DEFAULT_DECK_ID`.
- Produces:
  - `interface ContentPackRegistration { id: string; deckId: string; production: boolean }`
  - `interface ModeRegistration { id: string; mode: GameModeDefinition; packIds: readonly string[]; defaultPackId: string; production: boolean; minSeats: number; maxSeats(registry: ContentRegistry): number }`
  - `PACKS: Record<string, ContentPackRegistration>`: `kingdomWars` (deck `kingdomWars`, production true), `identity` (deck `identity`, production false).
  - `MODE_REGISTRATIONS: Record<string, ModeRegistration>`: `guozhan` (packs `['kingdomWars','identity']`, default `kingdomWars`, production true, min 2); `identity` (packs `['identity']`, default `identity`, production false, min 4).
  - `type SetupCheck = { ok: true } | { ok: false; reason: 'unknown_mode' | 'unknown_pack' | 'pack_not_accepted' | 'development_only' }`
  - `checkRoomSetup(setup: { modeId: string; contentPackIds: readonly string[] }, env: { production: boolean }): SetupCheck`: empty or duplicate pack ids are `unknown_pack`; checks the mode, then each pack, then acceptance, then the production gate (a development-only mode or any development-only pack).
  - `deckForPacks(packIds: readonly string[]): string` (the first pack's `deckId`; only one pack is supported now).
  - `seatLimitsFor(modeId: string, registry: ContentRegistry): { min: number; max: number }`.

- [ ] **Step 1: Write the failing tests:** `Guozhan with Kingdom Wars is allowed in production`; `Guozhan with the Identity pack is refused in production with development_only and allowed in development`; `Identity is refused in production and allowed in development`; `an unknown mode, an unknown pack and an empty pack list are refused with their reasons`; `Identity with the Kingdom Wars pack is pack_not_accepted`; `a pack id listed twice is refused`; `deckForPacks maps identity to the identity deck`; `seatLimitsFor gives 2 to guozhanMaxSeats for Guozhan and 4 to identityMaxSeats for Identity`; `modeById and MODE_REGISTRATIONS list the same ids` (stops the two lists drifting).
- [ ] **Step 2: Run** `npx jest projects/content/src/lib/modes`. Expected: FAIL.
- [ ] **Step 3: Implement** `registry.ts` as plain data plus the three functions; export from `public-api.ts`. `modeById` and `MODES` stay as they are.
- [ ] **Step 4: Run** `npx jest projects/content`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: mode and content pack registries with a production flag`.

### Task 2: The room contract in the protocol

**Files:**
- Modify: `projects/protocol/src/rooms.ts`, `schemas/rooms.ts`, `schemas/game.ts`, `schemas/socket.ts`, `errors.ts`, `version.ts` (+ `schemas/rooms.spec.ts` and the other protocol specs that build rooms)

**Interfaces:**
- Produces:
  - `DECK_IDS` and `DeckIdSchema` are removed from `protocol`. The `content` list stays.
  - `ModeIdSchema = Type.String({ minLength: 1, maxLength: 40, pattern: '^[a-zA-Z][a-zA-Z0-9-]*$' })`; `ContentPackIdsSchema = Type.Array(<same pattern string>, { minItems: 1, maxItems: 8 })`.
  - `RoomRulesSchema = Type.Object({ firstRevealDraw: Type.Optional(Type.Boolean()) }, { additionalProperties: false })` (no `deck`).
  - `CreateRoomBody`, `SoloRoomBody` and the `lobby.setRules` message gain `modeId?: string` and `contentPackIds?: string[]` (absent: Guozhan with its default pack).
  - `RoomSnapshot` gains `modeId: string` and `contentPackIds: string[]`; `rules` is the engine rules without `deck`. `RoomListItem` gains `modeId: string` and `contentPackIds: string[]`.
  - `interface ModeOffer { id: string; packs: { id: string; developmentOnly: boolean }[]; defaultPackId: string; developmentOnly: boolean; seatLimits: SeatLimits }` and `RoomList.modes: ModeOffer[]` (what this server will host; `RoomList.seatLimits` stays as the Guozhan limits).
  - Error codes `unknown_mode`, `invalid_content_pack`, `mode_not_available` with messages ("That game mode isn't available", "That content pack doesn't fit this mode", "This game mode isn't available on this server").
  - `PROTOCOL_VERSION = 4`.

- [ ] **Step 1: Write the failing tests:** `a create body with modeId and contentPackIds validates`; `a body with no modeId validates (Guozhan default)`; `a rules object with a deck key is refused`; `an empty contentPackIds or a pack id with spaces is refused`; `the setRules message accepts modeId and contentPackIds`; `PROTOCOL_VERSION is 4`.
- [ ] **Step 2: Run** `npx jest projects/protocol`. Expected: FAIL.
- [ ] **Step 3: Implement** the schema and type changes; fix compile errors in specs that built `rules: { deck }` (`npx tsc -p projects/protocol/tsconfig.lib.json --noEmit`).
- [ ] **Step 4: Run** `npx jest projects/protocol`. Expected: PASS (other projects fail to compile until Tasks 4 and 9; that is expected here).
- [ ] **Step 5: Commit** `feat: room contract with modeId and contentPackIds`.

### Task 3: Persist the mode and packs

**Files:**
- Create: `projects/server/src/persistence/migrations/0009_room_mode.ts`
- Modify: `records.ts`, `repositories.ts`, `postgres/schema.ts`, `postgres/mappers.ts`, `postgres/postgresRepositories.ts`, `memory/memoryRepositories.ts`, `repositoryContract.ts`

**Interfaces:**
- Produces:
  - Migration `0009_room_mode`: `rooms.mode_id text null`, `rooms.content_pack_ids jsonb null`, `games.mode_id text null`, `games.content_pack_ids jsonb null`. No backfill.
  - `RoomRecord` and `GameRecord` gain `modeId: string | null` and `contentPackIds: string[] | null` (null: a Guozhan row from before this stage).
  - `rooms.create({ ..., modeId, contentPackIds })`, `RoomChanges` adds `modeId` and `contentPackIds`, `games.create({ ..., modeId, contentPackIds })`, in both stores.

- [ ] **Step 1: Write the failing tests** in `repositoryContract.ts` (runs against both stores): `a room stores its mode and packs and reads them back`; `a room created without a mode reads back null and null`; `updating a room changes its mode and packs`; `a game keeps the mode and packs it started with`.
- [ ] **Step 2: Run** `npx jest projects/server/src/persistence` (memory store) and `npm run test:db`. Expected: FAIL.
- [ ] **Step 3: Implement** the migration (follow `0005_bot_names.ts` for the style), records, mappers (`jsonb` read through the existing parse helper), both stores.
- [ ] **Step 4: Run** the same commands. Expected: PASS (Postgres suites skip with no database; run `npm run test:db` for real if Postgres on 5433 is up, and say which ran).
- [ ] **Step 5: Commit** `feat: store the room's mode and content packs`.

### Task 4: The server validates setups and gates development-only modes

**Files:**
- Create: `projects/server/src/rooms/setup.ts`, `setup.spec.ts`
- Modify: `rooms/roomService.ts`, `rooms/errors.ts`, `views/room.ts`, `http/errors.ts`, `http/roomRoutes.ts`, `server.ts`, `projects/server/src/config.ts` only if `production` is not already on `Config` (it is) (+ `roomService.spec.ts`, `soloRooms.spec.ts`, `http/roomRoutes.spec.ts`, `views` specs)

**Interfaces:**
- Consumes: `checkRoomSetup`, `deckForPacks`, `seatLimitsFor`, `MODE_REGISTRATIONS`, `PACKS` (Task 1); the Task 2 contract; the Task 3 columns.
- Produces:
  - `interface RoomSetup { modeId: string; contentPackIds: string[] }`.
  - `roomSetupOf(record: Pick<RoomRecord, 'modeId' | 'contentPackIds' | 'rules'>): RoomSetup`: a null mode is `guozhan`; null packs are `[deckIdOf(rules.deck)]` (so a legacy `deck: 'identity'` is Guozhan with the Identity pack).
  - `validateSetup(input: { modeId?: string; contentPackIds?: string[] }, production: boolean): RoomSetup` throws `RoomError('unknown_mode' | 'invalid_content_pack' | 'mode_not_available')`; absent fields default to Guozhan and its default pack.
  - `rulesForSetup(setup: RoomSetup, rules: GameRules, seatCount: number, registry: ContentRegistry): GameRules`: today's `rulesFrom` (First Reveal from 5 seats, Guozhan only) plus `deck` from `deckForPacks`, omitted for the default Kingdom Wars pack as today; Identity rules never set `firstRevealDraw`.
  - `RoomServiceDeps.production: boolean` (from `config.production`); `RoomService` validates in `create`, `createSolo` and `setRules`, re-checks in `start` (a room restored in production with a development-only setup is refused with `mode_not_available`), and `requireSeatCount(seatCount, members, modeId)` uses `seatLimitsFor`.
  - `toRoomSnapshot` and `toRoomListItem` carry `modeId`, `contentPackIds` and rules without `deck`; `listRooms` returns `modes: ModeOffer[]` filtered by production (a development-only mode or pack is left out in production; in development it is listed with `developmentOnly: true`).
  - HTTP status: `unknown_mode` 400, `invalid_content_pack` 400, `mode_not_available` 403.

- [ ] **Step 1: Write the failing tests:**
  - `setup.spec.ts`: `a legacy row (no mode, deck identity) reads as guozhan with the identity pack`; `a row with no deck reads as guozhan with kingdomWars`; `validateSetup defaults to Guozhan and Kingdom Wars`; `validateSetup refuses an unknown mode, an unaccepted pack and, in production, Identity`; `rulesForSetup sets deck identity for the Identity mode and leaves firstRevealDraw off at 8 seats`; `rulesForSetup keeps First Reveal from 5 seats for Guozhan`.
  - `roomService.spec.ts` / `soloRooms.spec.ts`: `creating an Identity room works when not in production`; `creating an Identity room in production fails with mode_not_available and stores nothing`; `a solo Identity room in production is refused`; `setRules to Identity in production is refused and the room keeps its setup`; `setRules to Identity checks the seat count against 4..max`; `start refuses a development-only room in production`; `an Identity room is listed with its mode and packs`; `a production listing leaves Identity and the Identity pack out of modes`; `a legacy room stored with deck identity still lists and starts as Guozhan`.
  - `roomRoutes.spec.ts`: `POST /api/rooms with modeId identity answers 403 mode_not_available when production is set and 201 otherwise`; `an unknown modeId answers 400 unknown_mode`; `a leftover rules.deck answers 400`.
- [ ] **Step 2: Run** `npx jest projects/server/src/rooms projects/server/src/http`. Expected: FAIL.
- [ ] **Step 3: Implement** `setup.ts` and wire it in. Replace `rulesFrom` by `rulesForSetup`. Pass `production` from `server.ts`; tests default it to false.
- [ ] **Step 4: Run** `npx jest projects/server`. Expected: PASS except specs that need Task 5 (the engine context still being Guozhan); do not start an Identity game yet.
- [ ] **Step 5: Commit** `feat: server validates room setups and gates development-only modes`.

### Task 5: Each game runs under its room's mode

**Files:**
- Modify: `projects/server/src/game/engineGame.ts`, `rooms/roomService.ts`, `backfillSeatResults.ts`, `server.ts` (+ `engineGame.spec.ts`, `roomGames.spec.ts`, `restore.spec.ts`, `profile/backfill.spec.ts`)

**Interfaces:**
- Consumes: `modeById`, `roomSetupOf`.
- Produces:
  - `engineContext(registry: ContentRegistry, modeId: string = 'guozhan'): EngineContext` (the mode comes from `modeById`; `guozhanMode` is no longer hard-coded).
  - `RoomService.ctxFor(modeId: string): EngineContext` (cached per mode); start, restore (`replay`) and `GameRunner` use the room's or game's mode (`game.modeId ?? 'guozhan'`).
  - A game stores `modeId` and `contentPackIds` when it starts (Task 3 columns).
  - `closeGame` writes no seat results when the game's mode is not `guozhan`. `backfillSeatResults` skips non-Guozhan games and replays each Guozhan game with its own context.

- [ ] **Step 1: Write the failing tests:** `engineContext builds Identity seats with roles for modeId identity`; `an Identity room starts, deals roles and replays to the same hashes after a restart`; `a game stored with no mode and deck identity replays as Guozhan with matching hashes`; `a finished Identity game writes no seat results and a finished Guozhan game still does`; `backfill skips an Identity game and fills a Guozhan one`.
- [ ] **Step 2: Run** `npx jest projects/server/src/game projects/server/src/rooms projects/server/src/profile`. Expected: FAIL.
- [ ] **Step 3: Implement** the per-room context; keep `engineContext(registry)` working for existing callers by the default mode.
- [ ] **Step 4: Run** `npx jest projects/server`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: run each online game under its room's mode`.

### Task 6: Lord-first selection in the game runner

**Files:**
- Modify: `projects/server/src/game/gameRunner.ts`, `gameRunner.spec.ts`

**Interfaces:**
- Consumes: `GeneralSelectionState.firstSeatId` (engine), `SELECTION_KEY`, `switchClock`, `expireClock`.
- Produces: the selection decision key is `selection:first` while `generalSelection.firstSeatId` is set and `selection:all` after; `selectionExpired` resets when the key changes, so the second stage gets a full clock. A bot Lord picks at once (no move delay); after it, the humans' clock starts at the full 300 s.

- [ ] **Step 1: Write the failing tests** (an Identity game through `GameRunner` with `ManualScheduler`): `a human Lord who times out is defaulted and the other humans still get a full selection clock`; `a bot Lord picks at once and the humans then see a full 300 s clock`; `only the Lord may submit while the Lord is choosing and a Rebel's choice is refused as not offered`; `the start hold begins after the last pick, as in Guozhan`; `a Guozhan selection behaves as before` (existing specs).
- [ ] **Step 2: Run** `npx jest projects/server/src/game/gameRunner.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the key and the reset in `rescheduleSelection` / `timeout`; read `switchClock` first to confirm a new key starts a fresh budget, and fix it there if not.
- [ ] **Step 4: Run** `npx jest projects/server`. Expected: PASS.
- [ ] **Step 5: Commit** `fix: give each selection stage its own clock`.

### Task 7: Mask a hidden pick's skills during selection

**Files:**
- Modify: `projects/engine/src/lib/domain/redact.ts`, `redact.spec.ts`

**Interfaces:**
- Consumes: `maskUnrevealedPick`, `hiddenSkillsFor`, `allRevealed`.
- Produces: `hiddenSkillsFor` treats a seat masked by `maskUnrevealedPick` (a one-General pick still hidden from this viewer) as hidden, so its skill ids read `hidden` in the log, a pending window and the queue until selection ends. No change when nothing is masked or in Guozhan.

- [ ] **Step 1: Write the failing tests:** `a skill id of another seat's masked pick is hidden in a pending window during selection`; `...is hidden in events passed to redactEventsForSeat`; `the viewer's own pick's skills and the Lord's skills are not hidden`; `after selection ends nothing is hidden`; `a Guozhan state is unchanged`.
- [ ] **Step 2: Run** `npx jest projects/engine/src/lib/domain/redact.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** by extending the `anyHidden` test and the hidden-skill source in `hiddenSkillsFor` to include masked-pick seats.
- [ ] **Step 4: Run** `npx jest projects/engine projects/bots projects/sim`. Expected: PASS (fix a leak checker only if it flags the new mask).
- [ ] **Step 5: Commit** `fix: hide skill ids of a masked pick during selection`.

### Task 8: An Identity room end to end on the server

**Files:**
- Create: `projects/server/src/rooms/identityRoom.spec.ts`
- Modify: server code only if a test shows a gap (most likely a view that reads another seat's role)

**Interfaces:**
- Consumes: Tasks 4 to 7; `ManualScheduler`, `FakeConnection`, `socket/testClient.ts`.

- [ ] **Step 1: Write the failing tests** (memory store, `ManualScheduler`, `pacePlayback: false`, `startHoldMs: 0`):
  - `a solo Identity room with bots plays to a result with winningSide and every seat's role in LastGame.finalSeats`;
  - `every seat's game.update and welcome never contain another living seat's role during play` (scan the JSON of each message for the roles of other living, unrevealed seats);
  - `a dead seat's role and the Lord's appear in every view, and all roles appear after the result`;
  - `the room snapshot and the room list never carry a role`;
  - `a takeover bot plays an away human's Identity seat and no view leaks a role`;
  - `a game.resync mid-game answers with a log that holds no hidden role`;
  - `a restart mid-game restores the Identity game with matching hashes`;
  - `no skill id of another seat's pick appears in any update during selection` (settles the `hiddenSkillsFor` deferral).
- [ ] **Step 2: Run** `npx jest projects/server/src/rooms/identityRoom.spec.ts`. Expected: FAIL for any gap.
- [ ] **Step 3: Fix** whatever the tests show.
- [ ] **Step 4: Run** `npx jest projects/server projects/sim`. Expected: PASS.
- [ ] **Step 5: Commit** `test: Identity rooms play, restore and keep roles private`.

### Task 9: The app speaks the new contract

**Files:**
- Modify: `projects/app/src/app/online/rooms.service.ts`, `remote-game.service.ts`, `testing.ts`, `room-labels.ts`, `game.service.ts` only if it reads the removed `deck` rule (+ specs, message keys)

**Interfaces:**
- Consumes: Task 2 types; `modeById`.
- Produces:
  - `RoomsService.modes: Signal<ModeOffer[]>` (from the last `GET /api/rooms`); `create` and the solo call take `{ seatCount, modeId, contentPackIds, rules, displayName }`.
  - `RemoteGameService` builds its context from the room: `ctx` becomes `computed` on `modeById(room.modeId)` (Guozhan before a room arrives), so previews and effect checks run under the room's mode.
  - `roomModeLabel(modeId: string, tr: Translator): string` and `roomPackLabel(packId: string, tr: Translator): string` in `room-labels.ts`; unknown ids fall back to a title-cased label, never the raw id.
  - Message keys (English / Vietnamese draft): `roomMode.label` Mode / Chế độ, `roomMode.guozhan` Guozhan / Quốc chiến, `roomMode.identity` Identity / the wording of `setup.deck.identity`, `roomPack.label` Content Pack / Bộ nội dung, `roomPack.kingdomWars` Kingdom Wars / the wording of `setup.deck.kingdomWars`, `roomPack.identity` Identity / as above, and one error message each for `unknown_mode`, `invalid_content_pack`, `mode_not_available`.

- [ ] **Step 1: Write the failing tests:** `RoomsService keeps the server's mode offers`; `the remote game plays under the room's mode (an Identity room's context is the Identity mode)`; `before a room arrives the context is Guozhan`; `roomModeLabel and roomPackLabel give English and Vietnamese names and no raw id for an unknown one`; the catalog completeness specs for the new keys.
- [ ] **Step 2: Run** `npx jest projects/app/src/app/online/rooms.service.spec.ts projects/app/src/app/online/remote-game.service.spec.ts projects/app/src/app/online/room-labels.spec.ts projects/app/src/app/i18n`. Expected: FAIL.
- [ ] **Step 3: Implement** the pieces and add the keys; update `testing.ts` fixtures to the new `RoomSnapshot` shape.
- [ ] **Step 4: Run** the same command and `npm run i18n:status`. Expected: PASS; new Vietnamese shows as draft.
- [ ] **Step 5: Commit** `feat: the app plays under the room's mode`.

### Task 10: The mode picker

**Files:**
- Create: `projects/app/src/app/online/mode-picker.ts`, `mode-picker.spec.ts`

**Interfaces:**
- Consumes: `ModeOffer`, `FEATURE_FLAGS.identity`, `roomModeLabel`, `roomPackLabel`.
- Produces: `<app-mode-picker [offers]="..." [(modeId)]="..." [(packId)]="..." [disabled]="...">`:
  - It lists the offered modes as radios; a development-only mode or pack appears only when `FEATURE_FLAGS.identity` is true (an offer the server leaves out never appears).
  - Under the mode, the packs the mode accepts (and the flag allows) as radios; hidden when only one is left.
  - Choosing a mode sets `packId` to that mode's `defaultPackId`; `seatLimitsOf(modeId)` is exposed for the dialogs.

- [ ] **Step 1: Write the failing tests:** `lists Guozhan and, with the flag on, Identity`; `with the flag off Identity and the Identity pack are not rendered`; `a server offer without Identity never shows it, flag on`; `choosing Identity hides the pack choice and sets its pack`; `choosing Guozhan shows Kingdom Wars (and the Identity pack with the flag) and resets the pack to Kingdom Wars`; `a disabled picker disables every radio`.
- [ ] **Step 2: Run** `npx jest projects/app/src/app/online/mode-picker.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** with Material radios like `DeckPicker` (which stays for the local Setup).
- [ ] **Step 4: Run** `npx jest projects/app`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: mode picker with a pack choice`.

### Task 11: Create Room, Play vs Bots, lobby and room list

**Files:**
- Modify: `online/create-room-dialog.ts`, `play-vs-bots-dialog.ts`, `lobby-page.ts`, `rooms-page.ts` (+ their specs)

**Interfaces:**
- Consumes: Task 9 (`RoomsService.modes`, labels), Task 10 (`ModePicker`).
- Produces:
  - The three dialogs and the lobby replace `<app-deck-picker>` with `<app-mode-picker>`; the seat range follows `seatLimitsOf(modeId)` and switching mode clamps the seat count; for Identity the "Generals dealt" hint and the First Reveal row are hidden; the request sends `modeId`, `contentPackIds: [packId]` and `rules` with no `deck` (no mode fields when Guozhan with the default pack, so the Guozhan request is as today).
  - The lobby shows the mode and the pack in its summary (replaces `lobby.deckSummary`); the host's change goes through `lobby.setRules` with the mode fields.
  - The room list row shows the mode name and the pack.

- [ ] **Step 1: Write the failing tests:** per dialog `sends no mode fields for Guozhan with Kingdom Wars, beside First Reveal Bonus from 5 seats` (replaces the "Identity disabled for now" cases and keeps their Guozhan assertions); `with the flag on, Identity sends modeId identity and contentPackIds ["identity"] and no firstRevealDraw`; `choosing Identity clamps the seat count into 4..max and choosing Guozhan restores 2..max`; `the Guozhan-only rows are hidden for Identity`; `with the flag off Identity is not offered`; lobby `the host switches the mode and the lobby sends setRules with the new mode and a clamped seat count`; `a non-host sees the mode and pack, no picker`; `the room list shows the mode and pack of each room`; Vietnamese specs (`lobby.vi.spec.ts`, `online.vi.spec.ts`) show the Vietnamese names.
- [ ] **Step 2: Run** `npx jest projects/app/src/app/online`. Expected: FAIL.
- [ ] **Step 3: Implement** the replacements; keep every Guozhan path identical.
- [ ] **Step 4: Run** `npx jest projects/app`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: choose the mode and pack in online rooms`.

### Task 12: The online board and result page for Identity

**Files:**
- Test: `projects/app/src/app/online/online-game.identity.spec.ts` (new); modify `online-game.ts`, `online-result.ts`, `online/testing.ts` only if a test shows a gap (most likely a place reading the Guozhan `kingdom` or a missing `role`)

**Interfaces:**
- Consumes: `RemoteGameService`, `isIdentityState`, `victoryColumns`, `LastGame.finalSeats` with `role`.

- [ ] **Step 1: Write the failing tests** (render with `RemoteGameService` fed by `FakeSocket` updates built from a real Identity `SeatView`): `the online board shows your own role badge and the Lord's, and no other living seat's role in the DOM`; `a non-Lord human sees the waiting line naming the Lord while the Lord chooses`; `a Lord human chooses one General and the board then shows the pick`; `a dead seat shows its role badge`; `the online result page lists every role in three columns with the winning side marked`; `the online result page for a Guozhan game is unchanged`; `a lobby after an Identity game shows the result and the room's mode`.
- [ ] **Step 2: Run** `npx jest projects/app/src/app/online/online-game.identity.spec.ts`. Expected: FAIL for any gap.
- [ ] **Step 3: Fix** whatever the tests show.
- [ ] **Step 4: Run** `npx jest projects/app`. Expected: PASS.
- [ ] **Step 5: Commit** `test: the online board and result page for Identity`.

### Task 13: Production gate end to end, docs, deferrals and the full check

**Files:**
- Test: `projects/server/src/http/roomRoutes.spec.ts` (production build of the app), `projects/app/src/app/feature-flags.spec.ts`
- Modify: `docs/architecture/backend.md`, `docs/architecture/frontend.md`, `projects/server/README.md`, `docs/deferrals.md`

- [ ] **Step 1: Write the failing tests:** `buildApp with production true refuses an Identity room, a solo Identity room and a setRules to Identity, and lists no Identity offer`; `featureFlagsFor(false).identity is false so the mode picker offers only Guozhan` (a component test on `ModePicker` with the default production flags).
- [ ] **Step 2: Run** `npx jest projects/server/src/http projects/app/src/app/feature-flags.spec.ts`. Expected: FAIL only if a gap exists; fix it.
- [ ] **Step 3: Docs.** In `backend.md` describe the room contract, the registries and their production flag, the gate (where it runs and the error), per-game mode, the nullable columns and the legacy rule, the staged selection clock, and "no seat results for Identity". In `frontend.md` describe the mode picker, `RoomsService.modes`, `RemoteGameService`'s mode and the dev flag. In the server README mention the gate under `NODE_ENV`.
- [ ] **Step 4: Deferrals.** Settle and remove: "`deck: 'identity'` means two things", "Identity has no room or server support yet", "Identity skill ids are not masked during selection". Update "The Identity deck (`identity`) in Game Setup" (online dialogs now offer Identity in development; production stays off) and the "Identity bots re-read the whole log" entry (record whether a server game showed a slowdown). Add: Identity seat results and profile stats; the "needs a larger screen" notice online; the pack choice is hidden for a single-pack mode.
- [ ] **Step 5: Verify** `npm run verify`, `npx jest` and `npm run test:db` (Postgres on 5433; say if it could not run). Expected: PASS with no Guozhan spec changed except where Task 11 replaced the "Identity disabled" cases.
- [ ] **Step 6: Commit** `docs: Identity online rooms, development only`.

### Task 14: Look at it in a browser (controller step)

Not given to an implementer. The controller runs the server and the app in development and checks, with screenshots, then records the outcome.

- [ ] **Step 1: Start** Postgres on 5433, the server and `npm start`; sign in as a registered user and open Rooms.
- [ ] **Step 2: Check** Create Room offers Identity (and Guozhan), a 5-seat Identity room with bots starts, the Lord chooses first, a second signed-in browser (or Play vs Bots) shows the waiting line and only its own role, the game plays to the result page with every role, and the lobby afterwards shows the mode. Reload mid-game and check the game resumes.
- [ ] **Step 3: Check production** Start the server with `NODE_ENV=production` (needs `DATABASE_URL` and an https `PUBLIC_ORIGIN`; use the production build of the app): Identity is not offered and a hand-made `POST /api/rooms` with `modeId: "identity"` answers 403.
- [ ] **Step 4: Record** anything wrong as a fix list for one fix subagent, and update the deferrals only for what was actually seen.

---

## Self-review

- **Spec coverage.** Room contract replacing `DECK_IDS`, mapping layer kept: Tasks 2, 3, 4. Registries with a production flag: Task 1. Server gate and mode from the room: Tasks 4, 5. Mode picker with a pack choice in create-room, lobby and play-vs-bots, dev flag: Tasks 10, 11. `RemoteGameService` under the room's mode: Task 9. Online result page and `FinalSeatView.role`: Task 12. Deferrals: `deck: 'identity'` (Tasks 1, 4, 13), role badge untested online (Task 12), `hiddenSkillsFor` (Tasks 7, 8), server views and `role` (Task 8). The Stage 3 parked items about staged selection online: Task 6. Variants: the contract has `rules` for them; no variant is built (spec "Out of scope now").
- **Step scan.** Each task names the signatures and tests; bodies are left to the implementer except where an algorithm is pinned (the legacy mapping, the clock key).
- **Type consistency.** `RoomSetup`, `ModeOffer`, `ModeRegistration`, `PACKS`, `checkRoomSetup`, `seatLimitsFor`, `deckForPacks`, `engineContext(registry, modeId)` and `RoomsService.modes` are used with the same names in every later task.
- **Review Focus.** Gate bypass: Tasks 4 and 13. Old rows: Tasks 4 and 5. Staged clock: Task 6. Leaks: Task 8. Seat limits: Tasks 4 and 11. Stale clients: Tasks 2 and 4.
- **Proportion.** About the size of the Stage 3 plan; no code bodies beyond signatures and test names.
- **Risks.**
  - `PROTOCOL_VERSION` 4 makes open tabs reload once after the deploy; the stage ships only to development, but the bump goes live with it, so a deploy to production still asks old tabs to reload.
  - The migration is additive, but run it against a copy of a production-shaped database before the PR (`npm run test:db` covers an empty one).
  - Task 3 and Task 4 are the widest: if either grows past review size, split the Postgres mapping from the memory store.
