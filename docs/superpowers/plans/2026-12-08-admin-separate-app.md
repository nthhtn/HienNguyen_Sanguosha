# Admin dashboard as a separate app implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the admin dashboard out of the game app into its own Angular app, served by the same Node server at `/admin`, sharing nothing with the game but the API and the `protocol` types.

**Architecture:** A new Angular project `projects/admin` (own entry, shell, plain CSS, i18n) talks to the existing `/api/admin/*` routes. The server gains a General-names route and serves the admin build under `/admin`. The game app loses its `/admin` route, guard, page and text.

**Tech Stack:** Angular (standalone, signals), Fastify, Jest, no Angular Material in the admin app.

**Spec:** `docs/superpowers/specs/2026-12-07-admin-dashboard-design.md` (sections "Per-user detail" and "Separate app"). This plan builds on `2026-12-08-admin-dashboard.md` and `2026-12-08-admin-dashboard-detail.md`, already built on this branch; its code is moved, not rewritten, where it fits.

## Global Constraints

- **Separate:** `projects/admin` imports only `@angular/*`, `rxjs` and `protocol` (the browser-safe `protocol` entry). Never `content`, `engine`, `bots`, `@angular/material`, or any path into `projects/app`. A lint rule enforces it.
- **URL and origin:** The app is at `/admin` with `<base href="/admin/">`, on the same origin as the game. The API stays at `/api/admin/*`, the cookie `sgs_admin` (path `/api/admin`) is unchanged.
- **Off by default:** `/admin` answers 404 (JSON `not_found`) unless `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH` and `ADMIN_STATIC_DIR` are all set.
- **Languages:** English and Vietnamese, Vietnamese the default (also with no storage). English labels are Title Case and sentences are sentence case; Vietnamese is sentence case with "Tướng" capitalized. New Vietnamese is a draft. The choice is kept in `localStorage` key `admin.locale`, wrapped in try/catch.
- **Words:** Where the admin app shows a word the game uses (Force, deck, result), it copies the game's wording from `projects/app/src/app/i18n/{en,vi}.ts` into its own catalogs.
- **Shell:** Title bar with the name, a language switch and Sign Out (when signed in). `noindex`, no manifest, no sounds, no game art.
- **Styles:** Plain CSS custom properties on `:root`, dark mode under `@media (prefers-color-scheme: dark)`, and `body` with an explicit background. A 16px side gutter and no horizontal page scroll at phone width (the table scrolls inside its own wrapper).
- **Docs style:** Bullets, bold key terms, every sentence and list item capitalized.
- **Checks:** `npm test`, `npm run test:db` and `npm run verify` pass at the end.

## Review Focus

- **Admin off:** `/admin` and `/admin/anything` answer 404 JSON when the admin is not configured, or has no `ADMIN_STATIC_DIR`. They never serve the game's `index.html`.
- **Odd paths:** `/admin/../package.json`, `/admin/%2e%2e/x`, `/admin.html` and `/administrator` never serve a file outside the admin build, and `/administrator` still belongs to the game app.
- **Deep link and stale build file:** `/admin/anything` serves the admin `index.html`; a missing hashed file such as `/admin/main-old.js` is a 404, not HTML.
- **Names fail:** If `GET /api/admin/general-names` fails, the panel still shows Generals by their id in Title Case.
- **No storage:** With `localStorage` blocked or empty the app starts in Vietnamese and the language switch still works for the session.

---

### Task 1: General names from the server

**Files:**
- Create: `projects/server/src/admin/generalNames.ts`
- Modify: `projects/protocol/src/admin.ts`, `projects/server/src/http/adminRoutes.ts`
- Test: `projects/server/src/admin/generalNames.spec.ts`, `projects/server/src/http/adminRoutes.spec.ts`

