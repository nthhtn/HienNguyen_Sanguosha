import { createHash } from 'node:crypto';
import { modeById } from 'content';
import { createGame, createRng, getActingSeatIds, getLegalActions, isOfferedAction, resolve, shuffle } from 'engine';
import type { Action, ContentRegistry, EngineContext, GameRules, GameState } from 'engine';
import type { MemberKind } from 'protocol';
import { GameActionRecord, GameRecord, GameSeat } from '../persistence/records';

// Seating draws from its own stream of the seed, apart from the game's own
// (spec "Start Game, step by step").
export const SEATING_SALT = 0x5eed5ea7;

// The engine for one game mode (from the mode registry). Without a mode it is
// Guozhan, as every game was before modes; an unknown mode throws.
export function engineContext(registry: ContentRegistry, modeId = 'guozhan'): EngineContext {
  return { registry, mode: modeById(modeId) };
}

// The mode a stored game runs under: a game from before modes is Guozhan,
// whatever its deck (a legacy `deck: 'identity'` is Guozhan with the Identity deck).
export function gameModeId(game: Pick<GameRecord, 'modeId'>): string {
  return game.modeId ?? 'guozhan';
}

export interface SeatCandidate {
  id: string;
  name: string;
  kind: MemberKind;
  botNameId?: string;
}

// Members (in join order) to seats seat-0, seat-1, … in a seeded random order.
export function drawSeats(members: readonly SeatCandidate[], seed: number): GameSeat[] {
  const { items } = shuffle(members, createRng(seed ^ SEATING_SALT));
  return items.map((member, i) => ({ seatId: `seat-${i}`, roomPlayerId: member.id, name: member.name, kind: member.kind, ...(member.botNameId === undefined ? {} : { botNameId: member.botNameId }) }));
}

// The engine's opening state with each seat's name and kind, as
// GameService.startGame sets them.
export function openingState(ctx: EngineContext, seed: number, seats: readonly GameSeat[], rules: GameRules): GameState {
  const created = createGame(ctx.mode, ctx.registry, seats.map((s) => s.seatId), seed, rules);
  const players = created.players.map((player) => {
    const seat = seats.find((s) => s.seatId === player.seatId);
    return seat ? { ...player, kind: seat.kind, name: seat.name, ...(seat.botNameId === undefined ? {} : { botNameId: seat.botNameId }) } : player;
  });
  return { ...created, players };
}

// The sha256 of the state's canonical JSON (see canonicalJson). A state
// replayed from actions read back from Postgres jsonb, which keeps no key
// order, hashes the same as the live state did.
export function stateHash(state: GameState): string {
  return createHash('sha256').update(canonicalJson(state)).digest('hex');
}

// JSON with every object's keys sorted, recursively; arrays keep their order.
// Keys whose value is undefined are left out, and undefined in an array is
// null, as JSON.stringify does.
export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) return item;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(item).sort()) sorted[key] = (item as Record<string, unknown>)[key];
    return sorted;
  });
}

// A player's move that the engine refuses or never offered. Nothing changed.
export class IllegalMoveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IllegalMoveError';
  }
}

// A seated player's actions as one move. Before each action, its seat must be
// the one to act and the action must be one the engine offers it. Returns the
// state after each action, or throws IllegalMoveError and changes nothing.
export function applyMove(ctx: EngineContext, state: GameState, seatId: string, actions: readonly Action[]): GameState[] {
  const steps: GameState[] = [];
  let current = state;
  for (const action of actions) {
    if (!getActingSeatIds(current).includes(seatId) || action.seatId !== seatId) throw new IllegalMoveError(`Seat ${seatId} can't act now`);
    if (!isOfferedAction(action, getLegalActions(current, seatId, ctx.registry))) throw new IllegalMoveError(`${action.kind} was not offered to ${seatId}`);
    try {
      current = resolve(current, action, ctx).state;
    } catch (err) {
      throw new IllegalMoveError(err instanceof Error ? err.message : String(err));
    }
    steps.push(current);
  }
  return steps;
}

// Actions the server chose itself (a bot's, or a timeout's defaults). No
// checks: the engine's own errors are thrown as they are.
export function applyActions(ctx: EngineContext, state: GameState, actions: readonly Action[]): GameState[] {
  const steps: GameState[] = [];
  let current = state;
  for (const action of actions) {
    current = resolve(current, action, ctx).state;
    steps.push(current);
  }
  return steps;
}

// Rebuilds a game from its stored actions. With `checkHashes`, every step's
// hash must match the stored one (spec "Restore on startup").
export function replay(ctx: EngineContext, game: GameRecord, actions: readonly GameActionRecord[], checkHashes: boolean): GameState {
  let state = openingState(ctx, game.seed, game.seats, game.rules);
  actions.forEach((row, i) => {
    if (row.seq !== i + 1) throw new Error(`Action ${i + 1} is missing`);
    state = resolve(state, row.action, ctx).state;
    if (checkHashes && stateHash(state) !== row.stateHash) throw new Error(`State hash differs after action ${row.seq}`);
  });
  return state;
}
