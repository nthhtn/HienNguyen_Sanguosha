# OKF Content Pack and the 2011 Slice Design

Adds an optional OKF content pack to Identity mode and fills it with the eleven OKF 2011 Generals. Discussed in conversation on 2026-12-11. Years 2012 to 2015 are later slices that only add Generals to the same pack.

## Intent

- **What.** A host can tick "OKF" at game setup. With it ticked, the OKF Generals join the Identity pool. Without it, the game plays exactly as it does today.
- **Why.** OverKnight Fame (一将成名) is Youka's player-designed General line, released yearly from 2011 to 2015 (about 56 Generals once reworked ones count once). Identity has no optional content yet, and `docs/deferrals.md` already says "optional expansions will be checkboxes beside the mode."
- **This slice.** The pack mechanism end to end, plus the 11 Generals of OKF 2011.

## Terms

These four words overlap in the code today, and the name `identity` is used for three of them.

- **Mode.** The rules of a game: `guozhan` or `identity` (`MODE_REGISTRATIONS`). A mode lists the packs it accepts.
- **Deck.** What a game deals from: `identity` or `kingdomWars` (`DeckId`, stored as `rules.deck`). It is the card distribution and decides the General pool.
- **Base pack.** What a host picks for a room (`contentPackIds`). Each one names a deck. Today `identity` and `kingdomWars` mirror their decks one to one.
- **Add-on pack.** New here. It extends a deck with Generals and has no cards. `okf` is the first, and it extends the `identity` deck.
- **Same name, three things.** `identity` is a mode id, a deck id and a base pack id. This doc says which one it means.
- **Not changed in this slice.** The duplicate storage of deck and pack choice, and the legacy Guozhan-with-Identity path, stay as they are (see `docs/deferrals.md`).

## Goals, non-goals, anti-goals

- **Goals.**
  - A General can belong to a pack, and the Identity deal draws only from the base Generals plus the packs the game switched on.
  - A room and a local game both carry the choice, and a stored game keeps the packs it started with.
  - The 11 OKF 2011 Generals are playable in Identity when OKF is ticked, each with skills the developer has confirmed.
  - Adding OKF 2012 later needs only Generals and their data, not another round of plumbing.
- **Non-goals.**
  - OKF 2012 to 2015, and the policy for Generals that a later year reworks (see "Left to later").
  - Guozhan and Kingdom Wars. They never offer or deal OKF Generals.
  - New cards or new engine mechanics (the 2011 Generals need none, per both sources).
  - Bot tuning for the new skills (the deferral stays; bots only have to answer the windows legally).
- **Anti-goals.**
  - No game starts with OKF Generals unless the host ticked OKF.
  - No pack name is hard-coded in the engine or the protocol (they stay literal-free, as `PACKS` already arranges).
  - No central switch over General ids; a General declares its own pack.

## Constraints

- **Layering (CLAUDE.md).** The engine stays framework-free. Pack knowledge lives in content; the UI only shows a checkbox and sends the choice.
- **Serializable.** The pack choice is part of the stored game's rules, as `partnerReward` is, so replay and reconnection deal the same pool.
- **One registry.** The registry is built once and shared by client, server, bots and wiki, so Generals of every pack are always registered. The filtering happens when the pool is built, not when the registry is.
- **Rules before code.** Each General goes through the repo's `add-general` skill: the developer confirms the input sheet, the skill rule blocks and the previews before any code.
- **UI text.** English follows the casing rules in CLAUDE.md; Vietnamese ships as a draft, with `npm run i18n:status` reporting it.

## Approaches

- **A. Tag each General with its pack; filter the pool by the game's packs (chosen).**
  - A General's data names its pack. `GameRules` carries the packs the game switched on. The pool, the seat limits and the deal take those packs.
  - Trade-off: Touches the pool function, the seat limits, the server's room setup and both setup screens, but each change is small and the registry stays single.
- **B. A separate registry per enabled pack.**
  - Trade-off: Conceptually clean, but the registry is shared by the client, server, bots, wiki and replay. It is a redesign, not a slice.
- **C. OKF as a second deck.**
  - Trade-off: A deck is only a card distribution in this repo, and OKF changes no cards. It would also force a one-deck-per-room model onto what is an additive choice.
- **Decision.** The developer chose A.

## Design

### Data and registry

