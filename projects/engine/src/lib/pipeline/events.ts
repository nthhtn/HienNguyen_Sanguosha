import { AbilityOwner, CardInstance, ChoiceOption, Damage, DecisionReason, JudgmentReader, PendingChoice, Phase, Target, UsedCard } from '../domain/types';

export interface CardsDrawnEvent {
  kind: 'CardsDrawnEvent';
  seatId: string;
  cardInstanceIds: string[];
}

export interface DamageDealtEvent {
  kind: 'DamageDealtEvent';
  damage: Damage;
}

export interface PhaseChangedEvent {
  kind: 'PhaseChangedEvent';
  seatId: string;
  phase: Phase;
}

// The turn owner passed over a phase (a skip flag, e.g. Capture's skipPlay).
export interface PhaseSkippedEvent {
  kind: 'PhaseSkippedEvent';
  seatId: string;
  phase: Phase;
}

// A phase is about to end: skills that act "when the phase ends" listen here, so what they draw counts in the Discard
// Phase. Raised for the Play Phase only. A cue for triggers alone: it is never logged, so it is no EngineEvent.
export interface PhaseEndingEvent {
  kind: 'PhaseEndingEvent';
  seatId: string;
  phase: Phase;
}

export interface TurnAdvancedEvent {
  kind: 'TurnAdvancedEvent';
  seatId: string;
  turnNumber: number;
}

export interface GeneralRevealedEvent {
  kind: 'GeneralRevealedEvent';
  seatId: string;
  slot: 'main' | 'deputy';
  // Set when it was revealed to use that skill.
  forAbilityId?: string;
  // Set when the seat's death revealed it: no reveal bonus follows.
  onDeath?: true;
  // Set when the Main General was replaced by its Lord version as it was revealed. `hpChange`: what that added to the seat's
  // max HP and HP, when it is not 0.
  lord?: true;
  hpChange?: number;
}

// A seat's allegiance changed after its first reveal: an Ambitionist rejoined its Lord's Kingdom, or a Kingdom lost its Lord.
// The first decision (GameModeDefinition.decideAllegiance) logs nothing.
export interface AllegianceChangedEvent {
  kind: 'AllegianceChangedEvent';
  seatId: string;
  allegiance: 'kingdom' | 'ambitionist';
}

// A revealed General was turned face down again (Impetus for Conflicts). Its
// skills need a reveal again; normal reveal conditions apply.
export interface GeneralHiddenEvent {
  kind: 'GeneralHiddenEvent';
  seatId: string;
  slot: 'main' | 'deputy';
}

// A General was removed and a Soldier took its place. `generalId`: the one removed; `abilityId`: the skill that did it.
export interface GeneralRemovedEvent {
  kind: 'GeneralRemovedEvent';
  seatId: string;
  slot: 'main' | 'deputy';
  generalId: string;
  abilityId?: string;
}

// A seat arranged cards from the draw pile. Counts only: the cards stay hidden.
export interface ArrangementMadeEvent {
  kind: 'ArrangementMadeEvent';
  seatId: string;
  reason: DecisionReason;
  top: number;
  bottom: number;
  // How many it took into its hand; only for an arrangement that takes cards.
  taken?: number;
}

// A seat lost HP: not damage, so it has no source and nothing that reacts to
// damage applies. `abilityId`: the skill that cost it (Battered Body).
export interface HpLostEvent {
  kind: 'HpLostEvent';
  seatId: string;
  amount: number;
  abilityId?: string;
}

export interface HealEvent {
  kind: 'HealEvent';
  target: Target;
  amount: number;
}

export interface CardMovedEvent {
  kind: 'CardMovedEvent';
  cardInstanceId: string;
  fromZoneId: string;
  toZoneId: string;
  // The card's face, only when it lands face-up (discard pile, equipment,
  // judgment), or is shown on its way (`insteadOf`): the log is visible to every
  // seat, so any other move into a hand or the draw pile never says what the card was.
  card?: CardInstance;
  // The zone the card was heading for when its keeper's skill put it at the bottom of the
  // draw pile instead (SkillDefinition.lostCard). Absent otherwise.
  insteadOf?: string;
}

// A seat used a card: played it in its Play phase, or answered a pending
// response with it. Played cards are face-up, so the face is public. `card` is
// the card as used: one physical card normally, two for a Serpent Spear Sha.
export interface CardPlayedEvent {
  kind: 'CardPlayedEvent';
  seatId: string;
  card: UsedCard;
  targets: Target[];
  // Set for a response: the seat and card whose effect it answered, when known;
  // the dying seat a Peach was played to save; for a cancel, the target the Tool
  // was cancelled on; `counters` when it cancelled another counter card.
  inResponseTo?: { seatId?: string; cardInstanceId?: string; dyingSeatId?: string; targetSeatId?: string; counters?: boolean };
}

