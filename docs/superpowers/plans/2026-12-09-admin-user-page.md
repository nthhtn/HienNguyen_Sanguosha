# Admin user page implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Open a user's stats on a page of their own in the admin app (`/admin/users/<id>`), with the stats and the History on one page, instead of in a side panel with tabs.

**Architecture:** A small Angular router in `projects/admin`. A root `Directory` service holds the user list and the General names, so the list, the user page and Back share them. The panel component is replaced by a routed `UserPage`.

**Tech Stack:** Angular router (standalone, `withComponentInputBinding`), signals, Jest.

**Spec:** `docs/superpowers/specs/2026-12-07-admin-dashboard-design.md` (section "A page per user"). It builds on `2026-12-08-admin-separate-app.md`, already built on this branch.

## Global Constraints

- **Still separate:** `projects/admin` imports only `@angular/*`, `rxjs` and `protocol` (the lint rule stays). `@angular/router` is allowed.
- **Base:** `<base href="/admin/">` stays. Routes are relative to it: `''` (list) and `users/:id`.
- **Languages:** English and Vietnamese, Vietnamese the default. English labels are Title Case, sentences are sentence case. New Vietnamese is a draft. Every key is in both catalogs, and the parity test stays green.
- **Words:** New keys: `admin.page.back` ("Back to Users" / "Quay lại danh sách người dùng"), `admin.page.stats` ("Stats" / "Thống kê"), `admin.page.history` ("History" / "Lịch sử"), `admin.page.notFound` ("User not found" / "Không tìm thấy người dùng"). Removed with the panel: `admin.detail.close`, `admin.detail.tabs`, `admin.detail.tab.stats`, `admin.detail.tab.history`.
- **Docs style:** Bullets, bold key terms, every sentence and list item capitalized.
- **Checks:** `npm test`, `npm run verify` and `npm run lint` pass at the end.

## Review Focus

- **Direct link, signed out:** `/admin/users/<id>` shows the sign-in form, and after signing in shows that user's page (not the list).
- **Unknown id:** An id not in the list shows "User not found" with a Back link, makes no profile or games request, and never throws.
- **Back:** The Back link returns to the list, which shows from memory without a loading flash or a second users request.
- **Switching users:** Moving from one user's page to another's (the route id changes on the same component) never shows the earlier user's data, even when its answer arrives late.
- **Sections apart:** A failed History request leaves the Stats section working, and a failed Stats request leaves History working, each with its own error text.

---

### Task 1: The directory and the user page

**Files:**
- Create: `projects/admin/src/app/directory.ts`, `user-page.ts`, `user-page.css`, `directory.spec.ts`, `user-page.spec.ts`
- Modify: `projects/admin/src/app/i18n/en.ts`, `vi.ts` (add the four page keys; leave the old keys for Task 2)

**Interfaces:**
- Consumes: `AdminApi.generalNames()`, `AdminApi.profile(id, mode)`, `AdminApi.games(id)` (`api.ts`), `StatsView` (`stats-view.ts`), `generalName` and `GeneralNames` (`names.ts`), `errorMsg` (`api.ts`).
- Produces:
  - `Directory` (root service): `users: WritableSignal<AdminUserRow[]>`, `names: WritableSignal<GeneralNames>`, `find(id: string): AdminUserRow | undefined`, `loadNames(): Promise<void>` (a failure leaves the names as they were), `clear(): void` (users and names back to empty).
  - `UserPage` (`adm-user-page`): required input `id: string` (the route param); shows a Back link (`routerLink="/"`), the user's name, kind and email, the All, Solo and Online filter, `<adm-stats-view>`, and the History table. The user comes from `Directory.find(id)`.

- [ ] **Step 1: Write failing tests.**
  - `directory.spec.ts`: `find returns the user with that id, and undefined for another`, `loadNames fills the names, and keeps them when the request fails`, `clear empties the users and the names`.
  - `user-page.spec.ts` (a fake `AdminApi` with `profile` and `games`, `provideRouter([])`, `Directory` filled with users, the `id` set with `componentRef.setInput`): port the cases of `detail.spec.ts`, adapted:
    - `shows a Back to Users link to the list, the user's name, kind and email`; `a guest has no email`.
    - `shows the stats section and the History section on the same page, with no tabs`.
    - `the All, Solo and Online filter refetches the profile with the mode, and does not refetch the games`.
    - `passes the General names from the directory to the stats view and the History`.
    - `History lists games newest first with date, mode, result, Generals and players, and has no link`.
    - `shows the empty states, and no error, for a user with no games (Review Focus 2 of the old plan)`.
    - `a failed Stats request shows its error in the Stats section only, and History still lists the games (Review Focus 5)`; `a failed History request shows its error in the History section only, and Stats still shows, even after the filter changes`.
    - `never lets a slow answer for the previous user replace the current one when the id changes (Review Focus 4)`.
    - `shows "User not found" and a Back link, and calls neither profile nor games, for an id not in the directory (Review Focus 2)`.
    - `is in Vietnamese, in sentence case`.
