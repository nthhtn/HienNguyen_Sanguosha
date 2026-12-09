# Admin dashboard implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A read-only `/admin` page, behind its own admin login, that lists every registered and guest user with their game stats.

**Architecture:** The server gets an `AdminService` (credentials from env, in-memory sessions, one aggregate query), three `/api/admin/*` routes, and an `AdminUserRow` protocol type. The Angular app gets a lazy `/admin` page with a sign-in form and a sortable, filterable table.

**Tech Stack:** Fastify, TypeBox, Kysely on Postgres (and the in-memory store), Angular signals, Jest.

**Spec:** `docs/superpowers/specs/2026-12-07-admin-dashboard-design.md`

## Global Constraints

- **Credentials:** `ADMIN_USERNAME` and `ADMIN_PASSWORD_HASH`, both or neither (one alone is a `ConfigError`). Neither: the three admin routes are not registered, so they answer 404.
- **Hash format:** The existing scrypt format from `auth/password.ts` (`scrypt$N$r$p$salt$key`).
- **Session:** A random token held in memory as its sha256, cookie `sgs_admin`, HttpOnly, `SameSite=Strict`, path `/api/admin`, 8 hours, lost on restart.
- **Routes:** `POST /api/admin/sign-in`, `POST /api/admin/sign-out`, `GET /api/admin/users`.
- **Columns:** Name, Kind, Email (blank for guests), Joined, Last Seen, Games, Wins, Win Rate, Eliminated.
- **Stats rules:** The same as the Profile: Win Rate is `wins / (wins + losses)` and null with no decided games, over every finished game (solo and online).
- **Layering:** Rows never cross the wire: Repository record, then a mapper, then `AdminUserRow`. The page only renders what the server sends.
- **Languages:** English and Vietnamese, Vietnamese the default. Every string is a key in `en.ts` and `vi.ts`. English uses Title Case labels and Vietnamese uses sentence case. New Vietnamese starts as a draft (`npm run i18n:status` lists it).
- **Docs style:** Bullets, bold key terms, every sentence and list item capitalized (see `CLAUDE.md`).
- **Local screens:** Setup and Game are untouched.
- **Checks:** `npm run verify` and `npm test` pass at the end. `npm run test:db` covers the Postgres query.

## Review Focus

- **Wrong username, right password:** Answers `401 invalid_credentials` exactly like a wrong password, and still costs one hash, so timing does not reveal the username.
- **Player cookie on admin routes:** A valid `sgs_session` and no `sgs_admin` gets `401 not_signed_in` from `GET /api/admin/users`.
- **User with no games:** Appears with zeros and a null win rate, not missing and not NaN.
- **Expired or signed-out admin token:** Rejected, and the cookie is cleared.
- **Guests:** Appear with a null email, and a guest idle-purged by housekeeping is gone from the list (expected).

---

### Task 1: Protocol types and schema

**Files:**
- Create: `projects/protocol/src/admin.ts`, `projects/protocol/src/schemas/admin.ts`
- Modify: `projects/protocol/src/public-api.ts`, `projects/protocol/src/schemas/index.ts`
- Test: `projects/protocol/src/schemas/admin.spec.ts`

**Interfaces:**
- Produces: `AdminUserRow`, `AdminUsersResponse`, `AdminSignInBody` (types, browser-safe); `AdminSignInBodySchema` (TypeBox, `protocol/schemas`).

- [ ] **Step 1: Write the failing test** `admin.spec.ts`, in the style of `schemas/profile.spec.ts`:
  - `accepts { username: 'owner', password: 'x' }`.
  - `rejects an empty username, an empty password, a password over PASSWORD_MAX, and extra fields`.
