import type { GameState, Seat } from 'engine';

// What a Landlord bot can tell about roles: every role is public, so there is nothing to infer. Pure, and
// it imports nothing else from this package (helpers imports this file for `isAlly`).

const LANDLORD_ROLES: ReadonlySet<string> = new Set(['landlord', 'peasant']);

// `Seat.role` is a plain string and the state carries no mode id, so a seat counts as Landlord only when its
// role is one of the two Landlord roles.
export const isLandlordView = (_view: GameState, me: Seat): boolean => me.role !== undefined && LANDLORD_ROLES.has(me.role);

// Peasants are allies of each other; the Landlord has none.
export const landlordAlly = (me: Seat, other: Seat): boolean => me.role === 'peasant' && other.role === 'peasant' && !other.eliminated && other.id !== me.id;
