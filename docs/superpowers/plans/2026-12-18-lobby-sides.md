# Lobby Sides Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Online Landlord players choose their side in a two-column lobby, replacing the room's Host/Random Landlord setting.

**Architecture:**
- **Content:** A mode registration may declare `sides` (a list of sides with counts, plus a function that turns seats by side into game rules). Pure helpers sit beside it.
- **Server:** Every room member carries a persisted side. New `lobby.setSide` and `lobby.shuffleSides` commands. Start is gated on balanced sides, and the sides are mapped to the drawn seats.
- **App:** The lobby renders one column per side.

**Tech Stack:** TypeScript, Angular (signals, standalone), Node/Fastify server with Kysely/Postgres and an in-memory repository, TypeBox protocol schemas, Jest.

**Spec:** `docs/superpowers/specs/2026-12-18-lobby-sides-design.md`

## Global Constraints

- **Layering:**
  - Side rules (arrival, balance, shuffle order) live in content and server, never in Angular components.
  - The UI asks the snapshot and the content helpers.
- **No central conditionals:**
  - Code outside the content mode files never tests `modeId === 'landlord'` for side behaviour.
  - Everything goes through `MODE_REGISTRATIONS[modeId].sides`.
- **Arrival rule:** A new member goes to the first side, in the mode's order, with fewer members than its count. When every side is full or over, the last side.
- **Moves:** Each person moves only themselves. The host also moves bots. In a solo room (`visibility: 'solo'`) the one human counts as the host.
- **Shuffle:** Put the members in a random order, then assign each by the arrival rule in that order.
- **Start:** Needs `members.length === seatCount` (`not_full`), then every side at exactly its count (`sides_unbalanced`).
- **After a game:** Sides are kept.
- **Offline Setup:** Unchanged. It keeps its You/Random field and passes `landlordSeatId` itself.
- **UI text:**
  - English Title Case labels: "Landlord", "Peasants", "Shuffle Sides", "Move to Landlord", "Move to Peasants".
  - Sentence-case hint: "The Landlord side needs 1 player and the Peasants 2".
  - Vietnamese is draft and sentence case: "Địa chủ", "Nông dân", "Xáo phe", "Chuyển sang Địa chủ", "Chuyển sang Nông dân".
- **Docs:** Docs follow the CLAUDE.md Documentation style.
- **Commits:** Every commit ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never push.

## Review Focus

1. **A guest tries to move a bot or another human:** Refused with `not_host`, and nothing changes. Pinned in Task 3.
2. **The Landlord-column member leaves:** Start becomes disabled. The next joiner or added bot lands in Landlord. Pinned in Task 3.
3. **Mode switches with 3 members present:**
   - Identity → Landlord deals them 1 Landlord and 2 Peasants in join order.
   - Landlord → Identity clears every side.
   - Pinned in Task 3.
4. **A solo Landlord room:**
   - It is not started on creation.
   - The human moves a bot to Landlord and themselves to Peasant, then starts.
   - The game's `landlordSeatId` is that bot's drawn seat.
   - Pinned in Task 3.
5. **Persistence across a server restart:** A member's side is reloaded with the room (from Postgres and from memory). Pinned in Task 2.

---

### Task 1: Content: Mode sides and their helpers

**Files:**
- Create: `projects/content/src/lib/modes/sides.ts`, `projects/content/src/lib/modes/sides.spec.ts`
- Modify: `projects/content/src/lib/modes/registry.ts` (`ModeRegistration`, the `landlord` entry), `projects/content/src/lib/modes/registry.spec.ts`, `projects/content/src/lib/modes/index.ts`, `projects/content/src/public-api.ts`

**Interfaces:**
- **Produces** (exported from `content`):
  - `interface ModeSide { id: string; count: number }`
  - `interface ModeSides { list: readonly ModeSide[]; rules(seatsBySide: Readonly<Record<string, readonly string[]>>): Partial<GameRules> }`
  - `ModeRegistration.sides?: ModeSides`
  - `sidesOf(modeId: string): ModeSides | undefined`: The registration's sides. Undefined for an unknown mode or a mode without sides.
  - `arrivalSide(list: readonly ModeSide[], current: readonly (string | null)[]): string`
  - `dealSides(list: readonly ModeSide[], memberCount: number): string[]`: The arrival rule applied to `memberCount` members one after another.
  - `sidesBalanced(list: readonly ModeSide[], sides: readonly (string | null)[]): boolean`: Every side has exactly its count, and nobody is unsided.