- [ ] **Step 2: Run** `npx jest projects/protocol/src/schemas/admin.spec.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** in `admin.ts`:
  - `AdminUserRow { id: string; displayName: string; kind: 'registered' | 'guest'; email: string | null; createdAt: number; lastSeenAt: number; games: number; wins: number; losses: number; eliminated: number; winRate: number | null }`, with times as epoch milliseconds like `FormEntry.finishedAt`.
  - `AdminUsersResponse { users: AdminUserRow[] }` and `AdminSignInBody { username: string; password: string }`.
- [ ] **Step 4: Implement** `AdminSignInBodySchema` with `Type.Object` (no additional properties): `username` a string of 1 to 100, `password` a string of 1 to `PASSWORD_MAX`. Export both files from the two index files.
- [ ] **Step 5: Run** the spec again. Expected: PASS.
- [ ] **Step 6: Commit** `feat(protocol): admin user row and sign-in schema`.

### Task 2: One query for every user's stats

**Files:**
- Modify: `projects/server/src/persistence/records.ts`, `repositories.ts`, `repositoryContract.ts`, `memory/memoryRepositories.ts`, `postgres/postgresRepositories.ts`
- Test: the contract in `repositoryContract.ts` (runs for memory and Postgres)

**Interfaces:**
- Produces: `UserStatsRecord { user: UserRecord; games: number; wins: number; losses: number; eliminated: number }` in `records.ts`, and `UserRepository.listWithStats(): Promise<UserStatsRecord[]>`, every user, newest `lastSeenAt` first (ties by id).

- [ ] **Step 1: Write the failing contract test** `lists every user with their seat-result counts`:
  - Seed one registered user with two finished-game results (one `won: true`, one `won: false` with `eliminated: true`), one guest with one win, and one registered user with none.
  - Assert the three records: games, wins, losses and eliminated as seeded, zeros for the user with none, the guest included, and the order by `lastSeenAt` descending.
- [ ] **Step 2: Run** `npx jest projects/server/src/persistence/memory`. Expected: FAIL (`listWithStats` is not a function).
- [ ] **Step 3: Implement** `listWithStats` in the memory store by walking its users and seat results.
- [ ] **Step 4: Implement** it in Postgres as one `users LEFT JOIN game_seat_results LEFT JOIN games` (finished only) grouped by user, with `COUNT(...) FILTER (WHERE ...)` for wins, losses and eliminated. Cast counts to numbers in the mapper (Postgres returns bigint as strings). No per-user queries.
- [ ] **Step 5: Run** `npm test` for the memory contract and `npm run test:db` for Postgres. Expected: PASS.
- [ ] **Step 6: Commit** `feat(server): list users with game counts in one query`.

### Task 3: Admin config, service and password script

**Files:**
- Create: `projects/server/src/admin/adminService.ts`, `projects/server/src/admin/adminRow.ts`, `scripts/hash-admin-password.ts`
- Modify: `projects/server/src/config.ts`, `package.json` (script `admin:hash`)
- Test: `projects/server/src/admin/adminService.spec.ts`, `projects/server/src/admin/adminRow.spec.ts`, additions to `projects/server/src/config.spec.ts`

**Interfaces:**
- Consumes: `hashPassword` and `verifyPassword` from `auth/password.ts`, `UserRepository.listWithStats` (Task 2), `AdminUserRow` (Task 1).
- Produces:
  - `ServerConfig.admin: { username: string; passwordHash: string } | null`.
  - `class AdminService { constructor(deps: { username: string; passwordHash: string; repos: Repositories; now?: () => number }); signIn(username: string, password: string): Promise<{ token: string; expiresAt: Date } | null>; isSignedIn(token: string): boolean; signOut(token: string): void; listUsers(): Promise<AdminUserRow[]> }`.
  - `export const ADMIN_SESSION_MS = 8 * 60 * 60_000`.
  - `toAdminUserRow(record: UserStatsRecord): AdminUserRow` in `adminRow.ts`.

- [ ] **Step 1: Write failing config tests:** both vars set gives `admin` populated; neither gives `null`; only one throws `ConfigError`; a hash that does not start with `scrypt$` throws `ConfigError`.
- [ ] **Step 2: Write failing service tests** (inject `now`, hash with a real `hashPassword`):
  - `signIn` returns a token for the right pair and null for a wrong password or a wrong username.
  - `isSignedIn` is true after sign-in, false for an unknown token, false after `signOut`, and false once `now` passes `ADMIN_SESSION_MS`.
  - `listUsers` maps records through `toAdminUserRow`.
- [ ] **Step 3: Write failing mapper tests** `adminRow.spec.ts`:
  - A guest has `email: null`.
  - Win rate is `wins / (wins + losses)`, null when both are 0 (a user with only undecided games).
  - Times are epoch milliseconds.
- [ ] **Step 4: Run** `npx jest projects/server/src/admin projects/server/src/config.spec.ts`. Expected: FAIL.
- [ ] **Step 5: Implement** `parseAdmin(username, hash)` in `config.ts`, modelled on `parseGoogle`, and add `admin` to `loadConfig`'s result.
- [ ] **Step 6: Implement** `AdminService`: verify the password against the stored hash even when the username differs, so the cost is the same, then compare the username. A token is `randomBytes(32)` base64url, stored as its sha256 in a `Map<hash, expiresAt>` using the helpers in `auth/tokens.ts` if they fit. `isSignedIn` deletes an expired entry.
- [ ] **Step 7: Implement** `toAdminUserRow` and `scripts/hash-admin-password.ts`: read the password from stdin without echoing it (a prompt), print `hashPassword(password)`, exit 1 on an empty password. Add `"admin:hash": "tsx --tsconfig projects/server/tsconfig.json scripts/hash-admin-password.ts"`.
- [ ] **Step 8: Run** the specs again. Expected: PASS.
- [ ] **Step 9: Commit** `feat(server): admin credentials, sessions and user rows`.

### Task 4: Admin routes, rate limits and wiring

**Files:**
- Create: `projects/server/src/http/adminRoutes.ts`
- Modify: `projects/server/src/auth/rateLimits.ts`, `projects/server/src/http/app.ts`, `projects/server/src/server.ts`
- Test: `projects/server/src/http/adminRoutes.spec.ts` (setup in the style of `profileRoutes.spec.ts`)

**Interfaces:**
- Consumes: `AdminService` (Task 3), `AdminSignInBodySchema` (Task 1), `errorBody`, `sessionCookieSecure`.
- Produces:
  - `registerAdminRoutes(app: TypedApp, deps: { admin: AdminService; limits: AuthRateLimits; cookieSecure: boolean; production: boolean; now: () => number }): void`.
  - `ADMIN_COOKIE = 'sgs_admin'`.
  - `AppDeps.admin?: AdminService | null`.
  - `RateLimitRules.adminSignInPerIp` and `adminSignInPerUsername`, and `AuthRateLimits.adminIp` and `adminUsername`, both included in `prune`.

- [ ] **Step 1: Write failing route tests:**
  - **Off:** With no `admin` dep, all three routes answer 404.
  - **Sign-in:** Right pair answers 200 and sets an `sgs_admin` cookie that is HttpOnly, `SameSite=Strict`, path `/api/admin`. Wrong password and wrong username both answer 401 `invalid_credentials`. A bad body answers 400 `invalid_body`.
  - **Users:** `GET /api/admin/users` with the admin cookie answers `{ users: [...] }` containing a registered user and a guest with their stats. With no cookie, with an unknown cookie, and with only a player `sgs_session` it answers 401 `not_signed_in`.
  - **Sign-out:** Answers 204, clears the cookie, and the token no longer works.
  - **Rate limit:** The 11th sign-in attempt for one username within the window answers 429 `rate_limited`, and the limit is per IP too.
- [ ] **Step 2: Run** `npx jest projects/server/src/http/adminRoutes.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the rate limit rules (suggested: 30 per IP and 10 per username, per 15 minutes, like player sign-in) and the two limiters.
- [ ] **Step 4: Implement** `registerAdminRoutes` with an `adminOnly` `onRequest` hook that reads `ADMIN_COOKIE` and answers 401 `not_signed_in`. Sign-in counts a hit against both limiters before checking the pair.
- [ ] **Step 5: Wire** `app.ts` to call `registerAdminRoutes` only when `deps.admin` is set, and `server.ts` to build `new AdminService({ ...config.admin, repos: store.repos })` when `config.admin` is not null.
- [ ] **Step 6: Run** the spec, then the whole server project (`npx jest --selectProjects server`). Expected: PASS.
- [ ] **Step 7: Commit** `feat(server): admin sign-in and user list routes`.

