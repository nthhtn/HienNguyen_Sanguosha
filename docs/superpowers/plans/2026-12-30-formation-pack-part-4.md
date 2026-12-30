# Trận (Formation) pack, part 4: Finishing

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task by task.

**Goal:** Finish the pack so that only the developer's decisions are left: Rules page, death voices, preview films, documents.

**Architecture:** A new standalone Rules page beside `strategic-advantage.ts`, offered through the same `packRulesOffered` guard. Voices found by General id where no picture exists. Films as plain scene files, rendered to MP4 and listed in the preview index.

**Spec:** [Rules page texts](../specs/2026-12-30-formation-rules-page-texts.md) (approved) and the [pack design](../specs/2026-12-28-formation-pack-design.md).

## Global constraints

- **Texts** are used exactly as approved, in English and Vietnamese. CLAUDE.md casing applies.
- **No rule in a component.** Pages only show text and example seats.
- **Production:** Nothing about the pack shows where it is not offered. `PACKS.formation.production` stays false.
- **Pictures** wait (developer, 2026-12-30): No skin, card art or placeholder change. Dragon Phoenix stays the one exception in `assets.spec.ts`.
- **Films** follow `.claude/skills/add-general-skill-preview`. Storyboards need no approval (developer, 2026-12-18), but are kept with their "left out" and "made up" lists.
- **Stored games:** No change in the engine or in `projects/content/src/lib/generals`.

## Review focus

- **The pack not offered:** `/wiki/rules/formation`, the menu entry, the Allegiance exception and the search must not appear.
- **A voice without a picture:** Cao Hong, Jiang Qin and Empress He have a voice while their portrait is still the placeholder.
- **Xu Sheng** is also an Identity General, so his voice is heard there too.
- **A skill in two decks:** Identity has Deng Ai's Military Farm and Jiang Wei's Instigate too. Their films show only in the Kingdom Wars Wiki, as the Identity Wiki offers films of Lord skills alone. They are right for both decks.
- **Phone width:** The example scenes do not cause sideways scrolling.

## Task 1: Rules page, Allegiance exception, Wiki line, voices

- [ ] **Page:** `projects/app/src/app/wiki/rules/formation.ts`, route `formation`, menu entry with `pack: 'formation'`, own Guozhan page, on the model of `strategic-advantage.ts`. Two example scenes: A siege, and the Lord's death.
- [ ] **Allegiance:** The exception line, only where the pack is offered, with a link to the new page.
- [ ] **Wiki entry:** The line of Lord Liu Bei, from the record's `lordOf`, naming no General in the component.
- [ ] **Voices:** `generalDeathVoiceUrl` finds Cao Hong, Jiang Qin, Empress He and Xu Sheng. Every id in the function's table has a shipped file.
- [ ] **Tests** for each, the pack not offered included. Glossary and `docs/architecture` where they list the pages.

## Task 2: Films

- [ ] **19 skills, in English and Vietnamese:** Wei 5 (Deng Ai, Cao Hong), Shu 5 (Jiang Wei, Jiang Wan & Fei Yi), Wu and Qun 6 (Jiang Qin, Xu Sheng, Yu Ji, Empress He), Lord Liu Bei 3.
- [ ] **Each film:** Storyboard, scene files, stills looked at, MP4 rendered, contact sheet looked at.
- [ ] **Together:** Index, `npm run assets:build`, one commit for all films, as the index and the lock file cover them all.

## Task 3: Finish

- [ ] **Documents:** `docs/deferrals.md` and the design say what is left: Pictures, two voices, the native review, the decision to switch it on.
- [ ] **Checks:** All suites, `npm run test:db`, `npm run test:assets`, `npm run verify`, guardrails, and a look in the app.
- [ ] **Final review** of the branch, one fix wave, one re-review. Stop before the push.
