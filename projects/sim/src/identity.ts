import { createGame } from 'engine';
import { buildContentRegistry, identityMode, IDENTITY_MAX_SEATS, IDENTITY_MIN_SEATS } from 'content';
import { runGame } from './runGame';
import type { BotKind, RunGameResult } from './runGame';
import { interval } from './tournament';
import type { Interval } from './tournament';

// Identity runs: one bot plays every seat of an Identity game, and we count which side wins.

const MAX_ACTIONS = 20000;
const registry = buildContentRegistry();

export type IdentitySide = 'lord' | 'rebel' | 'traitor';
export const IDENTITY_SIDES: readonly IdentitySide[] = ['lord', 'rebel', 'traitor'];

function seatIdsFor(seats: number): string[] {
  if (!Number.isInteger(seats) || seats < IDENTITY_MIN_SEATS || seats > IDENTITY_MAX_SEATS) {
    throw new Error(`Identity takes ${IDENTITY_MIN_SEATS} to ${IDENTITY_MAX_SEATS} seats, got ${seats}`);
  }
  return Array.from({ length: seats }, (_, i) => `seat-${i}`);
}

// One Identity game, every seat played by `policy`, seats `seat-0..seat-(n-1)`.
export function playIdentityGame(seats: number, seed: number, policy: BotKind = 'rule-based'): RunGameResult {
  const initialState = createGame(identityMode, registry, seatIdsFor(seats), seed);
  return runGame(initialState, { registry, mode: identityMode }, seed, MAX_ACTIONS, policy);
}

export interface IdentityBalanceConfig {
  games: number;
  seats: number | [number, number];
  policy: string;
  firstSeed?: number;
}

export interface IdentityBalanceRow {
  seats: number;
  games: number;
  unfinished: number; // games that hit the action cap
  wins: Record<IdentitySide, number>;
  winRates: Record<IdentitySide, Interval>; // over all games of this seat count
  averageActions: number;
}

export interface IdentityBalanceReport {
  config: IdentityBalanceConfig;
  rows: IdentityBalanceRow[];
}

// Each seat count plays `games` games on the same seeds (firstSeed onward), so the counts compare like for like.
export function runIdentityBalance(config: IdentityBalanceConfig): IdentityBalanceReport {
  const [min, max] = typeof config.seats === 'number' ? [config.seats, config.seats] : config.seats;
  const firstSeed = config.firstSeed ?? 0;
  const rows: IdentityBalanceRow[] = [];
  for (let seats = min; seats <= max; seats++) {
    seatIdsFor(seats);
    const sides: Array<IdentitySide | null> = [];
    let actions = 0;
    for (let g = 0; g < config.games; g++) {
      const { finalState, actionsSubmitted } = playIdentityGame(seats, firstSeed + g, config.policy);
      actions += actionsSubmitted;
      sides.push((finalState.result?.winningSide as IdentitySide | undefined) ?? null);
    }
    const count = (side: IdentitySide) => sides.filter((s) => s === side).length;
    const rate = (side: IdentitySide) => interval(sides.map((s) => (s === side ? 1 : 0)));
    rows.push({
      seats,
      games: config.games,
      unfinished: sides.filter((s) => s === null).length,
      wins: { lord: count('lord'), rebel: count('rebel'), traitor: count('traitor') },
      winRates: { lord: rate('lord'), rebel: rate('rebel'), traitor: rate('traitor') },
      averageActions: config.games === 0 ? 0 : actions / config.games,
    });
  }
  return { config, rows };
}

const pct = (v: number): string => `${(100 * v).toFixed(1)}%`;
const cell = (wins: number, r: Interval): string => `${wins} ${pct(r.mean)} (${pct(Math.max(0, r.low))}-${pct(Math.min(1, r.high))})`;

// A plain text table, one row per seat count; each win cell is the count, its share of the games and a 95% interval.
export function formatIdentityBalance(report: IdentityBalanceReport): string {
  const header = ['Seats', 'Games', 'Unfinished', 'Lord Side Wins', 'Rebel Wins', 'Traitor Wins', 'Avg Actions'];
  const body = report.rows.map((row) => [
    String(row.seats),
    String(row.games),
    String(row.unfinished),
    cell(row.wins.lord, row.winRates.lord),
    cell(row.wins.rebel, row.winRates.rebel),
    cell(row.wins.traitor, row.winRates.traitor),
    row.averageActions.toFixed(0),
  ]);
  const widths = header.map((h, i) => Math.max(h.length, ...body.map((r) => r[i].length)));
  const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i])).join('  ').trimEnd();
  const first = report.config.firstSeed ?? 0;
  return [
    `${report.config.policy}: Identity, ${report.config.games} games per seat count, seeds ${first} to ${first + report.config.games - 1}`,
    line(header),
    line(widths.map((w) => '-'.repeat(w))),
    ...body.map(line),
  ].join('\n');
}
