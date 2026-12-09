# Admin Generals and Modes pages implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Generals page and a Modes page to the admin app, with stats across all users, and show Generals with their classic picture everywhere the admin app shows one.

**Architecture:** The server aggregates every human seat result (the rows it already reads for the user list) into per-General and per-mode totals, and adds each General's classic picture URL to the names it already sends. The admin app gets a title-bar nav, two routed pages, and a small picture component.

**Tech Stack:** Fastify, TypeBox, Angular router and signals, Jest.

**Spec:** `docs/superpowers/specs/2026-12-07-admin-dashboard-design.md` (section "Generals and Modes pages"). It builds on `2026-12-08-admin-separate-app.md` and `2026-12-09-admin-user-page.md`, already built on this branch.

## Global Constraints

- **Still separate:** `projects/admin` imports only `@angular/*`, `rxjs` and `protocol`. Pictures are plain URLs from the server, never an import of `content`.
- **Classic art only:** The server makes each picture URL with `generalSkinUrl(id)` from `content`, whose default is the `classic` set. Nothing in the admin app picks a set.
- **Same rules:** Win, loss and win-rate rules and the Solo/Online filter come from `projects/server/src/profile/stats.ts` (`Tally`, `filterByMode`). Win rate is `wins / (wins + losses)`, null when 0.
- **Routes:** `GET /api/admin/generals?mode=all|solo|online` and `GET /api/admin/modes?mode=...`, behind the admin cookie; a bad `mode` answers 400.
- **Admin app routes:** `generals` and `modes`, under the `/admin/` base.
- **Languages:** English and Vietnamese, Vietnamese the default. English labels are Title Case and sentences are sentence case; Vietnamese is sentence case with "Tướng" capitalized. New Vietnamese is a draft. `en` and `vi` keep the same keys.
- **Docs style:** Bullets, bold key terms, every sentence and list item capitalized.
- **Checks:** `npm test`, `npm run test:db`, `npm run verify` and `npm run lint` pass at the end.

## Review Focus

- **No picture:** A General whose picture URL is null, or whose image fails to load, shows its name alone, with no broken-image icon.
- **Filter:** On the Solo filter a General played only online is not listed, and the numbers recount.
- **Distinct counting:** Players counts distinct users, and a mode's Games counts distinct games (one game with two human seats is 1 game and 2 players).
- **Both id forms:** `kingdomWars:liu-bei` and `liu-bei` are separate rows with the right Mode label, and an unknown deck shows as its raw id.
- **Classic only:** The URL the server sends is the classic portrait, and the admin app still works when `/images` answers 404.
- **Signed out:** `/admin/generals` and `/admin/modes` show the sign-in form first, then the page.

---

### Task 1: Totals and pictures from the server

**Files:**
- Modify: `projects/protocol/src/admin.ts`, `projects/server/src/profile/stats.ts`, `projects/server/src/admin/adminService.ts`, `projects/server/src/admin/generalNames.ts`, `projects/server/src/http/adminRoutes.ts`
- Test: `projects/server/src/profile/stats.spec.ts`, `projects/server/src/admin/adminService.spec.ts`, `projects/server/src/admin/generalNames.spec.ts`, `projects/server/src/http/adminRoutes.spec.ts`

**Interfaces:**
- Consumes: `ProfileGameRow` (with `deck`, `visibility`), `GameRepository.listAllSeatResults()`, `filterByMode`, `Tally`, `deckIdOf` and `DECK_IDS` from `content`, `generalSkinUrl` from `content`.
- Produces:
  - Protocol: `AdminGeneralNames.names` values become `{ en: string; vi: string; image: string | null }`; `AdminGeneralTotal extends WinLoss { generalId: string; players: number }`; `AdminModeTotal { deck: string; games: number; players: number; wins: number; losses: number; winRate: number | null }`; `AdminGeneralsResponse { mode: ProfileMode; generals: AdminGeneralTotal[] }`; `AdminModesResponse { mode: ProfileMode; modes: AdminModeTotal[] }`.
  - `stats.ts`: `computeGeneralTotals(rows: ProfileGameRow[], mode: ProfileMode): AdminGeneralTotal[]` (a General counts once per seat result that used it, main or deputy, never shown skipped; sorted by games, then wins, then id) and `computeModeTotals(rows: ProfileGameRow[], mode: ProfileMode): AdminModeTotal[]` (deck via `deckIdOf`; `games` is distinct `gameId`; sorted by games, then `DECK_IDS` order).
  - `AdminService.generalTotals(mode: ProfileMode): Promise<AdminGeneralsResponse>` and `AdminService.modeTotals(mode: ProfileMode): Promise<AdminModesResponse>`.
  - Routes `GET /api/admin/generals` and `GET /api/admin/modes`.