**Interfaces:**
- Consumes: `generalDisplayData(id, locale)` and the General id lists from `content` (`BASE_GENERAL_IDS`, `FIRE_GENERAL_IDS`, `FOREST_GENERAL_IDS`, `MOUNTAIN_GENERAL_IDS`, `WIND_GENERAL_IDS`, `kingdomWarsGeneralRecords()`, `baseGeneralId`).
- Produces: `AdminGeneralNames { names: Record<string, { en: string; vi: string }> }` (protocol); `generalNames(): AdminGeneralNames['names']` (computed once and cached); `GET /api/admin/general-names` answering `AdminGeneralNames`, behind `adminOnly`.

- [ ] **Step 1: Write failing tests.** `generalNames.spec.ts`: `has the English and Vietnamese name of 'cao-cao'` (`{ en: 'Cao Cao', vi: 'Tào Tháo' }`), `has a non-empty name in both languages for every General the game can deal` (every id from the content lists above, plus every Kingdom Wars id as it is stored in a seat result), `is computed once` (same object twice). In `adminRoutes.spec.ts`: `general-names answers the names with the admin cookie, 401 without it or with a player session, and 404 when no admin is configured`.
- [ ] **Step 2: Run** `npx jest projects/server/src/admin/generalNames.spec.ts projects/server/src/http/adminRoutes.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `generalNames()` and the route; add the type to `admin.ts`. The builder reads how a seat result stores a Kingdom Wars General id (`isKingdomWarsGeneralId`, `baseGeneralId`) and covers both forms.
- [ ] **Step 4: Run** the same command, then `npx jest --selectProjects server`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(server): admin general names route`.

### Task 2: Serve the admin app at /admin

**Files:**
- Modify: `projects/server/src/config.ts`, `projects/server/src/http/staticFiles.ts`, `projects/server/src/http/app.ts`, `projects/server/src/server.ts`
- Test: `projects/server/src/config.spec.ts`, `projects/server/src/http/staticFiles.spec.ts`, `projects/server/src/http/adminStatic.spec.ts` (new)

**Interfaces:**
- Produces: `ServerConfig.adminStaticDir: string | null` (env `ADMIN_STATIC_DIR`); `createStaticHandler(staticDir: string, options?: { prefix?: string }): Promise<StaticHandler>` (the prefix, for example `/admin`, is stripped from the request path before the file lookup); `AppDeps.adminStaticDir?: string | null`.
- Rule: A GET or HEAD for `/admin` or `/admin/...` is the admin app's when the admin is configured and `adminStaticDir` is set, and a 404 JSON `not_found` otherwise. Every other non-API path is the game app's, as today.