### Task 5: The `/admin` page

**Files:**
- Create: `projects/app/src/app/admin/admin-api.ts`, `admin-table.ts`, `admin-page.ts`
- Modify: `projects/app/src/app/app.routes.ts`, `projects/app/src/app/i18n/en.ts`, `projects/app/src/app/i18n/vi.ts`
- Test: `admin-table.spec.ts`, `admin-page.spec.ts` (beside the files), plus the existing catalog specs

**Interfaces:**
- Consumes: `AdminUserRow`, `AdminUsersResponse`, `AdminSignInBody` from `protocol`; `toApiError` and `errorMsg` from `auth/auth.service.ts`.
- Produces:
  - `AdminApi` (root service): `users(): Promise<AdminUserRow[]>`, `signIn(body: AdminSignInBody): Promise<void>`, `signOut(): Promise<void>`.
  - `type SortKey = 'displayName' | 'kind' | 'email' | 'createdAt' | 'lastSeenAt' | 'games' | 'wins' | 'winRate' | 'eliminated'`.
  - `filterUsers(rows, kind: 'all' | 'registered' | 'guest'): AdminUserRow[]` and `sortUsers(rows, key: SortKey, direction: 'asc' | 'desc'): AdminUserRow[]` (null sorts last in both directions, stable).
  - Route `admin` (lazy, no guard, no link from any menu).