- [ ] **Step 1: Write failing tests.**
  - `stats.spec.ts`: `generalTotals counts players as distinct users and games as seat results, main and deputy alike`, `generalTotals skips a General that was never shown`, `generalTotals follows the mode filter, and a General played only online is gone from solo (Review Focus 2)`, `generalTotals keeps kingdomWars:x and x as separate rows (Review Focus 4)`, `generalTotals sorts by games, then wins, then id`, `modeTotals counts one game with two human seats as 1 game and 2 players, with both results in wins and losses (Review Focus 3)`, `modeTotals reads a row with no deck as the default deck, and orders equal games by deck order`.
  - `generalNames.spec.ts`: `gives 'cao-cao' the classic portrait URL, starting with /images/generals/skins/classic/`, `gives a Kingdom Wars id the portrait of its base General`, and `every name has an image that is a string or null`.
  - `adminService.spec.ts`: `generalTotals and modeTotals read every user's seat results, guests included`, `both follow the mode`.
  - `adminRoutes.spec.ts`: `generals and modes answer the totals with the admin cookie, and follow ?mode`, `a bad mode answers 400`, `both answer 401 without the cookie, with an unknown one and with a player session only`, `both are 404 when no admin is configured`, and the names test now expects `image`.
- [ ] **Step 2: Run** `npx jest projects/server/src`. Expected: FAIL.
- [ ] **Step 3: Implement** the types, the two functions in `stats.ts` (reusing `Tally` for wins and losses), the service methods, the names' `image` (`generalSkinUrl(id)`, which is the classic art by default), and the routes with `ProfileQuerySchema`.
- [ ] **Step 4: Run** `npx jest --selectProjects server`, `npm run typecheck`, `npx eslint projects/server projects/protocol`, `npm run test:db`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(server): totals per General and per mode, and classic pictures`.

### Task 2: Pictures in the admin app

**Files:**
- Create: `projects/admin/src/app/general-picture.ts`, `general-picture.css`, `general-picture.spec.ts`
- Modify: `projects/admin/src/app/names.ts`, `stats-view.ts`, `stats-view.css`, `user-page.ts`, `user-page.css`, `projects/admin/proxy.conf.json`, and the specs that build General names (`directory.spec.ts`, `dashboard.spec.ts`, `stats-view.spec.ts`, `user-page.spec.ts`, `app.spec.ts`)

**Interfaces:**
- Consumes: `AdminGeneralNames['names']` with `image` (Task 1).
- Produces:
  - `generalImage(names: GeneralNames, id: string): string | null` in `names.ts` (null for an id with no entry).
  - `GeneralPicture` (`adm-general-picture`): inputs `src: string | null` and `alt: string`; renders a small `<img loading="lazy">` with the `alt`, and nothing at all when `src` is null or the image fails to load (Review Focus 1).
  - Pictures beside the General's name in the stats view's Most Played Generals and By General tables, and in the user page's History Generals cell (the cell's text stays "Cao Cao, Zhang Liao").
  - `/images` forwarded in `proxy.conf.json` to `http://localhost:4200`.

- [ ] **Step 1: Write failing tests.**
  - `general-picture.spec.ts`: `shows an image with the alt text and lazy loading`, `shows nothing for a null src`, `hides itself when the image fails to load, leaving no broken image (Review Focus 1)`.
  - `stats-view.spec.ts`: `shows a picture beside each General's name in Most Played Generals and By General, and none for a General without one`.
  - `user-page.spec.ts`: `shows a picture for each General in the History, with the cell text unchanged`.
  - Update the name fixtures in the other specs to the new shape (`image: null` or a URL), so typecheck stays green.
