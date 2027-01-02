import { RngState } from '../rng/rng';
// Type-only imports: `Effect` and `EngineEvent` are plain serializable
// discriminated unions declared alongside the pipeline that produces them.
// Importing them as types keeps the reference erased at compile time, so there
// is no runtime dependency from the domain module back onto the pipeline.
import type { Effect } from '../pipeline/effects';
import type { EngineEvent } from '../pipeline/events';
import type { Action } from '../pipeline/actions';

export type Kingdom = 'Wei' | 'Shu' | 'Wu' | 'Qun' | 'God' | 'hidden';

export type Target =
  | { kind: 'seat'; seatId: string }
  | { kind: 'general'; seatId: string; generalSlot: 'main' | 'deputy' };

// Who an ability belongs to: a General's skill (the seat and slot it was
// gathered for, since the same General can be held by more than one seat, and
// the skill's id), or a worn card (its wearer and the card).
export type AbilityOwner =
  | { kind: 'general'; seatId: string; slot: 'main' | 'deputy'; skillId: string }
  | { kind: 'equipment'; seatId: string; cardInstanceId: string };

export type GeneralOwner = Extract<AbilityOwner, { kind: 'general' }>;
export type EquipmentOwner = Extract<AbilityOwner, { kind: 'equipment' }>;

export interface Turn {
  turnNumber: number;
  ownerSeatId: string;
  extraTurnStack: string[];
  // Proactive card plays this turn, by card definition id (responses excluded).
  cardPlays?: Record<string, number>;
  // Active skills' uses this turn, by abilityUseKey (seatId/slot/skillId).
  abilityUses?: Record<string, number>;
  // Worn cards' uses in this Play Phase, by wornUseKey (seatId/worn/definitionId). Dropped when a Play Phase
  // begins; absent until one is used.
  phaseUses?: Record<string, number>;
  // Every card the turn owner used this turn, by what it counted as,
  // responses included (Self-Restraint reads 'sha').
  ownerUses?: Record<string, number>;
  // Cards still owed in this turn's Discard Phase: what the owner was over its
  // hand limit as the phase began, less what it has discarded since. A card
  // drawn meanwhile (Linked Camps) isn't owed too. Absent outside it.
  discardsLeft?: number;
  // Cards in another seat's hand that `seatId` may use as its own until the turn ends (Trap).
  borrowed?: { seatId: string; ownerSeatId: string; cardInstanceId: string }[];
  // Flags that last until the turn ends, e.g. skipPlay (see skipFlagOf).
  // Absent until one is set.
  flags?: Record<string, boolean>;
  // After an extra turn (GrantExtraTurnEffect): the seat whose turn it was
  // granted from. The normal order resumes after it, not after the extra seat.
  resumeAfterSeatId?: string;
  // Skills granted until the end of this turn (Paternal Souls): the General in `slot` holds `skillId` too. A new turn is
  // built without the field, so a grant clears itself.
  grantedSkills?: { seatId: string; slot: 'main' | 'deputy'; skillId: string }[];
  // Seats away from the table for the rest of this turn (SetAwayEffect; read through isAway). A new turn is built
  // without the field. Absent until a seat goes.
  away?: string[];
  // Seats that may not reveal a General until what blocks them ends, by its key (BlockRevealsEffect; read by
  // revealBlockedFor). Absent while nothing blocks.
  revealBlocks?: { key: string; seatIds: string[] }[];
  // The targets a card being played resolves at, when a skill rewrote them after it was played (Persuade): set by
  // SetCardTargetsEffect, read and cleared by PlayCardEffectsEffect. Absent otherwise.
  cardTargets?: Target[];
  // The seat that card now resolves from, when a skill changed its user (Ruin with Slander): set by SetCardUserEffect, read
  // and cleared by PlayCardEffectsEffect. Absent otherwise.
  cardUser?: string;
  // As a human's turn begins while they hold a hidden General, or a bot's first in a game with Lords: the turn waits
  // in Start, before the Start Phase's effects, so they may reveal first
  // (startWindowOpens). ConfirmRevealsAction closes it. Absent otherwise.
  startWindow?: true;
  // The turn was cut short (CutShortTurnEffect): once nothing is left to resolve, it ends at once, its remaining
  // phases skipped, and the extra turn queued by the cut follows. A new turn is built without the field.
  cutShort?: true;
  // Clear Insight: the extra turn queued by the cut is a Play Phase alone (`playOnlyNext`, then `playOnly` on that turn).
  playOnlyNext?: true;
  playOnly?: true;
  // A retreating seat's turn with no turns left (Seat.retreat): SeatRegroupDueEvent has been raised and the turn waits
  // before its Start Phase until that event's triggers resolve, so a mode can regroup the seat first. Absent otherwise.
  regroupDue?: true;
  // The turn owner's Play Phase has ended, and the skills that act at that moment (PhaseEndingEvent) are being resolved
  // before the next phase begins. Set only when one acts, and gone once the phase is left. Absent otherwise.
  playPhaseOver?: true;
}

