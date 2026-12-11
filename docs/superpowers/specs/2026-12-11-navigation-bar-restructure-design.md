# Navigation Bar Restructure Design

A navigation bar that stays the same size as modes and content packs are added. Drafted on 2026-12-11, checked by a reviewer and approved by the developer.

## Revisions after the first build (2026-12-11)

The developer asked for these changes once the first version was built. They override the sections below.

- **The menu is called Wiki.** The label reads "Wiki" (`nav.wiki`, in both languages) instead of "Library". Code names (`LibraryMode`, `LibraryFrame`) keep the word Library.
- **Pack tabs are for expansion packs.** A mode's tabs are its own deck's pack, then each expansion pack it accepts. A pack that is another mode's own deck (its `defaultPackId`) is not a tab, even when this mode can be played with it. Guozhan has no Identity tab, since Identity has its own place in the mode switch. Today no mode has an expansion pack, so no tab row shows.
- **Identity is on in production.** The developer turned Identity on in production builds on this branch (2026-12-11), so the Wiki offers both modes in every build and the merge gate on Identity is gone.
- **The art set picker is its own button in the bar.** A palette button (`nav.artSets`, "Choose Art Set") sits on the right of the bar, left of ⚙, on wide screens and phones, while more than one set ships. It opens the original small popup (`ArtSetsDialog`: a radio per set with coverage and previews, and Browse All Art Sets). It was first moved into Settings, then back to the bar at the developer's request. The Art Sets page has no picker; it keeps its tabs and each set's Use This Set button.

## Intent

- **What.** The app bar gets one Library menu for Generals, cards and Rules. Each Library page shows a mode switch (Guozhan | Identity) and a tab per content pack of that mode.
- **Why.**
  - **More modes are coming (the main reason).** Today every deck adds its own menu to the bar (Kingdom Wars ▾, Identity ▾), so the bar grows with each mode.
  - **Players mix modes up.** Generals and cards are split by deck ("Kingdom Wars"), Rules by mode ("Guozhan"), so one game has two names in two places.
- **Success.** Adding a mode or a pack adds a switch option or a tab on the Library pages, and nothing to the bar.

## Goals, non-goals, anti-goals

- **Goals.**
  - The bar holds Play, Online, Library ▾, Art Sets, Tutorial, ⚙ Settings and the account, whatever the number of modes or packs.
  - Generals, Basic Cards, Equipment, Tools and Rules share one mode switch, remembered between pages and visits.
  - Each Library page has one tab per content pack the chosen mode accepts. Rules has a tab per pack too.
  - Art Sets is a top-level item in the bar, with no mode switch.
  - Every address that works today keeps working.
  - English and a Vietnamese draft for every new string.
- **Non-goals.**
  - Choosing several packs at Setup. The registry already lists packs per mode; the Setup screens keep one deck for now.
  - Rules pages for a pack. No pack has its own rules yet; the Rules page gains its pack tabs when the first one does.
  - Changing Play, Online, the Tutorial, the account menu or the game board.
- **Anti-goals.**
  - A new top-level menu per mode or pack.
  - A mode switch that changes what a pack's own pages say (a pack's pages are the same under each mode that accepts it).
  - Broken links: The rules text and the code hold about 300 links to `/wiki/...` addresses.

## Constraints

- **Layering.** Which packs a mode accepts comes from `MODE_REGISTRATIONS` and `PACKS` in `content` (`projects/content/src/lib/modes/registry.ts`). The app does not keep its own list of which pack belongs to which mode.
  - **Presentation map (builder-check call).** The app keeps one map from pack id to what only the UI needs: the address slug (`kingdomWars` → `kingdom-wars`) and the Generals component (`WikiKingdomWarsGenerals` or `WikiGenerals`). `content` is not changed, since the server and `protocol` use it too.
- **Production.** The developer is turning Identity on for production in this same worktree, as its own step. This design assumes Identity is on: the Identity mode and the Identity pack are both offered in production.
  - **Generic rule.** In a production build, the Library offers only modes and packs whose registration has `production: true`. Development builds offer every one. Nothing in the Library reads `FEATURE_FLAGS.identity`, so a later mode or pack follows its registry entry alone.
