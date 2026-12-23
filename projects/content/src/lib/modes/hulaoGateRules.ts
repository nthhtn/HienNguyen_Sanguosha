import type { GameResult, GameState } from 'engine';
import { isInPlay } from 'engine';
import type { ModeSide } from './sides';

export type HulaoGateRole = 'lubu' | 'vanguard' | 'center' | 'marshal';

// The Hulao Gate mode seats Lü Bu and three Allies.
export const HULAO_GATE_SEATS = 4;

// The Hulao Gate mode's lobby sides, in order: Lü Bu, then the three Allies.
export const HULAO_GATE_SIDES = [
  { id: 'lubu', count: 1 },
  { id: 'ally', count: 3 },
] as const satisfies readonly ModeSide[];

// The cards each role starts with.
export const OPENING_HANDS: Record<HulaoGateRole, number> = { lubu: 8, vanguard: 4, center: 3, marshal: 5 };

// The Allies' roles, in turn order after Lü Bu.
export const ALLY_ROLES_IN_TURN_ORDER = ['vanguard', 'center', 'marshal'] as const satisfies readonly HulaoGateRole[];

// How many of its own turns a retreating Ally sits out, and the cards it draws when it regroups.
export const RETREAT_TURNS = 2;
export const REGROUP_DRAW = 4;

// How many General candidates each Ally chooses from.
export const ALLY_CANDIDATES = 4;

// Generals no seat may play: the real Lü Bu, Zuo Ci and Yu Ji. God Generals are excluded by pack, not by this list.
export const BANNED_GENERAL_IDS: readonly string[] = ['lu-bu', 'zuo-ci', 'yu-ji'];

// Cards left out of the deck: Lightning and Indulgence (its id is capture).
export const EXCLUDED_CARD_IDS: readonly string[] = ['lightning', 'capture'];

const isAllyRole = (role: string | undefined): boolean => (ALLY_ROLES_IN_TURN_ORDER as readonly string[]).includes(role ?? '');

// Lü Bu's elimination is checked first: then all three Allies win, even one that is retreating. Lü Bu wins once all
// three Allies are out of play, retreating or eliminated. A seat dying at 0 HP is still in play until its death resolves.
export function hulaoGateResult(state: GameState): GameResult | null {
  const lubu = state.seats.filter((s) => s.role === 'lubu');
  const allies = state.seats.filter((s) => isAllyRole(s.role));
  const lubuOut = lubu.every((s) => !isInPlay(s));
  const alliesOut = allies.every((s) => !isInPlay(s));
  if (!lubuOut && !alliesOut) return null;

  const winningSide: 'lubu' | 'ally' = lubuOut ? 'ally' : 'lubu';
  const winners = lubuOut ? allies : lubu;
  const winnerIds = new Set(winners.map((s) => s.id));
  return {
    endedAt: state.turn.turnNumber,
    winningSide,
    winningSeatIds: winners.map((s) => s.id),
    losingSeatIds: state.seats.filter((s) => !winnerIds.has(s.id)).map((s) => s.id),
    seatRoles: Object.fromEntries(state.seats.filter((s) => s.role !== undefined).map((s) => [s.id, s.role as string])),
  };
}
