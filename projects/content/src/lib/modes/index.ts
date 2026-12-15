import type { GameModeDefinition } from 'engine';
import { guozhanMode } from './guozhan';
import { identityMode } from './identity';

// Every game mode, by id.
export const MODES: Record<string, GameModeDefinition> = { guozhan: guozhanMode, identity: identityMode };

export function modeById(id: string): GameModeDefinition {
  const mode = Object.hasOwn(MODES, id) ? MODES[id] : undefined;
  if (!mode) throw new Error(`Unknown mode "${id}"`);
  return mode;
}

// The mode a deck is played in: the Identity deck plays Identity, every other deck (and no deck) plays Guozhan.
export function modeForDeck(deck: string | undefined): GameModeDefinition {
  return deck === 'identity' ? identityMode : guozhanMode;
}

export { PACKS, MODE_REGISTRATIONS, checkRoomSetup, deckForPacks, addOnPackIdsOf, libraryAddOnPackIds, modeStyleOf, seatLimitsFor } from './registry';
export type { ContentPackRegistration, ModeRegistration, ModeStyle, SetupCheck } from './registry';
