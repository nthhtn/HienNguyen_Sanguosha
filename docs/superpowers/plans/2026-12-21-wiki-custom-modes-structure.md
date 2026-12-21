# Wiki Custom Modes Structure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Landlord (and later Hulao Gate) its own mode in the Rules wiki, driven by one registry, with Landlord's single page split into Overview, Rules and Skills.

**Architecture:** A `CUSTOM_RULES_MODES` registry in `rules-pages.ts` lists each custom mode's address segment and own pages. `RulesMode` reads the mode from the address and exposes `identity()` (still meaning "show Identity's copy", now true for custom modes too), `custom()`, a `<key>.<modeId>` text override ahead of `<key>.identity`, and link remapping. The shell and switch build from the registry, so a new mode is one config entry plus its page components.

**Tech Stack:** Angular (standalone, signals), Jest, the app's i18n catalogs (`en.ts` and `vi.ts` kept in key parity).

**Spec:** `docs/superpowers/specs/2026-12-21-wiki-custom-modes-structure-design.md`

## Global Constraints

- **Library untouched:** The Library switch, `LIBRARY_MODES` and `LIBRARY_RULES_ROOT` do not change.
- **Production:** Landlord's pages and switch entry stay hidden when `modeOffered('landlord', productionContent)` is false.
- **Addresses:** `/wiki/rules/<slug>/<page>`, with `/wiki/rules/identity/landlord` redirecting to `/wiki/rules/landlord/overview`.
- **Shared pages:** Custom modes show Identity's copy of Turn, Attack, Judgment and Glossary.
- **UI text:** English Title Case for labels and sentence case for sentences; Vietnamese sentence case. Every new key goes in both `en.ts` and `vi.ts` (the catalog spec enforces parity); new Vietnamese stays draft, so nothing is added to `review.json`.
- **Docs style:** Capitalized bullets, bullets over long paragraphs (`CLAUDE.md`).
- **Git:** Commit per task; never push or merge.

## Review Focus

- **Production build:** `/wiki/rules/landlord/*` goes to the Identity Overview, and the switch has no Landlord entry, while Guozhan and Identity are unchanged.
- **Links leaving the mode:** A shared page's link to `/wiki/rules/identity/setup`, `/winning` or `/wiki/rules/turn` keeps the reader inside Landlord.
- **Switching modes on a page the target lacks:** From Landlord's `rules` or `skills` page the Guozhan and Identity links go to their Overview, not a dead address.
- **Old address:** `/wiki/rules/identity/landlord` and `/wiki/rules/identity/landlord#...` still land on a Landlord page (or the Identity Overview in production).
- **Remembered Library mode:** Opening a Landlord Rules page remembers `identity`, never an unknown mode.

---

### Task 1: Registry and `RulesMode`

**Files:**
- Modify: `projects/app/src/app/wiki/rules/rules-pages.ts`
- Modify: `projects/app/src/app/wiki/rules/rules-mode.ts`
- Test: `projects/app/src/app/wiki/rules/rules-mode.spec.ts`

**Interfaces:**
- Produces in `rules-pages.ts`:
  - `interface CustomRulesMode { id: string; slug: string; own: { page: string; label: MessageKey }[] }`
  - `const CUSTOM_RULES_MODES: readonly CustomRulesMode[]` with one entry: `{ id: 'landlord', slug: 'landlord', own: [{ page: 'overview', label: 'nav.rules.overview' }, { page: 'rules', label: 'rules.custom.group.rules' }, { page: 'skills', label: 'rules.custom.group.skills' }] }`
  - `const CUSTOM_SHARED_PAGES = ['turn', 'attack', 'judgment', 'glossary'] as const`
- Produces in `RulesMode`:
  - `modeId: Signal<string>` (`'guozhan'`, `'identity'` or a custom id)
  - `custom: Signal<CustomRulesMode | undefined>`
  - `identity()` now also true when `custom()` is set
  - `keyFor` tries `<key>.<custom.id>`, then `<key>.identity` while `identity()`
  - `pathFor` remaps links inside a custom mode (below)
- Produces: `rulesModeLink(target: string, page: string): string`, the address of `page` in mode `target`, or that mode's Overview when it has no such page.

