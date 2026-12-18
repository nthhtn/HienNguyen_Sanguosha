import type { GameState, CardInstance, CardPlayedEvent, CardsTurnedUpEvent, DamageDealtEvent, Effect, PhaseChangedEvent, SkillDefinition } from 'engine';
import { requireZoneOfKind } from 'engine';
import type { GeneralSkillSet } from './types';
import { ask, choiceOf, discardMoves, draw, handZoneId, heal, isLiving, on, skillStep, used } from '../shared/skills';
import { abilityKey } from '../shared/steps';
import { handOf } from '../shared/queries';

// The OKF 2013 Generals' skills (OKF 2013 rules specs in docs/superpowers/specs/). Every skill acts for the `owner`
// the engine passes in, as the OKF 2011 and 2012 ones do.

type Dying = Extract<Effect, { kind: 'DyingEffect' }>;

// Weigh the Elephant (Cao Chong, may, once per damage event): after he is damaged he turns up the top 4 cards for everyone and
// picks cards one at a time whose ranks (A is 1 up to K is 13) sum to less than 13; a card that would bring the sum to 13 or
// more is greyed, and Done ends the picks. The picked cards go to his hand and the rest are discarded.
const WEIGH_LIMIT = 13;
export const weighTheElephant: SkillDefinition = {
  id: 'weigh-the-elephant',
  triggers: [
    on<DamageDealtEvent>('after:DamageDealtEvent', {
      condition: (state, event, owner) => event.damage.target.kind === 'seat' && event.damage.target.seatId === owner.seatId && isLiving(state, owner.seatId),
      effect: (_state, _event, owner) => [ask(owner, [{ kind: 'RevealToProcessingEffect', count: 4 }, skillStep(owner, 'pick', { sum: 0 })])],
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const processing = requireZoneOfKind(state.zones, 'processing');
    const turnedUp = [...state.log].reverse().find((e): e is CardsTurnedUpEvent => e.kind === 'CardsTurnedUpEvent');
    const here = new Set(processing.cards.map((c) => c.instanceId));
    const left = (turnedUp?.cards ?? []).filter((c) => here.has(c.instanceId));
    if (left.length === 0) return [];
    const sum = (step.data?.['sum'] as number | undefined) ?? 0;
    const toHand = (c: CardInstance): Effect => ({ kind: 'MoveCardEffect', cardInstanceId: c.instanceId, toZoneId: handZoneId(state, owner.seatId), onlyFrom: processing.id });
    const fits = (c: CardInstance) => sum + c.rank < WEIGH_LIMIT;
    if (!isLiving(state, owner.seatId) || !left.some(fits)) return [used(owner, sum > 0 ? 'weighed' : 'none'), ...discardMoves(state, left.map((c) => c.instanceId))];
    const cards = left.map((c) => ({
      id: c.instanceId,
      shows: { kind: 'card' as const, card: c },
      ...(fits(c) ? {} : { disabled: true as const }),
      effects: fits(c) ? [toHand(c), skillStep(owner, 'pick', { sum: sum + c.rank })] : [],
    }));
    const done = { id: 'done', shows: { kind: 'label' as const, text: 'Done' }, effects: [used(owner, sum > 0 ? 'weighed' : 'none'), ...discardMoves(state, left.map((c) => c.instanceId))] };
    return [choiceOf(state, owner, { verb: 'pick', options: [...cards, done] })];
  },
};

// Benevolence (Cao Chong, may): as another seat's dying round starts, if he holds at least 1 hand card, he may give that seat his
// entire hand (equipment stays); he then turns over (a face-down Cao Chong turns face up) and the seat recovers 1 HP. The dying
// round goes on if it is still at 0 HP or below.
export const benevolence: SkillDefinition = {
  id: 'benevolence',
  triggers: [
    on<Dying>('before:DyingEffect', {
      condition: (state, dying, owner) =>
        dying.entering === true && dying.seatId !== owner.seatId && isLiving(state, owner.seatId) && isLiving(state, dying.seatId) && !(dying.acted ?? []).includes(abilityKey(owner)) && handOf(state, owner.seatId).length > 0,
      effect: (_state, dying, owner) => {
        const passed: Dying = { ...dying, acted: [...(dying.acted ?? []), abilityKey(owner)] };
        return [ask(owner, [skillStep(owner, 'give', { dying: passed })], [passed], dying.seatId)];
      },
    }),
  ],
  onStep: (state, step) => {
    const { owner } = step;
    const dying = step.data?.['dying'] as Dying;
    const hand = handOf(state, owner.seatId);
    if (hand.length === 0 || !isLiving(state, dying.seatId)) return [dying];
    const flip: Effect = state.seats.find((s) => s.id === owner.seatId)?.faceDown ? { kind: 'TurnFaceUpEffect', seatId: owner.seatId } : { kind: 'TurnFaceDownEffect', seatId: owner.seatId };
    return [
      used(owner, 'gave', dying.seatId),
      ...hand.map((c): Effect => ({ kind: 'MoveCardEffect', cardInstanceId: c.instanceId, toZoneId: handZoneId(state, dying.seatId), onlyFrom: handZoneId(state, owner.seatId) })),
      flip,
      heal(dying.seatId, 1, owner.seatId),
      dying,
    ];
  },
};

// Refined Strategy (Guo Huai, may, once per turn): at the start of his Discard Phase, if he has used at least X cards this turn,
// X being his HP now, he may draw 2. Every card he played this turn counts, responses too (a converted card once): his
// `CardPlayedEvent`s in the log since the Start Phase of this turn.
const cardsUsedThisTurn = (state: GameState, seatId: string): number => {
  let count = 0;
  for (let i = state.log.length - 1; i >= 0; i--) {
    const e = state.log[i];
    if (e.kind === 'PhaseChangedEvent' && e.phase === 'Start' && e.seatId === seatId) break;
    if (e.kind === 'CardPlayedEvent' && (e as CardPlayedEvent).seatId === seatId) count++;
  }
  return count;
};
export const refinedStrategy: SkillDefinition = {
  id: 'refined-strategy',
  triggers: [
    on<PhaseChangedEvent>('after:PhaseChangedEvent', {
      condition: (state, event, owner) => {
        if (event.phase !== 'Discard' || event.seatId !== owner.seatId || !isLiving(state, owner.seatId)) return false;
        const hp = state.seats.find((s) => s.id === owner.seatId)!.combinedHp;
        return cardsUsedThisTurn(state, owner.seatId) >= Math.max(1, hp);
      },
      effect: (_state, _event, owner) => [ask(owner, [used(owner, 'drew'), draw(owner.seatId, 2)])],
    }),
  ],
};

export const OKF_2013_GENERALS: GeneralSkillSet[] = [{ id: 'cao-chong', skills: [weighTheElephant, benevolence] }, { id: 'guo-huai', skills: [refinedStrategy] }];
