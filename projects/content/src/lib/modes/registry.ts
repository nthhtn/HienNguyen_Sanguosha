import type { ContentRegistry, GameModeDefinition } from 'engine';
import { guozhanMaxSeats, guozhanMode } from './guozhan';
import { identityMaxSeats, identityMode } from './identity';

// A content pack: the deck a room plays and whether production servers accept it.
export interface ContentPackRegistration {
  id: string;
  deckId: string;
  production: boolean;
}

// A game mode: the packs it accepts, its seat limits and whether production servers accept it.
export interface ModeRegistration {
  id: string;
  mode: GameModeDefinition;
  packIds: readonly string[];
  defaultPackId: string;
  production: boolean;
  minSeats: number;
  maxSeats(registry: ContentRegistry): number;
}

export const PACKS: Record<string, ContentPackRegistration> = {
  kingdomWars: { id: 'kingdomWars', deckId: 'kingdomWars', production: true },
  identity: { id: 'identity', deckId: 'identity', production: false },
};

export const MODE_REGISTRATIONS: Record<string, ModeRegistration> = {
  guozhan: {
    id: 'guozhan',
    mode: guozhanMode,
    packIds: ['kingdomWars', 'identity'],
    defaultPackId: 'kingdomWars',
    production: true,
    minSeats: 2,
    maxSeats: (registry) => guozhanMaxSeats(registry),
  },
  identity: {
    id: 'identity',
    mode: identityMode,
    packIds: ['identity'],
    defaultPackId: 'identity',
    production: false,
    minSeats: 4,
    maxSeats: (registry) => identityMaxSeats(registry),
  },
};

export type SetupCheck = { ok: true } | { ok: false; reason: 'unknown_mode' | 'unknown_pack' | 'pack_not_accepted' | 'development_only' };

// Checks a room's mode and content packs: known, accepted by the mode, and allowed in this environment.
export function checkRoomSetup(setup: { modeId: string; contentPackIds: readonly string[] }, env: { production: boolean }): SetupCheck {
  const mode = Object.hasOwn(MODE_REGISTRATIONS, setup.modeId) ? MODE_REGISTRATIONS[setup.modeId] : undefined;
  if (!mode) return { ok: false, reason: 'unknown_mode' };
  const ids = setup.contentPackIds;
  if (ids.length === 0 || new Set(ids).size !== ids.length) return { ok: false, reason: 'unknown_pack' };
  const packs: ContentPackRegistration[] = [];
  for (const id of ids) {
    const pack = Object.hasOwn(PACKS, id) ? PACKS[id] : undefined;
    if (!pack) return { ok: false, reason: 'unknown_pack' };
    packs.push(pack);
  }
  if (ids.some((id) => !mode.packIds.includes(id))) return { ok: false, reason: 'pack_not_accepted' };
  if (env.production && (!mode.production || packs.some((p) => !p.production))) return { ok: false, reason: 'development_only' };
  return { ok: true };
}

// The deck a room deals from. Only one pack is supported now, so it is the first pack's deck.
export function deckForPacks(packIds: readonly string[]): string {
  const pack = Object.hasOwn(PACKS, packIds[0]) ? PACKS[packIds[0]] : undefined;
  if (!pack) throw new Error(`Unknown content pack "${packIds[0]}"`);
  return pack.deckId;
}

export function seatLimitsFor(modeId: string, registry: ContentRegistry): { min: number; max: number } {
  const mode = Object.hasOwn(MODE_REGISTRATIONS, modeId) ? MODE_REGISTRATIONS[modeId] : undefined;
  if (!mode) throw new Error(`Unknown mode "${modeId}"`);
  return { min: mode.minSeats, max: mode.maxSeats(registry) };
}
