import type { Abilities, AbilityModifiers, AbilityOwner, CardInstance, ContentRegistry, Damage, GameState, Seat } from 'engine';
import { isAway, isChained, isInPlay, skillsInPlay } from 'engine';
import { seatGender } from './gender';
import { ambushTarget } from './queries';

// The turn flag that switches off `seatId`'s Armor for the rest of the turn.
export const ARMOR_OFF = (seatId: string) => `armor-off:${seatId}`;

// Every ability active for a seat: its revealed Generals' skills (a hidden
// General's modifiers don't apply), then the cards it wears. Queries read
// modifiers through this, never by card or skill id. A new source of abilities here must also be covered by the skip
// checks of activeWithModifier (wornWithModifier, mayHaveInSkills), or its table-wide modifiers are missed.
export function activeAbilities(state: GameState, seatId: string, registry: ContentRegistry): Abilities[] {
  const skills = skillsInPlay(state, seatId, registry).filter((s) => !s.needsReveal).map((s) => s.skill);
  const seat = state.seats.find((s) => s.id === seatId);
  // An Armor turned off for the turn (Unprecedented) has no abilities.
  const armorOff = !!state.turn.flags?.[ARMOR_OFF(seatId)];
  const worn = seat ? (state.zones.find((z) => z.id === seat.equipped.zoneId)?.cards ?? []).filter((c) => !(armorOff && registry.cards.get(c.definitionId)?.equipSlot === 'armor')) : [];
  return [
    ...skills,
    ...worn.flatMap((card) => {
      const abilities = registry.cards.get(card.definitionId)?.abilities;
      return abilities ? [abilities] : [];
    }),
  ];
}

// Whether any worn card has the modifier `key`, on or not. One pass over the zones, not a search per seat.
function wornWithModifier(state: GameState, key: keyof AbilityModifiers, registry: ContentRegistry): boolean {
  for (const zone of state.zones) {
    if (zone.kind !== 'equip') continue;
    for (const card of zone.cards) if (registry.cards.get(card.definitionId)?.abilities?.modifiers?.[key]) return true;
  }
  return false;
}

// Whether `seat`'s skills might have the modifier `key`, on or not: true for any seat with a gained, granted or chosen
// skill, which are rare and cost as much to find as its abilities do to build.
function mayHaveInSkills(state: GameState, seat: Seat, key: keyof AbilityModifiers, registry: ContentRegistry): boolean {
  if (seat.gainedSkills?.length || seat.forms?.chosen || state.turn.grantedSkills?.some((g) => g.seatId === seat.id)) return true;
  if (!seat.generals) return false;
  for (const general of [seat.generals.main, seat.generals.deputy]) {
    for (const skill of (general && registry.generals.get(general.generalDefinitionId)?.skills) ?? []) if (skill.modifiers?.[key]) return true;
  }
  return false;
}

// The active abilities at the table that have the modifier `key`, with their owners, for modifiers that reach other seats.
// Read on every distance query, so a seat that cannot have one is passed over before its abilities are built. The two
// checks above must cover every source activeAbilities reads; whether an ability is on is left to it.
export function activeWithModifier(state: GameState, key: keyof AbilityModifiers, registry: ContentRegistry): { ownerSeatId: string; modifiers: AbilityModifiers }[] {
  const found: { ownerSeatId: string; modifiers: AbilityModifiers }[] = [];
  const worn = wornWithModifier(state, key, registry);
  for (const seat of state.seats) {
    if (!isInPlay(seat) || !(worn || mayHaveInSkills(state, seat, key, registry))) continue;
    for (const { modifiers } of activeAbilities(state, seat.id, registry)) if (modifiers?.[key]) found.push({ ownerSeatId: seat.id, modifiers });
  }
  return found;
}

// The hidden Generals' compulsory skills of a seat (not active: their modifiers are off until
// the General is revealed). Reveal-on-use asks which of them a play depends on.
export function hiddenCompulsorySkills(state: GameState, seatId: string, registry: ContentRegistry) {
  return skillsInPlay(state, seatId, registry, true).filter((s) => s.needsReveal && s.skill.compulsory);
}

// Whether `damage` is a Sha's own: a Sha (of any nature) dealt it, and it is not
// a hit passed along a chain. A propagated hit is no Sha damage: skills and
// weapons that key on a Sha's damage (Black Pommel, Intense Edge, Lament) skip it.
export function isShaDamage(damage: Damage): boolean {
  return damage.cause?.card?.as === 'sha' && !damage.chained;
}

// Whether `seatId`'s Sha ignores armour: an ability of its says so (Black Pommel), always or for now.
export function shaUserIgnoresArmor(state: GameState, seatId: string, registry: ContentRegistry): boolean {
  return activeAbilities(state, seatId, registry).some(({ modifiers }) => modifiers?.ignoresArmor || modifiers?.ignoresArmorWhen?.(state, seatId, registry));
}

