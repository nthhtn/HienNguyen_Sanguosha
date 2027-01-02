import { AbilityOwner, CardInstance, EquipmentOwner, GeneralOwner, GameState, GameRules, Seat, Target, Kingdom, GameResult, PendingResponse, UsedCard } from '../domain/types';
import { RngState } from '../rng/rng';
import type { Effect } from '../pipeline/effects';

export interface PlayContext {
  seatId: string;
  // The first physical card's instance id ('' for a card with none).
  cardInstanceId: string;
  // The card as used: itself, or what a conversion made it.
  card: UsedCard;
  targets: Target[];
  respondingTo?: string;
  // The window being answered (state.pendingResponse is already cleared when
  // play() runs), so an answer can read what it answers.
  answering?: PendingResponse;
  // Played by an ability, outside the Play Phase's limits (Green Dragon
  // Blade's follow-up Sha): it never counts toward a limit or spends Wine.
  free?: boolean;
}

// The equipment slots a seat has. One card per slot. The Treasure slot is used only in games whose deck holds a Treasure.
export type EquipSlot = 'weapon' | 'armor' | 'defensiveMount' | 'offensiveMount' | 'treasure';
export const EQUIP_SLOTS: readonly EquipSlot[] = ['weapon', 'armor', 'defensiveMount', 'offensiveMount', 'treasure'];

export interface PlayOptionsContext {
  seatId: string;
  cardInstanceId: string;
  // Set when asked for a conversion: how many cards it takes, and whether only
  // from the hand.
  via?: { cards: number; fromHandOnly: boolean; ignoresRange?: true };
}

// A card's targets picked in one go: between `min` and `max` of `eligibleIds`
// (several equal targets: a Sha at several seats).
export interface TargetPick {
  eligibleIds: string[];
  min: number;
  max: number;
  // At most `max` of the picked seats may come from `ids` (Close Combat: the first target may be at any
  // distance in range, but each extra one it adds must be near).
  capped?: { ids: string[]; max: number };
  // At most one seat of each group (`of`: seat id to group), but `extra` of the picked seats may repeat one, of which
  // `far.extra` may come from `far.ids` (the pack's Sky Scorcher: players whose Kingdoms all differ).
  groups?: { of: Record<string, string>; extra: number; far?: { ids: string[]; extra: number } };
}

export interface CardDefinition {
  id: string;
  name: string;
  category: 'basic' | 'tool' | 'equipment';
  // Which equipment slot the card occupies; set exactly when category is 'equipment'.
  equipSlot?: EquipSlot;
  // Reach of a weapon (attack range while equipped); set only for weapons.
  weaponRange?: number;
  // Every legal target list for proactively playing this card in the owner's
  // Play phase: [] = not playable now, [[]] = no target, [[t1], [t2]] = one of
  // these targets. Absent = legacy offers (untargeted + each living other seat).
  legalPlayTargets?(state: GameState, ctx: PlayOptionsContext, registry: ContentRegistry): Target[][];
  // When it may take more than one target now: the pick (legal actions then
  // offer one template). Null or max 1: legalPlayTargets as usual.
  targetPick?(state: GameState, ctx: PlayOptionsContext, registry: ContentRegistry): TargetPick | null;
  // Never dealt (a card only a skill makes). No card uses it now: Blaze is dealt.
  outOfDeck?: true;
  // The card is another card in every respect when used as itself (a Fire
  // Attack is a Sha): it is used as that id (UsedCard.as), and answers a window
  // that asks for that id. Its own legalPlayTargets/targetPick still offer it.
  playsAs?: string;
  // The damage nature the card carries when used as itself (UsedCard.nature).
  nature?: 'fire' | 'thunder';
  // Played with no target, the card is a Recast: discarded, and its user draws 1 (Chains, Ascertain).
  recastable?: true;
  play(state: GameState, ctx: PlayContext, registry: ContentRegistry): unknown[];
  // When present, the card (in hand, or made by a conversion) answers a window
  // that allows it only while this holds (Wuxie Kingdom: not against a seat
  // with both Generals hidden). Also decides who is asked in a Wuxie check.
  answerCondition?(state: GameState, pending: PendingResponse, seatId: string, registry: ContentRegistry): boolean;
  // Called when a seat answers a response window this card opened (see
  // PendingResponse.sourceCard), after the answering card's own effects. Its
  // effects replace the default of simply cancelling the pending effect, e.g.
  // a Duel turning back on the other player.
  onResponse?(state: GameState, ctx: ResponseContext, registry: ContentRegistry): unknown[];
  // A Tool's rule on one target, once its Wuxie check has passed
  // (ToolRuleEffect). Its effects go to the front of the queue.
  onTarget?(state: GameState, ctx: ToolTargetContext, registry: ContentRegistry): unknown[];
  // Its plays name two targets with different parts, chosen one after the other (Coerce: who holds the weapon, then who is
  // attacked). Without it, a play of several targets is one choice.
  pairedTargets?: true;
  // A delayed Tool: play() puts it in a judgment area, so playing it doesn't
  // send it to the discard pile (like Equipment).
  delayed?: boolean;
  // A delayed Tool reading its judgment card (JudgeEffect). Its effects go to
  // the front of the queue, ahead of the judged card's move to the discard pile.
  onJudged?(state: GameState, ctx: JudgedContext, registry: ContentRegistry): unknown[];
  // What becomes of a delayed Tool once it has had its turn in the Judgment
  // phase (DelayedCleanupEffect). Absent = discarded, if it is still in its
  // owner's judgment area.
  onCleanup?(state: GameState, ctx: DelayedToolContext): unknown[];
  // Active while the card is worn (in an equip zone); the wearer owns them.
  abilities?: Abilities;
  // Offered to the wearer while the card is worn.
  wornActive?: WornActive;
  // Resolved for the former wearer right after the card leaves an equip zone,
  // for any reason (Silver Lion's parting heal).
  onUnequip?(state: GameState, ctx: UnequipContext): unknown[];
  // One step of this card's resolution (CardStepEffect, e.g. a Sha's
  // 'sha-shan'). Its effects go to the front of the queue. Abilities hook in
  // with before:CardStepEffect triggers.
  onStep?(state: GameState, step: Extract<Effect, { kind: 'CardStepEffect' }>, registry: ContentRegistry): unknown[];
}

