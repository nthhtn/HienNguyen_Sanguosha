import { allRevealed, anyRevealed, heldByPlayer, printedGeneralId } from '../domain/seatGenerals';
import { EquipmentOwner, GameState, GameEvent, GeneralOwner, PendingChoice, PendingResponse, PendingSelection, QueueItem, Seat, Target, Turn, UsedCard } from '../domain/types';
import { answersAs, usedCardFrom, usedCardOf } from '../domain/usedCard';
import { sameValue } from '../rules/offered';
import { validateSelection } from '../rules/selection';
import { ContentRegistry, GameModeDefinition } from '../registry/types';
import { Action, isAction } from './actions';
import { Effect, UnsavedDeathHook, applyDying, applyEffect, applyReduceMaxHp } from './effects';
import { lookupCard, lookupGeneral } from '../registry/lookup';
import { pairMaxHp } from '../skills/slotSkills';
import { GatheredTrigger, gatherTriggeredSkills } from '../skills/triggers';
import { findZoneByKind, moveCard, requireZoneOfKind } from '../cards/zones';
import { decisionPending } from '../rules/activeSeat';
import { awaitsAcknowledgement } from '../rules/judgmentWait';
import { cardsOverHandLimit } from '../rules/handLimit';
import { validateArrangement } from '../rules/arrangement';
import { advancePhaseOrTurn, discardOwed, phaseWaitsForPlayer, retreatTurnOf, startWindowOpens } from '../rules/phaseSequence';
import { activeSkillActions, answerConditionMet, answeringConversions, cardBarredAsSelf, cardsNeeded, conversionActions, conversionCards, conversionsOf, fitsPick, hiddenSlots, playBarred, playConversionCards, sameAbilityOwner, targetsAllowed, usableWornAbilities, wornUseKey } from '../rules/legality';
import { playableCards } from '../rules/usableCards';
import { barredPicks, handCardBarred } from '../rules/barredCards';
import { GiveAllianceCards, allianceGiftKey, allianceGiftPick, validateAllianceGift } from '../rules/allianceGift';
import { abilityUseKeyFor, revealBlockedFor, skillOf, skillsAfterRemoval, skillsInPlay, skillTokenPayment } from '../skills/generalSkills';
import { applyGeneralChoice } from '../rules/generalSelection';
import { canBecomeLord, lordVersionOf } from '../rules/lord';
import { AllianceCardsGivenEvent, ArrangementMadeEvent, CardPlayedEvent, SeatTurnedEvent, ChoiceMadeEvent, EngineEvent, SelectionMadeEvent, PhaseChangedEvent, PhaseEndingEvent, PhaseSkippedEvent, ResponsePassedEvent, SeatRegroupDueEvent, TurnAdvancedEvent } from './events';
import { queueFront, withQueue } from './queue';
import { applyLifecycleEffect, isLifecycleEffect } from './toolLifecycle';
import { applyRemoveGeneral } from './removeGeneral';
import { applyJudgmentStepEffect, isJudgmentStepEffect } from './judgment';
import { applyCardStep } from './cardStep';
import { namesLostCard, withLostCards } from './lostCards';
import { applySkillStep } from './skillStep';
import { chainWaveOrder } from '../rules/chains';
import { isAway } from '../domain/away';
import { isInPlay } from '../domain/inPlay';
import { REWRITE_TARGETS_FLAG } from '../rules/cardFlags';

export interface EngineContext {
  registry: ContentRegistry;
  mode: GameModeDefinition;
}

export interface ResolveResult {
  state: GameState;
  events: GameEvent[];
}

// Queue items one `resolve` call may work through. Far above any real chain
// (a 10-seat Barbarians with every Wuxie played is a few hundred); a content
// trigger cycle hits it and fails loudly, naming the item, instead of looping.
export const MAX_RESOLUTION_STEPS = 10_000;

interface StepBudget {
  used: number;
}

// Every phase entered by advanceToDecision is one step. One full turn is at
// most six steps, and every turn rests in Play (after a Start window, and a Discard if over the hand limit) unless its owner is eliminated,
// so a legitimate run stays far below this bound.
export const MAX_AUTO_PHASE_STEPS_PER_SEAT = 6;

export function resolve(state: GameState, action: Action, ctx: EngineContext): ResolveResult {
  if (state.result) {
    throw new Error('Cannot submit an action after the game has ended');
  }
  const budget: StepBudget = { used: 0 };
  const acted = resolveAction(state, action, ctx);
  const settled = advanceToDecision(acted.state, ctx, budget);
  return { state: settled.state, events: [...acted.events, ...settled.events] };
}

// Drains the queue, then moves the game on through every phase that needs no
// decision, until a player must act (the Start window, Play, or Discard over the hand limit), a
// response is pending, or the game has ended. A turn owner out of play (eliminated, or gone into Retreat)
// forfeits the rest of their turn, and so does a turn cut short (Turn.cutShort) once nothing is left to resolve.
// A regroup turn (Turn.regroupDue) enters its Start Phase only after the regroup's triggers have resolved, so the
// regrouped owner is in play by the time the owner check reads it.
export function advanceToDecision(state: GameState, ctx: EngineContext, budget: StepBudget = { used: 0 }): ResolveResult {
  let current = state;
  let events: GameEvent[] = [];
  const maxSteps = MAX_AUTO_PHASE_STEPS_PER_SEAT * current.seats.length + MAX_AUTO_PHASE_STEPS_PER_SEAT;
  for (let steps = 0; ; steps++) {
    const drained = drain(current, ctx, budget);
    current = drained.state;
    events = [...events, ...drained.events];
    if (current.result || current.phase === 'GeneralSelection' || decisionPending(current)) break;
    if (current.turn.regroupDue) {
      const begun = beginRegroupTurn(current, ctx);
      current = begun.state;
      events = [...events, ...begun.events];
      continue;
    }
    const owner = current.seats.find((s) => s.id === current.turn.ownerSeatId);
    // A skill used as the turn began revealed the last hidden General the Start window waits for: nothing is left to ask.
    if (current.phase === 'Start' && current.turn.startWindow && owner?.generals && isInPlay(owner) && allRevealed(owner.generals)) {
      current = queueFront(current, [{ kind: 'EnterStartPhaseEffect' }]);
      continue;
    }
    const ownerOut = (!!owner && !isInPlay(owner)) || !!current.turn.cutShort;
    if (!ownerOut && phaseWaitsForPlayer(current, ctx.registry)) break;
    if (steps >= maxSteps) {
      throw new Error(`Phases advanced ${steps} times without reaching a player decision`);
    }
    const from: GameState = ownerOut ? { ...current, phase: 'End' } : current;
    const step = enterNextPhase(from, ctx);
    current = step.state;
    events = [...events, ...step.events];
  }
  return { state: current, events };
}

// Resolves queue items front first until a response is pending, the queue is
// empty, or the game is over (whatever is left is then dropped).
function drain(state: GameState, ctx: EngineContext, budget: StepBudget): ResolveResult {
  let current = withWinCheck(state, ctx);
  const events: GameEvent[] = [];
  while (!current.result && !decisionPending(current) && (current.resolutionQueue?.length ?? 0) > 0) {
    const [item, ...rest] = current.resolutionQueue!;
    budget.used += 1;
    if (budget.used > MAX_RESOLUTION_STEPS) {
      throw new Error(
        `Resolution step budget exceeded (${MAX_RESOLUTION_STEPS} steps) while resolving ${item.kind} — ` +
          'a content trigger cycle is the likely cause'
      );
    }
    const popped = withQueue(current, rest);
    const step = isAction(item) ? resolveAction(popped, item, ctx) : resolveEffect(popped, item, ctx);
    current = withWinCheck(step.state, ctx);
    events.push(...step.events);
  }
  if (current.result) {
    // The game is over: no judgment is on show any more (its card was just swept).
    const { judgmentView: _over, ...ended } = withQueue(sweepProcessing(current), []);
    current = ended;
  }
  return { state: current, events };
}

// A game that ends mid-resolution leaves its in-flight cards in `processing`;
// they go to the discard pile, unlogged, so the final state holds no stray cards.
// A mode without a processing zone has nothing to sweep: a no-op.
function sweepProcessing(state: GameState): GameState {
  const stray = findZoneByKind(state.zones, 'processing')?.cards ?? [];
  if (stray.length === 0) return state;
  const discardId = requireZoneOfKind(state.zones, 'discardPile').id;
  return { ...state, zones: stray.reduce((zones, c) => moveCard(zones, c.instanceId, discardId), state.zones) };
}