- [ ] **Step 1: Write the failing tests** in `sides.spec.ts`, with `const LANDLORD = [{ id: 'landlord', count: 1 }, { id: 'peasant', count: 2 }]`:
  - `arrivalSide(LANDLORD, [])` is `'landlord'`.
  - `arrivalSide(LANDLORD, ['landlord'])` is `'peasant'`.
  - `arrivalSide(LANDLORD, ['peasant', 'peasant'])` is `'landlord'`.
  - `arrivalSide(LANDLORD, ['landlord', 'landlord', 'peasant', 'peasant'])` is `'peasant'` (all full or over, so the last side).
  - `dealSides(LANDLORD, 3)` equals `['landlord', 'peasant', 'peasant']`.
  - `sidesBalanced(LANDLORD, ['peasant', 'landlord', 'peasant'])` is true.
  - `sidesBalanced(LANDLORD, ['landlord', 'landlord', 'peasant'])` is false.
  - `sidesBalanced(LANDLORD, ['landlord', 'peasant', null])` is false.
- [ ] **Step 2: Add the tests** to `registry.spec.ts`:
  - `sidesOf('landlord')!.list` equals `LANDLORD`.
  - `sidesOf('landlord')!.rules({ landlord: ['seat-2'], peasant: ['seat-0', 'seat-1'] })` equals `{ landlordSeatId: 'seat-2' }`.
  - `sidesOf('identity')` and `sidesOf('guozhan')` are undefined.
  - For every registration with `sides`, the counts sum to `minSeats`, and `minSeats` equals `maxSeats(registry)`.
- [ ] **Step 3: Run the tests to see them fail.** Run `npx jest --selectProjects content -- sides.spec registry.spec`. Expected: FAIL (module not found).
- [ ] **Step 4: Implement.**
  - Write the helpers in `sides.ts`.
  - Add `sides` to `ModeRegistration` and to the `landlord` entry in `registry.ts`. Its `rules` returns `{ landlordSeatId: seatsBySide['landlord'][0] }`, and its list comes from constants in `landlordRules.ts`.
  - Add `sidesOf` in `registry.ts`.
  - Export everything through `modes/index.ts` and `public-api.ts`.
- [ ] **Step 5: Run the tests to see them pass.** Run the same command. Expected: PASS.
- [ ] **Step 6: Commit** `feat(content): modes declare their lobby sides`.

### Task 2: Protocol and persistence: A member's side

**Files:**
- Create: `projects/server/src/persistence/migrations/0010_room_player_side.ts`
- Modify:
  - `projects/server/src/persistence/migrate.ts`
  - `postgres/schema.ts`, `postgres/postgresRepositories.ts`, `postgres/mappers.ts`
  - `memory/memoryRepositories.ts`
  - `records.ts`, `repositories.ts`, `repositoryContract.ts`
  - `projects/server/src/rooms/room.ts` (`RoomMember`, `memberFrom`)
  - `projects/server/src/views/room.ts`
  - `projects/protocol/src/rooms.ts` (`RoomMemberView`), `projects/protocol/src/errors.ts`, `projects/protocol/src/schemas/socket.ts`, `projects/protocol/src/socket.ts`
  - `projects/server/src/rooms/errors.ts`
- Test: `repositoryContract.ts` (runs against both repositories), `projects/protocol/src/schemas/socket.spec.ts` (or the existing schema spec), `projects/server/src/views/room.spec.ts` if present, otherwise the closest snapshot spec.

**Interfaces:**
- **Produces:**
  - `RoomPlayerRecord.side: string | null`
  - `addPlayer(input: { …existing; side?: string | null })`
  - `RoomRepository.setSide(playerId: string, side: string | null): Promise<void>`
  - `RoomMember.side: string | null`
  - `RoomMemberView.side: string | null`
  - Error codes `'invalid_side' | 'sides_unbalanced'`
  - Socket commands `{ type: 'lobby.setSide'; playerId: string; side: string }` (`SetSideSchema`) and `{ type: 'lobby.shuffleSides' }` (`ShuffleSidesSchema`), both added to the `ClientMessageSchema` union and the `RoomCommand` type.

- [ ] **Step 1: Write the failing contract test** in `repositoryContract.ts`:
  - `addPlayer({ …, side: 'landlord' })` returns `side: 'landlord'`.
  - After `setSide(id, 'peasant')`, re-loading the room's current players gives `side: 'peasant'`.
  - `setSide(id, null)` reads back null.
  - A player added without `side` reads back null.
