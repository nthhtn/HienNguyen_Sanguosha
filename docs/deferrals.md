# Deferrals

Work that was decided, on purpose, to leave for later.

Each entry has the same parts:

- **What is missing.** The gap, and where it lives.
- **Why it waits.** The reason it was left.
- **Revisit when.** What would bring it back.
- **Priority.** Identity entries only: Their tier and rank, listed together under Identity by priority.

When an item is done, delete its entry and say where it went in the commit.

## Contents

- [Identity by priority](#identity-by-priority)
- [Game engine](#game-engine)
- [Bots](#bots)
- [Game setup](#game-setup)
- [OKF add-on pack](#okf-add-on-pack)
- [Strategic Advantage add-on pack](#strategic-advantage-add-on-pack)
- [Trận (Formation) add-on pack](#trận-formation-add-on-pack)
- [Thế (Momentum) add-on pack](#thế-momentum-add-on-pack)
- [Deployment](#deployment)
- [Backend](#backend)
- [Presentation](#presentation)

## Identity by priority

The Identity entries below, ranked by how much each could hurt if Identity went to production as it is, and how likely it is to bite (ranked 2026-12-09, by judgment). Tier 1 is what to settle before turning Identity on.

- **Turned on.** Identity went to production on 2026-12-11, at the developer's request, with the Tier 1 entries still open.

### Tier 1: Settle before turning Identity on

Each could hurt players or the game if Identity went to production as it is.

1. **[One-General seats are only partly checked in a browser](#one-general-seats-are-only-partly-checked-in-a-browser).** Verification: A local game was played into the first rounds on 2026-12-09 and was fine, but none to the end, none online with a second person, and the result screen was not reached.
2. **[The role leak check misses some shapes](#the-role-leak-check-misses-some-shapes).** Integrity: A hidden role leaking ruins the game. Nothing leaks today, and the check now covers more shapes, but a new shape could still slip past it.
3. **[Small rough edges in the Lord skills](#small-rough-edges-in-the-lord-skills).** Rules: Mostly resolved on 2026-12-09. What is left is a Lord pass that still tells he holds a card, and the Yuan Shao bot's early Peaches.
4. **[Identity bot balance: Rebels dominate at even seat counts](#identity-bot-balance-rebels-dominate-at-even-seat-counts).** Bots: Rebels win 65% at 8 seats and the Lord side wins 15% at 4 seats, so Play vs Bots would feel skewed.
5. **[Identity bots are not tuned for Lord skills](#identity-bots-are-not-tuned-for-lord-skills).** Bots: The bots answer the windows legally but do not aim for them, and other under-used skills are not measured.
6. **[The Vietnamese role names and Identity strings are drafts](#the-vietnamese-role-names-and-identity-strings-are-drafts).** Text: A native speaker needs to review them, the new Rules pages included, and "Vương triều chiến" still names Identity.
7. **[The Identity Rules pages are not seen in a browser](#the-identity-rules-pages-are-not-seen-in-a-browser).** Verification: Mostly looked at on 2026-12-09. What is left is the Turn page's scenes and the Overview and Glossary on a phone width.

### Tier 2: Fix soon, not a gate

Each is a real gap that does not stop Identity from being turned on.

8. **[Identity bots infer roles only from the public log](#identity-bots-infer-roles-only-from-the-public-log).** Bots: Mostly resolved on 2026-12-25. What is left is a Traitor who does not weaken the stronger side, and no reading of seating or passes.
9. **[The online mode picker has rough edges](#the-online-mode-picker-has-rough-edges).** Screens: Cosmetic: The Vietnamese room row reads "Quốc chiến" alone, and the other seats have no countdown while the Lord chooses.
10. **[The Identity deck (`identity`) in Game Setup](#the-identity-deck-identity-in-game-setup).** Setup: It is dev-only for now, and the entry holds the plan for turning it on.

### Tier 3: Low risk or debt

Gaps left on purpose, or ones nothing can reach today.

11. **[Bloodline has no preview film](#bloodline-has-no-preview-film).** Content: Passive, so it has no film yet; the Wiki and the Lord Skills page show it without a button.
12. **[There is no Identity Tutorial](#there-is-no-identity-tutorial).** Content: Left out on purpose; the Lord Skills page and the scenes are done.
13. **[Identity HP lives in the combined HP fields](#identity-hp-lives-in-the-combined-hp-fields).** Debt: The values are right and only the field names are off.

### Not ranked: Shared with other modes

Left by Identity work, but not specific to it.

- **[Guozhan's seat limits ignore the content pack](#guozhans-seat-limits-ignore-the-content-pack).** Harmless while both packs give the same maximum.
- **[The bot view uses seed 0 as its placeholder](#the-bot-view-uses-seed-0-as-its-placeholder).** Theoretical: No bot reads it. It came in with the Identity bots but is not specific to the mode.

## Game engine

### Banish (Cao Pi) and Entrenched (Cao Ren) draw after they turn over, not before

- **What is missing.**
  - The deck says "draw X cards, then stack/unstack" his/her character cards.
  - The engine (`exile` and `entrench` in `projects/content/src/lib/generals/forest.ts`) turns the seat over first and draws second.
  - The log line `history.exiled` reads "turns over and draws cards".
  - The end state is the same; the order is not.
- **Why it waits.**
  - The preview films follow the deck (decided 2026-11-09).
  - No game depends on the order.
- **Revisit when.**
  - Banish is next touched.
  - Then draw first and turn over second, in the engine, its spec and the two log lines (English and Vietnamese).
  - The Banish and Entrenched films need no change then.

### The game can end while a seat is still dying

- **What is missing.**
  - On seed 138 (11 seats, `rule-based`), Zhou Tai reveals his Deputy to use Refusing Death during his own rescue round.
  - The reveal ends the game, and he is left living at 0 HP before `stays-alive` is logged.
  - Noted on 2026-11-11.
- **Why it waits.**
  - Whether the win check should wait until a rescue round finishes is a rules question for the developer.
  - The property invariant (`checkInvariants`) skips a seat whose rescue round the game's end cut short.
- **Revisit when.**
  - The rule is decided.
  - Then either hold the win check until no rescue round is open (engine) or keep the invariant as it is.

### Identity HP lives in the combined HP fields

- **Priority.** Tier 3, rank 13 of 13 (Debt). See [Identity by priority](#identity-by-priority).

- **What is missing.**
  - The spec says Identity uses plain HP: The General's printed HP.
  - A one-General seat keeps it in `combinedHp` and `maxCombinedHp`, the fields Guozhan uses for its shared pool.
- **Why it waits.**
  - The values are right, and renaming the fields touches the engine, content, bots, app and server for no change in play.
- **Revisit when.**
  - The seat HP fields are next reworked, or a mode needs both kinds of HP.

### Part 4's all-bot balance gate failed on one run and shipped anyway

- **What is missing.**
  - At 8 seats on seed 2600000 the all-bot force gap was 44.2 against 32.3 before Part 4 (limit +5), because 14 Ambitionist seats won nothing.
  - Without Ambitionists the gap was 32.7 against 31.1.
  - In all-bot games Qun wins 44 to 49% (before: About 10%), while the leading force wins 7 to 14 pp less.
  - Recorded on 2026-11-12.
- **Why it waits.**
  - The developer chose to ship for the head-to-head gain (+6.6 to +7.2 pp).
  - The gate metric is fragile to tiny groups.
- **Revisit when.**
  - Force balance or General picks are tuned again.
  - Then use a minimum group size or the four Kingdoms only, and look at why Qun dominates all-bot games.

### Identity bots infer roles only from the public log

- **Priority.** Tier 2, rank 8 of 13 (Bots). See [Identity by priority](#identity-by-priority).

- **What is missing.**
  - A bot does not use seating, turn order, or what a seat did not do (a pass, a Sha it could have aimed elsewhere).
  - The Traitor does not weaken the stronger side: He attacks likely Rebels first, whoever is ahead.
  - The Lord side reads its allies right 69% of the time at 5 seats and 71% at 6, because the Traitor looks loyal.
  - Recorded on 2026-12-02, updated on 2026-12-25.
- **Resolved.** On 2026-12-25, in `docs/superpowers/specs/2026-12-25-identity-bot-role-reading-design.md`: Bots weigh every role deal the counts allow, read Peaches and Wuxies on any seat, no longer read an area attack as hostile, and protect the Lord.
- **Why it waits.**
  - The Traitor's play needs a design of its own; the role chances it would use now exist.
- **Revisit when.**
  - The Traitor's play is designed, or Identity bots are judged too easy to fool.

### Identity bot balance: Rebels dominate at even seat counts

- **Priority.** Tier 1, rank 4 of 13 (Bots). See [Identity by priority](#identity-by-priority).

- **What is missing.**
  - Sweep `identity-balance 500 4-8 rule-based 20001` on 2026-12-25, after the role reading, gave Lord side, Rebel and Traitor win shares of 15.0, 59.2 and 25.8% at 4 seats; 62.6, 21.6 and 15.8% at 5; 32.8, 60.0 and 7.2% at 6; 57.0, 34.2 and 8.8% at 7; 31.0, 65.0 and 4.0% at 8.
  - Rebels dominate at 4, 6 and 8 seats, and the Traitor wins 4% at 8.
  - Better reading does not settle it: Even a Lord side that knew every role won 37% at 8 seats.
  - Games average 135 to 267 actions.
- **Why it waits.**
  - The acceptance criterion (no unfinished game, Lord side and Rebel each at least 15% at every seat count) is met at 5 to 8 seats, and the 2026-12-25 work tuned for play, not balance.
  - Human play has no data yet.
- **Revisit when.**
  - The developer decides the even-seat balance matters: Look at tactics or the role mix, tune `role-weights.ts`, and re-run the sweep.

### The Identity Rules pages are not seen in a browser

- **Priority.** Tier 1, rank 7 of 13 (Verification). See [Identity by priority](#identity-by-priority).

- **What is missing.**
  - The mode switch, the Identity pages and the shared pages in Identity mode are covered by specs, and on 2026-12-09 they were looked at in a browser.
    - **Seen and fine:** The Overview, Setup and Roles, Winning and Kills, and Glossary on a desktop in Vietnamese, the Overview and the shared pages in English (text scanned for Force, Deputy, Allegiance and reveal), and Setup and Roles and Winning and Kills on a phone width (375 px), with the sticky bars.
    - **Found and fixed:** The scenes on the shared Attack and Judgment pages showed a Force name and colour on every seat (a seat now shows neither on an Identity page), and an arrow in the kill scenes was left alone at the end of a line.
    - The Lord Skills page was looked at on a desktop in English, and the Escort film played from its button.
  - The app is light only (`color-scheme: light`), so there is no dark theme to check.
  - **Not seen:** The Turn page's scenes in Identity mode, the Overview and Glossary on a phone width, and the sticky bars between 600 and 720 px.
  - Recorded on 2026-12-09.
- **Why it waits.**
  - Identity went to production on 2026-12-11 with these pages only partly seen.
- **Revisit when.**
  - The developer looks at the pages.

### There is no Identity Tutorial

- **Priority.** Tier 3, rank 12 of 13 (Content). See [Identity by priority](#identity-by-priority).

- **What is missing.**
  - An Identity Tutorial: lessons on the real board against scripted bots, as the Kingdom Wars Tutorial has.
  - The Lord Skills Rules page was added on 2026-12-09, with each skill's film; the Overview, Setup and Roles, and Winning and Kills pages have scenes.
  - Recorded on 2026-12-09.
- **Why it waits.**
  - The developer chose roles, winning, setup and the Lord skills for the first version, and the Tutorial's lessons need a design first.
- **Revisit when.**
  - The developer wants Identity taught on the board.

### Bloodline has no preview film

- **Priority.** Tier 3, rank 11 of 13 (Content). See [Identity by priority](#identity-by-priority).

- **What is missing.**
  - The other eight Lord skills have English and Vietnamese films (`assets/preview/`, listed in `index.json`); Yuan Shao's Bloodline, a passive skill, has none, so the Wiki and the Lord Skills page show it without a Play Preview button.
  - The earlier entries that said "nine" Lord-skill films counted it by mistake.
  - Recorded on 2026-12-09.
- **Why it waits.**
  - A film needs the add-general-skill-preview flow: A confirmed storyboard in both languages, then the render.
- **Revisit when.**
  - The developer wants every Lord skill filmed: Run the flow for Bloodline.

### Small rough edges in the Lord skills

- **Priority.** Tier 1, rank 3 of 13 (Rules). See [Identity by priority](#identity-by-priority).

- **What is missing.**
  - The bot Peach rule reads HP, not the hand limit, so a Yuan Shao bot plays Peaches early.
  - A Lord who holds a matching card is still asked while one who holds nothing is skipped silently, so a public pass by him tells others he holds a card (the helpers' passes are no longer logged).
  - Recorded on 2026-12-07.
- **Resolved.** On 2026-12-09, as "Rulings of 2026-12-09" in `docs/superpowers/specs/2026-12-04-identity-lord-skills-zuo-ci-design.md`: Helper passes, a refused Takeover and a cancelled Amber Sky pick, the attacker as a helper, Violent Tyrant's order, and the generic history line for a helper's Duel answer.
- **Why it waits.**
  - None of them breaks a rule, and each needs a small decision or an engine read.
- **Revisit when.**
  - The Lord skills are played by people and one of them gets in the way.

### Identity bots are not tuned for Lord skills

- **Priority.** Tier 1, rank 5 of 13 (Bots). See [Identity by priority](#identity-by-priority).

- **What is missing.**
  - The nine Lord skills now exist, but the bots only answer their windows legally: They decline an ask, answer a helper window only for an ally Lord, never use Amber Sky or Takeover, and a bot Sun Ce never refuses a Takeover.
  - A bot Dong Zhuo, Cao Pi or Sun Ce plays no differently for holding the skill, and no bot rates a Lord skill when it picks a General (`GENERAL_VALUES`).
- **Why it waits.**
  - Tuning needs the skills played by people first, then a sweep.
- **Revisit when.**
  - The developer decides the Lord skills matter for the balance: Add bot rules and re-run the sweep.

### The role leak check misses some shapes

- **Priority.** Tier 1, rank 2 of 13 (Integrity). See [Identity by priority](#identity-by-priority).

- **What is missing.**
  - `findRoleLeaks` (`projects/sim/src/leaks.ts`) catches a role on a seat object (`id` beside `role`), in a record that names the seat in another field beside its role (`{ seatId, role }`), in a `['seat-1', 'rebel']` pair, and under a seat id key (widened on 2026-12-09).
  - A role in a longer tuple, or in a record that holds the seat id and the role only in different nested objects, would still pass unseen.
- **Why it waits.**
  - No view has such a shape today, and a general scan would flag public roles.
- **Revisit when.**
  - A new view or log event carries seats in another shape.

### Hulao Gate: Balance and Lü Bu's Weapon

- **Priority.** Not ranked: Hulao Gate only.

- **What is missing.**
  - **Balance.** In bot-only games the Allies win 29 of 30 (59 of 60 over seeds 1-60).
  - **Weapon.** The Lü Bu bot keeps equipping a Weapon after the flip, which switches off Divine Halberd.
- **Why it waits.**
  - The simulator test checks correct play, not balance, and tuning was out of scope.
- **Revisit when.**
  - Hulao Gate bots are next tuned.

### Hulao Gate: Stale death-penalty offer

- **Priority.** Not ranked: Hulao Gate only.

- **What is missing.**
  - The death-penalty offer can go stale when Memory (OKF Bu Lianshi) heals the seat first. This can happen in a normal game: The mode's `packIds` include `okf`, so Bu Lianshi can be dealt to an Ally.
  - **Consequence.** A wasted Recover offer: The seat is offered Recover 1 HP though it is no longer hurt.
  - **Possible fix.** Decide between Recover and Draw when the choice opens, not when the death is handled.
- **Why it waits.**
  - The cost is small: One wasted offer in a rare sequence.
- **Revisit when.**
  - The death penalty is next touched, or a player reports it.

### Hulao Gate: No flip on a max HP loss

- **Priority.** Not ranked: Hulao Gate only.

- **What is missing.**
  - Lü Bu does not flip on `MaxHpReducedEvent`, only on damage and HP loss.
- **Why it waits.**
  - Ma Dai's Sneak Attack (OKF) can lower his max HP, but it goes through `LoseHpEffect` first, so the flip still fires.
  - No other card or skill in the mode lowers his max HP.
- **Revisit when.**
  - A skill that reduces max HP without an HP loss can reach Lü Bu in this mode.

### Hulao Gate: Death listeners on other seats miss a Retreat

- **Priority.** Not ranked: Hulao Gate only.

- **What is missing.**
  - Skills of other seats that listen for an elimination do not fire when an Ally retreats, because `applyRetreat` discards the seat's cards inline and never eliminates it.
  - **Unnatural Death (Cao Pi).** It listens on `before:DiscardZoneEffect` for an eliminated seat (`generals/forest.ts`), so a Cao Pi Ally does not take a retreating Ally's cards.
  - **Breaking Links.** It listens on `after:SeatEliminatedEvent` (`generals/mountain.ts`), but it is in the `god` pack, which the mode does not deal.
  - The dead Ally's own death skills and the death penalty do run, on `after:SeatDiedEvent`.
- **Why it waits.**
  - The cost is small: A Cao Pi Ally does not take a retreating Ally's cards. The ruling of 2026-12-21 was to record it, with no engine change.
- **Revisit when.**
  - Another death listener of another seat matters in Hulao Gate, or Retreat's discard is next reworked.

### Hulao Gate: Lü Bu's form picture is missing where no seat is known

- **Priority.** Not ranked: Hulao Gate only.

- **What is missing.**
  - Lü Bu keeps his normal art wherever a picture is drawn from a General id alone, with no seat or flip mark to read.
  - These are the General picks in the selection panel and the choice dialog, and the Compete, Judgment and Ask panels.
- **Why it waits.**
  - Each needs its seat passed down to the picture; the cost is small and the seat tiles, dialogs and victory board, where the form is seen, are done.
- **Revisit when.**
  - A Hulao Gate screen shows Lü Bu in one of those panels and the old art looks wrong.

### Hulao Gate: Retreat is not stored as a result

- **Priority.** Not ranked: Hulao Gate only.

- **What is missing.**
  - `closeGame` in `server/rooms/roomService.ts` saves seat results only for `DEFAULT_MODE_ID` (Guozhan), so no Hulao Gate seat result is stored at all.
  - `server/profile/seatResults.ts` stores only `eliminated`, so once Hulao Gate seats are stored, a seat that ended in Retreat would be recorded as not eliminated.
- **Why it waits.**
  - The profile shows no per-seat detail for modes other than Guozhan yet.
- **Revisit when.**
  - The profile stores seat results for Hulao Gate.

### Hulao Gate: Vietnamese is draft

- **Priority.** Not ranked: Hulao Gate only.

- **What is missing.**
  - All Hulao Gate Vietnamese text is draft.
  - Lü Bu is spelled "Lã Bố", as in the existing General data.
  - The terms Retreat, Regroup and Marshal await native review.
- **Why it waits.**
  - A native speaker reviews new Vietnamese (`npm run i18n:status`).
- **Revisit when.**
  - A native speaker reviews the draft.

### Hulao Gate: No Library pages

- **Priority.** Not ranked: Hulao Gate only.

- **What is missing.**
  - **Library.** `inLibrary: false`: The mode has no Library pages of its own. Its Rules page is under Other Modes.
  - The mode is in production since 2026-12-30.
- **Why it waits.**
  - It reuses Identity's cards and Generals, so its own pages would mostly repeat them.
- **Revisit when.**
  - Players look for the mode in the Library.

## Game setup

### The Identity deck (`identity`) in Game Setup

- **Priority.** Tier 2, rank 10 of 13 (Setup). See [Identity by priority](#identity-by-priority).

- **What is missing.**
  - Identity is on in production since 2026-12-11: `MODE_REGISTRATIONS.identity` and `PACKS.identity` are production, and `FEATURE_FLAGS.identity` is on in every build. Online rooms offer it, and so does Guozhan with the Identity pack.
  - The local Setup screen still picks Identity through the deck picker (the deck `identity` plays Identity mode there), while online it is a mode chosen beside a content pack.
- **Why it waits.**
  - The local Setup screen is development-only (offline play), so no production player meets the deck picker.
- **Revisit when.**
  - The local Setup screen is next reworked: Move it to the mode picker, so the deck no longer decides the mode.

### Guozhan's seat limits ignore the content pack

- **Priority.** Not ranked: It is shared with other modes. See [Identity by priority](#identity-by-priority).

- **What is missing.**
  - A Guozhan room's seat limits are the ones computed for the default deck (`guozhanMaxSeats` depends on the deck), also when the room uses the Identity pack.
  - It behaved the same way before modes existed.
- **Why it waits.**
  - The two packs give the same maximum today.
- **Revisit when.**
  - A pack changes how many seats Guozhan can deal.

### Lobby sides hint is positional for two sides

- **Priority.** Not ranked: It is shared with other modes. See [Identity by priority](#identity-by-priority).

- **Done in Hulao Gate's groundwork.**
  - The hint is generic and every mode's side ids are checked for `lobby.side.<id>` and `lobby.moveTo.<id>` keys.
- **What is missing.**
  - The `lobby.sidesNeeded` hint template is still positional for two sides, so a mode with three or more sides needs a rework.
  - `lobby-sides.ts` builds the `lobby.side.<id>` and `lobby.moveTo.<id>` keys with `as MessageKey` casts, which skip key checking.
  - Members with a null or unknown side show in no column (only dev rooms from before migration 0010).
- **Why it waits.**
  - Landlord and Hulao Gate both have two sides.
- **Revisit when.**
  - A mode declares three or more sides.

### The online mode picker has rough edges

- **Priority.** Tier 2, rank 9 of 13 (Screens). See [Identity by priority](#identity-by-priority).

- **What is missing.**
  - The registry and the server still accept a Guozhan room with the Identity pack (2026-12-08: no screen offers it).
  - Optional expansions will be checkboxes beside the mode; the room contract already carries `contentPackIds` for them.
  - In Vietnamese the room list row for Guozhan with Kingdom Wars reads "Quốc chiến" alone, because both names are that word, where English reads "Guozhan · Kingdom Wars".
  - The other seats have no countdown of their own while the Lord chooses.
- **Resolved.** On 2026-12-09: The lobby summary for non-hosts names only the mode, and a lobby keeps the room's own mode in its picker (a radio that cannot be chosen) when the server no longer offers it.
- **Why it waits.**
  - Each is cosmetic.
- **Revisit when.**
  - The picker is next touched.

## OKF add-on pack

### The OKF pack went live without a full browser check

- **What is missing.**
  - All five slices exist, 2011 to 2015 (56 Generals), and the pack is in production since 2026-12-30 by the developer's decision.
  - No record says that every General was played in the running app; the 2014 and 2015 ones were not (below).
- **Why it waits.**
  - Playing them is the developer's check.
- **Revisit when.**
  - A player reports a General that misbehaves.

### Reworked Generals and later revisions

- **What is missing.**
  - **Reworks.** Reworked versions of earlier Generals are skipped in 2014 and 2015: Only the new Generals are in, in their original wording.
- **Why it waits.**
  - The developer chose new Generals and original wording for the 2014 and 2015 slices.
- **Revisit when.**
  - A rework or later revision is asked for.

### OKF Generals have no death voice and draft Vietnamese

- **What is missing.**
  - **Voice.** OKF Generals play their Kingdom's cry (`NO_DEATH_VOICE`), except Xu Sheng, who has a recording. Ma Dai's `shu/madai.ogg` ships too, but is unused.
  - **Vietnamese.** All of it is draft (`npm run i18n:status`), including the preview films' captions and the prompts the pack added.
  - **Preview films.** Checked on still frames only; nobody has watched them play.
  - **English wording.** Written from each page's summary with digits, so the Vietnamese matches; some skill texts add developer rulings the page does not state.
- **Why it waits.**
  - The sources have no audio, nobody has decided on Ma Dai's file, and a native speaker has not reviewed the Vietnamese.
- **Revisit when.**
  - Voice files are supplied, or the Vietnamese review begins.

### OKF 2014 rules limits

- **What is missing.**
  - **Loyal Bravery.** Stonebreaking Axe can still force damage after Zhou Cang has given the Shan away.
  - **Reckless Abandon.** Cards cleared from a whole zone at once are not offered.
  - **Distant Charge.** Once complete it lasts for the turn, even if Wu Yi then loses a horse.
  - **Browser check.** No 2014 General has been played in the running app.
- **Why it waits.**
  - Each is a rare case, and the browser check is the developer's.
- **Revisit when.**
  - The developer plays the pack.

### OKF 2015 rules limits

- **What is missing.**
  - **Developer calls.** Clear Insight needs at least 1 hand card, and Banquet of Treachery offers the equipment option only to a seat wearing something.
  - **Trap.** The borrowed card can be used, or answer a Sha, Coerce or a rescue; it can't be another skill's material.
  - **Rise and Decline.** Its order against other skills at the same damage is checked in the content tests only, not in a real game.
  - **Browser check.** No 2015 General has been played in the running app.
- **Why it waits.**
  - Each is a rare case or the developer's to check.
- **Revisit when.**
  - The developer plays the pack.

## Strategic Advantage add-on pack

- **All four parts are built.** The pack is in production since 2026-12-30 (`PACKS.strategicAdvantage.production`), by the developer's decision.
- **Still open while it is on:**
  - The rights to the 12 card pictures: They are most likely the publisher's, and no source states a licence.
  - Voices for the new Tools, below.
  - A native speaker's review of the Vietnamese text, which is all draft.

### Some of the new card pictures are small

- **What is missing.**
  - All 12 new cards have a picture since 2026-12-28, but the full card faces are only 200 px wide (the other cards ship at 320), so their Chinese text is soft. Only the Rules scenes draw full faces, and none uses these cards yet.
  - Wooden Ox's art for the Play screen and the Wiki is 190 px wide; the other 11 are at full size.
- **Why it waits.**
  - No larger pictures without a watermark were found.
- **Revisit when.**
  - Better scans turn up: replace the masters in `projects/content/assets-src/playing-cards/` and build.

### The new Tools have no voice

- **What is missing.**
  - The pack's new Tools are not in `TOOL_VOICES` (`projects/app/src/app/game-board/event-sounds.ts`) and have no voice file, so they are played silently.
- **Why it waits.**
  - No voice files exist for them.
- **Revisit when.**
  - Voice files are made or found.

### Bot play of the pack is basic

- **What is missing.**
  - The bot rules (`projects/bots/src/lib/rules/strategic-advantage.ts`) have not been tuned by simulation.
  - The shipped bots never swap worn armor, except to Iron Armor.
  - They wear the pack's Green Dragon Blade and Sky Scorcher as any weapon: Only into an empty slot.
  - With Sky Scorcher a bot aims at every foe it may, and does not weigh that a dodge ends the Sha.
  - They do not plan a Lure Tiger to split a formation, or to leave a dying foe without a Peach.
  - The Treasure rules (`projects/bots/src/lib/rules/treasures.ts`) are not tuned either. A bot uses Wooden Ox only for a card above its hand limit, and moves it only to an ally with at most 1 hand card.
  - The alliance mark rule (`projects/bots/src/lib/rules/alliance-marks.ts`) is not tuned. A bot does not weigh what the cards are worth to the receiver, and gives to no one who would not make it draw.
- **Why it waits.**
  - The design asks for basic rules only, and swapping other armor would change games without the pack.
- **Revisit when.**
  - Kingdom Wars bots are next tuned.

### Fight Together's menu names seats, not Kingdom sizes

- **What is missing.**
  - The card's two menu items list the target seats; they do not say "big Kingdoms" or "small Kingdoms".
- **Why it waits.**
  - The menu labels plays by their targets; naming a group needs a label from content.
- **Revisit when.**
  - Players pick the wrong group, or the play menu is next reworked.

### A dead player still gets an extra turn they were granted

- **What is missing.**
  - A player who gains an extra turn (Threaten Emperor, Liu Shan) and dies before it starts still has an empty turn. A turn number is spent, and the order then goes on correctly.
- **Why it waits.**
  - It is rare, blocks nothing, and is older than the pack.
- **Revisit when.**
  - The turn order is next changed: Skip eliminated seats when `advanceTurn` takes one from `extraTurnStack`.

### Descend into Chaos asks a lured player for nothing

- **What is missing.**
  - A lured player is asked to pick a target and then for a Sha they cannot play. They lose 1 HP either way.
- **Why it waits.**
  - The outcome is right; only the two prompts are wasted.
- **Revisit when.**
  - The skill or Lure Tiger is next changed.

### Screen readers miss the crown on a phone seat

- **What is missing.**
  - The `aria-label` of a phone seat tile hides the big-Kingdom crown, and the chain mark, from screen readers.
  - Seat Details shows no crown.
- **Why it waits.**
  - It needs the tile's label and Seat Details reworked together.
- **Revisit when.**
  - The phone board's accessibility is next worked on.

### A declined Breastplate can ask a hidden skill again

- **What is missing.**
  - A hidden Kong Rong who declined to reveal for Celebrity is asked again after declining Breastplate.
  - **Cause.** The declined reveal is remembered only by `UnaskedEffect` (`projects/engine/src/lib/pipeline/resolve.ts`), and the damage Breastplate hands back is a new effect without it.
- **Why it waits.**
  - The cost is one repeated question in a rare case; the fix is an engine change.
- **Revisit when.**
  - Another card or skill hands an effect back the same way, or a player reports it.

### The Response window drops its damage line for Breastplate

- **What is missing.**
  - When Breastplate would ask, the Response window says the effect goes ahead instead of naming the damage (`outcomeOf` in `projects/app/src/app/game-board/response-description.ts`).
  - Fantasy has the same gap.
- **Why it waits.**
  - The preview returns the ask, not the damage behind it, and the game itself is right.
- **Revisit when.**
  - The Response window's outcome line is next changed.

### A stored pack game will not replay once the pack gains cards

- **What is missing.**
  - A game stored with the pack ticked will not replay after a later part registers more of the pack's cards.
  - Part 2 did this: A pack game stored after part 1 does not replay now, as Jade Seal and Wooden Ox are dealt.
  - **Cause.** `replay` (`projects/server/src/game/engineGame.ts`) rebuilds the deck from the current card registry, and `buildDeckSpec` leaves out a card the registry has no definition for, so a newly registered card changes the deal.
  - On restart with a new build id, a game still running fails the hash check and is closed as `outdated`.
  - With an unchanged build id (`dev` when none is set), hashes are not checked, so the replay can fail or rebuild a different game.
  - Games without the pack are not affected.
  - The same holds for the Trận pack: A game stored with it before Lord Liu Bei was added is closed as `outdated`.
- **Why it waits.**
  - Strategic Advantage is complete, so no more cards are planned for it. The Trận pack is not offered in production.
- **Revisit when.**
  - A card is added to Strategic Advantage, which players use since 2026-12-30: Their running games with the pack would be closed as `outdated`.
  - The Trận pack is about to be switched on.

### Comity leaves out the cards discarded up to Wooden Ox

- **What is missing.**
  - When Kong Rong pays or discards several cards at once, and a worn card whose leaving causes another event goes before another card, Comity offers only the cards discarded after that worn card.
  - Example: Discarding Crossbow, Wooden Ox and a Mount in that order offers only the Mount.
  - Silver Lion's recovery does this today. Wooden Ox does it when cards lie under it.
  - **Cause.** `discardedRun` (`projects/content/src/lib/generals/kingdom-wars-qun.ts`) reads the unbroken run of his discards at the end of the log, and the other event breaks the run.
- **Why it waits.**
  - It is a rare case, it was there before the pack for Silver Lion, and he can still give the cards discarded after it.
- **Revisit when.**
  - Comity is next changed, or a player reports it.
  - Looked at again on 2026-12-30, when Comity was changed for Reign of Zhangwu, and kept: It is another break in the run, and a fix changes the stored states of games already played.

## Trận (Formation) add-on pack

- **All 4 parts are built:** The rules, the 8 Generals, Lord Liu Bei with the Lord rules and Dragon Phoenix, and the finishing part with the Rules page, the films and four voices. The pack is off in production (`PACKS.formation.production`); where it is offered, ticking it deals the Generals.

### Before the pack is switched on

- **What is missing.** No more building. Before players get the pack:
  - Two missing voices and the native Vietnamese review, each below.
  - What nobody has seen in the running app yet: "The pack was judged only partly in a real game", below.
  - A decision about "Lord Liu Bei wins too often in bot games", below.
  - The decision to switch it on: `PACKS.formation.production` is still false.
- **Why it waits.**
  - Each is the developer's to supply or decide.
- **Revisit when.**
  - The developer wants the pack in production.

### Pictures, voices and films of the 8 Generals and the Lord

- **What is missing.**
  - **Films in motion.** All 19 skills have a film in both languages (38 films). They were checked as stills, not watched while playing, and their Vietnamese captions are draft.
  - **Voices.** A General without a voice has its Kingdom's cry when it dies.
  - **Pictures.** All 9 Generals have one. Of the five added on 2026-12-30, Cao Hong's is cut from the larger picture on the Sanguosha wiki (wiki.biligame.com), whose terms were not checked. The other four come from the QSanguosha Hegemony project, which shares its materials under CC BY-NC-ND 4.0 (credit, no commercial use, no altered versions). The art itself belongs to its publisher and artists. `assets-src/manifest.json` records each source.
  - **Dragon Phoenix**, the pack's weapon, has the card picture of the 2013 printing, from Baidu Baike, whose terms were not checked. The second effect printed on it (a killed player may rejoin with a General of your Kingdom) is the old one. The game plays the approved text, which matches the 2019 edition as the Moegirl wiki is reported to give it.

| General | Picture | Death voice |
|---|---|---|
| Deng Ai, Jiang Wei, Yu Ji | Identity's | Identity's |
| Xu Sheng | Identity's | His own, in both decks |
| Cao Hong, Jiang Qin, Empress He | Their own | Their own |
| Jiang Wan & Fei Yi | Their own | Missing |
| Lord Liu Bei | His own, not Liu Bei's | Missing: `NO_DEATH_VOICE` lists him, and he never uses Liu Bei's |

- **Why it waits.**
  - The developer supplies the pictures and voices.
- **Revisit when.**
  - The pictures arrive, or a voice is found.

### New texts are draft

- **What is missing.**
  - A native speaker's review of all the pack's text: Its name, the skill tags, the siege mark, the formation call, the Rules page, and the 8 Generals and Lord Liu Bei with their skills, difference notes, prompts, Action History lines and film captions.
- **Why it waits.**
  - It needs a native speaker.
- **Revisit when.**
  - The Vietnamese review begins.

### The pack was judged only partly in a real game

- **What was seen.** Local games on 2026-12-28, dev previews and games on 2026-12-30. All of it reads well:
  - The siege marks on the desktop board.
  - Jiang Qin's private look on desktop.
  - Yu Ji's question and choice of Illusion on the phone board, in Vietnamese.
  - The Lord, in Vietnamese, on desktop and at a phone's size: The Start window with his tile, becoming the Lord (badge, colours, history line), the General window, the Game Over columns and his Wiki entry.
  - The Lord, in Vietnamese and English: The hint in General Selection, Stirring Edict's question, the Used and Lost tags, and the colours after his death with their history lines.
  - An online game against bots: Becoming the Lord, leaving and rejoining.
- **What is missing.**
  - **The siege mark on a phone** was not seen.
  - **The call button** was not seen with the real Generals.
  - **Ambitionists rejoining** when a Lord is revealed was not seen.
  - **An online game between two people** with the pack was not seen. A server test plays one to its end.
  - **A real phone** was not used.
- **Why it waits.**
  - It needs a phone, a second player, or a game that happens to reach these moments.
- **Revisit when.**
  - The pack is played by people for the first time.

### A few skills still take two history lines

- **What is missing.** The Action History shows one use of these skills twice:
  - **Call of Valour and Banquet of Treachery:** The log holds two "used" events for one use. Release Into Abyss shows the same pair, but its log was not checked.
  - **Clever Change:** Its outcome line is followed by "used Clever Change".
- **Why it waits.**
  - The history cannot tell the two events from two real uses, and logging one fewer changes the stored games.
- **Revisit when.**
  - A change to these skills makes older games outdated anyway.

### Before the next Lord General

- **What is missing.** Some of what was built for Lord Liu Bei holds only while he is the only Lord:
  - **The strengthened tag** is named after his Banner: "Five Tigers Banner" (`skill.state.strengthened` in `en.ts` and `vi.ts`).
  - **`strengthensKingdom`** strengthens every skill of its Kingdom that has a `strongerVersion`. A second Lord could not strengthen other skills.
  - **Kept cards:** `claimsCard`, `takenWhenWorn` and `lastKeeperUse` assume that who keeps a card also takes it from others.
  - **Reign of Zhangwu** is tied to its one weapon, Dragon Phoenix. It should become a factory that is given the weapon.
- **Why it waits.**
  - One Lord does not show which parts the others share.
- **Revisit when.**
  - The next Lord General is specified, before any code for him.

### Bots and the pack

- **What is missing.**
  - **Two Shan.** Shipped bots spend a lone Shan on a Sha that needs two, as they do against Matchless today (`answerRule` is off).
  - **Slot values.** `ctx.generalValue` in the bots has no slot, so a rule that reads it does not see `slotValues`. Two Generals have one, both made by hand: Dong Zhuo as Main and Sun Ce as Deputy (the Thế pack). The choice of Generals does read them.
  - **Showing the General.** A bot reveals nothing in its one reveal window, except to become the Lord, and a formation skill never asks to reveal. A bot shows a General whose only skill is a formation skill by accident at most, and so hardly ever calls.
  - **Wuxie for others.** Kingdom Wars bots play Wuxie only for themselves, so Heaven's Cover rarely helps a mate.
  - **Swapping the weapon.** A bot Lord never replaces a worn Dragon Phoenix to draw 2 cards, as bots never swap a worn Weapon.
  - **What a bot gives away.** A bot always becomes the Lord when it can, so one that reveals nothing on its first turn shows that it could not.
  - **Instigate** is rated low in `skill-danger.json`, although Jiang Wei is stronger here: Ratings go by skill id, and a higher one would change Identity games.
- **Why it waits.**
  - `answerRule` was left off by an earlier decision for all of Kingdom Wars.
  - No General of the pack has a formation skill alone.
  - The two slot values are guesses, as the packs' Generals are not in the fit yet. A rule that read them would gain little.
- **Revisit when.**
  - The packs' Generals are added to the fit, Kingdom Wars bots are next tuned, or a General with only a formation skill is added.

### Lord Liu Bei wins too often in bot games

- **What is missing.** Tuning. With rule-based bots, the seat that holds Liu Bei as Main General wins far more often with his Lord version than without (300 paired games at each size, 2026-12-30):

| Seats | With the Lord | Without |
|---|---|---|
| 4 | 48.7% | 24.0% |
| 6 | 35.7% | 16.3% |
| 8 | 22.7% | 11.0% |

- **Cause.** Mostly Stirring Edict: In another run at 4 seats, more than half of the gain was gone without it.
- **Bots' value of him** (`LORD_VALUES` in `general-values.ts`) is provisional, and was made from these games.
- **Why it waits.**
  - His texts are the printed ones, and nobody has played him against people yet. The last bot fixes came after the measurement.
- **Revisit when.**
  - The pack is about to be switched on, or people find him too strong.

### A bot game with Deng Ai can last thousands of turns

- **What is missing.**
  - Military Farm has no limit. As Deputy General, Deng Ai spends Farms only after damage (Grain Supply), so in a long duel they pile up and hold nearly every black card.
  - What is left to draw is red, mostly Shan and Peach, and two bots hardly ever kill each other. Seen once in the whole games of 2026-12-30: 9 seats, rule-based bots, 58 Farms, an end only after 6,710 turns.
- **Why it waits.**
  - It is rare, and the printed rules set no limit. 720 more games with Deng Ai at 2, 4 and 6 seats all ended within 2,300 actions.
- **Revisit when.**
  - It is seen in a real game, or bots learn to end a duel.

### Kept cards: Cases no game can reach yet

- **What is missing.** A card its keeper never loses (`lostCard`) is not handled when these meet it:
  - **Comity,** with a keeper and Kong Rong on one seat: It may offer a card that a reshuffle has taken away.
  - **Qin Music,** with a keeper: It counts one discard too few.
  - **The look-and-take skill of OKF 2011** (Identity): It would take nothing if the card lies at the bottom of the draw pile.
- **Why it waits.**
  - Lord Liu Bei is the only keeper, and shares no seat or mode with these.
- **Revisit when.**
  - Another General or mode gets a kept card.

### Small gaps on the Lord's board

- **What is missing.**
  - **Phone tile:** The pennant takes room from the name, so a long one is cut short sooner.
  - **A gained skill** (Benevolence after Stirring Edict) appears only once playback has caught up. The lost one shows in its own beat.
  - **The Used tag** is on Stirring Edict only. Older once per game skills show none (`SkillDefinition.usedMark`).
- **Why it waits.**
  - The name can be read in Seat Details, gained skills have always appeared so, and the tag was made for him.
- **Revisit when.**
  - The phone tile, gained skills in playback, or a once per game skill is next changed.

### Star Gazing with a short draw pile

- **What is missing.**
  - Star Gazing and Inherited Will show fewer than 5 cards when the draw pile holds fewer. The discard pile is not shuffled in first.
- **Why it waits.**
  - Star Gazing has always worked so.
- **Revisit when.**
  - The skill is next changed, or a player reports it.

### Guardian Aid misses Equipment drawn by Entrench

- **What is missing.**
  - Entrench (Cao Ren) and Guardian Aid (Cao Hong) act at the same moment. With no Equipment card before the draw, Cao Hong is not asked about one that Entrench draws. The two are Synergistic Partners, so they meet often.
- **Why it waits.**
  - Every skill of one moment is gathered before any of them acts.
- **Revisit when.**
  - The way skills of one moment are gathered is next changed.

### Partners of a hidden pack show in the Wiki

- **What is missing.**
  - The Wiki pages of Cao Ren, Zhou Tai and Ding Feng name Cao Hong, Jiang Qin and Xu Sheng as partners in production, where the pack is hidden.
- **Why it waits.**
  - The lists must be mutual, and nothing filters partners by pack. One name shown early does no harm.
- **Revisit when.**
  - The pack is switched on, which closes this, or another pack stays hidden for long.

### Noble Candour's choice does not name the player

- **What is missing.**
  - "Look at Their Hand" and "Look at Their Generals" do not say whose they are.
- **Why it waits.**
  - The two labels are approved text, and Jiang Qin has just picked that player.
- **Revisit when.**
  - The choice window is next changed, or a player is confused by it.

### Palace Revolt's line stands under the next turn

- **What is missing.**
  - The Action History lists Palace Revolt under the heading of the turn after the one with the kill.
- **Why it waits.**
  - The skill acts after the turn ends, when the next one is already logged.
- **Revisit when.**
  - The Action History's turn headings are next changed.

### Crowded seat tiles on the round table

- **What is missing.**
  - Tiles overlap at 1280x800 and can hide part of a neighbor's stats row.
  - The big Kingdom crown can wrap the stats row onto a second line.
- **Why it waits.**
  - Both are older than this pack.
- **Revisit when.**
  - The round table's layout is next changed.

### A chosen Form is not filtered by slot

- **What is missing.**
  - `skillsInPlay`, `heldSkills` and `skillOf` read the skill of a chosen Form (Zuo Ci) without looking at `slotOnly`, and the choice offers such skills in either slot.
- **Why it waits.**
  - Zuo Ci is not in Kingdom Wars yet. He comes with Biến.
- **Revisit when.**
  - Biến is designed: Decide whether a Form may give a skill of the other slot.

### The history line of a call is keyed on the flag

- **What is missing.**
  - The Action History says "made a formation call" for any use of a skill with the `formation` flag (`action-history.ts`). A formation skill with a trigger would be described as a call.
- **Why it waits.**
  - No planned formation skill has a trigger.
- **Revisit when.**
  - A formation skill with a trigger is added: Give it wording of its own.

### Comity offers a black delayed Tool that Jia Xu cancelled

- **What is missing.**
  - Kong Rong (Comity) may give away his own black delayed Tool (Capture or Starvation) after Jia Xu's Behind the Curtain cancels it. The card was used, not discarded, so he should not be asked.
- **Why it waits.**
  - It happens without the pack too, and a fix changes the stored states of games already played.
- **Revisit when.**
  - The rules of the base deck next change: Let `cancelledAsUsed` in `kingdom-wars-qun.ts` also read the `no-effect` log entry of the cancel, and pin the games anew.

### Dragon Heart may draw back the Shan it used

- **What is missing.**
  - With the Five Tigers Banner, Dragon Heart draws 1 card when it is used. The used card is already in the discard pile then, so with an empty draw pile it is shuffled in and may come back.
- **Why it waits.**
  - Every used card goes to the discard pile before the skills that act on its use. It needs an empty draw pile to matter.
- **Revisit when.**
  - The moment a used card is discarded is next changed, or a player reports it.

### With the Tide can be asked twice for one dying

- **What is missing.**
  - A hidden Tian Feng who refused With the Tide is asked again for the same dying once a later skill's question is refused too (Nirvana, Stirring Edict).
  - **Cause.** A refused question of a hidden compulsory skill is kept only in the `declined` count of `UnaskedEffect` (`projects/engine/src/lib/pipeline/resolve.ts`), which the later skill's question does not carry on.
- **Why it waits.**
  - The second question can be refused like the first. A fix changes the stored states of games already played.
- **Revisit when.**
  - The questions of hidden compulsory skills are next changed, or a player reports it.

### Nirvana and Resurrection end the dying step for other skills

- **What is missing.**
  - When Pang Tong uses Nirvana or Resurrection, the dying step is dropped. With the Tide of a player seated later draws nothing, and Grain Supply is not asked for the damage he survived.
- **Why it waits.**
  - A fix changes the stored states of games already played.
- **Revisit when.**
  - The rules of the base deck next change: Let the dying step go on, as Stirring Edict does.

### The redacted view still gives hints in raw data

- **What is missing.** The app shows none of this, and no card face or General is given away. Someone who reads the raw data can learn:
  - **A hidden General's ask.** The skill and the General are masked, but the queued effects still name the step and the target (`store`, `farm`, `draw`, `targetSeatId`), so the skill can be guessed.
  - **An ask that waits.** The queued ask of a hidden General is seen even if its phase is then skipped and nobody is asked.
  - **Eligible receivers** in another seat's pick: Who has the slot free hints at the kind of Equipment card (Guardian Aid, Direct Instruction).
  - **A gained skill after a turn face down.** The seat's `gainedSkills` still names a skill (Collapse) whose General was turned face down again, while the log masks it. Everyone saw that General face up, so it tells nothing new. Mask it before a pack can swap a hidden General that keeps its gained skills.
  - **A hidden card's id.** The target of a Compete gets the id of the other's face-down card while choosing, and a Bewilder doubter that of the claimed card. The faces are masked.
- **Why it waits.**
  - Skills of every deck share this, so it belongs in the engine's redaction, once for all of them.
- **Revisit when.**
  - The redaction is next changed, or online play is judged on fairness.

## Thế (Momentum) add-on pack

- **Parts 1 and 2 of 4 are built:** The Soldiers, the rules for removing a General, and the 8 Generals with their bot rules. The pack is off in production (`PACKS.momentum.production`); where it is offered, ticking it deals the Generals.

### The parts to come

- **What is missing.**
  - **Part 3:** The Lord rules made fit for several Lords, then Way of Peace and Lord Zhang Jiao.
  - **Part 4:** The Rules page, preview films, missing pictures and voices, bot-only runs, and a look in the running app.
- **Why it waits.**
  - Each part is its own pull request, merged before the next one starts.
- **Revisit when.**
  - Part 2 is merged.

### Pictures, films and voices of the 8 Generals

- **What is missing.**
  - **Pictures.** Li Dian, Zang Ba, Lady Mi, Chen Wu & Dong Xi and Zhang Ren show the placeholder. Ma Dai, Sun Ce and Dong Zhuo have Identity's.
  - **Soldier pictures.** The male and the female Soldier have none either. "Art and voices needed" in the [design](superpowers/specs/2026-12-30-momentum-pack-design.md#art-and-voices-needed) says where to look first.
  - **Voices.** The same five have none. Nor has Ma Dai: `NO_DEATH_VOICE` lists him, although `shu/madai.ogg` ships.
  - **Films.** No skill of the pack has a film of its own, nor have Collapse and Bold Resolve. Horsemanship has Identity's, which fits.
  - **A wrong film.** Ma Dai's Wiki entry offers Identity's film of Sneak Attack, which shows that deck's rule (lower max HP). `skillPreviewUrl` looks a film up by the base General and the skill's English name, so two skills of one name share it.
- **Why it waits.**
  - The developer supplies the pictures and voices, and the films belong to part 4.
- **Revisit when.**
  - The pictures arrive, or part 4 begins. The wrong film must be gone before the pack is switched on.

### The Wiki does not show the text of skills gained in play

- **What is missing.**
  - Collapse (from Brutality) and Bold Resolve (from Save the Heir) are only named in the text of the skill that gives them. The Generals Wiki lists printed skills alone.
  - In a game, the General window and Seat Details show the full text once a player has the skill.
- **Why it waits.**
  - No General prints them, so the Wiki entry needs a place for them first.
- **Revisit when.**
  - Part 4 writes the pack's Rules page, or another pack adds such a skill.

### Bots count cards of a barred colour in two places

- **What is missing.** Under Sneak Attack a bot still counts hand cards it cannot use in:
  - **`shouldHoldShan`** (`projects/bots/src/lib/responses.ts`): A barred Shan counts as one in hand. The bot may then spend its usable one instead of keeping it.
  - **Lure Tiger** (`lureTigerRule`, `projects/bots/src/lib/rules/strategic-advantage.ts`): A barred Sha counts as a Sha to follow with, so the Tool may be wasted.
- **Why it waits.**
  - Both are small losses for one turn. The bot never tries a card the engine refuses.
- **Revisit when.**
  - Kingdom Wars bots are next tuned.

### The Momentum texts are draft

- **What is missing.**
  - A native speaker's review of the pack's Vietnamese: Its name, the lines about removed Generals, and the 8 Generals with their skills, difference notes, prompts, marks and Action History lines.
  - "Binh sĩ", the Soldier's name, is in `projects/content/src/lib/soldiers.ts`. `npm run i18n:status` does not track it there, so it must be reviewed by hand.
- **Why it waits.**
  - It needs a native speaker.
- **Revisit when.**
  - The Vietnamese review begins.

### Goddess Luo's cards stay behind if Zhen Ji is removed mid-chain

- **What is missing.**
  - While Goddess Luo goes on, Zhen Ji's black cards lie in her seat's stash. If she is removed then, the skill's last step is dropped with her and the cards stay there.
  - Her skill has no `keepsCards`: That flag empties the whole stash, so it would also discard the Farms of a Deng Ai on the same seat.
- **Why it waits.**
  - No game can reach it: The chain runs in her Start Phase, and no skill in the pack removes a General in another player's Start Phase.
- **Revisit when.**
  - A skill can remove a General in another player's Start Phase, or one of her own can in hers.

### Identity's Collapse triggers too rarely

- **What is missing.**
  - Dong Zhuo's Collapse in Identity (`collapse` in `projects/content/src/lib/generals/forest.ts`) triggers only when he has more HP than everyone else.
  - The printed rule is that his HP is not the lowest, so it should trigger far more often.
- **Why it waits.**
  - It is an Identity rule in a mode that is live, and changing it makes him weaker there.
  - The Kingdom Wars Dong Zhuo, built on 2026-12-31, follows the printed rule with a skill of his own (`kingdomWars:collapse`), so he does not need this change.
- **Revisit when.**
  - Identity's Generals are next corrected.

## Deployment

### The phone app as an APK or a store listing

- **What is missing.** The phone app ships only as an installable web app (Chrome on Android, Install). There is no APK and no Play Store listing.
- **Why it waits.** The developer deferred it (2026-11-22). The installed web app reaches friends with no store, updates with each deploy and needs no second sign-in path (`docs/superpowers/specs/2026-11-13-phone-app-design.md`, Approaches).
- **Revisit when.** A store listing is wanted, or a phone cannot install the web app. The app can be wrapped (Capacitor over the live site, or a bundled build) without redoing the phone board.

### Linking Google to a password account

- **What is missing.**
  - A Google sign-in whose email already belongs to a password account is refused (`google_email_in_use`).
  - There is no way to link Google from Settings, or to unlink it.
- **Why it waits.**
  - Nobody verifies email yet, so linking by email would let someone who registered a victim's address first keep their password (`docs/superpowers/specs/2026-11-27-google-signin-design.md`).
  - The developer chose to refuse instead (2026-11-27).
- **Revisit when.**
  - Players with password accounts ask to use Google.
  - Linking from a signed-in Settings page (start the Google flow while signed in, link on return) is the safe way.

### A real Mailer

- **What is missing.**
  - Password reset emails only print to the server log (`[mail] Password reset for …`).
  - On a hosted server nobody can reset a password.
- **Why it waits.**
  - The first live deployment is for a few friends.
  - Sign-up, sign-in and guests work without email.
  - A forgotten password is handled by hand for now.
- **Revisit when.**
  - Players beyond the first friends sign up, or someone is locked out.
  - Needs a provider-backed `Mailer` in `projects/server/src/mail/`.

### Keeping the free host awake

- **Status.** Mostly done: The developer set up an external pinger on `/health` (2026-11-23), as described in [deployment.md](deployment.md), "Keeping it awake". The service no longer sleeps between visits, so the installed phone app opens without a cold start.
- **What is still missing.**
  - **Restarts:** A deploy or a crash still gives one slow start and drops the sockets. Games survive it: The server rebuilds each running game by replaying its action log.
  - **Hours:** Render's free tier has 750 instance-hours a month, and one always-awake service uses about 744, so no second free service can stay awake in the workspace.
  - **Supabase:** `/health` does not touch the database, so a free Supabase project can still pause after a week without use; a paused project needs a visit to the dashboard.
- **Why it waits.** The pinger covers the friends-only game. A different host would remove the limits.
- **Revisit when.**
  - The Render hours or the Supabase pause get in the way.
  - An always-on host such as an Oracle Always Free VM would remove both.

### A verified database certificate

- **What is missing.**
  - `DATABASE_SSL=require` encrypts the Supabase connection but does not check the certificate chain.
  - The pooler's chain is not in Node's trust store.
- **Why it waits.**
  - Friends-only game; the traffic is still encrypted.
- **Revisit when.**
  - The game goes public.
  - Then pass Supabase's CA certificate to `pg` and turn verification on.

### A dedicated database role

- **What is missing.**
  - The server connects as the default `postgres` user.
- **Why it waits.**
  - Decided on 2026-10-26 to keep setup simple.
- **Revisit when.**
  - Before a wider launch.
  - Needs grants for the migrations and the app.

### Smaller deployment items

Left on purpose, from the review of this deployment:

- Dotfiles and symlinks inside the static directory are served (the build has none).
- The container runs as root (`USER node` is a one-line fix).
- The image is about 1 GB with all dev dependencies, and starts through `npx` and `tsx`, which adds to the cold start. Pruning dev dependencies or bundling the server would shrink it.
- `.dockerignore` only matches at the repository root, so nested `.env` and `node_modules` are not excluded from a local build (Render builds from a clean clone).
- No security headers (`X-Content-Type-Options`, frame protection, CSP).
- `/api` without a trailing slash serves the app, and a few extensions (`.gif`, `.map`) have no content type.

## Backend

From [Backend](architecture/backend.md#not-done), which holds the detail:

- Spectators, room codes and passwords, share links, matchmaking, ratings and friends lists.
- A replay viewer. The data and the debug endpoint exist.
  - Far future (the developer, 2026-11-27): The Profile History tab lists games and has no replay button.
  - Needs a viewer UI that steps through `GET /api/games/:id/replay` (`docs/superpowers/specs/2026-11-27-profile-design.md`).
- More than one server process. Live games live in the memory of one process.
- Merging a guest's games into a new account, and a recovery code for a guest's seat.
- Email verification.
- Profile extras (`docs/superpowers/specs/2026-11-27-profile-design.md`, Non-goals):
  - Public profiles and head-to-head records, which need a privacy decision.
  - Kills, damage and card stats, which would be derived from the game log.
- Google sign-in. Needs a Google Cloud client, an `identities` table and an optional `password_hash`.

## Presentation

From the Resolution Notice, picker and Judgment work (PR #62, 2026-11-09). The design is in `docs/superpowers/specs/2026-11-09-resolution-notice-and-pickers-design.md`.

### Vs Bots after the Pass and Play removal is not fully seen in a browser

- **What is missing.** The removal of Pass and Play (`docs/superpowers/specs/2026-12-11-remove-pass-and-play-design.md`) was checked in a browser only in part (2026-12-11, development server, Vietnamese UI, 1280x800):
  - **Seen and fine:** Setup with no Mode field and one name field, a blank name showing Seat 0, the General selection and the Start-phase Reveal popup on Seat 0 with the clock and no hand-off screen.
  - **Not seen:** A bot's turn, a Judgment popup, Game Over at the end of a local game, and an online Vs Bots room.
  - **Looks tight:** The Setup hint now sits close under the how-to list (`.mode-hint`, `margin: -12px 0 16px`, which made room for the old Mode toggle).
- **Why it waits.**
  - The browser pane kept resizing and reloading, which ends a local game.
  - The automated tests cover these paths.
- **Revisit when.**
  - Before merging the branch, or at the next manual play of Vs Bots.

### Phone board leftovers

- **What is missing.** Small things on the phone app (`projects/app/src/app/game-board/phone/` and the windows), found in the Part 2b to Part 3 reviews and the real-phone tests:
  - **Toolbar timing:** `PhoneBoard` hides the toolbar during change detection (`setBoardOpen` in its constructor); `afterNextRender` would be cleaner.
  - **Spectator at 12 seats:** With no viewer seat all 12 seats are opponents, so the top row holds 8 and the tiles are narrower than the 12-seat estimate.
  - **Short screens:** At the 340 px floor a played card fills the centre band edge to edge.
  - **Seat Details stays open:** After the board goes away (rotation, game end) the window stays open, frozen.
  - **Masked cards under a General:** They are tappable in Seat Details but show nothing.
  - **Own hidden Generals:** Seat Details does not say they are still hidden from others.
  - **Action column:** The 24 px icons on Play and Info take width from their labels, and those two have no tooltip; they are 36 px like the rest, where the spec said "full size" (reworded to "full width").
  - **Decision windows on rotation:** They stay open when the phone rotates.
  - **Small cards in windows:** A long Vietnamese card name can wrap to 3 lines and cover most of a 44 px card, and the elemental badge stays 9 px (Guozhan has no elements).
  - **Setup toggles:** The 44 px button rule also makes the Create Room and Play With Bots toggle groups 44 px tall on a phone.
  - **Response window when dying:** With a Peach it still scrolls by about 4 px at 800 × 366 (the buttons stay fixed).
  - **Windows not re-measured:** The Judgment popup (outcome box tightened later) and the Start popup scrolled in the PR 88 audit and were not audited again; side-by-side layouts were built only for Response and Discard.
- **Install and manifest:**
  - **Tab colour:** `theme-color` tints the address bar of a plain Chrome tab.
  - **Manifest check:** The manifest spec checks the source assets, not `dist`.
  - **Pixel ratio:** The device info page refreshes it only on a resize.
  - **Display-mode stub:** The test helper ignores the event name.
- **Why it waits.** The developer chose to leave them for later (2026-11-22 and 2026-11-23). None stops a game.
- **Revisit when.** The real-phone check, or a later pass on the phone board.

### Sharp General pictures on phone tiles

- **What is missing.** A phone seat tile draws each General's face crop (101 to 126 px square) enlarged to about 85 CSS px, which is about 300 device pixels at a pixel ratio of 3.5: about 2.5 times past the picture's real resolution, so it looks soft.
- **The idea.** Draw each face at its natural resolution (picture pixels divided by the phone's pixel ratio, about 30 to 36 px on the Honor 400 Pro), keep the tile its size, and fill the room with the General's name and its skill names (names only on slim tiles).
- **Other ways.** A wider crop (about 70% of the portrait, 66 crops to re-cut), or the full 250 × 292 portrait in the slot (nearly natural, smaller faces, no new assets).
- **Why it waits.** The developer deferred it (2026-11-23). The tile is readable as it is.
- **Revisit when.** The phone board gets a polish pass, or higher-resolution General art exists.

### Notices for skills and equipment abilities

- **What is missing.**
  - Blaze, Coerce, Harvest and Meng Huo's Resurgence have a notice (`RESOLUTION_NOTICES` in `projects/content/src/lib/resolutionNotice.ts`).
  - Every other card, skill and equipment ability gets none.
  - The registry makes each a data-only change: An entry in `RESOLUTION_NOTICES`, its `notice.*` keys and a spec.
- **Why it waits.**
  - Decided to add them case by case.
  - Which outcomes deserve a popup, and their wording, is the product owner's call.
- **Revisit when.**
  - A skill's outcome is hard to follow from the log alone.
  - Follow "A Resolution Notice for a card or skill" in [Content and extensibility](architecture/content-and-extensibility.md).

### Online, a notice does not hold playback

- **What is missing.**
  - Locally the Resolution Notice blocks (the director holds playback).
  - Online nothing waits for it, as for the Compete popup: The server paces bots and clocks with the shared durations in `playbackTiming.ts`, which cover beats only.
  - A bot may move while a notice shows, and the notice is dropped when the viewer owes a decision.
- **Why it waits.**
  - The server knows nothing of the popup.
  - The engine cannot know which batches end in one (that lives in `content`).
- **Revisit when.**
  - Players miss notices online.
  - Then have the content registry say which batches end in a notice and add its length (`ResolutionNoticeContent.seconds`) to the server's pacing.

### The Judgment popup still shows that someone holds a changing skill

- **What is missing.**
  - The popup and the table-centre line no longer name the seat or skill asked to change a judgment.
  - But the popup staying unsettled shows that some seat is deciding.
  - A local game's "thinking" indicator highlights a deciding bot.
- **Why it waits.**
  - Hiding it fully means the engine asks every seat in the same way and for the same time, which is an engine change.
- **Revisit when.**
  - Hidden skills matter more than the speed of a judgment.
  - Then ask all seats uniformly, or hold the unsettled phase for a fixed time, and stop the thinking indicator naming a judgment decider.

### The Choose Targets seat card is used in one popup

- **What is missing.**
  - The Choice dialog and the Selection panel keep their smaller portraits.
  - The game-start General selection is unchanged.
- **Why it waits.**
  - The redesign was approved for the target picker only.
- **Revisit when.**
  - The seat options in those popups look dated next to it.
  - Then reuse the card (portrait, name, revealed Generals, HP, hand size) there.

### No browser check of the new popups

- **What is missing.**
  - The Resolution Notice, the picker cards, the target labels and the preview scenarios have not been looked at in a browser.
  - Visuals, fade timing and phone landscape are untested by eye.
- **Why it waits.**
  - Built and tested headlessly.
- **Revisit when.**
  - Before merging, or the next time `/preview` is opened.

### Animation-lab entries for notices

- **What is missing.**
  - The lab requires every event it appends to plan a visible beat.
  - Notices rest on events with none (a card shown, a secret pick), so no lab entry exists.
  - The `/preview` scenarios cover them instead.
- **Why it waits.**
  - The lab's own rule would have to change.
- **Revisit when.**
  - The lab can fire an event list without beats.

### The Playback Director reads state through an effect

- **What is missing.**
  - When several updates arrive in one tick (online bursts), it sees only the latest state.
  - Beats and notices are built from the log, so no event is lost, but a resolution's short "unsettled" states may be skipped.
- **Why it waits.**
  - Raised on 2026-11-09 and left as it is.
- **Revisit when.**
  - A notice shows late, early or not at all.
  - Then give the director every state as an explicit stream from `GameService` and `RemoteGameService`.

### Small notice logic left as it is

- **What is missing.**
  - `id in registry` also matches prototype keys such as `constructor` (use `Object.hasOwn`).
  - Resurgence reads the latest `CardsTurnedUpEvent` before its span, not strictly the adjacent one.
  - Harvest counts any card-showing `ChoiceMadeEvent` in its span.
  - `settled` in the director relies on the server sending per-action states and needs a comment saying so.
- **Why it waits.**
  - Found in the final review; none changes what a player sees today.
- **Revisit when.**
  - Next time `resolutionSpans.ts` (content), `playback-director.ts` or those notices are touched.

### The Vietnamese text is draft

- **What is missing.**
  - Every new `notice.*`, `targets.*` and `preview.notice-*` message needs a native review.
- **Why it waits.**
  - The repo's rule for new Vietnamese text (`npm run i18n:status`).
- **Revisit when.**
  - A native speaker reviews the catalogs.

### Art sets: Follow-ups

From the art sets work (spec `docs/superpowers/specs/2026-11-25-art-sets-design.md`).

- **What is missing.**
  - **First real set:** Only `classic` ships, so the picker is hidden. The artwork and its provenance are still to be made.
  - **Account sync:** The choice lives in the browser only. It is not shared across devices.
  - **Wiki card art:** The Rules Wiki's card pictures (`cardArtUrl`) stay outside art sets.
  - **Bigger previews:** The Art Sets page and popup show tiles at the game's portrait size, with no zoom.
- **Why it waits.**
  - The developer scoped the first version to portraits and faces, with the choice stored per browser.
- **Revisit when.**
  - A second set is added, or accounts need to carry the choice.

### Tutorial: free play with hints

- **What is missing.**
  - The first Tutorial is a guided rail: The board is locked so only the highlighted control works.
  - The alternative is free play: The beginner can click anywhere, the Tutorial shows hints, and it nudges them back when they wander.
- **Why it waits.**
  - The rail is predictable, and easier to build and test (decided 2026-11-25).
  - Free play can reach situations a lesson never planned for.
- **Revisit when.**
  - The rail Tutorial is in use and beginners find it too restrictive.

### Tutorial: not looked at by eye

- **What is missing.**
  - The Tutorial was checked in a browser by reading the DOM, not by looking at screenshots.
  - The ring, the instruction card and the phone layouts (800 by 366) were measured, not seen.
  - Mobile and tablet portrait sizes were not tried.
  - On the phone, the History panel opens while the Discard Pile and Action History steps ring its button, and it has not been seen over the spotlight.
  - Lessons 2 to 5 were walked only to their first action step; the full lessons are covered by the headless `playLesson` specs.
- **Why it waits.**
  - The browser pane available while building could not paint (screenshots timed out and animation frames ran about once a second).
- **Revisit when.**
  - Before the Tutorial is announced, or the next time `/tutorial` is opened in a visible browser.

### Experiment flags are code constants, not feature toggles

- **What is missing.**
  - The beginner-friendly experiments (skip windows with no answer, show the Blaze card in the picker) sit behind entries in `FEATURE_FLAGS` (`projects/app/src/app/feature-flags.ts`).
  - Those entries are build-time constants; both ship on.
  - There is no toggle a player or an operator can flip at run time, per user or per room.
- **Why it waits.**
  - The experiments are not yet judged worth turning on.
  - A real toggle system (settings menu, server-side flags, per-room rules) is a design of its own.
- **Revisit when.**
  - Feature toggles are designed.
  - Then move the experiment flags onto them, and either turn the experiments on or delete their code.

### Beginner-friendly changes: only the Lightning Judgment was looked at

- **What is missing.**
  - In the browser, only the Lightning Judgment preview (`/preview/choice-judgment`) was opened: It renders, with the new 5 s clock.
  - Not looked at by eye: The Iron Cavalry and Unyielding verdict stamps (affected seat), the tight outcome box for "no effect" outcomes, the new Vietnamese outcome lines, the Harvest notice length, Goddess Luo's 8 s asks, and both experiment flags switched on (skipped windows, the Blaze card in the picker).
- **Why it waits.**
  - Reaching those windows needs staged scenarios that do not exist yet (no preview for Iron Cavalry, Capture "spared" or the Blaze picker).
- **Revisit when.**
  - Before the experiment flags are turned on, or the next time those windows are opened in a visible browser.

### One-General seats are only partly checked in a browser

- **Priority.** Tier 1, rank 1 of 13 (Verification). See [Identity by priority](#identity-by-priority).

- **What is missing.**
  - **Seen and fine** (2026-12-02, development server, Vietnamese UI):
    - Setup in Play vs Bots: The Identity radio, the seat range of 4 to 8, the Guozhan-only rows hidden, and the Identity how-to bullets and hint.
    - A 5-seat Play vs Bots game on the large board: The single-pick bar, the Lord's public pick line, the waiting card, your own role chip while choosing, and the board with your own role badge and the Lord's badge (no other role shown), the Lord at 5 of 5 HP, one portrait per seat and the Lord taking turn 1.
    - The phone layout (`?display=standalone`, 844x390): Setup, the selection with the role chip and the Lord's pick line, the waiting card, and the phone board with your own badge and the Lord's crown badge.
    - The Identity result screen (2026-12-02, dev preview fixtures at `/preview/game-over`, large layout, Vietnamese UI only): For "Game Over: Lord Side Wins", "Game Over: Rebels Win" and "Game Over: Traitor Wins", the headline, the subline, the winning column's tag, the role badge on every member and the "you" tag on a non-Lord seat all rendered correctly.
  - **Seen and fine** (2026-12-09, development server, English UI, 800x600): A 5-seat Play vs Bots game as a Traitor.
    - Setup with the Identity deck and 5 seats, the single pick ("Your Role: Traitor", "The Lord chose Cao Cao.", five candidates, the HP in the bottom bar), and the wait for the bots.
    - The board with the Lord's badge and 5 of 5 HP, your own Traitor chip and no other role, and bot turns.
    - Your own turn: A Slash at the Lord, Iron Cavalry's ask and the Judgment popup, and the bot's answer ending with the Lord at 4 of 5 HP.
    - **Found, not changed:** The English Setup subtitle still reads "Guozhan · you against computer opponents" with Identity chosen (the Vietnamese one names no mode). The Play screens stay as they are unless the developer says otherwise, so the text is left.
  - **Seen online** (2026-12-04, development server and in-memory store, English UI, 1366x850):
    - Create Room with the Mode choice (Guozhan, Identity) and, under Guozhan, the Content Pack choice; choosing Identity moved the seats to 4 to 8, hid the pack choice and the Guozhan-only rows.
    - An Identity lobby with four bots, the room list row ("Identity", "In Progress", Rejoin), and Start Game.
    - The single pick as a Rebel (your own role chip, "The Lord chose Zhao Yun."), then the board: your own Rebel badge, the Lord's badge and no other role, one portrait per seat, bot turns, a Compete dialog.
    - A reload mid-game resumed the same game with the same badges.
    - The start hold showed "Dying…" and "HP 0/0" on seats with a hidden pick; fixed in `seat-tile.ts` (a seat with no maximum HP is not dying).
  - **Not seen in a browser:**
    - The Identity result screen on the phone layout and in English.
    - The Identity result screen reached at the end of a real game, locally or online (the preview uses fixtures; neither game was played to its end).
    - The history panel.
    - The online lobby on the phone layout, a second person's view while the Lord chooses, and the Play vs Bots dialog with Identity.
    - A production server: the gate was proven by the specs (`createServer` with `production: true`, the room routes and `RoomService`), not by a live production run.
    - The large board with a one-General seat details dialog, and the targets dialogs.
  - Stage 3 built them (single pick in `general-selection.ts`, one portrait in `seat-avatar.ts` and `seat-portrait.ts`, `app-role-badge`), tested with unit and component specs.
- **Why it waits.**
  - Identity went to production on 2026-12-11 with these screens not yet seen in a browser.
- **Revisit when.**
  - Soon: Look at the screens that were not seen in a browser.

### The Vietnamese role names and Identity strings are drafts

- **Priority.** Tier 1, rank 6 of 13 (Text). See [Identity by priority](#identity-by-priority).

- **What is missing.**
  - The role names (Chủ công, Trung thần, Phản tặc, Nội gián) and every other new Identity string in `projects/app/src/app/i18n/vi.ts` await a native speaker.
- **Why it waits.**
  - New Vietnamese text starts as a draft; `npm run i18n:status` reports it.
- **Revisit when.**
  - The Vietnamese review happens.

### Skipped windows still leave a timing tell online

- **What is missing.**
  - The server sends every seat the clock kind `noAnswer` (5 s) for a window the seat cannot answer, so an online opponent can already tell that a seat holds no Shan.
  - This predates the skip experiment and goes against the `announcePass` intent.
- **Why it waits.**
  - Hiding it needs a uniform clock for every seat, a design change on the server and the protocol.
- **Revisit when.**
  - Online play is judged on fairness, or the skip experiment is turned on.

### The bot view uses seed 0 as its placeholder

- **Priority.** Not ranked: It is shared with other modes. See [Identity by priority](#identity-by-priority).

- **What is missing.**
  - `botViewOf` seeds the view with `createRng(0)`, which equals the real starting RNG of a game created with seed 0.
  - No bot reads it, so the risk is only theoretical.
- **Why it waits.**
  - Nothing depends on it today.
- **Revisit when.**
  - A bot ever reads `view.rng`: Use a sentinel that is not a valid seed.

