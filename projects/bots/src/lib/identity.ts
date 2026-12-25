import type { CardPlayedEvent, DamageDealtEvent, GameState, Seat } from 'engine';
import { isCertain, roleChances } from './role-deals';
import { ROLE_READING } from './role-weights';

// What an Identity bot can tell about roles. Pure, and it imports neither helpers nor targeting
// (helpers imports this file for `isAlly`), so the hostile-card set and the log reading are kept here.

export type Stance = 'loyal' | 'rebel' | 'unknown';

const LIKELY_LOYAL = 2;
const LIKELY_REBEL = -2;
const HELPED_LORD = 1;
const HIT_LORD = -2;
const HIT_LOYAL = -1;

// Cards that, played at a seat outside a response, are an attack (the same set as targeting.ts).
const HOSTILE_CARDS = new Set(['sha', 'duel', 'steal', 'break', 'capture', 'starvation', 'barbarians', 'hail-of-arrows', 'lightning']);
// Cards that help the seat they are played at or for.
const HELPING_CARDS = new Set(['peach']);
const COUNTER_CARDS = new Set(['wuxie', 'wuxie-guo']);

const seatTarget = (target: { kind: string; seatId?: string } | null | undefined): string | undefined => (target?.kind === 'seat' ? target.seatId : undefined);

// `Seat.role` is a plain string and the state carries no mode id, so a seat counts as Identity only when its role is one
// of the four Identity roles.
const IDENTITY_ROLES: ReadonlySet<string> = new Set(['lord', 'loyalist', 'rebel', 'traitor']);

export const isIdentityView = (_view: GameState, me: Seat): boolean => me.role !== undefined && IDENTITY_ROLES.has(me.role);

// The views a bot reads by role deals (role-deals.ts). Any other view gets the older loyalty score below, which the
// frozen policies keep. A copy of a marked view is not marked, so bot code passes the view on as it is.
const dealsViews = new WeakSet<GameState>();
export const markDealsReading = (view: GameState): void => void dealsViews.add(view);
export const readsDeals = (view: GameState): boolean => dealsViews.has(view);

// Self, the Lord (public) and any seat whose role was revealed (a dead seat).
export function knownRoleOf(_view: GameState, me: Seat, other: Seat): string | undefined {
  if (other.id === me.id || other.role === 'lord' || other.roleRevealed) return other.role;
  return undefined;
}

const lordOf = (view: GameState): Seat | undefined => view.seats.find((s) => s.role === 'lord');

type Log = NonNullable<GameState['log']>;

// What one pass over a log gave, kept per log so a decision that asks about every pair of seats reads the log once
// per seat, not once per pair. An entry is used only while the log has the same length and the Lord is the same seat.
interface LogReading {
  length: number;
  lordId: string | undefined;
  base: Map<string, number>;
  loyalty: Map<string, number>;
  hostile: Map<string, number>;
  // Victim to the seats that dealt it damage (an area card's damage aside), for the grudge rule.
  grudges: Map<string, Set<string>>;
}
const EMPTY_LOG: Log = [];
const readings = new WeakMap<Log, LogReading>();

function readingOf(view: GameState): { log: Log; reading: LogReading } {
  const log = view.log ?? EMPTY_LOG;
  const lordId = lordOf(view)?.id;
  const cached = readings.get(log);
  if (cached && cached.length === log.length && cached.lordId === lordId) return { log, reading: cached };
  const reading: LogReading = { length: log.length, lordId, base: baseScores(log, lordId), loyalty: new Map(), hostile: new Map(), grudges: grudgesIn(log) };
  readings.set(log, reading);
  return { log, reading };
}

// Cards whose damage hits everyone alike, so it says nothing about who dealt it.
const AREA_CARDS = new Set(['barbarians', 'hail-of-arrows']);

// Who dealt whom damage, per victim: a seat source other than the victim, an area card's damage left out.
function grudgesIn(log: Log): Map<string, Set<string>> {
  const grudges = new Map<string, Set<string>>();
  for (const event of log) {
    if (event.kind !== 'DamageDealtEvent') continue;
    const { damage } = event as DamageDealtEvent;
    const source = seatTarget(damage.source);
    const victim = seatTarget(damage.target);
    if (!source || !victim || source === victim || damage.amount <= 0 || AREA_CARDS.has(damage.cause?.card?.as ?? '')) continue;
    grudges.set(victim, (grudges.get(victim) ?? new Set<string>()).add(source));
  }
  return grudges;
}

// Whether `other` has dealt `me` damage, per the public log: then `other` is no ally of `me`, whatever its
// loyalty score says. The Lord is exempt (a Loyalist still sides with the Lord who hit them).
export function hasGrudge(view: GameState, me: Seat, other: Seat): boolean {
  if (other.id === me.id || knownRoleOf(view, me, other) === 'lord') return false;
  return readingOf(view).reading.grudges.get(me.id)?.has(other.id) ?? false;
}