export type Phase = 'GeneralSelection' | 'Start' | 'Judgment' | 'Draw' | 'Play' | 'Discard' | 'End';

export interface GameResult {
  endedAt: number;
  winningKingdom?: Kingdom;
  winningSeatIds: string[];
  losingSeatIds: string[];
  // The side that won, named by the mode (Identity); the engine treats it as opaque.
  winningSide?: string;
  // A mode owns it: The role of every seat, public once the game ends.
  seatRoles?: Record<string, string>;
}

export interface GeneralInstance {
  generalDefinitionId: string;
  revealed: boolean;
  // Revealed as a Lord General (Kingdom Wars): a Main General only, face up for the rest of the game. It stays after death.
  lord?: true;
  // The General that stood here before a Soldier took its place (RemoveGeneralEffect). A Soldier stays face up.
  removed?: string;
}

export interface SeatGenerals {
  main: GeneralInstance;
  deputy?: GeneralInstance;
}

// Pre-game general selection. `candidates` holds the general ids dealt to each
// seat that has not chosen yet; a seat's entry is removed once it chooses.
export interface GeneralSelectionState {
  candidates: Record<string, string[]>;
  // Set by a mode: each seat chooses one General, no Deputy. Absent means two.
  generalsPerSeat?: 1;
  // Set by a mode: while set, only this seat may choose.
  firstSeatId?: string;
  // Set by a mode: HP a seat will get on top of its General's printed HP once seated (Identity's Lord at a big table),
  // public, so the choosing screen can show the HP the seat will really have. The mode applies it when the seat chooses.
  hpBonus?: Record<string, number>;
  // Set by a mode: seats whose General the mode fixed (Hulao Gate's Lü Bu). It is public from the start, so a one-General
  // selection does not mask it.
  publicSeatIds?: string[];
  // Set by a mode: the other seats' candidates are dealt only once `firstSeatId` has chosen. `pool` is the shuffled
  // Generals to deal from (the first seat's own pick is left out), `perSeat` the candidates each seat in `seatIds`
  // gets, in order. `priority`: one seat dealt before `seatIds`, from its own shuffled `pool` (a mode gives that seat
  // Generals the others never see); what it is dealt is left out of the shared pool. Secret until dealt: redaction drops it.
  laterDeal?: { seatIds: string[]; pool: string[]; perSeat: number; priority?: { seatId: string; pool: string[]; perSeat: number } };
}

export interface CardZoneRef {
  zoneId: string;
}

