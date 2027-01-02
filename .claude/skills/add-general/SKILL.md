---
name: add-general
description: Use when asked to add, port or import a General to a deck, to add a variant skill to an existing General, or when handed a General's stats or a source page to copy from.
---

# Add a General

A General is developer-owned facts (stats, wording, art, voice) plus rules the developer has agreed. Nothing goes into the repo until the developer has confirmed it, including values that came from a source.

**Violating the letter of these gates is violating their spirit.**

## Steps

1. **Find counterparts.** Before anything else, search both decks (Identity `data/generals/`, Kingdom Wars `data/decks/kingdom-wars/generals.json`) by id, English name and Chinese name, and report which exist. Then ask which deck or decks the developer wants this change in:
   - in neither deck: a new General in the chosen deck.
   - in one deck only: adding the other deck's side. Read how the existing records tie together (Kingdom Wars `hpFrom`, `CLEARED_WORDING`, shared skin and voice) before deciding what to add.
   - in both: this is a change to a skill or a variant, not a new General.
   - An add-on pack: The General belongs to the deck the pack extends (`PACKS` in `src/lib/modes/registry.ts`) and has a `pack` tag. `okf` and `god` extend the Identity deck; Trận (`formation`) and Thế (`momentum`) extend Kingdom Wars. Name the deck and the pack in the sheet's counterpart row; the other deck is not touched.
   Put the findings and the developer's choice in the sheet's counterpart row, and do not touch the other deck unless the developer chose it.
2. **Fill the input sheet.** Copy [input-sheet.md](input-sheet.md) into the reply and fill it. Every row has a value and an origin: `dev`, a source URL, or `empty`. The developer types values or names a source to import from. Show the filled sheet back and wait for a reply confirming it. A missing value stays `empty` and becomes a question.
3. **Ask.** Start with a real question about whatever is unclear. Never offer to skip the questions.
4. **Write the rules.** First, for each skill, **REQUIRED SUB-SKILL:** use add-general-skill and wait for its table, and the preview storyboard it asks for, to be confirmed. Then one block per skill in the format of `docs/superpowers/specs/2026-10-23-alternate-generals-slice-3-rules.md`, with the edge cases in [input-sheet.md](input-sheet.md) answered inside it. Wait for "Correct" before any code. Add the General's Synergistic Partners (or "none") to the batch for confirmation too. Save the confirmed batch in `docs/superpowers/specs/`, dated.
   **Vietnamese gate.** Before any code, draft the Vietnamese for the General's name, title, every skill name and every skill wording (and any new prose the skills need), following `docs/superpowers/specs/2026-10-15-vietnamese-localization-design.md` and the Vietnamese casing rules in CLAUDE.md. Show it beside the confirmed English in one table and wait for the developer to approve it or change it. Only approved text is written into `data/locales/vi/`. It still ships as a draft for a native speaker's review (`npm run i18n:status`).