// Seats still choosing have kingdom 'hidden'; reading that as a one-kingdom
// table would end the game before it starts.
function withWinCheck(state: GameState, ctx: EngineContext): GameState {
  if (state.result || state.phase === 'GeneralSelection') return state;
  const result = ctx.mode.checkWinCondition(state);
  return result ? { ...state, result } : state;
}

// Appends events to the log.
function logged(state: GameState, events: GameEvent[]): GameState {
  return { ...state, log: [...state.log, ...(events as GameState['log'])] };
}

// Using a hidden General's skill reveals it first, and the owner is asked: an
// ask reveals on Use, and a trigger may reveal for itself. Any other output of
// such a trigger is wrapped in an ask of its own (Use reveals, then the output
// runs; Don't runs nothing). No output: nothing to ask. A reveal that is part of what the skill does (a General revealed to
// be removed, its own too) is not a reveal to use it.
const revealsToUse = (output: { kind?: unknown }, owner: GeneralOwner): boolean => {
  if (output.kind !== 'RevealGeneralEffect') return output.kind === 'AskUseEffect';
  const { seatId, slot, forAbilityId } = output as Extract<Effect, { kind: 'RevealGeneralEffect' }>;
  return seatId === owner.seatId && slot === owner.slot && forAbilityId === owner.skillId;
};

function withReveal(gathered: GatheredTrigger, outputs: readonly unknown[]): QueueItem[] {
  const owner = gathered.owner;
  if (!gathered.needsReveal || owner?.kind !== 'general' || outputs.length === 0) return outputs as QueueItem[];
  return outputs.some((o) => revealsToUse(o as { kind?: unknown }, owner)) ? (outputs as QueueItem[]) : [{ kind: 'AskUseEffect', owner, abilityId: owner.skillId, effects: outputs as Effect[] }];
}

// Every after-trigger follow-up for `events`, in event order then trigger
// order. All are gathered against `state`, before any of them resolves.
function afterTriggerFollowUps(state: GameState, events: GameEvent[], ctx: EngineContext): QueueItem[] {
  const followUps: QueueItem[] = [];
  for (const event of events) {
    for (const gathered of gatherTriggeredSkills(state, ctx.registry, ctx.mode, `after:${event.kind}`, event)) {
      const outputs = gathered.trigger.effect(state, event, gathered.owner, ctx.registry) as QueueItem[];
      followUps.push(...withReveal(gathered, outputs));
    }
  }
  return followUps;
}

// One owner's triggers at `point` for `subject`, gathered against `state` now
// and queued at the front (FireSkillTriggersEffect). Applies and logs nothing.
function fireSkillTriggers(state: GameState, effect: Extract<Effect, { kind: 'FireSkillTriggersEffect' }>, ctx: EngineContext): ResolveResult {
  const followUps: QueueItem[] = [];
  for (const gathered of gatherTriggeredSkills(state, ctx.registry, ctx.mode, effect.point, effect.subject)) {
    if (!gathered.owner || !sameAbilityOwner(gathered.owner, effect.owner)) continue;
    const outputs = gathered.trigger.effect(state, effect.subject, gathered.owner, ctx.registry) as QueueItem[];
    followUps.push(...withReveal(gathered, outputs));
  }
  return { state: queueFront(state, followUps), events: [] };
}

// Logs events that happened outside applyEffect, and queues their after-trigger
// follow-ups at the front.
function logWithTriggers(state: GameState, events: GameEvent[], ctx: EngineContext): ResolveResult {
  const withLog = logged(state, events);
  return { state: queueFront(withLog, afterTriggerFollowUps(withLog, events, ctx)), events };
}

// The skills that act as the Play Phase ends, queued with the phase marked over (Turn.playPhaseOver): enterNextPhase runs
// again once they are resolved. Null when none acts, or when they have had their say.
function endPlayPhase(state: GameState, ctx: EngineContext): GameState | null {
  if (state.phase !== 'Play' || state.turn.playPhaseOver) return null;
  const ending: PhaseEndingEvent = { kind: 'PhaseEndingEvent', seatId: state.turn.ownerSeatId, phase: 'Play' };
  const followUps = afterTriggerFollowUps(state, [ending], ctx);
  return followUps.length > 0 ? queueFront({ ...state, turn: { ...state.turn, playPhaseOver: true } }, followUps) : null;
}

// Moves to the next phase (or the next turn's Start) and enters it. Phases
// flagged to skip are logged as skipped and never entered. A Play Phase first
// lets the skills act that listen for its end.
function enterNextPhase(state: GameState, ctx: EngineContext): ResolveResult {
  const ending = endPlayPhase(state, ctx);
  if (ending) return { state: ending, events: [] };
  let current = state;
  if (state.turn.playPhaseOver) {
    const { playPhaseOver: _left, ...turn } = state.turn;
    current = { ...state, turn };
  }
  let next = advancePhaseOrTurn(current);
  const events: GameEvent[] = [];
  // A face-down seat's turn: it turns face up instead, and the turn passes on.
  // Every seat turned up stops being face down, so this ends.
  // A retreating seat's turn with turns left, or an extra turn of one, passes silently (retreatTurnOf): only the
  // counter drops, and no turn number is used. Each normal turn drops a counter and each extra turn leaves the stack,
  // so this ends too.
  while (next.turn.turnNumber !== current.turn.turnNumber) {
    const owner = current.seats.find((s) => s.id === next.turn.ownerSeatId);
    const retreat = retreatTurnOf(owner, current.turn.extraTurnStack.length > 0);
    if (owner?.retreat && (retreat === 'skip' || retreat === 'count')) {
      const left = owner.retreat.turnsLeft - (retreat === 'count' ? 1 : 0);
      const seats = current.seats.map((s) => (s.id === owner.id ? { ...s, retreat: { turnsLeft: left } } : s));
      current = { ...current, seats, turn: { ...next.turn, turnNumber: current.turn.turnNumber }, phase: 'End' };
      next = advancePhaseOrTurn(current);
      continue;
    }
    if (retreat === 'regroup' || !owner?.faceDown || next.turn.playOnly) break;
    const { faceDown: _up, ...faceUp } = owner;
    current = { ...current, seats: current.seats.map((s) => (s.id === owner.id ? faceUp : s)), turn: next.turn, phase: 'End' };
    const passed: TurnAdvancedEvent = { kind: 'TurnAdvancedEvent', seatId: owner.id, turnNumber: next.turn.turnNumber };
    const turnedUp: SeatTurnedEvent = { kind: 'SeatTurnedEvent', seatId: owner.id, faceDown: false, passedTurn: true };
    events.push(passed, turnedUp);
    next = advancePhaseOrTurn(current);
  }
  const { phase, turn, skipped } = next;
  if (turn.turnNumber !== current.turn.turnNumber) {
    const turnEvent: TurnAdvancedEvent = { kind: 'TurnAdvancedEvent', seatId: turn.ownerSeatId, turnNumber: turn.turnNumber };
    events.push(turnEvent);
    // A retreating seat's turn with no turns left: the regroup is due, and the turn waits before Start for it
    // (beginRegroupTurn), with the triggers of SeatRegroupDueEvent queued.
    const owner = current.seats.find((s) => s.id === turn.ownerSeatId);
    if (retreatTurnOf(owner, current.turn.extraTurnStack.length > 0) === 'regroup') {
      const due: SeatRegroupDueEvent = { kind: 'SeatRegroupDueEvent', seatId: turn.ownerSeatId };
      events.push(due);
      return logWithTriggers({ ...current, phase: 'Start', turn: { ...turn, regroupDue: true } }, events, ctx);
    }
    // A human holding a hidden General, or a bot on its first turn in a game with Lords, may reveal before the Start effects:
    // the turn waits in Start, and ConfirmRevealsAction enters it (enterStartPhase).
    if (phase === 'Start' && skipped.length === 0 && startWindowOpens({ ...current, phase, turn }, turn.ownerSeatId, ctx.registry)) {
      return logWithTriggers({ ...current, phase, turn: { ...turn, startWindow: true } }, events, ctx);
    }
  }
  for (const skippedPhase of skipped) {
    const skipEvent: PhaseSkippedEvent = { kind: 'PhaseSkippedEvent', seatId: turn.ownerSeatId, phase: skippedPhase };
    events.push(skipEvent);
  }
  const phaseEvent: PhaseChangedEvent = { kind: 'PhaseChangedEvent', seatId: turn.ownerSeatId, phase };
  events.push(phaseEvent);
  // The Discard Phase owes what the owner is over its limit now (discardOwed).
  const entered: GameState = { ...current, phase, turn };
  const counted =
    phase === 'Discard'
      ? { ...entered, turn: { ...turn, discardsLeft: cardsOverHandLimit(entered, turn.ownerSeatId, ctx.registry) } }
      : phase === 'Play'
        ? { ...entered, turn: playPhaseTurn(turn) }
        : entered;
  return logWithTriggers(counted, events, ctx);
}

