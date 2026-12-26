import { IDENTITY_MAX_SEATS, IDENTITY_MIN_SEATS, isGodGeneral, roleSet } from 'content';
import type { IdentityRole } from 'content';
import type { GameState, Seat } from 'engine';
import { roleActs } from './role-evidence';
import type { ActKind, RoleAct } from './role-evidence';
import { ROLE_FACTORS, ROLE_READING } from './role-weights';

// How likely each hidden role is, seat by seat: every deal the public role counts allow, weighed by what the seats have
// done. A pure function of the bot's view; the cache only saves work.

// The chances of the three roles that can be hidden. All 0 for the Lord.
export interface RoleChances {
  loyalist: number;
  rebel: number;
  traitor: number;
}
type Deal = Record<string, IdentityRole>;

const UNKNOWN: RoleChances = { loyalist: 1 / 3, rebel: 1 / 3, traitor: 1 / 3 };
const CERTAIN = 1 - 1e-9;

// The role `me` knows `other` to hold: its own, the Lord's, a dead seat's, and the Traitor's behind a face-up God General.
export function fixedRoleOf(me: Seat, other: Seat): string | undefined {
  if (other.id === me.id || other.role === 'lord' || other.roleRevealed) return other.role;
  const main = other.generals?.main;
  return main?.revealed && isGodGeneral(main.generalDefinitionId) ? 'traitor' : undefined;
}

// Every way to give the hidden seats the roles left, as whole-table deals. None when the table fits no Identity count.
export function dealsFor(view: GameState, me: Seat): Deal[] {
  const { seats } = view;
  if (seats.length < IDENTITY_MIN_SEATS || seats.length > IDENTITY_MAX_SEATS) return [];
  const left = new Map<IdentityRole, number>();
  for (const role of roleSet(seats.length)) left.set(role, (left.get(role) ?? 0) + 1);
  const fixed: Deal = {};
  const hidden: string[] = [];
  for (const seat of seats) {
    const role = fixedRoleOf(me, seat) as IdentityRole | undefined;
    if (role === undefined) {
      hidden.push(seat.id);
      continue;
    }
    const count = left.get(role) ?? 0;
    if (count === 0) return [];
    left.set(role, count - 1);
    fixed[seat.id] = role;
  }
  let deals: Deal[] = [fixed];
  const remaining = (deal: Deal, role: IdentityRole): number => (left.get(role) ?? 0) - hidden.filter((id) => deal[id] === role).length;
  for (const id of hidden) {
    deals = deals.flatMap((deal) => [...left.keys()].filter((role) => remaining(deal, role) > 0).map((role) => ({ ...deal, [id]: role })));
  }
  return deals;
}

interface LogReading {
  length: number;
  acts: RoleAct[];
  // Each distinct act and how often it counts.
  counted: Array<{ act: RoleAct; times: number }>;
  // Chances by seat, per viewer and what that viewer knows.
  byViewer: Map<string, Map<string, RoleChances>>;
}
type Log = NonNullable<GameState['log']>;
const EMPTY_LOG: Log = [];
const readings = new WeakMap<Log, LogReading>();

function readingOf(view: GameState): LogReading {
  const log = view.log ?? EMPTY_LOG;
  const cached = readings.get(log);
  if (cached && cached.length === log.length) return cached;
  const acts = roleActs(log, new Set(view.seats.map((s) => s.judgment.zoneId)));
  const tally = new Map<string, { act: RoleAct; times: number }>();
  for (const act of acts) {
    const key = `${act.actorId}|${act.targetId}|${act.kind}`;
    const entry = tally.get(key) ?? { act, times: 0 };
    entry.times = Math.min(entry.times + 1, ROLE_READING.actCap);
    tally.set(key, entry);
  }
  const reading: LogReading = { length: log.length, acts, counted: [...tally.values()], byViewer: new Map() };
  readings.set(log, reading);
  return reading;
}

const factorOf = (kind: ActKind, actor: IdentityRole, target: IdentityRole): number => ROLE_FACTORS[kind][actor][target] ?? 1;

function chancesFor(view: GameState, me: Seat, reading: LogReading): Map<string, RoleChances> {
  const chances = new Map<string, RoleChances>();
  // The bot's own acts teach it nothing.
  const evidence = reading.counted.filter(({ act }) => act.actorId !== me.id);
  let total = 0;
  for (const deal of dealsFor(view, me)) {
    const weight = evidence.reduce((w, { act, times }) => w * factorOf(act.kind, deal[act.actorId], deal[act.targetId]) ** times, 1);
    total += weight;
    for (const seat of view.seats) {
      const entry = chances.get(seat.id) ?? { loyalist: 0, rebel: 0, traitor: 0 };
      const role = deal[seat.id];
      if (role !== 'lord') entry[role] += weight;
      chances.set(seat.id, entry);
    }
  }
  for (const entry of chances.values()) {
    entry.loyalist /= total;
    entry.rebel /= total;
    entry.traitor /= total;
  }
  return chances;
}

// How likely `other` is to hold each hidden role, as `me` sees it.
export function roleChances(view: GameState, me: Seat, other: Seat): RoleChances {
  const fixed = fixedRoleOf(me, other);
  if (fixed !== undefined) return { loyalist: Number(fixed === 'loyalist'), rebel: Number(fixed === 'rebel'), traitor: Number(fixed === 'traitor') };
  const reading = readingOf(view);
  const key = `${me.id}|${view.seats.map((s) => `${s.id}=${fixedRoleOf(me, s) ?? ''}`).join('|')}`;
  let chances = reading.byViewer.get(key);
  if (!chances) {
    chances = chancesFor(view, me, reading);
    reading.byViewer.set(key, chances);
  }
  return chances.get(other.id) ?? UNKNOWN;
}

// Whether only one role is left for a seat.
export const isCertain = (c: RoleChances): boolean => Math.max(c.loyalist, c.rebel, c.traitor) >= CERTAIN;

// Whether `actor` has made a hostile act at any of `targetIds`.
export const hasActedAgainst = (view: GameState, actor: Seat, targetIds: readonly string[]): boolean =>
  readingOf(view).acts.some((a) => a.kind === 'hostile' && a.actorId === actor.id && targetIds.includes(a.targetId));