- **Pack on the General.** `GeneralDefinition` gets an optional `pack` (a pack id such as `okf`). Absent means a base Identity General. The data file for an OKF General sets it, together with its release `year` (2011) so later slices can tell the years apart.
- **Where the files go.** Under `projects/content/data/generals/<force>/` as every Identity General does, with skills in a new `src/lib/generals/okf2011.ts` pack file listed in `generals/index.ts`. Vietnamese goes in `data/locales/vi/generals.json`.
- **Pack registration (developer's decision: OKF belongs exclusively to the Identity deck).** `PACKS.okf` is added in `modes/registry.ts` as an add-on of the `identity` deck: Its `deckId` is `identity`, it has no cards of its own, and it only adds Generals. The Kingdom Wars deck can never take it. Pack ids come in two kinds, base packs that name a deck and add-on packs that extend one (the builder settles the exact field).
- **Mode acceptance.** The Identity mode accepts `okf` as an add-on. Guozhan does not, so `checkRoomSetup` refuses it there (`pack_not_accepted`).
- **Production.** The pack is `production: false` until the developer says otherwise (my call, matching how Identity was first staged), so it is development only at first.

### Pool, deal and seat limits

- **Keyed by deck.** The filter is the Identity deck's pool, so it applies wherever that deck is dealt; the mode registrations decide which modes may offer the pack (Identity only for now).
- **Rule.** The Identity pool is every base Identity General, plus every General whose `pack` is among the game's enabled packs. With none enabled, the pool is today's pool.
- **Where packs come from.** `GameRules` gets an optional list of enabled add-on packs. `identityMode.setup` already receives `rules`, so the deal reads it there. Absent means none, so every stored game keeps its pool.
- **Seat limits.** `GameModeDefinition.maxSeats` takes the rules as well, so the limit follows the pool (with 11 more Generals the pool grows from 57 to 68). The existing candidate counts and Lord-candidate logic need no change of rule.
- **Mixed pool.** OKF Generals are shuffled in with the base ones; there is no OKF-only table and no cap on how many appear (my call, stated to the developer, not objected to).
- **Lord skills.** A 2011 General has none, so the Lord's candidate rule is unaffected.

### Setup and rooms

- **Contract.** The room contract already carries `contentPackIds`; the server turns the room's packs into the game's rules when it starts a game (`rooms/setup.ts`), so OKF travels as a pack id and as the rules list.
- **Local Setup.** A new "OKF" checkbox appears under the deck choice when the Identity deck is chosen, with a hint. It is hidden for Kingdom Wars.
- **Online.** The Create Room dialog and the Play Vs Bots dialog show the same checkbox beside the Identity mode (the room dialogs already hold `contentPackIds`).
- **Labels.** Room cards show the pack when it is on, through `room-labels.ts`.

### Library and wiki

- **Visibility follows the pack (my call, after review).** While the pack is development only, the Library and the wiki show OKF Generals in development builds, labelled "OKF", and hide them in production, so players never read skills they cannot be dealt or that are not yet confirmed. When the pack goes to production, they show everywhere.
- **Tests and i18n.** Wiki and Library specs cover both environments; `npm run i18n:status` lists the drafts as for any General.

### The eleven Generals

Forces below are my reading of the source's grouping (three each for Wei, Shu and Wu, two for Qun). The developer confirms each in the input sheet. HP and gender are `empty` until confirmed.

| Force | Generals |
|---|---|
| Wei | Cao Zhi, Yu Jin, Zhang Chunhua |
| Shu | Fa Zheng, Ma Su, Xu Shu |
| Wu | Ling Tong, Xu Sheng, Wu Guotai |
| Qun | Chen Gong, Gao Shun |

- **Versions.** The slice ships the 2011 wording. Zhang Chunhua, Fa Zheng, Xu Shu and Ling Tong are reworked in OKF 2012, so the 2011 versions are the first of two. Later OL revisions are not used.
- **Sources.** Skill wording: the English Sanguosha pages (`.../expansions/okf/okf2011/...`), which match the repo's existing wording. Roster, Chinese names and version history: Baidu Baike (三国杀一将成名扩充包). The developer settles any difference per skill.
- **Skills (names only, the rule text comes from the add-general gate).**
  - Cao Zhi: Fallen Bloom, Wine Poems (flips his General face down; uses Wine).
  - Yu Jin: Heavy Resolve (immunity to black Sha with no armor).
  - Zhang Chunhua: No Mercy, Grief (damage becomes HP loss; refill hand).
  - Fa Zheng: Grudge, Dazzle.
  - Ma Su: Mind War, Tears.
  - Xu Shu: No Words, Recommend.
  - Ling Tong: Whirlwind.
  - Xu Sheng: Break Army.
  - Wu Guotai: Sweet Dew, Benefit.
  - Chen Gong: Delayed Wisdom, Brilliant Scheme.
  - Gao Shun: Ambush, Forbid Drink (needs Wine, which exists).
- **Engine primitives.** Face-down flips, Compete (Gao Shun), Wine, damage-to-HP-loss, a judgment-free reaction window and equipment-loss triggers are the ones to check; most exist. The builder lists any missing primitive before building.

## Adding the Generals with add-general

Each of the 11 Generals is added through the repo skill `add-general`, in the Identity deck with the pack tag `okf`.

- **Step 1, counterparts.** The answer to "which deck" is the Identity deck. The 11 names were compared with both decks and none exists in either (Yu Jin is not the Kingdom Wars Yue Jin). The Kingdom Wars deck is not touched.
- **A small skill update first.** The skill has no step for the `pack` field. The first commit edits `.claude/skills/add-general/SKILL.md` to add: Step 1 may name an add-on pack; step 5 sets `pack` in the data file and files the skills in the pack's own file (`okf2011.ts`). The developer approves that edit like any other.
- **Plumbing before Generals.** The pack mechanism lands first, so a General can carry the tag. Until then no General can be built.
- **Gates per General, none skipped.**
  1. Fill and confirm the input sheet: Force, HP, gender, Chinese name and wording each with an origin (`dev`, a URL or `empty`). The Force table above is not an input; it is a guess to confirm.
  2. `add-general-skill` classifies each skill and gives its rules table; `add-general-skill-preview` is used for multi-step skills, and its storyboard is confirmed.
  3. One rule block per skill, saved in a dated spec, then the developer's "Correct". No code before it.
  4. The Vietnamese for the name, title, skill names and wording, drafted beside the English and approved by the developer before it is written (developer's decision, 2026-12-11). It still ships as a draft for native review.
  5. Build, verify with `npm run verify` and `npm run i18n:status`, then commit.
- **Commits.** One commit per General, following the skill, in one pull request. This replaces the earlier "batches of about three" idea.
- **Art and voice.** Not sourced yet. A General without a portrait shows the placeholder, and one without a death voice goes into `NO_DEATH_VOICE`. The pull request lists each gap. The developer decides later whether to supply art.
- **Not read yet.** The builder reads `input-sheet.md`, `add-general-skill` and `add-general-skill-preview` before the first General.

## Calls made after the builder check

- **Ids (my call).** A General's id has no year in it (`xu-shu`, not `okf2011-xu-shu`), like every other General. Stored games hold ids, so this is fixed now. How OKF 2012 treats the four reworked Generals (replace, or a differently named variant) is decided in that slice, and the doc flags the risk that replacing a General changes how an old stored game replays.
- **Environment (my call).** The OKF checkbox is hidden in production while the pack is development only, using the same environment flag the dialogs use for Identity. The server's `development_only` refusal stays as the backstop.
- **Seat limits (my call).** The limit follows the pool through the existing computation. Identity's table size is capped at 8 and the base pool already reaches it, so ticking OKF changes the pool and the candidate mix, not the cap.
- **Pack ids (my call).** `okf` travels in `contentPackIds` beside `identity`. `deckForPacks` and the mode's default pack ignore add-on packs, so the deck is always the base pack's.

## Rules to settle at the add-general gate

- **Skill names.** The English names above are working names; the sheet gives the final ones.
- **Edge cases.** Gao Shun's Forbid Drink "enforced", Chen Gong's Delayed Wisdom against non-delayed Tools, Cao Zhi's Wine Poems while face down: each gets a written ruling the developer confirms.
- **Synergistic Partners.** Not relevant (Identity only); recorded as "none".

## Build order

1. **Pack plumbing.** Pack field on General, add-on packs in the registry, rules list, pool and seat limits, with tests. No new General yet (a test pack of fillers can stand in).
2. **Setup.** Local Setup and online dialogs, labels, server validation.
3. **Generals.** One at a time through the add-general gate, one commit each, with Vietnamese drafts and simulator specs.
4. **Wrap up.** Library and wiki labelling, `docs/architecture/content-and-extensibility.md`, `docs/deferrals.md`, `npm run verify`.

## Left to the builder

- Field names and the exact shape of the pack registration.
- Whether `maxSeats` takes rules or a resolved pack list.
- How the Library handles the pack label.
- Test layout, using the repo's existing patterns.

## Left to later

- **OKF 2012 to 2015.** New Generals only, plus the three 2015 Lord skills (Cao Rui, Liu Chen, Sun Xiu).
- **Reworked Generals.** When a year reworks a General, whether the pack ships only the newest version. Not asked yet for this slice; 2011 ships the original.
- **Zhu Rong.** OKF 2012 lists the existing Forest General, so it is skipped.
- **Kong Rong, Cheng Yu, Wang Ping.** On the English site's 2012 list but not on Baidu's; excluded unless the developer asks.
- **Production.** Turning the pack on for production servers.