export interface ResponseContext {
  pending: PendingResponse;
  // The seat that answered, and the card it answered with.
  seatId: string;
  cardInstanceId: string;
  // The answering card as used (two physical cards for a Serpent Spear Sha).
  card: UsedCard;
}

export interface ToolTargetContext {
  tool: UsedCard;
  userSeatId: string;
  target: Target;
  extra?: Target[];
}

export interface JudgedContext {
  tool: UsedCard;
  // The seat being judged, and the card turned up for it.
  seatId: string;
  judged: CardInstance;
  // What the JudgeEffect carried for its reader (Eight Trigrams: the step it answers).
  data?: Record<string, unknown>;
  // The judgment's last step (the card to the discard pile). Include it among
  // the returned effects to place it there; otherwise it comes after them.
  done: Effect;
}

// What a chain reader decides on: the final card of one of its judgments.
export interface JudgmentChainContext {
  owner: GeneralOwner;
  seatId: string;
  judged: CardInstance;
  data?: Record<string, unknown>;
}

// A skill reading its own judgment (Unyielding, Iron Cavalry, River Goddess).
export interface SkillJudgedContext {
  owner: GeneralOwner;
  // The seat being judged, and the card it got.
  seatId: string;
  judged: CardInstance;
  data?: Record<string, unknown>;
  // As JudgedContext.done.
  done: Effect;
}

export interface DelayedToolContext {
  tool: UsedCard;
  // The seat whose judgment area the delayed Tool was judged in.
  ownerSeatId: string;
}

export type TriggerPoint = `before:${string}` | `after:${string}`;

// Who a gathered trigger acts for. `owner` is undefined only for a mode's own
// triggers. (The domain name is AbilityOwner.)
export type TriggerOwner = AbilityOwner;

// A use of a card on a seat, as a bot sees it before playing (read by bots only; the engine never does).
export interface CardUse {
  card: UsedCard;
  userSeatId: string;
  targetSeatId: string;
}

