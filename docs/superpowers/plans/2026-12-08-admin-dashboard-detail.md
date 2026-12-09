# Admin dashboard per-user detail implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** More stats in the admin dashboard: extra table columns, and a per-user detail panel with the full Profile, a record per game mode and per General, and the user's game History.

**Architecture:** The server builds every number from the same seat-result rows and the same `computeProfile` rules as the Profile page. Two new admin routes answer a user's stats and games. The Angular page adds columns and a panel that reuses the Profile's stats view.

**Tech Stack:** Fastify, TypeBox, Kysely on Postgres (and the in-memory store), Angular signals, Jest.

**Spec:** `docs/superpowers/specs/2026-12-07-admin-dashboard-design.md` (section "Per-user detail"). This plan builds on the first plan, `docs/superpowers/plans/2026-12-08-admin-dashboard.md`, which is already built on this branch.

## Global Constraints

- **Same rules as the Profile:** Win, loss and no-result counting and `winRate = wins / (wins + losses)` (null when 0) come from `projects/server/src/profile/stats.ts`. Nothing is recounted in the app.
- **Columns:** Name, Kind, Email, Joined, Last Seen, Games, Wins, Losses, No Result, Win Rate, Eliminated, Solo Games, Online Games, Current Streak, Best Streak.
- **Routes:** `GET /api/admin/users/:id/profile?mode=all|solo|online` and `GET /api/admin/users/:id/games`, behind the `sgs_admin` cookie. An unknown or malformed id answers `404 not_found`.
- **Game mode:** The deck the game was played with (`rules.deck`). A game with no stored deck is the default deck, resolved with `deckIdOf` from `content` (`projects/content/src/lib/decks.ts`), as the rest of the server does.
- **By General:** Every General the user played, main or deputy, not capped at 10. A General never shown (null) is not counted.
- **History:** A list only, newest first. No replay link. No other player's email or id leaves the server.
- **Layering:** Persistence rows stay raw (`deck` is the stored `rules.deck`, or null). The server maps rows to wire types. The page renders what it is sent.
- **Languages:** English and Vietnamese, Vietnamese the default. English labels are Title Case and sentences are sentence case. Vietnamese is sentence case and uses "Tướng" for General. New Vietnamese is a draft.
- **Docs style:** Bullets, bold key terms, every sentence and list item capitalized.
- **Checks:** `npm test`, `npm run test:db` and `npm run verify` pass at the end.

## Review Focus

- **Malformed or unknown id:** `GET /api/admin/users/not-a-uuid/profile` answers 404, never 500 (Postgres rejects a non-UUID).
- **No games:** A guest or a user with no games shows zeros, empty-state text and an empty History, not an error.
- **Old game, no deck stored:** It is counted under the default deck, with no "undefined" row.
- **Quick switching:** Clicking user B while user A's request is slow shows B, never A's late answer.
- **Auth and leaks:** No cookie, a player `sgs_session` only, and an expired admin cookie all answer 401 on both routes. The History carries no email or password hash.

---

### Task 1: Wire types and route schemas

**Files:**
- Modify: `projects/protocol/src/admin.ts`, `projects/protocol/src/schemas/admin.ts`
- Test: `projects/protocol/src/schemas/admin.spec.ts`

**Interfaces:**
- Consumes: `WinLoss`, `GeneralRecord`, `ProfileStats` from `projects/protocol/src/profile.ts`; `GameSummaryPlayer` from `history.ts`.
- Produces:
  - `AdminUserRow` gains `noResult: number; soloGames: number; onlineGames: number; currentStreak: number; bestStreak: number`.
  - `ModeRecord extends WinLoss { deck: string }`.
  - `AdminProfile extends ProfileStats { byMode: ModeRecord[]; allGenerals: GeneralRecord[] }`.
  - `AdminGameRow { gameId: string; finishedAt: number; deck: string; outcome: 'win' | 'loss' | 'none'; yourSeat: string; mainGeneralId: string | null; deputyGeneralId: string | null; players: GameSummaryPlayer[] }`.
  - `AdminUserGames { games: AdminGameRow[] }`.
  - `AdminUserParamsSchema` (`protocol/schemas`): `{ id: string }` matching a UUID (`pattern`).