- [ ] **Step 1: Write failing tests.**
  - `config.spec.ts`: `reads ADMIN_STATIC_DIR, and null when unset` (the default config equals today's plus `adminStaticDir: null`).
  - `staticFiles.spec.ts`: `with a prefix, serves a file under it, the index for a deep link, and 404 for a missing file with an extension`, and `never serves a file outside the folder` (`/admin/../x`, `/admin/%2e%2e/x`).
  - `adminStatic.spec.ts` (temp folders with an `index.html` and `main-abc.js` for each app): `/admin and /admin/deep/link serve the admin index`, `/admin/main-abc.js serves the file`, `/admin/main-old.js is 404 JSON`, `/rooms still serves the game index`, `/administrator serves the game index (Review Focus 2)`, `/admin.html serves the game index`, `with no admin configured, /admin and /admin/x are 404 JSON and never the game index (Review Focus 1)`, `with an admin but no ADMIN_STATIC_DIR, /admin is 404 JSON`, and `/api/admin/users is unaffected`.
- [ ] **Step 2: Run** `npx jest projects/server/src/http projects/server/src/config.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the config field, the `prefix` option, and the not-found handler rule in `app.ts` (a second static handler for the admin build, created only when both the admin and its folder are set). `server.ts` passes `config.adminStaticDir`.
- [ ] **Step 4: Run** the same command, then `npx jest --selectProjects server`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(server): serve the admin app at /admin`.

### Task 3: The admin project, scaffolded

**Files:**
- Create: `projects/admin/tsconfig.app.json`, `tsconfig.spec.json`, `proxy.conf.json`, `src/index.html`, `src/main.ts`, `src/styles.css`, `src/app/app.ts`, `src/app/app.config.ts`, `jest.setup.admin.ts` (repo root, next to `jest.setup.app.ts`)
- Modify: `angular.json`, `jest.config.js`, `eslint.config.js`, `package.json`
- Test: `projects/admin/src/app/app.spec.ts`

**Interfaces:**
- Produces: an Angular project `admin` (application builder; output `dist/admin/browser`), npm scripts `build:admin` (`ng build admin`) and `admin:web` (`ng serve admin --port 4202`, proxy `/api` to `http://localhost:4201`), `build` also running `build:admin`, `typecheck` also checking the admin app and spec tsconfigs, a Jest project `admin` (jest-preset-angular, jsdom, zoneless setup, `protocol` mapped like the app project), and the root component `App` (selector `adm-root`).

- [ ] **Step 1: Write the failing test** `app.spec.ts`: `renders the title bar with the name Admin`.
- [ ] **Step 2: Scaffold** the project as above. `index.html` has `lang="vi"`, `<base href="/admin/">`, a viewport meta, `<meta name="robots" content="noindex">`, an inline SVG favicon as a data URL, and no manifest. Production budgets: initial 250kB warning, 500kB error. The lint override for `projects/admin/**`: component selector prefix `adm`, and `no-restricted-imports` for `content`, `engine`, `bots`, `@angular/material*` and any relative path into `projects/app`.
- [ ] **Step 3: Run** `npx jest --selectProjects admin`, `npm run typecheck`, `npm run build:admin` and `npm run lint`. Expected: PASS, and `dist/admin/browser/index.html` exists.
- [ ] **Step 4: Verify the lint rule bites:** Temporarily add `import 'content';` to `app.ts`, run `npx eslint projects/admin`, expect an error naming the rule, then remove the line.
- [ ] **Step 5: Commit** `feat(admin): scaffold the separate admin app`.

### Task 4: i18n, API client and sign-in

**Files:**
- Create: `projects/admin/src/app/i18n/{messages.ts,en.ts,vi.ts,i18n.service.ts,t.pipe.ts}`, `api.ts`, `shell.ts`, `sign-in.ts`
- Modify: `projects/admin/src/app/app.ts`
- Test: `i18n.service.spec.ts`, `api.spec.ts`, `sign-in.spec.ts`, `app.spec.ts`

**Interfaces:**
- Produces:
  - `I18n` (root service): `locale: Signal<'vi' | 'en'>`, `setLocale(code)`, `t(key: MessageKey, params?: Record<string, string | number>): string`; `TPipe` (`| t`).
  - `AdminApi` (root service): `users(): Promise<AdminUserRow[]>`, `profile(userId, mode)`, `games(userId)`, `generalNames(): Promise<AdminGeneralNames['names']>`, `signIn(body)`, `signOut()`, errors as `ApiError { code, message, status }`.
  - `App` states: `loading | signIn | unavailable | ready`. `Shell` (`adm-shell`): title bar, language switch, Sign Out. `SignIn` (`adm-sign-in`): username and password, error text.

- [ ] **Step 1: Write failing tests.**
  - `i18n.service.spec.ts`: `starts in Vietnamese, also when localStorage throws (Review Focus 5)`, `remembers the choice in localStorage`, `t fills {placeholders}`, and `en and vi have exactly the same keys`.
  - `api.spec.ts` (HttpTestingController): each call hits its URL with the right method, body and query, and a failed call becomes an `ApiError` (with `status: 0` for a network error).
  - `sign-in.spec.ts` (English, then Vietnamese): labels, a refused sign-in shows "Username or password is incorrect" (`invalid_credentials`), a rate limit shows the server-code text, the button is disabled until both fields are filled, and the password field is cleared after a sign-in.
  - `app.spec.ts`: `shows the form when the first users call answers 401, "Admin is not available" on 404, and the dashboard slot when it answers`, `Sign Out returns to the form and calls signOut`, and `the language switch changes the text and has no Sign Out while signed out`.
- [ ] **Step 2: Run** `npx jest --selectProjects admin`. Expected: FAIL.
- [ ] **Step 3: Implement.** Port the sign-in flow and error mapping from `projects/app/src/app/admin/admin-page.ts` and `auth/auth.service.ts` (`toApiError`) without importing them. Catalog keys (English Title Case labels, Vietnamese drafts in sentence case) for: title, username, password, sign in, sign out, language names, invalid credentials, unavailable, generic errors (`not_signed_in`, `rate_limited`, `internal`, network), copying the game's wording where it exists.
- [ ] **Step 4: Run** `npx jest --selectProjects admin`, `npm run typecheck`, `npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): shell, language switch, API client and sign-in`.

### Task 5: The dashboard table

**Files:**
- Move (git mv): `projects/app/src/app/admin/admin-table.ts` and `admin-table.spec.ts` to `projects/admin/src/app/table.ts` and `table.spec.ts`
- Create: `projects/admin/src/app/dashboard.ts`, `dashboard.css`
- Modify: `projects/admin/src/app/app.ts`, `i18n/en.ts`, `i18n/vi.ts`
- Test: `table.spec.ts`, `dashboard.spec.ts`

**Interfaces:**
- Consumes: `AdminApi.users()` (Task 4), `AdminUserRow` (protocol).
- Produces: `filterUsers`, `sortUsers`, `sortRecords` and their types (as built today); `Dashboard` (`adm-dashboard`): input `users: AdminUserRow[]`, signal `selected: AdminUserRow | null`, the 15 columns of the spec, a Registered/Guest/All filter, sortable headers, the count line, the empty state, and row selection with a click or Enter or Space (highlight, `tabindex="0"`).

- [ ] **Step 1: Move and adapt the tests.** Port `admin-page.spec.ts`'s table cases into `dashboard.spec.ts` (headers in both languages, default sort by Last Seen newest first, guest email blank, win rate dash, filter and count, header sort and reverse, empty state, row selection by click and keys). Keep `table.spec.ts` as moved.
- [ ] **Step 2: Run** `npx jest --selectProjects admin`. Expected: FAIL.
- [ ] **Step 3: Implement** `Dashboard` in plain HTML and CSS (a `<table>` in an overflow wrapper, a segmented filter made of buttons with `aria-pressed`). Port the catalog keys and wording from the game's `admin.*` entries.
- [ ] **Step 4: Run** `npx jest --selectProjects admin`, `npm run typecheck`, `npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): the dashboard table`.

### Task 6: The detail panel

**Files:**
- Create: `projects/admin/src/app/detail.ts`, `detail.css`, `stats-view.ts`, `stats-view.css`
- Modify: `projects/admin/src/app/dashboard.ts`, `app.ts`, `i18n/en.ts`, `i18n/vi.ts`
- Test: `detail.spec.ts`, `stats-view.spec.ts`

**Interfaces:**
- Consumes: `AdminApi.profile`, `AdminApi.games`, `AdminApi.generalNames` (Task 4), `AdminProfile`, `AdminGameRow` (protocol), `sortRecords` (Task 5).
- Produces:
  - `StatsView` (`adm-stats-view`): input `stats: AdminProfile`, `names: Record<string, { en: string; vi: string }>`. It renders the Profile's content without pictures: the tiles (Games, Wins, Losses, Win Rate, No Result when above 0), the streak line, Recent Form chips, By Force, Most Played Generals, By Game Mode, and By General (every General, sortable).
  - `Detail` (`adm-detail`): input `user: AdminUserRow`, output `closed`. Tabs Stats and History, the All/Solo/Online filter, a Close button and Escape, and the History table.
  - A General's name is `names[id][locale]`, else the id in Title Case (Review Focus 4). A deck's name and a Force's name come from the admin catalogs.

- [ ] **Step 1: Write failing tests.** Port `admin-user-detail.spec.ts` to `detail.spec.ts` and the Profile content cases to `stats-view.spec.ts`: header with name, kind and email; the filter refetching with the mode; By Game Mode rows; By General with more than ten rows and a sortable header; History rows newest first with date, mode, result, Generals and players, and no link; empty states without an error; a failed request shown only on its own tab, even after the filter changes; a slow answer for the previous user never replacing the current one; names from the names map, and `falls back to the id in Title Case when the names request fails or has no entry`; and the Vietnamese headings.
- [ ] **Step 2: Run** `npx jest --selectProjects admin`. Expected: FAIL.
- [ ] **Step 3: Implement.** Keep the `profileSeq` and `gamesSeq` request guards and the split `profileError` and `gamesError` from the game-app version. The dashboard loads the General names once after the list and passes them down; a failure leaves an empty map.
- [ ] **Step 4: Run** `npx jest --selectProjects admin`, `npm run typecheck`, `npm run lint`, `npm run build:admin`. Expected: PASS, and the production build has no budget error.
- [ ] **Step 5: Commit** `feat(admin): the user detail panel`.

### Task 7: Remove it from the game app, and wire the build

**Files:**
- Delete: `projects/app/src/app/admin/` (every file), the `webOnly` guard and its spec
- Modify: `projects/app/src/app/app.routes.ts`, `projects/app/src/app/i18n/en.ts`, `i18n/vi.ts`, `Dockerfile`, `.env.example`, `docs/deployment.md`, `docs/architecture/backend.md`, `docs/architecture/frontend.md` (only if it mentions admin), `projects/server/README.md`

- [ ] **Step 1: Write the failing check:** In `app.routes` there is no `admin` route; add `the game app has no admin route` to an existing routes spec (or a new `app.routes.spec.ts`) asserting `routes.some((r) => r.path === 'admin')` is false.
- [ ] **Step 2: Run** `npx jest --selectProjects app -- projects/app/src/app/app.routes`. Expected: FAIL.
- [ ] **Step 3: Remove** the route, the folder, the guard, and every `admin.*` key from the game's `en.ts` and `vi.ts`. Run `grep -rn "admin" projects/app/src` and clear what is left (only unrelated words may remain).
- [ ] **Step 4: Wire the image and docs:** the `Dockerfile` builds `ng build admin` too, copies `dist/admin/browser` and sets `ADMIN_STATIC_DIR=/app/dist/admin/browser`; `.env.example` gets a commented `ADMIN_STATIC_DIR` and the local dev note (`npm run admin:web`); `docs/deployment.md` and `docs/architecture/backend.md` describe the separate app, the three variables that turn it on, `/admin` answering 404 otherwise, and the General-names route; the README layout lists `projects/admin`. Remove the "Web version only" note.
- [ ] **Step 5: Run** `npx jest --selectProjects app`, `npm run i18n:status`, `npm run verify`, `npm test` and `npm run test:db`. Expected: PASS.
- [ ] **Step 6: Commit** `feat: move the admin dashboard out of the game app`.

### Task 8: A real run

- [ ] **Step 1: Dev:** Start `npm start` (game and API) and `npm run admin:web`. Open `http://localhost:4202/admin/`, sign in with the local admin from `.env`, open a user, switch the language, sign out. Check: the page has only the admin title bar, no game toolbar, menus, sound or art controls.
- [ ] **Step 2: Built:** Run `npm run build:app` and `npm run build:admin`. Start the server with `STATIC_DIR=dist/app/browser`, `ADMIN_STATIC_DIR=dist/admin/browser`, the admin variables and a free port. Open `/admin` (the admin app), `/` (the game), and a deep link such as `/admin/x` (the admin app). With the admin variables unset, `/admin` answers 404.
- [ ] **Step 3: Check** `dist/admin/browser` has no game strings (for example, `grep -l "Tam quốc sát" dist/admin/browser/*.js` finds nothing).
- [ ] **Step 4: Report** what you saw, and say plainly if you did not check something.
