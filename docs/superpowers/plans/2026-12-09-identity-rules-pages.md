# Identity Rules Pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Wiki's Rules section gets a Guozhan | Identity switch and three Identity pages (Overview, Setup and Roles, Winning and Kills), with the shared pages made mode-aware and everything hidden in production.

**Architecture:** One `RulesMode` service reads the URL (`/wiki/rules/identity/...`) and says whether the Identity pages are showing. The Rules shell lists pages per mode and shows the switch only with `FEATURE_FLAGS.identity`. A key with an `.identity` sibling in the catalog is swapped in on an Identity page, so the shared pages keep one copy and Guozhan's text is untouched.

**Tech Stack:** Angular standalone components and signals, the `en.ts` and `vi.ts` catalogs, `content`'s `roleSet`, Jest.

**Spec:** `docs/superpowers/specs/2026-12-09-identity-rules-pages-design.md`. The rule text comes from `docs/superpowers/specs/2026-12-02-identity-mode-design.md` ("Rules").

## Global Constraints

- **Guozhan unchanged:** `rules.en.spec.ts`, `rules.vi.spec.ts`, `rules-scenes.spec.ts` and their snapshots pass without edits.
- **Production gate:** The switch and every `/wiki/rules/identity/**` route follow `FEATURE_FLAGS.identity`. With the flag off, an Identity address redirects to `/wiki/rules/overview`.
- **Layering:** Components hold text and layout. The role table is read from `roleSet(seatCount)` in `content`, never copied.
- **UI text:** English Title Case for names and short labels, sentence case for sentences, keywords capitalized (Lord, Loyalist, Rebel, Traitor, General, HP, Play Phase). Vietnamese is sentence case, and every new string has a Vietnamese draft.
- **Catalogs:** `en.ts` and `vi.ts` keep the same keys (`catalogs.spec.ts`).
- **Docs style:** Bullets, bold key terms and capitalization (`CLAUDE.md`).
- **Branch:** `feat/identity-rules-pages`, based on `origin/claude/identity-mode-game-0664ad`. The agent never merges or pushes to `main`.

## Review Focus

- **Flag off, Identity address:** A direct visit to `/wiki/rules/identity/winning` with the flag off lands on the Guozhan Overview, not a blank page (Task 1).
- **Guozhan stays word for word:** The English and Vietnamese snapshots of the shared pages do not change (Tasks 1, 5).
- **Role table equals the mode:** For 4 to 8 seats the page's counts equal `roleSet(n)`; a seat count outside 4 to 8 is never shown (Task 2).
- **Switch from a page with no twin:** Switching from `/identity/winning` goes to the Guozhan Overview; switching from a shared page keeps the page (Task 1).
- **No Guozhan words on Identity pages:** No Force, Deputy General, Allegiance, reveal or "face down" text on an Identity page, including the shared ones and the Glossary (Task 5).

---

### Task 1: Mode plumbing, routes, shell and switch

**Files:**
- Create: `projects/app/src/app/wiki/rules/rules-mode.ts`, `projects/app/src/app/wiki/rules/rules-mode.spec.ts`
- Modify: `projects/app/src/app/feature-flags.ts`, `projects/app/src/app/wiki/wiki.routes.ts`, `projects/app/src/app/wiki/rules/rules-pages.ts`, `projects/app/src/app/wiki/rules/rules-shell.ts`, `projects/app/src/app/wiki/rules/rules-shell.spec.ts`, `projects/app/src/app/wiki/rules/rich-text.ts`
- Modify: `projects/app/src/app/i18n/en.ts`, `projects/app/src/app/i18n/vi.ts`

**Interfaces:**
- Produces:
  - `identityEnabled: CanActivateFn` in `feature-flags.ts`: `true` with `FEATURE_FLAGS.identity`, else `router.parseUrl('/wiki/rules/overview')`.
  - `RulesMode` (`providedIn: 'root'`) in `rules-mode.ts`: `readonly identity: Signal<boolean>` (true when the router URL starts with `/wiki/rules/identity`), and `keyFor(key: MessageKey): MessageKey`, which returns `` `${key}.identity` `` when `identity()` is true and that key exists in the English catalog, else `key`.
  - `IDENTITY_RULES_PAGES: { path: string; label: MessageKey }[]` in `rules-pages.ts`: Overview, Setup and Roles, Winning and Kills, Turn and Cards, Attack and Defence, Judgment and Chains, Glossary, all under `/wiki/rules/identity/`.
  - Routes `rules/identity/{overview,setup,winning,turn,attack,judgment,glossary}`, guarded by `identityEnabled`. In this task `overview`, `setup` and `winning` point at one placeholder component, replaced in Tasks 2 to 4; `turn`, `attack`, `judgment` and `glossary` reuse the Guozhan components.
  - New keys: `rules.mode.label` ("Rules For"), `rules.identity.group.setup` ("Setup and Roles"), `rules.identity.group.winning` ("Winning and Kills"), and a Vietnamese draft for each.

