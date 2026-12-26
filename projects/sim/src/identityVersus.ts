import { createGame, getLegalActions } from 'engine';
import type { CardPlayedEvent, GameState } from 'engine';
import { botViewOf, identityAlly, isCertain, policyById, roleActs, roleChances } from 'bots';
import { buildContentRegistry, identityMode } from 'content';
import { IDENTITY_SIDES } from './identity';
import type { IdentitySide } from './identity';
import { runGame } from './runGame';
import type { BotKind } from './runGame';
import { interval } from './tournament';
import type { Interval } from './tournament';

// Side-by-side Identity runs: each seed is played once with the baseline on every seat, then once per side with the
// challenger on that side only, so a side's gain is the challenger's own.

const MAX_ACTIONS = 20000;
const registry = buildContentRegistry();

export interface IdentityVersusConfig {
  games: number;
  seats: [number, number];
  challenger: BotKind;
  baseline: BotKind;
  firstSeed: number;
  sides?: IdentitySide[];
}

// The Lord's attacks at a chosen seat, and how many of them hit his own Loyalists.
export interface LordAim {
  plays: number;
  atLoyalists: number;
}

export interface IdentityVersusRow {
  seats: number | 'pooled';
  side: IdentitySide;
  games: number;
  unfinished: number; // games with the challenger that hit the action cap
  challengerWins: number;
  baselineWins: number;
  difference: Interval; // the side's win share, challenger minus baseline, paired by seed
  lordAim: { challenger: LordAim; baseline: LordAim };
  // Hidden, uncertain seats a challenger seat took for an ally at the start of its turns, and how many were.
  allyReads: { right: number; total: number };
}

export interface IdentityVersusReport {
  config: IdentityVersusConfig;
  rows: IdentityVersusRow[];
}

const sideOfRole = (role: string | undefined): IdentitySide => (role === 'rebel' || role === 'traitor' ? role : 'lord');

interface Played {
  winner: IdentitySide | null;
  aim: LordAim;
  reads: { right: number; total: number };
}

function lordAimOf(state: GameState): LordAim {
  const roleOf = (id: string) => state.seats.find((s) => s.id === id)?.role;
  // Only plays: a skill's damage and a cancelled Tool are acts too, but not attacks he aimed with a card.
  const plays = (state.log ?? []).filter((e) => e.kind === 'CardPlayedEvent' && !(e as CardPlayedEvent).inResponseTo);
  const aimed = roleActs(plays).filter((a) => a.kind === 'hostile' && roleOf(a.actorId) === 'lord');
  return { plays: aimed.length, atLoyalists: aimed.filter((a) => roleOf(a.targetId) === 'loyalist').length };
}

// One game; the challenger plays the seats of `side`, or no seat without one.
function playOne(seats: number, seed: number, config: IdentityVersusConfig, side: IdentitySide | null): Played {
  const initial = createGame(identityMode, registry, Array.from({ length: seats }, (_, i) => `seat-${i}`), seed);
  const sides = new Map(initial.seats.map((s) => [s.id, sideOfRole(s.role)]));
  const reads = { right: 0, total: 0 };
  const read = new Set<string>();
  const { finalState } = runGame(
    initial,
    { registry, mode: identityMode },
    seed,
    MAX_ACTIONS,
    config.baseline,
    undefined,
    (seatId) => (side !== null && sides.get(seatId) === side ? config.challenger : config.baseline),
    ({ seatId, state }) => {
      const turn = `${seatId}@${state.turn.turnNumber}`;
      if (side === null || sides.get(seatId) !== side || state.phase === 'GeneralSelection' || state.turn.ownerSeatId !== seatId || read.has(turn)) return;
      read.add(turn);
      const view = botViewOf(state, seatId);
      // The bot decides on this view first, so the view is read the way that bot reads it.
      policyById(config.challenger).decide(view, seatId, getLegalActions(state, seatId, registry), registry, null);
      const me = view.seats.find((s) => s.id === seatId)!;
      for (const other of view.seats) {
        if (other.id === seatId || other.eliminated || other.role === 'lord' || isCertain(roleChances(view, me, other)) || !identityAlly(view, me, other)) continue;
        reads.total += 1;
        if (sides.get(other.id) === side) reads.right += 1;
      }
    },
  );
  return { winner: (finalState.result?.winningSide as IdentitySide | undefined) ?? null, aim: lordAimOf(finalState), reads };
}

