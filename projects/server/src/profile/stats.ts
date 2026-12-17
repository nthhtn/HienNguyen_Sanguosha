import { DECK_IDS, deckIdOf } from 'content';
import type { GameResult } from 'engine';
import type { AdminGeneralTotal, AdminModeTotal, AdminProfile, Force, FormEntry, ForceRecord, GeneralRecord, ModeRecord, ProfileMode, ProfileStats, WinLoss } from 'protocol';
import { ProfileGameRow } from '../persistence/records';

const FORM_LENGTH = 10;
const TOP_GENERALS = 10;
// Forces with the same number of games list in this order.
const FORCE_ORDER: Force[] = ['Wei', 'Shu', 'Wu', 'Qun', 'God', 'ambitionist'];

// True when the seat won, false when it lost, null when the game gave it neither.
export function seatOutcome(result: GameResult | null, seatId: string): boolean | null {
  if (!result) return null;
  if (result.winningSeatIds.includes(seatId)) return true;
  if (result.losingSeatIds.includes(seatId)) return false;
  return null;
}

// A seat's Force: alone, or its printed Kingdom. Null while the Kingdom is hidden and undecided.
function forceOf(row: ProfileGameRow): Force | null {
  if (row.allegiance === 'ambitionist') return 'ambitionist';
  return row.kingdom === 'hidden' ? null : row.kingdom;
}

class Tally {
  games = 0;
  wins = 0;
  losses = 0;
  add(won: boolean | null): void {
    this.games += 1;
    if (won === true) this.wins += 1;
    if (won === false) this.losses += 1;
  }
  get noOutcome(): number {
    return this.games - this.wins - this.losses;
  }
  record(): WinLoss {
    return { games: this.games, wins: this.wins, losses: this.losses, winRate: this.wins + this.losses === 0 ? null : this.wins / (this.wins + this.losses) };
  }
}

const tallyOf = <K>(map: Map<K, Tally>, key: K): Tally => {
  let tally = map.get(key);
  if (!tally) map.set(key, (tally = new Tally()));
  return tally;
};

// The rows of one mode: solo games, online games, or all.
export function filterByMode(rows: ProfileGameRow[], mode: ProfileMode): ProfileGameRow[] {
  return mode === 'all' ? [...rows] : rows.filter((row) => row.visibility === (mode === 'solo' ? 'solo' : 'open'));
}

