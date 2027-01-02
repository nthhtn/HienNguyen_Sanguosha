# The rules engine

How the rule-based engine in `projects/engine` is modeled. For a step-by-step
trace of one move, read [The event chain](event-chain.md); this doc is the
map that doc zooms into.

## What the engine is

A function and a set of types:

```ts
resolve(state: GameState, action: Action, ctx: EngineContext): { state: GameState; events: GameEvent[] }
```

`ctx` is `{ registry, mode }`: The content the game is played with and the
game mode's rules. Given the same inputs, `resolve` always returns the same
output. It never mutates `state`, reads the clock, calls `Math.random`, or
touches Angular or the browser.

Besides `resolve` the public API ([public-api.ts](../../projects/engine/src/public-api.ts))
offers:

| Function | What it answers |
|---|---|
| `getLegalActions(state, seatId, registry)` | What may this seat do right now? (the UI and bots only ever submit one of these) |
| `getActiveSeatId(state)` | Whose decision is pending? |
| `getActingSeatIds(state)` | Every seat that may act now: During General Selection all seats that still have candidates (they choose at the same time, in any order; with a `firstSeatId`, that seat alone first), otherwise the active seat alone |
| `previewEffect(state, effect, ctx)` | What would this pending effect really do once before-triggers rewrite it? |
| `redactStateForSeat(state, seatId)` | The state as that seat is allowed to see it |
| `createGame(mode, registry, seatIds, seed, rules?)` | A new game, in the General Selection phase |
| `redactEventsForSeat(state, events, seatId)` | A slice of the log as that seat may see it |
| `isOfferedAction(action, legal)` | Is this action one of the offered ones, allowing for the fields a player fills in on a template? (the server's check on every submit) |
| `describeDecision`, `switchClock`, `expireClock`, `clockRemainingMs` | What a seat must decide, which clock it runs on, and the clock's arithmetic (see "Decision clocks") |
| `defaultActionsFor(state, legal)` | What to submit when a decision's clock runs out |
| `skillsInPlay`, `skillOf` | Which skills a seat holds right now |
| `cardsOverHandLimit`, `discardOwed` | Discard Phase accounting |
| `isChained`, `chainWaveOrder`, `isSeatDying` | Queries the modes and cards share |

## The domain model

These are the concepts CLAUDE.md asks for, with where they live in
[domain/types.ts](../../projects/engine/src/lib/domain/types.ts).

| Concept | Type | Notes |
|---|---|---|
| Game | `GameState` | The whole game, plain serializable data |
| Seat | `Seat` | Position, Kingdom, a Main General and an optional Deputy General, combined HP, zone references, flags (face down, silenced…), and the mode's `role` |
| Player | `Player` | Name and human or bot; a seat's stable key is its seat id |
| General | `GeneralInstance`, `GeneralDefinition` | An instance records which General a seat holds and whether it is revealed; the definition is content |
| Skill | `SkillDefinition` | Content; owned at run time through an `AbilityOwner` |
| Card definition / instance | `CardDefinition`, `CardInstance` | The definition is content; an instance is one physical card (id, suit, rank) |
| Deck, Card Zone | `CardZone` | The draw pile, discard pile, "processing" area, and each seat's hand, equipment, judgment area and piles are all zones distinguished by `kind`; a pile only its owner may see is marked `secret` (see "Cards usable as if in hand") |
| Target | `Target` | A seat, or one of a seat's Generals |
| Action | `Action` | The only input from outside |
| Effect | `Effect` | An instruction to change the state |
| Event | `EngineEvent` | A record that something happened, appended to `state.log` |
| Damage | `Damage` | Source, target, amount, nature (`normal`, `fire` or `thunder`), and what caused it. A seat that is *chained* passes fire and thunder damage along the chain. |
| Turn, Phase | `Turn`, `Phase` | The turn owner, per-turn counters and flags; `GeneralSelection`, `Start`, `Judgment`, `Draw`, `Play`, `Discard`, `End`. A human's turn rests in `Start` while `Turn.startWindow` is open (see below). |
| Judgment | `Judgment`, `JudgmentView` | A judgment under way, and the public view of it while the game waits on its popup |
| Response | `PendingResponse` | An open window where one seat may answer with a card |
| Game Result | `GameResult` | Winners and losers, when the mode's win check says so |

### Combined HP

A seat has one HP pool: Half the printed HP of its two Generals, rounded
down (`combinedMaxHp`). Damage and healing apply to that pool; the rounding
bonus and the Main and Deputy reveal thresholds are rules in the Guozhan
mode, not in the engine core.

- **Before halving.** A General whose skill has `halfHpCost` counts 1 lower than its printed HP in that skill's slot. 4 HP with the cost and 4 HP make 7, so 3 max HP.
- **One place.** `pairMaxHp` and `pairHpSum` ([slotSkills.ts](../../projects/engine/src/lib/skills/slotSkills.ts)) work out the max HP and the sum before halving. The engine, the mode's rounding bonus, the bots and the app all read them, so they agree.
- **One-General seats.** A seat with no Deputy keeps the same fields: `combinedHp` and `maxCombinedHp` hold its one General's printed HP.
- **`GrantMaxHpEffect`.** Raises a seat's max HP and its HP by an amount (Identity's Lord bonus). It logs no event.