- [ ] **Step 1: Write the failing test** in `admin.spec.ts`: `AdminUserParamsSchema accepts a UUID and rejects 'not-a-uuid', an empty string and a UUID with a suffix`.
- [ ] **Step 2: Run** `npx jest projects/protocol/src/schemas/admin.spec.ts`. Expected: FAIL (schema missing).
- [ ] **Step 3: Implement** the types in `admin.ts` and `AdminUserParamsSchema` in `schemas/admin.ts` (`Type.Object({ id: Type.String({ pattern: '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' }) })`).
- [ ] **Step 4: Run** `npx jest projects/protocol`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(protocol): admin detail types and params schema`.

### Task 2: Deck on a seat result, and every user's results in one read

**Files:**
- Modify: `projects/server/src/persistence/records.ts`, `repositories.ts`, `repositoryContract.ts`, `memory/memoryRepositories.ts`, `postgres/postgresRepositories.ts`, and any spec that builds a `ProfileGameRow` (`profile/stats.spec.ts`)
- Test: the contract in `repositoryContract.ts` (memory always, Postgres with `npm run test:db`)

**Interfaces:**
- Produces:
  - `ProfileGameRow.deck: string | null`, the game's stored `rules.deck`, null when absent.
  - `GameRepository.listAllSeatResults(): Promise<ProfileGameRow[]>`: every seat result of a user that still exists, in finished games only, newest finish first (ties by game id).

- [ ] **Step 1: Write failing contract tests** in the `seat results` group:
  - `a row carries the game's stored deck, and null when the game has none`: a game created with `rules: { deck: 'kingdomWars' }` gives `deck: 'kingdomWars'` from `listSeatResultsForUser`, and a game with `rules: {}` gives `deck: null`.
  - `lists every user's rows of finished games, newest first, and leaves out running games and deleted users`: two users, one older and one newer finished game, one running game, one deleted guest; assert the order and the set.
- [ ] **Step 2: Run** `npx jest projects/server/src/persistence/memory`. Expected: FAIL.
- [ ] **Step 3: Implement** `deck` in `ProfileGameRow` and in both `listSeatResultsForUser` implementations (Postgres: select `g.rules` and read `rules.deck ?? null` in the mapper), then `listAllSeatResults` in both stores, sharing the row mapping with `listSeatResultsForUser`. Fix the fixtures the type change breaks.
- [ ] **Step 4: Run** `npx tsc --noEmit -p projects/server/tsconfig.json`, then `npx jest --selectProjects server` and `npm run test:db`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(server): deck on seat results and a read of every user's results`.

### Task 3: Breakdowns and the admin service

**Files:**
- Modify: `projects/server/src/profile/stats.ts`, `projects/server/src/admin/adminService.ts`, `projects/server/src/admin/adminRow.ts`
- Create: `projects/server/src/admin/adminGames.ts`
- Test: `profile/stats.spec.ts`, `admin/adminService.spec.ts`, `admin/adminRow.spec.ts`, `admin/adminGames.spec.ts`

**Interfaces:**
- Consumes: Task 1 types, Task 2 `ProfileGameRow.deck` and `listAllSeatResults`, `deckIdOf` and `DECK_IDS` from `content`.
- Produces:
  - `stats.ts`: `filterByMode(rows: ProfileGameRow[], mode: ProfileMode): ProfileGameRow[]` (the filter `computeProfile` already applies, extracted), `computeBreakdowns(rows: ProfileGameRow[], mode: ProfileMode): { byMode: ModeRecord[]; allGenerals: GeneralRecord[] }`, `computeAdminProfile(input: { displayName: string; memberSince: Date; rows: ProfileGameRow[]; mode: ProfileMode }): AdminProfile`.
  - `adminGames.ts`: `toAdminGames(entries: UserGameRecord[], rows: ProfileGameRow[]): AdminGameRow[]`.
  - `AdminService.listUsers(): Promise<AdminUserRow[]>` (now with the Task 1 columns), `AdminService.userProfile(userId: string, mode: ProfileMode): Promise<AdminProfile | null>`, `AdminService.userGames(userId: string): Promise<AdminUserGames | null>`. Null for an unknown user.
  - `toAdminUserRow(record: UserStatsRecord, extras: { soloGames: number; onlineGames: number; currentStreak: number; bestStreak: number }): AdminUserRow` (`noResult = games - wins - losses`).

- [ ] **Step 1: Write failing breakdown tests** in `stats.spec.ts`:
  - `byMode counts each deck, sorted by games then DECK_IDS order, and a row with no deck is the default deck (Review Focus 3)`.
  - `byMode and allGenerals follow the mode filter`.
  - `allGenerals lists every General, main and deputy, with no cap, sorted by games then wins then id` (12 distinct Generals all appear).
  - `allGenerals skips a General that was never shown (null)`.
  - `computeAdminProfile equals computeProfile plus byMode and allGenerals`.
- [ ] **Step 2: Write failing service tests** in `adminService.spec.ts` (memory store, one registered user with solo and online games, one guest with none):
  - `listUsers carries Losses, No Result, Solo Games, Online Games and both streaks, and a user with no games has all zeros`.
  - `userProfile returns the stats for a guest too, and null for an unknown id`.
  - `userProfile for a user equals ProfileService.stats for that user` (the parity test).
  - `userGames lists the user's finished games newest first with the outcome, deck and Generals, and a game with no seat result row has null Generals`.
  - `userGames carries no email or user id of another player` (assert the JSON of a game with another human player contains neither).
