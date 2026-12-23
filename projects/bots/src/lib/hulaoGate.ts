import type { GameState, Seat } from 'engine';
import { isInPlay } from 'engine';

// What a Hulao Gate bot can tell about roles: every role is public, so there is nothing to infer. Two sides: Lü Bu
// alone against the three Allies. Pure, and it imports nothing else from this package (helpers imports this file
// for `isAlly`).

const ALLY_ROLES: ReadonlySet<string> = new Set(['vanguard', 'center', 'marshal']);
const HULAO_GATE_ROLES: ReadonlySet<string> = new Set(['lubu', ...ALLY_ROLES]);

// `Seat.role` is a plain string and the state carries no mode id, so a seat counts as Hulao Gate only when its
// role is one of the four Hulao Gate roles.
export const isHulaoGateView = (_view: GameState, me: Seat): boolean => me.role !== undefined && HULAO_GATE_ROLES.has(me.role);

// The Allies are friends of each other while in play (a retreating Ally is out of play: no friend to target or
// help); Lü Bu has none.
export const hulaoGateAlly = (me: Seat, other: Seat): boolean => ALLY_ROLES.has(me.role ?? '') && ALLY_ROLES.has(other.role ?? '') && isInPlay(other) && other.id !== me.id;
