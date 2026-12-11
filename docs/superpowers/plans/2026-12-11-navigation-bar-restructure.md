# Navigation Bar Restructure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the per-deck menus with one Library menu, a remembered mode switch and per-pack tabs, a top-level Art Sets link and one ⚙ Settings menu.

**Architecture:**
- **Library service.** A root `LibraryMode` service reads which modes and packs exist from `content`'s `MODE_REGISTRATIONS` and `PACKS` and remembers the chosen mode in `localStorage`.
- **Shared switch.** One `LibraryModeSwitch` component is used by the Rules shell and by a new `LibraryFrame`, which wraps the Generals and card routes and adds pack tabs.
- **Shell.** The app shell's bar and drawer are rebuilt around these, with a new `SettingsMenu` component.

**Tech Stack:** Angular (standalone components, signals), Angular Material, Jest with `jest-preset-angular`.

**Spec:** `docs/superpowers/specs/2026-12-11-navigation-bar-restructure-design.md`

## Global Constraints

- **Addresses do not change.** `/wiki/<pack-slug>/<page>`, `/wiki/rules/<page>`, `/wiki/rules/identity/<page>`, `/wiki/art-sets`. Every redirect in `wiki.routes.ts` stays, except `/wiki`, which follows the remembered mode.
- **Registry is the only list.** Which packs a mode accepts comes from `MODE_REGISTRATIONS[mode].packIds`. The app's own map holds only UI facts: the pack's address slug and its rules root.
- **Production rule.** A production build offers only modes and packs with `production: true`; a development build offers all. The Library never reads `FEATURE_FLAGS.identity`.
- **Default mode.** `guozhan`. Storage key: `library-mode`. An unavailable stored mode reads as `guozhan` and is not overwritten.
- **Labels.** Mode options use `roomMode.<modeId>`; pack tabs use `setup.deck.<deckId>`.
- **One option.** The switch or the tab row is hidden when there is one option.
- **UI text.** English Title Case for labels. Vietnamese sentence case, draft.
- **New keys.**
  - `nav.library`: "Library" / "Thư viện".
  - `nav.settings`: "Settings" / "Cài đặt".
  - `nav.library.mode`: "Mode" / "Chế độ".
- **Run tests with** `npx jest --selectProjects app <path>` from the repo root. The pre-merge check is `npm run verify`.

## Review Focus

1. **Stored mode no longer offered.** A browser that stored `identity` opens a production build with Identity off: Library links go to Guozhan pages and nothing throws (Task 1 test `reads an unavailable stored mode as guozhan without overwriting it`).
2. **Blocked storage.** `localStorage` throws (private mode): the mode defaults to `guozhan` and choosing still works for the visit (Task 1 test `works when storage throws`).
3. **Deep link to a shared pack.** `/wiki/identity/tools?tab=weapon` opened with remembered `guozhan`: the page stays on Identity Tools, shows the Guozhan option current, and keeps `?tab=` (Task 3 test `keeps the address and its tab on a deep link`).
4. **Pack tab switch drops a stale kind tab.** Going from Kingdom Wars Tools `?tab=x` to Identity drops `?tab=` (Task 3 test `drops ?tab= when the pack changes`).
5. **Old bookmarks.** `/wiki/generals`, `/wiki/default/basic`, `/wiki/alternate/tools`, `/wiki/rules/chains` still land on their pages (Task 3 test `keeps every old address working`).

---

### Task 1: LibraryMode service and the pack map

**Files:**
- Create: `projects/app/src/app/library/library-mode.ts`
- Create: `projects/app/src/app/library/library-mode.spec.ts`
- Modify: `projects/app/src/app/feature-flags.ts`: Add the `productionContent: boolean` flag, `!dev` in `featureFlagsFor`.

