import type { ContentRegistry, Effect, GameState, GeneralOwner, Kingdom, PendingResponse, SkillDefinition, SkillTrigger } from 'engine';
import { answerConditionMet, answeringConversions, answersAs, livingSeatOrderFrom } from 'engine';
import { seatForce } from './force';
import { isLiving, on, skillStep } from './skills';

type OpenResponse = Extract<Effect, { kind: 'OpenResponseEffect' }>;

// What the Lord's skills Escort and Fierce General add to a window that asks the Lord for a card: the other
// seats of his Force may answer for him. The Lord's window is asked first. Passing it runs a step of the
// skill that opens the next copy of the window for the first seat of the Force, in turn order, that holds a
// matching card at that moment; a pass there runs the next step, and the end of the Force runs the original
// effect. Who holds a card is looked at only when a seat's turn comes, so no state shows it earlier (as
// WuxieCheckEffect.order is filtered one turn at a time). Every copy keeps what the window carries, so an
// answer settles it as the Lord's own would.
const CHAIN_KEY = 'lordChain';
const STEP = 'lord-answer';

// The effect that runs when nobody answers: the window's own, or, down a chain, the one the Lord's window had.
export function originalEffectOf(pending: PendingResponse): Effect {
  return (pending.data?.[CHAIN_KEY] as { original: Effect } | undefined)?.original ?? pending.context.effect;
}

// Windows a seat other than the Lord may not answer for him: Coerce's Sha is then used at a victim by the
// answerer, and a window a skill opened for its own Sha (Instigate, Upheaval) plays the answer at a seat too.
const NOT_FOR_HELPERS = new Set(['coerce']);

interface ChainOptions { cardId: 'shan' | 'sha'; force: Kingdom }

function withoutPassNotice(window: PendingResponse): PendingResponse {
  const { announcePass: _announced, ...rest } = window;
  return rest;
}

// A helper's window is asked only of a seat that holds a matching card, so announcing its pass would tell everyone the
// seat holds one (announcePass is for windows asked whatever the seat holds): the copy leaves it out.
const copyFor = (template: PendingResponse, seatId: string, original: Effect, next: Effect): PendingResponse => ({
  ...withoutPassNotice(template),
  id: `${template.id}~${seatId}`,
  respondingSeatId: seatId,
  context: { effect: next },
  data: { ...template.data, [CHAIN_KEY]: { original } },
});

// Whether `seatId` holds a card (or a conversion) that may answer `window` now.
function holdsAnswer(state: GameState, window: PendingResponse, seatId: string, cardId: string, registry: ContentRegistry): boolean {
  const seat = state.seats.find((s) => s.id === seatId);
  const hand = (seat && state.zones.find((z) => z.id === seat.hand.zoneId)?.cards) ?? [];
  return (
    hand.some((c) => answersAs(c.definitionId, [cardId], registry) && answerConditionMet(state, window, seatId, c.definitionId, registry)) ||
    answeringConversions(state, seatId, [cardId], registry, { revealedOnly: true }).some((o) => answerConditionMet(state, window, seatId, o.conversion.as, registry))
  );
}

// The seats of the Force, living, in turn order from the Lord. Public: it says nothing about what they hold.
const forceSeatsOf = (state: GameState, owner: GeneralOwner, force: Kingdom, registry: ContentRegistry): string[] =>
  livingSeatOrderFrom(state, owner.seatId).slice(1).filter((seatId) => seatForce(state, seatId, registry) === force);

// The seat whose attack the window answers, when what a pass leads to is its damage (the window's `outcome`, or the
// effect that runs on a pass): it is not asked to answer for the Lord against its own attack.
const attackerOf = (pending: PendingResponse, original: Effect): string | undefined => {
  const hit = pending.outcome ?? original;
  return hit.kind === 'DamageEffect' ? hit.damage.source?.seatId : undefined;
};

// The seats of the Force that may be asked to help: all but the attacker.
const helpersOf = (state: GameState, owner: GeneralOwner, force: Kingdom, registry: ContentRegistry, pending: PendingResponse, original: Effect): string[] =>
  forceSeatsOf(state, owner, force, registry).filter((seatId) => seatId !== attackerOf(pending, original));

export function lordAnswerTrigger(options: ChainOptions): SkillTrigger {
  const { cardId, force } = options;
  return on<OpenResponse>('before:OpenResponseEffect', {
    condition: (state, effect, owner, registry) => {
      const pending = effect.pendingResponse;
      return (
        pending.respondingSeatId === owner.seatId &&
        !pending.data?.[CHAIN_KEY] &&
        !!pending.allowedCardIds?.includes(cardId) &&
        !pending.sourceSkill &&
        !NOT_FOR_HELPERS.has(pending.sourceCard?.definitionId ?? '') &&
        isLiving(state, owner.seatId) &&
        // Only when some seat could answer now: otherwise the window is the Lord's alone, unchanged.
        helpersOf(state, owner, force, registry!, pending, pending.context.effect).some((seatId) => holdsAnswer(state, copyFor(pending, seatId, pending.context.effect, pending.context.effect), seatId, cardId, registry!))
      );
    },
    effect: (state, effect, owner, registry) => {
      const pending = effect.pendingResponse;
      const original = pending.context.effect;
      // The hit the window stands for, kept on every copy so a client can still show what a pass leads to.
      const outcome = pending.outcome ?? (original.kind === 'DamageEffect' ? original : undefined);
      // Every window of the chain runs on the quick clock.
      const template: PendingResponse = { ...pending, clock: 'quick', ...(outcome ? { outcome } : {}) };
      const rest = helpersOf(state, owner, force, registry!, pending, original);
      const chain = skillStep(owner, STEP, { template, original, rest });
      // A Lord who holds no card is not asked: the chain starts with the first helper that does.
      if (!holdsAnswer(state, template, owner.seatId, cardId, registry!)) return [chain];
      return [{ kind: 'OpenResponseEffect', pendingResponse: { ...template, context: { effect: chain }, data: { ...template.data, [CHAIN_KEY]: { original } } } }];
    },
  });
}

// The skill's onStep: opens the window for the first seat left in the Force that holds a matching card now,
// or runs the original effect when none is left.
export function lordAnswerStep(options: ChainOptions): NonNullable<SkillDefinition['onStep']> {
  const { cardId } = options;
  return (state, step, registry) => {
    if (step.step !== STEP) return [];
    const template = step.data?.['template'] as PendingResponse;
    const original = step.data?.['original'] as Effect;
    const rest = step.data?.['rest'] as string[];
    const at = rest.findIndex((seatId) => isLiving(state, seatId) && holdsAnswer(state, copyFor(template, seatId, original, original), seatId, cardId, registry));
    if (at === -1) return [original];
    const seatId = rest[at];
    const next = skillStep(step.owner, STEP, { template, original, rest: rest.slice(at + 1) });
    return [{ kind: 'OpenResponseEffect', pendingResponse: copyFor(template, seatId, original, next) }];
  };
}