- [ ] **Step 1: Write the failing tests**
  - `rules-mode.spec.ts`:
    - `identity()` is false on `/wiki/rules/turn` and true on `/wiki/rules/identity/turn`.
    - `keyFor('rules.damage.outText')` returns the key itself in Guozhan mode, and with a test catalog entry that has an `.identity` sibling returns the sibling on an Identity URL.
  - `rules-shell.spec.ts` (new cases, existing ones untouched):
    - With the flag on, `/wiki/rules/identity/turn` lists 7 links in `.rules-index a`, and `/wiki/rules/turn` still lists 6.
    - A `.rules-mode` nav outside `.rules-index` has two links, Guozhan and Identity, and marks the current mode with `aria-current="page"`.
    - With `FEATURE_FLAGS` provided as `featureFlagsFor(false)`, there is no `.rules-mode` nav, and visiting `/wiki/rules/identity/winning` ends at `/wiki/rules/overview`.
    - The switch on `/wiki/rules/identity/winning` links to `/wiki/rules/overview`; on `/wiki/rules/identity/turn` it links to `/wiki/rules/turn`; on `/wiki/rules/glossary` the Identity link goes to `/wiki/rules/identity/glossary`.

- [ ] **Step 2: Run them to see them fail**
  - Run: `npx jest projects/app/src/app/wiki/rules/rules-mode.spec.ts projects/app/src/app/wiki/rules/rules-shell.spec.ts`
  - Expected: FAIL (`RulesMode` and the routes do not exist).

- [ ] **Step 3: Implement**
  - `identityEnabled` next to `offlineOnly` in `feature-flags.ts`.
  - `RulesMode`: a signal of the router's current URL (update on `NavigationEnd`, initial value from `router.url`). `keyFor` checks `` `${key}.identity` in en `` using the English catalog.
  - `rich-text.ts`: resolve the key through `RulesMode.keyFor` before translating, so every rich sentence is mode-aware with no change to a page.
  - `rules-pages.ts`: `IDENTITY_RULES_PAGES` (shared pages reuse the existing label keys).
  - `rules-shell.ts`: pick the page list by `RulesMode.identity()`. Add the `.rules-mode` nav above `.rules-index` (two links styled as a toggle, shown only when `FEATURE_FLAGS.identity`). The Identity link and the Guozhan link go to the same page in the other mode when a twin exists (`turn`, `attack`, `judgment`, `glossary`, `overview`, `setup`), else to that mode's Overview.
  - `wiki.routes.ts`: the `identity` children under `rules`, each with `canActivate: [identityEnabled]`.

- [ ] **Step 4: Run them to see them pass**
  - Run: `npx jest projects/app/src/app/wiki`
  - Expected: PASS, with `rules.en.spec.ts`, `rules.vi.spec.ts` and their snapshots untouched.

- [ ] **Step 5: Commit**

```bash
git add projects/app/src docs/superpowers
git commit -m "feat: Rules mode switch and Identity routes, hidden in production"
```

### Task 2: Identity Setup and Roles page

**Files:**
- Create: `projects/app/src/app/wiki/rules/identity/setup.ts`, `projects/app/src/app/wiki/rules/identity/role-table.spec.ts`, `projects/app/src/app/wiki/rules/identity/identity-pages.en.spec.ts`
- Modify: `projects/app/src/app/wiki/wiki.routes.ts`, `projects/app/src/app/i18n/en.ts`, `projects/app/src/app/i18n/vi.ts`

**Interfaces:**
- Consumes: `roleSet`, `IDENTITY_MIN_SEATS`, `IDENTITY_MAX_SEATS` from `content`; `RichText`; the routes and `IDENTITY_RULES_PAGES` from Task 1.
- Produces: `RulesIdentitySetup` (selector `app-rules-identity-setup`), keys under `rules.identity.setup.*` (lead, roles, table headers and caption, reveal, selection, hp, hand, firstTurn, next).