export interface SkillTrigger {
  point: TriggerPoint;
  // A trigger that resolves behind the others for the same point:
  // - A mode's: after the Generals' skills instead of before them (the Identity kill reward and penalty, so that Bottomless
  //   Tears acts first).
  // - A General skill's: after every other General's skill (as a Play Phase begins, its owner may yet skip it).
  afterSkills?: true;
  // A skill's or a worn card's trigger that resolves ahead of every other skill and worn card for the same point, behind the
  // mode's triggers only (Dragon Phoenix).
  beforeSkills?: true;
  // `registry` lets content read worn cards' abilities (e.g. Black Pommel).
  condition(state: GameState, subject: unknown, owner?: TriggerOwner, registry?: ContentRegistry): boolean;
  effect(state: GameState, subject: unknown, owner?: TriggerOwner, registry?: ContentRegistry): unknown[];
  // Whether this trigger, owned by `ownerSeatId`, makes `use` have no effect (read by bots only).
  stops?(state: GameState, use: CardUse, ownerSeatId: string, registry: ContentRegistry): boolean;
  // What this trigger makes `use` cost its user besides the card (read by bots only).
  extraCost?(state: GameState, use: CardUse, ownerSeatId: string, registry: ContentRegistry): { basicCards: number } | null;
}

// Rule changes a worn card gives its wearer. Content's queries read them; the
// engine never does.
export interface AbilityModifiers {
  // Sha plays allowed per turn: the highest wins; Infinity = no limit (Crossbow).
  shaLimit?: number;
  // The owner may raise or lower the number of its Compete card by this much for that Compete (Eagle's Flight: 3). Read by
  // the shared Compete, hidden Generals included, which asks the skill and hands its `pick` step the rest.
  competeShift?: number;
  // Extra Sha plays per turn, added after the highest shaLimit is taken; several sum.
  extraShaPlays?: number;
  // More targets, by card id, for the wearer's play of that card when it is its last hand card (Sky Scorcher: { sha: 2 }).
  extraTargetsWhenLastCard?: Record<string, number>;
  // More targets, by card id, for the owner's play of that card while it has no weapon equipped (Hulao Gate's Lu Bu: { sha: 2 }); each must be in range.
  extraTargetsWhenUnarmed?: Record<string, number>;
  // More targets for the owner's Sha, each one near the owner (Close Combat: 1). See `targetPick` in the Sha card.
  extraShaTargets?: number;
  // More targets for the owner's Fire Attack, converted or printed (Fierce Fire: 1); read by the Fire Attack card's own target rule.
  extraFireShaTargets?: number;
  // The wearer's Sha ignores the target's armour (Black Pommel).
  ignoresArmor?: boolean;
  // The same while the game says so (Roar strengthened by a Lord's banner).
  ignoresArmorWhen?(state: GameState, seatId: string, registry: ContentRegistry): boolean;
  // Card ids that can't target the wearer (Wood Armor: Barbarians, Hail of Arrows).
  untargetableBy?: string[];
  // Card ids the owner can't use as themselves (Forbid Drink: Wine), read by those cards' own play and answer checks.
  cannotUseAsSelf?: string[];
  // A card this seat may use only as the named card while a condition holds (Determination: at 1 HP a Shan is only a Sha).
  cardOnlyAs?: (state: GameState, seatId: string, card: CardInstance) => string | undefined;
  // Added to the owner's distance to every other seat (Horsemanship: -1); never below 1.
  distanceToOthers?: number;
  // Cards of a suit that can't be used as themselves, only as the named card (War God: hearts are Sha). A card that already plays as it is left alone.
  suitsOnlyAs?: Partial<Record<CardInstance['suit'], string>>;
  // Added to every other seat's distance to the owner, from the seat's view (Flying Shadow: +1, as a defensive horse).
  distanceToMe?: number;
  // The bonus this ability's owner gives to `seatId`'s attack range (Six Swords of Wu: +1 to the owner's Kingdom).
  attackRangeBonusTo?(state: GameState, ownerSeatId: string, seatId: string, registry: ContentRegistry): number;
  // Whether this ability puts `targetSeatId` within `attackerSeatId`'s attack range whatever the distance (Imperial Command).
  putsInRange?(state: GameState, ownerSeatId: string, attackerSeatId: string, targetSeatId: string, registry: ContentRegistry): boolean;
  // Added to the distance from one seat to another, whoever they are (a formation's +1 for those outside it).
  distanceTo?(state: GameState, ownerSeatId: string, fromSeatId: string, toSeatId: string): number;
  // The owner's Tools ignore distance (Wondrous Talent: Steal, Starvation).
  toolsIgnoreDistance?: boolean;
  // Card ids that can't target the owner while its hand is empty (Empty City: Sha, Duel).
  untargetableWithEmptyHandBy?: string[];
  // The owner's Sha needs two Shan, and in a Duel with it the other seat plays two Sha each time (Matchless).
  doubleAnswers?: boolean;
  // Matchless while the game says so (Unprecedented: for the rest of a turn), read with `doubleAnswers`.
  doubleAnswersWhen?(state: GameState, seatId: string): boolean;
  // Added to the owner's distance to every other seat, from the state (Farms:
  // -1 each). Added with `distanceToOthers`; the distance never goes below 1.
  distanceToOthersFrom?(state: GameState, seatId: string): number;
  // Added to the owner's hand limit, from the state (Bloodline: +2 for each other living seat).
  handLimitBonus?(state: GameState, seatId: string): number;
  // How the owner's own cards' suits count (Beauty: { spade: 'heart' }): its
  // hand, worn and judgment cards wherever a rule reads a suit.
  suitAs?: Partial<Record<CardInstance['suit'], CardInstance['suit']>>;
  // Extra reach for using the named cards (Blockade: { starvation: 1 }).
  rangeBonusFor?: Record<string, number>;
  // Black Tools can't target the owner (Curtain).
  untargetableByBlackTools?: boolean;
  // In the turn owner's turn, only the owner and the dying seat may use Peach (Complete Kill).
  peachOnlyOwnerAndDying?: boolean;
  // The same while the game says so (a Complete Kill paid for by the turn).
  peachOnlyOwnerAndDyingWhen?(state: GameState, seatId: string): boolean;
  // The owner's Sha needs two Shan against a female, and a female's Sha at the owner needs two (Garden of Lust).
  doubleAnswersWithFemale?: boolean;
  // Whether `attackerSeatId`'s Sha at `targetSeatId` needs two Shan, whoever they are (the besiegers of a siege). A Duel is unchanged.
  doubleShanFor?(state: GameState, ownerSeatId: string, attackerSeatId: string, targetSeatId: string): boolean;
  // Whether `seatId`, the owner, cannot become chained now (Iron Armor). One chained already stays so.
  refusesChain?(state: GameState, seatId: string, registry: ContentRegistry): boolean;
  // While the owner shows a Kingdom, it is the only big one (Jade Seal).
  onlyBigKingdom?: true;
  // Players showing the owner's Kingdom, the owner included, use the stronger version of the skills that have one
  // (SkillDefinition.strongerVersion).
  strengthensKingdom?: true;
  // The targets of a Sha its wearer uses cannot reveal Generals until that Sha has resolved (Green Dragon Blade).
  shaBlocksReveals?: true;
  // A Sha its wearer uses may take any number of targets whose Kingdoms all differ, and a target that dodges it ends it
  // for those it has not reached (the pack's Sky Scorcher).
  shaDistinctKingdoms?: true;
  // The skill looks at the top of the draw pile as its owner's turn starts, more cards the more players live (Star
  // Gazing). Of a seat's several, only one acts.
  turnStartLook?: true;
  // The turn-start look of the owner's other General always takes the most cards it can (Inherited Will).
  fullTurnStartLook?: true;
}

