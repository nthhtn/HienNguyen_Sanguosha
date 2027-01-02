# Content and extensibility

How cards, Generals, skills and modes are defined in `projects/content`, and
what adding one involves. The rule that drives all of this (CLAUDE.md): Adding
a card or General means adding its definition, not editing a central switch.

## Two halves: Data and logic

Every card and General has two parts that live in different places.

| Half | Where | What it holds | Written by |
|---|---|---|---|
| **Data** | `projects/content/data/` (one JSON file per card or General, plus `decks/` and `locales/`) | Name, Kingdom, HP, gender, printed rule text, suit and rank of every printing; each deck's distribution; Vietnamese names and prose | A crawl of a public English Sanguosha reference, then reviewed |
| **Logic** | `projects/content/src/lib/` (TypeScript) | What the card or skill actually does: Targets, effects, triggers, steps | By hand, after the rule text is written |

`buildContentRegistry()` ([registry.ts](../../projects/content/src/lib/registry.ts))
merges them into a `ContentRegistry`:

```ts
interface ContentRegistry {
  cards:    Map<string, CardDefinition>;      // keyed by card id
  generals: Map<string, GeneralDefinition>;   // keyed by General id
}
```

- A **General** exists because its data file exists. Its skills come from a
  hand-coded `GeneralSkillSet` keyed by the same id. A General with data and no
  skill logic is a playable vanilla General (`skills: []`). Skill logic with no
  data file throws when the registry is built.
- A **card** exists because it is listed in the registry's card array. A card
  with no printings in the deck being dealt can never silently go undealt: It
  throws when the deck is built.
- **Kingdom Wars Generals** are registered beside the Identity ones under ids
  prefixed `kingdomWars:`; see "Decks and the Kingdom Wars content" below.

The data files are why wiki pages, card art and rules text can be shown
without the UI knowing any card: The app reads them through content's display
helpers (`generalDisplayData`, `cardDisplayData`, `abilityName`, `abilityHint`,
`competeOutcomeText`, `judgmentOutcomeText`…), never by importing JSON.

## Decks and the Kingdom Wars content

A **deck** ([decks.ts](../../projects/content/src/lib/decks.ts)) is only a
distribution: Which cards it holds and the suit and rank of each copy.

- Behaviour, text and range stay on the card, so a card exists once and decks say
  how it is dealt.
- There are two, chosen per game by `GameRules.deck`
  (`DECK_IDS = ['identity', 'kingdomWars']`).
- A content pack names its engine deck (`PACKS[*].deckId` in
  `projects/content/src/lib/modes/registry.ts`); the protocol names no deck or
  pack literal.
- A game with no deck is dealt from `DEFAULT_DECK_ID`, Kingdom Wars: It is the deck
  that is played, and Identity waits for its own rules (`docs/deferrals.md`).

- **Identity** is built from the card data: Each card's own printings.
- **Kingdom Wars** is read from `data/decks/kingdom-wars/deck.json`, produced by a
  crawl of the Kingdom Wars deck and its Generals. Cards that exist only in this
  deck (`kingdomWarsCards.ts`) are registered with their own definitions;
  others reuse the Identity card.

The deck also decides which Generals are dealt: Guozhan draws from the
Identity pool or the Kingdom Wars pool, never both.

A Kingdom Wars General's skill is resolved in this order
([kingdomWarsSkills.ts](../../projects/content/src/lib/kingdomWarsSkills.ts)):

1. A **variant**: A `SkillDefinition` in `generals/kingdom-wars-<force>.ts`,
   registered in `KINGDOM_WARS_VARIANTS` by General id and the skill's Chinese
   name. This is for a skill whose rules differ from Identity's.
2. Otherwise the **Identity skill**, when the Kingdom Wars wording was audited and
   cleared as the same rule (`CLEARED_WORDING`, or a "nil" difference note).
3. Otherwise the skill is *not ready*: It shows in the wiki and the General is
   playable without it.

`kingdomWarsBase.ts` is a leaf module mapping each variant to the Identity skill
whose prompts, hints and bot behaviour it shares. It exists so that display
code and the bots can reach variants without an import cycle, and
`importGraph.spec.ts` keeps it that way.

## Add-on packs that bring cards

An add-on pack can hold cards of its own. Strategic Advantage
(`strategicAdvantage`, on the Kingdom Wars deck) is the first. Spec:
[Strategic Advantage pack](../superpowers/specs/2026-12-23-strategic-advantage-pack-design.md).

- **Data.** Two files under `data/packs/<pack-folder>/`:
  - `deck.json` has the pack id and, per card id, the printings the pack adds (suit, rank and the `alliance` mark).
  - `cards.json` describes only the cards the pack alone has: Names, kind, range, mount and rule text, and `art` when a card uses another card's picture. Vietnamese names and text are in `data/locales/vi/pack-cards.json`.
- **Reading the data.** [packs.ts](../../projects/content/src/lib/packs.ts) imports and lists both files and serves `packDeckEntries`, `packCardIds` and `packCardData`. It holds data only, so display code reads it without reaching card behavior.
- **Registration.** `PACKS[<id>] = { deckId, production, addOn: true }` in `modes/registry.ts`, listed in the mode's `packIds`.
- **Behavior.** A `CardDefinition` in `src/lib/cards/`, added to the card array in `registry.ts`, as for any card.
- **Dealing.** `buildDeckSpec(registry, deck, addOnPackIds)` (`modes/guozhan.ts`) takes `GameRules.addOnPackIds`:
  - The pack's printings follow the deck's own for the same card.
  - A card the registry has no definition for yet is left out, so a pack can be dealt in parts; `packs.spec.ts` checks that none is missing.
  - With no pack ticked, the list, its order and the shuffle are those of the deck alone.
  - A pack with no folder under `data/packs/` deals no card.
  - Strategic Advantage deals all 52 of its cards. A printing with `alliance: true` keeps the mark on its `CardInstance`.
