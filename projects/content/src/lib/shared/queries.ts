import type { CardInstance, CardPlayedEvent, ContentRegistry, Damage, EngineEvent, EquipSlot, GameState, GeneralOwner, Target, UsedCard } from 'engine';
import { activeAbilities, activeWithModifier, hiddenCompulsorySkills } from './abilities';
import { isAway, isInPlay, usedCardKey } from 'engine';

// Seat-to-seat distance measured around the table over living seats only.
// Returns Infinity when either seat is missing from the living set (an
// already-eliminated or unknown seat): such a seat is unreachable rather than
// "at some distance", and a range check should treat it as out of range instead
// of crashing mid-resolution.
export function getSeatDistance(state: GameState, fromSeatId: string, toSeatId: string): number {
  // A seat away from the table (Lure Tiger) has no place in the ring.
  const living = state.seats.filter((s) => isInPlay(s) && !isAway(state, s.id)).sort((a, b) => a.index - b.index);
  const fromIdx = living.findIndex((s) => s.id === fromSeatId);
  const toIdx = living.findIndex((s) => s.id === toSeatId);
  if (fromIdx === -1 || toIdx === -1) {
    return Number.POSITIVE_INFINITY;
  }
  const n = living.length;
  const diff = Math.abs(fromIdx - toIdx);
  return Math.min(diff, n - diff);
}


function equippedSlot(state: GameState, seatId: string, slot: EquipSlot, registry: ContentRegistry) {
  const seat = state.seats.find((s) => s.id === seatId);
  const zone = seat && state.zones.find((z) => z.id === seat.equipped.zoneId);
  return zone?.cards.map((c) => registry.cards.get(c.definitionId)).find((d) => d?.equipSlot === slot);
}

// The turn flag a skill sets so `from`'s distance to `to` counts as 1 until the end of the turn (Swift and
// Deadly). It works one way only: `to`'s distance to `from` is unchanged.
export const distanceOneFlag = (fromSeatId: string, toSeatId: string) => `distance1:${fromSeatId}:${toSeatId}`;
export const distanceSetToOne = (state: GameState, fromSeatId: string, toSeatId: string) => !!state.turn.flags?.[distanceOneFlag(fromSeatId, toSeatId)];

// Whether `toSeatId` is within physical distance 1 of `fromSeatId`: next to it around the table, or set to 1
// for the turn. Mounts and distance skills don't count.
export function isPhysicallyNear(state: GameState, fromSeatId: string, toSeatId: string): boolean {
  return getSeatDistance(state, fromSeatId, toSeatId) <= 1 || distanceSetToOne(state, fromSeatId, toSeatId);
}

// Distance for targeting: living-seat ring distance, +1 if the target rides a
// defensive mount, −1 if the attacker rides an offensive mount, plus the
// attacker's distance modifiers (Horsemanship) and those of the whole table
// (distanceAura), never below 1.
export function seatDistance(state: GameState, fromSeatId: string, toSeatId: string, registry: ContentRegistry): number {
  if (distanceSetToOne(state, fromSeatId, toSeatId) && !isAway(state, fromSeatId) && !isAway(state, toSeatId)) return 1;
  const base = getSeatDistance(state, fromSeatId, toSeatId);
  if (!Number.isFinite(base)) return base;
  const defensive = equippedSlot(state, toSeatId, 'defensiveMount', registry) ? 1 : 0;
  const offensive = equippedSlot(state, fromSeatId, 'offensiveMount', registry) ? 1 : 0;
  const skills = activeAbilities(state, fromSeatId, registry).reduce(
    (sum, a) => sum + (a.modifiers?.distanceToOthers ?? 0) + (a.modifiers?.distanceToOthersFrom?.(state, fromSeatId) ?? 0),
    0
  );
  const toMe = activeAbilities(state, toSeatId, registry).reduce((sum, a) => sum + (a.modifiers?.distanceToMe ?? 0), 0);
  return Math.max(1, base + defensive - offensive + skills + toMe + distanceAura(state, fromSeatId, toSeatId, registry));
}

/** What the table's formation-like abilities add to the distance from one seat to another. */
export function distanceAura(state: GameState, fromSeatId: string, toSeatId: string, registry: ContentRegistry): number {
  return activeWithModifier(state, 'distanceTo', registry).reduce((sum, a) => sum + (a.modifiers.distanceTo?.(state, a.ownerSeatId, fromSeatId, toSeatId) ?? 0), 0);
}

// How far the seat can attack: its weapon's reach, or 1 unarmed.
export function attackRange(state: GameState, seatId: string, registry: ContentRegistry): number {
  const base = equippedSlot(state, seatId, 'weapon', registry)?.weaponRange ?? 1;
  // Auras: every living seat's abilities may add to this seat's range.
  const bonus = state.seats
    .filter(isInPlay)
    .reduce((sum, owner) => sum + activeAbilities(state, owner.id, registry).reduce((n, a) => n + (a.modifiers?.attackRangeBonusTo?.(state, owner.id, seatId, registry) ?? 0), 0), 0);
  return base + bonus;
}

