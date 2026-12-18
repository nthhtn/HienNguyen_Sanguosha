import { addOnPackIdsOf, checkRoomSetup, deckForPacks, deckIdOf, DEFAULT_DECK_ID, FIRST_REVEAL_MIN_SEATS, MODE_REGISTRATIONS } from 'content';
import type { GameRules } from 'engine';
import type { LandlordChoice, RoomStoredRules } from 'protocol';
import type { GameSeat, RoomRecord } from '../persistence/records';
import { RoomError } from './errors';

export const DEFAULT_MODE_ID = 'guozhan';
const LANDLORD_MODE_ID = 'landlord';

// What a room plays: its game mode and the content packs it deals from.
export interface RoomSetup {
  modeId: string;
  contentPackIds: string[];
}

// A stored room's setup. A row from before modes is Guozhan, with the pack
// its `rules.deck` named (so a legacy `deck: 'identity'` is Guozhan with the
// Identity pack).
export function roomSetupOf(record: Pick<RoomRecord, 'modeId' | 'contentPackIds' | 'rules'>): RoomSetup {
  return {
    modeId: record.modeId ?? DEFAULT_MODE_ID,
    contentPackIds: record.contentPackIds ? [...record.contentPackIds] : [deckIdOf(record.rules.deck)],
  };
}

// The setup a client asked for, checked against the registries. An absent
// mode is Guozhan; absent packs are the mode's default pack. A development-only
// mode or pack is refused on a production server.
export function validateSetup(input: { modeId?: string; contentPackIds?: string[] }, production: boolean): RoomSetup {
  const modeId = input.modeId ?? DEFAULT_MODE_ID;
  const mode = Object.hasOwn(MODE_REGISTRATIONS, modeId) ? MODE_REGISTRATIONS[modeId] : undefined;
  if (!mode) throw new RoomError('unknown_mode');
  const setup: RoomSetup = { modeId, contentPackIds: input.contentPackIds ? [...input.contentPackIds] : [mode.defaultPackId] };
  requireAvailable(setup, production);
  return setup;
}

// Throws when the setup is not one this server hosts.
export function requireAvailable(setup: RoomSetup, production: boolean): void {
  const check = checkRoomSetup(setup, { production });
  if (check.ok) return;
  switch (check.reason) {
    case 'unknown_mode':
      throw new RoomError('unknown_mode');
    case 'unknown_pack':
    case 'pack_not_accepted':
      throw new RoomError('invalid_content_pack');
    case 'development_only':
      throw new RoomError('mode_not_available');
  }
}

// The rules the room keeps. Unknown keys never get stored. Only a Landlord room keeps
// the `landlord` choice (default Host), which startGame turns into `landlordSeatId`. In Guozhan,
// First Reveal Bonus is not a choice: it is on from the seat count where it
// applies and absent below it, whatever was asked; other modes never set it.
// The deck comes from the packs, and the default deck is stored as no deck. The add-on packs are stored as
// `addOnPackIds` (never taken from the client's rules), so the game deals the pool it was set up with.
export function rulesForSetup(setup: RoomSetup, rules: GameRules & { landlord?: LandlordChoice }, seatCount: number): RoomStoredRules {
  const deck = deckForPacks(setup.contentPackIds);
  const addOns = addOnPackIdsOf(setup.contentPackIds);
  return {
    ...(setup.modeId !== DEFAULT_MODE_ID || seatCount < FIRST_REVEAL_MIN_SEATS ? {} : { firstRevealDraw: true }),
    ...(deck === DEFAULT_DECK_ID ? {} : { deck }),
    ...(addOns.length ? { addOnPackIds: addOns } : {}),
    ...(setup.modeId === LANDLORD_MODE_ID ? { landlord: rules.landlord ?? 'host' } : {}),
  };
}

// The seat that plays the Landlord: the host's seat for "Host" when the host is
// a human playing; otherwise undefined, and the engine draws one from the game seed.
export function landlordSeatFor(choice: LandlordChoice | undefined, seats: readonly GameSeat[], hostPlayerId: string | null, hostIsPlaying: boolean): string | undefined {
  if (choice !== 'host' || hostPlayerId === null || !hostIsPlaying) return undefined;
  return seats.find((seat) => seat.roomPlayerId === hostPlayerId)?.seatId;
}