export interface Seat {
  id: string;
  index: number;
  // The mode's opaque role for this seat (Identity). The one place the engine reads it
  // is lordSkillInert (seatGenerals.ts), which gates Lord skills.
  role?: string;
  // Set by a mode once the role is public.
  roleRevealed?: true;
  kingdom: Kingdom;
  // null only during the GeneralSelection phase, before this seat has chosen.
  generals: SeatGenerals | null;
  combinedHp: number;
  maxCombinedHp: number;
  hand: CardZoneRef;
  equipped: CardZoneRef;
  // Where delayed Tools wait to be judged (Capture, Lightning, Starvation).
  judgment: CardZoneRef;
  // Cards kept face up under the seat's General (Refusing Death). Absent in
  // tables without one.
  pile?: CardZoneRef;
  // A second face-up pile beside `pile` (Deng Ai's Farms). Absent in tables without one.
  stash?: CardZoneRef;
  // Cards only their owner sees (God Zhuge Liang's Stars): other seats see how many. Absent in tables without one.
  stars?: CardZoneRef;
  // Cards under the worn Treasure (Wooden Ox), used as if in hand but not hand cards; secret. Absent in games with no Treasure.
  underTreasure?: CardZoneRef;
  // Lost every skill for the rest of the game (Heartbroken).
  silenced?: true;
  // The Generals whose skills alone are lost for the rest of the game (Kingdom Wars Sorrow): printed,
  // gained under that slot and a Form it chose. The other General keeps its skills. Public.
  silencedSlots?: ('main' | 'deputy')[];
  // Skills gained for the rest of the game. `slot` is the General that gained
  // them: its reveal state governs their use.
  // `payToken`: a seat mark that pays 1 for each use of the skill (God Sima Yi's Promotion: Endurance Tokens).
  // `ofPlayer`: the player holds it, not the General in `slot`, so nothing that happens to a General touches it, and it is
  // public. Every reader asks `heldByPlayer`; `slot` is then only part of the skill's owner key.
  gainedSkills?: { slot: 'main' | 'deputy'; skillId: string; payToken?: string; ofPlayer?: true }[];
  // Single skills lost for the rest of the game (LoseSkillEffect), by the General in `slot` that held them, however it did:
  // gaining one again under that General changes nothing. Its other skills stay. Another seat sees which only while that General is face up.
  lostSkills?: { slot: 'main' | 'deputy'; skillId: string }[];
  // Spare Generals (Forms) the General in `slot` holds, and the one skill
  // chosen from them, which that General then holds too.
  forms?: { slot: 'main' | 'deputy'; held: string[]; chosen?: { generalId: string; skillId: string } };
  // Turned face down (Entrench): its next turn is skipped as it turns face up.
  faceDown?: true;
  // Chained (Chains): fire or thunder damage to it is passed along the chain
  // (see ChainPropagationEffect). Public; cleared when the seat is eliminated.
  chained?: true;
  // Game-long marks some skills keep (none of the base Generals do yet).
  marks?: Record<string, number>;
  // Decided at the seat's first reveal, and changed only by SetAllegianceEffect: 'kingdom' (it
  // plays for its Kingdom, and holds one of its slots living or dead) or
  // 'ambitionist' (a group of one). Absent until then. Public once a General is shown.
  allegiance?: 'kingdom' | 'ambitionist';
  eliminated: boolean;
  // Out of play for a while, not out of the game (Hulao Gate's Allies, see RetreatSeatEffect): it holds no
  // cards, can't be targeted, damaged or healed, and is left out of distance and seat counts (isInPlay).
  // `turnsLeft`: how many of its turns are still skipped before it regroups. Absent in other modes.
  retreat?: { turnsLeft: number };
}

export interface Player {
  id: string;
  seatId: string;
  kind: 'human' | 'bot';
  // Shown wherever the seat appears; the seat id stays the stable key.
  name: string;
  // A bot's name id (content's bot name pool); clients show its name in the viewer's language. Absent for a person.
  botNameId?: string;
}

export interface PendingResponse {
  id: string;
  respondingSeatId: string;
  clock?: ClockHint;
  allowedActionKinds: string[];
  allowedCardIds?: string[];
  // Set by content when the seat is asked whatever it holds, so passing leaks nothing
  // (Sha, Duel, Barbarians, Coerce). Wuxie, dying and skill windows never set it.
  // With the logPasses rule, a pass here is logged as ResponsePassedEvent.
  announcePass?: true;
  context: { effect: Effect };
  // The card whose effect opened this window. When set, that card's
  // definition decides what an answer does (CardDefinition.onResponse);
  // otherwise an answer simply cancels context.effect.
  sourceCard?: { instanceId: string; definitionId: string };
  // Effects resolved, in order, after the answering card's own effects — for
  // windows the engine itself opens (e.g. the dying round's Peach heals the
  // dying seat, then asks again).
  onAnswer?: Effect[];
  // A General's skill opened this window: answering it queues the skill's
  // `step` with `data` plus who answered (`answeredBy`) and the card as used
  // (`answeredCard`), in place of the card definition's say (`sourceCard`).
  sourceSkill?: { owner: GeneralOwner; step: string; data?: Record<string, unknown> };
  // What is being asked, so the UI and bots can tell windows apart.
  reason?: DecisionReason;
  // For display only: what not answering is expected to lead to, when
  // context.effect is a step on the way there (a Sha's hit leads to damage).
  outcome?: Effect;
  // What the opening card carries from one answer to the next (Duel: how many
  // Sha are still owed this turn of it).
  data?: Record<string, unknown>;
}