- **UI text.** Title Case for labels in English; sentence case in Vietnamese, which starts as draft.
- **Keep local Play and Game screens.** Setup and Game are not changed.

## Approaches

- **A. Mode first, app-wide.** A mode switch in the bar sets the mode for every page. Rejected: Comparing modes means switching back and forth, and the switch takes up room in the bar on every page, not only in the Library.
- **B. Pages first, mode switch on each Library page (chosen by the developer).** The bar has one Library menu. The pages carry the mode switch that Rules has today, and remember the choice. The bar stays the same size however many modes there are; packs become tabs.
- **C. One menu per mode (today's pattern).** Rejected: Stops working after about three modes.

## The bar

### Wide screens

```
[logo] Sanguosha   Play Offline  Play Online  Library ▾  Art Sets  Tutorial        ⚙  [Account ▾]
                                               ├ Generals
                                               ├ Basic Cards
                                               ├ Equipment
                                               ├ Tools
                                               └ Rules
```

- **Library ▾.** A menu with five entries. Each opens that page in the remembered mode (see "Remembered mode").
  - **Active state.** Library is marked active on every Generals, card and Rules page.
  - **Card pages stay three pages.** Equipment and Tools already have their own tabs (Weapon, Armor and so on), so one Cards page would need three levels of tabs: pack, category, kind.
- **Art Sets.** A top-level link to `/wiki/art-sets`, as today.
- **⚙ Settings.** One menu: Battlefield (when backgrounds are available), Music and Sound Effects, Playback Speed (when `flags.playbackSettings`), Language.
  - **Replaces.** The Battlefield button, the sound menu, the speed button and the language switcher in the bar.
- **Removed from the bar.** The palette button that opens the art set picker. The picker moves onto the Art Sets page.
- **Unchanged.** Play Offline (dev), Play Online, Tutorial, the dev Preview icon and the account menu.

### Phone drawer

- **Same order as the bar.** Play, Online, a Library heading with its five links, Art Sets, Tutorial, Preview (dev).
- **Settings group.** Battlefield, sound, speed and language as one group, as the drawer already lists them.
- **Toolbar.** Menu button, brand and ⚙.
- **Unchanged.** Account group and Device Info at the end.

## The Library pages

```
Generals
( Guozhan | Identity )                        ← mode switch, remembered
[ Kingdom Wars ] [ Identity ]                  ← one tab per pack the mode accepts
… the pack's Generals …
```

- **Mode switch.** One switch for all five pages, the pill switch the Rules page has today, moved to a shared component.
  - **Options.** The modes in `MODE_REGISTRATIONS`, in registry order. Production builds hide a mode whose registration is not production (see "Production"). With one mode left, the switch is hidden.
- **Pack tabs (Generals and card pages).** One tab per pack in the chosen mode's `packIds` that the build offers, in that order, labelled with the pack's deck name (`setup.deck.<id>`).
  - **Today this gives:** Guozhan: Kingdom Wars. Identity: Identity. (Revised: see "Revisions".)
  - **One pack.** The tab row is hidden.
  - **First tab.** The mode's `defaultPackId`.
- **Rules.** The mode's own pages, as today. Packs get a tab when they have Rules pages (a non-goal for now), so no tab row shows yet.
- **A pack shared by modes (developer's decision, superseded by "Revisions": a mode no longer shows another mode's own deck).** A pack's pages read the same under every mode that accepts it. The Identity pack under Guozhan shows its Generals unchanged, Lord skills included, with no note.
- **Content.** A tab shows today's page for that pack: `WikiKingdomWarsGenerals` for Kingdom Wars, `WikiGenerals` for Identity, `WikiCards` with the pack's deck.

### Addresses

The addresses do not change. The mode and pack are read from them.

| Page | Address | Mode | Pack |
|---|---|---|---|
| Generals and cards | `/wiki/<pack>/<page>`, e.g. `/wiki/kingdom-wars/generals` | Remembered, if it accepts the pack; else the first mode that does | From the address |
| Guozhan Rules | `/wiki/rules/<page>` | Guozhan | (none yet) |
| Identity Rules | `/wiki/rules/identity/<page>` | Identity | (none yet) |
| Art Sets | `/wiki/art-sets` | (none) | (none) |

- **Choosing a pack tab** navigates to `/wiki/<pack>/<same page>` and drops `?tab=`, since a kind tab of one pack may not exist in the other.
- **Choosing a mode** on a Generals or card page opens the same page in the new mode's default pack, unless the current pack is also accepted there. On a Rules page it does what the Rules switch does today.
- **A new mode or pack.** A registry entry in `content`, a route prefix for the pack's pages, and catalog keys for its name. The bar does not change.
- **Old addresses.** Every redirect in `wiki.routes.ts` stays.

### Remembered mode

- **Stored.** In `localStorage`, as the art set and battlefield choices are. The default is `guozhan`.
- **Written** when the player uses the switch, or opens a Library page whose address names a mode (a Rules page) or whose pack only one mode accepts.
- **Read** by the Library menu links and by a Generals or card page whose pack more than one mode accepts.
- **Unavailable stored mode (builder-check call).** A stored mode that this build hides (a mode not yet production) or that is no longer in the registry reads as `guozhan`. The stored value is kept, so a later build that offers the mode again picks it back up.
- **`/wiki` (builder-check call).** The bare address opens the Generals page of the remembered mode's default pack, instead of always Kingdom Wars Generals. It becomes a small redirect function that reads the mode; every other redirect stays static.
- **Service.** `RulesMode` becomes a `LibraryMode` service that holds the mode (from the address, else the stored choice) and the page. `keyFor` and `pathFor` keep working for the Rules pages.

## Art Sets page

- **Picker.** The art set chooser from `ArtSetsDialog` (one radio per set with coverage and previews) goes at the top of the page, above the tabs, when more than one set ships.
- **Dialog.** `ArtSetsDialog` and `openArtSetsDialog` are removed, with the "Browse" link and their catalog keys.
- **Tabs.** The gallery tabs stay as they are.

## Text

- **New keys.** `nav.library` ("Library" / "Thư viện"), `nav.settings` ("Settings" / "Cài đặt"), `nav.library.mode` (the switch's accessible label, "Mode" / "Chế độ"). Vietnamese is draft.
- **Reused.** `roomMode.<id>` for the switch options, `setup.deck.<id>` for pack tabs, `nav.cards.*` and `nav.rules` for the menu entries.

## Docs

- **`docs/architecture/frontend.md`.** Update the shell line, the Wiki section and the Art Sets "Picker" bullet.

## Tests

- **Shell.** The wide bar and the drawer list the new items in order; Library is active on wiki pages; the Settings menu holds its four groups; the palette button is gone.
- **Library mode.** The stored mode is read and written; an address names the mode; a pack only one mode accepts sets that mode.
- **Pages.** The switch and pack tabs show the registry's modes and packs; one option hides the row; a production build hides a mode or pack whose registration is not production.
- **Redirects.** Every old address still lands on its page.
- **Catalogs.** The existing English and Vietnamese catalog checks cover the new keys.

## Calls made while building

- **`RulesMode` stays.** The Rules pages keep `RulesMode` for `keyFor` and `pathFor`; `LibraryMode` sits beside it and the Rules shell feeds it the address's mode.
- **No Settings group in the drawer.** The phone toolbar keeps ⚙, so the drawer does not repeat Battlefield and speed.
- **Language moves into Settings.** This replaces the flag button that an earlier spec ("spec 3f") kept in the phone toolbar; the language is still one menu away in the toolbar.
- **Pack tab labels** use the existing `roomPack.<packId>` keys.

## Left to the builder

- Where the shared switch-and-tabs component lives and its name.
- How the menu marks the active entry inside Library.
- Exact styling of the pack tab row (Material tabs or the pill style of the switch).