### The optional Deputy and roles

The engine supports a seat with one General as well as two:

- **Optional Deputy.** `SeatGenerals.deputy` may be absent. Code that walks a seat's Generals uses `generalSlots(generals)`, and every `generals.deputy` read allows for `undefined`.
- **One-General selection.** A `generalSelection` with `generalsPerSeat: 1` takes a `ChooseGeneralsAction` with a `mainId` and no `deputyId`. The General is seated revealed, with its printed HP and Kingdom.
- **Lord first.** A `generalSelection.firstSeatId` lets that seat choose alone. Once it has chosen, every other seat chooses at the same time (`getActiveSeatId`, `getActingSeatIds`).
- **`Seat.role`.** An opaque string a mode may set (Identity's `lord`, `loyalist`, `rebel`, `traitor`); the engine core never reads its meaning, with one exception:
  - **Lord skills.** `lordSkillInert(skill, seat)` (`seatGenerals.ts`) is the single place the engine knows the Lord role. A skill marked `lord` is held only by a seat whose `role` is `lord` (`skillsInPlay`), so in Guozhan, where seats have no role, no Lord skill is held.
- **`Seat.roleRevealed`.** Set when a role is public: By the mode at setup (the Identity Lord), and by the engine when the seat is eliminated. No event is logged for it.

### Skills tied to one slot

A skill with `slotOnly` exists only while its General is the Main General, or only while it is the Deputy General.

- **`slotSkills(general, slot)`** ([slotSkills.ts](../../projects/engine/src/lib/skills/slotSkills.ts)) lists the skills a General has in a slot. `skillsInPlay`, `heldSkills` and `skillOf` read printed skills through it.
- **In the other slot** the skill is not offered, fires nothing, has no modifiers and cannot be used to reveal its General.
- **Not covered.** Skills gained, granted for a turn or taken from a chosen Form are not filtered by slot.

### Removing a General

A General can be removed for the rest of the game: A Soldier with no skills takes its place. Content calls `removeGeneral` ([removal.ts](../../projects/content/src/lib/shared/removal.ts)), which returns two effects:

1. **`RevealGeneralEffect`** comes first, always:
   - For a face-down General it is a normal reveal: Its bonuses and the skills it triggers are over before the next effect.
   - For a face-up General it does nothing. It is there because the General may be turned face down before the effects run.
2. **`RemoveGeneralEffect`** puts the Soldier in the place and logs `GeneralRemovedEvent`.
   - `soldierFor` ([lookup.ts](../../projects/engine/src/lib/registry/lookup.ts)) finds the Soldier only then: The General marked `soldier` with the Kingdom and gender of the one removed. A registry without it is an error.
   - The effect itself must not name the Soldier. It may wait in the queue or in an option of a choice, which every player receives, and would tell the Kingdom and gender of a face-down General.

What the engine keeps:

- **`GeneralInstance.removed`** holds the id of the General that was there.
  - `printedGeneralId` reads it. Use it for printed HP, names in the history and results. `generalDefinitionId` is the Soldier's.
  - `hasDeputyGeneral` is false for a Soldier.
  - `canBeRemoved` is false for a Lord and a Soldier.
- **A Soldier** is face up for good: `HideGeneralEffect` does nothing to it.
- **The seat** keeps its HP, max HP, Kingdom, allegiance and gained skills.

What is still waiting when the General goes:

- **Dropped:** A question (`AskUseEffect`) or a step (`SkillStepEffect`) of a skill that left with it. A question's `otherwise` effects still happen. The one exception is a question of a skill marked `afterRemoval`, which acts on its own General's removal ([event-chain.md](event-chain.md)).
- **Still happens:** A direct effect. Every trigger of one event is gathered before any of them resolves, so an effect the General's skill already queued for that event goes on after the General is removed. Effects already running (a barred colour, a lowered hand limit) go on too.

**The mode settles the rest.** `generalRemovedTrigger` listens to `after:GeneralRemovedEvent`:

- It discards the cards the General's skills stored (`SkillDefinition.keepsCards`).
- It starts a dying round for a player at 0 HP or less whom only those cards kept alive (Zhou Tai).
- A mode where Generals can be removed must list it in its `triggers`. Only Guozhan does today.

**A hidden General's skill that removes** still asks its owner to reveal it first (`withReveal`). The reveal that is part of a removal does not count as that, not even when the General removes itself.

### Skills that outlive their General

Two optional marks let a skill act although no General in play has it. How they are gathered is in [event-chain.md](event-chain.md).

- **Held by the player.** `GainSkillEffect.ofPlayer` makes a gained skill the player's own (Bold Resolve):
  - It works while both Generals are face down, silenced or removed, and never asks to reveal one. Only `Seat.silenced` turns it off.
  - Everyone knows it, so redaction never masks it.
  - Ask `heldByPlayer`, never the entry's `slot`.
- **After the removal.** `SkillDefinition.afterRemoval` lets a skill answer its own General's `GeneralRemovedEvent` once (Gentlewoman). What it leads to must be direct effects: A step would be dropped with the General.

### A barred colour of hand cards

A seat may be kept from using or playing hand cards of one colour until the turn ends (Sneak Attack). `rules/barredCards.ts` holds the rule, and [event-chain.md](event-chain.md) says where it is asked.

- **The bar** is a turn flag (`colourBarredFlag`), so it is public, ends with the turn and does not depend on who set it.
- **What it stops:** Playing, answering and converting a card of the seat's own hand, read in the colour its skills give it. Discards, costs, a Compete and a Recast stay open, and so do worn cards and those under a Treasure.
- **Secrets:** A seat whose only Wuxie or Peach is barred is passed over, exactly as one that has none.

### A changed Compete number

A skill with the modifier `competeShift` may change the number of its owner's Compete card for that Compete (Eagle's Flight). Compete is content ([compete.ts](../../projects/content/src/lib/shared/compete.ts)); the engine knows only the log entry.

