import {
  ALLY_ROLES_IN_TURN_ORDER, MODE_REGISTRATIONS, PACKS, generalPool, godGenerals, hulaoGatePool, identityLordPool, identityPool, modeStyleOf, roleSet, seatLimitsFor,
} from 'content';
import type { ContentRegistry, Kingdom, RngState } from 'engine';
import { shuffle } from 'engine';

// One seat of a test game: its role (a role mode only) and its Generals. null is "Random". A one-General mode has no Deputy.
export interface SeatPick {
  role?: string;
  main: string | null;
  deputy: string | null;
}

export interface LineUp {
  modeId: string;
  addOnPackIds: string[];
  seats: SeatPick[];
}

export type Slot = 'main' | 'deputy';

const DEFAULT_SEATS = 4;
const HULAO_ROLES: readonly string[] = ['lubu', ...ALLY_ROLES_IN_TURN_ORDER];

export function defaultLineUp(modeId: string, registry: ContentRegistry): LineUp {
  return normalizeLineUp({ modeId, addOnPackIds: [], seats: Array.from({ length: DEFAULT_SEATS }, () => ({ main: null, deputy: null })) }, registry);
}

// The add-on packs a mode accepts.
export function addOnChoices(modeId: string): string[] {
  return MODE_REGISTRATIONS[modeId].packIds.filter((id) => PACKS[id].addOn === true);
}

// The roles a table of `count` seats holds, one entry per seat. Empty for a mode without roles.
function tableRoles(modeId: string, count: number): string[] {
  if (modeId === 'identity') return roleSet(count);
  if (modeId === 'landlord') return ['landlord', ...Array<string>(count - 1).fill('peasant')];
  if (modeId === 'hulao-gate') return [...HULAO_ROLES];
  return [];
}

export function roleOptions(lineUp: LineUp): string[] {
  return [...new Set(tableRoles(lineUp.modeId, lineUp.seats.length))];
}

// The Allies' roles follow Lü Bu's seat in turn order, so placing one role places all four.
function turnedHulaoRoles(seatIndex: number, role: string): string[] {
  const offset = HULAO_ROLES.indexOf(role) - seatIndex;
  return HULAO_ROLES.map((_, i) => HULAO_ROLES[(i + offset + HULAO_ROLES.length) % HULAO_ROLES.length]);
}

// The table's role set, each seat keeping its wanted role while one is left.
function settledRoles(modeId: string, wanted: (string | undefined)[]): (string | undefined)[] {
  if (modeId === 'hulao-gate') return turnedHulaoRoles(Math.max(0, wanted.indexOf('lubu')), 'lubu');
  const left = tableRoles(modeId, wanted.length);
  const kept = wanted.map((role) => {
    const at = role === undefined ? -1 : left.indexOf(role);
    return at < 0 ? undefined : left.splice(at, 1)[0];
  });
  return kept.map((role) => role ?? left.shift());
}

// Gives a seat a role: the seat that held it takes this seat's old one (Hulao Gate turns the whole table).
export function withRole(lineUp: LineUp, seatIndex: number, role: string, registry: ContentRegistry): LineUp {
  const roles = lineUp.seats.map((s) => s.role);
  const holder = roles.indexOf(role);
  if (roles[seatIndex] === role || holder < 0) return lineUp;
  let next: (string | undefined)[];
  if (lineUp.modeId === 'hulao-gate') next = turnedHulaoRoles(seatIndex, role);
  else {
    next = [...roles];
    next[holder] = roles[seatIndex];
    next[seatIndex] = role;
  }
  return normalizeLineUp({ ...lineUp, seats: lineUp.seats.map((s, i) => ({ ...s, role: next[i] })) }, registry);
}

export function withShuffledRoles(lineUp: LineUp, registry: ContentRegistry, rng: RngState): LineUp {
  const roles = tableRoles(lineUp.modeId, lineUp.seats.length);
  const { items } = shuffle(roles, rng);
  return normalizeLineUp({ ...lineUp, seats: lineUp.seats.map((s, i) => ({ ...s, role: items[i] })) }, registry);
}

// The Generals the mode could deal this seat, whoever else has them.
function seatPool(lineUp: LineUp, seatIndex: number, registry: ContentRegistry): string[] {
  const { modeId, addOnPackIds } = lineUp;
  const role = lineUp.seats[seatIndex].role;
  if (modeId === 'guozhan') return generalPool(registry, 'kingdomWars', addOnPackIds).filter((id) => registry.generals.get(id)?.kingdom !== 'God');
  // Lü Bu's General is fixed.
  if (modeId === 'hulao-gate') return role === 'lubu' ? [] : hulaoGatePool(registry, addOnPackIds);
  if (role === 'lord') return identityLordPool(registry, addOnPackIds);
  const pool = identityPool(registry, addOnPackIds);
  return role === 'traitor' ? [...pool, ...godGenerals(registry, addOnPackIds)] : pool;
}

