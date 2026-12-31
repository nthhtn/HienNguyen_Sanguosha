import { AbilityOwner, ClockHint, GeneralOwner, GameEvent, GameState, Kingdom, ToolCancellation, Damage, Judgment, JudgmentReader, PendingArrangement, PendingChoice, PendingResponse, PendingSelection, Seat, Target, Turn, UsedCard, WuxieSubject } from '../domain/types';
import { queueFront } from './queue';
import { toolKeyOf } from '../domain/usedCard';
import { nextInt } from '../rng/rng';
import { drawTop, moveCard, recordCountsAs, requireZoneOfKind } from '../cards/zones';
import { EngineEvent } from './events';
import type { TriggerPoint } from '../registry/types';
import { isFaceUpZoneKind } from '../domain/redact';
import { canBeRemoved, generalSlots } from '../domain/seatGenerals';
import { lostSkill, skillTokenPayment } from '../skills/generalSkills';
import { ownSkillChoice } from '../rules/activeSeat';
import { isAway } from '../domain/away';
import { isInPlay } from '../domain/inPlay';
import { usableHandCards } from '../rules/usableCards';

export type Effect =
  | { kind: 'DrawCardsEffect'; seatId: string; count: number }
  // `acted`: abilities that had their say on it (Fantasy).
  | { kind: 'DamageEffect'; damage: Damage; acted?: string[] }
  | { kind: 'OpenResponseEffect'; pendingResponse: PendingResponse }
  // Asks `arrangement.seatId` to arrange cards; the queue waits.
  | { kind: 'OpenArrangementEffect'; arrangement: PendingArrangement }
  // Lowers HP without damage (see HpLostEvent). The mode starts the dying round.
  | { kind: 'LoseHpEffect'; seatId: string; amount: number; abilityId?: string }
  // The Draw Phase's draw: `count` cards. Skills rewrite the count or replace
  // the draw with before-triggers. `acted`: the skills that had their say (an
  // ask's Don't sends it back through its before-triggers).
  | { kind: 'DrawPhaseEffect'; seatId: string; count: number; acted?: string[] }
  // Adds `by` to a counter: this turn's ability uses (scope 'turn'), this Play
  // Phase's worn card uses (scope 'phase'), or a seat's game-long marks (scope
  // 'seat', with `seatId`). Logs nothing.
  | { kind: 'IncrementEffect'; scope: 'turn' | 'phase' | 'seat'; key: string; by: number; seatId?: string }
  // `forAbilityId`: revealed to use that skill (the history names it).
  // `lord`: the Lord General that replaces it as it is revealed, and what that adds to the seat's max HP and HP.
  | { kind: 'RevealGeneralEffect'; seatId: string; slot: 'main' | 'deputy'; forAbilityId?: string; lord?: { generalId: string; hpChange: number } }
  // Turns a revealed General face down again (no-op when it already is, or for a Lord or a Soldier).
  | { kind: 'HideGeneralEffect'; seatId: string; slot: 'main' | 'deputy' }
  // Removes a face-up General: the Soldier `soldierId` takes its place (GeneralInstance.removed). HP, Kingdom, allegiance and
  // gained skills stay. No-op for a Lord, a Soldier, an empty place or a seat out of play. Content reveals a face-down General first.
  | { kind: 'RemoveGeneralEffect'; seatId: string; slot: 'main' | 'deputy'; soldierId: string; abilityId?: string }
  // Changes the allegiance of a seat in play that has one already. Logs only a change.
  | { kind: 'SetAllegianceEffect'; seatId: string; allegiance: 'kingdom' | 'ambitionist' }
  // `source`: the seat that heals, when it is another seat (Fa Zheng's Grudge reads it). Never logged.
  | { kind: 'HealEffect'; target: Target; amount: number; source?: string }
  // `onlyFrom`: move it only if it is still in that zone (a judged card a
  // reader already moved on).
  // `countsAs`: the card counts as that card where it lands (a Tool placed
  // through a conversion).
  // `toTop`: the card goes on top of the destination (the Draw Pile's next card), not under it.
  // `discard`: the card is being discarded (as a cost, in the Discard Phase, or by a Tool), not used: a skill may redirect it
  // (Release Into Abyss).
  | { kind: 'MoveCardEffect'; cardInstanceId: string; toZoneId: string; onlyFrom?: string; countsAs?: string; toTop?: true; discard?: true }
  | { kind: 'EliminateSeatEffect'; seatId: string }
  // Takes a seat in play out of play for a while, not out of the game (Seat.retreat): every card it holds is
  // discarded, its chain and face-down clear, and `turns` of its turns are skipped before it regroups. Everything
  // else on the seat stays (marks, gained skills, awakening, silence, forms; a spent Limited skill stays spent).
  // It is not eliminated: no reveal, no role made public. Logs SeatRetreatedEvent.
  | { kind: 'RetreatSeatEffect'; seatId: string; turns: number }
  // Puts a seat in play away from the table until the end of the turn (Turn.away). Logs SeatAwayEvent; nothing if it already is.
  | { kind: 'SetAwayEffect'; seatId: string }
  // `seatIds` may not reveal a General until UnblockRevealsEffect with the same `key` (Turn.revealBlocks). A second block
  // under one key adds to its seats. Neither logs anything.
  | { kind: 'BlockRevealsEffect'; key: string; seatIds: string[] }
  | { kind: 'UnblockRevealsEffect'; key: string }
  // Brings a retreating seat back into play: HP to its max HP, the Retreat cleared, then it draws `draw` cards.
  | { kind: 'RegroupSeatEffect'; seatId: string; draw: number }
  | { kind: 'ReduceMaxHpEffect'; seatId: string; amount: number }
  // Raises the seat's max HP and its HP by `amount` (Identity's Lord bonus). Logs nothing.
  | { kind: 'GrantMaxHpEffect'; seatId: string; amount: number }
  // Makes the seat's role public and logs it (the Lord's, when the game starts). A seat with no role, or out, is left alone.
  | { kind: 'RevealRoleEffect'; seatId: string }
  // The seat gains a skill for the rest of the game, held by the General in `slot`.
  // `payToken`: each use of it costs 1 of that seat mark, and it can't be used without one.
  | { kind: 'GainSkillEffect'; seatId: string; slot: 'main' | 'deputy'; skillId: string; payToken?: string }
  // The General in `slot` loses one skill it holds, printed, gained or chosen, for the rest of the game: gaining it again
  // there does nothing (Seat.lostSkills). Content names only a skill it holds.
  | { kind: 'LoseSkillEffect'; seatId: string; slot: 'main' | 'deputy'; skillId: string }
  // As GainSkillEffect, but only until the end of the current turn.
  | { kind: 'GrantTurnSkillEffect'; seatId: string; slot: 'main' | 'deputy'; skillId: string }
  // The seat loses every skill for the rest of the game.
  // No `slot`: the whole seat (Heartbroken). A `slot`: only that General's skills (Kingdom Wars Sorrow).
  | { kind: 'SilenceSeatEffect'; seatId: string; slot?: 'main' | 'deputy' }
  // Deals up to `count` spare Generals from the pool to the seat; the General in `slot` holds them. Logs nothing.
  | { kind: 'DealSpareGeneralsEffect'; seatId: string; slot: 'main' | 'deputy'; count: number }
  // The seat chooses `skillId` of its spare General `generalId`, which turns face up.
  | { kind: 'ChooseFormSkillEffect'; seatId: string; generalId: string; skillId: string }
  // Queues an extra turn for `seatId`; the normal order resumes after `resumeAfterSeatId`. `cardId`: the card that
  // gave it, for the history (a skill logs its own use instead).
  | { kind: 'GrantExtraTurnEffect'; seatId: string; resumeAfterSeatId: string; cardId?: string }
  // Ends the turn in progress once nothing is left to resolve (Turn.cutShort), then `extraSeatId` takes an extra turn,
  // and the normal order resumes after the seat whose normal turn was cut short. Logs ExtraTurnGrantedEvent.
  // A random card of `ownerSeatId`'s hand is shown and becomes one `seatId` may use this turn (Turn.borrowed).
  | { kind: 'BorrowCardEffect'; seatId: string; ownerSeatId: string; abilityId: string }
  | { kind: 'CutShortTurnEffect'; extraSeatId: string; playPhaseOnly?: true }
  // Marks the end of a played Tool's queue items; it does nothing itself. A
  // before-trigger on it is "after the Tool has finished resolving".
  | { kind: 'ToolResolvedEffect'; seatId: string; tool: UsedCard }
  // The dying round for `seatId`: ask the seats in `order` (turn order from the
  // turn owner) one at a time. Any seat may save it with `rescueCardIds.any`
  // (Peach); only the dying seat itself may also use `rescueCardIds.self`
  // (Wine). Content says which. See the Peach and dying spec.
  // `acted`: abilities that had their say on entering (Refusing Death);
  // `pointsBelowOne`: how many points of HP the drop took below 1, set by the mode on entering.
  | { kind: 'DyingEffect'; seatId: string; order: string[]; rescueCardIds: { any: string[]; self: string[] }; entering?: boolean; acted?: string[]; pointsBelowOne?: number; killerSeatId?: string }
  // The Tool lifecycle (see the Tools spec). One per target: a Wuxie check,
  // then the Tool's own rule (CardDefinition.onTarget). Content supplies the
  // counter card ids, so the engine names no card.
  | { kind: 'ToolOnTargetEffect'; tool: UsedCard; userSeatId: string; target: Target; extra?: Target[]; counterCardIds: string[] }
  | { kind: 'ToolRuleEffect'; tool: UsedCard; userSeatId: string; target: Target; extra?: Target[] }
  // Asks, in `order`, the next living seat holding a counter card; none left = no cancel.
  | { kind: 'WuxieCheckEffect'; subject: WuxieSubject; order: string[]; counterCardIds: string[] }
  // Removes the next queued item: a counter card's way of cancelling what it guards.
  | { kind: 'SkipNextEffect' }
  // Removes the first queued item equal to `effect`, wherever it waits; nothing when there is none. A skill's way of cancelling what
  // a card already used was still going to do.
  | { kind: 'DropQueuedEffect'; effect: Effect }
  // Wuxie Kingdom: `tool` is cancelled for every later target whose Kingdom is
  // `kingdom` (read live as each comes). `targetSeatId` is the target it was
  // played about, whose own cancel goes through the usual counter check.
  | { kind: 'CancelToolForKingdomEffect'; tool: UsedCard; kingdom: Exclude<Kingdom, 'hidden'>; targetSeatId: string }
  // Asks `choice.seatId` to pick one option; the queue waits for the pick.
  | { kind: 'OpenChoiceEffect'; choice: PendingChoice }
  // Moves a random card (seeded) of `fromZoneId` to `toZoneId`: a pick from a
  // hand the chooser can't see. Nothing happens when the zone is empty.
  | { kind: 'MoveRandomCardEffect'; fromZoneId: string; toZoneId: string }
  // Turns `count` cards from the draw pile face up into the processing zone
  // (Harvest), shuffling the discard pile in first when the draw pile is short
  // (all but `keepInDiscard`: the Tool being resolved never turns itself up).
  | { kind: 'RevealToProcessingEffect'; count: number; keepInDiscard?: string[] }
  // Moves every card in `zoneId` to the discard pile, in order.
  | { kind: 'DiscardZoneEffect'; zoneId: string; acted?: string[] }
  // Sets a flag of the current turn (e.g. skipFlagOf('Play')), or clears it
  // with `value: false`. Flags end with the turn.
  | { kind: 'SetTurnFlagEffect'; flag: string; value?: boolean }
  // While the REWRITE_TARGETS_FLAG turn flag is set, the turn owner's next card with chosen targets does not resolve
  // when it is played: this effect, queued after the card's own triggers, does. A trigger may call SetCardTargetsEffect first
  // to change the targets it resolves at (Persuade).
  | { kind: 'PlayCardEffectsEffect'; seatId: string; card: UsedCard; targets: Target[]; free?: boolean }
  | { kind: 'SetCardTargetsEffect'; targets: Target[] }
  // Same window: the card resolves from `seatId` instead, as its new user (Ruin with Slander).
  | { kind: 'SetCardUserEffect'; seatId: string }
  // Ends the current turn at once (Nerves of Steel): the dying rounds already queued behind it are finished first, then everything
  // else still queued is dropped, the cards in processing go to the Discard Pile, and the next turn begins; no later phase of
  // this turn runs, not even Discard or End. `settled` marks the second look, after those rounds.
  | { kind: 'EndTurnEffect'; settled?: true }
  // Judgment, step 1: turn the top card up for `seatId`, for `reader` (which
  // receives `data`). Nothing left to judge with: `otherwise` goes ahead.
  | { kind: 'JudgeEffect'; seatId: string; reader: JudgmentReader; data?: Record<string, unknown>; otherwise?: Effect[] }
  // Step 2: the card is shown. Skills that change judgments hook in here with
  // before-triggers (`acted`: those that had their say; `changedBy`: the seat
  // that replaced the card last).
  | { kind: 'JudgmentShownEffect'; judgment: Judgment; acted?: string[]; changedBy?: string }
  // The chain of a skill's judgments is over (a stop, or no card left): the view now waits for its acknowledgement.
  | { kind: 'JudgmentChainEndedEffect' }
  // Step 3: the reader reads the final card.
  | { kind: 'JudgmentResolveEffect'; judgment: Judgment }
  // Step 4: the card goes to the discard pile, unless something took it
  // (a before-trigger here may take it first; `acted` as above).
  | { kind: 'JudgmentDoneEffect'; judgment: Judgment; acted?: string[] }
  // Replaces the judgment's card with a hand card: the old one is discarded,
  // and the judgment is shown again.
  // `oldTo`: where the replaced card goes; default the discard pile.
  | { kind: 'ReplaceJudgmentEffect'; judgment: Judgment; withCardInstanceId: string; owner: AbilityOwner; abilityId: string; oldTo?: string }
  // A delayed Tool's turn in the Judgment phase is over (CardDefinition.onCleanup).
  | { kind: 'DelayedCleanupEffect'; tool: UsedCard; ownerSeatId: string }
  // One step of a card's resolution (a Sha's steps; see the Sha-Equipment
  // spec). The card's onStep says what it leads to; abilities hook in with
  // before:CardStepEffect triggers.
  | { kind: 'CardStepEffect'; step: string; card: UsedCard; userSeatId: string; target: Target; data?: Record<string, unknown> }
  // Asks `owner`'s seat whether to use an optional ability: Use queues
  // `effects`, Don't queues `otherwise`.
  // `judgmentChange`: a skill that may change a judgment's card is asking (counts a round of the judgment).
  // `cardId`: the card the ask is about.
  | { kind: 'AskUseEffect'; owner: AbilityOwner; abilityId: string; effects: Effect[]; otherwise?: Effect[]; targetSeatId?: string; cardId?: string; judgmentChange?: true; clock?: ClockHint }
  // Logs that an ability applied, for the Action History.
  // `cardId`: the card it was about (Bewilder's claim).
  | { kind: 'AbilityUsedEffect'; owner: AbilityOwner; abilityId: string; outcome: string; targetSeatId?: string; cardId?: string }
  // Asks `selection.seatId` to pick cards or seats; the queue waits.
  | { kind: 'OpenSelectionEffect'; selection: PendingSelection }
  // One step of a General's skill (SkillDefinition.onStep).
  | { kind: 'SkillStepEffect'; owner: GeneralOwner; step: string; data?: Record<string, unknown> }
  // `owner`'s triggers at `point` for `subject`, gathered now and queued: a
  // skill gained while that event's after-triggers resolve still takes part
  // (Incarnation's Form chosen at Start). Logs nothing.
  | { kind: 'FireSkillTriggersEffect'; owner: GeneralOwner; point: TriggerPoint; subject: GameEvent }
  // Closes the Start window and enters Start (queued behind the reveals the window confirmed).
  | { kind: 'EnterStartPhaseEffect' }
  // `effect` resolved again with the hidden compulsory skills among its first `declined` before-triggers
  // (gather order) not asking to be revealed: the owner declined them, so asking again would never end.
  // A count, not skill ids: the effect sits in a pending choice other seats can see.
  | { kind: 'UnaskedEffect'; effect: Effect; declined: number }
  // `seatId` uses `card` at `targets`, as a play outside any limit: a card a
  // skill makes a seat use (Sow Discord's Duel). Not counted toward limits.
  // `counted`: a play toward per-turn limits, spending Wine; `answering`: the
  // card answers that window.
  | { kind: 'UseCardEffect'; seatId: string; card: UsedCard; targets: Target[]; counted?: boolean; answering?: PendingResponse }
  // Turns a seat face down (Entrench): its next turn is passed as it turns up.
  | { kind: 'TurnFaceDownEffect'; seatId: string }
  | { kind: 'TurnFaceUpEffect'; seatId: string }
  // Shows a card to everyone (Sow Revolt's taken card): logs its face.
  | { kind: 'ShowCardEffect'; seatId: string; cardInstanceId: string; abilityId?: string }
  // Chains or unchains a living seat; logs only a change.
  | { kind: 'SetChainedEffect'; seatId: string; chained: boolean }
  // Sets max HP and HP at once, silently (no HP, Recover or max-HP events), and clears chain and face-down: a mode's reset (Hulao Gate's flip).
  | { kind: 'ResetHpEffect'; seatId: string; maxHp: number; hp: number }
  // A seat turns into a new form (Hulao Gate's flip): ResetHpEffect, then a public SeatTransformedEvent so the board shows
  // the new form at its own beat. Still no HP, Recover or max-HP events: no trigger listens to SeatTransformedEvent.
  | { kind: 'TransformSeatEffect'; seatId: string; maxHp: number; hp: number }
  // A chain's wave after `damage` fully resolved: the next seat of `remaining`
  // still living and chained takes `damage` again, at its base amount, marked
  // `chained` so it starts no wave of its own; then the rest follow.
  | { kind: 'ChainPropagationEffect'; damage: Damage; remaining: string[] };

