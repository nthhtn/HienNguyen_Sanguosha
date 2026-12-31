import { isAway, livingSeatOrderFrom, isInPlay } from 'engine';
import { anyRevealed } from 'engine';
import type { ContentRegistry, GameState, GeneralOwner, Kingdom, Seat } from 'engine';
import { activeAbilities } from './abilities';

/** The seat's exposed Kingdom, or null while it has none: hidden, or no General revealed yet. Read live from the Seat. */
export function exposedKingdom(state: GameState, seatId: string): Exclude<Kingdom, 'hidden'> | null {
  const seat = state.seats.find((s) => s.id === seatId);
  if (!seat || seat.kingdom === 'hidden' || !seat.generals || seat.allegiance === 'ambitionist') return null; // generals is null until the seat has chosen
  if (!anyRevealed(seat.generals)) return null;
  return seat.kingdom;
}

/** Living seats, in turn order from `seatId`, sharing its exposed Kingdom; starts with `seatId`. */
export function sameKingdomSeatIds(state: GameState, seatId: string): string[] {
  const kingdom = exposedKingdom(state, seatId);
  if (kingdom === null) return [seatId];
  return livingSeatOrderFrom(state, seatId).filter((id) => exposedKingdom(state, id) === kingdom);
}

/** The group a seat belongs to for "same Kingdom" comparisons: its exposed Kingdom, a group of one for an Ambitionist, null while it has none. */
export function exposedGroup(state: GameState, seatId: string): string | null {
  const seat = state.seats.find((s) => s.id === seatId);
  if (seat?.allegiance === 'ambitionist' && seat.generals && anyRevealed(seat.generals)) return `ambitionist:${seatId}`;
  return exposedKingdom(state, seatId);
}

/** The most seats one Kingdom without a Lord may hold: half the table, rounded down. A seat revealing into a full Kingdom is an Ambitionist. */
export function kingdomCap(state: GameState): number {
  return Math.floor(state.seats.length / 2);
}

/** Seats that hold a slot of `kingdom`, living or dead (an Ambitionist holds none). */
export function seatsInKingdom(state: GameState, kingdom: Exclude<Kingdom, 'hidden'>): number {
  return state.seats.filter((s) => s.allegiance === 'kingdom' && s.kingdom === kingdom).length;
}

/** The seat revealed as the Lord of `kingdom`, living or dead. A Kingdom has at most one. */
function lordOf(state: GameState, kingdom: Kingdom): Seat | undefined {
  return state.seats.find((s) => s.generals?.main.lord && s.kingdom === kingdom);
}

/** The living Lord of `kingdom`, or null. */
export function livingLordOf(state: GameState, kingdom: Kingdom): Seat | null {
  const lord = lordOf(state, kingdom);
  return lord && isInPlay(lord) ? lord : null;
}

/** Whether `kingdom` had a Lord who is now dead: nobody plays for it any more. */
export function lordFallen(state: GameState, kingdom: Kingdom): boolean {
  const lord = lordOf(state, kingdom);
  return !!lord && !isInPlay(lord);
}

/** Whether one more seat may still play for `kingdom`: always while its Lord lives, never once he is dead, else while it holds fewer than its cap. */
export function kingdomHasRoom(state: GameState, kingdom: Exclude<Kingdom, 'hidden'>): boolean {
  if (livingLordOf(state, kingdom)) return true;
  return !lordFallen(state, kingdom) && seatsInKingdom(state, kingdom) < kingdomCap(state);
}

/** Whether the seat is (or, revealing now, would be) an Ambitionist: decided already, else its Kingdom has no room. */
export function isAmbitionist(state: GameState, seat: Seat): boolean {
  if (seat.allegiance) return seat.allegiance === 'ambitionist';
  return seat.kingdom !== 'hidden' && !kingdomHasRoom(state, seat.kingdom);
}