export type DecisionReason =
  | { kind: 'dying'; seatId: string }
  // May this seat cancel `tool` (used by toolUserSeatId) on `target`?
  | { kind: 'wuxie'; tool: UsedCard; toolUserSeatId: string; target: Target }
  // May this seat cancel the counter card wuxieSeatId just played?
  | { kind: 'counter-wuxie'; wuxieSeatId: string }
  // A card's own demand, e.g. Barbarians: play a Sha or take 1 damage. For
  // Coerce, `victimSeatId` is the seat the Sha must be played at.
  | { kind: 'card-effect'; card: UsedCard; userSeatId: string; victimSeatId?: string }
  // A Tool's pick (Steal, Break, Harvest): `userSeatId` used `card`; the
  // chooser takes or discards one of `targetSeatId`'s cards (none for Harvest).
  | { kind: 'choice'; card: UsedCard; userSeatId: string; targetSeatId?: string }
  // An ability's say: whether to use it (an ask), or what to pick for it (a
  // selection). `targetSeatId`: the seat it is aimed at, if any.
  // `cardId`: the card the decision is about (Bewilder's claim, the card Thousand Illusions may cancel).
  | { kind: 'ability'; owner: AbilityOwner; abilityId: string; targetSeatId?: string; cardId?: string }
  // The mode's reward for two Synergistic Partners (Guozhan): the choosing seat picks draw or recover.
  | { kind: 'partner-reward' }
  // The Landlord mode's reward for a Peasant when a Peasant dies.
  | { kind: 'peasant-reward' }
  // The Hulao Gate mode's death penalty: when an Ally dies, each other Ally in play draws 1 or recovers 1 HP.
  | { kind: 'death-penalty' };

// A shorter clock a skill asks for on a decision it opens (see DECISION_SECONDS): `quick` for a yes, no or
// answer given for another seat, `giveCard` for picking a card to hand over, `judgeAgain` for a "judge again?" ask
// down a run of judgments that does not chain (River Goddess).
export type ClockHint = 'quick' | 'giveCard' | 'judgeAgain';

// A pick a seat owes (Steal, Break, Harvest). Pauses the queue like a
// response window.
export interface PendingChoice {
  id: string;
  seatId: string;
  reason: DecisionReason;
  // What picking does, for display: take the card, discard it, or (an ask)
  // use the ability or not. `pick`: a seat, a suit or a label; `give`: who
  // gets the cards.
  verb: 'take' | 'discard' | 'use' | 'pick' | 'give';
  options: ChoiceOption[];
  clock?: ClockHint;
  // Only the choosing seat sees the options (Incarnation's Forms, Ascertain's
  // look): every other seat sees none, and the log never says which was picked.
  // The chooser sees the cards they show, though their zone is hidden.
  secret?: true;
  // A skill that may change a judgment's card asks this, while the judgment is unsettled: it runs on
  // the judgment-change clock and is shown inside the judgment popup.
  judgmentChange?: true;
  // A choice that only shows something and is closed (Ascertain's look): it runs on a short clock.
  look?: true;
}