// Whether `to` is within `from`'s attack range: by distance, or because a living seat's ability says so.
export function inAttackRange(state: GameState, from: string, to: string, registry: ContentRegistry): boolean {
  if (seatDistance(state, from, to, registry) <= attackRange(state, from, registry)) return true;
  return from !== to && state.seats.filter(isInPlay).some((owner) => activeAbilities(state, owner.id, registry).some((a) => a.modifiers?.putsInRange?.(state, owner.id, from, to, registry)));
}

// Turn flags that change the turn owner's Sha for the rest of the turn (set by
// skills: Heaven's Justice). Named for what they do, so any skill may set them.
export const SHA_FLAGS = {
  extraPlay: 'sha-extra-play',
  // The turn owner may use 1 Sha fewer this turn (Enemy Foresight).
  oneFewer: 'sha-one-fewer',
  anyDistance: 'sha-any-distance',
  extraTarget: 'sha-extra-target',
  none: 'sha-none',
  // No Sha may answer a window this turn (Galloping General, option 1); `none` bars only playing one.
  noAnswer: 'sha-no-answer',
} as const;

// Ambush: after a won Compete the turn owner's Sha at that opponent ignore its armor and distance and are not counted
// toward the Sha limit. The turn flag names both seats; plays at the opponent are tallied apart under AMBUSH_PLAYS.
export const AMBUSH_PLAYS = 'ambush-sha';
export const ambushFlagOf = (userSeatId: string, targetSeatId: string) => `ambush:${userSeatId}:${targetSeatId}`;
export function ambushTarget(state: GameState, userSeatId: string, targetSeatId: string): boolean {
  return state.turn.ownerSeatId === userSeatId && !!state.turn.flags?.[ambushFlagOf(userSeatId, targetSeatId)];
}
// Sha plays this turn that count toward the limit: every play but those at an Ambush opponent.
export const shaPlaysCounted = (state: GameState): number => (state.turn.cardPlays?.['sha'] ?? 0) - (state.turn.abilityUses?.[AMBUSH_PLAYS] ?? 0);

// Whether `flag` holds for `seatId`'s Sha now (only in its own turn).
export function shaFlag(state: GameState, seatId: string, flag: string): boolean {
  return state.turn.ownerSeatId === seatId && !!state.turn.flags?.[flag];
}

// Sha plays allowed per turn: the highest any active ability allows, else 1;
// one more after a won Heaven's Justice (SHA_FLAGS.extraPlay).
export function shaLimit(state: GameState, seatId: string, registry: ContentRegistry, withHidden = false): number {
  const hidden = withHidden ? hiddenCompulsorySkills(state, seatId, registry).map((s) => s.skill) : [];
  const abilities = [...activeAbilities(state, seatId, registry), ...hidden];
  const base = Math.max(1, ...abilities.map((a) => a.modifiers?.shaLimit ?? 1));
  return base + abilities.reduce((n, a) => n + (a.modifiers?.extraShaPlays ?? 0), 0) + (shaFlag(state, seatId, SHA_FLAGS.extraPlay) ? 1 : 0) - (shaFlag(state, seatId, SHA_FLAGS.oneFewer) ? 1 : 0);
}

// The hidden General a Sha play now depends on: it is beyond the limit of the revealed abilities but
// within what a hidden compulsory skill allows (Roar). Playing it reveals that General. Null: no reveal.
export function shaPlayRevealOwner(state: GameState, seatId: string, registry: ContentRegistry): GeneralOwner | null {
  const played = shaPlaysCounted(state);
  if (played < shaLimit(state, seatId, registry)) return null;
  const needed = hiddenCompulsorySkills(state, seatId, registry).find((s) => played < Math.max(1, s.skill.modifiers?.shaLimit ?? 1) + (s.skill.modifiers?.extraShaPlays ?? 0) + (shaFlag(state, seatId, SHA_FLAGS.extraPlay) ? 1 : 0));
  return needed && needed.owner.kind === 'general' ? needed.owner : null;
}

// What a physical card of `definitionId` counts as when used as itself: the
// card it plays as (a Fire Attack is a Sha), else itself.
export function playsAsOf(registry: ContentRegistry, definitionId: string): string {
  return registry.cards.get(definitionId)?.playsAs ?? definitionId;
}

// Whether a physical card is a Sha: Sha itself, Fire Attack or Lightning Attack.
export function isShaCard(registry: ContentRegistry, definitionId: string): boolean {
  return playsAsOf(registry, definitionId) === 'sha';
}

