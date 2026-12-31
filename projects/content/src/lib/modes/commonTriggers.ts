import type {
  ContentRegistry,
  DamageDealtEvent,
  Effect,
  GameState,
  GeneralsChosenEvent,
  HpLostEvent,
  PhaseChangedEvent,
  Seat,
  SeatEliminatedEvent,
  SkillTrigger,
  TriggerPoint,
} from 'engine';
import { judgmentPhaseTrigger } from '../shared/delayed';
import { peachLockedTo } from '../shared/abilities';
import { isInPlay, slotSkills } from 'engine';

// Triggers every game mode shares.
export { judgmentPhaseTrigger };

// One DealSpareGeneralsEffect per chosen General that deals spare Generals.
export function spareDeals(state: GameState, seatId: string, registry?: ContentRegistry): Effect[] {
  const generals = state.seats.find((s) => s.id === seatId)?.generals;
  if (!generals || !registry) return [];
  return (['main', 'deputy'] as const).flatMap((slot) =>
    slotSkills(registry.generals.get(generals[slot]?.generalDefinitionId ?? ''), slot).flatMap((s) =>
      s.spareGenerals ? [{ kind: 'DealSpareGeneralsEffect' as const, seatId, slot, count: s.spareGenerals }] : []
    )
  );
}

// A seat that chose a General with spare Generals to deal gets them (Incarnation).
export const spareDealTrigger: SkillTrigger = {
  point: 'after:GeneralsChosenEvent',
  condition: (state, subject, _owner, registry) => spareDeals(state, (subject as GeneralsChosenEvent).seatId, registry).length > 0,
  effect: (state, subject, _owner, registry) => spareDeals(state, (subject as GeneralsChosenEvent).seatId, registry),
};

// Cards that can save a dying seat: anyone's Peach, and the dying seat's own Wine.
export const RESCUE_CARD_IDS = { any: ['peach'], self: ['wine'] };

// Living seats in turn order, starting with `firstSeatId`.
function turnOrderFrom(state: GameState, firstSeatId: string): string[] {
  const living = [...state.seats].filter(isInPlay).sort((a, b) => a.index - b.index);
  const start = Math.max(0, living.findIndex((s) => s.id === firstSeatId));
  return [...living.slice(start), ...living.slice(0, start)].map((s) => s.id);
}

// The seat whose HP just dropped: a damaged seat, or one that lost HP.
function droppedSeatId(subject: unknown): string | null {
  const event = subject as DamageDealtEvent | HpLostEvent;
  if (event.kind === 'HpLostEvent') return event.seatId;
  return event.damage.target.kind === 'seat' ? event.damage.target.seatId : null;
}

// The dying round of `seat`: it asks every living seat in turn order from the turn owner. `pointsBelowOne`: how many points
// of HP a drop took below 1 (Refusing Death turns one card each); `killerSeatId`: the seat whose damage did it (Heartbroken).
export function dyingRound(state: GameState, seat: Seat, registry?: ContentRegistry, { pointsBelowOne, killerSeatId }: { pointsBelowOne?: number; killerSeatId?: string } = {}): Effect {
  const everyone = turnOrderFrom(state, state.turn.ownerSeatId);
  // Complete Kill: in its owner's turn only the owner and the dying seat are asked.
  const locked = registry ? peachLockedTo(state, registry) : null;
  return {
    kind: 'DyingEffect',
    seatId: seat.id,
    order: locked ? everyone.filter((id) => id === locked || id === seat.id) : everyone,
    rescueCardIds: RESCUE_CARD_IDS,
    entering: true,
    ...(pointsBelowOne === undefined ? {} : { pointsBelowOne }),
    ...(killerSeatId ? { killerSeatId } : {}),
  };
}

// What happens when a seat's HP drops, by damage or by losing HP: at 0 or below
// it is dying (dyingRound). Nothing is revealed by an HP drop; a death reveals both Generals.
export function hpDropTriggers(point: TriggerPoint): SkillTrigger[] {
  const seatOf = (state: GameState, subject: unknown) => state.seats.find((s) => s.id === droppedSeatId(subject));
  return [
    {
      point,
      condition: (state, subject) => {
        const seat = seatOf(state, subject);
        return !!seat && isInPlay(seat) && seat.combinedHp <= 0;
      },
      effect: (state, subject, _owner, registry) => {
        const seat = seatOf(state, subject)!;
        const event = subject as DamageDealtEvent | HpLostEvent;
        const amount = event.kind === 'HpLostEvent' ? event.amount : event.damage.amount;
        const by = event.kind === 'DamageDealtEvent' && event.damage.source?.kind === 'seat' ? event.damage.source.seatId : undefined;
        return [dyingRound(state, seat, registry, { pointsBelowOne: Math.min(amount, 1 - seat.combinedHp), ...(by && by !== seat.id ? { killerSeatId: by } : {}) })];
      },
    },
  ];
}

// A seat that is out discards every card it holds: hand, equipment and
// Judgment slot (so a Lightning there stays in the game).
export const discardEliminatedSeatTrigger: SkillTrigger = {
  point: 'after:SeatEliminatedEvent',
  condition: () => true,
  effect: (state, subject) => {
    const { seatId } = subject as SeatEliminatedEvent;
    const seat = state.seats.find((s) => s.id === seatId);
    return seat ? [seat.hand, seat.equipped, seat.judgment, ...(seat.pile ? [seat.pile] : []), ...(seat.stash ? [seat.stash] : []), ...(seat.stars ? [seat.stars] : [])].map(({ zoneId }) => ({ kind: 'DiscardZoneEffect', zoneId })) : [];
  },
};

export const drawPhaseTrigger: SkillTrigger = {
  point: 'after:PhaseChangedEvent',
  condition: (_state, subject) => {
    const event = subject as PhaseChangedEvent;
    return event.phase === 'Draw';
  },
  effect: (_state, subject) => {
    const event = subject as PhaseChangedEvent;
    return [{ kind: 'DrawPhaseEffect', seatId: event.seatId, count: 2 }];
  },
};