export interface ChoiceOption {
  id: string;
  // A face-up card, or a seat's whole hand as one face-down option (the card
  // inside it is picked at random, so the chooser never sees the hand).
  // For an ask: Use or Don't (`decline` also serves "let them draw" and the like).
  // `reveals`: Use reveals that hidden General first.
  // A seat (Raid's targets, who gets given cards), a suit to name, or a label
  // (Done, an Unyielding outcome).
  // A General's card (a look at a hidden General, only in a `secret` choice).
  shows:
    | { kind: 'card'; card: CardInstance }
    | { kind: 'hidden-hand'; seatId: string; count: number }
    | { kind: 'use'; reveals?: 'main' | 'deputy' }
    | { kind: 'decline' }
    | { kind: 'seat'; seatId: string }
    | { kind: 'suit'; suit: CardInstance['suit'] }
    | { kind: 'label'; text: string }
    | { kind: 'general'; generalId: string };
  // A card shown beside the option (Bequeathed Strategy: the card a seat option would give). Only in a
  // `secret` choice: the chooser sees it though its zone is hidden; every other seat's view has no options.
  card?: CardInstance;
  // Queued at the front when picked.
  effects: Effect[];
  // Shown but not pickable (Recover 1 HP at full HP): left out of the legal actions, and a pick is refused.
  disabled?: true;
}

// Cards used together as one: one of `ids`, hand cards of the barred `colour`, needs one of `freedBy`, a card of another
// colour, beside it.
export interface BarredPicks {
  colour: 'red' | 'black';
  ids: string[];
  freedBy: string[];
}

// A seat picking cards or seats (Axe's 2 cards, Sky Scorcher's extra targets,
// Serpent Spear's 2 hand cards). Pauses the queue like a response window or a
// choice, and may be open over a response window (Serpent Spear answering).
export interface PendingSelection {
  id: string;
  seatId: string;
  reason: DecisionReason;
  clock?: ClockHint;
  of: 'cards' | 'seats';
  // The card instance ids, or seat ids, that may be picked.
  eligibleIds: string[];
  // Picks must share a suit.
  sameSuit?: true;
  // Cards that may be picked only with one that frees them (picksBarred). For the chooser's eyes: they tell of its hand.
  barred?: BarredPicks[];
  min: number;
  max: number;
  // What the picks lead to.
  then: SelectionContinuation;
  // Queued on Cancel; absent = the selection can't be cancelled.
  onCancel?: Effect[];
  // Resolved, in order, the moment the picks are confirmed, before the
  // continuation: a hidden General's reveal, an active skill's use being
  // counted. They must not open a decision.
  onSelect?: Effect[];
  // The pick that follows a judgment-change ask (see PendingChoice.judgmentChange).
  judgmentChange?: true;
}

// What a selection's picks lead to: plain data, so the state stays serialisable.
export type SelectionContinuation =
  // Discard the picked cards, then queue `then`.
  | { kind: 'discard'; then?: Effect[] }
  // Use the picked cards as one `as` card (with no `as`: the one picked card as
  // itself), at `targets` or as the answer to the window `respondTo`.
  // `counted`: toward per-turn limits. `free`: outside the Play Phase's limits.
  | { kind: 'use-card'; as?: string; via?: UsedCard['via']; targets: Target[]; respondTo?: string; counted: boolean; free?: boolean }
  // Queue `step` with the picked ids added to its data as `picked`.
  | { kind: 'card-step'; step: Extract<Effect, { kind: 'CardStepEffect' }> }
  // Replace the judgment's card with the one picked (Devil).
  | { kind: 'replace-judgment'; judgment: Judgment; owner: AbilityOwner; abilityId: string; oldTo?: string }
  // Give the picked cards to one of `toSeatIds`, chosen next; then `then`.
  // `tally`: add how many were given to turn.abilityUses[tally] (Kindness).
  | { kind: 'give'; toSeatIds: string[]; then?: Effect[]; tally?: string }
  // Queue a skill's `step` with the picked ids added to its data as `picked`.
  // `suspendWindow`: the open window goes into the step's data as `window` and
  // is cleared while the skill decides.
  | { kind: 'skill-step'; step: Extract<Effect, { kind: 'SkillStepEffect' }>; suspendWindow?: true };

// A seat putting cards from the top of the draw pile back in the order it
// likes, some on top and some at the bottom (Astrology). The cards stay in the
// draw pile meanwhile; only the arranging seat sees them.
export interface PendingArrangement {
  id: string;
  seatId: string;
  reason: DecisionReason;
  cardInstanceIds: string[];
  // The cards may only go back on top, in any order (Winning Hearts). Absent otherwise.
  topOnly?: true;
  // The seat takes exactly this many of the cards into its hand, and the rest goes to the bottom in the order it
  // likes: nothing stays on top (Quiet Respect). Absent otherwise.
  take?: number;
}