// The score from help and hits on the Lord, before the penalty for hitting a suspected Loyalist.
function baseScores(log: Log, lordId: string | undefined): Map<string, number> {
  const scores = new Map<string, number>();
  const add = (seatId: string, by: number): void => void scores.set(seatId, (scores.get(seatId) ?? 0) + by);
  if (!lordId) return scores;
  for (const event of log) {
    if (event.kind === 'DamageDealtEvent') {
      const { damage } = event as DamageDealtEvent;
      const source = seatTarget(damage.source);
      if (source && seatTarget(damage.target) === lordId) add(source, HIT_LORD);
    } else if (event.kind === 'CardPlayedEvent') {
      const played = event as CardPlayedEvent;
      const aimed = played.targets.some((t) => seatTarget(t) === lordId);
      if (!played.inResponseTo && HOSTILE_CARDS.has(played.card.as) && aimed) add(played.seatId, HIT_LORD);
      // A HealEvent names no source, so help is read from the card: a Peach played on the Lord (or to save
      // the dying Lord), or a Wuxie that cancelled a Tool on the Lord.
      else if (HELPING_CARDS.has(played.card.as) && (aimed || played.inResponseTo?.dyingSeatId === lordId)) add(played.seatId, HELPED_LORD);
      else if (COUNTER_CARDS.has(played.card.as) && played.inResponseTo?.targetSeatId === lordId) add(played.seatId, HELPED_LORD);
    }
  }
  return scores;
}

// How many hostile acts `seat` has made against the Lord (a hit, or a hostile card played outside a response).
export function hostileActsAgainstLord(view: GameState, seat: Seat): number {
  const { log, reading } = readingOf(view);
  const lordId = reading.lordId;
  if (!lordId || seat.id === lordId) return 0;
  const known = reading.hostile.get(seat.id);
  if (known !== undefined) return known;
  let acts = 0;
  for (const event of log) {
    if (event.kind === 'DamageDealtEvent') {
      const { damage } = event as DamageDealtEvent;
      if (seatTarget(damage.source) === seat.id && seatTarget(damage.target) === lordId) acts += 1;
    } else if (event.kind === 'CardPlayedEvent') {
      const played = event as CardPlayedEvent;
      if (played.seatId === seat.id && !played.inResponseTo && HOSTILE_CARDS.has(played.card.as) && played.targets.some((t) => seatTarget(t) === lordId)) acts += 1;
    }
  }
  reading.hostile.set(seat.id, acts);
  return acts;
}

// How loyal `seat` looks to the Lord, from the public log alone.
export function loyaltyScore(view: GameState, seat: Seat): number {
  const { log, reading } = readingOf(view);
  const known = reading.loyalty.get(seat.id);
  if (known !== undefined) return known;
  const lordId = reading.lordId;
  const base = reading.base;
  let score = base.get(seat.id) ?? 0;
  for (const event of log) {
    const hits: string[] = [];
    if (event.kind === 'DamageDealtEvent') {
      const { damage } = event as DamageDealtEvent;
      if (seatTarget(damage.source) === seat.id) hits.push(seatTarget(damage.target) ?? '');
    } else if (event.kind === 'CardPlayedEvent') {
      const played = event as CardPlayedEvent;
      if (played.seatId === seat.id && !played.inResponseTo && HOSTILE_CARDS.has(played.card.as)) hits.push(...played.targets.map((t) => seatTarget(t) ?? ''));
    }
    for (const victim of hits) if (victim && victim !== lordId && victim !== seat.id && (base.get(victim) ?? 0) >= LIKELY_LOYAL) score += HIT_LOYAL;
  }
  reading.loyalty.set(seat.id, score);
  return score;
}

// Known roles decide (Lord and Loyalist side with the Lord, Rebel against, Traitor unknown); else the role chances on a
// marked view, or the score.
export function stanceOf(view: GameState, me: Seat, other: Seat): Stance {
  const known = knownRoleOf(view, me, other);
  if (known !== undefined) return known === 'lord' || known === 'loyalist' ? 'loyal' : known === 'rebel' ? 'rebel' : 'unknown';
  if (readsDeals(view)) {
    const chances = roleChances(view, me, other);
    return chances.loyalist >= ROLE_READING.ally ? 'loyal' : chances.rebel >= ROLE_READING.ally ? 'rebel' : 'unknown';
  }
  const score = loyaltyScore(view, other);
  return score >= LIKELY_LOYAL ? 'loyal' : score <= LIKELY_REBEL ? 'rebel' : 'unknown';
}

// Whether `other` counts as an ally of `me` in an Identity game.
export function identityAlly(view: GameState, me: Seat, other: Seat): boolean {
  if (other.id === me.id) return true;
  const otherIsLord = knownRoleOf(view, me, other) === 'lord';
  // A seat that has hit me is a foe, even one that looks loyal; only role chances that leave no doubt outweigh it.
  if (hasGrudge(view, me, other) && !(readsDeals(view) && isCertain(roleChances(view, me, other)))) return false;
  switch (me.role) {
    case 'lord':
      return stanceOf(view, me, other) === 'loyal';
    case 'loyalist':
      return otherIsLord || stanceOf(view, me, other) === 'loyal';
    case 'rebel':
      return !otherIsLord && stanceOf(view, me, other) === 'rebel';
    case 'traitor': {
      if (!otherIsLord) return false;
      const others = view.seats.filter((s) => !s.eliminated && s.id !== me.id && s.id !== other.id);
      // The Rebels win if the Lord dies while any seat but the Traitor lives, so he guards the Lord until the final duel.
      return others.length >= 1;
    }
    default:
      return false;
  }
}
