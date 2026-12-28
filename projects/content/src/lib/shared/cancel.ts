import type { CardPlayedEvent, CardUse, ContentRegistry, Effect, GameState, GeneralOwner, SkillTrigger, UsedCard } from 'engine';
import { lookupCard, sameValue, usedCardKey } from 'engine';
import { actedOn, askAtStep, atStep, CardStep } from './steps';
import { ask, discardMoves, on, skillStep, used } from './skills';

type ToolOnTarget = Extract<Effect, { kind: 'ToolOnTargetEffect' }>;

// Whether the owner's skill cancels `card`, used by `userSeatId`, for the owner's seat.
export type CancelsCard = (state: GameState, card: UsedCard, userSeatId: string, ownerSeatId: string, registry: ContentRegistry) => boolean;

// The step a delayed Tool is placed at (shared/delayed.ts): before it lies in the target's judgment area.
export const DELAYED_PLACE_STEP = 'delayed-place';
// The step a Sha is aimed at a target (cards/sha.ts): before any ability reacts to it targeting that seat.
export const SHA_AIMED_STEP = 'sha-aimed';

// The log line of a cancelled card: the owner's skill made the user's card have no effect.
const cancelled = (owner: GeneralOwner, card: UsedCard, userSeatId: string): Effect => used(owner, 'no-effect', userSeatId, card.as);

// A compulsory skill that cancels cards aimed at its owner's seat (Kingdom Wars Empty City, Humility and
// Behind the Curtain): the seat may be chosen, the card is used (and counts toward any limit), but it has
// no effect on that seat and is wasted. A Sha stops where it is aimed, before abilities react to the
// target; a Tool before its Wuxie check; a delayed Tool before it is placed, and goes to the discard pile.
export function cancelsCardsOnOwner(cancels: CancelsCard): SkillTrigger[] {
  const aimedAtOwner = (state: GameState, card: UsedCard, userSeatId: string, targetSeatId: string, owner: GeneralOwner, registry: ContentRegistry) =>
    targetSeatId === owner.seatId && userSeatId !== owner.seatId && cancels(state, card, userSeatId, owner.seatId, registry);
  const atOwnerStep = (step: string, effect: (state: GameState, step: CardStep, owner: GeneralOwner) => Effect[]) =>
    atStep([step], {
      condition: (state, s, owner, registry) => owner.kind === 'general' && aimedAtOwner(state, s.card, s.userSeatId, s.target.seatId, owner, registry),
      effect: (state, s, owner) => effect(state, s, owner as GeneralOwner),
    });
  // Declared for bots (rule A2): the same test as `aimedAtOwner`, from a use of the card.
  const stops = (state: GameState, use: CardUse, ownerSeatId: string, registry: ContentRegistry) =>
    use.targetSeatId === ownerSeatId && use.userSeatId !== ownerSeatId && cancels(state, use.card, use.userSeatId, ownerSeatId, registry);
  const triggers = [
    atOwnerStep(SHA_AIMED_STEP, (_state, step, owner) => [cancelled(owner, step.card, step.userSeatId)]),
    atOwnerStep(DELAYED_PLACE_STEP, (state, step, owner) => [
      cancelled(owner, step.card, step.userSeatId),
      ...discardMoves(state, step.card.physical.map((c) => c.instanceId)),
    ]),
    on<ToolOnTarget>('before:ToolOnTargetEffect', {
      condition: (state, effect, owner, registry) => effect.target.kind === 'seat' && aimedAtOwner(state, effect.tool, effect.userSeatId, effect.target.seatId, owner, registry),
      effect: (_state, effect, owner) => [cancelled(owner, effect.tool, effect.userSeatId)],
    }),
  ];
  return triggers.map((trigger) => ({ ...trigger, stops }));
}

// A card used at one target, before it does anything there. `waiting`: what it will do there, still queued as it stands here.
export interface OnlyTargetUse {
  card: UsedCard;
  target: string;
  waiting: Effect;
}

