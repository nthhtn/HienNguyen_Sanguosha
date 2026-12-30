import { baseSkillId, distanceAura } from 'content';
import type { CardInstance, ContentRegistry, GameState, PendingChoice, PendingSelection, Seat } from 'engine';
import { isInPlay, livingSeatOrderFrom, slotSilenced, slotSkills } from 'engine';
import { definitionIdOf, handCards, isAlly, keepRank, leastUseful, lowestHpFirst, mayHarm, isShaCard, rankHarmTargets, TargetRanker } from './helpers';
import { harmTargetsOf } from './waste';

// The stage 9 spec's bot rules for the Fire skills. Bots don't read content's
// range rules, so distance is worked out here the same way: seats round the
// table, +1 to a seat riding a defensive horse, -1 riding an offensive one,
// plus the bot's own revealed Generals' distance modifiers (Horsemanship) and
// what the whole table's add (content's distanceAura).

const others = (view: GameState, me: Seat) => view.seats.filter((s) => isInPlay(s) && s.id !== me.id);
// With nobody else to pick, the one best able to take a hit.
const byHighestHp = (seats: Seat[]) => [...seats].sort((a, b) => b.combinedHp - a.combinedHp || a.index - b.index);
const weakest = (seats: Seat[]) => [...seats].sort(lowestHpFirst)[0];
const handSize = (view: GameState, seat: Seat) => view.zones.find((z) => z.id === seat.hand.zoneId)?.cards.length ?? 0;
const cardOf = (view: GameState, id: string) => view.zones.flatMap((z) => z.cards).find((c) => c.instanceId === id);
const byRank = (view: GameState, ids: readonly string[]) => [...ids].sort((a, b) => (cardOf(view, a)?.rank ?? 0) - (cardOf(view, b)?.rank ?? 0));
const isWeapon = (registry: ContentRegistry, c: CardInstance) => registry.cards.get(c.definitionId)?.equipSlot === 'weapon';
const worn = (view: GameState, seat: Seat) => view.zones.find((z) => z.id === seat.equipped.zoneId)?.cards ?? [];

const rides = (view: GameState, seat: Seat, registry: ContentRegistry, slot: 'defensiveMount' | 'offensiveMount') =>
  worn(view, seat).some((c) => registry.cards.get(c.definitionId)?.equipSlot === slot);

// `from`'s revealed Generals' distance modifiers (Horsemanship: -1; Military Farm: -1 per Farm); none from a General that lost its skills.
const skillDistance = (view: GameState, from: Seat, registry: ContentRegistry) =>
  (['main', 'deputy'] as const)
    .filter((slot) => !slotSilenced(from, slot))
    .flatMap((slot) => {
      const general = from.generals?.[slot];
      return general?.revealed ? slotSkills(registry.generals.get(general.generalDefinitionId), slot) : [];
    })
    .reduce((sum, s) => sum + (s.modifiers?.distanceToOthers ?? 0) + (s.modifiers?.distanceToOthersFrom?.(view, from.id) ?? 0), 0);

// The distance from `from` to `to`, as content measures it for targeting.
function distance(view: GameState, from: Seat, to: Seat, registry: ContentRegistry): number {
  const order = livingSeatOrderFrom(view, from.id);
  const i = order.indexOf(to.id);
  if (i < 0) return Infinity;
  const ring = Math.min(i, order.length - i);
  const horses = (rides(view, to, registry, 'defensiveMount') ? 1 : 0) - (rides(view, from, registry, 'offensiveMount') ? 1 : 0);
  return Math.max(1, ring + horses + skillDistance(view, from, registry) + distanceAura(view, from.id, to.id, registry));
}

// How far `seat` reaches: its worn Weapon's range, else 1.
const reach = (view: GameState, seat: Seat, registry: ContentRegistry) =>
  Math.max(1, ...worn(view, seat).map((c) => registry.cards.get(c.definitionId)?.weaponRange ?? 1));