- **The cards** stay as printed. `AbilityUsedEvent.ranks` holds the two numbers compared, and only when one of them differs from its card.
- **A reader of the result** must take `ranks` before the cards' own numbers.

### Formation skills and sieges

A formation skill works through where players sit. `SkillDefinition.formation` is `'row'` (players of one Kingdom side by side) or `'siege'` (both neighbours of a player are of one other Kingdom).

- **In play** (`skillsInPlay`) only while both hold:
  - Its General is face up. The skill never asks to reveal it.
  - At least 4 players are alive (`FORMATION_MIN_LIVING`). Players away from the table count, as they are alive.
- **Who sits where** is content's to say: `formationOf` and `besiegersOf` read it live from the seats, and store nothing.
  - The eliminated and those away from the table are passed over.
  - A player who shows no Kingdom is in no formation and cannot be besieged.
  - An Ambitionist can be besieged, but never besieges.

### The formation call

The owner of a formation skill may call on players who show no Kingdom to reveal a General and join. It is content alone (`withFormationCall`, [formation.ts](../../projects/content/src/lib/shared/formation.ts)): An `active` skill and a step of its own.

1. **The offer.** Once per Play Phase for the seat, whatever number of formation skills it has (`Turn.phaseUses`). There must be someone to ask, and the caller's Kingdom must have room.
2. **Who is asked.** One player at a time, first on the side after the caller, then on the side before:
   - **Row:** The first player past the end of the caller's row. If they join, the next one past them.
   - **Siege:** The player two seats away, when the one between shows another Kingdom or is an Ambitionist.
3. **The question.** A `PendingChoice` whose id starts with `formation-call/`, marked `secret`:
   - A player who would join the caller's Kingdom may reveal the Main General, reveal the Deputy General or refuse.
   - Anyone else, a would-be Ambitionist included, may only refuse. Other seats see no options, so they cannot tell the two apart.
4. **Joining** queues a normal `RevealGeneralEffect`, with its usual bonuses.
5. **The next one** is worked out afresh from the state after each answer. A side ends when:
   - The player asked refuses.
   - The next seat already shows a Kingdom, or is an Ambitionist.
   - The next player may not reveal a General now (`revealBlockedFor`).
6. **The end.** Both sides are done, or the caller can no longer call: Dead, away, the skill out of play, or the Kingdom full.

When the clock runs out, the answer is to refuse.

### Cards usable as if in hand

A seat may use cards that are not hand cards: Those under its Treasure (Wooden Ox).

