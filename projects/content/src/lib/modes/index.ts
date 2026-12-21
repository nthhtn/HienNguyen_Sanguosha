import type { GameModeDefinition } from 'engine';
import { guozhanMode } from './guozhan';
import { identityMode } from './identity';
import { landlordMode } from './landlord';
import type { GameState } from 'engine';

// Every game mode, by id.
export const MODES: Record<string, GameModeDefinition> = { guozhan: guozhanMode, identity: identityMode, landlord: landlordMode };

export function modeById(id: string): GameModeDefinition {
  const mode = Object.hasOwn(MODES, id) ? MODES[id] : undefined;
  if (!mode) throw new Error(`Unknown mode "${id}"`);
  return mode;
}

// The mode a deck is played in: the Identity deck plays Identity, every other deck (and no deck) plays Guozhan.
export function modeForDeck(deck: string | undefined): GameModeDefinition {
  return deck === 'identity' ? identityMode : guozhanMode;
}

// The mode a game state belongs to, read from its seats' roles: Landlord roles, other roles (Identity), or none (Guozhan).
export function modeIdOfState(state: Pick<GameState, 'seats'>): 'guozhan' | 'identity' | 'landlord' {
  if (state.seats.some((s) => s.role === 'landlord' || s.role === 'peasant')) return 'landlord';
  return state.seats.some((s) => s.role !== undefined) ? 'identity' : 'guozhan';
}

export { PACKS, MODE_REGISTRATIONS, checkRoomSetup, deckForPacks, addOnPackIdsOf, libraryAddOnPackIds, modeStyleOf, seatLimitsFor, sidesOf } from './registry';
export { arrivalSide, dealSides, sidesBalanced } from './sides';
export type { ModeSide, ModeSides } from './sides';
export type { ContentPackRegistration, ModeRegistration, ModeStyle, SetupCheck } from './registry';
