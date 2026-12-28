import { FIRST_REVEAL_MIN_SEATS, DEFAULT_DECK_ID, MODE_REGISTRATIONS, PACKS, dealRoles, modeById, modeStyleOf } from 'content';
import type { ContentRegistry, GameRules, GameState } from 'engine';
import { createGame, createRng, getActingSeatIds, resolve } from 'engine';
import { HUMAN_SEAT_ID, rulesFor } from '../../game.service';
import { LineUp, fillLineUp } from './line-up';

// Eight seats have 840 different role deals, so a match turns up within a few thousand seeds.
const MAX_ROLE_SEEDS = 100_000;

// Identity deals its roles from the seed's first shuffle and takes no rule for them, so the wanted roles are found by
// trying seeds: the game itself is a normal deal.
function seedForRoles(seatIds: string[], lineUp: LineUp, seed: number): number {
  for (let s = seed; s < seed + MAX_ROLE_SEEDS; s++) {
    const { roles } = dealRoles(seatIds, createRng(s));
    if (seatIds.every((id, i) => roles[id] === lineUp.seats[i].role)) return s;
  }
  throw new Error('No seed deals the roles of this line-up');
}

// The rules the Setup screen would give this game.
function lineUpRules(lineUp: LineUp, seatIds: string[]): GameRules {
  const deck = PACKS[MODE_REGISTRATIONS[lineUp.modeId].defaultPackId].deckId;
  const seatOf = (role: string) => seatIds[lineUp.seats.findIndex((s) => s.role === role)];
  return {
    ...(deck !== DEFAULT_DECK_ID ? { deck } : {}),
    ...(modeStyleOf(lineUp.modeId) === 'dual' && seatIds.length >= FIRST_REVEAL_MIN_SEATS ? { firstRevealDraw: true } : {}),
    ...(lineUp.addOnPackIds.length > 0 ? { addOnPackIds: lineUp.addOnPackIds } : {}),
    ...(lineUp.modeId === 'landlord' ? { landlordSeatId: seatOf('landlord') } : {}),
    ...(lineUp.modeId === 'hulao-gate' ? { lubuSeatId: seatOf('lubu') } : {}),
  };
}

// The named Generals are at the table, so they are neither dealt later nor spare (Zuo Ci's Forms come from the spares).
function withoutNamed(state: GameState, named: ReadonlySet<string>): GameState {
  const free = (ids: string[]) => ids.filter((id) => !named.has(id));
  const later = state.generalSelection?.laterDeal;
  return {
    ...state,
    ...(state.spareGenerals ? { spareGenerals: free(state.spareGenerals) } : {}),
    generalSelection: state.generalSelection && {
      ...state.generalSelection,
      ...(later ? { laterDeal: { ...later, pool: free(later.pool), ...(later.priority ? { priority: { ...later.priority, pool: free(later.priority.pool) } } : {}) } } : {}),
    },
  };
}

// A game past its General Selection with the line-up seated: a normal deal in which every seat is offered its named
// Generals and takes them through the engine, so the mode's own setup rules run. Seat 0 is the human, the rest are bots.
export function startLineUp(lineUp: LineUp, registry: ContentRegistry, seed: number, nameOf: (index: number) => string): GameState {
  const filled = fillLineUp(lineUp, registry, createRng(seed));
  const seatIds = filled.seats.map((_, i) => `seat-${i}`);
  const mode = modeById(filled.modeId);
  const gameSeed = filled.modeId === 'identity' ? seedForRoles(seatIds, filled, seed) : seed;
  const named = new Set(filled.seats.flatMap((s) => [s.main, s.deputy]).filter((id): id is string => id !== null));

  let state = withoutNamed(createGame(mode, registry, seatIds, gameSeed, rulesFor(mode, lineUpRules(filled, seatIds))), named);
  while (state.generalSelection) {
    const selection = state.generalSelection;
    const seatId = getActingSeatIds(state)[0];
    const { main, deputy } = filled.seats[seatIds.indexOf(seatId)];
    if (main === null) throw new Error(`No General for ${seatId}`);
    const offered: GameState = { ...state, generalSelection: { ...selection, candidates: { ...selection.candidates, [seatId]: deputy ? [main, deputy] : [main] } } };
    state = resolve(offered, { kind: 'ChooseGeneralsAction', seatId, mainId: main, ...(deputy ? { deputyId: deputy } : {}) }, { registry, mode }).state;
  }
  return {
    ...state,
    players: state.players.map((p, i) => ({ ...p, kind: p.seatId === HUMAN_SEAT_ID ? ('human' as const) : ('bot' as const), name: nameOf(i) })),
  };
}