// Whether `seat` has `other` in its attack range.
export const reaches = (view: GameState, seat: Seat, other: Seat, registry: ContentRegistry): boolean => distance(view, seat, other, registry) <= reach(view, seat, registry);

// Non-allies within `seat`'s reach that the bot may harm (rule E1: given a ranker, no HOLD_FIRE seat).
const nonAlliesInReach = (view: GameState, me: Seat, seat: Seat, registry: ContentRegistry, rank: TargetRanker | undefined) =>
  others(view, seat).filter((s) => s.id !== me.id && mayHarm(view, me, s, rank) && reaches(view, seat, s, registry));

// A Weapon in hand for a Weapon slot already filled.
const spareWeapons = (view: GameState, me: Seat, registry: ContentRegistry) =>
  worn(view, me).some((c) => isWeapon(registry, c)) ? handCards(view, me).filter((c) => isWeapon(registry, c)) : [];

// The stronger non-allies Rouse the Tiger would compete with: a hand card, and another non-ally in reach (one
// the bot may harm, rule E1).
const rousable = (view: GameState, me: Seat, registry: ContentRegistry, rank: TargetRanker | undefined) =>
  others(view, me).filter((s) => !isAlly(me, s, view) && s.combinedHp > me.combinedHp && handSize(view, s) > 0 && nonAlliesInReach(view, me, s, registry, rank).length > 0);

const highCard = (view: GameState, me: Seat) => handCards(view, me).some((c) => c.rank >= 10);

// Clubs worth recasting: ranked below Shan (never a Peach).
const spareClubs = (view: GameState, me: Seat, registry: ContentRegistry, ids = handCards(view, me).map((c) => c.instanceId)) =>
  ids.filter((id) => cardOf(view, id)?.suit === 'club' && keepRank(view, registry, id) < 3);

export function wantsFireActive(view: GameState, me: Seat, skillId: string, registry: ContentRegistry, rank?: TargetRanker): boolean | null {
  const hand = handCards(view, me);
  switch (baseSkillId(skillId)) {
    case 'shackle':
      return spareClubs(view, me, registry).length > 0;
    case 'assault':
      return nonAlliesInReach(view, me, me, registry, rank).length > 0 && (spareWeapons(view, me, registry).length > 0 || me.combinedHp >= 3);
    case 'rouse-the-tiger':
      return highCard(view, me) && rousable(view, me, registry, rank).length > 0;
    case 'heavens-justice':
    case 'ambush': // the same bet: a high card and Sha to follow it with
      return hand.filter((c) => isShaCard(registry, c.definitionId)).length >= 2 && highCard(view, me) && others(view, me).some((s) => mayHarm(view, me, s, rank) && handSize(view, s) > 0);
    default:
      return null;
  }
}

export function wantsFire(view: GameState, me: Seat, choice: PendingChoice, rank?: TargetRanker): boolean | null {
  if (choice.reason.kind !== 'ability') return null;
  const target = view.seats.find((s) => s.id === (choice.reason as { targetSeatId?: string }).targetSeatId);
  switch (baseSkillId(choice.reason.abilityId)) {
    case 'nirvana':
    case 'eight-arrays':
    case 'eternal-loyalty':
    case 'qin-music':
      return true;
    // The Stars: never exchanged, no wind; fog only when hurt.
    case 'seven-stars':
    case 'fierce-wind':
      return false;
    case 'heavy-fog':
      return me.combinedHp <= 2;
    case 'sudden-attack':
      return !!target && mayHarm(view, me, target, rank);
    case 'dueling-heroes':
      return handCards(view, me).length >= 3 && others(view, me).some((s) => mayHarm(view, me, s, rank));
    default:
      return null;
  }
}