- [ ] **Step 2: Run** `npx jest --selectProjects admin`. Expected: FAIL.
- [ ] **Step 3: Implement** the component, `generalImage`, the template changes (an inline-flex cell with the picture and the name), and the proxy entry.
- [ ] **Step 4: Run** `npx jest --selectProjects admin`, `npm run typecheck`, `npm run lint`, `npm run build:admin`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): classic pictures for Generals`.

### Task 3: The nav and the two pages

**Files:**
- Create: `projects/admin/src/app/generals-page.ts`, `generals-page.css`, `modes-page.ts`, `modes-page.css`, their specs
- Modify: `projects/admin/src/app/routes.ts`, `shell.ts`, `shell.css`, `api.ts`, `api.spec.ts`, `app.spec.ts`, `i18n/en.ts`, `i18n/vi.ts`

**Interfaces:**
- Consumes: `AdminApi` and `Directory` (existing), `GeneralPicture` and `generalImage` (Task 2), `AdminGeneralsResponse`, `AdminModesResponse` (Task 1).
- Produces:
  - `AdminApi.generals(mode: ProfileMode): Promise<AdminGeneralTotal[]>` and `AdminApi.modes(mode: ProfileMode): Promise<AdminModeTotal[]>`.
  - Routes `generals` (`GeneralsPage`) and `modes` (`ModesPage`).
  - `Shell` shows, when `signedIn`, a `<nav>` (aria-label from `admin.nav.aria`) with links Users (`/`), Generals (`/generals`), Modes (`/modes`), the current one marked `aria-current="page"`; Users counts as current on `/` and on `/users/...`.
  - `GeneralsPage`: All/Solo/Online filter (refetches), count line, a table with Picture and Name, Mode, Players, Games, Wins, Losses, Win Rate, sortable by every column (Name by the displayed name in the language), default Games descending, an empty state, its own loading and error text.
  - `ModesPage`: the same filter, a table with Mode, Games, Players, Wins, Losses, Win Rate, sortable, default Games descending, the note under the table, an empty state, loading and error.
  - New keys: `admin.nav.aria`, `admin.nav.users`, `admin.nav.generals`, `admin.nav.modes`, `admin.generals.title`, `admin.generals.count`, `admin.generals.empty`, `admin.modes.title`, `admin.modes.note`, `admin.modes.empty`. English: "Sections", "Users", "Generals", "Modes", "Generals", "{count} Generals played", "No Generals played yet", "Modes", "Wins and losses count every human player's result, so a game with several people adds several", "No finished games yet". Vietnamese drafts, sentence case, take the existing wording for Tướng and chế độ chơi. Reuse `admin.col.*`, `admin.detail.mode*`, `admin.detail.players`, `admin.detail.general`, `admin.deck.*`, `admin.detail.loading`.

- [ ] **Step 1: Write failing tests.**
  - `app.spec.ts`: `shows the nav, Users, Generals and Modes, only when signed in`, `marks the current page with aria-current, and Users on a user's page`, `a signed-out visit to /generals and /modes shows the form, then the page (Review Focus 6)`.
  - `api.spec.ts`: `generals and modes call their URLs with the mode`.
  - `generals-page.spec.ts`: `lists the Generals with picture, name, Mode, Players, Games, Wins, Losses and Win Rate`, `labels the Mode from the id's kingdomWars: prefix, and keeps both id forms as separate rows (Review Focus 4)`, `the filter refetches with the mode, and the rows follow`, `sorts by each column and a second click reverses it`, `shows the count line`, `shows the empty state`, `shows its error`, `a General with no picture shows its name alone`, `is in Vietnamese`.
  - `modes-page.spec.ts`: `lists the modes with name, Games, Players, Wins, Losses and Win Rate`, `an unknown deck shows as its raw id (Review Focus 4)`, `the filter refetches`, `sorts`, `shows the note, the empty state and its error`, `is in Vietnamese`.
- [ ] **Step 2: Run** `npx jest --selectProjects admin`. Expected: FAIL.
- [ ] **Step 3: Implement** the API calls, routes, nav (`RouterLink`, no `routerLinkActive` needed if `aria-current` is computed from the router's URL), the two pages and the keys.
- [ ] **Step 4: Run** `npx jest --selectProjects admin`, `npm run typecheck`, `npm run lint`, `npm run build:admin`. Expected: PASS, no budget error.
- [ ] **Step 5: Commit** `feat(admin): Generals and Modes pages`.

### Task 4: Docs and a real run

**Files:**
- Modify: `docs/architecture/backend.md`

- [ ] **Step 1: Document** in the "Admin dashboard" section: the two routes, the nav and pages, that pictures are classic-only URLs from the names route, that `/images` is the game's folder on the same origin (and forwarded in dev), and the counting notes.
- [ ] **Step 2: Run** `npm run verify`, `npm test`, `npm run test:db` and `npm run lint`. Expected: PASS.
- [ ] **Step 3: Run it for real** (dev servers: the API, the game on 4200 for `/images`, and `npm run admin:web`): open Generals and Modes from the nav, check pictures show, change the filter, sort a column, open a user's page and check the General pictures there. Then build both apps and start the Node server with `ADMIN_STATIC_DIR`; check an image URL answers 200 from it and `/admin/generals` loads. Say plainly what you did not check.
- [ ] **Step 4: Commit** `docs: the admin Generals and Modes pages`.