// The turn as a Play Phase begins. Each one counts Sha anew (an extra Play Phase, Vanguard, allows a Sha of its
// own) and worn cards' uses anew; Wine and skill uses stay per turn.
function playPhaseTurn(turn: Turn): Turn {
  const { phaseUses: _spent, ...fresh } = turn;
  return fresh.cardPlays?.['sha'] ? { ...fresh, cardPlays: { ...fresh.cardPlays, sha: 0 } } : fresh;
}

// A regroup turn once its regroup's triggers have resolved: the turn enters Start as any turn would (or opens its
// Start window). If nothing regrouped the owner, it is still out of play, enters nothing, and forfeits the turn.
function beginRegroupTurn(state: GameState, ctx: EngineContext): ResolveResult {
  const { regroupDue: _done, ...turn } = state.turn;
  const resumed: GameState = { ...state, turn };
  const owner = state.seats.find((s) => s.id === turn.ownerSeatId);
  if (!owner || !isInPlay(owner)) return { state: resumed, events: [] };
  if (startWindowOpens(resumed, owner.id, ctx.registry)) return { state: { ...resumed, turn: { ...turn, startWindow: true } }, events: [] };
  const phaseEvent: PhaseChangedEvent = { kind: 'PhaseChangedEvent', seatId: owner.id, phase: 'Start' };
  return logWithTriggers(resumed, [phaseEvent], ctx);
}

// Closes the Start window and enters Start: its PhaseChangedEvent is logged, and
// its triggers are gathered by the caller (EnterStartPhaseEffect resolves like
// any effect), as enterNextPhase would have done without the window.
function enterStartPhase(state: GameState): ResolveResult {
  const { startWindow: _closed, ...turn } = state.turn;
  const phaseEvent: PhaseChangedEvent = { kind: 'PhaseChangedEvent', seatId: turn.ownerSeatId, phase: 'Start' };
  return { state: logged({ ...state, turn }, [phaseEvent]), events: [phaseEvent] };
}

// `effect` as its before-triggers would rewrite it (e.g. Silver Lion's cap),
// or null if one would cancel it. Applies nothing: the UI uses it to state what
// a pending effect would really do. Each trigger after the first is checked
// again against the effect as rewritten so far. A rewrite into another kind of
// effect (an ask) ends it: the rest get their say when the effect comes back.
export function previewEffect(state: GameState, effect: Effect, ctx: EngineContext): Effect | null {
  return rewriteEffect(state, effect, ctx, null)?.effect ?? null;
}

// The before-triggers' say: the effect as it will apply (null: cancelled),
// and what any trigger returned after its first output, to run after it.
// A hidden General's compulsory skill whose condition holds asks its owner to reveal it first: Use
// reveals and runs the effect again (the skill is then revealed and rewrites it as usual), Don't runs it
// unrewritten by that skill (UnaskedEffect). `asks` null (a preview): such skills are left out.
function rewriteEffect(state: GameState, effect: Effect, ctx: EngineContext, asks: { declined: number } | null = { declined: 0 }): { effect: Effect; after: Effect[] } | null {
  const beforeTriggers = gatherTriggeredSkills(state, ctx.registry, ctx.mode, `before:${effect.kind}`, effect);
  let current: Effect = effect;
  const after: Effect[] = [];
  for (const [index, gathered] of beforeTriggers.entries()) {
    if (index > 0 && !gathered.trigger.condition(state, current, gathered.owner, ctx.registry)) continue;
    if (gathered.compulsory && gathered.owner?.kind === 'general') {
      if (!asks || index < asks.declined) continue;
      const ask: Effect = {
        kind: 'AskUseEffect',
        owner: gathered.owner,
        abilityId: gathered.owner.skillId,
        effects: [current],
        otherwise: [{ kind: 'UnaskedEffect', effect: current, declined: index + 1 }],
      };
      return { effect: ask, after };
    }
    const outputs = gathered.trigger.effect(state, current, gathered.owner, ctx.registry) as Effect[];
    // A rewrite can't put a reveal ahead of the effect it rewrites: content must ask.
    const { owner } = gathered;
    if (owner?.kind === 'general' && gathered.needsReveal && outputs.length > 0 && !outputs.some((o) => revealsToUse(o, owner))) {
      throw new Error(`${owner.skillId} needs a reveal but returns direct effects from a before-trigger`);
    }
    if (outputs.length === 0) return null;
    current = outputs[0];
    after.unshift(...outputs.slice(1));
    if (current.kind !== effect.kind) return { effect: current, after };
  }
  return { effect: current, after };
}

// One effect: before-triggers may rewrite or cancel it, then it applies and its
// events' after-trigger follow-ups go to the front of the queue, ahead of
// whatever the rewriting triggers returned after the rewrite.
function resolveEffect(state: GameState, effect: Effect, ctx: EngineContext, declined = 0): ResolveResult {
  if (effect.kind === 'UnaskedEffect') return resolveEffect(state, effect.effect, ctx, effect.declined);
  const rewritten = rewriteEffect(state, withBase(effect), ctx, { declined });
  if (rewritten === null) return { state, events: [] };
  const current = rewritten.effect;

  // An ask that would reveal a hidden General its seat may not reveal now
  // (revealBlockedFor) is not asked, nor one about a skill that left with its removed General: what happens otherwise goes ahead.
  if (current.kind === 'AskUseEffect' && (askRevealBlocked(state, current, ctx) || askerRemoved(state, current, ctx))) {
    return { state: queueFront(state, [...(current.otherwise ?? []), ...rewritten.after]), events: [] };
  }

  // A card used by an effect goes through useCard, which logs and queues its own follow-ups.
  // A skill-driven `answering` use skips the card's answerCondition (nothing uses that path today).
  if (current.kind === 'UseCardEffect') {
    // Away from the table, a seat uses no card and is the target of none; a card left with no target is not used.
    const targets = state.turn.away ? current.targets.filter((t) => t.kind !== 'seat' || !isAway(state, t.seatId)) : current.targets;
    if (isAway(state, current.seatId) || (current.targets.length > 0 && targets.length === 0)) return { state: queueFront(state, rewritten.after), events: [] };
    const counted = !!current.counted;
    const used = useCard(
      state,
      current.seatId,
      current.card,
      { targets, counted, ...(counted ? {} : { free: true }), ...(current.answering ? { respondTo: current.answering } : {}) },
      ctx
    );
    return { state: queueFront(used.state, rewritten.after), events: used.events };
  }

  // End the turn now: first let the dying rounds queued behind this effect finish, then drop the rest and go on to the next turn.
  if (current.kind === 'EndTurnEffect') {
    const queue = state.resolutionQueue ?? [];
    if (!current.settled) {
      const dying = queue.filter((item) => item.kind === 'DyingEffect');
      return { state: withQueue(state, [...dying, { kind: 'EndTurnEffect', settled: true }]), events: [] };
    }
    // Phase 'End' with nothing queued: the loop moves straight on to the next turn without entering the End Phase.
    return { state: { ...withQueue(sweepProcessing(state), []), phase: 'End' }, events: [] };
  }

  // The card played under REWRITE_TARGETS_FLAG, now that its triggers have run: it resolves at the targets it was played at,
  // or at those a trigger set (SetCardTargetsEffect).
  if (current.kind === 'PlayCardEffectsEffect') {
    const targets = state.turn.cardTargets ?? current.targets;
    // A new user (SetCardUserEffect) neither spends the turn owner's boosts nor reveals for the card: it is played `free`.
    const seatId = state.turn.cardUser ?? current.seatId;
    const free = current.free || seatId !== current.seatId;
    const { cardTargets: _spent, cardUser: _user, ...turn } = state.turn;
    const cleared: GameState = { ...state, turn };
    const effects = lookupCard(ctx.registry, current.card.as).play(
      cleared,
      { seatId, cardInstanceId: current.card.physical[0]?.instanceId ?? '', card: current.card, targets, ...(free ? { free: true } : {}) },
      ctx.registry
    ) as Effect[];
    return { state: queueFront(cleared, [...effects, ...rewritten.after]), events: [] };
  }

  // The card's keeper has put it at the bottom of the draw pile: it is not where this move expects it.
  if (namesLostCard(state, current)) return { state: queueFront(state, rewritten.after), events: [] };

  const outcome = isLifecycleEffect(current)
    ? applyLifecycleEffect(state, current, ctx.registry)
    : isJudgmentStepEffect(current)
      ? applyJudgmentStepEffect(state, current, ctx.registry)
      : current.kind === 'CardStepEffect'
        ? applyCardStep(state, current, ctx.registry)
        : current.kind === 'SkillStepEffect'
          ? applySkillStep(state, current, ctx.registry)
          : current.kind === 'FireSkillTriggersEffect'
            ? fireSkillTriggers(state, current, ctx)
            : current.kind === 'RemoveGeneralEffect'
            ? applyRemoveGeneral(state, current, ctx.registry)
            : current.kind === 'EnterStartPhaseEffect'
            ? enterStartPhase(state)
            : current.kind === 'DyingEffect'
            ? applyDying(state, current, (seatId) => answeringConversions(state, seatId, current.rescueCardIds.any, ctx.registry, { revealedOnly: true }).length > 0, unsavedDeathHook(ctx), (seatId, card) => handCardBarred(state, seatId, card, ctx.registry))
            : current.kind === 'ReduceMaxHpEffect'
            ? applyReduceMaxHp(state, current, unsavedDeathHook(ctx))
            : applyEffect(state, current);
  const applied = withLostCards(state, outcome, ctx.registry);
  applied.state = withAllegiance(state, applied.state, ctx);
  const followUps = [...afterTriggerFollowUps(applied.state, applied.events, ctx), ...unequipFollowUps(state, applied.state, applied.events, ctx.registry)];
  // A chain's wave goes last: after everything the damage's follow-ups lead to.
  const wave = current.kind === 'DamageEffect' ? chainWave(applied.state, current, applied.events) : [];
  return { state: queueFront(applied.state, [...followUps, ...rewritten.after, ...wave]), events: applied.events };
}

