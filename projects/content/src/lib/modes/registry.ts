import type { ContentRegistry, GameModeDefinition, GameRules } from 'engine';
import { DEFAULT_DECK_ID } from '../decks';
import { guozhanMaxSeats, guozhanMode } from './guozhan';
import { identityMaxSeats, identityMode } from './identity';
import { landlordMode } from './landlord';
import { LANDLORD_SEATS, LANDLORD_SIDES } from './landlordRules';
import { hulaoGateMode } from './hulaoGate';
import { HULAO_GATE_SEATS, HULAO_GATE_SIDES } from './hulaoGateRules';
import type { ModeSides } from './sides';

// A content pack: the deck a room plays and whether production servers accept it. A base pack names the deck
// the room deals from; an add-on pack (`addOn`) extends that deck with Generals, or with cards of its own (packs.ts).
export interface ContentPackRegistration {
  id: string;
  deckId: string;
  production: boolean;
  addOn?: true;
}

// A game mode: the packs it accepts, its seat limits and whether production servers accept it.
export type ModeStyle = 'single' | 'dual';

export interface ModeRegistration {
  id: string;
  // Single General (one General per player) or Dual General (a Main and a Deputy): the setup screens badge each mode with it.
  style: ModeStyle;
  mode: GameModeDefinition;
  packIds: readonly string[];
  defaultPackId: string;
  production: boolean;
  // False: the Library has no pages for this mode, so the Wiki does not offer it.
  inLibrary?: false;
  minSeats: number;
  maxSeats(registry: ContentRegistry, rules?: GameRules): number;
  // The sides a lobby sorts its members into before the game starts. Absent: the mode needs none.
  sides?: ModeSides;
}

// The Kingdom Wars Wiki lists the Generals of the add-on packs in this order.
export const PACKS: Record<string, ContentPackRegistration> = {
  kingdomWars: { id: 'kingdomWars', deckId: 'kingdomWars', production: true },
  identity: { id: 'identity', deckId: 'identity', production: true },
  // The OKF (OverKnight Fame) Generals, an add-on of the Identity deck. In production since 2026-12-30.
  okf: { id: 'okf', deckId: 'identity', production: true, addOn: true },
  // The eight God Generals, an opt-in add-on of the Identity deck: the Traitor alone is dealt them. Development only.
  god: { id: 'god', deckId: 'identity', production: false, addOn: true },
  // The Strategic Advantage cards, an add-on of the Kingdom Wars deck. In production since 2026-12-30.
  strategicAdvantage: { id: 'strategicAdvantage', deckId: 'kingdomWars', production: true, addOn: true },
  // The Formation Generals, an add-on of the Kingdom Wars deck. Development only until the developer says otherwise.
  formation: { id: 'formation', deckId: 'kingdomWars', production: false, addOn: true },
  // The Momentum Generals, an add-on of the Kingdom Wars deck. Development only until the developer says otherwise.
  momentum: { id: 'momentum', deckId: 'kingdomWars', production: false, addOn: true },
};