- [ ] **Step 1: Write the failing tests**
  - `role-table.spec.ts`: Open `/wiki/rules/identity/setup` with the flag on. For `n` in 4 to 8, the table row for `n` has Lord, Loyalist, Rebel and Traitor counts equal to the counts in `roleSet(n)`, and the table has exactly 5 body rows.
  - `identity-pages.en.spec.ts` (shared with Tasks 3 and 4): A `describe.each` over the page names that renders the page and snapshots its headings, paragraphs, list items, table cells and links, as `rules.en.spec.ts` does. Start with `setup`.
  - A content check in the same file: The page text contains "counter-clockwise", "4 cards" and "+1 HP" (the spec's first turn, hand and Lord HP rules), and does not contain "Deputy", "Force" or "face down".

- [ ] **Step 2: Run them to see them fail**
  - Run: `npx jest projects/app/src/app/wiki/rules/identity`
  - Expected: FAIL (the page is still the placeholder).

- [ ] **Step 3: Implement `RulesIdentitySetup`**
  - Sections in order, from "Setup and Roles (rule text)" in the design: Roles, the role table (rows from `roleSet`, counted per role), Dealing and reveal, General selection, HP and hands, First turn.
  - Point the `setup` route at it. Add the English text and a Vietnamese draft for each key.

- [ ] **Step 4: Run them to see them pass; accept the new snapshot after reading it**
  - Run: `npx jest projects/app/src/app/wiki projects/app/src/app/i18n`
  - Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add projects/app/src
git commit -m "feat: Identity Setup and Roles rules page"
```

### Task 3: Identity Winning and Kills page

**Files:**
- Create: `projects/app/src/app/wiki/rules/identity/winning.ts`
- Modify: `projects/app/src/app/wiki/rules/identity/identity-pages.en.spec.ts`, `projects/app/src/app/wiki/wiki.routes.ts`, `projects/app/src/app/i18n/en.ts`, `projects/app/src/app/i18n/vi.ts`

**Interfaces:**
- Consumes: Task 1's routes and `RichText`.
- Produces: `RulesIdentityWinning` (selector `app-rules-identity-winning`), keys under `rules.identity.winning.*` (lead, win lord, win rebels, win traitor, simultaneous, kills heading, rebel, lordLoyalist, none, endsGame).

- [ ] **Step 1: Write the failing tests**
  - Add `winning` to the English `describe.each` (snapshot).
  - Content check: The page states, in this order, the Lord and Loyalists, Rebels and Traitor conditions; "last" for the Traitor; "draws 3 cards" for killing a Rebel; "discards every hand and equipped card" for the Lord killing a Loyalist; and "Lightning" or "no killer" for the no-bonus case.

- [ ] **Step 2: Run them to see them fail**
  - Run: `npx jest projects/app/src/app/wiki/rules/identity`
  - Expected: FAIL.

- [ ] **Step 3: Implement `RulesIdentityWinning`**
  - Sections from "Winning and Kills (rule text)": the three win conditions, several at once, then the kill rules and the case where the killing blow ends the game. Point the `winning` route at it; English text and Vietnamese drafts.

- [ ] **Step 4: Run them to see them pass**
  - Run: `npx jest projects/app/src/app/wiki`
  - Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add projects/app/src
git commit -m "feat: Identity Winning and Kills rules page"
```

### Task 4: Identity Overview page

**Files:**
- Create: `projects/app/src/app/wiki/rules/identity/overview.ts`
- Modify: `projects/app/src/app/wiki/rules/identity/identity-pages.en.spec.ts`, `projects/app/src/app/wiki/wiki.routes.ts`, `projects/app/src/app/i18n/en.ts`, `projects/app/src/app/i18n/vi.ts`

**Interfaces:**
- Consumes: Tasks 2 and 3's routes (the Overview links to them).
- Produces: `RulesIdentityOverview` (selector `app-rules-identity-overview`), keys under `rules.identity.overview.*` (lead, intro, the four role lines, beats with four titles and bodies, how it ends, next).

- [ ] **Step 1: Write the failing tests**
  - Add `overview` to the English `describe.each`.
  - Content check: The page names all four roles, has four beats (Setup, Turns, Damage, Victory), and links to `/wiki/rules/identity/setup` and `/wiki/rules/identity/winning`.

- [ ] **Step 2: Run them to see them fail**
  - Run: `npx jest projects/app/src/app/wiki/rules/identity`
  - Expected: FAIL.

- [ ] **Step 3: Implement `RulesIdentityOverview`**
  - Model it on `overview.ts`: lead, intro, a role line per role (the Lord's role public, the rest hidden), the four beats, how a game ends. No scenes (the design leaves them out). Point the `overview` route at it.

- [ ] **Step 4: Run them to see them pass**
  - Run: `npx jest projects/app/src/app/wiki`
  - Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add projects/app/src
git commit -m "feat: Identity Overview rules page"
```

### Task 5: Make the shared pages mode-aware, and the Vietnamese specs

**Files:**
- Modify: `projects/app/src/app/wiki/rules/glossary.ts`, `projects/app/src/app/i18n/en.ts`, `projects/app/src/app/i18n/vi.ts`
- Create: `projects/app/src/app/wiki/rules/identity/identity-pages.vi.spec.ts`, `projects/app/src/app/wiki/rules/identity/shared-pages.spec.ts`

**Interfaces:**
- Consumes: `RulesMode.keyFor` and the `RichText` change from Task 1.
- Produces: `.identity` sibling keys for each Guozhan-only sentence on the shared pages: at least `rules.cardTypes.generalText`, `rules.damage.d3`, `rules.damage.outText`, `rules.glossary.hp.def`, and every other hit of the audit. Glossary entries filtered by mode, with the four role terms (`rules.glossary.lord|loyalist|rebel|traitor.term|.def`) added to Identity.

- [ ] **Step 1: Write the failing tests**
  - `shared-pages.spec.ts`: For each shared page (`turn`, `attack`, `judgment`, `glossary`), render the Identity address with the flag on and assert the text has none of `Force`, `Deputy`, `Allegiance`, `Ambitionist`, `face down` and `reveal` (case-insensitive), apart from card names and links that the audit lists in the spec as allowed. Assert the Identity Glossary lists Lord, Loyalist, Rebel and Traitor and no Force, Main General, Deputy General or Hidden General.
  - Same spec: The Guozhan address of each page still contains its original sentences (a spot check of `rules.damage.outText`).
  - `identity-pages.vi.spec.ts`: Like `rules.vi.spec.ts` for the three Identity pages and the Identity Glossary, in Vietnamese, plus a check that no sentence on them starts with a lowercase letter.

- [ ] **Step 2: Run them to see them fail**
  - Run: `npx jest projects/app/src/app/wiki/rules`
  - Expected: FAIL, naming the Guozhan-only sentences found.

- [ ] **Step 3: Implement**
  - Audit first: Search the shared pages' keys (`rules.turn.*`, `rules.cardTypes.*`, `rules.distance.*`, `rules.response.*`, `rules.damage.*`, `rules.judgment.*`, `rules.chains.*`, `rules.glossary.*`) and the card list of the Card Types page for Force, Deputy, reveal and Kingdom Wars-only cards. Record the hit list in the commit message.
  - For each hit, add an `.identity` sibling key in `en.ts` and `vi.ts`; the page code does not change. Where a hit is in code (the Glossary's art list, a card list), filter by `RulesMode.identity()`.

- [ ] **Step 4: Run them to see them pass**
  - Run: `npx jest projects/app/src/app/wiki projects/app/src/app/i18n`
  - Expected: PASS, with the Guozhan snapshots untouched.

- [ ] **Step 5: Commit**

```bash
git add projects/app/src
git commit -m "feat: shared Rules pages read right for Identity"
```

### Task 6: Docs and full verification

**Files:**
- Modify: `docs/deferrals.md`, `docs/architecture/` (the file that describes the Wiki or app routes, if it lists the Rules pages)

**Interfaces:** None.

- [ ] **Step 1: Update the docs**
  - `docs/deferrals.md`: Add "The Identity Rules pages are not seen in a browser" (phone layout, dark theme, the switch) and "The Identity Rules pages have no Lord-skill page, scenes or Tutorial". Remove or reword any entry that says Identity has no Wiki rules.
  - The architecture doc that lists the Wiki routes, if one does: Add the `identity` Rules routes and the `RulesMode` mechanism.

- [ ] **Step 2: Run the whole check**
  - Run: `npm run verify`, then `npx jest` and `npm run i18n:status`
  - Expected: PASS (lint, typecheck, build, tests); `i18n:status` lists the new Vietnamese entries as draft and no unknown ids.

- [ ] **Step 3: Look at it, if a browser is available**
  - Open `/wiki/rules/identity/overview` in the dev server at a desktop width and the phone width. Say plainly in the hand-over if it was not looked at.

- [ ] **Step 4: Commit**

```bash
git add docs
git commit -m "docs: record the Identity Rules pages and what is not checked"
```