// Using cards as another card (Serpent Spear: 2 hand cards as a Sha; Fighting
// Saint: a red card as a Sha).
export interface Conversion {
  // Unique among its owner's conversions.
  id: string;
  // The card the picked cards count as.
  as: string;
  // How many cards it takes. 0: no card is used; the owner pays `cost` instead (Wine Poems) and the card made has no
  // physical card. Or a count read from the game when the conversion is used (Soul of the Dragon: the seat's HP).
  cards: 0 | 1 | 2 | ((state: GameState, seatId: string) => number);
  // Whether the owner can pay `cost` now (a conversion of no cards only; absent: always).
  payable?(state: GameState, seatId: string, registry?: ContentRegistry): boolean;
  // What paying costs, resolved ahead of the card made (a conversion of no cards only).
  cost?(state: GameState, seatId: string, owner: AbilityOwner): Effect[];
  // Where they come from: the hand (default), or the hand and worn equipment.
  // or only from the seat's stash pile.
  from?: 'hand' | 'hand-and-equipment' | 'stash';
  // Which cards may be used; absent = any. `seatId` holds the card (a suit
  // modifier of that seat may apply).
  accepts?(card: CardInstance, state: GameState, seatId: string, registry: ContentRegistry): boolean;
  // 'play': proactively in your Play Phase; 'respond': to answer a window.
  when: 'play' | 'respond' | 'both';
  // Only while it is not its owner's turn (First Aid).
  outsideOwnTurnOnly?: boolean;
  // The picked card isn't used at once: the owning skill's step 'deferred'
  // decides (Bewilder's doubt round). Only a General's skill may defer.
  deferred?: true;
  // Its cards must share a suit (Random Strike).
  sameSuit?: true;
  // The Sha it makes has no attack-range limit (War God). The one-Sha-per-turn limit still applies.
  ignoresRange?: true;
}