- [ ] **Step 3: Write failing mapper tests** in `adminRow.spec.ts` and `adminGames.spec.ts`: the extras pass through, `noResult` is derived, and a game's outcome is win, loss or none by the result of the user's seat.
- [ ] **Step 4: Run** `npx jest projects/server/src/profile projects/server/src/admin`. Expected: FAIL.
- [ ] **Step 5: Implement** the functions above. `listUsers` makes two reads (`users.listWithStats()` and `games.listAllSeatResults()`), groups the rows by user in one pass, and gets each user's streaks and solo and online counts from the same `computeProfile` rules, never one query per user.
- [ ] **Step 6: Run** the same command, then `npx jest --selectProjects server`. Expected: PASS.
- [ ] **Step 7: Commit** `feat(server): per-user admin stats, breakdowns and games`.

### Task 4: The detail routes

**Files:**
- Modify: `projects/server/src/http/adminRoutes.ts`
- Test: `projects/server/src/http/adminRoutes.spec.ts`

**Interfaces:**
- Consumes: `AdminService.userProfile`, `AdminService.userGames` (Task 3), `ProfileQuerySchema` and `AdminUserParamsSchema` from `protocol/schemas`.
- Produces: `GET /api/admin/users/:id/profile` answering `AdminProfile`, `GET /api/admin/users/:id/games` answering `AdminUserGames`.