- [ ] **Step 1: Write failing table tests:** `filterUsers` by kind; `sortUsers` ascending and descending on a number, a string (case-insensitive) and a nullable column (nulls last both ways); neither mutates its input.
- [ ] **Step 2: Write failing page tests** with a fake `AdminApi`:
  - On load a 401 shows the sign-in form, and a 404 shows the "not available" text.
  - A successful sign-in then loads and shows one row per user, with an empty cell for a guest's email.
  - A wrong password shows the invalid-credentials message.
  - The kind filter and a header click change the rows.
  - Sign Out returns to the form.
  - The page renders in Vietnamese by default.
- [ ] **Step 3: Run** `npx jest projects/app/src/app/admin`. Expected: FAIL.
- [ ] **Step 4: Implement** `admin-table.ts` (pure functions), `AdminApi` (`HttpClient` calls to the three routes, errors through `toApiError`) and `AdminPage`: standalone component using signals, `TPipe` for text, Material form field, button and table styles matching the `auth` pages. Default sort is `lastSeenAt` descending. Win Rate shows as a whole percent, or a dash when null. Times use the app's existing date formatting (`i18n/format.ts`).
- [ ] **Step 5: Add** `admin.*` keys to `en.ts` (Title Case labels: "Admin", "Username", "Password", "Sign In", "Sign Out", "Name", "Kind", "Registered", "Guest", "All", "Email", "Joined", "Last Seen", "Games", "Wins", "Win Rate", "Eliminated"; sentence-case lines for "Admin is not available" and an empty list) and the matching `vi.ts` entries in sentence case (for example "Quản trị", "Tên đăng nhập", "Mật khẩu", "Đăng nhập", "Đăng xuất", "Tên", "Loại", "Đã đăng ký", "Khách", "Tất cả", "Tham gia", "Lần cuối online", "Số ván", "Thắng", "Tỉ lệ thắng", "Trận vong", using the existing "Trận vong" for Eliminated and checking existing keys for Sign In and Sign Out before adding new ones).
- [ ] **Step 6: Add** the lazy `admin` route to `app.routes.ts`.
- [ ] **Step 7: Run** the admin specs, `npx jest projects/app` for the catalog and style specs, and `npm run i18n:status`. Expected: PASS, with the new keys listed as drafts.
- [ ] **Step 8: Commit** `feat(app): admin page with user stats table`.

### Task 6: Docs and a real run

**Files:**
- Modify: `docs/deployment.md`, `docs/architecture/backend.md`, `projects/server/README.md`

- [ ] **Step 1: Document** in `docs/deployment.md` the Render variables `ADMIN_USERNAME` and `ADMIN_PASSWORD_HASH` (both or neither, optional), and how to make the hash with `npm run admin:hash`.
- [ ] **Step 2: Document** in `docs/architecture/backend.md` an "Admin dashboard" section (the routes, the in-memory session, that it is off by default) and add `admin/` to the server module list. Mirror the local setup in `projects/server/README.md`. Follow the docs style.
- [ ] **Step 3: Run** `npm run verify` and `npm test`. Expected: PASS.
- [ ] **Step 4: Run it for real:** With the in-memory store, set the two env vars, start the server and the app, sign in at `/admin` with a wrong then right password, create a guest and a registered user in another window, and confirm both appear. Report what you saw, and say so plainly if you did not look in a browser.
- [ ] **Step 5: Commit** `docs: admin dashboard setup`.
