import { createGame, createRng, getActingSeatIds, getLegalActions, nextInt, pickAllows, redactEventsForSeat, redactStateForSeat, resolve, shuffle } from 'engine';
import type { Action, ContentRegistry, GameState, RngState } from 'engine';
import { buildContentRegistry } from '../registry';
import { identityMode } from './identity';

const seatsOf = (n: number) => Array.from({ length: n }, (_, i) => `seat-${i}`);
const MAX_STEPS = 3000;
const SEEDS_PER_TABLE = 20;
const LEAK_GAMES = 5;

// The roles on each side of an Identity result.
const SIDE_ROLES: Record<string, readonly string[]> = { lord: ['lord', 'loyalist'], rebel: ['rebel'], traitor: ['traitor'] };

// One seeded pick among the acting seat's legal actions. During General selection the first legal
// ChooseGeneralsAction of the first seat that may choose. Afterwards a seeded pick among the active seat's
// legal actions (always the first one never ends a game: nobody attacks), with templates filled: targets
// between min and max, a selection with its first `min` eligible ids, an arrangement with every card on top.
function pickAction(state: GameState, registry: ContentRegistry, rng: RngState): { action: Action; rng: RngState } {
  const seatId = getActingSeatIds(state)[0];
  if (seatId === undefined) throw new Error(`No seat can act (phase ${state.phase}, turn owner ${state.turn.ownerSeatId})`);
  const legal = getLegalActions(state, seatId, registry);
  if (legal.length === 0) throw new Error(`No legal actions for ${seatId}`);
  if (state.phase === 'GeneralSelection') return { action: legal.find((a) => a.kind === 'ChooseGeneralsAction')!, rng };
  const step = nextInt(rng, legal.length);
  const picked = legal[step.value];
  if (picked.kind === 'ArrangeCardsAction' && state.pendingArrangement) {
    return { action: { ...picked, top: [...state.pendingArrangement.cardInstanceIds], bottom: [] }, rng: step.rng };
  }
  if ((picked.kind === 'PlayCardAction' || picked.kind === 'UseConversionAction') && picked.pickTargets) {
    const { eligibleIds, min, max } = picked.pickTargets;
    const count = nextInt(step.rng, max - min + 1);
    const shuffled = shuffle(eligibleIds, count.rng);
    const { pickTargets: _pick, ...rest } = picked;
    const chosen: string[] = [];
    for (const id of shuffled.items) if (chosen.length < min + count.value && pickAllows(picked.pickTargets, chosen, id)) chosen.push(id);
    return { action: { ...rest, targets: chosen.map((id) => ({ kind: 'seat' as const, seatId: id })) }, rng: shuffled.rng };
  }
  const selection = state.pendingSelection;
  if (picked.kind === 'SelectAction' && selection) {
    const suitOf = (id: string) => state.zones.flatMap((z) => z.cards).find((c) => c.instanceId === id)?.suit;
    const ids = selection.sameSuit
      ? (selection.eligibleIds.map((id) => selection.eligibleIds.filter((o) => suitOf(o) === suitOf(id))).find((g) => g.length >= selection.min) ?? selection.eligibleIds).slice(0, selection.min)
      : selection.eligibleIds.slice(0, selection.min);
    return { action: { ...picked, ids }, rng: step.rng };
  }
  return { action: picked, rng: step.rng };
}

// Plays one game to a result or MAX_STEPS, calling `onStep` with each step's states and events.
function playGame(
  registry: ContentRegistry,
  seats: number,
  seed: number,
  onStep?: (prev: GameState, next: GameState, events: readonly unknown[]) => void
): { state: GameState; steps: number } {
  const ctx = { registry, mode: identityMode };
  let state = createGame(identityMode, registry, seatsOf(seats), seed);
  onStep?.(state, state, []);
  let rng = createRng(seed * 7919 + seats);
  let steps = 0;
  while (!state.result && steps < MAX_STEPS) {
    const picked = pickAction(state, registry, rng);
    rng = picked.rng;
    const result = resolve(state, picked.action, ctx);
    onStep?.(state, result.state, result.events);
    state = result.state;
    steps++;
  }
  return { state, steps };
}

