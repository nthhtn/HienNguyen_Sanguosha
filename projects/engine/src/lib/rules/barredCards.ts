import type { BarredPicks, CardInstance, GameState, PendingSelection } from '../domain/types';
import { colourOf } from '../domain/usedCard';
import type { ContentRegistry, SkillDefinition } from '../registry/types';
import { skillsInPlay } from '../skills/generalSkills';
import { colourBarredFlag } from './cardFlags';

export type CardColour = 'red' | 'black';
const COLOURS: readonly CardColour[] = ['red', 'black'];

// The colours of hand cards `seatId` may not use or play until the turn ends. Public, as the flags are. None for an eliminated
// seat, which uses no cards.
export function barredColours(state: GameState, seatId: string): CardColour[] {
  const { flags } = state.turn;
  return flags && !state.seats.find((s) => s.id === seatId)?.eliminated ? COLOURS.filter((colour) => flags[colourBarredFlag(seatId, colour)]) : [];
}

// The suit `card` counts as for the holder of `skills` (Beauty).
export function suitReadWith(skills: readonly SkillDefinition[], card: CardInstance): CardInstance['suit'] {
  return skills.reduce<CardInstance['suit']>((suit, skill) => skill.modifiers?.suitAs?.[card.suit] ?? suit, card.suit);
}

const handOf = (state: GameState, seatId: string): readonly CardInstance[] => {
  const zoneId = state.seats.find((s) => s.id === seatId)?.hand.zoneId;
  return state.zones.find((z) => z.id === zoneId)?.cards ?? [];
};

const colourReader = (state: GameState, seatId: string, registry: ContentRegistry): ((card: CardInstance) => CardColour) => {
  const skills = skillsInPlay(state, seatId, registry).map(({ skill }) => skill);
  return (card) => colourOf({ suit: suitReadWith(skills, card) });
};

// Whether `seatId` may not use or play `card` this turn: it is in its own hand, and its colour, as its skills read it, is barred.
// Worn cards, those under a Treasure and those borrowed from another hand are never barred.
export function handCardBarred(state: GameState, seatId: string, card: CardInstance, registry: ContentRegistry): boolean {
  const barred = barredColours(state, seatId);
  return barred.length > 0 && handOf(state, seatId).some((c) => c.instanceId === card.instanceId) && barred.includes(colourReader(state, seatId, registry)(card));
}

// Which of `cards`, used together as one, may not all be of one colour: for each barred colour, the hand cards it bars and the
// cards that free them, having the other colour. Empty when nothing among them is barred.
export function barredPicks(state: GameState, seatId: string, cards: readonly CardInstance[], registry: ContentRegistry): BarredPicks[] {
  const barred = barredColours(state, seatId);
  if (barred.length === 0) return [];
  const read = colourReader(state, seatId, registry);
  const inHand = new Set(handOf(state, seatId).map((c) => c.instanceId));
  const idsOf = (of: readonly CardInstance[]) => of.map((c) => c.instanceId);
  return barred
    .map((colour) => ({ colour, ids: idsOf(cards.filter((c) => inHand.has(c.instanceId) && read(c) === colour)), freedBy: idsOf(cards.filter((c) => read(c) !== colour)) }))
    .filter((b) => b.ids.length > 0);
}

// Those of `cards` that `count` of them used as one card may include: all but a barred one that no other card among them frees.
// `oneColour`: the cards must share a colour (or a suit), so nothing frees a barred one.
export function unbarredCards(state: GameState, seatId: string, cards: CardInstance[], count: number, oneColour: boolean, registry: ContentRegistry): CardInstance[] {
  const stuck = new Set(barredPicks(state, seatId, cards, registry).filter((b) => count < 2 || oneColour || b.freedBy.length === 0).flatMap((b) => b.ids));
  return stuck.size > 0 ? cards.filter((c) => !stuck.has(c.instanceId)) : cards;
}

// The barred colour that `ids` break a selection's bars with, a barred card picked without one that frees it; null when they break none.
export function colourPickedBarred(selection: Pick<PendingSelection, 'barred'>, ids: readonly string[]): CardColour | null {
  return (selection.barred ?? []).find((b) => ids.some((id) => b.ids.includes(id)) && !ids.some((id) => b.freedBy.includes(id)))?.colour ?? null;
}

export const picksBarred = (selection: Pick<PendingSelection, 'barred'>, ids: readonly string[]): boolean => colourPickedBarred(selection, ids) !== null;