// Every living seat other than `seatId`, as single-target lists, in seat order.
export function otherLivingSeatTargets(state: GameState, seatId: string): Target[][] {
  return [...state.seats]
    .sort((a, b) => a.index - b.index)
    .filter((s) => s.id !== seatId && isInPlay(s))
    .map((s) => [{ kind: 'seat' as const, seatId: s.id }]);
}

// The cards in `seatId`'s hand.
export function handOf(state: GameState, seatId: string): CardInstance[] {
  const seat = state.seats.find((s) => s.id === seatId);
  return (seat && state.zones.find((z) => z.id === seat.hand.zoneId)?.cards) ?? [];
}

// The Peach just played to save `ownerSeatId` from the brink of death, by another seat: the latest card played
// when no heal has landed since (the rescue heals first thing, so a later heal is not this Peach's).
export function rescuePlayedFor(state: GameState, ownerSeatId: string): { seatId: string } | null {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const entry = state.log[i];
    if (entry.kind === 'HealEvent') return null;
    if (entry.kind !== 'CardPlayedEvent') continue;
    const peach = entry.card.as === 'peach' && entry.inResponseTo?.dyingSeatId === ownerSeatId && entry.seatId !== ownerSeatId;
    return peach ? { seatId: entry.seatId } : null;
  }
  return null;
}

type TurnBegan = Extract<EngineEvent, { kind: 'TurnAdvancedEvent' }>;

// The log of the turn that ended as the turn of `began` was logged: back to the turn before it, or to the start of the game.
// Turn numbers are never used twice, so a turn that was only passed over (a face-down seat's) has a log of its own.
function turnBefore(state: GameState, began: TurnBegan): EngineEvent[] {
  const end = state.log.findIndex((e) => e.kind === 'TurnAdvancedEvent' && e.turnNumber === began.turnNumber);
  if (end === -1) return [];
  let start = end;
  while (start > 0 && state.log[start - 1].kind !== 'TurnAdvancedEvent') start--;
  return state.log.slice(start, end);
}

/** Whether `seatId` killed another player in the turn that ended as the turn of `began` was logged. */
export function killedInTurnBefore(state: GameState, began: TurnBegan, seatId: string): boolean {
  return turnBefore(state, began).some((e) => e.kind === 'SeatEliminatedEvent' && e.killerSeatId === seatId && e.seatId !== seatId);
}

/** Whether `seatId`'s ability `abilityId` had `outcome` in the turn that ended as the turn of `began` was logged. */
export function abilityAppliedInTurnBefore(state: GameState, began: TurnBegan, seatId: string, abilityId: string, outcome: string): boolean {
  return turnBefore(state, began).some((e) => e.kind === 'AbilityUsedEvent' && e.owner.seatId === seatId && e.abilityId === abilityId && e.outcome === outcome);
}

/**
 * Whether the player whose turn ended as the turn of `began` was logged discarded a hand card in its Discard Phase. A card a
 * skill of theirs put elsewhere on its way (`insteadOf`) counts; what they held as they died does not.
 */
export function discardedInTurnBefore(state: GameState, began: TurnBegan): boolean {
  const discardPile = state.zones.find((z) => z.kind === 'discardPile')?.id;
  // The player in their Discard Phase, while it lasts.
  let discarding: string | undefined;
  for (const e of turnBefore(state, began)) {
    if (e.kind === 'PhaseChangedEvent') discarding = e.phase === 'Discard' ? e.seatId : undefined;
    else if (e.kind === 'SeatEliminatedEvent' && e.seatId === discarding) discarding = undefined;
    else if (e.kind === 'CardMovedEvent' && discarding && (e.insteadOf ?? e.toZoneId) === discardPile) {
      if (e.fromZoneId === state.seats.find((s) => s.id === discarding)?.hand.zoneId) return true;
    }
  }
  return false;
}

// The latest use of the card (as what it was used), read off the log; with a seat, the latest by that seat.
export function lastUseOf(state: GameState, card: UsedCard, seatId?: string): CardPlayedEvent | undefined {
  const key = usedCardKey(card);
  for (let i = state.log.length - 1; i >= 0; i--) {
    const e = state.log[i];
    if (e.kind === 'CardPlayedEvent' && (!seatId || e.seatId === seatId) && e.card.as === card.as && usedCardKey(e.card) === key) return e;
  }
  return undefined;
}

// Whether the damage is what its source's own card does to the player it was used on, read off the log: that seat used the card
// last, and the damaged player is one of its targets, or the one a Sha was moved to. Damage passed along chains or moved to
// another player is not.
export function targetedByCardOfDamage(state: GameState, damage: Damage): boolean {
  const { source, target, chained, cause } = damage;
  if (source?.kind !== 'seat' || target.kind !== 'seat' || chained || !cause?.card) return false;
  const use = lastUseOf(state, cause.card);
  if (!use || use.seatId !== source.seatId) return false;
  return cause.aimedAt ? cause.aimedAt === target.seatId : use.targets.some((t) => t.kind === 'seat' && t.seatId === target.seatId);
}