describe('Identity full games', () => {
  const registry = buildContentRegistry();

  it('identity games finish', () => {
    const unfinished: string[] = [];
    for (let seats = 4; seats <= 8; seats++) {
      for (let seed = 1; seed <= SEEDS_PER_TABLE; seed++) {
        let final: GameState;
        try {
          final = playGame(registry, seats, seed).state;
        } catch (error) {
          throw new Error(`${seats} seats, seed ${seed}: ${(error as Error).stack}`);
        }
        if (!final.result) {
          unfinished.push(`${seats} seats, seed ${seed}`);
          continue;
        }
        const { winningSide, winningSeatIds } = final.result;
        expect(winningSeatIds.length).toBeGreaterThan(0);
        for (const id of winningSeatIds) {
          const role = final.seats.find((s) => s.id === id)!.role!;
          expect(SIDE_ROLES[winningSide ?? '']).toContain(role);
        }
        for (const viewer of final.seats) {
          const view = redactStateForSeat(final, viewer.id);
          for (const seat of final.seats) expect(view.seats.find((s) => s.id === seat.id)!.role).toBe(seat.role);
        }
      }
    }
    expect(unfinished).toEqual([]);
  });

  it('logs the Lord becoming public, each other role at its seat\'s death before the elimination, and the Lord\'s HP bonus', () => {
    for (const [seats, seed] of [[4, 1], [5, 2], [6, 3], [8, 4], [7, 5]]) {
      const { log, seats: finalSeats } = playGame(registry, seats, seed).state;
      const where = `${seats} seats, seed ${seed}`;
      const lord = finalSeats.find((s) => s.role === 'lord')!;
      const reveals = log.filter((e) => e.kind === 'RoleRevealedEvent') as { seatId: string; onDeath?: true }[];
      // The Lord: once, at the start (the event carries no role: it is read from the seat).
      expect([where, reveals.filter((e) => !e.onDeath).map((e) => e.seatId)]).toEqual([where, [lord.id]]);
      expect(JSON.stringify(reveals)).not.toContain('"role"');
      // Every other seat that died: one reveal marked onDeath, before its elimination; no seat that lived has one.
      const dead = finalSeats.filter((s) => s.eliminated && s.role !== 'lord').map((s) => s.id).sort();
      expect([where, reveals.filter((e) => e.onDeath).map((e) => e.seatId).sort()]).toEqual([where, dead]);
      for (const id of dead) {
        const revealedAt = log.findIndex((e) => e.kind === 'RoleRevealedEvent' && e.seatId === id);
        const eliminatedAt = log.findIndex((e) => e.kind === 'SeatEliminatedEvent' && e.seatId === id);
        expect([where, id, revealedAt >= 0 && revealedAt < eliminatedAt]).toEqual([where, id, true]);
      }
      // The Lord's bonus (5 or more seats): the first HP grant of the game, right after the Lord's reveal.
      const grants = log.filter((e) => e.kind === 'MaxHpGrantedEvent') as { seatId: string; amount: number; maxHp: number }[];
      const firstTurn = log.findIndex((e) => e.kind === 'PhaseChangedEvent');
      const early = grants.filter((g) => log.indexOf(g as never) < firstTurn);
      if (seats >= 5) {
        expect([where, early.length]).toEqual([where, 1]);
        expect(early[0]).toMatchObject({ seatId: lord.id, amount: 1 });
        const revealAt = log.findIndex((e) => e.kind === 'RoleRevealedEvent');
        expect(revealAt).toBeLessThan(log.indexOf(early[0] as never));
      } else {
        expect([where, early.length]).toEqual([where, 0]);
      }
    }
  });

  it('never shows a living seat\'s unrevealed role to another seat, and shows the Lord\'s and the dead\'s', () => {
    const leaks: string[] = [];
    for (let game = 1; game <= LEAK_GAMES; game++) {
      const seats = 4 + (game % 5);
      playGame(registry, seats, 100 + game, (_prev, next, events) => {
        for (const viewer of next.seats) {
          const view = redactStateForSeat(next, viewer.id);
          const hidden = next.result ? [] : next.seats.filter((s) => s.id !== viewer.id && !s.eliminated && !s.roleRevealed);
          const hiddenRoles = new Set(hidden.map((s) => s.role!));
          for (const seat of next.seats) {
            const seen = view.seats.find((s) => s.id === seat.id)!.role;
            const where = `game ${game}, ${viewer.id} viewing ${seat.id}`;
            if (hidden.includes(seat) && seen !== undefined) leaks.push(`${where}: the view shows role ${seen}`);
            if ((seat.role === 'lord' || seat.eliminated || seat.id === viewer.id) && seen !== seat.role) leaks.push(`${where}: the view hides role ${seat.role}`);
          }
          // The viewer's share of this step's events: no `role` key at all, and no hidden role named.
          const shared = JSON.stringify(redactEventsForSeat(next, events as Parameters<typeof redactEventsForSeat>[1], viewer.id));
          if (shared.includes('"role"')) leaks.push(`game ${game}, ${viewer.id}: an event carries a role key`);
          for (const role of hiddenRoles) {
            if (role !== 'lord' && shared.includes(`"${role}"`)) leaks.push(`game ${game}, ${viewer.id}: an event names role ${role}`);
          }
        }
      });
    }
    expect(leaks.slice(0, 20)).toEqual([]);
  });
});