- [ ] **Step 2: Write the failing schema tests:**
  - `lobby.setSide` with `playerId` and `side` validates; without `side`, or with an extra key, it is rejected.
  - `lobby.shuffleSides` validates.
- [ ] **Step 3: Run the tests to see them fail.** Run `npx jest --selectProjects server -- repositoryContract memoryRepositories` and `npx jest --selectProjects protocol`. Expected: FAIL.
- [ ] **Step 4: Implement.**
  - Migration 0010 is `ALTER TABLE room_players ADD COLUMN side text` (DOWN drops it), registered in `migrate.ts` as `'0010_room_player_side'`.
  - Add the column to the schema type, the mapper, `addPlayer` and `setSide` in both repositories.
  - `memberFrom` copies `side`.
  - `toRoomSnapshot` emits `side`.
  - Add the two error codes to the protocol and server error unions, and the two schemas and command types.
  - `RoomService.command` gets no new case yet: TypeScript exhaustiveness may need a temporary `throw new RoomError('invalid_message')` case, which Task 3 replaces.
- [ ] **Step 5: Run the tests to see them pass.** Run the same commands, plus `npx jest --selectProjects server -- postgresRepositories`, which runs when the test database on port 5433 is up and skips otherwise; say which in the report. Expected: PASS.
- [ ] **Step 6: Commit** `feat(server): room members carry a side`.

### Task 3: Server: Arrival, moves, shuffle, mode switch and Start

**Files:**
- Modify: `projects/server/src/rooms/roomService.ts` (`create`, `join`, `addBot`, `createSolo`, `command`, `setRules`, `start`, `startGame`), `projects/server/src/rooms/setup.ts` (remove the Landlord default from `rulesForSetup`, and remove `landlordSeatFor`)
- Test: `projects/server/src/rooms/roomGames.spec.ts`, `soloRooms.spec.ts`, `setup.spec.ts`, `roomService.spec.ts`

**Interfaces:**
- **Consumes:** Task 1's `sidesOf`, `arrivalSide`, `dealSides`, `sidesBalanced`. Task 2's `setSide`, `RoomMember.side`, the commands and the error codes.
- **Produces:**
  - `RoomService` handles `lobby.setSide` and `lobby.shuffleSides`.
  - Solo rooms of a mode with sides stay in `status: 'lobby'` after `createSolo`.
  - `startGame` merges `sidesOf(modeId).rules(seatsBySide)` into the rules.
  - The room rules no longer carry `landlord`, but `RoomRulesSchema` keeps accepting it until Task 4 removes it.

- [ ] **Step 1: Replace the Landlord-choice tests** in `setup.spec.ts`, `roomGames.spec.ts` and `soloRooms.spec.ts` with these failing tests:
  - **Arrival:** In an open Landlord room, the host, the first added bot and the second added bot get sides `landlord`, `peasant`, `peasant`. An Identity room's members have `side: null`.
  - **Guest refused:** A second human (guest) moving a bot gets `not_host`. Moving the host gets `not_host`. Moving themselves to `landlord` succeeds, and the snapshot shows two members in `landlord`. (Review Focus 1.)
  - **Unknown side:** `lobby.setSide` with side `'lord'` gets `invalid_side`. So does any `setSide` in an Identity room.
  - **Unbalanced:** With 2 Landlords and 1 Peasant in a full room, `lobby.start` gets `sides_unbalanced` and the room stays in the lobby.
  - **Leaving:** The Landlord-column bot is removed, and the next `lobby.addBot` lands in `landlord`. (Review Focus 2.)
  - **Mode switch:** An Identity room with 3 members (`seatCount` 3 is invalid for Identity, so build it as a 4-seat Identity room with 3 members, then `setRules` to Landlord with `seatCount` 3) shows sides `landlord`, `peasant`, `peasant` in join order. `setRules` back to Identity (`seatCount` 4) clears them to null. (Review Focus 3.)
  - **Shuffle:** With a seeded server random, `lobby.shuffleSides` by the host leaves exactly 1 `landlord` and 2 `peasant`. A guest gets `not_host`.
  - **Start:** Starting a balanced room stores `landlordSeatId` equal to the drawn seat of the `landlord` member, and the stored rules have no `landlord` key.
  - **Solo:** `createSolo` for Landlord leaves `status: 'lobby'` with sides `landlord` (the human), `peasant`, `peasant`. The human moves bot 1 to `landlord` and themselves to `peasant`, then `lobby.start` succeeds, and the game's `landlordSeatId` is bot 1's seat. (Review Focus 4.)
  - **Solo, other modes:** A solo Identity room still starts at once.
  - **After a game:** When a finished game returns the room to the lobby, the sides are unchanged.