// The mode's onUnsavedDeath, if it has one, called on the mode.
function unsavedDeathHook(ctx: EngineContext): UnsavedDeathHook | undefined {
  const { mode } = ctx;
  return mode.onUnsavedDeath ? (state, seatId) => mode.onUnsavedDeath!(state, seatId) : undefined;
}

// Every seat that showed its first General in this step (`before` to `after`) gets its allegiance from
// the mode, in seat order.
function withAllegiance(before: GameState, after: GameState, ctx: EngineContext): GameState {
  const decide = ctx.mode.decideAllegiance;
  if (!decide) return after;
  const shown = (seat: GameState['seats'][number]) => !!seat.generals && anyRevealed(seat.generals);
  let current = after;
  for (const seat of after.seats) {
    if (seat.allegiance || !shown(seat) || shown(before.seats.find((s) => s.id === seat.id) ?? seat)) continue;
    const allegiance = decide(current, seat);
    current = { ...current, seats: current.seats.map((s) => (s.id === seat.id ? { ...s, allegiance } : s)) };
  }
  return current;
}

function askRevealBlocked(state: GameState, ask: Extract<Effect, { kind: 'AskUseEffect' }>, ctx: EngineContext): boolean {
  if (ask.owner.kind !== 'general') return false;
  const seat = state.seats.find((s) => s.id === ask.owner.seatId);
  if (!seat?.generals || !isInPlay(seat) || seat.generals[ask.owner.slot]?.revealed !== false || heldByPlayer(seat, ask.owner.slot, ask.owner.skillId)) return false;
  return revealBlockedFor(state, seat.id, ctx.registry);
}

// Whether `ask` is about a skill of a General removed while the ask waited. A skill gained in that place is still held, and one
// that acts after its General's removal (SkillDefinition.afterRemoval) is still asked about.
function askerRemoved(state: GameState, ask: Extract<Effect, { kind: 'AskUseEffect' }>, ctx: EngineContext): boolean {
  if (ask.owner.kind !== 'general') return false;
  const { seatId, slot, skillId } = ask.owner;
  const seat = state.seats.find((s) => s.id === seatId);
  return !!seat?.generals?.[slot]?.removed && !skillOf(state, ask.owner, ctx.registry) && !skillsAfterRemoval(seat, slot, ctx.registry).some((s) => s.id === skillId);
}

// Fire or thunder damage records its original amount before the target's own
// before-triggers change it: a chain passes that amount on.
function withBase(effect: Effect): Effect {
  if (effect.kind !== 'DamageEffect' || effect.damage.nature === 'normal' || effect.damage.base !== undefined) return effect;
  return { ...effect, damage: { ...effect.damage, base: effect.damage.amount } };
}

// The wave a damage starts: it unchained its target (fire or thunder damage
// actually dealt to a chained seat) and was not itself passed along a chain.
// It reaches the other living chained seats, in turn order after the target.
function chainWave(state: GameState, effect: Extract<Effect, { kind: 'DamageEffect' }>, events: GameEvent[]): Effect[] {
  const { damage } = effect;
  if (damage.chained || damage.target.kind !== 'seat') return [];
  const seatId = damage.target.seatId;
  const unchained = (events as EngineEvent[]).some((e) => e.kind === 'ChainToggledEvent' && e.seatId === seatId && !e.chained);
  if (!unchained) return [];
  const remaining = chainWaveOrder(state, seatId);
  return remaining.length > 0 ? [{ kind: 'ChainPropagationEffect', damage, remaining }] : [];
}

// Cards that just left an equip zone: each one's onUnequip runs for its former
// wearer, after the moves' own after-triggers (Silver Lion's parting heal). A
// trigger can't do this: once the card has left, its triggers aren't gathered.
function unequipFollowUps(before: GameState, after: GameState, events: GameEvent[], registry: ContentRegistry): QueueItem[] {
  const followUps: QueueItem[] = [];
  for (const event of events as EngineEvent[]) {
    if (event.kind !== 'CardMovedEvent') continue;
    const from = before.zones.find((z) => z.id === event.fromZoneId);
    if (from?.kind !== 'equip' || !from.ownerSeatId) continue;
    const card = after.zones.flatMap((z) => z.cards).find((c) => c.instanceId === event.cardInstanceId);
    const definition = card && registry.cards.get(card.definitionId);
    if (definition?.onUnequip) {
      followUps.push(...(definition.onUnequip(after, { seatId: from.ownerSeatId, cardInstanceId: event.cardInstanceId }) as QueueItem[]));
    }
  }
  return followUps;
}

interface UseOptions {
  targets: Target[];
  // The window this use answers; absent for a play.
  respondTo?: PendingResponse;
  // Counted toward per-turn limits (turn.cardPlays): a proactive play.
  counted: boolean;
  // Played by an ability, outside the Play Phase's limits.
  free?: boolean;
}

// What an answer to `pending` answered, for the log.
function inResponseToOf(pending: PendingResponse): NonNullable<CardPlayedEvent['inResponseTo']> {
  const reason = pending.reason;
  if (reason?.kind === 'wuxie') {
    return {
      seatId: reason.toolUserSeatId,
      ...(reason.tool.physical[0] ? { cardInstanceId: reason.tool.physical[0].instanceId } : {}),
      ...(reason.target.kind === 'seat' ? { targetSeatId: reason.target.seatId } : {}),
    };
  }
  if (reason?.kind === 'counter-wuxie') return { seatId: reason.wuxieSeatId, counters: true };
  if (reason?.kind === 'card-effect') {
    return { seatId: reason.userSeatId, ...(reason.card.physical[0] ? { cardInstanceId: reason.card.physical[0].instanceId } : {}) };
  }
  // The hit a pass leads to: the effect itself, or the window's `outcome` when the effect is a step on the way (a Lord's helper copy).
  const hit = pending.context.effect.kind === 'DamageEffect' ? pending.context.effect : pending.outcome?.kind === 'DamageEffect' ? pending.outcome : null;
  const answered = hit ? hit.damage : null;
  return {
    ...(answered?.source?.kind === 'seat' ? { seatId: answered.source.seatId } : {}),
    ...(answered?.cause?.cardInstanceId ? { cardInstanceId: answered.cause.cardInstanceId } : {}),
    ...(reason?.kind === 'dying' ? { dyingSeatId: reason.seatId } : {}),
  };
}