export function fireSelection(view: GameState, me: Seat, selection: PendingSelection, registry: ContentRegistry, rank?: TargetRanker): string[] | 'cancel' | null {
  const eligible = selection.eligibleIds;
  const then = selection.then;
  // Competing: the user its highest card; a target its highest against a non-ally, its lowest against an ally.
  if (then.kind === 'skill-step' && (then.step.step === 'compete-user' || then.step.step === 'compete-target')) {
    const user = view.seats.find((s) => s.id === then.step.owner.seatId);
    const highest = then.step.step === 'compete-user' || !user || !isAlly(me, user, view);
    const ranked = byRank(view, eligible);
    return [highest ? ranked[ranked.length - 1] : ranked[0]];
  }
  // Blaze: show the least useful card; discard the least useful match.
  if (then.kind === 'card-step' && (then.step.step === 'blaze-shown' || then.step.step === 'blaze-hit')) {
    const nonPeach = eligible.filter((id) => definitionIdOf(view, id) !== 'peach');
    return leastUseful(view, registry, nonPeach.length > 0 ? nonPeach : eligible).slice(0, 1);
  }
  if (selection.reason.kind !== 'ability') return null;
  const seats = eligible.map((id) => view.seats.find((s) => s.id === id)).filter((s): s is Seat => !!s);
  switch (baseSkillId(selection.reason.abilityId)) {
    case 'rouse-the-tiger': {
      const pick = weakest(rousable(view, me, registry, rank).filter((s) => eligible.includes(s.id)));
      return pick ? [pick.id] : 'cancel';
    }
    case 'heavens-justice':
    case 'ambush': {
      const [pick] = rankHarmTargets(view, me, seats.filter((s) => !isAlly(me, s, view)).map((s) => s.id), rank, lowestHpFirst);
      return pick ? [pick.id] : 'cancel';
    }
    case 'assault': {
      // A spare Weapon, else none: lose 1 HP.
      const spare = spareWeapons(view, me, registry).map((c) => c.instanceId).filter((id) => eligible.includes(id));
      return spare.slice(0, 1);
    }
    case 'shackle': {
      const clubs = leastUseful(view, registry, spareClubs(view, me, registry, eligible));
      return clubs.length > 0 ? [clubs[0]] : 'cancel';
    }
    default:
      return null;
  }
}

export function fireChoice(view: GameState, me: Seat, choice: PendingChoice, registry: ContentRegistry, rank?: TargetRanker): string | null {
  if (choice.reason.kind !== 'ability') return null;
  const seats = choice.options.flatMap((o) => (o.shows.kind === 'seat' ? [view.seats.find((s) => s.id === (o.shows as { seatId: string }).seatId)!] : []));
  switch (baseSkillId(choice.reason.abilityId)) {
    // Rules E1, E3: the best seat to harm (the weakest non-ally without a ranker); when the ranker leaves none,
    // the frozen order's non-ally before any ally.
    case 'assault':
    case 'rouse-the-tiger':
      return (harmTargetsOf(view, me, choice, registry, rank, lowestHpFirst)[0] ?? harmTargetsOf(view, me, choice, registry, undefined, lowestHpFirst)[0] ?? byHighestHp(seats.filter((s) => s.id !== me.id))[0] ?? seats[0])?.id ?? null;
    case 'eternal-loyalty': {
      // Kingdom Wars Eternal Loyalty stops at 5 cards, so a seat is only short up to that cap.
      const cap = choice.reason.kind === 'ability' && choice.reason.abilityId === 'kingdomWars:eternal-loyalty' ? 5 : Infinity;
      const short = (s: Seat) => Math.min(s.maxCombinedHp, cap) - handSize(view, s);
      const ally = seats.filter((s) => s.id !== me.id && isAlly(me, s, view)).sort((a, b) => short(b) - short(a))[0];
      return (ally && short(ally) > short(me) ? ally : me).id;
    }
    case 'sudden-attack': {
      // A worn card (its worth is known), else the hidden hand.
      const equipment = choice.options.find((o) => o.shows.kind === 'card');
      return (equipment ?? choice.options[0])?.id ?? null;
    }
    default:
      return null;
  }
}