- [ ] **Step 2: Run the tests to see them fail.** Run `npx jest --selectProjects server -- rooms`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Each place that adds a member gives it `arrivalSide(list, current members' sides)` when `sidesOf(modeId)` exists, otherwise null, and passes it to `addPlayer`.
  - **`setSide`:**
    - Check `in_progress`, then `not_found`.
    - Then the actor's right: the target is the actor, or the target is a bot and the actor is the host (or any human in a solo room). Otherwise `not_host`.
    - Then `invalid_side`.
    - Persist with `setSide`, update the member, and call `touched`.
  - **`shuffleSides`:** Has the same host rule. It uses `this.random` to order the members, then deals by the arrival rule.
  - **`setRules`:** After persisting, redeal (`dealSides` over the join order) when the new mode has sides and the old one did not, or when the mode changed. Clear the sides when the new mode has none.
  - **`start`:** After `not_full`, check `sidesBalanced`.
  - **`startGame`:** Group `seats` by their member's side, then merge `sides.rules(...)` into the rules.
  - **`createSolo`:** Skip `startGame` when the mode has sides.
  - **Cleanup:** Remove `landlordSeatFor`, and `rulesForSetup`'s `landlord` handling.
- [ ] **Step 4: Run the tests to see them pass.** Run `npx jest --selectProjects server`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(server): players choose their side in the lobby`.

### Task 4: Protocol and app: Remove the Landlord Host/Random setting

**Files:**
- Modify:
  - `projects/protocol/src/rooms.ts` (remove `LandlordChoice` and the `landlord` part of `RoomStoredRules`), `projects/protocol/src/schemas/rooms.ts` (remove `RoomRulesSchema.landlord`), `projects/protocol/src/schemas/rooms.spec.ts`
  - `projects/app/src/app/online/mode-picker.ts`, `lobby-page.ts`, `play-vs-bots-dialog.ts`, `create-room-dialog.ts`, and their specs
  - `projects/app/src/app/online/testing.ts`
  - `projects/app/src/app/i18n/en.ts` and `vi.ts`: Remove `setup.landlord.host`. Keep the `setup.landlord`, `.you` and `.random` keys used by offline Setup.
- Test: Those specs.

**Interfaces:**
- **Consumes:** Task 3's server, which no longer reads `landlord`.
- **Produces:** No `landlord` room rule anywhere online. `CreateRoomBodySchema` with `landlord` is now rejected as an unknown rule.

- [ ] **Step 1: Change the tests.**
  - `rooms.spec.ts`: A body with `rules: { landlord: 'host' }` is rejected.
  - `mode-picker.spec.ts`: Landlord shows no `.landlord-choice`.
  - `play-vs-bots-dialog.spec.ts` and `create-room-dialog.spec.ts`: Landlord sends `rules: {}`.
  - `lobby-page.spec.ts`: The guest summary for Landlord has no "Landlord:" part. Remove the Host/Random lobby tests.
- [ ] **Step 2: Run the tests to see them fail.** Run `npx jest --selectProjects protocol app -- rooms.spec mode-picker play-vs-bots create-room-dialog lobby-page`. Expected: FAIL.
- [ ] **Step 3: Implement.** Remove the model, the output, the radios, `soloHost`, `landlordLabelId`, `setLandlord`, the `rulesOf` and `restoreControls` Landlord lines, the dialogs' `landlord` signal and rule, and the summary part.
- [ ] **Step 4: Run the tests to see them pass.** Run the same command, then `npm run verify`. Expected: PASS, exit 0.
- [ ] **Step 5: Commit** `refactor(app): drop the Landlord Host/Random room setting`.

### Task 5: App: The two-column lobby

**Files:**
- Create: `projects/app/src/app/online/lobby-sides.ts` (a standalone presentational component rendering the columns), `lobby-sides.spec.ts`
- Modify: `projects/app/src/app/online/lobby-page.ts` (use it for modes with sides; Start gate; Shuffle Sides button; hint), `lobby.service.ts` (`setSide`, `shuffleSides`, `canMove(member)`), `lobby-page.spec.ts`, `lobby.service.spec.ts`, `i18n/en.ts`, `i18n/vi.ts`

**Interfaces:**
- **Consumes:** `RoomMemberView.side`, `sidesOf`, `sidesBalanced` from `content`, and the Task 2 commands.
- **Produces:**
  - `LobbyService.setSide(playerId: string, side: string): Promise<boolean>`
  - `LobbyService.shuffleSides(): Promise<boolean>`
  - `LobbyService.canMove(member: RoomMemberView): boolean`: The member is me, or a bot while I am host or this is a solo room.
  - `LobbyService.canArrangeSides`: A computed that is true when I am host, or this is a solo room.
- **Keys:**
  - `lobby.side.landlord` 'Landlord' / 'Địa chủ'
  - `lobby.side.peasant` 'Peasants' / 'Nông dân'
  - `lobby.moveTo.landlord` 'Move to Landlord' / 'Chuyển sang Địa chủ'
  - `lobby.moveTo.peasant` 'Move to Peasants' / 'Chuyển sang Nông dân'
  - `lobby.shuffleSides` 'Shuffle Sides' / 'Xáo phe'
  - `lobby.sidesNeeded` with `{landlord}` and `{peasant}` counts: 'The Landlord side needs {landlord} player and the Peasants {peasant}' / 'Phe Địa chủ cần {landlord} người và phe Nông dân {peasant} người'
  - `error.invalid_side` 'That side is not in this game' / 'Phe này không có trong ván'
  - `error.sides_unbalanced` 'Each side needs its number of players' / 'Mỗi phe cần đủ số người'
  - Side keys are looked up as `lobby.side.<id>` and `lobby.moveTo.<id>`, so a new mode only adds keys.

- [ ] **Step 1: Write the failing `lobby-page.spec.ts` tests:**
  - **Columns:** A Landlord room shows two `.side-column` elements, headed "Landlord 1/1" and "Peasants 1/2". Each member appears under its side.
  - **Move button:** The viewer's own row has a "Move to Peasants" button, which sends `{ type: 'lobby.setSide', playerId: <me>, side: 'peasant' }`.
  - **Host and bots:** As host, a bot row has a Move button. As guest, a bot row and another human's row have none.
  - **Start gate:** With sides 2 + 1 in a full room, `.start` is disabled and the hint reads "The Landlord side needs 1 player and the Peasants 2".
  - **Shuffle Sides:** The host sees `.shuffle-sides`, which sends `lobby.shuffleSides`. A guest sees none.
  - **Solo:** In a solo Landlord room in the lobby, the human sees the Move buttons on bots, Shuffle Sides and Start, but no Add Bot.
  - **Other modes:** An Identity room still shows the flat `.member-list` and no columns.
- [ ] **Step 2: Run the tests to see them fail.** Run `npx jest --selectProjects app -- lobby-page lobby-sides lobby.service`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `LobbySides` takes inputs `sides: readonly ModeSide[]` and `members: RoomMemberView[]`, plus the per-row action permissions from the service. It emits `move: { playerId, side }`.
  - It reuses the lobby's row markup for badges and Make Host/Remove; extract a shared row template if needed.
  - The page's Start disabled condition adds `!sidesBalanced(...)` when the mode has sides.
  - Columns sit side by side and stack below 600px.
- [ ] **Step 4: Run the tests to see them pass.** Run the same command, then `npm run i18n:status` (the new vi keys are listed as draft) and `npm run verify`. Expected: PASS, exit 0.
- [ ] **Step 5: Commit** `feat(app): two-column lobby for modes with sides`.

### Task 6: Docs and the whole-branch check

**Files:**
- Modify:
  - `docs/superpowers/specs/2026-12-18-landlord-mode-design.md`: The online Landlord field section now points to the lobby sides spec, and the status notes the change.
  - `docs/superpowers/specs/2026-12-18-lobby-sides-design.md`: Status becomes "Implemented on branch `claude/single-general-play-modes-357743`".
  - `docs/architecture/content-and-extensibility.md`: One bullet on mode sides (`ModeRegistration.sides`, `sidesOf`).

- [ ] **Step 1: Edit the docs** per the CLAUDE.md Documentation style.
- [ ] **Step 2: Run** `npm run verify` and `npx jest`. Expected: Both exit 0.
- [ ] **Step 3: Commit** `docs: lobby sides implemented`.