// One card used, as itself or as what a conversion made it: logs the
// CardPlayedEvent, then queues the physical cards' trip to the discard pile,
// the event's after-triggers, the card's own effects and, for an answer, what
// the window says answering leads to. The caller has checked legality.
function useCard(state: GameState, seatId: string, used: UsedCard, options: UseOptions, ctx: EngineContext): ResolveResult {
  const definition = lookupCard(ctx.registry, used.as);
  const pending = options.respondTo;
  const event: CardPlayedEvent = {
    kind: 'CardPlayedEvent',
    seatId,
    card: used,
    targets: options.targets,
    ...(pending ? { inResponseTo: inResponseToOf(pending) } : {}),
  };
  const afterLog = logged(pending ? { ...state, pendingResponse: null } : state, [event]);
  const cardInstanceId = used.physical[0]?.instanceId ?? '';
  // While a skill holds REWRITE_TARGETS_FLAG for the turn owner, the next Basic or non-delay Tool they play with chosen targets
  // resolves later (PlayCardEffectsEffect, after the card's triggers), so a trigger may rewrite its targets.
  const rewritable =
    !pending &&
    options.targets.length > 0 &&
    seatId === afterLog.turn.ownerSeatId &&
    !!afterLog.turn.flags?.[REWRITE_TARGETS_FLAG] &&
    (definition.category === 'basic' || (definition.category === 'tool' && !definition.delayed));
  const effects = rewritable
    ? ([{ kind: 'PlayCardEffectsEffect', seatId, card: used, targets: options.targets, ...(options.free ? { free: true as const } : {}) }] as Effect[])
    : (definition.play(
        afterLog,
        {
          seatId,
          cardInstanceId,
          card: used,
          targets: options.targets,
          ...(pending ? { respondingTo: pending.id, answering: pending } : {}),
          ...(options.free ? { free: true } : {}),
        },
        ctx.registry
      ) as Effect[]);
  // Counted when played, for per-turn limits, whatever happens next.
  const plays = afterLog.turn.cardPlays ?? {};
  const counted: GameState = options.counted
    ? { ...afterLog, turn: { ...afterLog.turn, cardPlays: { ...plays, [used.as]: (plays[used.as] ?? 0) + 1 } } }
    : afterLog;
  // Every card the turn owner uses, answers included (Self-Restraint).
  const ownerUses = counted.turn.ownerUses ?? {};
  const tallied: GameState =
    seatId === counted.turn.ownerSeatId ? { ...counted, turn: { ...counted.turn, ownerUses: { ...ownerUses, [used.as]: (ownerUses[used.as] ?? 0) + 1 } } } : counted;
  // A used card leaves the hand at once, so it can't be reused mid-resolution.
  // Equipment and delayed Tools played as themselves are placed by their own play().
  // Equipment and delayed Tools played (not answered) place their own card,
  // a converted delayed Tool included (it lies there as what it was used as).
  const placesItself = !pending && (definition.category === 'equipment' || !!definition.delayed);
  const discardPileId = requireZoneOfKind(state.zones, 'discardPile').id;
  const leaveHand: Effect[] = placesItself
    ? []
    : used.physical.map((c) => ({ kind: 'MoveCardEffect', cardInstanceId: c.instanceId, toZoneId: discardPileId }));
  // The opening card's say in what the answer leads to (e.g. a Duel turning back).
  const fromSource = pending?.sourceCard
    ? ((lookupCard(ctx.registry, pending.sourceCard.definitionId).onResponse?.(afterLog, { pending, seatId, cardInstanceId, card: used }, ctx.registry) ?? []) as Effect[])
    : [];
  // A skill's own window: its step hears who answered and with what.
  const fromSkill: Effect[] = pending?.sourceSkill
    ? [{ kind: 'SkillStepEffect', owner: pending.sourceSkill.owner, step: pending.sourceSkill.step, data: { ...pending.sourceSkill.data, answeredBy: seatId, answeredCard: used } }]
    : [];
  // The end of a played Tool's queue items (not of a delayed Tool, which waits to be judged).
  const toolDone: Effect[] = !pending && definition.category === 'tool' && !definition.delayed ? [{ kind: 'ToolResolvedEffect', seatId, tool: used }] : [];
  const followUps = afterTriggerFollowUps(tallied, [event], ctx);
  return {
    state: queueFront(tallied, [...leaveHand, ...followUps, ...effects, ...(pending?.onAnswer ?? []), ...fromSource, ...fromSkill, ...toolDone]),
    events: [event],
  };
}

// What a selection's picks lead to (its continuation).
function continueSelection(state: GameState, selection: PendingSelection, ids: string[], ctx: EngineContext): ResolveResult {
  const then = selection.then;
  switch (then.kind) {
    case 'discard': {
      const discardPileId = requireZoneOfKind(state.zones, 'discardPile').id;
      const moves: Effect[] = ids.map((id) => ({ kind: 'MoveCardEffect', cardInstanceId: id, toZoneId: discardPileId, discard: true as const }));
      return { state: queueFront(state, [...moves, ...(then.then ?? [])]), events: [] };
    }
    case 'card-step':
      return { state: queueFront(state, [{ ...then.step, data: { ...then.step.data, picked: ids } }]), events: [] };
    case 'give': {
      // Who gets the picked cards: one choice, each option a seat.
      const choice: PendingChoice = {
        id: `give-${selection.id}`,
        seatId: selection.seatId,
        reason: selection.reason,
        verb: 'give',
        options: then.toSeatIds.map((seatId) => {
          const seat = state.seats.find((s) => s.id === seatId);
          if (!seat) throw new Error(`Unknown seat: ${seatId}`);
          const moves: Effect[] = ids.map((id) => ({ kind: 'MoveCardEffect', cardInstanceId: id, toZoneId: seat.hand.zoneId }));
          const tally: Effect[] = then.tally ? [{ kind: 'IncrementEffect', scope: 'turn', key: then.tally, by: ids.length }] : [];
          return { id: seatId, shows: { kind: 'seat' as const, seatId }, effects: [...moves, ...tally, ...(then.then ?? [])] };
        }),
      };
      return { state: queueFront(state, [{ kind: 'OpenChoiceEffect', choice }]), events: [] };
    }
    case 'skill-step': {
      const window = then.suspendWindow ? state.pendingResponse : null;
      const step = { ...then.step, data: { ...then.step.data, picked: ids, ...(window ? { window } : {}) } };
      return { state: queueFront(window ? { ...state, pendingResponse: null } : state, [step]), events: [] };
    }
    case 'replace-judgment':
      return {
        state: queueFront(state, [{ kind: 'ReplaceJudgmentEffect', judgment: then.judgment, withCardInstanceId: ids[0], owner: then.owner, abilityId: then.abilityId, ...(then.oldTo ? { oldTo: then.oldTo } : {}) }]),
        events: [],
      };
    case 'use-card': {
      const cards = ids.map((id) => {
        const card = state.zones.flatMap((z) => z.cards).find((c) => c.instanceId === id);
        if (!card) throw new Error(`Card ${id} is in no zone`);
        return card;
      });
      const used = then.as ? usedCardFrom(cards, then.as, then.via) : usedCardOf(cards[0], ctx.registry);
      const respondTo = then.respondTo ? state.pendingResponse : null;
      if (then.respondTo && respondTo?.id !== then.respondTo) throw new Error(`Window ${then.respondTo} is no longer open`);
      return useCard(
        state,
        selection.seatId,
        used,
        { targets: then.targets, ...(respondTo ? { respondTo } : {}), counted: then.counted, ...(then.free ? { free: true } : {}) },
        ctx
      );
    }
  }
}