export interface CardZone {
  id: string;
  kind: 'hand' | 'equip' | 'drawPile' | 'discardPile' | 'judgment' | 'processing' | 'pile';
  ownerSeatId?: string;
  // Face down to every seat but its owner (the Stars zone).
  secret?: true;
  cards: CardInstance[];
  // Cards here that count as another card than their own (a diamond placed as
  // Capture), by instance id. Forgotten when the card leaves. Absent when none.
  countsAs?: Record<string, string>;
}

export interface CardInstance {
  instanceId: string;
  definitionId: string;
  suit: 'spade' | 'heart' | 'club' | 'diamond';
  rank: number;
  // An alliance mark printed on this card (ContentRegistry.allianceGift). Dropped when the card is hidden from a viewer.
  alliance?: true;
}

// A card as it is being used: what it counts as, its colour, and the physical
// cards behind it (one normally; none for a card a skill makes, two for a
// Serpent Spear Sha). `via` names the conversion that made it, if any.
export interface UsedCard {
  as: string;
  colour: 'red' | 'black' | 'none';
  suit?: CardInstance['suit'];
  rank?: number;
  physical: CardInstance[];
  via?: { owner: AbilityOwner; abilityId: string; conversionId: string };
  // The damage nature it carries: set only on a card used as itself whose
  // definition has one (a Fire Attack is a fire Sha). A converted card has none.
  nature?: 'fire' | 'thunder';
  // No Wuxie or Wuxie Kingdom check is made for this Tool use (Kingdom Wars Seed of Animosity's Duel).
  noWuxie?: true;
}

// Who reads a judgment: a card through its definition's onJudged (a delayed
// Tool; a worn card such as Eight Trigrams), or a General's skill through its own.
export type JudgmentReader = { kind: 'card'; card: UsedCard } | { kind: 'skill'; owner: GeneralOwner };

// A card a skill put in place of a judgment's card.
export interface JudgmentChange {
  owner: AbilityOwner;
  abilityId: string;
  card: CardInstance;
  replaced: CardInstance;
}

// A judgment the table can see (the judgmentNotice rule): from the card turned up
// until it is acknowledged. `settled`: no skill can change the card any more, and
// the game waits for the acknowledgement.
export interface JudgmentView {
  seatId: string;
  reader: JudgmentReader;
  card: CardInstance;
  data?: Record<string, unknown>;
  changes: JudgmentChange[];
  settled: boolean;
  // How many times a skill that may change the card has been asked (the first ask of a decision, not its
  // follow-up pick), so the clocks know how much animation has played. Read as 0 when absent.
  rounds: number;
  // Set for a reader whose judgments chain (SkillDefinition.chainsJudgment): the cards set aside so far, public,
  // carried from one judgment of the chain to the next. Absent for every other reader.
  aside?: CardInstance[];
  // The card is final and shown, and the chain goes on without anyone closing it: the reader asks next.
  continuing?: true;
  // The chain is over (a stop, or nothing left to judge with): the game waits for the acknowledgement alone, and
  // closing it must not read the judgment again.
  ended?: true;
}

// A judgment under way: whose it is, who reads it, what the reader passed
// along, and the card turned up (the latest, once a skill has replaced it).
export interface Judgment {
  seatId: string;
  reader: JudgmentReader;
  card: CardInstance;
  data?: Record<string, unknown>;
}

// What a Wuxie check is about: a Tool on one target, or a counter card someone
// just played (so a counter can itself be countered).
export type WuxieSubject =
  | { kind: 'tool'; tool: UsedCard; userSeatId: string; target: Target }
  | { kind: 'counter'; seatId: string };

// The weak structural shape every engine event satisfies. `GameState.log` is
// typed as the concrete `EngineEvent` union instead, so consumers can read a
// specific event's fields after narrowing on `kind` without casting.
export interface GameEvent {
  kind: string;
}