// The row of `side` from its games, paired with the all-baseline games of the same seeds.
function rowOf(seats: number | 'pooled', side: IdentitySide, played: Played[], baseline: Played[]): IdentityVersusRow {
  const won = (p: Played): number => Number(p.winner === side);
  const sum = (games: Played[], of: (p: Played) => number): number => games.reduce((n, p) => n + of(p), 0);
  const aim = (games: Played[]): LordAim => ({ plays: sum(games, (p) => p.aim.plays), atLoyalists: sum(games, (p) => p.aim.atLoyalists) });
  return {
    seats,
    side,
    games: played.length,
    unfinished: played.filter((p) => p.winner === null).length,
    challengerWins: sum(played, won),
    baselineWins: sum(baseline, won),
    difference: interval(played.map((p, i) => won(p) - won(baseline[i]))),
    lordAim: { challenger: aim(played), baseline: aim(baseline) },
    allyReads: { right: sum(played, (p) => p.reads.right), total: sum(played, (p) => p.reads.total) },
  };
}

export function runIdentityVersus(config: IdentityVersusConfig): IdentityVersusReport {
  const [min, max] = config.seats;
  const seatCounts = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const seeds = Array.from({ length: config.games }, (_, i) => config.firstSeed + i);
  const baseline = seatCounts.map((seats) => seeds.map((seed) => playOne(seats, seed, config, null)));
  const rows = (config.sides ?? IDENTITY_SIDES).flatMap((side) => {
    const played = seatCounts.map((seats) => seeds.map((seed) => playOne(seats, seed, config, side)));
    return [...seatCounts.map((seats, i) => rowOf(seats, side, played[i], baseline[i])), rowOf('pooled', side, played.flat(), baseline.flat())];
  });
  return { config, rows };
}

const share = (part: number, whole: number): string => (whole === 0 ? '-' : `${((100 * part) / whole).toFixed(1)}%`);
const points = (v: number): string => `${v >= 0 ? '+' : ''}${(100 * v).toFixed(1)}`;

// A plain text table, one line per row; the difference is in points, with its 95% interval.
export function formatIdentityVersus({ config, rows }: IdentityVersusReport): string {
  const header = ['Side', 'Seats', 'Games', 'Unfinished', 'Challenger', 'Baseline', 'Difference', 'Lord At Loyalists', 'Was', 'Ally Reads Right'];
  const body = rows.map((r) => [
    r.side,
    String(r.seats),
    String(r.games),
    String(r.unfinished),
    share(r.challengerWins, r.games),
    share(r.baselineWins, r.games),
    `${points(r.difference.mean)} (${points(r.difference.low)} to ${points(r.difference.high)})`,
    share(r.lordAim.challenger.atLoyalists, r.lordAim.challenger.plays),
    share(r.lordAim.baseline.atLoyalists, r.lordAim.baseline.plays),
    `${share(r.allyReads.right, r.allyReads.total)} of ${r.allyReads.total}`,
  ]);
  const widths = header.map((h, i) => Math.max(h.length, ...body.map((cells) => cells[i].length)));
  const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i])).join('  ').trimEnd();
  return [
    `${config.challenger} on one side against ${config.baseline}: Identity, ${config.games} games per seat count, seeds ${config.firstSeed} to ${config.firstSeed + config.games - 1}`,
    line(header),
    line(widths.map((w) => '-'.repeat(w))),
    ...body.map(line),
  ].join('\n');
}