// An offered use of a General's skill.
function useGeneralSkill(state: GameState, seatId: string, owner: GeneralOwner, ctx: EngineContext): ResolveResult {
  // A skill the Lord holds for others is the Lord's, not the user's: it is found on the owner's seat.
  const { skill, needsReveal } = skillsInPlay(state, owner.seatId, ctx.registry).find((s) => sameAbilityOwner(s.owner, owner))!;
  // The use itself: reveal a hidden General (the user's own, never the Lord's), count it per user, log it.
  const spend: Effect[] = [
    ...(needsReveal && owner.seatId === seatId ? [{ kind: 'RevealGeneralEffect' as const, seatId, slot: owner.slot, forAbilityId: owner.skillId }] : []),
    { kind: 'IncrementEffect', scope: 'turn', key: abilityUseKeyFor(owner, seatId), by: 1 },
    { kind: 'AbilityUsedEffect', owner, abilityId: owner.skillId, outcome: 'used' },
    ...skillTokenPayment(state, owner),
  ];
  return startUse(state, owner.skillId, spend, skill.active!.start(state, { seatId, owner }, ctx.registry) as Effect[]);
}

// An offered use of a worn card's ability.
function useWornAbility(state: GameState, seatId: string, owner: EquipmentOwner, ctx: EngineContext): ResolveResult {
  const { definitionId, ability } = usableWornAbilities(state, seatId, ctx.registry).find((w) => sameAbilityOwner(w.owner, owner))!;
  const spend: Effect[] = [
    { kind: 'IncrementEffect', scope: 'phase', key: wornUseKey(seatId, definitionId), by: 1 },
    { kind: 'AbilityUsedEffect', owner, abilityId: definitionId, outcome: 'used' },
  ];
  return startUse(state, definitionId, spend, ability.start(state, { seatId, owner }, ctx.registry) as Effect[]);
}

// Logs a gift of marked cards and queues it: the use is counted, the cards change hands, then the giver draws if the receiver makes it.
function giveAllianceCards(state: GameState, action: GiveAllianceCards, ctx: EngineContext): ResolveResult {
  const wrong = validateAllianceGift(state, action, ctx.registry);
  if (wrong) throw new Error(`Seat ${action.seatId} can’t give those cards: ${wrong}`);
  const { seatId, toSeatId, cardInstanceIds } = action;
  const { draws } = allianceGiftPick(state, seatId, ctx.registry)!.receivers.find((r) => r.seatId === toSeatId)!;
  const toZoneId = state.seats.find((s) => s.id === toSeatId)!.hand.zoneId;
  const effects: Effect[] = [
    { kind: 'IncrementEffect', scope: 'phase', key: allianceGiftKey(seatId), by: 1 },
    ...cardInstanceIds.map((cardInstanceId): Effect => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId })),
    ...(draws ? [{ kind: 'DrawCardsEffect' as const, seatId, count: cardInstanceIds.length }] : []),
  ];
  const given: AllianceCardsGivenEvent = { kind: 'AllianceCardsGivenEvent', seatId, toSeatId, count: cardInstanceIds.length };
  return logWithTriggers(queueFront(state, effects), [given], ctx);
}

// Queues what an active ability's start opens, with `spend`: the effects that count and log the use.
function startUse(state: GameState, abilityId: string, spend: Effect[], started: Effect[]): ResolveResult {
  const [first, ...rest] = started;
  // A cancellable first selection: the use happens only once its picks are confirmed.
  if (first?.kind === 'OpenSelectionEffect' && first.selection.onCancel) {
    // Anything queued behind it would run even after a Cancel: what follows
    // the picks belongs in the selection's continuation.
    if (rest.length > 0) throw new Error(`A cancellable first selection must be the only effect of ${abilityId}'s start`);
    const selection = { ...first.selection, onSelect: [...spend, ...(first.selection.onSelect ?? [])] };
    return { state: queueFront(state, [{ ...first, selection }, ...rest]), events: [] };
  }
  // A first ask the skill's holder may decline (Takeover after Soul Position): the use happens only if it is accepted.
  if (first?.kind === 'AskUseEffect' && rest.length === 0) {
    return { state: queueFront(state, [{ ...first, effects: [...spend, ...first.effects] }]), events: [] };
  }
  return { state: queueFront(state, [...spend, ...(first ? [first] : []), ...rest]), events: [] };
}

// What replaces the seat's Main General when it is revealed as the Lord: the Lord General, and the difference between the
// two pairs' max HP. Throws when that is not allowed.
function lordReveal(state: GameState, seat: Seat, slots: readonly string[], registry: ContentRegistry): { generalId: string; hpChange: number } {
  const generals = seat.generals;
  if (!generals?.deputy || !slots.includes('main') || !canBecomeLord(state, seat.id, registry)) throw new Error(`Seat ${seat.id} cannot reveal its Main General as the Lord`);
  const generalId = lordVersionOf(generals.main.generalDefinitionId, registry, state.rules?.addOnPackIds)!;
  // The printed HP: a removed Deputy General's still counts.
  const deputy = lookupGeneral(registry, printedGeneralId(generals.deputy));
  const maxHpWith = (mainId: string) => pairMaxHp(lookupGeneral(registry, mainId), deputy);
  return { generalId, hpChange: maxHpWith(generalId) - maxHpWith(printedGeneralId(generals.main)) };
}