// The only target of a Basic or Tool card just used, read as it is used: a card with a single target then, though it may have named
// none (Peach, Draw Two and Lightning target their user, a rescue the dying player, an area Tool everyone it reaches). Null for any
// other card, for one that answers without a target (Shan, Wuxie), and for a Sha, whose targets are aimed at one by one (SHA_AIMED_STEP).
function onlyTargetOf(state: GameState, event: CardPlayedEvent, registry: ContentRegistry): OnlyTargetUse | null {
  const { card, seatId } = event;
  const definition = lookupCard(registry, card.as);
  if (card.as === 'sha' || definition.category === 'equipment') return null;
  if (event.inResponseTo) {
    // The dying round heals, not the card: applyDying queues this same effect behind the answer.
    const dying = event.inResponseTo.dyingSeatId;
    return dying ? { card, target: dying, waiting: { kind: 'HealEffect', target: { kind: 'seat', seatId: dying }, amount: 1 } } : null;
  }
  const effects = definition.play(state, { seatId, cardInstanceId: card.physical[0]?.instanceId ?? '', card, targets: event.targets }, registry) as Effect[];
  // A Tool may do more around its targets (Harvest, Lure Tiger): only its one target's part is cancelled.
  const aimed = definition.category === 'tool' && !definition.delayed ? effects.filter((e) => e.kind === 'ToolOnTargetEffect') : effects;
  if (aimed.length !== 1) return null;
  const [waiting] = aimed;
  return { card, target: waiting.kind === 'ToolOnTargetEffect' || waiting.kind === 'CardStepEffect' ? waiting.target.seatId : seatId, waiting };
}

// Whether the Sha of `step` had one target when it was used, read off the log: what it was played at, or no target named when it
// answers for one (Coerce, Instigate). A moved Sha keeps the answer of its use.
function shaHadOneTarget(state: GameState, step: CardStep): boolean {
  const key = usedCardKey(step.card);
  for (let i = state.log.length - 1; i >= 0; i--) {
    const e = state.log[i];
    if (e.kind === 'CardPlayedEvent' && e.seatId === step.userSeatId && e.card.as === step.card.as && usedCardKey(e.card) === key) return e.targets.length <= 1;
  }
  return false;
}

// "When a player is the only target of a Basic or Tool card, you may ... to cancel it": the owner is asked before the card does
// anything there, and before Wuxie; a Sha where it is aimed, so once more if it is moved. Use leads to the step `step` of the
// skill with an OnlyTargetUse, the card still waiting in the queue: the step checks its condition again (his reveal may have
// changed it) and cancels with cancelWaiting, or leaves the card to go on. Don't lets it go on, and it is not asked about again.
// Nothing marks the card, so a game without such a skill is the same to the last queued effect.
export function mayCancelOnlyTarget({ step, applies }: { step: string; applies(state: GameState, target: string, owner: GeneralOwner, registry: ContentRegistry): boolean }): SkillTrigger[] {
  const cancelStep = (owner: GeneralOwner, use: OnlyTargetUse) => skillStep(owner, step, { ...use });
  const about = (asked: Effect, card: UsedCard): Effect => ({ ...(asked as Extract<Effect, { kind: 'AskUseEffect' }>), cardId: card.as });
  return [
    atStep([SHA_AIMED_STEP], {
      condition: (state, s, owner, registry) => owner.kind === 'general' && applies(state, s.target.seatId, owner, registry) && shaHadOneTarget(state, s),
      effect: (_state, s, owner) => {
        const waiting = actedOn(s, owner);
        const use = { card: s.card, target: s.target.seatId, waiting };
        return [about(askAtStep(owner, (owner as GeneralOwner).skillId, s, [cancelStep(owner as GeneralOwner, use), waiting]), s.card)];
      },
    }),
    on<CardPlayedEvent>('after:CardPlayedEvent', {
      condition: (state, event, owner, registry) => {
        const use = onlyTargetOf(state, event, registry);
        return !!use && applies(state, use.target, owner, registry);
      },
      effect: (state, event, owner, registry) => {
        const use = onlyTargetOf(state, event, registry)!;
        return [about(ask(owner, [cancelStep(owner, use)], [], use.target), use.card)];
      },
    }),
  ];
}

// Whether the card is still to do its part (nothing else has cancelled it meanwhile).
export const stillWaiting = (state: GameState, use: OnlyTargetUse): boolean => (state.resolutionQueue ?? []).some((item) => sameValue(item, use.waiting));

// Cancels it: its part never comes. A delayed Tool, not placed yet, goes to the discard pile.
export function cancelWaiting(state: GameState, use: OnlyTargetUse, registry: ContentRegistry): Effect[] {
  const { card } = use;
  return [{ kind: 'DropQueuedEffect', effect: use.waiting }, ...(lookupCard(registry, card.as).delayed ? discardMoves(state, card.physical.map((c) => c.instanceId)) : [])];
}