// Whether armour has no effect on `damage`: it comes from a Sha whose user ignores armour.
export function armorIgnored(state: GameState, damage: Damage, registry: ContentRegistry): boolean {
  if (!isShaDamage(damage) || damage.source?.kind !== 'seat') return false;
  return shaUserIgnoresArmor(state, damage.source.seatId, registry) || (damage.target.kind === 'seat' && ambushTarget(state, damage.source.seatId, damage.target.seatId));
}

// Whether `cardId` can't target `seatId`: it is away from the table (Lure Tiger), or an ability of its says so (Wood
// Armor, Humility), says so while its hand is empty (Empty City), or says so
// of black Tools (Curtain; `colour` is the colour the Tool is used as).
export function untargetableBy(state: GameState, seatId: string, cardId: string, registry: ContentRegistry, colour?: 'red' | 'black' | 'none'): boolean {
  if (isAway(state, seatId)) return true;
  const seat = state.seats.find((s) => s.id === seatId);
  const handEmpty = !seat || (state.zones.find((z) => z.id === seat.hand.zoneId)?.cards.length ?? 0) === 0;
  const isTool = registry.cards.get(cardId)?.category === 'tool';
  return activeAbilities(state, seatId, registry).some(
    ({ modifiers }) =>
      !!modifiers?.untargetableBy?.includes(cardId) ||
      (handEmpty && !!modifiers?.untargetableWithEmptyHandBy?.includes(cardId)) ||
      (colour === 'black' && isTool && !!modifiers?.untargetableByBlackTools)
  );
}

// How many answers `seatId`'s attacks need: Shan to dodge its Sha, Sha each
// time in a Duel with it. Two with Matchless; two for a Sha against (or by) a
// female with Garden of Lust, or where any seat's ability says so (a siege); else
// one. `versus` is the other seat, given for a Sha only.
export function answersNeededAgainst(state: GameState, seatId: string, registry: ContentRegistry, versus?: string): 1 | 2 {
  if (activeAbilities(state, seatId, registry).some((a) => a.modifiers?.doubleAnswers || a.modifiers?.doubleAnswersWhen?.(state, seatId))) return 2;
  if (!versus) return 1;
  const garden = (holder: string, other: string) =>
    seatGender(state, other, registry) === 'female' && activeAbilities(state, holder, registry).some((a) => a.modifiers?.doubleAnswersWithFemale);
  if (garden(seatId, versus) || garden(versus, seatId)) return 2;
  const doubled = activeWithModifier(state, 'doubleShanFor', registry).some((a) => a.modifiers.doubleShanFor?.(state, a.ownerSeatId, seatId, versus));
  return doubled ? 2 : 1;
}

// The extra reach `seatId` has for using the card `cardId` (Blockade).
export function rangeBonusFor(state: GameState, seatId: string, cardId: string, registry: ContentRegistry): number {
  return activeAbilities(state, seatId, registry).reduce((sum, a) => sum + (a.modifiers?.rangeBonusFor?.[cardId] ?? 0), 0);
}

// The turn owner's seat id while its Complete Kill is in play (only it and the
// dying seat may use Peach), else null.
export function peachLockedTo(state: GameState, registry: ContentRegistry): string | null {
  const owner = state.turn.ownerSeatId;
  return activeAbilities(state, owner, registry).some((a) => a.modifiers?.peachOnlyOwnerAndDying || a.modifiers?.peachOnlyOwnerAndDyingWhen?.(state, owner)) ? owner : null;
}

// Whether `seatId`'s Tools ignore distance (Wondrous Talent).
export function toolsIgnoreDistance(state: GameState, seatId: string, registry: ContentRegistry): boolean {
  return activeAbilities(state, seatId, registry).some((a) => a.modifiers?.toolsIgnoreDistance);
}

// Whether something can chain `seatId` now: in play, not chained yet, and with no ability that refuses it.
export function canBeChained(state: GameState, seatId: string, registry: ContentRegistry): boolean {
  const inPlay = state.seats.some((s) => s.id === seatId && isInPlay(s));
  return inPlay && !isChained(state, seatId) && !activeAbilities(state, seatId, registry).some((a) => a.modifiers?.refusesChain?.(state, seatId, registry));
}

// Whether `owner`'s card is still worn by its seat.
export function isWornBy(state: GameState, owner: AbilityOwner): boolean {
  if (owner.kind !== 'equipment') return false;
  const zoneId = state.seats.find((s) => s.id === owner.seatId)?.equipped.zoneId;
  return !!state.zones.find((z) => z.id === zoneId)?.cards.some((c) => c.instanceId === owner.cardInstanceId);
}

// The worn card behind an equipment owner, wherever it now lies.
export function ownerCard(state: GameState, owner: AbilityOwner): CardInstance | undefined {
  if (owner.kind !== 'equipment') return undefined;
  return state.zones.flatMap((z) => z.cards).find((c) => c.instanceId === owner.cardInstanceId);
}