- [ ] **Step 1: Write the failing tests** in `rules-mode.spec.ts` (new `describe('custom modes')` using the existing `mode(url)` helper):
  - `/wiki/rules/landlord/turn` gives `modeId() === 'landlord'`, `custom()?.id === 'landlord'`, `identity() === true`.
  - `/wiki/rules/identity/turn` gives `modeId() === 'identity'` and `custom()` undefined; `/wiki/rules/turn` gives `'guozhan'`.
  - `pathFor` on a Landlord page: `/wiki/rules/turn` → `/wiki/rules/landlord/turn`; `/wiki/rules/identity/glossary` → `/wiki/rules/landlord/glossary`; `/wiki/rules/identity/setup`, `/wiki/rules/identity/winning` and `/wiki/rules/setup` → `/wiki/rules/landlord/rules`; `/wiki/rules/overview` and `/wiki/rules/identity/overview` → `/wiki/rules/landlord/overview`; `/wiki/identity/generals` unchanged.
  - `keyFor('rules.damage.outText')` on a Landlord page returns `rules.damage.outText.landlord` once that key exists (Task 4 adds it; here assert with `rules.turn.draw` that a key with no siblings is unchanged).
  - `rulesModeLink('landlord', 'turn')` = `/wiki/rules/landlord/turn`; `rulesModeLink('landlord', 'setup')` = `/wiki/rules/landlord/overview`; `rulesModeLink('identity', 'winning')` = `/wiki/rules/identity/winning`; `rulesModeLink('guozhan', 'winning')` = `/wiki/rules/overview`; `rulesModeLink('guozhan', 'rules')` = `/wiki/rules/overview`.

- [ ] **Step 2: Run to verify failure**

Run: `npx jest projects/app/src/app/wiki/rules/rules-mode.spec.ts`
Expected: FAIL (`modeId` / `custom` / `rulesModeLink` not defined).

- [ ] **Step 3: Implement** the registry in `rules-pages.ts` and the signals, `keyFor`, `pathFor` and `rulesModeLink` in `rules-mode.ts`.
  - `modeId` and `custom` come from the segment after `/wiki/rules/` (match `slug` of a registry entry; `identity` for the Identity prefix; else `guozhan`).
  - `pathFor`: the first branch for custom modes only; Guozhan and Identity behaviour stays as today.
  - `rulesModeLink`: for `guozhan` and `identity` a page counts as present when it is in `SHARED_RULES_PAGES` (Identity also has `winning`, `lord-skills` and the rest of its own pages, as its routes show); for a custom mode when it is `overview` or in `CUSTOM_SHARED_PAGES`. Guozhan's root is `/wiki/rules`, Identity's `/wiki/rules/identity`, a custom mode's `/wiki/rules/<slug>`.

- [ ] **Step 4: Run to verify pass**

Run: `npx jest projects/app/src/app/wiki/rules/rules-mode.spec.ts`
Expected: PASS, including the four existing tests.

- [ ] **Step 5: Commit**

```bash
git add projects/app/src/app/wiki/rules/rules-pages.ts projects/app/src/app/wiki/rules/rules-mode.ts projects/app/src/app/wiki/rules/rules-mode.spec.ts
git commit -m "feat(wiki): registry of custom Rules modes and mode-aware RulesMode"
```

### Task 2: Switch and shell read the registry

**Files:**
- Modify: `projects/app/src/app/library/library-mode-switch.ts`
- Modify: `projects/app/src/app/wiki/rules/rules-shell.ts`
- Test: `projects/app/src/app/wiki/rules/rules-shell.spec.ts`

**Interfaces:**
- Consumes: Task 1's `CUSTOM_RULES_MODES`, `CUSTOM_SHARED_PAGES`, `RulesMode.modeId/custom`, `rulesModeLink`.
- Produces: `LibraryModeSwitch` gains `readonly modes = input<readonly string[]>()` (defaults to `library.modes` when unset); the Library keeps passing nothing.

- [ ] **Step 1: Write the failing tests** in `rules-shell.spec.ts` (development build, Identity on):
  - On `/wiki/rules/landlord/turn` the index hrefs are `['/wiki/rules/landlord/overview', '/wiki/rules/landlord/rules', '/wiki/rules/landlord/skills', '/wiki/rules/landlord/turn', '/wiki/rules/landlord/attack', '/wiki/rules/landlord/judgment', '/wiki/rules/landlord/glossary']`.
  - The `.rules-mode a` links on that page are Guozhan, Identity and Landlord, with Landlord `.active`; their hrefs are `/wiki/rules/turn`, `/wiki/rules/identity/turn`, `/wiki/rules/landlord/turn`.
  - On `/wiki/rules/landlord/rules` the Guozhan and Identity links are the Overviews.
  - On `/wiki/rules/identity/turn` the switch has three entries; in a production build (`productionContent: true`) it has two, with no Landlord.
  - Update the existing nine-topic test: Identity's index no longer lists `/wiki/rules/identity/landlord` (eight entries in development).
  - Opening a Landlord page leaves the Library's remembered mode as `identity` (`TestBed.inject(LibraryMode).mode()`).