- **Alliance marks.** `allianceGiftRule` (`shared/alliance.ts`) is the registry's `allianceGift`: How many marked cards may be given, how often, who may receive them and whether the giver draws. A deck with no marked card is never offered it.
- **The Treasure slot.** Two cards, Jade Seal and Wooden Ox (`cards/equipment/`), use `equipSlot: 'treasure'`. Guozhan's setup gives each seat the pile under it (`Seat.underTreasure`) only when the deck holds a Treasure.
- **Bots.** `projects/bots/src/lib/rules/coverage.spec.ts` requires every registered pack card to have a bot rule, the legacy ladder or a stated reason. A new pack is added to its `packIds` helper.
- **Wiki.** `CARD_PACKS` in `wiki.ts` gives the pack its Wiki name, with a `wiki.pack.<name>` message in the app.
- **Setup and rooms.** The pack needs a `roomPack.<id>` label (`online/room-labels.ts`).
- **Whole games.** A simulator spec plays seeded games with the pack ticked (`projects/sim/src/strategicAdvantage.spec.ts`), checks leaks and where the cards lie after every action, and requires each new card to be used.

## Kingdom Wars packs that bring Generals

An add-on pack can also add Generals to the Kingdom Wars deck. Trận (`formation`) is the first: 8 Generals, two per Kingdom, and one card of its own, Dragon Phoenix (`data/packs/formation/`). It also has a Lord General, Lord Liu Bei (see [Adding a Lord General](#adding-a-lord-general)). Spec: [Trận (Formation) pack](../superpowers/specs/2026-12-28-formation-pack-design.md).

- **Data.** A Kingdom Wars record with a `pack` field, written by hand in two places: `data/decks/kingdom-wars/generals/<force>/<id>.json` and the identical object in `generals.json`. The `add-general` skill has the steps.
- **Registration.** The pack is an add-on in `PACKS`, as a pack with cards is. `kingdomWarsGeneralDefinition` ([registry.ts](../../projects/content/src/lib/registry.ts)) copies the record's `pack` to the `GeneralDefinition`.
- **Dealing.** `generalPool` (`modes/guozhan.ts`) leaves out a General whose pack is not in `GameRules.addOnPackIds`. The seat limit (`guozhanMaxSeats`) counts the ticked packs' Generals.
- **Wiki.** The Generals Wiki shows a pack's Generals only in a build that offers the pack (`libraryAddOnPackIds`).
- **Skill flags.** Five fields of `SkillDefinition`, with no General id anywhere in the engine or in shared code. What they do in play is in [the rules engine](rules-engine.md#skills-tied-to-one-slot).

| Flag | Meaning |
|---|---|
| `slotOnly` | `'main'` or `'deputy'`: In the other slot the skill does not exist |
| `halfHpCost` | Beside `slotOnly`: In that slot the General counts half an HP less |
| `formation` | `'row'` or `'siege'`: A formation skill, set by `withFormationCall` |
| `lordSkill` | A Lord General's own Lord skill: A tag to show, with no effect on play |
| `skipsPlayPhase` | Used as the Play Phase begins, it skips that phase (Godspeed, Decentralization) |

- **Formation helpers.** All count seats live and skip the eliminated and those away from the table:
  - `formationOf` and `besiegersOf` (`shared/kingdom.ts`) give a seat's row and the two seats besieging it.
  - `formationMates` and `besiegedSeatIds` (`shared/formation.ts`) give the others in its row, and the seats to mark on the board.
- **Table-wide modifiers.** Three let a skill reach other seats, each told its owner:
  - `distanceTo` adds to the distance between any two seats.
  - `doubleShanFor` makes a Sha need two Shan.
  - `strengthensKingdom` strengthens certain skills of everyone showing its owner's Kingdom (Bestowed Command's Five Tigers Banner).
  - `activeWithModifier` (`shared/abilities.ts`) finds them and skips seats that cannot have one. A new source of skills or abilities must also be covered by its checks, `mayHaveInSkills` and `wornWithModifier`.
- **Strengthened skills.** A skill with a stronger version carries `strongerVersion` and reads `isStrengthened` (`shared/strengthened.ts`) itself, wherever it is held:
  - `strengthenedSkillIds` lists a seat's skills that use it now, for the board.
  - `strengthenedSkillText` gives the text, by skill id. A hint or judgment rule that differs has the key `<id>/strengthened`.
- **Shared rules the Generals brought**, for the next ones to reuse:
  - **`afterSurvivedDamage`** (`shared/survivedDamage.ts`): "When a player takes damage and survives", asked after a rescue too.
  - **`isOfOwnersKingdom`** (`shared/kingdom.ts`): Of the owner's Kingdom, himself included. Check it again after his reveal.
  - **`groupOnReveal`** (`shared/kingdom.ts`): The group the owner would show, for a skill about other Kingdoms that a face-down General may offer: As `ownGroup`, but an Ambitionist once his Kingdom is full (Pierce the Heart).
  - **`lastUseOf`, `targetedByCardOfDamage`** (`shared/queries.ts`): The last use of a card, read off the log, and whether a damage is what that card does to a player it was used on, not one it was moved or passed to.
  - **`damageDealtInPlayPhase`, `playPhaseSkipped`** (`shared/playPhase.ts`): Read off the log.
  - **`mayCancelOnlyTarget`** (`shared/cancel.ts`): [Cancelling a card at its only target](rules-engine.md#cancelling-a-card-at-its-only-target).
  - **`cardFromEach`** (`shared/cardFromEach.ts`): One card from each of several players, taken or discarded, one player at a time (Tribute, Fight to the Death, Extortion). Who is left waits in the step's own data.
  - **`canBeChained`** (`shared/abilities.ts`): In play, not chained yet, and no `refusesChain` modifier of its own (Iron Armor).
  - **`competeShift`, `competeAsked`** (`shared/compete.ts`): A skill that changes its owner's Compete number, and both shown cards while it decides, for the app's words and the bots (Eagle's Flight).
  - **`shaBarsReveals`** (`cards/sha.ts`): Whether a Sha keeps its targets from revealing a General, for a skill that asks before the Sha's own block is set (Passion).
  - **`handCardBarred`, `colourBarredFlag`** (engine, `rules/barredCards.ts`): A colour of hand cards a seat cannot use or play this turn (Sneak Attack). A card or skill that uses a hand card outside the play, answer and conversion actions must ask `handCardBarred` itself.
  - **`PendingArrangement.take`** (engine): The seat takes exactly this many of the cards and the rest goes to the bottom (Quiet Respect). `ArrangeCardsAction.taken` names them, and the log says only how many.
  - **`choiceOf` with `look`** (`shared/skills.ts`): [A private look](rules-engine.md#private-looks).
- **Tags.** `skillTraits` turns the flags into the tags Main-Only, Deputy-Only, Formation Skill and Lord Skill.
- **Bots.** `slotValues` in a `DeckTable` (`projects/bots/src/lib/general-values.ts`) gives a General another value in one slot.
- **Whole games.** Two specs of `projects/sim/src`:
  - **`formation.spec.ts`** plays seeded games with 24 stand-in Generals beside the real ones, and requires calls, joins, refusals, sieges and a paid half HP to happen.
  - **`kingdomWars.spec.ts`** seats each pack's 8 in every slot their skills need until each skill has worked, and all 8 at one table. A skill that needs a neighbour gets an `ally` in its row (Arrowhead).

### Soldiers and removing a General

The Thế pack (`momentum`) is the second: 8 Generals, two per Kingdom, and no card of its own yet. It removes Generals. What that does in play is in [the rules engine](rules-engine.md#removing-a-general). Spec: [Thế (Momentum) pack](../superpowers/specs/2026-12-30-momentum-pack-design.md).

- **Soldiers.** `SOLDIERS` ([soldiers.ts](../../projects/content/src/lib/soldiers.ts)) holds 8 `GeneralDefinition`s marked `soldier`, one for each Kingdom and gender.
  - They have no skills, no data file and 0 HP. Code that shows a Soldier's 0 HP forgot `printedGeneralId`.
  - `generalPool` leaves them out, so they are never dealt, and the Wiki does not list them.
  - `soldierName` gives the name in both languages.
  - The engine finds the right one as a General leaves (`soldierFor`). Content never picks it.
- **`removeGeneral(state, seatId, slot, abilityId?)`** (`shared/removal.ts`) is the one way for a skill to remove a General.
  - Queue what it returns. It is empty when there is nothing to remove: A Lord, a Soldier, an empty place or a player out of play.
  - `abilityId` names the skill in the Action History.
- **After the removal.** Brutality (`generals/kingdom-wars-qun.ts`) is the first skill to use it. A gain that follows waits as a step that checks its owner is alive, as losing Zhou Tai's cards can kill.
- **Skills gained in play that no General prints.** Collapse, from Brutality, is the first:
  - It is a `SkillDefinition` exported by its force file and listed in `GAINED_ONLY_SKILLS` (`generals/gainedSkills.ts`), beside the modes' own skills. `ContentRegistry.skills` and the skill's tags read that list.
  - Its name and text are in `MODE_SKILL_NAMES` and `MODE_SKILL_TEXTS` (`display.ts`), and in `modeSkillNames` and `modeSkillTexts` of the Vietnamese `prose.json`.
  - Its id goes in `VARIANTS_WITHOUT_BASE` when Identity has another skill of that name. It has no entry in `skill-danger.json`.
  - **Held by the player.** Bold Resolve, from Save the Heir, is gained with `ofPlayer`, so it stays whatever becomes of the Generals ([event-chain.md](event-chain.md)). A list of gained skills reads `gainedByGeneral` or `playerSkillLines` (`seatSkills.ts`), never `gainedSkills` itself, so that it stands under "Skills of the Player" and not under a General.
- **A skill that removes its own General.** Save the Heir (`generals/kingdom-wars-shu.ts`): What follows the removal is direct effects, as a step would be dropped.
- **The first card of a Play Phase.** `isFirstUseOfPlayPhase` (`shared/playPhase.ts`) reads the log. A Sha played as an answer and a Recast are no uses.
- **`keepsCards`.** A skill that stores cards must name their place, `'stash'` or `'pile'`. Without it the cards stay behind when its General is removed. Military Farm, Yu Ji's Illusions and Refusing Death have it.
- **Modes.** A mode with removals must list `generalRemovedTrigger`, or stored cards and Zhou Tai's dying round are never settled.
- **Whole games.** `momentum.spec.ts` in `projects/sim/src` plays seeded games with 24 stand-in Generals, beside the real ones, that remove others and themselves. It requires every kind of removal and a later rounding draw to happen. `findSoldierLeaks` (`leaks.ts`) fails it when a player's view names a Soldier who is in no place that player can see.

### Adding a Lord General

A Lord General replaces an ordinary Main General as that General is revealed on its player's first turn. The Lord rules are in the engine and the mode and name no General, so a new Lord is a record and its skills.

1. **Record.** Write it as any pack General's, with an id of its own (`lord-liu-bei`), its `pack`, `hpFrom: 'manual'` and one more field, `lordOf`: The id of the record it replaces, without a prefix. `kingdomWarsGeneralDefinition` turns it into the prefixed id on `GeneralDefinition.lordOf`.
2. **The General it replaces** must be of the same Kingdom, in the deck, and dealt whenever the Lord's pack is ticked. `lord-liu-bei.spec.ts` checks this for every Lord.
3. **Skills.** Variants in `generals/kingdom-wars-<force>.ts`:
   - Mark his own Lord skill with `lordSkill: true`, which only shows a tag.
   - A skill used once per game names its mark in `usedMark`, so the board can tag it Used.
   - For a card he never loses and a skill he loses, see [kept cards and lost skills](rules-engine.md#kept-cards-and-lost-skills).
   - Never set `lord`: That flag is Identity's and switches the skill off in Kingdom Wars (`registry.spec.ts` forbids it).
4. **Synergistic Partners.** No entry in `synergistic-pairs.json`: A Lord partners every Deputy General by rule. The record's list has one line for the Wiki ("Every Shu General").
5. **Picture and voice.** His own, by his own id: He does not borrow those of the General he replaces. Without them the placeholder and his Kingdom's cry are used; add the id to `NO_DEATH_VOICE`. The Wiki entry says whose Lord version he is from `lordOf` alone.
6. **Bots.** `skill-danger.json` and `rules/coverage.ts` need his skills. A bot always becomes the Lord when it can, with no rule of his own.
7. **Whole games.** `projects/sim/src/lord.spec.ts` uses the real Lord of a Kingdom that has one and a stand-in for the others.

What follows from `lordOf` alone:

- **Never dealt.** `generalPool` leaves him out, so he is no candidate, no spare General and not counted for the seat limit. Code that lists Generals to choose from must read `generalPool`, not the registry.
- **Statistics.** A finished game stores his own id, so Profiles and the admin pages count him as a General of his own. The fitting tool counts him as the General he replaced (`dealtGeneralId`).
- **Bots' windows.** In a game with his pack, every bot gets a reveal window on its first turn while its Main General is face down.

## Languages

Vietnamese data lives in `data/locales/vi/`: `cards.json`, `generals.json`,
`kingdom-wars-cards.json`, `kingdom-wars-generals.json`, `pack-cards.json` (the add-on
packs' cards), `prose.json` (outcome and hint text), `glossary.json` and `review.json`.

- **English prose tables** are in code (`ENGLISH_PROSE`).
- **Specs** keep the data honest:
  - `prose.vi.spec.ts` requires every English prose entry to have a Vietnamese one
    with the same placeholders.
  - `names.vi.spec.ts` checks that translations name only things that exist.
  - `glossary.vi.spec.ts` checks that the glossary's terms are used consistently.
- A new entry therefore ships with a Vietnamese draft, which a native speaker later
  reviews.

### Bot names

Bots are named after Three Kingdoms figures who are not Generals in any deck.

- **Pool:** A flat list in `data/botNames.json` (id to English name, no force: A
  name never decides a bot's force), with Vietnamese names in
  `data/locales/vi/bot-names.json`.
- **Drawing:** `botNames.ts` draws distinct ids from an injected random function,
  so the engine's RNG is never used; `botNames.spec.ts` checks the pool against both
  General rosters.
- **Storage:** A bot carries the plain id as `botNameId` next to a stored `name` of
  `[Bot] <English name>`.
- **Display:** Clients show `[Bot] ` plus the name in the viewer's language
  (`playerName` in `labels.ts`), and a person's name may not start with `[Bot]`, so
  the two never collide.
- **Old bots** without an id show the name they were stored with.

### Assets

Card and General art, animation, and audio are kept as masters in
`projects/content/assets-src/` and described by its `manifest.json` (source URL,
crawl date, dimensions).

- **Build:** `npm run assets:build` generates the files that ship into
  `projects/content/assets/` (committed, never edited by hand); `npm run assets:check`
  fails when they are out of date, and the recipes that decide what each folder
  becomes are in `asset-recipes.json`.
- **Provenance:** Where the masters came from and the terms they are used under are
  in the [README](../../projects/content/assets-src/README.md).
- **Serving:** `angular.json` serves the images at `/images/...` and the audio files
  at `/audio/...`; both mirror the folders under `assets/` (the layout and its naming
  rules are in the
  [assets restructure spec](../superpowers/specs/2026-11-06-assets-restructure-design.md)).
- **Resolving:** The assets module (`assets.ts`) resolves a card's or General's image
  for the UI; references in `manifest.json` and `skins.json` carry no file extension,
  and `assetFile()` adds the one the recipes ship.
- **Art sets:** A set is a folder of alternate General portraits under `generals/skins/<set>/`, registered in `generals/skins/sets.json`. The build merges the registry with what each set covers into `assets/generals/skins/art-sets.json`; adding a set needs no code (see "Add an art set" in the [README](../../projects/content/assets-src/README.md)).
- **Choosing the set:** `resolveArtSet` (`artSets.ts`) picks a General's override, then the global set, then `classic`, counting a set only if it has a portrait for that General. `generalSkinUrl` and `generalFaceUrl` take an `ArtChoice` and return today's URLs when given none.
- **Design:** It is in the
  [assets-src pipeline spec](../superpowers/specs/2026-11-06-assets-src-pipeline-design.md).

## Writing a card

A `CardDefinition` ([registry/types.ts](../../projects/engine/src/lib/registry/types.ts))
is an object of optional hooks. The smallest useful one, Draw Two:

```ts
export const drawTwoCard: CardDefinition = {
  id: 'draw-two',
  name: 'Draw Two',
  category: 'tool',
  legalPlayTargets: () => [[]],                 // playable with no target
  play: (state, ctx) => toolOnTargets(ctx.card, ctx.seatId, [{ kind: 'seat', seatId: ctx.seatId }]),
  onTarget: (_state, { userSeatId }) => [{ kind: 'DrawCardsEffect', seatId: userSeatId, count: 2 }],
};
```

| Hook | When the engine calls it |
|---|---|
| `legalPlayTargets`, `targetPick` | To build the legal actions for this card |
| `play` | The card is used; returns the effects to queue |
| `onResponse` | A window this card opened was answered (a Duel turning back) |
| `onTarget` | A Tool's rule on one target, after its Wuxie check |
| `onJudged`, `onCleanup` | A delayed Tool read its judgment, or finished its turn in the judgment area |
| `abilities` | Active while the card is worn: Triggers, modifiers, conversions |
| `wornActive` | An ability the wearer starts in the Play Phase (Wooden Ox): `usesPerPlayPhase`, `canUse`, `start` |
| `onUnequip` | The card left an equip slot |
| `onStep` | One named step of its resolution (a Sha's `sha-shan`) |

Cards never touch the state directly. They return **effects**, and the engine
applies them.

- A card that changes how other cards behave does it with `abilities.modifiers`
  (Crossbow's `shaLimit`, a horse's `distanceToOthers`) or with triggers (Silver
  Lion's damage cap is a `before:DamageEffect` trigger).
- Content reads those modifiers through its own queries (`shared/queries.ts`,
  `shared/shaRules.ts`); the engine never does.

## Writing a skill

A `SkillDefinition` shares the card `abilities` shape (triggers, modifiers,
conversions) and adds:

| Field | Meaning |
|---|---|
| `compulsory` | Applies without asking; off while its General is hidden |
| `slotOnly`, `halfHpCost` | Tied to the Main or the Deputy slot, and what it costs there |
| `formation` | Works through where players sit: `'row'` or `'siege'` |
| `lord` | A Lord skill: In play only while its holder is the Lord (Identity); never in Guozhan |
| `awakening`, `limited` | once-per-game rules |
| `active` | A skill used on purpose in the Play Phase: `canUse`, `start`, `usesPerTurn` |
| `onStep` | The skill's own multi-move resolution |
| `onJudged` | Reading a judgment the skill asked for |
| `spareGenerals`, `afterDeath` | The two special cases Incarnation and Heartbroken need |
| `afterRemoval` | Acts once more after its General was removed (Gentlewoman) |

Most skills are written with the helpers in
[shared/skills.ts](../../projects/content/src/lib/shared/skills.ts) so they all
speak the same vocabulary:

- `on<Event>('after:DamageDealtEvent', { condition, effect })` declares a trigger;
- `ask(owner, effects)` offers "use this skill?" (the *may* skills);
- `selectionOf`, `choiceOf` open a pick of cards, seats or options;
- `skillStep(owner, 'name', data)` queues the skill's own next step;
- `used(owner, 'outcome', targetSeatId)` logs an `AbilityUsedEvent` the UI can
  describe.

A skill must always act for the `owner` the engine passes in and never look up
"its" seat by General id: The same General can sit at two seats in a test.

### Multi-move mechanics: Steps

A mechanic that needs more than one decision is a chain of steps whose data
lives in the queue. Compete
([shared/compete.ts](../../projects/content/src/lib/shared/compete.ts)) is the
reference example:

- `competeStart` opens the user's face-down pick.
- `compete-user` opens the target's pick.
- `compete-target` shows and discards both cards and queues the owning skill's
  result step with `won` set.
- `compete-shown` comes between the two when a side may change its number
  ([Competing](event-chain.md)).
- Heaven's Justice, Rouse the Tiger and Intense Edge each supply only their own
  result step.
- The same pattern drives Bewilder's doubt round and Sha's dodge steps.

## Writing a game mode

A mode is a `GameModeDefinition`: `setup`, `checkWinCondition`, `triggers`,
`maxSeats`.

- Everything specific to Guozhan (the two Generals per seat, the
  shared HP pool, the dying round, the kill reward and
  penalty, the reveal bonuses) is a trigger or a setup step in
  [guozhan.ts](../../projects/content/src/lib/modes/guozhan.ts), not engine
  code.
- **Identity** is the second mode, an object of the same shape in
  [identity.ts](../../projects/content/src/lib/modes/identity.ts):
  - **Rules.** Roles, role sets and the win check are in
    [identityRules.ts](../../projects/content/src/lib/modes/identityRules.ts) (`roleSet`, `dealRoles`, `identityResult`).
  - **Setup and triggers.** `identity.ts` deals roles and one-General candidates (the Lord first) and holds the Lord's HP bonus and the kill reward and penalty.
  - **Pool.** `identityPool` is the Identity deck's Generals less `IDENTITY_EXCLUDED_GENERAL_IDS`, the Generals a one-General seat cannot play, each with its reason in a comment (none today: Identity deals the spare pool Zuo Ci's Forms come from).
  - **Lord skills.** `IMPLEMENTED_LORD_SKILL_IDS` lists the nine Lord skills, all built; the Lord is dealt every Lord General plus two others. Escort and Fierce General share `lordAnswerTrigger` (`shared/lordAnswer.ts`), and Amber Sky and Takeover are `active` skills with `forOthers`, which another seat uses in its own Play Phase with the Lord as `owner`.
  - **Seats.** `identityMaxSeats` is the largest table from 4 to 8 the pool can deal.
- **Shared triggers.** The Draw Phase, Judgment Phase, dying round and elimination triggers both modes use live in
  [commonTriggers.ts](../../projects/content/src/lib/modes/commonTriggers.ts).
- **Lookup.** [modes/index.ts](../../projects/content/src/lib/modes/index.ts) holds `MODES` and `modeById(id)`, which throws for an unknown id. A new mode adds one entry there.
- **Mode skills.** A mode can own skills no General holds (Landlord's Soar and Domineer): They live in `ContentRegistry.skills` (built from `GAINED_ONLY_SKILLS`), `findSkill` finds them after the General skills, and the mode grants them with `GainSkillEffect`.
- **Hulao Gate.** The fourth mode, in [hulaoGate.ts](../../projects/content/src/lib/modes/hulaoGate.ts) and `hulaoGateSkills.ts`: A fixed Lü Bu (role `lubu`) against three Allies. Spec: [Hulao Gate design](../superpowers/specs/2026-12-21-hulao-gate-mode-design.md).
  - **Flip.** Lü Bu turns into the Enraged God of War at 4 HP or less: The mode marks him `hulao-gate:enraged` and resets his HP with `TransformSeatEffect`, which logs one public `SeatTransformedEvent` so the board shows the new form at its own beat.
  - **Allies.** An Ally who dies unsaved retreats (`onUnsavedDeath` returns `RetreatSeatEffect`) and later regroups, so only Lü Bu's death or a full Retreat ends the game.
  - **Generic pieces it uses:** See "Engine pieces Hulao Gate added" below.
- **Engine pieces Hulao Gate added.** All are generic: A mode opts in, and other modes' logs and state are unchanged.
  - **Retreat.** `Seat.retreat` (`{ turnsLeft }`) takes a seat out of play without eliminating it: It holds no cards and cannot be damaged. `RetreatSeatEffect` starts it and `RegroupSeatEffect` ends it (HP to max, then it draws). Events: `SeatRetreatedEvent`, `SeatRegroupDueEvent`, `SeatRegroupedEvent`.
  - **Retreat turns.** `enterNextPhase` skips a retreating seat's turn, and `retreatTurnOf` decides it.
  - **Unsaved death.** `GameModeDefinition.onUnsavedDeath(state, seatId)` replaces the elimination of a seat not saved from dying (or whose max HP reached 0); `null` eliminates as usual. A mode with the hook logs `SeatDiedEvent`, and death-time skills run on `after:SeatDiedEvent`.
  - **Cut-short turn.** `CutShortTurnEffect` ends the turn in progress and grants an extra turn to `extraSeatId`, then the normal order resumes.
  - **Silent reset.** `ResetHpEffect` sets max HP and HP at once, with no HP events, and clears chain and face-down.
  - **Transform.** `TransformSeatEffect` is `ResetHpEffect` plus a `SeatTransformedEvent { seatId, maxHp, hp }`. No trigger listens to that event, so the reset stays free of HP events; the app's displayed state folds it.
  - **Unarmed targets.** `extraTargetsWhenUnarmed` (a card id and a count) gives more targets while the owner has no weapon equipped.
  - **Table options.** `roleModeTable(..., options)` takes `excludeCardIds` (cards dropped from the deck) and `openingHand` (a hand count per seat).
  - **Public during selection.** `GeneralSelectionState.publicSeatIds` lists seats whose General is shown while everyone chooses.
  - **Final board.** `FinalSeatView.retreating` marks a seat that ended in Retreat, so the victory board shows Retreat, not Survived.
- **Mode sides.** A mode with teams declares `ModeRegistration.sides`, in [sides.ts](../../projects/content/src/lib/modes/sides.ts). Spec: [lobby sides](../superpowers/specs/2026-12-18-lobby-sides-design.md).
  - **Declaration:** `ModeSides` holds a `list` of sides and `rules(seatsBySide)`.
  - **Helpers:** `sidesOf`, `arrivalSide`, `dealSides` and `sidesBalanced` (with the registry) drive the online lobby.
  - **Server:** Members carry a `side`, the server refuses Start with `sides_unbalanced`, and it merges `sides.rules(...)` into the game rules.
- **Mode of a state.** `modeIdOfState` reads the mode of a saved game from its seats' roles (Landlord roles, Lü Bu's role for Hulao Gate, other roles for Identity, none for Guozhan), so a restored game picks its own mode.

### Modes, content packs and variants

The Identity design
([2026-12-02-identity-mode-design.md](../superpowers/specs/2026-12-02-identity-mode-design.md))
keeps three ideas apart, plus two notes:

- **Mode.** The rules and the win condition: Guozhan and Identity now, more later.
- **Content pack.** Generals, cards and skills added to a mode's pool: The Identity and Kingdom Wars decks now.
  - **Base pack.** Names a deck (`PACKS[*].deckId`) and decides the deck of a room: `kingdomWars` and `identity`.
  - **Add-on pack.** Extends one deck (`PACKS[*].addOn`): `okf` (OverKnight Fame, 2011 to 2015) was the first, and it extends the `identity` deck only. `okf` and `god` add Generals; `strategicAdvantage` adds cards to the Kingdom Wars deck (see "Add-on packs that bring cards"), and `formation` adds Generals and one weapon to it (see "Kingdom Wars packs that bring Generals").
  - **Tagging.** A General of an add-on pack has `pack: 'okf'` and a release `year` in its data file; an untagged General is a base Identity General.
  - **Choosing.** `GameRules.addOnPackIds` lists the enabled add-ons; `identityPool(registry, addOnPackIds)` and the seat limits read it, and a game without it deals the base pool, so stored games keep their pool.
  - **Acceptance.** Identity accepts `okf`; Guozhan does not (`checkRoomSetup` answers `pack_not_accepted`); `okf` is in production since 2026-12-30.
  - **God Generals pack.** `god` is a second add-on of the `identity` deck, development only. The eight God Generals carry `pack: 'god'`, so they are out of the base pool until it is ticked.
  - **Who is dealt them.** `identityPool` never holds a `god` General; `godGenerals(registry, addOnPackIds)` lists them when the pack is ticked. The Traitor is dealt first (`laterDeal.priority`, 5 candidates at random from the pool plus them); nobody else sees one.
  - **Mode style.** Each mode registration has `style: 'single' | 'dual'` (`identity` is Single General, `guozhan` is Dual General), carried in `ModeOffer.style`. The setup screens badge each mode with it (`app-mode-style-badge`) and show one legend (`app-mode-style-legend`). A new Single General mode is one registry entry.
- **Variant.** A rule option inside one mode, such as Double General for Identity, which the optional Deputy already allows.
- **A mode owns its seat data.** Roles are Identity's; the engine core keeps `Seat.role` an opaque string so a later team or Boss mode can hold its own data.
- **Rooms.** A room is meant to carry `{ modeId, contentPackIds, rules }`. The app, server and protocol do not do this yet.

### Engine hooks added for OKF 2015

- **`AbilityModifiers.cardOnlyAs`.** A card this seat may use only as another one while a condition holds (Determination).
- **`AbilityModifiers.putsInRange`.** A target counts as in attack range whatever the distance; every range check goes through `inAttackRange` (`shared/queries.ts`) (Imperial Command).
- **`CutShortTurnEffect.playPhaseOnly`.** A seat takes a Play Phase alone, then turn order goes on (Clear Insight).
- **`SkillConversion.cost` and `payable`.** `cost` is told the ability's owner, and `payable` may read the registry (Inspire Courage, Living Ink).
- **Borrowed cards.** `Turn.borrowed` and `BorrowCardEffect` let a seat use a card in another hand until the turn ends; `borrowedCards` and `usesACard` (`rules/borrowed.ts`) say which and when (Trap).

### Engine hooks added for OKF 2014

- **`SetCardUserEffect`.** In the window where a played card's targets may be rewritten (`REWRITE_TARGETS_FLAG`), a skill may also change who the card resolves from; `Turn.cardUser` holds it until then (Ruin with Slander).
- **`SHA_FLAGS.oneFewer`.** A turn flag: the turn owner may use 1 Sha fewer (Enemy Foresight).

### Engine hooks added for OKF 2012

- **`Damage.cause.wine`.** Set by the Sha card when Wine added its extra damage, so a skill can tell a Wine Sha from other extra damage (Reliant on Valor).
- **`AbilityModifiers.extraFireShaTargets`.** More targets for the owner's Fire Attack, converted or printed (Fierce Fire: 1), read by the Fire Attack card's own target rule. A Sha converted into a Fire Attack now deals fire damage (`ELEMENTAL_NATURE` in `cards/sha.ts`).
- **Skills granted for a turn.** `Turn.grantedSkills` and `GrantTurnSkillEffect`: the General in a slot holds a skill until the end of the turn. `skillsInPlay`, `heldSkills` and `skillOf` read it like skills gained for good, and a new turn is built without it, so it clears itself (Paternal Souls grants Roar and Fighting Saint).
- **Extra Play Phase.** `EXTRA_PLAY_FLAG` and `IN_EXTRA_PLAY_FLAG` (`rules/phaseSequence.ts`): a skill sets the first turn flag during the Start Phase and `advancePhaseOrTurn` then runs Start, Play, Judgment, Draw, Play. Entering any Play Phase resets only the Sha count (`cardPlays.sha`); Wine and skill uses stay per turn (Vanguard).
- **No hook for Element of Surprise.** It is an active skill that moves the whole hand into a `UseCardEffect`, so the cards stay the Tool's own. Its once-per-turn count is a turn counter spent at the last confirm, not `usesPerTurn`, so backing out of the Tool or target picks costs nothing.
- **`SHA_FLAGS.noAnswer`.** A turn flag: the turn owner may not answer a window with a Sha. The Sha card's own `answerCondition` reads it, so a Duel, Barbarians or Coerce answer is refused however the Sha is made (Galloping General, option 1).

### Engine hooks added for OKF 2011

Small optional fields, each absent unless a skill sets it, so stored games hash as before:

- **`HealEffect.source`.** The seat that heals another seat, set by the code that heals (Peach Garden, Green Vesicle, Marriage, Lament, Amend); read by Fa Zheng's Grudge. A dying-round Peach is read from the log instead.
- **`PendingArrangement.topOnly`.** The cards may only go back on top of the draw pile (Winning Hearts); `validateArrangement` rejects a bottom placement, and the Arrange dialog hides it.
- **`SkillTrigger.afterSkills`.** A mode trigger that resolves after the Generals' skills for the same point; the Identity Rebel bounty and the Lord's penalty set it, so Bottomless Tears acts before them.
- **`SkillTrigger.beforeSkills`.** The mirror of `afterSkills`: A skill's or a worn card's trigger that resolves ahead of every other skill and worn card at its point, behind the mode's (Dragon Phoenix's taken card, from the Trận pack; Pierce the Heart, from the Thế pack, so that no skill or worn card of the target lowers or moves the damage first).
- **`AbilityModifiers.cannotUseAsSelf`.** Card ids the owner cannot use as themselves (Forbid Drink: Wine), read by the Wine card's own play and answer checks.
- **Ambush flags.** A turn flag naming the opponent (`ambushFlagOf`), read by the Sha target distance, the armor-ignore test and the Sha play limit; plays at the opponent are tallied under `AMBUSH_PLAYS`.
- **`wouldStop` for the user.** Bots read a trigger's `stops` hook for the user's own seat too (Speechless wastes the Tools he uses).

## Adding content: The checklist

The process rule in CLAUDE.md: **write the precise rule text before the code**
for any non-trivial mechanic. In this repo that is a spec in
`docs/superpowers/specs/`, then a plan in `docs/superpowers/plans/`, then
test-first implementation. Trivial additions that reuse a specified pattern
skip the spec.

**A new card**

1. Add its data file under `data/cards/<category>/` and import it in
   `data/cards/index.ts`, which assembles the `cardsData` record. (The Python
   scripts in `scripts/` that first assembled, restructured and crawled the data
   were one-off tools.)
2. Write the `CardDefinition` in `src/lib/cards/` and add it to the card array
   in `registry.ts`.
3. Add its art under `assets/` and record it in `manifest.json`.
4. Test it with the table helper in `generals/skills.testing.ts` (a small hand
   built `GameState`) and drive it through `harness()`.
5. Add its Vietnamese draft to `data/locales/vi/cards.json` (and `kingdom-wars-cards.json` for a Kingdom Wars-only card).
6. If bots should use it, teach `projects/bots` (see
   [Bots and simulation](bots-and-simulation.md)).

**A new General**

1. Add its data file under `data/generals/<kingdom>/` and import it in
   `data/generals/index.ts`.
2. Write its skills in the matching `src/lib/generals/<set>.ts` and add the
   `{ id, skills }` entry to that set's list. Registration is by that list, so
   no other file changes.
3. Add display text in `display.ts` only where the UI needs it: The
   `ABILITY_HINTS` line for an ask, selection prompts (`stepSelectionText` looks up
   `<skillId>/<step>` before a step name shared by several skills), and a
   `COMPETE_OUTCOMES` entry for a skill that competes.
4. Add the id to the pack's id list in `generals/index.ts` (an OKF General: one list per year, `OKF_2011_GENERAL_IDS` to `OKF_2015_GENERAL_IDS`, which `OKF_GENERAL_IDS` joins, with `pack` and `year` in its data file and its skills in that year's `okf<year>.ts`). Remove its name from the bot-name pool (`data/botNames.json` and its Vietnamese file) and update the pool-size test.
5. Add its Vietnamese draft to `data/locales/vi/generals.json` and any new
   prose to `prose.json`.
6. Extend that pack's simulator spec so a seeded game fires the skill (see
   [Bots and simulation](bots-and-simulation.md)). Add a bot rule for any new choice or active skill.
7. Add a preview film for each skill (English and Vietnamese MP4s under `assets-src/preview/<force>/`, listed in `assets-src/preview/index.json`), then run `npm run assets:build`.

**A Kingdom Wars General** whose skill matches Identity's needs no code: Audit the
wording, add the Chinese skill name to `CLEARED_WORDING`, and the Identity skill
runs. When the rules differ, write a variant in the matching
`generals/kingdom-wars-<force>.ts`, add it to that file's variants map, and add its
`kingdomWarsBase` entry if it shares prompts or bot behaviour with an Identity skill.
For a General of an add-on pack, see "Kingdom Wars packs that bring Generals".

**A Resolution Notice for a card or skill** is made of these parts:

- One entry in `RESOLUTION_NOTICES`
  ([`resolutionNotice.ts`](../../projects/content/src/lib/resolutionNotice.ts)) keyed by the card or
  skill id, with a `describe(span, view)` that turns the resolution's log events into the notice's content
  (seats, step lines, cards, an outcome with a tone and HP).
- The `notice.*` message keys in `en.ts` and `vi.ts`.
- A spec that feeds it real events.

Text params are named by what they hold: A param named `…Seat` holds a seat id, `card` or
`…Card` a card id and `skill` a skill id; the popup shows each by name, so content never builds a
translated string. Return `null` when there is nothing to show (a Wuxie cancelled it). Nothing in the
engine or the popup changes.

**A new table rule or mode behavior** is a trigger on the mode, with a test in
`guozhan.spec.ts`; an optional rule also gets a field on `GameRules`.

## What keeps this honest

- The registry refuses to build when skill logic has no data file, and
  `registry.spec.ts` and `generals/index.spec.ts` check the Generals it builds
  and that each pack's id list names real Generals with data.
- `wiki.spec.ts` builds the Wiki from the same data, so a missing field shows
  up as a test failure.
- The simulator plays whole games with each pack's Generals and fails on an
  invariant break, a game that does not end, or a skill that never fires.

## Ambitionists in content

Content reads a seat's Kingdom through `exposedKingdom` / `sameKingdomSeatIds`
(`projects/content/src/lib/shared/kingdom.ts`), which return no Kingdom for an Ambitionist. A card or
skill that groups seats by Kingdom should use those helpers, never `seat.kingdom`, so an Ambitionist is
always a group of one.