// The Generals a seat may take in a slot: what the mode could deal it and no other pick holds. A Guozhan pair shares a
// Force, and a Force is offered to an empty seat only while enough of its Generals are left to complete every half-filled
// pair of it, so a line-up can always be filled.
export function generalOptions(lineUp: LineUp, seatIndex: number, slot: Slot, registry: ContentRegistry): string[] {
  const taken = new Set(lineUp.seats.flatMap((s, i) => [i === seatIndex && slot === 'main' ? null : s.main, i === seatIndex && slot === 'deputy' ? null : s.deputy]));
  const free = seatPool(lineUp, seatIndex, registry).filter((id) => !taken.has(id));
  if (modeStyleOf(lineUp.modeId) === 'single') return slot === 'main' ? free : [];

  const kingdomOf = (id: string): Kingdom | undefined => registry.generals.get(id)?.kingdom;
  const partner = lineUp.seats[seatIndex][slot === 'main' ? 'deputy' : 'main'];
  if (partner) return free.filter((id) => kingdomOf(id) === kingdomOf(partner));
  const count = new Map<Kingdom | undefined, number>();
  for (const id of free) count.set(kingdomOf(id), (count.get(kingdomOf(id)) ?? 0) + 1);
  lineUp.seats.forEach((s, i) => {
    const half = i !== seatIndex && !(s.main && s.deputy) ? (s.main ?? s.deputy) : null;
    if (half) count.set(kingdomOf(half), (count.get(kingdomOf(half)) ?? 0) - 1);
  });
  return free.filter((id) => (count.get(kingdomOf(id)) ?? 0) >= 2);
}

const withPick = (lineUp: LineUp, seatIndex: number, slot: Slot, id: string | null): LineUp => ({
  ...lineUp,
  seats: lineUp.seats.map((s, i) => (i === seatIndex ? { ...s, [slot]: id } : s)),
});

// The nearest legal line-up: the seat count in the mode's range, the table's role set, and every pick that is not
// allowed back to Random (of two seats with one General, the first keeps it).
export function normalizeLineUp(lineUp: LineUp, registry: ContentRegistry): LineUp {
  const modeId = Object.hasOwn(MODE_REGISTRATIONS, lineUp.modeId) ? lineUp.modeId : 'guozhan';
  const addOnPackIds = addOnChoices(modeId).filter((id) => lineUp.addOnPackIds.includes(id));
  const { min, max } = seatLimitsFor(modeId, registry, addOnPackIds);
  const count = Math.min(max, Math.max(min, lineUp.seats.length));
  const wanted = Array.from({ length: count }, (_, i): SeatPick => lineUp.seats[i] ?? { main: null, deputy: null });
  const roles = settledRoles(modeId, wanted.map((s) => s.role));

  let result: LineUp = { modeId, addOnPackIds, seats: roles.map((role) => ({ ...(role ? { role } : {}), main: null, deputy: null })) };
  wanted.forEach((seat, i) => {
    for (const slot of ['main', 'deputy'] as const) {
      const id = seat[slot];
      if (id !== null && generalOptions(result, i, slot, registry).includes(id)) result = withPick(result, i, slot, id);
    }
  });
  return result;
}

// Draws every Random pick. Half-filled pairs come first, so no other seat takes the Generals they need.
export function fillLineUp(lineUp: LineUp, registry: ContentRegistry, rng: RngState): LineUp {
  const half = (s: SeatPick) => (s.main === null) !== (s.deputy === null);
  const order = lineUp.seats.map((_, i) => i).sort((a, b) => Number(half(lineUp.seats[b])) - Number(half(lineUp.seats[a])));
  let result = lineUp;
  let current = rng;
  for (const i of order) {
    for (const slot of ['main', 'deputy'] as const) {
      if (result.seats[i][slot] !== null) continue;
      const options = generalOptions(result, i, slot, registry);
      // Lü Bu's seat, and the Deputy of a one-General mode, have nothing to draw.
      if (options.length === 0) continue;
      const drawn = shuffle(options, current);
      current = drawn.rng;
      result = withPick(result, i, slot, drawn.items[0]);
    }
  }
  return result;
}