- [ ] **Step 2: Run to verify failure**

Run: `npx jest projects/app/src/app/wiki/rules/rules-shell.spec.ts`
Expected: FAIL.

- [ ] **Step 3: Implement.**
  - **Switch:** `modes` input falls back to `library.modes`; the `@if` uses the resolved list.
  - **Shell:**
    - `rulesModes` = `library.modes` plus each registry mode where `library.modes` includes `identity` and `modeOffered(id, productionOnly)`.
    - `hasSwitch` = `rulesModes.length > 1`.
    - `links` come from `rulesModeLink(mode, mode.page())` for every mode in `rulesModes`.
    - `pages` for a custom mode = its `own` pages then `CUSTOM_SHARED_PAGES`, with the labels Identity's list uses for those pages.
    - The remember effect uses `'identity'` for custom modes.
  - **Remove:** the `landlord` entry from `IDENTITY_RULES_PAGES` and its `modeId` field if nothing else uses it.

- [ ] **Step 4: Run to verify pass**

Run: `npx jest projects/app/src/app/wiki/rules/rules-shell.spec.ts projects/app/src/app/library`
Expected: PASS (Library specs prove its switch is unchanged).

- [ ] **Step 5: Commit**

```bash
git add projects/app/src/app/library/library-mode-switch.ts projects/app/src/app/wiki/rules/rules-shell.ts projects/app/src/app/wiki/rules/rules-pages.ts projects/app/src/app/wiki/rules/rules-shell.spec.ts
git commit -m "feat(wiki): Rules switch and index built from the custom modes registry"
```

### Task 3: Landlord's three pages, routes and redirect

**Files:**
- Create: `projects/app/src/app/wiki/rules/landlord/overview.ts`, `rules.ts`, `skills.ts` (components `RulesLandlordOverview`, `RulesLandlordRules`, `RulesLandlordSkills`)
- Delete: `projects/app/src/app/wiki/rules/identity/landlord.ts`
- Modify: `projects/app/src/app/wiki/wiki.routes.ts`, `projects/app/src/app/library/library-mode.ts`, `projects/app/src/app/i18n/en.ts`, `projects/app/src/app/i18n/vi.ts`
- Modify: `projects/app/src/app/wiki/rules/identity/testing.ts`, `identity-pages.en.spec.ts`, `identity-pages.vi.spec.ts`, `rules-shell.spec.ts`

**Interfaces:**
- Consumes: Task 1 registry; existing `RichText`, `abilityName`, `modeSkillText`.
- Produces:
  - `readRulesPage(path: string)` in `testing.ts` (same return as `readIdentityPage`, `path` like `landlord/rules`); `readIdentityPage(page)` calls it with `identity/${page}`.
  - Guard `customRulesOffered(modeId: string): CanActivateFn` in `library-mode.ts`, replacing `landlordRulesOffered`; it sends a refused address to `/wiki/rules/identity/overview`.
  - New catalog keys (en / vi draft):
    - `rules.custom.group.rules` = "Rules" / "Luật chơi"
    - `rules.custom.group.skills` = "Skills" / "Kỹ năng"
    - `rules.identity.landlord.goal` = "The Landlord wins when both Peasants are dead; the Peasants win when the Landlord dies." / "Địa chủ thắng khi cả 2 Nông dân trận vong; Nông dân thắng khi Địa chủ trận vong."
    - `rules.identity.landlord.next` = "Next: [[/wiki/rules/landlord/rules|The Rules]]." / "Tiếp theo: [[/wiki/rules/landlord/rules|Luật chơi]]."

- [ ] **Step 1: Write the failing tests.** Move the two Landlord tests and the Landlord rows of the `describe.each` page lists in both identity-pages specs to `readRulesPage`:
  - **English:**
    - `landlord/overview`: `text[0]` is `Landlord`, and it holds the lead, the goal line and a link to `/wiki/rules/landlord/rules`.
    - `landlord/rules`: six `ol > li` rules, no Guozhan words (`BANNED_ON_IDENTITY`).
    - `landlord/skills`: the two skills with the same names and texts the old page showed.
  - **Vietnamese:** the same, with the existing Vietnamese strings.
  - **Shell spec:**
    - Production: `/wiki/rules/landlord/overview` and `/wiki/rules/identity/landlord` both end at `/wiki/rules/identity/overview`.
    - Development: `/wiki/rules/identity/landlord` ends at `/wiki/rules/landlord/overview`.