// Validates an action and queues what it leads to. Nothing here resolves an
// effect directly: the caller drains the queue.
function resolveAction(state: GameState, action: Action, ctx: EngineContext): ResolveResult {
  if (state.pendingSelection && action.kind !== 'SelectAction' && action.kind !== 'CancelSelectionAction') {
    throw new Error(`Action ${action.kind} is not legal while a selection is pending`);
  }
  if (state.pendingArrangement && action.kind !== 'ArrangeCardsAction') {
    throw new Error(`Action ${action.kind} is not legal while an arrangement is pending`);
  }
  if (state.pendingChoice && action.kind !== 'ChooseOptionAction') {
    throw new Error(`Action ${action.kind} is not legal while a choice is pending`);
  }
  const windowKind = action.kind === 'UseConversionAction' ? 'RespondAction' : action.kind;
  if (state.pendingResponse && !state.pendingSelection && !state.pendingResponse.allowedActionKinds.includes(windowKind)) {
    throw new Error(`Action ${action.kind} is not legal while a response is pending`);
  }
  if (state.phase === 'GeneralSelection' && action.kind !== 'ChooseGeneralsAction') {
    throw new Error(`Action ${action.kind} is not legal during general selection`);
  }

  switch (action.kind) {
    case 'DrawCardsAction': {
      if (!state.seats.some((s) => s.id === action.seatId)) throw new Error(`Unknown seat: ${action.seatId}`);
      return { state: queueFront(state, [{ kind: 'DrawCardsEffect', seatId: action.seatId, count: action.count }]), events: [] };
    }

    case 'PlayCardAction': {
      const seat = state.seats.find((s) => s.id === action.seatId);
      if (!seat) throw new Error(`Unknown seat: ${action.seatId}`);
      const cardInHand = playableCards(state, seat.id).find((c) => c.instanceId === action.cardInstanceId);
      if (!cardInHand) {
        throw new Error(`Seat ${action.seatId} does not hold card ${action.cardInstanceId}`);
      }
      for (const target of action.targets) {
        if (target.kind === 'seat') {
          const targetSeat = state.seats.find((s) => s.id === target.seatId);
          if (!targetSeat || !isInPlay(targetSeat)) {
            throw new Error(`Illegal target seat: ${target.seatId}`);
          }
        }
      }
      if (state.phase !== 'Play' || state.turn.ownerSeatId !== action.seatId) {
        throw new Error('Cards can only be played during your Play phase');
      }
      if (!targetsAllowed(state, action.seatId, action.cardInstanceId, cardInHand.definitionId, action.targets, ctx.registry)) {
        throw new Error(`Card ${cardInHand.definitionId} cannot be played with those targets`);
      }
      if (playBarred(state, action.seatId, cardInHand, action.targets, ctx.registry)) {
        throw new Error(`Card ${cardInHand.definitionId} cannot be played as itself now`);
      }
      return useCard(state, action.seatId, usedCardOf(cardInHand, ctx.registry), { targets: action.targets, counted: true }, ctx);
    }

    case 'PassAction': {
      const pending = state.pendingResponse;
      if (!pending || pending.id !== action.pendingResponseId) {
        throw new Error(`No matching pending response: ${action.pendingResponseId}`);
      }
      // Only windows asked whatever the seat holds announce a pass, and only under the rule.
      const passed: ResponsePassedEvent[] = state.rules?.logPasses && pending.announcePass
        ? [{ kind: 'ResponsePassedEvent', seatId: action.seatId, pendingResponseId: pending.id, ...(pending.allowedCardIds ? { allowedCardIds: pending.allowedCardIds } : {}) }]
        : [];
      return { state: queueFront(logged({ ...state, pendingResponse: null }, passed), [pending.context.effect]), events: passed };
    }

    case 'RespondAction': {
      const pending = state.pendingResponse;
      if (!pending || pending.id !== action.pendingResponseId) {
        throw new Error(`No matching pending response: ${action.pendingResponseId}`);
      }
      if (action.seatId !== pending.respondingSeatId) {
        throw new Error(`Seat ${action.seatId} is not the responder for ${action.pendingResponseId}`);
      }
      const seat = state.seats.find((s) => s.id === action.seatId);
      if (!seat) throw new Error(`Unknown seat: ${action.seatId}`);
      const cardInHand = playableCards(state, seat.id, pending).find((c) => c.instanceId === action.cardInstanceId);
      if (!cardInHand) {
        throw new Error(`Seat ${action.seatId} does not hold card ${action.cardInstanceId}`);
      }
      if ((pending.allowedCardIds && !answersAs(cardInHand.definitionId, pending.allowedCardIds, ctx.registry)) || !answerConditionMet(state, pending, action.seatId, cardInHand.definitionId, ctx.registry) || cardBarredAsSelf(state, action.seatId, cardInHand, ctx.registry)) {
        throw new Error(`Card ${cardInHand.definitionId} is not a legal response here`);
      }
      return useCard(state, action.seatId, usedCardOf(cardInHand, ctx.registry), { targets: [], respondTo: pending, counted: false }, ctx);
    }

    case 'EndPhaseAction': {
      if (!state.seats.some((s) => s.id === action.seatId)) throw new Error(`Unknown seat: ${action.seatId}`);
      if (state.turn.ownerSeatId !== action.seatId) {
        throw new Error(`It is not seat ${action.seatId}'s turn`);
      }
      if (state.phase !== 'Play') {
        throw new Error('EndPhaseAction is only legal in the Play phase');
      }
      return enterNextPhase(state, ctx);
    }

    case 'DiscardCardAction': {
      const seat = state.seats.find((s) => s.id === action.seatId);
      if (!seat) throw new Error(`Unknown seat: ${action.seatId}`);
      if (state.phase !== 'Discard' || state.turn.ownerSeatId !== action.seatId) {
        throw new Error('Cards can only be discarded during your Discard phase');
      }
      if (discardOwed(state, action.seatId, ctx.registry) === 0) {
        throw new Error(`Seat ${action.seatId} is within its hand limit and has nothing to discard`);
      }
      const handZone = state.zones.find((z) => z.id === seat.hand.zoneId);
      if (!handZone?.cards.some((c) => c.instanceId === action.cardInstanceId)) {
        throw new Error(`Seat ${action.seatId} does not hold card ${action.cardInstanceId}`);
      }
      const discardPile = requireZoneOfKind(state.zones, 'discardPile');
      const left = state.turn.discardsLeft;
      const owing: GameState = left === undefined ? state : { ...state, turn: { ...state.turn, discardsLeft: Math.max(0, left - 1) } };
      return { state: queueFront(owing, [{ kind: 'MoveCardEffect', cardInstanceId: action.cardInstanceId, toZoneId: discardPile.id, discard: true }]), events: [] };
    }

    case 'ConfirmRevealsAction': {
      const seat = state.seats.find((s) => s.id === action.seatId);
      if (!seat) throw new Error(`Unknown seat: ${action.seatId}`);
      if (state.phase !== 'Start' || !state.turn.startWindow || state.turn.ownerSeatId !== action.seatId) throw new Error('Generals can only be revealed in the Start window of your turn');
      if (action.slots.length > 0 && revealBlockedFor(state, action.seatId, ctx.registry)) throw new Error(`Seat ${action.seatId} cannot reveal a General now`);
      const hidden = hiddenSlots(state, action.seatId);
      if (new Set(action.slots).size !== action.slots.length || action.slots.some((slot) => !hidden.includes(slot))) throw new Error(`Seat ${action.seatId} cannot reveal ${action.slots.join(', ')}`);
      const lord = action.asLord ? lordReveal(state, seat, action.slots, ctx.registry) : undefined;
      // The reveals first, then Start (so a revealed General takes part in it). A Lord comes before his Deputy General, so
      // nothing about him waits in the queue where other seats could read it.
      const slots = lord ? (['main', 'deputy'] as const).filter((slot) => action.slots.includes(slot)) : action.slots;
      const reveals = slots.map((slot): Effect => ({ kind: 'RevealGeneralEffect', seatId: action.seatId, slot, ...(lord && slot === 'main' ? { lord } : {}) }));
      return { state: queueFront(state, [...reveals, { kind: 'EnterStartPhaseEffect' }]), events: [] };
    }

    case 'ChooseGeneralsAction': {
      // applyGeneralChoice logs its own event.
      const { state: chosen, event } = applyGeneralChoice(state, action, ctx.registry);
      const choiceFollowUps = afterTriggerFollowUps(chosen, [event], ctx);
      if (chosen.generalSelection !== null) return { state: queueFront(chosen, choiceFollowUps), events: [event] };
      // The last seat has chosen: turn 1 begins at Start, after its owner's
      // Start window if one opens (as in enterNextPhase).
      if (startWindowOpens(chosen, chosen.turn.ownerSeatId, ctx.registry)) {
        const waiting: GameState = { ...chosen, turn: { ...chosen.turn, startWindow: true } };
        return { state: queueFront(waiting, choiceFollowUps), events: [event] };
      }
      const phaseEvent: PhaseChangedEvent = { kind: 'PhaseChangedEvent', seatId: chosen.turn.ownerSeatId, phase: chosen.phase };
      const entered = logged(chosen, [phaseEvent]);
      return {
        state: queueFront(entered, [...choiceFollowUps, ...afterTriggerFollowUps(entered, [phaseEvent], ctx)]),
        events: [event, phaseEvent],
      };
    }

    case 'ChooseOptionAction': {
      const choice = state.pendingChoice;
      if (!choice || choice.id !== action.choiceId) throw new Error(`No matching pending choice: ${action.choiceId}`);
      if (action.seatId !== choice.seatId) throw new Error(`Seat ${action.seatId} is not the chooser for ${action.choiceId}`);
      const option = choice.options.find((o) => o.id === action.optionId);
      if (!option) throw new Error(`Choice ${action.choiceId} has no option ${action.optionId}`);
      if (option.disabled) throw new Error(`Choice ${action.choiceId} option ${action.optionId} is disabled`);
      const { pendingChoice: _settled, ...cleared } = state;
      const event: ChoiceMadeEvent = choice.secret
        ? { kind: 'ChoiceMadeEvent', seatId: action.seatId, reason: choice.reason, verb: choice.verb, shows: { kind: 'label', text: '' }, secret: true }
        : { kind: 'ChoiceMadeEvent', seatId: action.seatId, reason: choice.reason, verb: choice.verb, shows: option.shows };
      const made = logged(cleared, [event]);
      return { state: queueFront(made, [...afterTriggerFollowUps(made, [event], ctx), ...option.effects]), events: [event] };
    }

    case 'SelectAction': {
      const error = validateSelection(state, action);
      if (error) throw new Error(error);
      const selection = state.pendingSelection!;
      const { pendingSelection: _done, ...cleared } = state;
      // Logged for the history; nothing reacts to it.
      const event: SelectionMadeEvent = { kind: 'SelectionMadeEvent', seatId: action.seatId, reason: selection.reason, of: selection.of, ids: action.ids };
      let current = logged(cleared, [event]);
      const events: GameEvent[] = [event];
      // What confirming does at once (a reveal, a use counted), before the continuation.
      for (const effect of selection.onSelect ?? []) {
        const step = resolveEffect(current, effect, ctx);
        current = step.state;
        events.push(...step.events);
        // A window the selection answers is already open; anything else is new.
        const opened = !!current.pendingChoice || !!current.pendingSelection || !!current.pendingArrangement || current.pendingResponse !== cleared.pendingResponse;
        if (opened) throw new Error(`An onSelect effect of ${selection.id} opened a decision (${effect.kind})`);
      }
      const continued = continueSelection(current, selection, action.ids, ctx);
      return { state: continued.state, events: [...events, ...continued.events] };
    }

    case 'UseConversionAction': {
      const offered = conversionActions(state, action.seatId, ctx.registry).some(
        (a) =>
          a.via.conversionId === action.via.conversionId &&
          sameAbilityOwner(a.via.owner, action.via.owner) &&
          a.pendingResponseId === action.pendingResponseId &&
          // A template: any targets within its pick.
          (a.pickTargets ? fitsPick(a.pickTargets, action.targets) : sameValue(a.targets, action.targets))
      );
      if (!offered) throw new Error(`Seat ${action.seatId} can’t use that conversion now`);
      const owned = conversionsOf(state, action.seatId, ctx.registry).find(
        (o) => o.conversion.id === action.via.conversionId && sameAbilityOwner(o.owner, action.via.owner)
      )!;
      if (!action.pendingResponseId && playConversionCards(state, action.seatId, owned.conversion, action.targets, ctx.registry).length < cardsNeeded(owned.conversion, state, action.seatId)) {
        throw new Error(`Seat ${action.seatId} has too few cards for that conversion at those targets`);
      }
      // A conversion of no cards: no selection, the cost is paid and the card made at once.
      const cardCount = cardsNeeded(owned.conversion, state, action.seatId);
      if (cardCount === 0) {
        const pending = action.pendingResponseId ? state.pendingResponse : null;
        if (action.pendingResponseId && pending?.id !== action.pendingResponseId) throw new Error(`Window ${action.pendingResponseId} is no longer open`);
        const reveal: Effect[] =
          owned.needsReveal && owned.owner.kind === 'general'
            ? [{ kind: 'RevealGeneralEffect', seatId: action.seatId, slot: owned.owner.slot, forAbilityId: owned.abilityId }]
            : [];
        const made = usedCardFrom([], owned.conversion.as, { owner: owned.owner, abilityId: owned.abilityId, conversionId: owned.conversion.id });
        // The card is used now (an answer closes its window); the cost and any reveal resolve ahead of what it does.
        const usedNow = useCard(state, action.seatId, made, { targets: action.targets, counted: !action.pendingResponseId, ...(pending ? { respondTo: pending } : {}) }, ctx);
        return { state: queueFront(usedNow.state, [...reveal, ...(owned.conversion.cost?.(state, action.seatId, owned.owner) ?? [])]), events: usedNow.events };
      }
      // A play may only use cards whose leaving keeps its targets legal.
      const eligible = action.pendingResponseId ? conversionCards(state, action.seatId, owned.conversion, ctx.registry) : playConversionCards(state, action.seatId, owned.conversion, action.targets, ctx.registry);
      const barred = barredPicks(state, action.seatId, eligible, ctx.registry);
      const selection: PendingSelection = {
        id: `convert-${owned.conversion.id}-${action.seatId}-${state.log.length}`,
        seatId: action.seatId,
        reason: { kind: 'ability', owner: owned.owner, abilityId: owned.abilityId },
        of: 'cards',
        eligibleIds: eligible.map((c) => c.instanceId),
        min: cardCount,
        max: cardCount,
        ...(owned.conversion.sameSuit ? { sameSuit: true as const } : {}),
        ...(barred.length > 0 ? { barred } : {}),
        then: {
          kind: 'use-card',
          as: owned.conversion.as,
          via: { owner: owned.owner, abilityId: owned.abilityId, conversionId: owned.conversion.id },
          targets: action.targets,
          ...(action.pendingResponseId ? { respondTo: action.pendingResponseId } : {}),
          counted: !action.pendingResponseId,
        },
        // Cancel: back where the seat was (its Play Phase, or the open window).
        onCancel: [],
      };
      // A deferred conversion: the owning skill's step decides what the card does.
      if (owned.conversion.deferred) {
        if (owned.owner.kind !== 'general') throw new Error(`Only a General's skill may defer a conversion (${owned.conversion.id})`);
        const step = {
          kind: 'SkillStepEffect' as const,
          owner: owned.owner,
          step: 'deferred',
          data: { as: owned.conversion.as, conversionId: owned.conversion.id, targets: action.targets },
        };
        selection.then = { kind: 'skill-step', step, ...(action.pendingResponseId ? { suspendWindow: true as const } : {}) };
      }
      // A hidden General's conversion reveals it once the cards are confirmed.
      const reveal: Effect[] =
        owned.needsReveal && owned.owner.kind === 'general'
          ? [{ kind: 'RevealGeneralEffect', seatId: action.seatId, slot: owned.owner.slot, forAbilityId: owned.abilityId }]
          : [];
      return { state: { ...state, pendingSelection: reveal.length ? { ...selection, onSelect: reveal } : selection }, events: [] };
    }

    case 'ArrangeCardsAction': {
      const error = validateArrangement(state, action);
      if (error) throw new Error(error);
      const arrangement = state.pendingArrangement!;
      const { pendingArrangement: _done, ...cleared } = state;
      const drawPile = requireZoneOfKind(state.zones, 'drawPile');
      const inPile = (id: string) => {
        const found = drawPile.cards.find((c) => c.instanceId === id);
        if (!found) throw new Error(`Card ${id} is no longer in the draw pile`);
        return found;
      };
      const rest = drawPile.cards.filter((c) => !arrangement.cardInstanceIds.includes(c.instanceId));
      // The cards taken lie on top until their moves, next in the queue, bring them to the hand.
      const { taken } = action;
      const zones = state.zones.map((z) => (z.id === drawPile.id ? { ...z, cards: [...(taken ?? []).map(inPile), ...action.top.map(inPile), ...rest, ...action.bottom.map(inPile)] } : z));
      const event: ArrangementMadeEvent = {
        kind: 'ArrangementMadeEvent', seatId: action.seatId, reason: arrangement.reason, top: action.top.length, bottom: action.bottom.length, ...(taken ? { taken: taken.length } : {}),
      };
      const made = logWithTriggers({ ...cleared, zones }, [event], ctx);
      if (!taken) return made;
      const toZoneId = state.seats.find((s) => s.id === action.seatId)!.hand.zoneId;
      return { ...made, state: queueFront(made.state, taken.map((cardInstanceId): Effect => ({ kind: 'MoveCardEffect', cardInstanceId, toZoneId, onlyFrom: drawPile.id }))) };
    }

    case 'UseSkillAction': {
      const offered = activeSkillActions(state, action.seatId, ctx.registry).some((a) => sameAbilityOwner(a.owner, action.owner));
      if (!offered) throw new Error(`Seat ${action.seatId} can’t use that skill now`);
      return action.owner.kind === 'general' ? useGeneralSkill(state, action.seatId, action.owner, ctx) : useWornAbility(state, action.seatId, action.owner, ctx);
    }

    case 'GiveAllianceCardsAction':
      return giveAllianceCards(state, action, ctx);

    case 'CancelSelectionAction': {
      const selection = state.pendingSelection;
      if (!selection || selection.id !== action.selectionId) throw new Error(`No matching pending selection: ${action.selectionId}`);
      if (action.seatId !== selection.seatId) throw new Error(`Seat ${action.seatId} is not the selector for ${selection.id}`);
      if (!selection.onCancel) throw new Error(`Selection ${selection.id} can’t be cancelled`);
      const { pendingSelection: _done, ...cleared } = state;
      return { state: queueFront(cleared, selection.onCancel), events: [] };
    }

    case 'AcknowledgeJudgmentAction': {
      const view = state.judgmentView;
      if (!awaitsAcknowledgement(view)) throw new Error('No settled judgment to acknowledge');
      const { judgmentView: _closed, ...rest } = state;
      const acknowledged: EngineEvent = { kind: 'JudgmentAcknowledgedEvent', seatId: action.seatId, ...(action.by ? { by: action.by } : {}), source: action.timeout ? 'timeout' : 'close' };
      const judgment = { seatId: view!.seatId, reader: view!.reader, card: view!.card, ...(view!.data ? { data: view!.data } : {}) };
      // A chain that has ended was read when each of its cards was; closing it only closes the popup.
      const next = view!.ended ? { ...rest, log: [...rest.log, acknowledged] } : queueFront({ ...rest, log: [...rest.log, acknowledged] }, [{ kind: 'JudgmentResolveEffect', judgment }]);
      return { state: next, events: [acknowledged] };
    }

    default:
      throw new Error(`Action kind not yet handled by resolve(): ${(action as Action).kind}`);
  }
}
