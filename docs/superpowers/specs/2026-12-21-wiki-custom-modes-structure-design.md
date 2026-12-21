# Wiki Rules structure for custom modes

Design for how the Rules wiki holds Landlord and the coming Hulao Gate. Size: A small-to-medium change (structure only, no new rules text beyond splitting Landlord's page).

## Revision (same day, after the first build)

This supersedes the "mode per tab", "pages per custom mode", "shared pages" and "addresses" decisions below. The user changed course after seeing the first build:

- **One tab for all custom modes:** The Rules switch is Guozhan | Identity | **Other Modes**. Guozhan and Identity are untouched. The tab is shown while the build offers at least one custom mode.
- **One entry per mode:** The Other Modes index lists one entry per custom mode (now Landlord only). There are no shared Turn, Attack, Judgment or Glossary pages in this tab: Identity is the basic mode, and its pages stay in the Identity tab.
- **An entry composes the differences from the basic mode:** One page, a lead saying it is based on Identity, then sections with an On this page bar, each saying only what differs: Setup Differences, Rule Changes, Winning, Skills.
- **Addresses:** `/wiki/rules/other/<slug>`. `/wiki/rules/other` opens the first offered mode. `/wiki/rules/identity/landlord` redirects to `/wiki/rules/other/landlord`. The `/wiki/rules/landlord/*` addresses from the first build were never merged and are dropped.
- **Registry:** `CUSTOM_RULES_MODES` holds an id, a slug and the entry's label. Adding a mode is one entry, one page component and one route.
- **Dropped from the first build:** The `<key>.<modeId>` text override, link remapping, the Landlord glossary/HP/damage text siblings and the glossary check, because no shared page shows in a custom mode any more.
- **Tab name:** "Other Modes" ("Chế độ khác"), the user's pick.

## Intent

- **Why:** Landlord is one page inside Identity's index, and Hulao Gate is a different shape of game (Lü Bu against a team), so a second lone page there would make Identity carry three unrelated things.
- **Goal:** Each custom mode is its own mode in the Rules wiki, and adding the next one costs a config entry plus its pages, with no edits to the shell.

## Goals, non-goals, anti-goals

- **Goals:**
  - The Rules switch lists Guozhan, Identity, Landlord and Hulao Gate, each shown only where the build offers it.
  - Each custom mode has a short index of its own pages, then the shared pages.
  - A mode's pages are declared in one registry, not in per-mode conditionals.
- **Non-goals:**
  - Hulao Gate's content (it waits for its own rules spec).
  - Any change to the Library switch or the Library's pages.
  - New rules for Landlord.
- **Anti-goals:**
  - A `landlord()` flag beside `identity()` that every shared page must branch on.
  - Breaking existing Identity or Guozhan addresses, snapshots or Vietnamese text.

## Decisions

- **Switch:** The Rules switch lists every offered mode. The Library switch stays Guozhan | Identity, because Landlord and Hulao Gate reuse Identity's Generals and cards. Landlord's Rules page links to the Identity Library.
- **Pages per custom mode:**
  1. **Overview:** Who plays and the goal.
  2. **Rules:** Setup and winning together.
  3. **Skills:** The mode's own skills (Landlord: Soar, Domineer).
  4. **Shared:** Turn, Attack, Judgment, Glossary.
- **Shared pages (my call):** A custom mode borrows Identity's copy of the shared pages, since both modes are single-General games. The `<key>.identity` text swap keeps working, and a mode needing different text later adds its own sibling key.
- **Addresses (my call):** `/wiki/rules/landlord/<page>` and `/wiki/rules/hulao-gate/<page>`.
- **Redirect (my call):** `/wiki/rules/identity/landlord` redirects to `/wiki/rules/landlord/overview`.
- **Landlord content:** Its current page splits across Overview (lead), Rules (the six rules) and Skills (the two skills). The text keys are reused where possible.
- **Vietnamese:** New text is draft, as usual (`npm run i18n:status` reports it).

## Approaches

- **1. Registry-driven (chosen).**
  - One config lists each mode's id, label, own pages and whether it borrows Identity's shared pages.
  - `RulesMode` reads the mode from the address; the shell and switch build from the config.
  - Trade-off: A moderate refactor of `rules-mode.ts`, `rules-pages.ts` and `rules-shell.ts`, and the existing `identity()` checks must move over.
- **2. A `landlord()` flag next to `identity()`.** The smallest change now, but Hulao Gate adds a third flag and each shared page grows another branch.
- **3. Nested routes with a generic mode page component.** The cleanest addresses, but it rewrites the shared pages' routing and risks the existing snapshot tests for little gain.

## Constraints

- **Layering:** Presentation only. No engine or content change; mode availability still comes from the content registry through `modeOffered`.
- **Production:** Landlord stays development-only, so its pages and switch entry stay hidden in production.
- **Tests:** The existing `rules-mode`, `rules-shell`, Identity page and snapshot specs keep passing; new specs cover the registry, the redirect and the switch listing.
- **Docs style:** Landlord's wiki text follows the UI text style rules in `CLAUDE.md`.

## Left to the builder

- **Config shape:** The exact registry type and where it lives (next to `rules-pages.ts` is the natural place).
- **Switch layout:** Four entries must still fit on a phone; wrapping or horizontal scroll is the builder's call, checked in a narrow viewport.
- **Hulao Gate slot:** Declared once its mode registration exists; until then the registry simply has no entry for it.