- [ ] **Step 2: Run** `npx jest --selectProjects admin`. Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** `Directory`, and `UserPage` by adapting `detail.ts`: no tabs, no Close button, no Escape; the History section below the Stats section; `profileError` above the stats, `gamesError` above the History; keep the `profileSeq` and `gamesSeq` guards and the effects keyed on `id` and `mode` (profile) and `id` (games). Add the four keys to both catalogs.
- [ ] **Step 4: Run** `npx jest --selectProjects admin`, `npm run typecheck`, `npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): the user page`.

### Task 2: Routes, and the list navigates to the page

**Files:**
- Create: `projects/admin/src/app/routes.ts`
- Delete: `projects/admin/src/app/detail.ts`, `detail.css`, `detail.spec.ts`
- Modify: `projects/admin/src/app/app.config.ts`, `app.ts`, `dashboard.ts`, `dashboard.css`, `i18n/en.ts`, `i18n/vi.ts`, `app.spec.ts`, `dashboard.spec.ts`

**Interfaces:**
- Consumes: `Directory` and `UserPage` (Task 1).
- Produces:
  - `routes: Routes` = `[{ path: '', pathMatch: 'full', component: Dashboard }, { path: 'users/:id', component: UserPage }, { path: '**', redirectTo: '' }]`; `app.config.ts` provides `provideRouter(routes, withComponentInputBinding())`.
  - `App`: `check()` fills `Directory.users` and calls `Directory.loadNames()`; sign-out calls `Directory.clear()`; the whole template is one `<main>` holding the `@switch`, and the `ready` case holds `<router-outlet />`.
  - `Dashboard`: no inputs; reads `Directory.users`; no `selected`, no panel; a row click, or Enter or Space on a focused row, calls `router.navigate(['users', user.id])` (not when the click was on the name link); the name cell holds `<a [routerLink]="['users', user.id]">` so it opens in a new tab.

- [ ] **Step 1: Write failing tests.**
  - `dashboard.spec.ts`: replace the selection and panel cases with `clicking a row opens that user's page`, `Enter or Space on a focused row opens the page`, `the name is a link to users/<id>`, `a click on the name link opens the page once`, and keep the other cases (headers, order, cells, filter, sort, empty, Vietnamese) reading users from the `Directory`.
  - `app.spec.ts`: `the whole app is inside one main landmark, the sign-in form and the unavailable text included`, `the list shows at '/' once signed in`, `a signed-out visit to /users/<id> shows the form, and after signing in shows that user's page, not the list (Review Focus 1)`, `Back from a user's page shows the list from the directory without calling users again (Review Focus 3)`, `an unknown path goes to the list`, `Sign Out empties the directory`, and keep the earlier App cases.
  - A catalog check: the removed keys are gone and `en` and `vi` still have the same keys.
- [ ] **Step 2: Run** `npx jest --selectProjects admin`. Expected: FAIL.
- [ ] **Step 3: Implement** the router wiring, the `App` and `Dashboard` changes, remove `Detail` and its CSS and spec, the four obsolete keys, and the panel layout and overlay CSS in `dashboard.css`.
- [ ] **Step 4: Run** `npx jest --selectProjects admin`, `npm run typecheck`, `npm run lint`, `npm run build:admin`. Expected: PASS, with no budget error.
- [ ] **Step 5: Commit** `feat(admin): open a user on a page of their own`.

### Task 3: Docs and a real run

**Files:**
- Modify: `docs/architecture/backend.md`

- [ ] **Step 1: Document** in the "Admin app" bullets of `backend.md`: the routes, the user page (stats and History on one page, no panel), the Back behaviour, and that the server already serves the admin index for `/admin/users/<id>`. Remove the "detail panel" wording.
- [ ] **Step 2: Run** `npm run verify`, `npm test` and `npm run lint`. Expected: PASS.
- [ ] **Step 3: Run it for real** (the dev servers: `npm start` and `npm run admin:web`): Open `http://localhost:4202/admin/`, sign in, click a user, and check the URL is `/admin/users/<id>` and the page shows Stats and History together. Use Back, then open a user's URL directly in a fresh load, and a made-up id. Sign out on a user's page. Then build both apps, start the server with `ADMIN_STATIC_DIR`, and load `/admin/users/<id>` directly. Say plainly what you did not check.
- [ ] **Step 4: Commit** `docs: the admin user page`.