export interface ApplyResult {
  state: GameState;
  events: EngineEvent[];
}

export function applyEffect(state: GameState, effect: Effect): ApplyResult {
  switch (effect.kind) {
    case 'DrawCardsEffect': {
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
      // A retreating seat holds no cards.
      if (seat.retreat) return { state, events: [] };
      const drawPile = requireZoneOfKind(state.zones, 'drawPile');
      const { zones, drawn, rng, reshuffled } = drawTop(state.zones, drawPile.id, seat.hand.zoneId, effect.count, state.rng);
      const events: EngineEvent[] = [
        ...(reshuffled > 0 ? [{ kind: 'DiscardPileReshuffledEvent' as const, cardCount: reshuffled }] : []),
        { kind: 'CardsDrawnEvent', seatId: seat.id, cardInstanceIds: drawn.map((c) => c.instanceId) },
      ];
      return { state: { ...state, zones, rng, log: [...state.log, ...events] }, events };
    }
    case 'DamageEffect': {
      if (effect.damage.target.kind !== 'seat') {
        throw new Error('DamageEffect currently only supports seat targets');
      }
      const seatId = effect.damage.target.seatId;
      const seat = state.seats.find((s) => s.id === seatId);
      if (!seat) throw new Error(`Unknown seat: ${seatId}`);
      // A retreating seat can't be damaged.
      if (seat.retreat) return { state, events: [] };
      // Fire or thunder damage actually dealt to a chained seat unchains it.
      const unchains = !!seat.chained && effect.damage.nature !== 'normal' && effect.damage.amount > 0;
      const seats = state.seats.map((s) =>
        // HP may go below 0: a big hit needs more Peaches to recover from.
        s.id === seatId ? withoutChain({ ...s, combinedHp: s.combinedHp - effect.damage.amount }, unchains) : s
      );
      const events: EngineEvent[] = [
        { kind: 'DamageDealtEvent', damage: effect.damage },
        ...(unchains ? [{ kind: 'ChainToggledEvent' as const, seatId, chained: false }] : []),
      ];
      return { state: { ...state, seats, log: [...state.log, ...events] }, events };
    }
    case 'OpenResponseEffect':
      return { state: { ...state, pendingResponse: effect.pendingResponse }, events: [] };
    case 'RevealGeneralEffect': {
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
      const generals = seat.generals;
      if (!generals) throw new Error(`Seat ${effect.seatId} has not chosen its generals yet`);
      if (generals[effect.slot]?.revealed !== false) {
        return { state, events: [] };
      }
      const { lord } = effect;
      const shown = { ...generals[effect.slot], revealed: true, ...(lord ? { generalDefinitionId: lord.generalId, lord: true as const } : {}) };
      const hpChange = lord?.hpChange ?? 0;
      const seats = state.seats.map((s) =>
        s.id === effect.seatId
          ? { ...s, generals: { ...generals, [effect.slot]: shown }, maxCombinedHp: s.maxCombinedHp + hpChange, combinedHp: s.combinedHp + hpChange }
          : s
      );
      const event: EngineEvent = {
        kind: 'GeneralRevealedEvent',
        seatId: effect.seatId,
        slot: effect.slot,
        ...(effect.forAbilityId ? { forAbilityId: effect.forAbilityId } : {}),
        ...(lord ? { lord: true as const } : {}),
        ...(hpChange !== 0 ? { hpChange } : {}),
      };
      return { state: { ...state, seats, log: [...state.log, event] }, events: [event] };
    }
    case 'HideGeneralEffect': {
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
      const generals = seat.generals;
      if (!generals) throw new Error(`Seat ${effect.seatId} has not chosen its generals yet`);
      const general = generals[effect.slot];
      if (!general?.revealed || general.lord || general.removed) return { state, events: [] };
      const seats = state.seats.map((s) =>
        s.id === effect.seatId ? { ...s, generals: { ...generals, [effect.slot]: { ...generals[effect.slot], revealed: false } } } : s
      );
      const event: EngineEvent = { kind: 'GeneralHiddenEvent', seatId: effect.seatId, slot: effect.slot };
      return { state: { ...state, seats, log: [...state.log, event] }, events: [event] };
    }
    case 'RemoveGeneralEffect': {
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
      const general = seat.generals?.[effect.slot];
      if (!isInPlay(seat) || !seat.generals || !general || !canBeRemoved(general)) return { state, events: [] };
      if (!general.revealed) throw new Error('A face-down General is revealed before it is removed');
      const generalId = general.generalDefinitionId;
      const generals = { ...seat.generals, [effect.slot]: { generalDefinitionId: effect.soldierId, revealed: true, removed: generalId } };
      const event: EngineEvent = { kind: 'GeneralRemovedEvent', seatId: seat.id, slot: effect.slot, generalId, ...(effect.abilityId ? { abilityId: effect.abilityId } : {}) };
      return { state: { ...state, seats: state.seats.map((s) => (s.id === seat.id ? { ...s, generals } : s)), log: [...state.log, event] }, events: [event] };
    }
    case 'SetAllegianceEffect': {
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
      if (!isInPlay(seat) || !seat.allegiance || seat.allegiance === effect.allegiance) return { state, events: [] };
      const seats = state.seats.map((s) => (s.id === seat.id ? { ...s, allegiance: effect.allegiance } : s));
      const event: EngineEvent = { kind: 'AllegianceChangedEvent', seatId: seat.id, allegiance: effect.allegiance };
      return { state: { ...state, seats, log: [...state.log, event] }, events: [event] };
    }
    case 'HealEffect': {
      if (effect.target.kind !== 'seat') throw new Error('HealEffect currently only supports seat targets');
      const seat = state.seats.find((s) => s.id === effect.target.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.target.seatId}`);
      if (!isInPlay(seat)) return { state, events: [] };
      const combinedHp = Math.min(seat.maxCombinedHp, seat.combinedHp + effect.amount);
      // Only what was actually recovered is logged; at full HP, nothing.
      const recovered = combinedHp - seat.combinedHp;
      if (recovered <= 0) return { state, events: [] };
      const seats = state.seats.map((s) => (s.id === effect.target.seatId ? { ...s, combinedHp } : s));
      const event: EngineEvent = { kind: 'HealEvent', target: effect.target, amount: recovered };
      return { state: { ...state, seats, log: [...state.log, event] }, events: [event] };
    }
    case 'MoveCardEffect': {
      const origin = state.zones.find((z) => z.cards.some((c) => c.instanceId === effect.cardInstanceId));
      if (effect.onlyFrom && origin?.id !== effect.onlyFrom) return { state, events: [] };
      const placed = moveCard(state.zones, effect.cardInstanceId, effect.toZoneId);
      const card = placed.find((z) => z.id === effect.toZoneId)!.cards.at(-1)!;
      const moved = effect.toTop ? placed.map((z) => (z.id === effect.toZoneId ? { ...z, cards: [card, ...z.cards.slice(0, -1)] } : z)) : placed;
      const zones = recordCountsAs(moved, origin!.id, effect.toZoneId, card, effect.countsAs);
      const destination = zones.find((z) => z.id === effect.toZoneId)!;
      const event: EngineEvent = {
        kind: 'CardMovedEvent',
        cardInstanceId: effect.cardInstanceId,
        // moveCard has already thrown if the card was in no zone.
        fromZoneId: origin!.id,
        toZoneId: effect.toZoneId,
        ...(isFaceUpZoneKind(destination.kind) ? { card } : {}),
      };
      return { state: { ...state, zones, log: [...state.log, event] }, events: [event] };
    }
    case 'GainSkillEffect': {
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
      const held = seat.gainedSkills ?? [];
      if (lostSkill(seat, effect.slot, effect.skillId) || held.some((g) => g.slot === effect.slot && g.skillId === effect.skillId)) return { state, events: [] };
      const seats = state.seats.map((s) => (s.id === seat.id ? { ...s, gainedSkills: [...held, { slot: effect.slot, skillId: effect.skillId, ...(effect.payToken ? { payToken: effect.payToken } : {}) }] } : s));
      const event: EngineEvent = { kind: 'SkillGainedEvent', seatId: seat.id, slot: effect.slot, skillId: effect.skillId };
      return { state: { ...state, seats, log: [...state.log, event] }, events: [event] };
    }
    case 'LoseSkillEffect': {
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
      const { slot, skillId } = effect;
      if (lostSkill(seat, slot, skillId)) return { state, events: [] };
      const { gainedSkills = [], ...rest } = seat;
      const kept = gainedSkills.filter((g) => g.slot !== slot || g.skillId !== skillId);
      const without: Seat = { ...rest, ...(kept.length > 0 ? { gainedSkills: kept } : {}), lostSkills: [...(seat.lostSkills ?? []), { slot, skillId }] };
      const event: EngineEvent = { kind: 'SkillLostEvent', seatId: seat.id, slot, skillId };
      return { state: { ...state, seats: state.seats.map((s) => (s.id === seat.id ? without : s)), log: [...state.log, event] }, events: [event] };
    }
    case 'GrantTurnSkillEffect': {
      const held = state.turn.grantedSkills ?? [];
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
      if (lostSkill(seat, effect.slot, effect.skillId) || held.some((g) => g.seatId === effect.seatId && g.slot === effect.slot && g.skillId === effect.skillId)) return { state, events: [] };
      const turn = { ...state.turn, grantedSkills: [...held, { seatId: effect.seatId, slot: effect.slot, skillId: effect.skillId }] };
      const event: EngineEvent = { kind: 'SkillGainedEvent', seatId: effect.seatId, slot: effect.slot, skillId: effect.skillId };
      return { state: { ...state, turn, log: [...state.log, event] }, events: [event] };
    }
    case 'SilenceSeatEffect': {
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
      const { slot } = effect;
      if (seat.silenced || (slot && seat.silencedSlots?.includes(slot))) return { state, events: [] };
      const silence = (s: Seat): Seat => (slot ? { ...s, silencedSlots: [...(s.silencedSlots ?? []), slot] } : { ...s, silenced: true as const });
      const seats = state.seats.map((s) => (s.id === seat.id ? silence(s) : s));
      const event: EngineEvent = { kind: 'SeatSilencedEvent', seatId: seat.id, ...(slot ? { slot } : {}) };
      return { state: { ...state, seats, log: [...state.log, event] }, events: [event] };
    }
    case 'DealSpareGeneralsEffect': {
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
      const pool = state.spareGenerals ?? [];
      const taken = pool.slice(0, Math.max(0, effect.count));
      if (taken.length === 0) return { state, events: [] };
      const forms = { slot: effect.slot, held: [...(seat.forms?.held ?? []), ...taken], ...(seat.forms?.chosen ? { chosen: seat.forms.chosen } : {}) };
      const seats = state.seats.map((s) => (s.id === seat.id ? { ...s, forms } : s));
      // Nothing is logged: the log is public, and a seat dealt Forms would give its hidden General away.
      return { state: { ...state, seats, spareGenerals: pool.slice(taken.length) }, events: [] };
    }
    case 'ChooseFormSkillEffect': {
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat?.forms) throw new Error(`Seat ${effect.seatId} holds no spare Generals`);
      const forms = { ...seat.forms, chosen: { generalId: effect.generalId, skillId: effect.skillId } };
      const seats = state.seats.map((s) => (s.id === seat.id ? { ...s, forms } : s));
      const event: EngineEvent = { kind: 'FormChosenEvent', seatId: seat.id, generalId: effect.generalId, skillId: effect.skillId };
      return { state: { ...state, seats, log: [...state.log, event] }, events: [event] };
    }
    case 'GrantExtraTurnEffect': {
      const turn = { ...state.turn, extraTurnStack: [...state.turn.extraTurnStack, effect.seatId], resumeAfterSeatId: state.turn.resumeAfterSeatId ?? effect.resumeAfterSeatId };
      const event: EngineEvent = { kind: 'ExtraTurnGrantedEvent', seatId: effect.seatId, ...(effect.cardId ? { cardId: effect.cardId } : {}) };
      return { state: { ...state, turn, log: [...state.log, event] }, events: [event] };
    }
    case 'BorrowCardEffect': {
      const owner = state.seats.find((s) => s.id === effect.ownerSeatId);
      const taken = new Set((state.turn.borrowed ?? []).map((b) => b.cardInstanceId));
      const cards = (state.zones.find((z) => z.id === owner?.hand.zoneId)?.cards ?? []).filter((c) => !taken.has(c.instanceId));
      if (cards.length === 0) return { state, events: [] };
      const { value, rng } = nextInt(state.rng, cards.length);
      const cardInstanceId = cards[value].instanceId;
      const borrowed = [...(state.turn.borrowed ?? []), { seatId: effect.seatId, ownerSeatId: effect.ownerSeatId, cardInstanceId }];
      return applyEffect({ ...state, rng, turn: { ...state.turn, borrowed } }, { kind: 'ShowCardEffect', seatId: effect.ownerSeatId, cardInstanceId, abilityId: effect.abilityId });
    }
    case 'CutShortTurnEffect': {
      // The mark of an extra or regroup turn's normal turn is kept: an extra turn carries it, a normal turn is its own.
      const resumeAfterSeatId = state.turn.resumeAfterSeatId ?? state.turn.ownerSeatId;
      const turn: Turn = { ...state.turn, extraTurnStack: [...state.turn.extraTurnStack, effect.extraSeatId], resumeAfterSeatId, cutShort: true, ...(effect.playPhaseOnly ? { playOnlyNext: true as const } : {}) };
      const event: EngineEvent = { kind: 'ExtraTurnGrantedEvent', seatId: effect.extraSeatId };
      return { state: { ...state, turn, log: [...state.log, event] }, events: [event] };
    }
    case 'EliminateSeatEffect': {
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
      if (seat.eliminated) return { state, events: [] };
      const { seats, events: revealed } = eliminateIn(state.seats, seat.id);
      const events: EngineEvent[] = [...revealed, { kind: 'SeatEliminatedEvent', seatId: effect.seatId }];
      return { state: { ...state, seats, log: [...state.log, ...events] }, events };
    }
    case 'RetreatSeatEffect':
      return applyRetreat(state, effect);
    case 'RegroupSeatEffect': {
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
      if (seat.eliminated || !seat.retreat) return { state, events: [] };
      const { retreat: _over, ...back } = seat;
      const seats = state.seats.map((s) => (s.id === seat.id ? { ...back, combinedHp: seat.maxCombinedHp } : s));
      const event: EngineEvent = { kind: 'SeatRegroupedEvent', seatId: seat.id };
      const regrouped: GameState = { ...state, seats, log: [...state.log, event] };
      if (effect.draw <= 0) return { state: regrouped, events: [event] };
      const drawn = applyEffect(regrouped, { kind: 'DrawCardsEffect', seatId: seat.id, count: effect.draw });
      return { state: drawn.state, events: [event, ...drawn.events] };
    }
    case 'OpenChoiceEffect': {
      // A seat eliminated after the choice was queued can't answer it (nobody could act, and the game would stall),
      // so it never opens; the one exception is a choice the dead seat's own skill asks (an afterDeath skill).
      const chooser = state.seats.find((s) => s.id === effect.choice.seatId);
      if (chooser && !isInPlay(chooser) && !ownSkillChoice(effect.choice)) return { state, events: [] };
      return { state: { ...state, pendingChoice: effect.choice }, events: [] };
    }
    case 'MoveRandomCardEffect': {
      const from = state.zones.find((z) => z.id === effect.fromZoneId);
      if (!from) throw new Error(`Zone ${effect.fromZoneId} not found`);
      if (from.cards.length === 0) return { state, events: [] };
      const { value, rng } = nextInt(state.rng, from.cards.length);
      return applyEffect({ ...state, rng }, { kind: 'MoveCardEffect', cardInstanceId: from.cards[value].instanceId, toZoneId: effect.toZoneId });
    }
    case 'RevealToProcessingEffect': {
      const drawPile = requireZoneOfKind(state.zones, 'drawPile');
      const processing = requireZoneOfKind(state.zones, 'processing');
      const { zones, drawn, rng, reshuffled } = drawTop(state.zones, drawPile.id, processing.id, effect.count, state.rng, effect.keepInDiscard);
      const events: EngineEvent[] = [
        ...(reshuffled > 0 ? [{ kind: 'DiscardPileReshuffledEvent' as const, cardCount: reshuffled }] : []),
        { kind: 'CardsTurnedUpEvent', zoneId: processing.id, cards: drawn },
      ];
      return { state: { ...state, zones, rng, log: [...state.log, ...events] }, events };
    }
    case 'DiscardZoneEffect': {
      const zone = state.zones.find((z) => z.id === effect.zoneId);
      if (!zone) throw new Error(`Zone ${effect.zoneId} not found`);
      const discardPile = requireZoneOfKind(state.zones, 'discardPile');
      let current = state;
      const events: EngineEvent[] = [];
      for (const card of zone.cards) {
        const moved = applyEffect(current, { kind: 'MoveCardEffect', cardInstanceId: card.instanceId, toZoneId: discardPile.id });
        current = moved.state;
        events.push(...moved.events);
      }
      return { state: current, events };
    }
    case 'SetAwayEffect': {
      if (isAway(state, effect.seatId) || !state.seats.some((s) => s.id === effect.seatId && isInPlay(s))) return { state, events: [] };
      const event: EngineEvent = { kind: 'SeatAwayEvent', seatId: effect.seatId };
      return { state: { ...state, turn: { ...state.turn, away: [...(state.turn.away ?? []), effect.seatId] }, log: [...state.log, event] }, events: [event] };
    }
    case 'BlockRevealsEffect': {
      const blocks = state.turn.revealBlocks ?? [];
      const held = blocks.find((b) => b.key === effect.key);
      const seatIds = [...new Set([...(held?.seatIds ?? []), ...effect.seatIds])];
      const revealBlocks = held ? blocks.map((b) => (b === held ? { ...b, seatIds } : b)) : [...blocks, { key: effect.key, seatIds }];
      return { state: { ...state, turn: { ...state.turn, revealBlocks } }, events: [] };
    }
    case 'UnblockRevealsEffect': {
      const { revealBlocks = [], ...turn } = state.turn;
      const left = revealBlocks.filter((b) => b.key !== effect.key);
      return { state: { ...state, turn: left.length > 0 ? { ...turn, revealBlocks: left } : turn }, events: [] };
    }
    case 'SetTurnFlagEffect': {
      const { [effect.flag]: _previous, ...others } = state.turn.flags ?? {};
      const flags = effect.value === false ? others : { ...others, [effect.flag]: true };
      const { flags: _old, ...turn } = state.turn;
      return { state: { ...state, turn: Object.keys(flags).length > 0 ? { ...turn, flags } : turn }, events: [] };
    }
    case 'SetCardTargetsEffect':
      return { state: { ...state, turn: { ...state.turn, cardTargets: effect.targets } }, events: [] };
    case 'SetCardUserEffect':
      return { state: { ...state, turn: { ...state.turn, cardUser: effect.seatId } }, events: [] };
    case 'EndTurnEffect':
      throw new Error(`${effect.kind} needs the registry: resolve it through the pipeline`);
    case 'PlayCardEffectsEffect':
      throw new Error(`${effect.kind} needs the registry: resolve it through the pipeline`);
    case 'DyingEffect':
      return applyDying(state, effect);
    case 'OpenArrangementEffect':
      return { state: { ...state, pendingArrangement: effect.arrangement }, events: [] };
    case 'LoseHpEffect': {
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
      if (!isInPlay(seat)) return { state, events: [] };
      const seats = state.seats.map((s) => (s.id === seat.id ? { ...s, combinedHp: s.combinedHp - effect.amount } : s));
      const event: EngineEvent = { kind: 'HpLostEvent', seatId: seat.id, amount: effect.amount, ...(effect.abilityId ? { abilityId: effect.abilityId } : {}) };
      return { state: { ...state, seats, log: [...state.log, event] }, events: [event] };
    }
    case 'DrawPhaseEffect':
      if (effect.count <= 0) return { state, events: [] };
      return applyEffect(state, { kind: 'DrawCardsEffect', seatId: effect.seatId, count: effect.count });
    case 'IncrementEffect': {
      if (effect.scope === 'turn') {
        const uses = state.turn.abilityUses ?? {};
        return { state: { ...state, turn: { ...state.turn, abilityUses: { ...uses, [effect.key]: (uses[effect.key] ?? 0) + effect.by } } }, events: [] };
      }
      if (effect.scope === 'phase') {
        const uses = state.turn.phaseUses ?? {};
        return { state: { ...state, turn: { ...state.turn, phaseUses: { ...uses, [effect.key]: (uses[effect.key] ?? 0) + effect.by } } }, events: [] };
      }
      if (!effect.seatId) throw new Error('IncrementEffect with scope seat needs a seatId');
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
      const marks = seat.marks ?? {};
      const seats = state.seats.map((s) => (s.id === seat.id ? { ...s, marks: { ...marks, [effect.key]: (marks[effect.key] ?? 0) + effect.by } } : s));
      return { state: { ...state, seats }, events: [] };
    }
    case 'OpenSelectionEffect': {
      // A seat that was eliminated after the selection was queued can't choose (nobody could act on it), so it never opens.
      const selector = state.seats.find((s) => s.id === effect.selection.seatId);
      if (selector && !isInPlay(selector)) return { state, events: [] };
      return { state: { ...state, pendingSelection: effect.selection }, events: [] };
    }
    case 'AskUseEffect': {
      const owner = state.seats.find((s) => s.id === effect.owner.seatId);
      // An owner who is out can't be asked: what happens otherwise goes ahead.
      if (!owner || !isInPlay(owner)) return { state: queueFront(state, effect.otherwise ?? []), events: [] };
      // A hidden General's skill: Use reveals it first.
      const hidden = effect.owner.kind === 'general' && owner.generals && owner.generals[effect.owner.slot]?.revealed === false ? effect.owner.slot : null;
      const reveal: Effect[] = hidden ? [{ kind: 'RevealGeneralEffect', seatId: owner.id, slot: hidden, forAbilityId: effect.abilityId }] : [];
      const choice: PendingChoice = {
        id: `ask-${effect.abilityId}-${owner.id}-${state.log.length}`,
        seatId: owner.id,
        reason: { kind: 'ability', owner: effect.owner, abilityId: effect.abilityId, ...(effect.targetSeatId ? { targetSeatId: effect.targetSeatId } : {}), ...(effect.cardId ? { cardId: effect.cardId } : {}) },
        verb: 'use',
        options: [
          { id: 'use', shows: { kind: 'use', ...(hidden ? { reveals: hidden } : {}) }, effects: [...reveal, ...skillTokenPayment(state, effect.owner), ...effect.effects] },
          { id: 'decline', shows: { kind: 'decline' }, effects: effect.otherwise ?? [] },
        ],
        ...(effect.judgmentChange ? { judgmentChange: true as const } : {}),
        ...(effect.clock ? { clock: effect.clock } : {}),
      };
      // A changer's ask while the judgment is still open is one more round of it.
      const view = state.judgmentView;
      const counted: Partial<GameState> = effect.judgmentChange && view && !view.settled ? { judgmentView: { ...view, rounds: (view.rounds ?? 0) + 1 } } : {};
      return { state: { ...state, ...counted, pendingChoice: choice }, events: [] };
    }
    case 'AbilityUsedEffect': {
      const event: EngineEvent = {
        kind: 'AbilityUsedEvent',
        owner: effect.owner,
        abilityId: effect.abilityId,
        outcome: effect.outcome,
        ...(effect.targetSeatId ? { targetSeatId: effect.targetSeatId } : {}),
        ...(effect.cardId ? { cardId: effect.cardId } : {}),
      };
      return { state: { ...state, log: [...state.log, event] }, events: [event] };
    }
    case 'ShowCardEffect': {
      const card = state.zones.flatMap((z) => z.cards).find((c) => c.instanceId === effect.cardInstanceId);
      if (!card) return { state, events: [] };
      const event: EngineEvent = { kind: 'CardShownEvent', seatId: effect.seatId, card, ...(effect.abilityId ? { abilityId: effect.abilityId } : {}) };
      return { state: { ...state, log: [...state.log, event] }, events: [event] };
    }
    case 'TurnFaceDownEffect': {
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
      if (!isInPlay(seat) || seat.faceDown) return { state, events: [] };
      const seats = state.seats.map((s) => (s.id === seat.id ? { ...s, faceDown: true as const } : s));
      const event: EngineEvent = { kind: 'SeatTurnedEvent', seatId: seat.id, faceDown: true };
      return { state: { ...state, seats, log: [...state.log, event] }, events: [event] };
    }
    case 'TurnFaceUpEffect': {
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
      if (!seat.faceDown) return { state, events: [] };
      const { faceDown: _up, ...faceUp } = seat;
      const seats = state.seats.map((s) => (s.id === seat.id ? faceUp : s));
      const event: EngineEvent = { kind: 'SeatTurnedEvent', seatId: seat.id, faceDown: false };
      return { state: { ...state, seats, log: [...state.log, event] }, events: [event] };
    }
    case 'ReduceMaxHpEffect':
      return applyReduceMaxHp(state, effect);
    case 'GrantMaxHpEffect': {
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
      if (!isInPlay(seat) || effect.amount <= 0) return { state, events: [] };
      const seats = state.seats.map((s) =>
        s.id === seat.id ? { ...s, maxCombinedHp: s.maxCombinedHp + effect.amount, combinedHp: s.combinedHp + effect.amount } : s
      );
      const event: EngineEvent = { kind: 'MaxHpGrantedEvent', seatId: seat.id, amount: effect.amount, maxHp: seat.maxCombinedHp + effect.amount };
      return { state: { ...state, seats, log: [...state.log, event] }, events: [event] };
    }
    case 'RevealRoleEffect': {
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat || seat.eliminated || seat.role === undefined) return { state, events: [] };
      const seats = state.seats.map((s) => (s.id === seat.id ? { ...s, roleRevealed: true as const } : s));
      const event: EngineEvent = { kind: 'RoleRevealedEvent', seatId: seat.id };
      return { state: { ...state, seats, log: [...state.log, event] }, events: [event] };
    }
    case 'ResetHpEffect': {
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
      const { chained: _chain, faceDown: _faceDown, ...cleared } = seat;
      const seats = state.seats.map((s) => (s.id === seat.id ? { ...cleared, maxCombinedHp: effect.maxHp, combinedHp: effect.hp } : s));
      return { state: { ...state, seats }, events: [] };
    }
    case 'TransformSeatEffect': {
      const reset = applyEffect(state, { kind: 'ResetHpEffect', seatId: effect.seatId, maxHp: effect.maxHp, hp: effect.hp });
      const event: EngineEvent = { kind: 'SeatTransformedEvent', seatId: effect.seatId, maxHp: effect.maxHp, hp: effect.hp };
      return { state: { ...reset.state, log: [...reset.state.log, event] }, events: [event] };
    }
    case 'SetChainedEffect': {
      const seat = state.seats.find((s) => s.id === effect.seatId);
      if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
      if (!isInPlay(seat) || !!seat.chained === effect.chained) return { state, events: [] };
      const seats = state.seats.map((s) => (s.id === seat.id ? (effect.chained ? { ...s, chained: true as const } : withoutChain(s, true)) : s));
      const event: EngineEvent = { kind: 'ChainToggledEvent', seatId: seat.id, chained: effect.chained };
      return { state: { ...state, seats, log: [...state.log, event] }, events: [event] };
    }
    case 'ChainPropagationEffect': {
      // Each seat is checked as its turn comes: one that died or was unchained meanwhile is skipped.
      const index = effect.remaining.findIndex((id) => state.seats.some((s) => s.id === id && isInPlay(s) && !!s.chained));
      if (index === -1) return { state, events: [] };
      const rest = effect.remaining.slice(index + 1);
      const base = effect.damage.base ?? effect.damage.amount;
      const hit: Effect = {
        kind: 'DamageEffect',
        damage: { ...effect.damage, target: { kind: 'seat', seatId: effect.remaining[index] }, amount: base, base, chained: true },
      };
      return { state: queueFront(state, [hit, ...(rest.length > 0 ? [{ ...effect, remaining: rest }] : [])]), events: [] };
    }
    case 'ToolResolvedEffect': {
      // Its Kingdom cancels end with it.
      const key = toolKeyOf(effect.tool);
      const left = (state.toolCancellations ?? []).filter((c) => c.toolKey !== key);
      return { state: withToolCancellations(state, left), events: [] };
    }
    case 'SkillStepEffect':
    case 'FireSkillTriggersEffect':
    case 'EnterStartPhaseEffect':
    case 'UnaskedEffect':
    case 'UseCardEffect':
      throw new Error(`${effect.kind} needs the registry: resolve it through the pipeline`);
    default:
      throw new Error(`Unhandled effect kind: ${(effect as Effect).kind}`);
  }
}

// The seat out of the game: no longer chained, and both its Generals shown (a
// death reveals them; the events are marked so no reveal bonus follows a dead
// seat). The reveals come before its elimination in the log.
function eliminateIn(seats: Seat[], seatId: string): { seats: Seat[]; events: EngineEvent[] } {
  const events: EngineEvent[] = [];
  const out = seats.map((seat) => {
    if (seat.id !== seatId) return seat;
    const generals = seat.generals;
    if (generals) {
      for (const slot of generalSlots(generals)) {
        if (!generals[slot]!.revealed) events.push({ kind: 'GeneralRevealedEvent', seatId, slot, onDeath: true });
      }
    }
    // A role turning public at death is logged too, after the General reveals and before the elimination.
    if (seat.role !== undefined && !seat.roleRevealed) events.push({ kind: 'RoleRevealedEvent', seatId, onDeath: true });
    const shown = generals ? { generals: { main: { ...generals.main, revealed: true }, ...(generals.deputy ? { deputy: { ...generals.deputy, revealed: true } } : {}) } } : {};
    return { ...withoutChain(seat, true), ...shown, ...(seat.role !== undefined ? { roleRevealed: true as const } : {}), eliminated: true };
  });
  return { seats: out, events };
}

// RetreatSeatEffect: the seat's chain and face-down clear and it is marked retreating first, then every card it holds
// goes to the discard pile, zone by zone (hand, equipment, judgment, then any pile), each move logged.
function applyRetreat(state: GameState, effect: Extract<Effect, { kind: 'RetreatSeatEffect' }>): ApplyResult {
  const seat = state.seats.find((s) => s.id === effect.seatId);
  if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
  if (!isInPlay(seat)) return { state, events: [] };
  const { chained: _chain, faceDown: _faceDown, ...cleared } = seat;
  const seats = state.seats.map((s) => (s.id === seat.id ? { ...cleared, retreat: { turnsLeft: Math.max(0, effect.turns) } } : s));
  const event: EngineEvent = { kind: 'SeatRetreatedEvent', seatId: seat.id };
  let current: GameState = { ...state, seats, log: [...state.log, event] };
  const events: EngineEvent[] = [event];
  const zoneIds = [seat.hand, seat.equipped, seat.judgment, seat.pile, seat.stash, seat.stars].flatMap((ref) => (ref ? [ref.zoneId] : []));
  for (const zoneId of zoneIds) {
    if (!current.zones.some((z) => z.id === zoneId)) continue;
    const discarded = applyEffect(current, { kind: 'DiscardZoneEffect', zoneId });
    current = discarded.state;
    events.push(...discarded.events);
  }
  return { state: current, events };
}

// `seat` unchained when `unchain` holds.
function withoutChain(seat: Seat, unchain: boolean): Seat {
  if (!unchain || !seat.chained) return seat;
  const { chained: _dropped, ...rest } = seat;
  return rest;
}

// A mode's replacement for the elimination of a seat that died (GameModeDefinition.onUnsavedDeath); the pipeline
// supplies it. Absent: no SeatDiedEvent, and the seat is eliminated as it always was.
export type UnsavedDeathHook = (state: GameState, seatId: string) => Effect[] | null;

// The end of a seat that died. With a hook, SeatDiedEvent is logged; a non-null result is queued in place of the
// elimination (the after:SeatDiedEvent triggers go in front of it, so they run first), and the seat stays as it is
// until those effects take it out of play. Otherwise the seat is eliminated, its Generals and role revealed.
function seatDied(state: GameState, seatId: string, killerSeatId: string | undefined, onUnsavedDeath?: UnsavedDeathHook): { state: GameState; events: EngineEvent[] } {
  const killer = killerSeatId ? { killerSeatId } : {};
  const died: EngineEvent[] = onUnsavedDeath ? [{ kind: 'SeatDiedEvent', seatId, ...killer }] : [];
  const replacement = onUnsavedDeath?.(state, seatId) ?? null;
  if (replacement !== null) return { state: queueFront(state, replacement), events: died };
  const { seats, events: revealed } = eliminateIn(state.seats, seatId);
  return { state: { ...state, seats }, events: [...revealed, ...died, { kind: 'SeatEliminatedEvent', seatId, ...killer }] };
}

// 0 max HP is immediate death: no dying round, no rescue (official rule). It is a death the mode may replace
// (onUnsavedDeath), as an unsaved dying is.
export function applyReduceMaxHp(state: GameState, effect: Extract<Effect, { kind: 'ReduceMaxHpEffect' }>, onUnsavedDeath?: UnsavedDeathHook): ApplyResult {
  const seat = state.seats.find((s) => s.id === effect.seatId);
  if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
  if (!isInPlay(seat) || effect.amount <= 0) return { state, events: [] };
  const maxCombinedHp = Math.max(0, seat.maxCombinedHp - effect.amount);
  const combinedHp = Math.min(seat.combinedHp, maxCombinedHp);
  const lowered: GameState = { ...state, seats: state.seats.map((s) => (s.id === seat.id ? { ...s, maxCombinedHp, combinedHp } : s)) };
  const reduced: EngineEvent = { kind: 'MaxHpReducedEvent', seatId: seat.id, amount: seat.maxCombinedHp - maxCombinedHp, maxHp: maxCombinedHp };
  const end = maxCombinedHp <= 0 ? seatDied(lowered, seat.id, undefined, onUnsavedDeath) : { state: lowered, events: [] };
  const events: EngineEvent[] = [reduced, ...end.events];
  return { state: { ...end.state, log: [...end.state.log, ...events] }, events };
}

// One step of the dying round. Saved once above 0 HP; otherwise ask the next
// seat in `order` that must be asked — the dying seat always, any other seat
// only while it holds a rescue card; eliminated when no one is left to ask.
// `mayRescue`: whether a seat with no usable rescue card could still answer
// with one (a conversion into a Peach); the pipeline supplies it, since it
// needs the registry. `onUnsavedDeath`: the mode's hook, for a seat no one saved (see seatDied).
export function applyDying(
  state: GameState,
  effect: Extract<Effect, { kind: 'DyingEffect' }>,
  mayRescue?: (seatId: string) => boolean,
  onUnsavedDeath?: UnsavedDeathHook
): ApplyResult {
  const seat = state.seats.find((s) => s.id === effect.seatId);
  if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
  if (!isInPlay(seat)) return { state, events: [] };
  const events: EngineEvent[] = effect.entering && seat.combinedHp <= 0 ? [{ kind: 'SeatDyingEvent', seatId: seat.id, ...(effect.killerSeatId ? { killerSeatId: effect.killerSeatId } : {}) }] : [];
  const logged = (next: GameState, more: EngineEvent[] = []): ApplyResult => ({
    state: { ...next, log: [...next.log, ...events, ...more] },
    events: [...events, ...more],
  });

  if (seat.combinedHp > 0) return logged(state, [{ kind: 'SeatSavedEvent', seatId: seat.id }]);

  // Other seats are asked only while they hold a card that may save someone else.
  const holdsRescue = (seatId: string) =>
    usableHandCards(state, seatId).some((c) => effect.rescueCardIds.any.includes(c.definitionId)) || !!mayRescue?.(seatId);
  const isLiving = (seatId: string) => state.seats.some((x) => x.id === seatId && isInPlay(x));
  // A rescue is a card at the dying seat: none reaches a seat away from the table, and such a seat uses none.
  const index = isAway(state, seat.id) ? -1 : effect.order.findIndex((id) => isLiving(id) && !isAway(state, id) && (id === seat.id || holdsRescue(id)));
  if (index === -1) {
    const end = seatDied(state, seat.id, effect.killerSeatId, onUnsavedDeath);
    return logged(end.state, end.events);
  }

  const askerId = effect.order[index];
  const pendingResponse: PendingResponse = {
    id: `dying-${seat.id}-${state.log.length + events.length}`,
    respondingSeatId: askerId,
    allowedActionKinds: ['RespondAction', 'PassAction'],
    allowedCardIds: askerId === seat.id ? [...effect.rescueCardIds.any, ...effect.rescueCardIds.self] : effect.rescueCardIds.any,
    reason: { kind: 'dying', seatId: seat.id },
    // Pass: move on to the next seat.
    context: { effect: { kind: 'DyingEffect', seatId: seat.id, order: effect.order.slice(index + 1), rescueCardIds: effect.rescueCardIds, ...(effect.killerSeatId ? { killerSeatId: effect.killerSeatId } : {}) } },
    // A rescue card: heal the dying seat, then ask again from this same seat.
    onAnswer: [
      { kind: 'HealEffect', target: { kind: 'seat', seatId: seat.id }, amount: 1 },
      { kind: 'DyingEffect', seatId: seat.id, order: effect.order.slice(index), rescueCardIds: effect.rescueCardIds, ...(effect.killerSeatId ? { killerSeatId: effect.killerSeatId } : {}) },
    ],
  };
  return logged({ ...state, pendingResponse });
}

// Sets the Kingdom cancels; none is stored as no field at all.
export function withToolCancellations(state: GameState, cancellations: ToolCancellation[]): GameState {
  if (cancellations.length > 0) return { ...state, toolCancellations: cancellations };
  if (state.toolCancellations === undefined) return state;
  const { toolCancellations: _dropped, ...rest } = state;
  return rest;
}