- [ ] **Step 2: Run to verify failure**

Run: `npx jest projects/app/src/app/wiki/rules`
Expected: FAIL (routes and components do not exist).

- [ ] **Step 3: Implement.**
  - **Components:** move the old template's parts as the design says. Overview: `<h2>` group label `rules.identity.group.landlord`, the lead, the goal, the next link. Rules: `<h2>` `rules.custom.group.rules`, the `ol` of rule1 to rule6. Skills: `<h2>` `rules.identity.landlord.skillsHead` and the skills loop, with the same `LANDLORD_SKILLS` ids.
  - **Routes:** In `wiki.routes.ts`, add a `landlord` group under `rules`: `canActivate: [customRulesOffered('landlord')]`; children `''` → `overview`, the three page components, and the four shared loaders (same as Identity's). Replace Identity's `landlord` child with a redirect to `/wiki/rules/landlord/overview` (`redirectTo` function returning `parseUrl`, as `MERGED_RULES_PAGES` does).
  - **Guard:** `customRulesOffered` uses `modeOffered(modeId, productionContent)`.
  - **Cleanup:** Delete `identity/landlord.ts`; remove the old `landlordRulesOffered` and the unused `rules.identity.group.landlord`-in-Identity-index usage only if nothing else reads it (the Overview still uses `rules.identity.group.landlord`).

- [ ] **Step 4: Run to verify pass**

Run: `npx jest projects/app/src/app/wiki projects/app/src/app/i18n`
Expected: PASS, including the catalog parity and placeholder specs.

- [ ] **Step 5: Commit**

```bash
git add -A projects/app/src/app
git commit -m "feat(wiki): Landlord as its own Rules mode with Overview, Rules and Skills pages"
```

### Task 4: Landlord text override for kill rewards

**Files:**
- Modify: `projects/app/src/app/i18n/en.ts`, `projects/app/src/app/i18n/vi.ts`
- Test: `projects/app/src/app/wiki/rules/rules-mode.spec.ts` and one Landlord Attack-page spec in `identity-pages.en.spec.ts`

**Interfaces:**
- Consumes: Task 1 `keyFor` chain.
- Produces: key `rules.damage.outText.landlord` (en / vi draft): "The seat is eliminated and discards every card. Killing gives no reward or penalty." / "Người chơi trận vong và bỏ mọi lá bài. Hạ gục không được thưởng hay bị phạt."

- [ ] **Step 1: Write the failing tests.** `keyFor('rules.damage.outText')` on a Landlord page is `rules.damage.outText.landlord`, on an Identity page `rules.damage.outText.identity`. On `landlord/attack` the page text contains "no reward or penalty" and no link to `/wiki/rules/identity/winning`.

- [ ] **Step 2: Run to verify failure**

Run: `npx jest projects/app/src/app/wiki/rules/rules-mode.spec.ts projects/app/src/app/wiki/rules/identity/identity-pages.en.spec.ts`
Expected: FAIL.

- [ ] **Step 3: Implement.** Add the key to both catalogs (the Landlord rule says killing has no reward, so the Identity text is wrong there).

- [ ] **Step 4: Run to verify pass**, same command. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add projects/app/src/app/i18n projects/app/src/app/wiki/rules
git commit -m "fix(wiki): Landlord's elimination text no longer promises Identity's kill rewards"
```

### Task 5: Docs and full verification

**Files:**
- Modify: `docs/architecture/frontend.md` (lines near 722-724)
- Modify: `docs/superpowers/specs/2026-12-18-landlord-mode-design.md` only if it names the old address

- [ ] **Step 1: Update `frontend.md`.** Add a bullet for `/wiki/rules/<slug>/*` (Landlord: Overview, Rules, Skills beside Identity's shared pages), and one for adding a custom mode: one `CUSTOM_RULES_MODES` entry, its page components, a route group with `customRulesOffered`. Keep capitalization rules.

- [ ] **Step 2: Run the whole check**

Run: `npm test && npm run verify`
Expected: Tests pass; lint, typecheck and build pass.

- [ ] **Step 3: Look at it.** Start the app in the browser pane (development build), open `/wiki/rules/landlord/overview`, switch modes on `turn` and on `rules`, open `/wiki/rules/identity/landlord`, and check a phone-width viewport for the four-entry switch. Report what was seen, not assumed.

- [ ] **Step 4: Commit**

```bash
git add docs
git commit -m "docs: custom Rules modes in the frontend guide"
```
