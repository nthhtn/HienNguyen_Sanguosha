import type { Effect, GameState, GeneralRevealedEvent, Seat, SeatEliminatedEvent, SkillTrigger } from 'engine';
import { isInPlay } from 'engine';

// What a Lord General does to his Kingdom's allegiances (Kingdom Wars).

const seatOf = (state: GameState, seatId: string) => state.seats.find((s) => s.id === seatId);

// Gives `to` to every living seat of the Lord's Kingdom whose allegiance is `from`, in seat order.
function change(state: GameState, lord: Seat | undefined, from: NonNullable<Seat['allegiance']>, to: NonNullable<Seat['allegiance']>): Effect[] {
  return state.seats
    .filter((s) => isInPlay(s) && s.kingdom === lord?.kingdom && s.allegiance === from)
    .sort((a, b) => a.index - b.index)
    .map((s) => ({ kind: 'SetAllegianceEffect', seatId: s.id, allegiance: to }));
}

/** A Lord is revealed: the living Ambitionists of his Kingdom rejoin it, himself included. It comes before the reveal bonuses. */
export const lordRevealTrigger: SkillTrigger = {
  point: 'after:GeneralRevealedEvent',
  condition: (_state, subject) => !!(subject as GeneralRevealedEvent).lord,
  effect: (state, subject) => change(state, seatOf(state, (subject as GeneralRevealedEvent).seatId), 'ambitionist', 'kingdom'),
};

/** A Lord dies: the living members of his Kingdom become Ambitionists. It comes after the kill reward, which reads the Kingdoms as they were. */
export const lordDeathTrigger: SkillTrigger = {
  point: 'after:SeatEliminatedEvent',
  condition: (state, subject) => !!seatOf(state, (subject as SeatEliminatedEvent).seatId)?.generals?.main.lord,
  effect: (state, subject) => change(state, seatOf(state, (subject as SeatEliminatedEvent).seatId), 'kingdom', 'ambitionist'),
};