**Interfaces:**
- Produces, in `library-mode.ts`:
  - `export type LibraryPage = 'generals' | 'basic' | 'equipment' | 'tools' | 'rules'`
  - `export const LIBRARY_PACKS: Record<string, { slug: string }>`: `{ kingdomWars: { slug: 'kingdom-wars' }, identity: { slug: 'identity' } }`.
  - `export const LIBRARY_RULES_ROOT: Record<string, string>`: `{ guozhan: '/wiki/rules', identity: '/wiki/rules/identity' }`.
  - `@Injectable({ providedIn: 'root' }) export class LibraryMode` with:
    - `readonly modes: readonly string[]` (offered modes, registry order).
    - `readonly mode: Signal<string>` (the remembered mode).
    - `packsFor(modeId: string): readonly string[]` (offered packs, the mode's `packIds` order).
    - `modeForPack(packId: string): string` (the remembered mode if it accepts the pack, else the first offered mode that does).
    - `packForSlug(slug: string): string | undefined`.
    - `remember(modeId: string): void` (ignores a mode not offered).
    - `link(page: LibraryPage, modeId?: string): string`. Rules: the mode's rules root plus `/overview`. Others: `/wiki/<slug of the mode's defaultPackId, or its first offered pack>/<page>`. `modeId` defaults to `mode()`.

- [ ] **Step 1: Write the failing tests** in `library-mode.spec.ts`. Use `TestBed` with `{ provide: FEATURE_FLAGS, useValue: featureFlagsFor(dev) }`, and `localStorage.clear()` in `beforeEach`.
  - `offers both modes in a development build`: `modes` equals `['guozhan', 'identity']`.
  - `offers only production modes and packs in a production build`: With `featureFlagsFor(false)`, `modes` equals `['guozhan']` and `packsFor('guozhan')` equals `['kingdomWars']`. This test reads the registry as it is today. If Identity has been marked production by then, assert against a filtered copy of `MODE_REGISTRATIONS` so the test does not depend on that step.
  - `defaults to guozhan`: `mode()` is `'guozhan'`.
  - `remembers a chosen mode across instances`: `remember('identity')`, then a fresh TestBed gives `mode()` of `'identity'` and `localStorage.getItem('library-mode')` of `'identity'`.
  - `reads an unavailable stored mode as guozhan without overwriting it`: Store `'identity'` in a production build; `mode()` is `'guozhan'` and storage still holds `'identity'`. Also store `'nope'`; `mode()` is `'guozhan'`.
  - `works when storage throws`: Mock `localStorage.getItem` and `setItem` to throw. `mode()` is `'guozhan'`; after `remember('identity')`, `mode()` is `'identity'`.
  - `picks the mode for a pack`: With remembered `guozhan`, `modeForPack('identity')` is `'guozhan'`. With remembered `identity`, `modeForPack('kingdomWars')` is `'guozhan'`.
  - `links each page in a mode`:
    - `link('generals', 'guozhan')` is `'/wiki/kingdom-wars/generals'`.
    - `link('tools', 'identity')` is `'/wiki/identity/tools'`.
    - `link('rules', 'guozhan')` is `'/wiki/rules/overview'`.
    - `link('rules', 'identity')` is `'/wiki/rules/identity/overview'`.

- [ ] **Step 2: Run them to make sure they fail.** Run `npx jest --selectProjects app library-mode`. Expected: FAIL, cannot find module `./library-mode`.

- [ ] **Step 3: Implement** `LibraryMode` and the flag. Follow the storage try/catch pattern of `battlefield-background.service.ts`, and update every `featureFlagsFor` call site's expectations in `feature-flags.spec.ts`.

- [ ] **Step 4: Run them to make sure they pass.** Run `npx jest --selectProjects app library-mode feature-flags`. Expected: PASS.

- [ ] **Step 5: Commit.** Run `git add` on the three files and `feature-flags.spec.ts`, then `git commit -m "Add the Library mode service and pack map"`.

### Task 2: LibraryModeSwitch, used by the Rules shell

**Files:**
- Create: `projects/app/src/app/library/library-mode-switch.ts`
- Create: `projects/app/src/app/library/library-mode-switch.spec.ts`
- Modify: `projects/app/src/app/wiki/rules/rules-shell.ts`: Replace the `.rules-mode` nav with `<app-library-mode-switch>`. Show it from `library.modes.length > 1`, not the `identityOn` flag, and remember the address's mode on every navigation.
- Modify: `projects/app/src/app/wiki/rules/rules-shell.spec.ts`: Selectors `.rules-mode a` become `app-library-mode-switch a`.

**Interfaces:**
- Consumes: `LibraryMode` (`modes`, `remember`).
- Produces: `LibraryModeSwitch`, selector `app-library-mode-switch`.
  - **Inputs:** `links = input.required<Record<string, string>>()` (mode id to address) and `current = input.required<string>()`.
  - **Behavior:** Renders one `<a>` per `LibraryMode.modes` entry, labelled `roomMode.<id>`, with `aria-current="page"` and class `active` on `current`. Clicking calls `remember(id)`. The nav's `aria-label` is `nav.library.mode`. It renders nothing when `modes.length < 2`. It moves the pill styles from `rules-shell.ts`, including the phone sticky rule, which stays in the shell.

- [ ] **Step 1: Write the failing tests.**
  - `library-mode-switch.spec.ts`, `lists the offered modes and marks the current one`: Texts `['Guozhan', 'Identity']`; the current one has `aria-current="page"`.
  - `remembers the mode a person clicks`: Clicking Identity makes `LibraryMode.mode()` return `'identity'`.
  - `shows nothing with one mode`: With `featureFlagsFor(false)` (while Identity is not production), it has no `a` elements.
  - `rules-shell.spec.ts`, `remembers the mode of the Rules page it opens`: After `/wiki/rules/identity/turn`, `mode()` is `'identity'`.

- [ ] **Step 2: Run them to make sure they fail.** Run `npx jest --selectProjects app library-mode-switch rules-shell`. Expected: FAIL.

- [ ] **Step 3: Implement** the switch, and use it in `RulesShell` with `links` built from the existing `guozhanLink()` and `identityLink()`. Keep `RulesMode` as it is (its `keyFor` and `pathFor` callers are unchanged); the shell calls `library.remember(mode.identity() ? 'identity' : 'guozhan')` in an `effect`.

- [ ] **Step 4: Run them to make sure they pass.** Run `npx jest --selectProjects app library-mode-switch rules`. Expected: PASS.

- [ ] **Step 5: Commit** with the message "Share the mode switch between Library pages".

### Task 3: LibraryFrame around the Generals and card pages

**Files:**
- Create: `projects/app/src/app/library/library-frame.ts`
- Create: `projects/app/src/app/library/library-frame.spec.ts`
- Modify: `projects/app/src/app/wiki/wiki.routes.ts`:
  - The `identity` and `kingdom-wars` parents get `loadComponent: LibraryFrame` and `data: { deck, pack }`, where `pack` is the pack id.
  - The `''` redirect becomes `redirectTo: () => inject(Router).parseUrl(inject(LibraryMode).link('generals'))`.

**Interfaces:**
- Consumes: `LibraryMode` (`modeForPack`, `packsFor`, `link`, `remember`), `LIBRARY_PACKS`, `LibraryModeSwitch`.
- Produces: `LibraryFrame`.
  - **Layout:** The switch, then a pack tab row (`nav.library-packs`, one `<a>` per `packsFor(mode)`, labelled `setup.deck.<PACKS[id].deckId>`, `aria-current="page"` on the address's pack, hidden with one pack), then `<router-outlet>`.
  - **Switch links:** A mode that accepts the current pack links to the current address. Any other mode links to `link(<current page>, mode)`.
  - **Pack tab links:** `/wiki/<slug>/<current page>`, with no query parameters, which drops `?tab=`.
  - **On load:** If only one offered mode accepts the address's pack, it calls `remember` with that mode.

- [ ] **Step 1: Write the failing tests** in `library-frame.spec.ts`. Use `RouterTestingHarness` with the real `routes`, as `rules-shell.spec.ts` does.
  - `shows Guozhan with Kingdom Wars and Identity tabs on Kingdom Wars Generals`: On `/wiki/kingdom-wars/generals`, the tab texts are `['Kingdom Wars', 'Identity']`, Kingdom Wars is current, and the switch marks Guozhan.
  - `keeps the address and its tab on a deep link`: On `/wiki/identity/tools?tab=weapon` with remembered `guozhan`, the router URL is unchanged, Guozhan is current and the Identity tab is current.
  - `drops ?tab= when the pack changes`: On `/wiki/kingdom-wars/tools?tab=weapon`, the Identity tab's href is `/wiki/identity/tools`.
  - `switches mode to the new mode's pack when it does not accept this one`: On `/wiki/kingdom-wars/basic`, the Identity switch href is `/wiki/identity/basic`.
  - `hides the tab row with one pack`: With remembered `identity` on `/wiki/identity/generals`, there is no `.library-packs`.
  - `opens /wiki on the remembered mode`: `/wiki` goes to `/wiki/kingdom-wars/generals`; with `identity` remembered, it goes to `/wiki/identity/generals`.
  - `keeps every old address working`, with `it.each`:
    - `/wiki/generals` goes to `/wiki/identity/generals`.
    - `/wiki/default/basic` goes to `/wiki/identity/basic`.
    - `/wiki/dynasty-wars/tools` goes to `/wiki/identity/tools`.
    - `/wiki/alternate/tools` goes to `/wiki/kingdom-wars/tools`.
    - `/wiki/rules/chains` goes to `/wiki/rules/judgment#chains`.

- [ ] **Step 2: Run them to make sure they fail.** Run `npx jest --selectProjects app library-frame`. Expected: FAIL.

- [ ] **Step 3: Implement** `LibraryFrame` and the route changes. Read the page from the child route's last URL segment, as `RulesMode.page` does.

- [ ] **Step 4: Run them to make sure they pass.** Run `npx jest --selectProjects app library-frame wiki`. Expected: PASS, including `wiki-pages.spec.ts` and `wiki.vi.spec.ts`. If any wiki test pinned the old `/wiki` target, update it to the remembered-mode target.

- [ ] **Step 5: Commit** with the message "Add mode and pack tabs to the Generals and card pages".

### Task 4: SettingsMenu

**Files:**
- Create: `projects/app/src/app/settings-menu.ts`
- Create: `projects/app/src/app/settings-menu.spec.ts`
- Modify: `projects/app/src/app/i18n/en.ts` and `vi.ts`: Add the three new keys (Global Constraints).

**Interfaces:**
- Produces: `SettingsMenu`, selector `app-settings-menu`.
  - **The button:** A `mat-icon-button` (`settings` icon, `aria-label` and `title` `nav.settings`).
  - **The menu, in order:**
    1. **Battlefield** submenu, only when `BattlefieldBackgrounds.available()`. The current choice is marked as today.
    2. **Background Music** and **Sound Effect** items. These are `menuitemcheckbox` items with today's classes `music-toggle` and `effects-toggle`.
    3. **Playback Speed** submenu, only when `flags.playbackSettings`. Radio items as today.
    4. **Language** submenu. One item per `LOCALES` entry with its flag and native name, class `lang`, marked current.

- [ ] **Step 1: Write the failing tests** in `settings-menu.spec.ts`.
  - `lists Battlefield, music, sound effects, speed and language in that order when all are on`.
  - `hides Battlefield when no battlefield is on screen, and speed when playback settings are off`.
  - `toggles music and sound effects independently`. Move the existing assertions from `app.spec.ts` "switches the music…" and "switches the sound effects…".
  - `remembers a battlefield choice`. Move it from `app.spec.ts` "has a Battlefield menu…".
  - `changes the language`: Choosing `vi` makes `I18n.locale()` return `'vi'`.

- [ ] **Step 2: Run them to make sure they fail.** Run `npx jest --selectProjects app settings-menu`. Expected: FAIL.

- [ ] **Step 3: Implement** the menu with nested `mat-menu`s (`[matMenuTriggerFor]` on a `mat-menu-item`).

- [ ] **Step 4: Run them to make sure they pass.** Run `npx jest --selectProjects app settings-menu i18n`. Expected: PASS, including the catalog checks.

- [ ] **Step 5: Commit** with the message "Add the Settings menu".

### Task 5: The bar and the drawer

**Files:**
- Modify: `projects/app/src/app/app.html` and `app.ts`:
  - Remove `deckMenus`, `deckActive`, `rulesActive`, the Battlefield, sound and speed controls, `<app-language-switcher>`, the `toggles` template and the palette button.
  - Add the Library menu, Art Sets link and `<app-settings-menu>`.
- Modify: `projects/app/src/app/app.css`: Drop rules for removed classes (`.nav-art-sets`, the deck classes).
- Modify: `projects/app/src/app/app.spec.ts` and `app.vi.spec.ts`.

**Interfaces:**
- Consumes: `LibraryMode.link(page)`, `SettingsMenu`.
- Produces: The bar classes `nav-library` (the Library button) and `nav-art-page`, and the Library menu items `library-<page>`.
  - **Bar, left:** `nav-play` (dev), `nav-online`, `nav-library`, `nav-art-page`, `nav-tutorial`.
  - **Bar, right:** `nav-preview` (dev), `app-settings-menu`, `account` or `sign-in`.
  - **Library active:** `libraryActive` is true for `/wiki/` addresses other than `/wiki/art-sets`.
  - **Phone toolbar:** `nav-menu`, brand, `app-settings-menu`.
  - **Phone drawer, in order:** Play, Online, a Library heading with the five `library-<page>` links, Art Sets, Tutorial, Preview, the account group, Device Info. The drawer drops its Battlefield and Playback Speed groups, since the toolbar's ⚙ holds them (plan call: one place for settings on a phone).

- [ ] **Step 1: Rewrite the bar tests** in `app.spec.ts` and update `app.vi.spec.ts`.
  - **Replace** "has seven items in the bar…": `has five items in the bar: Play Offline, Play Online, Library, Art Sets and Tutorial, each with an icon`.
  - **Replace** the Kingdom Wars and Identity menu tests with `has a Library menu with Generals, Basic Cards, Equipment, Tools and Rules linking to the remembered mode`. Check the hrefs from `link()` for `guozhan`, then for `identity` after `remember('identity')`.
  - **Replace** the Rules link test with `marks Library active on Generals, card and Rules pages but not on Art Sets`.
  - **Replace** "puts Battlefield, the account, the language menu and the Sound menu on the right…": `puts Preview, Settings and the account on the right, in that order`.
  - **Delete** the Sound and language tests now covered in `settings-menu.spec.ts`, the palette-button tests, and "keeps the language menu out of the drawer…".
  - **Phone:** `shows the menu button, the title and Settings in the bar, and no links`, and `opens a drawer with Play, Online, the Library links, Art Sets and Tutorial`.

- [ ] **Step 2: Run them to make sure they fail.** Run `npx jest --selectProjects app src/app/app`. Expected: FAIL on the new assertions.

- [ ] **Step 3: Implement** the template and the component changes.

- [ ] **Step 4: Run them to make sure they pass.** Run `npx jest --selectProjects app src/app/app`. Expected: PASS.

- [ ] **Step 5: Commit** with the message "Restructure the navigation bar around Library and Settings".

### Task 6: The art set picker on the Art Sets page

**Files:**
- Create: `projects/app/src/app/wiki/art-set-picker.ts`: The radio list moved from `ArtSetsDialog` (sets, coverage and previews; `REPRESENTATIVES`), without the dialog chrome.
- Modify: `projects/app/src/app/wiki/wiki-art-sets.ts`: Render `<app-art-set-picker>` above the tabs when `ArtSets.multiple`.
- Delete: `projects/app/src/app/art-sets-dialog.ts`, `art-sets-dialog.spec.ts`, the `openArtSetsDialog` import and `artSetsOffered` in `app.ts`, and the keys `artSets.browse`, `artSets.title` and `artSets.done` from `en.ts` and `vi.ts` (check each with `grep` first; keep any still used).
- Test: Move `art-sets-dialog.spec.ts`'s picker cases into `projects/app/src/app/wiki/art-set-picker.spec.ts`.

- [ ] **Step 1: Write the failing tests.**
  - `art-set-picker.spec.ts`: The moved cases (one radio per set, coverage text, choosing sets `ArtSets.global()`).
  - `wiki-art-sets.spec.ts`: `shows the picker above the tabs when more than one set ships`, and `shows no picker with one set` (use `fakeCatalog` and `soloCatalog` from `art-sets.testing.ts`).

- [ ] **Step 2: Run them to make sure they fail.** Run `npx jest --selectProjects app art-set`. Expected: FAIL.

- [ ] **Step 3: Implement** the picker and the page change, and delete the dialog.

- [ ] **Step 4: Run the tests and the checks.** Run `npx jest --selectProjects app art-set i18n src/app/app`, then `npm run lint && npm run typecheck`. Expected: PASS, with no unused-import errors.

- [ ] **Step 5: Commit** with the message "Move the art set picker onto the Art Sets page".

### Task 7: Docs and the full check

**Files:**
- Modify: `docs/architecture/frontend.md`:
  - **Line 14:** The shell now has the Library menu, Settings menu and Art Sets link.
  - **"Wiki" section:** Covers `LibraryFrame`, `LibraryModeSwitch`, `LibraryMode`, the remembered mode and the production rule.
  - **Art Sets "Picker" bullet:** The picker is on the page now.
  - **Phone drawer bullets:** Settings moved to ⚙.
- Modify: `docs/superpowers/specs/2026-12-11-navigation-bar-restructure-design.md`. Note the two plan calls:
  - `RulesMode` stays as it is beside `LibraryMode`.
  - The drawer has no Settings group.

- [ ] **Step 1: Update the docs.** Follow the `CLAUDE.md` documentation style.
- [ ] **Step 2: Run the full check.** Run `npm test -- --selectProjects app`, then `npm run verify`. Expected: Both pass.
- [ ] **Step 3: Commit** with the message "Document the Library navigation".