- [ ] **Step 1: Write failing route tests** (the file's existing `setup` and helpers):
  - `profile answers the stats of a registered user and of a guest, and follows ?mode=solo`.
  - `profile answers 404 not_found for an unknown id and for 'not-a-uuid' (Review Focus 1)`, and `400 invalid_body` for `?mode=nope`.
  - `games answers the user's finished games, and an empty list for a user with none (Review Focus 2)`.
  - `both routes answer 401 without the admin cookie, with a player session only, and with an unknown admin cookie (Review Focus 5)`.
  - `the games answer has no email or password hash` (assert on the raw body).
  - `both routes answer 404 when no admin is configured`.
- [ ] **Step 2: Run** `npx jest projects/server/src/http/adminRoutes.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the two routes with `onRequest: adminOnly` and the schemas. A null from the service is `404 not_found` through `errorBody('not_found')`.
- [ ] **Step 4: Run** the spec, then `npx jest --selectProjects server`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(server): admin per-user profile and games routes`.

### Task 5: The new columns

**Files:**
- Modify: `projects/app/src/app/admin/admin-table.ts`, `admin-page.ts`, `projects/app/src/app/i18n/en.ts`, `vi.ts`
- Test: `admin-table.spec.ts`, `admin-page.spec.ts`

**Interfaces:**
- Consumes: the extended `AdminUserRow` (Task 1).
- Produces: `SortKey` gains `'losses' | 'noResult' | 'soloGames' | 'onlineGames' | 'currentStreak' | 'bestStreak'`; `AdminPage.selected` (a signal of the selected `AdminUserRow | null`), set by a row click and by Enter or Space on a focused row, with the selected row highlighted. Task 6 renders the panel from it.

- [ ] **Step 1: Write failing tests:** in `admin-table.spec.ts`, `sorts by each new column` (descending first for numbers); in `admin-page.spec.ts`, `shows the fifteen headers in order`, `a row shows the new numbers`, `clicking a row selects that user and clicking it again keeps it selected`, and the Vietnamese header test lists the new Vietnamese headers.
- [ ] **Step 2: Run** `npx jest --selectProjects app -- projects/app/src/app/admin`. Expected: FAIL.
- [ ] **Step 3: Implement** the columns (all numeric, so the first click sorts descending), the row selection with `tabindex="0"`, `aria-selected` and the highlight, and the keys `admin.col.losses`, `admin.col.noResult`, `admin.col.soloGames`, `admin.col.onlineGames`, `admin.col.currentStreak`, `admin.col.bestStreak`. English: "Losses", "No Result", "Solo Games", "Online Games", "Current Streak", "Best Streak". Vietnamese drafts, sentence case: "Thua", "Không kết quả", "Ván solo", "Ván trực tuyến", "Chuỗi hiện tại", "Chuỗi tốt nhất".
- [ ] **Step 4: Run** `npx jest --selectProjects app` and `npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(app): more stats columns and row selection in the admin table`.

### Task 6: The detail panel

**Files:**
- Create: `projects/app/src/app/admin/admin-user-detail.ts`, `admin-user-detail.css`
- Modify: `projects/app/src/app/admin/admin-api.ts`, `admin-table.ts`, `admin-page.ts`, `i18n/en.ts`, `i18n/vi.ts`
- Test: `admin-user-detail.spec.ts`, `admin-api.spec.ts` (if the API service has a spec pattern), additions to `admin-table.spec.ts` and `admin-page.spec.ts`

**Interfaces:**
- Consumes: `AdminProfile`, `AdminGameRow`, `AdminUserGames`, `ProfileMode` from `protocol`; `ProfileStatsView` (`app-profile-stats`, input `stats: ProfileStats`) from `../profile/profile-stats`; `AdminPage.selected` (Task 5).
- Produces:
  - `AdminApi.profile(userId: string, mode: ProfileMode): Promise<AdminProfile>` and `AdminApi.games(userId: string): Promise<AdminGameRow[]>`.
  - `AdminUserDetail` (`app-admin-user-detail`): input `user: AdminUserRow`, output `closed`.
  - `sortRecords<T extends WinLoss>(rows: readonly T[], key: 'games' | 'wins' | 'losses' | 'winRate', direction: SortDirection): T[]` in `admin-table.ts` (stable, null last, input untouched).

- [ ] **Step 1: Write failing tests** in `admin-user-detail.spec.ts` (a fake `AdminApi`, English, then Vietnamese):
  - `shows the user's name, kind and email, and closes on the Close button and on Escape`.
  - `Stats tab shows the Profile view, By Game Mode and By General, with the All, Solo and Online filter refetching with the mode`.
  - `By General lists more than ten Generals and sorts by a header, a second click reversing`.
  - `By Game Mode shows the deck's name and its record`.
  - `History tab lists games newest first with date, mode, result, the user's Generals and the players, and has no link`.
  - `a user with no games shows the empty states, and no error (Review Focus 2)`.
  - `shows the server's error text when a request fails`.
  - `a slow answer for the previous user never replaces the selected user's data (Review Focus 4)`: select A (held promise), select B (resolved), resolve A, assert B's name and numbers.
  - `Vietnamese: tabs, headings and column labels are in sentence case`.
  - In `admin-page.spec.ts`: `selecting a row opens the panel for that user, and Close removes it`; in `admin-table.spec.ts`: `sortRecords sorts by each key both ways, with null last`.
- [ ] **Step 2: Run** `npx jest --selectProjects app -- projects/app/src/app/admin`. Expected: FAIL.
- [ ] **Step 3: Implement** `AdminApi.profile` and `AdminApi.games` (errors through `toApiError`) and `sortRecords`.
- [ ] **Step 4: Implement** `AdminUserDetail`: an `<aside>` with `role="dialog"` and a Close button; tabs Stats and History in the pattern of `profile-page.ts`; the mode filter reusing the `profile.mode.*` keys; `<app-profile-stats [stats]>` for the Profile part; two tables (By Game Mode, By General) styled like the Profile's `.table` lists; the History table. Guard each request with a counter so only the latest selection's answer is applied. Deck names reuse the existing deck labels (find them from `deck-picker.ts`), and General names come from `generalDisplayName`.
- [ ] **Step 5: Implement** the panel in `admin-page.ts`: beside the table from 960px up, and over the table on narrow screens. Keys follow `admin.detail.*`. English: "By Game Mode", "By General", "Mode", "General", "Finished", "Result", "Generals", "Players", "Win", "Loss", "No Result", "Close", "Loading…". Vietnamese drafts, sentence case: "Theo chế độ chơi", "Theo Tướng", "Chế độ", "Tướng", "Kết thúc", "Kết quả", "Các Tướng", "Người chơi", "Thắng", "Thua", "Không kết quả", "Đóng", "Đang tải…". Reuse `profile.tab.stats`, `profile.tab.history`, `myGames.empty` and `profile.emptyFiltered` where they fit.
- [ ] **Step 6: Run** `npx jest --selectProjects app`, `npm run lint` and `npm run i18n:status`. Expected: PASS, with the new keys listed as drafts.
- [ ] **Step 7: Commit** `feat(app): admin user detail panel with stats and history`.

### Task 7: Docs and a real run

**Files:**
- Modify: `docs/architecture/backend.md`, `projects/server/README.md` (only if its layout text changes)

- [ ] **Step 1: Document** in the "Admin dashboard" section of `docs/architecture/backend.md`: the two detail routes, the new columns, the panel, that the numbers come from `computeProfile`, and that `ProfileGameRow` carries the stored deck.
- [ ] **Step 2: Run** `npm run verify`, `npm test` and `npm run test:db`. Expected: PASS.
- [ ] **Step 3: Run it for real:** Start the app (the server uses the local Postgres through `.env`), sign in at `/admin`, click a user who has played, and check that Stats, By Game Mode, By General and History agree with that player's own Profile page numbers. Click a guest. Say plainly what you saw, and if you did not compare against a real Profile, say so.
- [ ] **Step 4: Commit** `docs: admin dashboard per-user detail`.