5. **Build** from the "Adding a General" section of `docs/architecture/content-and-extensibility.md`. Compare against `git show --stat` of the latest General commit, since file layout drifts. Paths are under `projects/content/`; the two decks differ, so first say which one:
   - **Identity:** data `data/generals/<force>/<id>.json`, imported in `data/generals/index.ts`; skills in the pack file `src/lib/generals/<pack>.ts` (`wei`, `shu`, `wu`, `qun`, `wind`, `fire`, `forest`, `mountain`, or an add-on pack's own file such as `okf2011`) as a `{ id, skills }` entry; the id in that pack's id list in `generals/index.ts`; for an add-on pack, `"pack": "<packId>"` (and `"year"` when the pack has years) in the data file, which keeps the General out of every game that did not switch the pack on; Vietnamese in `data/locales/vi/generals.json`; a simulator spec so a seeded game fires the skill.
   - **Kingdom Wars:** A record, skills and Vietnamese. The crawl scripts were removed, so a new record is made by hand:
     - **Record:** Write it in `data/decks/kingdom-wars/generals/<force>/<id>.json` and the identical object in `data/decks/kingdom-wars/generals.json`. Copy the fields of an existing record; `wikiKingdomWarsGenerals.spec.ts` compares the two.
     - **`pack`:** The add-on pack's id. It keeps the General out of every game that did not tick the pack. Leave it out for a base-deck General.
     - **`source`:** The `url` of the page the confirmed text came from, and the date it was read (`crawledAt`).
     - **`hpFrom`:** `identity` when the Identity General with the same id has the same HP and gender. Otherwise `manual`, with an entry in `generals-manual.json` (force, HP and gender).
     - **`maxHp`:** The printed value, also for a General with a half-HP cost. The engine takes the cost off in its slot.
     - **Skills:** A skill with Identity's wording needs only its Chinese name added to `CLEARED_WORDING` in `src/lib/kingdomWarsSkills.ts`. A skill with different rules, or with no Identity counterpart, is a variant in `src/lib/generals/kingdom-wars-<force>.ts`. Every skill of a record must be ready (`kingdomWarsAudit.spec.ts`).
     - **Difference note:** When the General differs from the Identity one, write what differs in `data/decks/kingdom-wars/differences.json`, keyed by the General's id. It is kept as data: The Wiki has not shown it since 2026-12-30.
     - **Vietnamese:** In `data/locales/vi/kingdom-wars-generals.json`, with the note as `differenceNote`.
   - **Skills tied to a slot, and formation skills (Kingdom Wars):** Flags on the `SkillDefinition`, never a check of the slot or a General id in the skill's own code.
     - **`slotOnly`:** `'main'` for a Main-only skill, `'deputy'` for a Deputy-only one. Test the General in both slots, with the max HP: In the other slot the skill is not offered and cannot reveal the General.
     - **`halfHpCost`:** `true` when the General counts half an HP less in that slot. Only beside `slotOnly` (`registry.spec.ts` checks it).
     - **`withFormationCall(skill, 'row' | 'siege')`** (`src/lib/shared/formation.ts`): Wraps a formation skill, sets its `formation` flag and adds the call. `formationMates` and `besiegersOf` tell the skill who it reaches.
     - **Whole games:** `projects/sim/src/formation.spec.ts` plays these rules with stand-in Generals. Keep every counter in it above 0 when real Generals change the deal.
   - **Skills that remove a General, or are gained in play (Kingdom Wars, the Thế pack):** Read "Soldiers and removing a General" in `docs/architecture/content-and-extensibility.md` first.
     - **`removeGeneral(state, seatId, slot, abilityId)`** (`src/lib/shared/removal.ts`): The one way to remove a General. What must happen after a General removes itself is a direct effect, never a step.
     - **`keepsCards`:** `'stash'` or `'pile'` on any skill that stores cards, so that they are discarded when its General is removed.
     - **A skill no General prints:** List it in `GAINED_ONLY_SKILLS` (`src/lib/generals/gainedSkills.ts`), with its name and text in `display.ts` and `prose.json`. `ofPlayer` makes it the player's own, whatever becomes of the Generals.
     - **Whole games:** A row per slot in `MOMENTUM_SEATS` (`projects/sim/src/kingdomWars.spec.ts`), and `momentum.spec.ts` with every counter above 0.
   - **Lord Generals (Kingdom Wars):** The record also has `lordOf`, the id of the General it replaces, and no entry in `synergistic-pairs.json`. Never set a skill's `lord` flag, which is Identity's; `lordSkill` gives the tag. Follow "Adding a Lord General" in `docs/architecture/content-and-extensibility.md`.
   - **Synergistic Partners (Kingdom Wars):** every confirmed partner gets an entry in `data/decks/kingdom-wars/synergistic-pairs.json` (`[idA, idB]`, listed once, in either order), **even when the partner is not in the deck yet**. The new General's `synergisticPartners` text lists each partner, and each partner already in the deck gets the new General added to its own list (pairs are mutual; `synergisticPartners.spec.ts` checks this for pairs whose Generals both exist). The engine's reward (`partnerReward`) needs nothing else. With no partners, add nothing.
   - **Vietnamese:** the text the developer approved at the Vietnamese gate, exactly; never text drafted after that gate.
   - **Both:** a spec for the skill; an engine hook only if the rules need one; bots in `projects/bots/src/lib/skills.ts` with a spec (a General with a slot-only skill may also need `slotValues` in its `DeckTable`, `projects/bots/src/lib/general-values.ts`, when it is worth more in one slot); display text in `src/lib/display.ts`; new Vietnamese prose in `prose.json`; each value's origin in the file's `source`.
   - **Skin:** the full-size original at `assets-src/generals/skins/classic/<force>/<pinyin>.png` (the classic portrait is required; other art sets are optional). Its phone-board face crop is optional: add `"classic/<force>/<pinyin>": [x, y, width, height]` to `projects/content/asset-crops-faces.json` to give the General one, an entry in `assets-src/generals/skins/skins.json` keyed by the base id (the value is `<force>/<pinyin>`, with no extension), and a record in `assets-src/manifest.json` (`localPath` without an extension). Then run `npm run assets:build`, which writes the shipped copy into `assets/` (a WebP for a skin); that folder is generated and never edited by hand. With no image add none of these: the placeholder shows, and the PR lists the gap.
   - **Death voice:** the original recording at `assets-src/audio/death/generals/<force>/<pinyin>.ogg`, filed under the same force as the skin, then `npm run assets:build`. The voice is found through the skin's entry, so a General needs its skin first. With no recording, add the id to `NO_DEATH_VOICE` in `src/lib/assets.ts`; the seat then plays its Kingdom's cry.
   - **Skin and voice are shared.** Both look up the base id, so a Kingdom Wars General with an Identity counterpart already has them. Only a General without one needs its own.
6. **Verify.** Run `npm run verify` (it includes `npm run assets:check`, which fails when `assets/` is out of date), the tests (`synergisticPartners.spec.ts` among them), and `npm run i18n:status`. Say plainly what failed or was skipped.
7. **Hand over.** One commit per General, `feat(content): Kingdom Wars <Name>`, holding the masters in `assets-src/`, the files `npm run assets:build` generated in `assets/`, and `assets/asset-lock.json` together; then a PR listing every `empty` item, every draft and every preview video not yet exported. Never push to `main` and never merge. After a stage merges, ask before deleting its branch.

## Rationalizations

| Thought | Reality |
|---|---|
| "The developer said to trust the source" | An import is a draft. Show the sheet and get the confirmation; it is one message. |
| "They're in a hurry and the rules are fine" | Write the rules anyway and wait for "Correct". Rule edge cases caused the earlier `fix(content)` commits. |
| "HP or gender is obvious" | Never fill a value nobody gave you. It stays `empty`. |
| "The placeholder is fine, no need to mention it" | List every missing skin, voice and draft in the PR. |
| "I'll write the rules while coding" | Rules first. |
| "The Vietnamese is just a draft, so I'll write it into the locale file" | A draft still needs the developer's approval at the Vietnamese gate. The native speaker's review comes later, on top of it. |
| "The partners are not in the deck yet, so skip the pair" | Add it anyway: the developer chose to list pairs ahead of their Generals. The spec only checks pairs whose Generals both exist. |
| "They only named one deck, so I'll skip the other" | Check both and report. Leaving the other deck alone is the developer's decision, not yours. |