/** Living seats per group, as `groupOf` names each seat's; a seat with none (null) is not counted. */
function countSeats(state: GameState, groupOf: (seatId: string) => string | null): Map<string, number> {
  const counts = new Map<string, number>();
  for (const seat of state.seats) {
    if (!isInPlay(seat)) continue;
    const group = groupOf(seat.id);
    if (group !== null) counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  return counts;
}

/** Living exposed seats per Kingdom (an Ambitionist has no exposed Kingdom, so is no group's member). */
export function exposedKingdomCounts(state: GameState): Map<string, number> {
  return countSeats(state, (seatId) => exposedKingdom(state, seatId));
}

/** The Kingdom a General's own skill reads for its owner: the seat's own once it has one, else the slot General's (a hidden General's skill reveals it on use). */
export function ownKingdom(state: GameState, owner: GeneralOwner, registry: ContentRegistry): Exclude<Kingdom, 'hidden'> | null {
  const seat = state.seats.find((x) => x.id === owner.seatId);
  if (!seat?.generals) return null;
  if (seat.allegiance === 'ambitionist') return null; // plays for no Kingdom
  const own = seat.kingdom !== 'hidden' ? seat.kingdom : registry.generals.get(seat.generals[owner.slot]?.generalDefinitionId ?? '')?.kingdom;
  return !own || own === 'hidden' ? null : own;
}

/** Like `ownKingdom`, but an Ambitionist's group of one (the same string `exposedGroup` gives its seat) instead of null. */
export function ownGroup(state: GameState, owner: GeneralOwner, registry: ContentRegistry): string | null {
  return state.seats.find((x) => x.id === owner.seatId)?.allegiance === 'ambitionist' ? `ambitionist:${owner.seatId}` : ownKingdom(state, owner, registry);
}

/** Like `ownGroup`, but as it will be once his General is shown: an Ambitionist's group of one when his Kingdom is already full. */
export function groupOnReveal(state: GameState, owner: GeneralOwner, registry: ContentRegistry): string | null {
  const seat = state.seats.find((x) => x.id === owner.seatId);
  const kingdom = ownKingdom(state, owner, registry);
  if (seat && kingdom !== null && isAmbitionist(state, { ...seat, kingdom })) return `ambitionist:${owner.seatId}`;
  return ownGroup(state, owner, registry);
}

/** Whether `seatId` is "a player of your Kingdom" to `owner`'s skill: the owner's own seat always, else one showing the owner's group. */
export function isOfOwnersKingdom(state: GameState, owner: GeneralOwner, seatId: string, registry: ContentRegistry): boolean {
  if (seatId === owner.seatId) return true;
  const own = ownGroup(state, owner, registry);
  return own !== null && exposedGroup(state, seatId) === own;
}

export type KingdomSize = 'big' | 'small';

/** The groups (exposedGroup strings) that are big Kingdoms now: the largest shown, if it has 2 or more living players; ties are all big. A shown player with an `onlyBigKingdom` ability (Jade Seal) makes its own the only one. */
export function bigKingdoms(state: GameState, registry: ContentRegistry): ReadonlySet<string> {
  for (const seat of state.seats) {
    const group = isInPlay(seat) ? exposedGroup(state, seat.id) : null;
    if (group !== null && activeAbilities(state, seat.id, registry).some((a) => a.modifiers?.onlyBigKingdom)) return new Set([group]);
  }
  const counts = countSeats(state, (seatId) => exposedGroup(state, seatId));
  const largest = Math.max(0, ...counts.values());
  return new Set(largest < 2 ? [] : [...counts.keys()].filter((group) => counts.get(group) === largest));
}

/** Whether the seat's shown Kingdom is big or small; null for a seat out of play, with no Kingdom shown, or while no Kingdom is big. */
export function kingdomSize(state: GameState, seatId: string, registry: ContentRegistry): KingdomSize | null {
  if (!state.seats.some((s) => s.id === seatId && isInPlay(s))) return null;
  const group = exposedGroup(state, seatId);
  const big = bigKingdoms(state, registry);
  if (group === null || big.size === 0) return null;
  return big.has(group) ? 'big' : 'small';
}

/** Living seats of that size, in turn order from `fromSeatId`. */
export function seatsOfSize(state: GameState, size: KingdomSize, fromSeatId: string, registry: ContentRegistry): string[] {
  return livingSeatOrderFrom(state, fromSeatId).filter((id) => kingdomSize(state, id, registry) === size);
}

/** The seat's formation: the players of its shown Kingdom who sit in one unbroken row with it, in seat order round the table. The eliminated and those away from the table are passed over. With no Kingdom shown, or as an Ambitionist, a row of one. */
export function formationOf(state: GameState, seatId: string): string[] {
  const kingdom = exposedKingdom(state, seatId);
  if (kingdom === null) return [seatId];
  const others = livingSeatOrderFrom(state, seatId).filter((id) => id !== seatId && !isAway(state, id));
  const breaks = (ids: string[]) => ids.findIndex((id) => exposedKingdom(state, id) !== kingdom);
  const after = breaks(others);
  if (after === -1) return [seatId, ...others]; // the whole table
  const before = breaks([...others].reverse());
  return [...others.slice(others.length - before), seatId, ...others.slice(0, after)];
}

/** The two neighbours besieging `seatId`, [before, after] in seat order, or null: both of one shown Kingdom, and the player of another (or an Ambitionist). The eliminated and those away from the table are passed over. */
export function besiegersOf(state: GameState, seatId: string): [string, string] | null {
  const ring = livingSeatOrderFrom(state, seatId).filter((id) => !isAway(state, id));
  if (ring[0] !== seatId || ring.length < 3) return null;
  const before = ring[ring.length - 1];
  const after = ring[1];
  const kingdom = exposedKingdom(state, before);
  if (kingdom === null || exposedKingdom(state, after) !== kingdom) return null;
  const group = exposedGroup(state, seatId);
  return group === null || group === kingdom ? null : [before, after];
}