// The discard pile was shuffled into the draw pile to finish a draw.
export interface DiscardPileReshuffledEvent {
  kind: 'DiscardPileReshuffledEvent';
  cardCount: number;
}

// A seat at 0 HP or below: the rescue round begins.
export interface SeatDyingEvent {
  kind: 'SeatDyingEvent';
  seatId: string;
  // The seat whose damage brought it down, if any.
  killerSeatId?: string;
}

// A dying seat is back above 0 HP.
export interface SeatSavedEvent {
  kind: 'SeatSavedEvent';
  seatId: string;
}

export interface SeatEliminatedEvent {
  kind: 'SeatEliminatedEvent';
  seatId: string;
  // The seat whose damage brought it to its end, if any.
  killerSeatId?: string;
}

// A seat died: not saved from dying, or its max HP reached 0. Logged only in a mode with onUnsavedDeath (other modes'
// logs are unchanged), whether the mode then replaces the elimination or not; before SeatEliminatedEvent when both are.
export interface SeatDiedEvent {
  kind: 'SeatDiedEvent';
  seatId: string;
  // The seat whose damage brought it to its end, if any.
  killerSeatId?: string;
}

// A seat went into Retreat (RetreatSeatEffect): out of play, not out of the game. Its turns left are on the seat.
export interface SeatRetreatedEvent {
  kind: 'SeatRetreatedEvent';
  seatId: string;
}

// A seat left the table for the rest of the turn (SetAwayEffect): still in play, but no card reaches it or is used by it.
export interface SeatAwayEvent {
  kind: 'SeatAwayEvent';
  seatId: string;
}

// A retreating seat regrouped (RegroupSeatEffect): back in play at full HP. Its draw is logged after it.
export interface SeatRegroupedEvent {
  kind: 'SeatRegroupedEvent';
  seatId: string;
}

// A seat turned into a new form (TransformSeatEffect, Hulao Gate's flip): max HP and HP are now these, its chain and
// face-down cleared. Public. Its marks and gained skills change with it, silently or logged after it.
export interface SeatTransformedEvent {
  kind: 'SeatTransformedEvent';
  seatId: string;
  maxHp: number;
  hp: number;
}

// A retreating seat's turn came round with no turns left: a mode's trigger may regroup it (RegroupSeatEffect) before
// the turn plays. Without one, the seat stays in Retreat and the turn is forfeited.
export interface SeatRegroupDueEvent {
  kind: 'SeatRegroupDueEvent';
  seatId: string;
}

// A seat gained a skill for the rest of the game.
export interface SkillGainedEvent { kind: 'SkillGainedEvent'; seatId: string; slot: 'main' | 'deputy'; skillId: string }
// A seat lost one skill of the General in `slot` for the rest of the game.
export interface SkillLostEvent { kind: 'SkillLostEvent'; seatId: string; slot: 'main' | 'deputy'; skillId: string }
// A seat lost every skill for the rest of the game.
// `slot`: only that General lost its skills (Kingdom Wars Sorrow); none: the whole seat.
export interface SeatSilencedEvent { kind: 'SeatSilencedEvent'; seatId: string; slot?: 'main' | 'deputy' }
// A seat chose a skill of one of its spare Generals, which turns face up.
export interface FormChosenEvent { kind: 'FormChosenEvent'; seatId: string; generalId: string; skillId: string }
// A seat was granted an extra turn.
export interface ExtraTurnGrantedEvent { kind: 'ExtraTurnGrantedEvent'; seatId: string; cardId?: string }

// A seat's max HP went down (Collapse); `maxHp` is what it is now.
export interface MaxHpReducedEvent {
  kind: 'MaxHpReducedEvent';
  seatId: string;
  amount: number;
  maxHp: number;
}

// A seat's max HP went up by `amount` (HP with it); `maxHp` is what it is now (Identity's Lord bonus, Seem Foolish).
export interface MaxHpGrantedEvent {
  kind: 'MaxHpGrantedEvent';
  seatId: string;
  amount: number;
  maxHp: number;
}

// A seat's mode role became public: the Lord's when the game starts, every other seat's when it dies (`onDeath`,
// logged before its elimination, as a General's death reveal is). Deliberately carries no role, like every event:
// the role is read from the seat, where it shows only once it is public.
export interface RoleRevealedEvent {
  kind: 'RoleRevealedEvent';
  seatId: string;
  onDeath?: true;
}

// Deliberately carries no general ids: the log is visible to every seat.
export interface GeneralsChosenEvent {
  kind: 'GeneralsChosenEvent';
  seatId: string;
}

// Cards turned face up from the draw pile into `zoneId` (Harvest's cards).
export interface CardsTurnedUpEvent {
  kind: 'CardsTurnedUpEvent';
  zoneId: string;
  cards: CardInstance[];
}