// One step still to resolve: an effect, or an action a trigger asked for.
export type QueueItem = Effect | Action;

export interface Damage {
  source: Target | null;
  target: Target;
  amount: number;
  nature: 'normal' | 'fire' | 'thunder';
  // What caused it. `card` is the card as used (a Serpent Spear Sha has two
  // physical cards); `cardInstanceId` is its first physical card, if any;
  // `aimedAt` is the seat a Sha was aimed at (it stays when the damage reaches
  // another seat, through a chain or a redirect).
  // `wine`: the Sha was boosted by Wine (Reliant on Valor reads it).
  cause?: { cardInstanceId?: string; card?: UsedCard; skillId?: string; aimedAt?: string; wine?: true };
  // The amount when the damage was created, before the target's own armour and
  // skills changed it: what a chain passes on. Stamped on fire and thunder
  // damage as it starts to resolve, when absent.
  base?: number;
  // Damage passed along a chain: it never starts a wave of its own.
  chained?: true;
}

// Optional table rules chosen when the game is created. Stored on the state so
// they survive saving and replay.
export interface GameRules {
  // With 5 or more seats, the first seat to reveal a General draws 2 cards.
  firstRevealDraw?: boolean;
  // After a judgment's card is final, the game waits for an acknowledgement (or the
  // notice clock) before the reader acts: the judgment popup's pause. Absent: no wait.
  judgmentNotice?: boolean;
  // The card distribution the draw pile is dealt from (a deck id). Absent: the Identity deck.
  deck?: string;
  // A seat passing a window that announces its passes (PendingResponse.announcePass) is logged
  // as ResponsePassedEvent. Absent: passes are not logged.
  logPasses?: boolean;
  // Guozhan's Synergistic Partners reward: revealing the second General of a listed pair lets the seat
  // draw 2 cards or recover 1 HP. It adds a prompt, so a stored game keeps the value it started with
  // and absent means no reward.
  partnerReward?: boolean;
  // The add-on content packs this game dealt Generals from (pack ids, such as an expansion's). A General
  // tagged with a pack is only dealt when its pack is listed. A stored game keeps the list it started with;
  // absent means none, so the pool is the base one.
  addOnPackIds?: string[];
  // The seat that is the Landlord (read only by the Landlord mode).
  landlordSeatId?: string;
  // The seat that is Lu Bu (read only by the Hulao Gate mode).
  lubuSeatId?: string;
}

export interface GameState {
  seats: Seat[];
  players: Player[];
  turn: Turn;
  phase: Phase;
  zones: CardZone[];
  pendingResponse: PendingResponse | null;
  // What is left to resolve, front first. Absent (never []) when nothing is
  // left: the engine only rests with items here while a decision is pending.
  resolutionQueue?: QueueItem[];
  // The pick a seat owes, if any. Absent (never null) when none, like the queue.
  pendingChoice?: PendingChoice;
  // The cards or seats a seat owes a pick of, if any. Absent (never null) when
  // none, like the choice.
  pendingSelection?: PendingSelection;
  // The cards a seat owes an arrangement of, if any. Absent (never null) when none.
  pendingArrangement?: PendingArrangement;
  // The judgment on show, if any (judgmentNotice rule). Absent (never null) when none.
  judgmentView?: JudgmentView;
  log: EngineEvent[];
  rng: RngState;
  result: GameResult | null;
  generalSelection: GeneralSelectionState | null;
  // Absent when no optional rule was chosen.
  rules?: GameRules;
  // General ids nobody was dealt, in order: where spare Generals come from.
  // Hidden from every viewer.
  spareGenerals?: string[];
  // Tools cancelled for a whole Kingdom (Wuxie Kingdom) while they resolve:
  // a later target whose live Kingdom matches is skipped. Absent (never []) when none.
  toolCancellations?: ToolCancellation[];
}

// `toolKey` (toolKeyOf) is cancelled for every later target of `kingdom`.
// `targetSeatId`: the target the cancel was played about; if the Tool still
// takes effect there (the cancel was itself countered), the record goes.
export interface ToolCancellation {
  toolKey: string;
  kingdom: Exclude<Kingdom, 'hidden'>;
  targetSeatId: string;
}