// The leading run of wins is the current streak; the longest run anywhere is the best. Rows are in any order.
export function computeStreak(rows: ProfileGameRow[]): { current: number; best: number } {
  const newestFirst = [...rows].sort((a, b) => b.finishedAt.getTime() - a.finishedAt.getTime() || a.gameId.localeCompare(b.gameId));
  let current = 0;
  while (current < newestFirst.length && newestFirst[current].won === true) current += 1;
  let best = 0;
  let run = 0;
  for (const row of newestFirst) {
    run = row.won === true ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return { current, best };
}

// A player's numbers over their seat results (Profile spec "Rules for the numbers").
export function computeProfile(input: { displayName: string; memberSince: Date; rows: ProfileGameRow[]; mode: ProfileMode }): ProfileStats {
  const rows = filterByMode(input.rows, input.mode)
    .sort((a, b) => b.finishedAt.getTime() - a.finishedAt.getTime() || a.gameId.localeCompare(b.gameId));

  const totals = new Tally();
  const forces = new Map<Force, Tally>();
  const generals = new Map<string, Tally>();
  for (const row of rows) {
    totals.add(row.won);
    const force = forceOf(row);
    if (force) tallyOf(forces, force).add(row.won);
    for (const generalId of [row.mainGeneralId, row.deputyGeneralId]) if (generalId) tallyOf(generals, generalId).add(row.won);
  }

  const byForce: ForceRecord[] = [...forces].map(([force, tally]) => ({ force, ...tally.record() })).sort((a, b) => b.games - a.games || FORCE_ORDER.indexOf(a.force) - FORCE_ORDER.indexOf(b.force));
  const topGenerals: GeneralRecord[] = [...generals]
    .map(([generalId, tally]) => ({ generalId, ...tally.record() }))
    .sort((a, b) => b.games - a.games || b.wins - a.wins || a.generalId.localeCompare(b.generalId))
    .slice(0, TOP_GENERALS);
  const form: FormEntry[] = rows.slice(0, FORM_LENGTH).map((row) => ({ gameId: row.gameId, finishedAt: row.finishedAt.getTime(), result: row.won === true ? 'win' : row.won === false ? 'loss' : 'none' }));

  return {
    displayName: input.displayName,
    memberSince: input.memberSince.getTime(),
    mode: input.mode,
    totals: { ...totals.record(), noOutcome: totals.noOutcome },
    byForce,
    topGenerals,
    form,
    streak: computeStreak(rows),
  };
}

// A record per game mode (the deck, a game with none stored is the default deck) and for every General played (Admin dashboard design, "Per-user detail").
export function computeBreakdowns(rows: ProfileGameRow[], mode: ProfileMode): { byMode: ModeRecord[]; allGenerals: GeneralRecord[] } {
  const decks = new Map<string, Tally>();
  const generals = new Map<string, Tally>();
  for (const row of filterByMode(rows, mode)) {
    tallyOf(decks, deckIdOf(row.deck ?? undefined)).add(row.won);
    for (const generalId of [row.mainGeneralId, row.deputyGeneralId]) if (generalId) tallyOf(generals, generalId).add(row.won);
  }
  const deckOrder = (deck: string) => (DECK_IDS as readonly string[]).indexOf(deck);
  return {
    byMode: [...decks].map(([deck, tally]) => ({ deck, ...tally.record() })).sort((a, b) => b.games - a.games || deckOrder(a.deck) - deckOrder(b.deck)),
    allGenerals: [...generals].map(([generalId, tally]) => ({ generalId, ...tally.record() })).sort((a, b) => b.games - a.games || b.wins - a.wins || a.generalId.localeCompare(b.generalId)),
  };
}

// The Profile numbers plus the breakdowns, for the admin dashboard's detail panel.
export function computeAdminProfile(input: { displayName: string; memberSince: Date; rows: ProfileGameRow[]; mode: ProfileMode }): AdminProfile {
  return { ...computeProfile(input), ...computeBreakdowns(input.rows, input.mode) };
}

// Every General any human played, across all users: who used it, and its record over the seat results that used it
// (main or deputy). A General that was never shown is not counted. Most games first.
export function computeGeneralTotals(rows: ProfileGameRow[], mode: ProfileMode): AdminGeneralTotal[] {
  const tallies = new Map<string, Tally>();
  const users = new Map<string, Set<string>>();
  for (const row of filterByMode(rows, mode)) {
    for (const generalId of [row.mainGeneralId, row.deputyGeneralId]) {
      if (!generalId) continue;
      tallyOf(tallies, generalId).add(row.won);
      const set = users.get(generalId) ?? users.set(generalId, new Set()).get(generalId)!;
      set.add(row.userId);
    }
  }
  return [...tallies]
    .map(([generalId, tally]) => ({ generalId, players: users.get(generalId)!.size, ...tally.record() }))
    .sort((a, b) => b.games - a.games || b.wins - a.wins || a.generalId.localeCompare(b.generalId));
}

// Every game mode (the deck; none stored is the default deck) across all users. `games` counts distinct finished games; wins and
// losses count human seat results. Most games first, then deck order.
export function computeModeTotals(rows: ProfileGameRow[], mode: ProfileMode): AdminModeTotal[] {
  const decks = new Map<string, { games: Set<string>; players: Set<string>; tally: Tally }>();
  for (const row of filterByMode(rows, mode)) {
    const deck = deckIdOf(row.deck ?? undefined);
    const entry = decks.get(deck) ?? decks.set(deck, { games: new Set(), players: new Set(), tally: new Tally() }).get(deck)!;
    entry.games.add(row.gameId);
    entry.players.add(row.userId);
    entry.tally.add(row.won);
  }
  const deckOrder = (deck: string) => (DECK_IDS as readonly string[]).indexOf(deck);
  return [...decks]
    .map(([deck, { games, players, tally }]) => {
      const { wins, losses, winRate } = tally.record();
      return { deck, games: games.size, players: players.size, wins, losses, winRate };
    })
    .sort((a, b) => b.games - a.games || deckOrder(a.deck) - deckOrder(b.deck));
}