- **The pile.** `Seat.underTreasure` names a zone of kind `pile` marked `secret`. The mode creates it at setup only when a dealt card has `equipSlot: 'treasure'`, so other games have neither the field nor the zone.
- **`usableHandCards(state, seatId)`** ([usableCards.ts](../../projects/engine/src/lib/rules/usableCards.ts)) is the hand, then that pile. It is the one list of the cards a seat can use as if in hand.
- **The real hand** is the `hand` zone alone (content's `handOf`).

| Reads `usableHandCards` | Reads the real hand |
|---|---|
| Playing a card, and answering a window | Hand count, hand limit, Discard Phase |
| Conversions that take hand cards | Costs, gifts, and picks from a hand (Steal, Break), and cards that replace a judgment (Devil, Dark Magic) |
| Who may save a dying player, or answer with Wuxie | Looks at a hand (Ascertain, Blaze's shown card) |
| The bots' and the UI's lists of cards to play | "Last hand card" and "empty hand" rules |

New code picks by one question: Does the rule use the card, or does it count, take or show the hand?

### Giving marked cards

A card may carry an alliance mark (`CardInstance.alliance`). `ContentRegistry.allianceGift` says how marked cards may be given; without it a mark does nothing.

- **The offer.** `getLegalActions` offers `GiveAllianceCardsAction` as a template with its `pick`: The marked hand cards, how many may go, and who may receive ([allianceGift.ts](../../projects/engine/src/lib/rules/allianceGift.ts)).
- **One step.** The seat sends the cards and the receiver together. Opening a selection instead would show every seat that this one holds marked cards.
- **Validation.** `resolve` reads the rule afresh and ignores the `pick` a player sends back.
- **The log.** `AllianceCardsGivenEvent` gives the count, and names no card.

### Seats away from the table

Lure Tiger takes a seat away from the table until the end of the turn: `Turn.away` lists such seats, and a new turn is built without the field.

- **`SetAwayEffect`** puts a seat there and logs `SeatAwayEvent`. **`isAway(state, seatId)`** ([away.ts](../../projects/engine/src/lib/domain/away.ts)) is the one test for it.
- **Uses no card.** `usableHandCards` and `conversionsOf` are empty for the seat, so it can neither play nor answer.
- **Is no card's target.** Content's `untargetableBy` says so for every card, and `UseCardEffect` drops the seat from a use already on its way. While such a seat is dying, no one is asked for a Peach.
- **Is not at the table.** Distances and formations pass over it.
- **Is still in play.** Skills that are not cards and chained damage reach it, and it counts for winning and for Kingdom sizes. `isInPlay` is not changed.

### Reveal blocks

`Turn.revealBlocks` lists seats that may not reveal a General, each list under a key.

- **Setting and lifting.** `BlockRevealsEffect` and `UnblockRevealsEffect` with the same key. Several may hold one seat at once.
- **Reading.** `revealBlockedFor` ([generalSkills.ts](../../projects/engine/src/lib/skills/generalSkills.ts)) covers these and skills that block others' reveals (Femme Fatale). A blocked seat's hidden Generals offer no skill, conversion or trigger. A death still reveals.
- **Used by** the pack's Green Dragon Blade: `shaAt` (content) blocks the targets, queues their steps, then lifts the block.

### The end of the Play Phase

A skill may act as the Play Phase ends, before the Discard Phase counts the hand (Quiet Growth).

- **The cue.** Leaving Play gathers triggers on `after:PhaseEndingEvent`. The event is never logged, and with nothing listening the state is as without it.
- **While a skill acts,** `Turn.playPhaseOver` is set. It is still the Play Phase, but nobody may play or end the phase again.
- **Secret.** Only the turn owner sees the flag: To the others it would tell which hidden General is asked.
- **Details** in [the event chain](event-chain.md), under "The end of the Play Phase".

### Private looks

A look shows cards or Generals to one seat and changes nothing (Noble Candour, Ascertain).

- **The form.** A `PendingChoice` with `secret` and `look`: Its options are what is shown, plus Done. It runs on the `look` clock, and a timeout closes it.
- **Who sees it.** The chooser alone. Every other seat gets the choice with no options, also after reconnecting, as the view is made anew from the state.
- **One step each.** A skill opens every look by a step of its own that reads the cards then. No face or card id waits in the queue, where another seat could read it.
- **A look that may discard** is an ordinary secret choice. Its Done has the id `decline`, so a timeout never discards.

### Cancelling a card at its only target

A skill may cancel a Basic or Tool card whose only target is a given player (Thousand Illusions). It is content alone: `mayCancelOnlyTarget` ([cancel.ts](../../projects/content/src/lib/shared/cancel.ts)).

- **When.** As the card is used, before Wuxie. A Sha where it is aimed, so again if it is moved to another player.
- **Only target.**
  - Counted when the card is used. A card aimed at several never has one, even if the others drop out.
  - A card that names no target has its user (Peach, Wine, Draw Two, Lightning) or the dying player.
  - Shan and Wuxie have none.
- **Nothing marks the card.** The answer is read from the card's own effects and the log, so games without such a skill store the same states.
- **Cancelling.** `DropQueuedEffect` takes the card's waiting effect out of the queue. The card counts as used; a delayed Tool goes to the discard pile. When a rescue Peach is cancelled, the dying round goes on.

### Hidden information

Guozhan is a hidden-information game: Hands, the draw pile and unrevealed
Generals are secret. The state stored by the application is the **full** state;
`redactStateForSeat(state, viewer)` produces what one seat may see:

- Other seats' hands and the draw pile show as masked cards
  (`definitionId: 'hidden'`), without any alliance mark;
- Another seat's unrevealed General shows as `'hidden'`, and its Kingdom stays
  hidden until a General is revealed;
- Another seat's `secret` pile (the Stars, the cards under a Treasure) shows as
  masked cards, so everyone sees how many there are. `isFaceUpZone(zone)`
  answers whether a zone's cards are public; `isFaceUpZoneKind` knows only the
  kind and misses secret piles;
- A pending selection or choice has hidden cards masked, and a *secret* choice
  hides its options from everyone but its chooser;
- Skill ids of another seat's hidden Generals read `'hidden'` wherever they
  appear: In pending decisions, in queued work and in the log. One set of such
  skills per state and viewer (from the log, the pending decisions and the
  queue) masks them all. Besides skill, ability and conversion ids, the skill
  is masked as a token inside decision id strings (`ask-hidden-seat-b-3`),
  `acted` ability keys (`seat-b:main:hidden`), use counter and tally keys
  (`seat-b/main/hidden`) and turn flags. Card and General ids are never
  masked as tokens, so a Wine card stays Wine while Dong Zhuo's hidden Wine
  skill is masked. A longer known id that holds a hidden one stays whole too:
  `kingdomWars:swift-raid` while `raid` is hidden;
  - **Whose skill it is decides:** What belongs to a General the viewer sees
    (its own, or a face-up one), or to a player who holds the skill, keeps the
    id, also beside a hidden General that has the same skill. A `'hidden'` there
    would give that General away. `findOverMaskedSkills` in the simulator checks it;
  - **No owner named** (`HpLostEvent`): The id stays if a General in plain sight
    has the skill and no hidden one can have used it. An event from before a
    General was turned face down again stays masked.
- `judgmentView` is public (the judged card is already face up), so redaction
  keeps it as it is;
- Another seat's `role` is dropped unless that seat's `roleRevealed` is set (the Identity Lord, or a dead seat);
  the viewer's own role is always shown;
- While a one-General selection runs (Identity), every other seat's pick, the Lord's included, is masked until selection ends and the game starts: The General reads `'hidden'`, the Kingdom `'hidden'` and the HP 0. The Lord's role stays public, its General does not;
- The log is otherwise public: Events are written that way (a face-down card
  move carries no face, a revealed card is shown on purpose), with three
  per-viewer changes:
  - The hidden-skill masking above.
  - A `CardMovedEvent` into a secret pile loses its `card` for every seat but
    the pile's owner. The stored event keeps it.
  - A `SelectionMadeEvent` reads `'hidden'` for each picked card the viewer
    cannot see, so only the count shows.

  `redactEventsForSeat(state, events, viewer)` masks a slice of the log the
  same way as `redactStateForSeat`.

Card ids are opaque: The deck names each card `card-<position>` after the
shuffle, and a reshuffle gives every card a fresh id, so an id never gives
away what a masked card is. `state.rng` holds the seed and is **not** removed
by `redactStateForSeat`; the server strips it from every view it sends.

**Once the game has a result** (`state.result` is set) nothing is left to
play for, so `redactStateForSeat` shows every seat's Generals, Kingdom,
allegiance and role, for the Game Over screen's victory columns. Only those are lifted:
the held forms (`forms.held`), the spare Generals, hands, the draw pile and
the skill masking in the log stay as they were.

Bots receive the redacted state too, so they cannot cheat by construction.

## State is a resting place, not a call stack

The engine never blocks waiting for a player. Whatever is still to resolve sits
in `state.resolutionQueue`, and a decision is a field on the state:

| Pending field | Meaning |
|---|---|
| `pendingResponse` | One seat may answer with a card (Shan to a Sha, Wuxie, Peach in a dying round) or pass |
| `pendingChoice` | One seat picks an option (Steal's card, an "Use this skill?" ask) |
| `pendingSelection` | One seat picks cards or seats (Axe's two cards, a skill's targets) |
| `pendingArrangement` | One seat orders cards from the draw pile |
| `judgmentView` with `settled: true` | With the `judgmentNotice` rule, the game waits for the judgment popup to be closed (`AcknowledgeJudgmentAction`) |
| None, in `Start` with `Turn.startWindow` | A human turn owner who still holds a hidden General may reveal it before the turn begins, then confirms (`ConfirmRevealsAction`) |
| None, in `Play` or `Discard` | The turn owner acts: Play a card, use a skill, end the phase, discard |

`advanceToDecision` drains the queue until one of these appears (or the game
ends), then returns. The next `resolve` call carries the player's answer and
continues from the same state. That is why a saved game can resume at any
decision, and why a server can hold the state between requests.

`getActiveSeatId` says whose turn it is to decide, so callers never need to
interpret the pending fields themselves. While a settled judgment waits, the
active seat is the first living human seat in seat order, or the judged seat
when everyone is a bot. The application layer decides which seats a person is
playing, so it may submit the close on that seat's behalf (`by`).

### Decision clocks

How long a person has is a rule, so the engine owns it, in
[decisionClock.ts](../../projects/engine/src/lib/rules/decisionClock.ts):

| Kind | Seconds | Clock |
|---|---|---|
| `wuxie` (a Wuxie, or a Wuxie against one) | 20 | One per decision |
| `noAnswer` (a response window the seat cannot answer: only Pass is left) | 5 | One per decision |
| `dying` (the dying round's Peach) | 20 | One per decision |
| `response` (any other response window) | 20 | One per decision |
| `ask` (a skill's use-it-or-not) | 20 | One per decision |
| `quick` (a decision a skill marks quick: Exaltation, Violent Tyrant, the Lord's Escort and Fierce General windows) | 10 | One per decision |
| `giveCard` (picking a card to hand over: Amber Sky) | 20 | One per decision |
| `pick` (a card, seat, suit or recipient: Steal, Break, Harvest, Compete) | 30 | One per decision |
| `look` (cards or Generals shown to one seat, closed with Done) | 30 | One per decision |
| `arrange` (Astrology) | 90 | One per decision |
| `start` (the Start window's reveal) | 20 | One per window |
| `discard` | 30 | One per decision |
| `selection` (General Selection) | 300 | One per seat for the whole pick |
| `play` | 300 | One for the whole Play Phase, paused while a response is under way |
| `judgmentChange` | 20 | A skill's decision (ask, then card pick) to change an unsettled judgment, one clock per ask |
| `notice` | 5 | A settled judgment popup, after its animation |
| `judgeAgain` | 8 | Each "Judge again?" ask of a Goddess Luo chain, and every later ask of River Goddess (the `judgeAgain` hint); The first use of either skill is an ordinary `ask` |
| `chainEnd` | 5 | The end of a judgment chain (Goddess Luo): Her cards stay in view a moment longer |

A skill asks for `quick`, `giveCard` or `judgeAgain` with a `clock` hint on the decision it opens (`PendingChoice`, `PendingSelection`, `PendingResponse`, and `AskUseEffect` through `ask(..., clock)`); a response window with nothing to answer it with still gets `noAnswer`.

`GAME_START_LEAD_IN_MS` (3000) is the wait after the last seat has chosen its Generals, before the first decision of the game: The server holds its clocks, bot moves and legal actions for that long and the app shows "Game starts in 3".

A clock can have a **lead-in**: `DecisionSpec.leadInMs` is the animation the
decision follows, and a *new* clock starts counting at `startsAt = now + leadInMs`
(`RunningClock.startsAt`; a clock resumed from paused has none).

- While it plays, `clockRemainingMs` reports the full budget and `clockStartsInMs`
  says how long is left.
- The lead-ins are `JUDGMENT_LEAD_IN_MS`:
  - `head` 2100: Source, rule, card turning up.
  - `replace` 1300: A replacement's swap.
  - `tail` 2000: Verdict and consequence.
- A judgment-change decision waits `head` for its first ask
  (`judgmentView.rounds === 1`) and `replace` for later ones; a settled judgment's
  notice waits `tail`, plus `head` when no changer was ever asked.
- **A judgment chain** (`SkillDefinition.chainsJudgment`, Goddess Luo) keeps one `judgmentView` across its judgments:
  - `aside` holds the cards set aside so far, `continuing` marks a final card that needs no close, `ended` a chain that is over.
  - A continuing card's verdict plays (`tail`), then the owner's "Judge again?" ask runs as a `judgeAgain` clock with that lead-in.
  - A red card, a stop, no card left or her death ends it: The view awaits one close on a `chainEnd` clock, and closing it never reads the judgment again.
  - `awaitsAcknowledgement(view)` says whether the game waits for a close.
- Only a caller with a person at the table passes `{ leadIn: true }`; the default is
  no lead-in, so headless games and bots never wait for an animation.

Three functions drive a seat's decision and its clock:

- **`describeDecision(state, seatId, legal, stepKey, { leadIn })`** says what the seat
  must decide and which clock it runs on.
- **`switchClock`** pauses the old clock and starts or resumes the new one.
- **`defaultActionsFor`** gives the engine-legal default at zero (Don't or Cancel for
  a judgment change, No Response, the first option, End Phase, the acknowledgement,
  or confirming a Start window with nothing revealed).

The engine never reads the clock: The caller (the Angular timer, or the server's
`GameRunner`) passes the time in and runs the timers.

## The pipeline in one page

```
resolve(state, action)
 ├─ resolveAction: validate the action (right seat, legal targets, window open),
 │    then queue what it leads to. It resolves nothing itself.
 └─ advanceToDecision: loop
      pop the front of the queue
        an Effect:  before-triggers may rewrite or cancel it
                    → applyEffect changes the state and returns events
                    → events go in the log
                    → each event's after-triggers queue follow-ups at the FRONT
        an Action:  resolveAction (queues more)
      after each item, ask the mode whether the game is over
      stop when a decision is pending, the queue is empty, or there is a result
      empty and nobody to decide? enter the next phase, queue its triggers
```

Details, a real three-call trace of a lethal Sha, and the Tool, choice and
judgment lifecycles are in [The event chain](event-chain.md).

### Safety rails

- `MAX_RESOLUTION_STEPS` (10,000) bounds the items one `resolve` call may
  process. A content trigger cycle fails loudly, naming the item, instead of
  looping.
- `MAX_AUTO_PHASE_STEPS_PER_SEAT` (times the seat count, plus one more round)
  bounds how many phases `advanceToDecision` enters automatically before
  someone must decide.
- `resolve` refuses any action once the game has a result.
- `resolveAction` validates every action itself (right seat, card in hand,
  targets among the engine's legal lists, window open) and throws on a bad one.
  A UI or bot bug therefore surfaces as a thrown error and an unchanged state,
  not a corrupted game.

## Triggers: How content reacts

A `SkillTrigger` is `{ point, condition, effect }`, where `point` is
`before:<EffectKind>` or `after:<EventKind>`.

- **before** triggers see an effect about to apply and may rewrite or cancel it
  (Silver Lion capping damage, Black Shield ignoring a Sha).
- **after** triggers see an event that just happened and return follow-up
  effects or actions (a damaged General asking to draw, the mode putting a
  seat into the dying state).

`gatherTriggeredSkills` collects candidates in a fixed order so resolution is
deterministic:

1. The mode's triggers first.
2. Then each seat's Generals' skills in play (seat by seat, Main before Deputy). Those flagged `afterSkills` wait behind the others, in the same order (Poisoned Wine, Stirring Edict).
3. Then worn equipment.

A skill's or a worn card's trigger flagged `beforeSkills` comes right after the mode's, ahead of every other skill and worn card (Dragon Phoenix, Pierce the Heart).

- A hidden General's *compulsory* skills are off; its optional skills still trigger
  but using one reveals the General first (`needsReveal`; the reveal rule is under
  "Reveal to use" in [the event chain](event-chain.md)).
- The `owner` passed to a trigger says whose skill it is, so the same General can sit
  at two seats.

## Decisions are data, not callbacks

Because the state must stay serializable, a decision cannot carry a function.
Instead it carries **plain data describing what happens next**:

- A `ChoiceOption` carries `effects`, queued at the front when it is picked.
- A `PendingSelection.then` is a `SelectionContinuation`: "discard the picked
  cards", "use them as a Sha", or "queue this skill step with the picked ids
  added to its data". `barred` lists picks the engine refuses together and the
  colour they break, for the chooser's eyes only.
- `CardStepEffect` and `SkillStepEffect` name a step of a card or skill
  (`'sha-shan'`, `'compete-user'`) and carry its data. The card's or skill's
  `onStep` is looked up in the registry when the step comes up.

This is the mechanism behind multi-move mechanics such as Compete, Bewilder's
doubt round and Sha's dodge sequence: They are chains of steps whose state
lives in the queue.

## Game modes

`GameModeDefinition` is the engine's only view of the rules of a particular
mode:

```ts
interface GameModeDefinition {
  id: string;
  setup(seatIds, registry, rng, rules?): { state, rng };
  checkWinCondition(state): GameResult | null;
  triggers: SkillTrigger[];
  maxSeats?(registry): number;
}
```

There are two implementations, looked up by id with `modeById` (see
[content and extensibility](content-and-extensibility.md#writing-a-game-mode)):
`guozhanMode` ([guozhan.ts](../../projects/content/src/lib/modes/guozhan.ts))
and `identityMode` ([identity.ts](../../projects/content/src/lib/modes/identity.ts)).

`guozhanMode`:

- It deals Generals to each seat from the pool of the chosen deck (the Identity
  Generals, or the Kingdom Wars ones, never mixed): Seven to each seat at a table of
  2 to 8 and five at 9 to 12 for Kingdom Wars, always five for Identity
  (`generalsPerSeat`).
- It builds and shuffles that deck's cards, and deals four cards.
- A table seats at most twelve (ten for Identity), and fewer when the deck's pool is
  small (`guozhanMaxSeats`).

`identityMode`:

- It deals roles from the seed (`dealRoles`) and reveals only the Lord's.
- It deals one-General candidates, the Lord first (`firstSeatId`), from the Identity pool (`identityPool`), and the Lord takes the first turn.
- Its win check is `identityResult`, and its triggers add the Lord's +1 max HP at 5 or more seats (`GrantMaxHpEffect`) and the Identity kill reward and penalty.
- **Selection HP bonus:** The selection state carries `hpBonus` (the Lord's +1 at 5 or more seats), so the choosing screen shows the seated HP without a rule of its own.
- **Role and HP events:**
  - When the Lord's General is chosen, `RevealRoleEffect` logs a `RoleRevealedEvent` for the Lord, and `GrantMaxHpEffect` logs a `MaxHpGrantedEvent`.
  - A seat that dies logs a `RoleRevealedEvent` (`onDeath`) before its `SeatEliminatedEvent`, as a General's death reveal does. A seat whose role is already public (the Lord) logs none.
  - The events carry no role: The role is read from the seat, where it shows once it is public, so no event names a hidden role.
- The Draw Phase, Judgment Phase, dying round and elimination triggers are shared with Guozhan through `commonTriggers.ts`.

The Guozhan `triggers` carry the mode's rules:

- The Draw Phase draw and the Judgment Phase;
- HP at 0 or below starts the dying round (an HP drop reveals nothing; a death
  reveals both Generals, in the engine's elimination step);
- Elimination discards everything the seat holds;
- The kill reward and penalty, and the reveal bonuses.

Optional rules chosen at game creation are stored in `state.rules`
(`GameRules`) so they survive saving and replay:

| Rule | Meaning |
|---|---|
| `firstRevealDraw` | With five or more seats, the first seat to reveal a General draws 2 cards. Not a player's choice: The app and the server set it for any game with at least `FIRST_REVEAL_MIN_SEATS` (5) seats. |
| `judgmentNotice` | Every judgment waits for the popup to be closed (or 5 s) before it is read. It changes the action sequence, so a stored game keeps the value it started with; the app and server turn it on for new games, and the simulator and most tests leave it off. |
| `partnerReward` | • Guozhan's Synergistic Partners reward: The reveal that completes a listed pair of Kingdom Wars Generals lets the seat draw 2 cards or recover 1 HP (see "Reveal bonuses" in [the event chain](event-chain.md)).<br>• It adds a prompt, so a stored game keeps the value it started with; the app and server turn it on for new games, and absent means no reward. |
| `deck` | The card distribution the draw pile is dealt from (a deck id). Absent means the default deck, Kingdom Wars (`DEFAULT_DECK_ID`). |

Because the options sit in the state, adding a rule never changes how an old
game replays.

## Errors

Invalid input throws. The application layer decides how to surface it:

- `GameService` stores the message in `lastError` and leaves the state unchanged.
- The server answers the sender with an error and keeps its state as it was (only an
  error in a move the server made itself, such as a bot's, stops the game).
- Content bugs that can be detected up front, such as hand-coded skills with no data
  file or a card with no printings, throw while the registry or deck is built, so they
  fail at start-up rather than mid-game.

## Allegiance (Ambitionists)

A seat's `allegiance` (`'kingdom'` or `'ambitionist'`) is decided when it first shows a General
(a death reveal too). After that only a Lord changes it (see [below](#a-lord-changes-allegiances)).

- The resolver asks the mode (`GameModeDefinition.decideAllegiance`) in the same
  step as the reveal, so no other effect or trigger can see a revealed seat that is still undecided.
- Guozhan decides it from the cap of half the table, rounded down, counting every seat that ever
  held a slot of that Kingdom, dead ones included.
- **With a Lord** the cap does not count: The Kingdom has room for everyone while he lives, and for nobody once he is dead.
  `kingdomHasRoom` ([kingdom.ts](../../projects/content/src/lib/shared/kingdom.ts)) is the one answer, for the mode, the formation call and the bots.
- See `docs/superpowers/specs/2026-10-26-ambitionist-rules.md`.

### A Lord changes allegiances

A Lord General (Kingdom Wars, an add-on pack's) replaces an ordinary Main General as that General is revealed on its player's first turn. The rules read the mark `GeneralInstance.lord`, never a General's id.

- **The offer.** `getLegalActions` adds a second `ConfirmRevealsAction` with `asLord: true` in the Start window when `canBecomeLord` ([lord.ts](../../projects/engine/src/lib/rules/lord.ts)) says so. The resolver checks it again.
- **The reveal.** One `RevealGeneralEffect` reveals and replaces him. The difference in max HP is added to HP and max HP, so earlier damage stays.
- **`SetAllegianceEffect`** changes a decided seat's allegiance and logs `AllegianceChangedEvent`. It does nothing to an undecided seat, or to one out of play. Two mode triggers use it ([lordTriggers.ts](../../projects/content/src/lib/modes/lordTriggers.ts)):
  - **He is revealed:** Every living Ambitionist of his Kingdom rejoins it, himself included, before the reveal bonuses.
  - **He dies:** Every living member becomes an Ambitionist, after the kill reward, which reads the Kingdoms as they were.
- **Never face down.** `HideGeneralEffect` does nothing to a Lord.
- **Read it live.** Code that needs a seat's side reads `allegiance` from the current state and never keeps it.

### Kept cards and lost skills

Two general additions carry a Lord's skills. Neither names a General.

- **A kept card.** `SkillDefinition.lostCard` names a card and where it goes instead when its keeper loses it (the bottom of the draw pile).
  - The hook ([lostCards.ts](../../projects/engine/src/lib/pipeline/lostCards.ts)) covers every way out of the hand and the equipment area. Moving between those two is no loss.
  - Whatever moved the card still happens. `CardMovedEvent.insteadOf` names the zone it was meant for, and the card is shown to all.
- **A lost skill.** `LoseSkillEffect` puts one skill of one General in `Seat.lostSkills` and logs `SkillLostEvent`. The skill is out of play for the rest of the game, even if that General gains it again.
