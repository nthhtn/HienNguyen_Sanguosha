import type { Effect, GameState, GeneralOwner, Kingdom, PendingResponse, SkillTrigger } from 'engine';
import { answerConditionMet, answeringConversions, answersAs, livingSeatOrderFrom } from 'engine';
import { seatForce } from './force';
import { isLiving, on } from './skills';

type OpenResponse = Extract<Effect, { kind: 'OpenResponseEffect' }>;

// What the Lord's skills Escort and Fierce General add to a window that asks the Lord for a card: the other
// seats of his Force may answer for him. The window is copied, in turn order from the Lord, once for each
// seat of the Force that holds a matching card (as Wuxie's windows are, WuxieCheckEffect.order). A pass
// opens the next copy, and the last one's pass runs the original effect. Every copy keeps what the window
// carries, so an answer settles it as the Lord's own would.
const CHAIN_KEY = 'lordChain';

// The effect that runs when nobody answers: the window's own, or, down a chain, the one the Lord's window had.
export function originalEffectOf(pending: PendingResponse): Effect {
  return (pending.data?.[CHAIN_KEY] as { original: Effect } | undefined)?.original ?? pending.context.effect;
}

// Windows a seat other than the Lord may not answer for him (Coerce's Sha is then the Lord's own at the victim).
const NOT_FOR_HELPERS = new Set(['coerce']);

export function lordAnswerTrigger(options: { cardId: 'shan' | 'sha'; force: Kingdom }): SkillTrigger {
  const { cardId, force } = options;

  const copy = (pending: PendingResponse, seatId: string, original: Effect, next: Effect | null): PendingResponse => ({
    ...pending,
    id: `${pending.id}~${seatId}`,
    respondingSeatId: seatId,
    context: { effect: next ?? original },
    data: { ...pending.data, [CHAIN_KEY]: { original } },
  });

  // The seats of the Force, in turn order from the Lord, holding a card (or a conversion) that may answer.
  const helpersOf = (state: GameState, pending: PendingResponse, owner: GeneralOwner, registry: Parameters<typeof answersAs>[2]): string[] =>
    livingSeatOrderFrom(state, owner.seatId)
      .slice(1)
      .filter((seatId) => {
        if (seatForce(state, seatId, registry!) !== force) return false;
        const window = copy(pending, seatId, pending.context.effect, null);
        const seat = state.seats.find((s) => s.id === seatId)!;
        const hand = state.zones.find((z) => z.id === seat.hand.zoneId)?.cards ?? [];
        return (
          hand.some((c) => answersAs(c.definitionId, [cardId], registry) && answerConditionMet(state, window, seatId, c.definitionId, registry)) ||
          answeringConversions(state, seatId, [cardId], registry!, { revealedOnly: true }).some((o) => answerConditionMet(state, window, seatId, o.conversion.as, registry))
        );
      });

  const applies = (state: GameState, effect: OpenResponse, owner: GeneralOwner) => {
    const pending = effect.pendingResponse;
    return (
      pending.respondingSeatId === owner.seatId &&
      !pending.data?.[CHAIN_KEY] &&
      !!pending.allowedCardIds?.includes(cardId) &&
      !NOT_FOR_HELPERS.has(pending.sourceCard?.definitionId ?? '') &&
      isLiving(state, owner.seatId)
    );
  };

  return on<OpenResponse>('before:OpenResponseEffect', {
    condition: (state, effect, owner, registry) => applies(state, effect, owner) && helpersOf(state, effect.pendingResponse, owner, registry).length > 0,
    effect: (state, effect, owner, registry) => {
      const pending = effect.pendingResponse;
      const original = pending.context.effect;
      const helpers = helpersOf(state, pending, owner, registry);
      const open = (i: number): Effect => ({
        kind: 'OpenResponseEffect',
        pendingResponse: copy(pending, helpers[i], original, i + 1 < helpers.length ? open(i + 1) : null),
      });
      // The Lord's own window first; passing it asks the first helper.
      return [{ kind: 'OpenResponseEffect', pendingResponse: { ...pending, context: { effect: open(0) }, data: { ...pending.data, [CHAIN_KEY]: { original } } } }];
    },
  });
}