// What a card does while worn.
export interface Abilities {
  triggers?: SkillTrigger[];
  modifiers?: AbilityModifiers;
  conversions?: Conversion[];
}

export interface UnequipContext {
  // The former wearer, and the card that left its equipment.
  seatId: string;
  cardInstanceId: string;
}

// Who is using an active skill: its owner's seat, and the skill.
export interface ActiveContext {
  seatId: string;
  owner: GeneralOwner;
}

// A skill used on purpose in its owner's Play Phase (Kindness, Reconsider).
export interface ActiveSkill {
  // A Lord skill that other seats use, in their own Play Phase (Amber Sky, Takeover): the Lord's seat is
  // the owner, the user is `ctx.seatId`. The Lord himself is never offered it, and each user counts its uses apart.
  forOthers?: true;
  // Uses allowed per turn; absent = any number.
  usesPerTurn?: number;
  canUse(state: GameState, ctx: ActiveContext, registry: ContentRegistry): boolean;
  // The effects that open its decisions. If the first is a selection with
  // onCancel, Cancel undoes the use: it counts only once the picks are confirmed,
  // and that selection must be the only effect (what follows goes in its
  // continuation).
  start(state: GameState, ctx: ActiveContext, registry: ContentRegistry): unknown[];
}

// A worn card its wearer uses on purpose in its own Play Phase.
export interface WornActive {
  usesPerPlayPhase: number;
  canUse(state: GameState, ctx: { seatId: string; owner: EquipmentOwner }, registry: ContentRegistry): boolean;
  // As ActiveSkill.start: a cancellable first selection must be its only effect.
  start(state: GameState, ctx: { seatId: string; owner: EquipmentOwner }, registry: ContentRegistry): unknown[];
}

// A General's skill: abilities like a worn card's, owned by the General's seat.
export interface SkillDefinition extends Abilities {
  id: string;
  // Applies without asking. Off while its General is hidden (see skillsInPlay).
  compulsory?: boolean;
  slotOnly?: 'main' | 'deputy'; // In the other slot the skill does not exist.
  halfHpCost?: true; // Only beside slotOnly. In its slot, its General counts half an HP less.
  // The skill has a stronger version, which it uses while a `strengthensKingdom` ability reaches its owner. The skill reads
  // that itself; the mark tells the board which skills to show as strengthened.
  strongerVersion?: true;
  // A skill that works through where players sit: a row of one Kingdom, or a siege. In play only while its General is
  // face up and at least 4 players are alive (FORMATION_MIN_LIVING); it never asks to reveal.
  formation?: 'row' | 'siege';
  // A Lord General's own Lord skill (Kingdom Wars): a tag to show, with no effect on play. `lord` below is Identity's.
  lordSkill?: true;
  // A Lord skill: never in play, since Guozhan has no Lord.
  lord?: boolean;
  // Fires once, compulsorily, when its condition holds at its owner's turn
  // start (content marks it awakened). Never borrowed (Incarnation).
  awakening?: true;
  // Usable once per game. Never borrowed (Incarnation).
  limited?: true;
  // The seat mark (Seat.marks) that records its one use, for a skill that keeps it there: what shows the skill as used.
  usedMark?: string;
  // Its triggers are also gathered for its own seat's elimination, though an
  // eliminated seat has no skills in play (Heartbroken).
  afterDeath?: true;
  // Its triggers on after:GeneralRemovedEvent are also gathered for its own General's removal, though the Soldier in its
  // place has no skills. They must lead to direct effects: a step of the skill would be dropped (applySkillStep).
  afterRemoval?: true;
  // While revealed, in its owner's turn: no other seat may reveal a General by
  // choice or by an ask (revealBlockedFor). A death's reveal still happens.
  blocksOtherReveals?: true;
  // Used as its owner's Play Phase begins, it skips that phase, though the phase is already entered (Godspeed): a skill
  // that acts as a Play Phase ends then gets nothing. Read by content only.
  skipsPlayPhase?: true;
  // Spare Generals dealt to its owner's seat when Generals are chosen.
  spareGenerals?: number;
  // While the skill is in play on a face-up General, a card of this definition that leaves its owner's hand and equipment,
  // whatever moves it, is shown and goes to the bottom of the draw pile instead (CardMovedEvent.insteadOf). A later move
  // that still names the card where it was heading does nothing; an effect that takes a card out of the draw pile by its
  // id must say so (MoveCardEffect.onlyFrom).
  lostCard?: { definitionId: string; to: 'drawPileBottom' };
  // Where the seat keeps the cards this skill stores: they are discarded when its General is removed.
  keepsCards?: 'stash' | 'pile';
  active?: ActiveSkill;
  // Reads a judgment this skill asked for (JudgmentReader 'skill').
  onJudged?(state: GameState, ctx: SkillJudgedContext, registry: ContentRegistry): unknown[];
  // Marks a reader whose judgments chain (Goddess Luo): its judgment view lives on from one judgment to the next. The
  // return value says whether this final card goes on, in which case nobody closes the judgment and the reader asks next.
  chainsJudgment?(state: GameState, ctx: JudgmentChainContext, registry: ContentRegistry): boolean;
  // One step of this skill's own resolution (SkillStepEffect), for skills that
  // decide in several moves (Raid, Kindness, Sow Revolt). Its effects go to the
  // front of the queue.
  onStep?(state: GameState, step: Extract<Effect, { kind: 'SkillStepEffect' }>, registry: ContentRegistry): unknown[];
}