export const MODE_REGISTRATIONS: Record<string, ModeRegistration> = {
  guozhan: {
    id: 'guozhan',
    style: 'dual',
    mode: guozhanMode,
    packIds: ['kingdomWars', 'identity', 'strategicAdvantage', 'formation', 'momentum'],
    defaultPackId: 'kingdomWars',
    production: true,
    minSeats: 2,
    maxSeats: (registry, rules) => guozhanMaxSeats(registry, DEFAULT_DECK_ID, rules?.addOnPackIds),
  },
  identity: {
    id: 'identity',
    style: 'single',
    mode: identityMode,
    packIds: ['identity', 'okf', 'god'],
    defaultPackId: 'identity',
    production: true,
    minSeats: 4,
    maxSeats: (registry, rules) => identityMaxSeats(registry, rules?.addOnPackIds),
  },
  // Three seats: one Landlord against two Peasants. The Identity deck and the OKF add-on, never the God Generals. In production since 2026-12-30.
  landlord: {
    id: 'landlord',
    style: 'single',
    mode: landlordMode,
    packIds: ['identity', 'okf'],
    defaultPackId: 'identity',
    production: true,
    inLibrary: false,
    minSeats: LANDLORD_SEATS,
    maxSeats: () => LANDLORD_SEATS,
    sides: {
      list: LANDLORD_SIDES,
      rules: (seatsBySide) => ({ landlordSeatId: seatsBySide['landlord'][0] }),
    },
  },
  // Four seats: a fixed Lü Bu against three Allies. The Identity deck and the OKF add-on, never the God Generals. In production since 2026-12-30.
  'hulao-gate': {
    id: 'hulao-gate',
    style: 'single',
    mode: hulaoGateMode,
    packIds: ['identity', 'okf'],
    defaultPackId: 'identity',
    production: true,
    // No Library pages of its own: its rules page sits under Identity, as Landlord's does.
    inLibrary: false,
    minSeats: HULAO_GATE_SEATS,
    maxSeats: () => HULAO_GATE_SEATS,
    sides: {
      list: HULAO_GATE_SIDES,
      rules: (seatsBySide) => ({ lubuSeatId: seatsBySide['lubu'][0] }),
    },
  },
};

// A mode's lobby sides. Undefined for an unknown mode or a mode without sides.
export function sidesOf(modeId: string): ModeSides | undefined {
  return Object.hasOwn(MODE_REGISTRATIONS, modeId) ? MODE_REGISTRATIONS[modeId].sides : undefined;
}

export function modeStyleOf(modeId: string): ModeStyle {
  const mode = Object.hasOwn(MODE_REGISTRATIONS, modeId) ? MODE_REGISTRATIONS[modeId] : undefined;
  if (!mode) throw new Error(`Unknown mode "${modeId}"`);
  return mode.style;
}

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
  // An add-on needs a base pack, and extends that pack's deck only.
  const base = packs.find((p) => !p.addOn);
  if (!base || packs.some((p) => p.addOn && p.deckId !== base.deckId)) return { ok: false, reason: 'pack_not_accepted' };
  if (env.production && (!mode.production || packs.some((p) => !p.production))) return { ok: false, reason: 'development_only' };
  return { ok: true };
}

const packOf = (id: string): ContentPackRegistration | undefined => (Object.hasOwn(PACKS, id) ? PACKS[id] : undefined);

// The deck a room deals from: the deck of its first base pack. Add-on packs never decide the deck.
export function deckForPacks(packIds: readonly string[]): string {
  for (const id of packIds) {
    const pack = packOf(id);
    if (!pack) throw new Error(`Unknown content pack "${id}"`);
    if (!pack.addOn) return pack.deckId;
  }
  throw new Error('A room needs a base content pack');
}

// The add-on packs a build shows its players (the Wiki): all of them in development, only the production ones in a
// production build.
export function libraryAddOnPackIds(productionOnly: boolean): string[] {
  return Object.values(PACKS).filter((pack) => pack.addOn && (!productionOnly || pack.production)).map((pack) => pack.id);
}

// The add-on packs among a room's packs, in the order given.
export function addOnPackIdsOf(packIds: readonly string[]): string[] {
  return packIds.filter((id) => packOf(id)?.addOn === true);
}

export function seatLimitsFor(modeId: string, registry: ContentRegistry, packIds: readonly string[] = []): { min: number; max: number } {
  const mode = Object.hasOwn(MODE_REGISTRATIONS, modeId) ? MODE_REGISTRATIONS[modeId] : undefined;
  if (!mode) throw new Error(`Unknown mode "${modeId}"`);
  const addOns = addOnPackIdsOf(packIds);
  return { min: mode.minSeats, max: mode.maxSeats(registry, addOns.length ? { addOnPackIds: addOns } : undefined) };
}