// A seat picked an option of a pending choice. `shows` is what the option
// showed, so a pick from a hidden hand never names the card. A `secret`
// choice's pick is logged with `secret` and an empty label: the log never says
// what was picked (its effects' own events tell what follows).
export interface ChoiceMadeEvent {
  kind: 'ChoiceMadeEvent';
  seatId: string;
  reason: DecisionReason;
  verb: PendingChoice['verb'];
  shows: ChoiceOption['shows'];
  secret?: true;
}

// A card turned up for `seatId`'s judgment, for `reader`.
export interface JudgmentEvent {
  kind: 'JudgmentEvent';
  seatId: string;
  reader: JudgmentReader;
  card: CardInstance;
}

// The settled judgment was closed: by a player (`by`, the seat they play) or the clock.
export interface JudgmentAcknowledgedEvent {
  kind: 'JudgmentAcknowledgedEvent';
  seatId: string;
  by?: string;
  source: 'close' | 'timeout';
}

// A seat turned face down, or face up again; `passedTurn`: it turned face up
// instead of taking its turn.
export interface SeatTurnedEvent {
  kind: 'SeatTurnedEvent';
  seatId: string;
  faceDown: boolean;
  passedTurn?: true;
}

// A seat became chained, or unchained (Chains, or fire or thunder damage it took).
export interface ChainToggledEvent {
  kind: 'ChainToggledEvent';
  seatId: string;
  chained: boolean;
}

// A card shown to every seat (Sow Revolt's taken card): its face is public.
export interface CardShownEvent {
  kind: 'CardShownEvent';
  seatId: string;
  card: CardInstance;
  abilityId?: string;
}

// A skill replaced a judgment's card (`replaced`) with `card`.
export interface JudgmentChangedEvent {
  kind: 'JudgmentChangedEvent';
  owner: AbilityOwner;
  abilityId: string;
  judgedSeatId: string;
  card: CardInstance;
  replaced: CardInstance;
}

// The number each side's card counts as in a Compete: the seat whose skill it is, and its target.
export interface CompeteRanks {
  user: number;
  target: number;
}

// An ability applied (Black Shield stopping a Sha; Eight Trigrams counting as a
// Shan). `outcome` is content's code for what it did; `targetSeatId` is the
// other seat involved, if any.
export interface AbilityUsedEvent {
  kind: 'AbilityUsedEvent';
  owner: AbilityOwner;
  abilityId: string;
  outcome: string;
  targetSeatId?: string;
  // The card it was about (Bewilder's claim).
  cardId?: string;
  // The numbers a Compete was decided by, when a skill changed one; absent, the cards' own count.
  ranks?: CompeteRanks;
}

// A seat made a selection. Card ids name no face, and redaction hides those of
// cards the viewer can't see; seat ids are public.
export interface SelectionMadeEvent {
  kind: 'SelectionMadeEvent';
  seatId: string;
  reason: DecisionReason;
  of: 'cards' | 'seats';
  ids: string[];
}

// A seat passed a response window that announces its passes (PendingResponse.announcePass).
// allowedCardIds names the kind of card asked for, never a hand card.
export interface ResponsePassedEvent {
  kind: 'ResponsePassedEvent';
  seatId: string;
  pendingResponseId: string;
  allowedCardIds?: string[];
}

// A seat gives `count` cards with an alliance mark to another. Logged before the cards move; it names no card.
export interface AllianceCardsGivenEvent {
  kind: 'AllianceCardsGivenEvent';
  seatId: string;
  toSeatId: string;
  count: number;
}

export type EngineEvent =
  | CardsDrawnEvent
  | DamageDealtEvent
  | HpLostEvent
  | PhaseChangedEvent
  | PhaseSkippedEvent
  | TurnAdvancedEvent
  | GeneralRevealedEvent
  | GeneralHiddenEvent
  | GeneralRemovedEvent
  | AllegianceChangedEvent
  | HealEvent
  | CardMovedEvent
  | CardPlayedEvent
  | DiscardPileReshuffledEvent
  | SeatEliminatedEvent
  | SeatDiedEvent
  | SeatRetreatedEvent
  | SeatAwayEvent
  | SeatRegroupedEvent
  | SeatRegroupDueEvent
  | SeatTransformedEvent
  | SkillGainedEvent
  | SkillLostEvent
  | SeatSilencedEvent
  | FormChosenEvent
  | ExtraTurnGrantedEvent
  | MaxHpReducedEvent
  | MaxHpGrantedEvent
  | RoleRevealedEvent
  | SeatDyingEvent
  | SeatSavedEvent
  | GeneralsChosenEvent
  | ChoiceMadeEvent
  | CardsTurnedUpEvent
  | JudgmentEvent
  | JudgmentChangedEvent
  | JudgmentAcknowledgedEvent
  | CardShownEvent
  | SeatTurnedEvent
  | ChainToggledEvent
  | ArrangementMadeEvent
  | AbilityUsedEvent
  | SelectionMadeEvent
  | ResponsePassedEvent
  | AllianceCardsGivenEvent;