export interface GeneralDefinition {
  id: string;
  kingdom: Kingdom;
  maxHp: number;
  // From the data; read through content's seatGender (Gender Swords).
  gender?: 'male' | 'female';
  // The add-on content pack this General belongs to (from its data). Absent: a base General, always in the pool.
  pack?: string;
  // A Lord General: the id of the General it may replace as that General is revealed (canBecomeLord). It is never dealt.
  lordOf?: string;
  // Stands in for a removed General. Never dealt, listed or offered.
  soldier?: true;
  skills: SkillDefinition[];
}

export interface ContentRegistry {
  cards: Map<string, CardDefinition>;
  generals: Map<string, GeneralDefinition>;
  // Skills printed on no General (a mode's own, or one another skill gives); findSkill falls back to them.
  skills?: Map<string, SkillDefinition>;
  // The rule for giving away cards with an alliance mark; without it, marks do nothing.
  allianceGift?: AllianceGiftRule;
}

// A seat that may receive marked cards; `draws`: the giver then draws one card for each card given.
export interface AllianceReceiver {
  seatId: string;
  draws: boolean;
}

export interface AllianceGiftRule {
  maxCards: number;
  usesPerPlayPhase: number;
  // The seats `seatId` may give to now, read from what everyone can see.
  receivers(state: GameState, seatId: string, registry: ContentRegistry): AllianceReceiver[];
}

// What an offered gift may be filled with: 1 to `max` of `cardIds`, to one of `receivers`.
export interface AllianceGiftPick {
  cardIds: string[];
  max: number;
  receivers: AllianceReceiver[];
}

export interface GameModeDefinition {
  id: string;
  setup(seatIds: string[], registry: ContentRegistry, rng: RngState, rules?: GameRules): { state: GameState; rng: RngState };
  checkWinCondition(state: GameState): GameResult | null;
  // Decides a seat's allegiance the moment one of its Generals is first shown (a death reveal too), in
  // the same step as the reveal, seat by seat so each decision sees the earlier ones. A mode without it
  // leaves every seat undecided. SetAllegianceEffect may change it later.
  decideAllegiance?(state: GameState, seat: Seat): 'kingdom' | 'ambitionist';
  triggers: SkillTrigger[];
  // Called where the engine would eliminate a seat that died: one not saved from dying, or one whose max HP reached 0.
  // Effects returned replace the elimination: the seat is not eliminated, nothing is revealed, and the effects run
  // after the death-time triggers (after:SeatDiedEvent). They must take the seat out of play (RetreatSeatEffect).
  // `null` eliminates the seat as usual. Only a mode with this hook logs SeatDiedEvent, so other modes' logs are unchanged.
  // Direct eliminations (EliminateSeatEffect) never call it.
  onUnsavedDeath?(state: GameState, seatId: string): Effect[] | null;
  // Largest table this mode can seat with the given content, if it is limited.
  // `rules` carries the game's add-on packs, which change the pool the limit is computed from.
  maxSeats?(registry: ContentRegistry, rules?: GameRules): number;
}

export type ModeRegistry = Map<string, GameModeDefinition>;
