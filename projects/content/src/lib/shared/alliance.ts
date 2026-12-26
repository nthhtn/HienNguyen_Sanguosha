import { isInPlay } from 'engine';
import type { AllianceGiftRule } from 'engine';
import { exposedGroup } from './kingdom';

/**
 * Giving cards with an alliance mark: once per Play Phase, a player who shows a Kingdom gives 1 to 3 of them from the hand to
 * one player of another Kingdom, drawing as many, or to one who shows none, drawing nothing. An Ambitionist is a Kingdom of
 * one. It targets nobody, so a player away from the table may receive.
 */
export const allianceGiftRule: AllianceGiftRule = {
  maxCards: 3,
  usesPerPlayPhase: 1,
  receivers(state, seatId) {
    const own = exposedGroup(state, seatId);
    if (own === null) return [];
    return state.seats.flatMap((seat) => {
      if (seat.id === seatId || !isInPlay(seat)) return [];
      const group = exposedGroup(state, seat.id);
      return group === own ? [] : [{ seatId: seat.id, draws: group !== null }];
    });
  },
};
