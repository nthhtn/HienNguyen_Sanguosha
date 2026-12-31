import type { ContentRegistry, Effect, GameState, GeneralRemovedEvent, SkillTrigger } from 'engine';
import { canBeRemoved, isInPlay, slotSkills } from 'engine';
import { dyingRound } from '../modes/commonTriggers';
import { soldierIdFor } from '../soldiers';

// Removes the General in `slot` of `seatId` for good: a Soldier takes its place. Nothing for a Lord, a Soldier, an empty place
// or a seat out of play. `abilityId`: the skill that does it, for the history. What the General leaves behind is settled by
// generalRemovedTrigger, once it is gone.
export function removeGeneral(state: GameState, seatId: string, slot: 'main' | 'deputy', registry: ContentRegistry, abilityId?: string): Effect[] {
  const seat = state.seats.find((s) => s.id === seatId);
  const general = seat?.generals?.[slot];
  const definition = general && registry.generals.get(general.generalDefinitionId);
  if (!seat || !isInPlay(seat) || !definition || !canBeRemoved(general)) return [];
  return [
    // A normal reveal: its bonuses and the skills it triggers are over before the next effect.
    ...(general!.revealed ? [] : [{ kind: 'RevealGeneralEffect' as const, seatId, slot }]),
    { kind: 'RemoveGeneralEffect', seatId, slot, soldierId: soldierIdFor(definition), ...(abilityId ? { abilityId } : {}) },
  ];
}

// What a removed General leaves behind, read as it goes: the cards its skills stored are discarded, and a seat that only
// those in its pile kept alive (Zhou Tai at 0 HP or less) is dying.
function settleRemoval(state: GameState, { seatId, slot, generalId }: GeneralRemovedEvent, registry: ContentRegistry): Effect[] {
  const seat = state.seats.find((s) => s.id === seatId);
  if (!seat) return [];
  const places = new Set(slotSkills(registry.generals.get(generalId), slot).flatMap((skill) => skill.keepsCards ?? []));
  const zoneIds = [...places].flatMap((place) => seat[place]?.zoneId ?? []);
  const livedByPile = seat.combinedHp <= 0 && places.has('pile') && !!state.zones.find((z) => z.id === seat.pile?.zoneId)?.cards.length;
  return [...zoneIds.map((zoneId): Effect => ({ kind: 'DiscardZoneEffect', zoneId })), ...(livedByPile ? [dyingRound(state, seat, registry)] : [])];
}

export const generalRemovedTrigger: SkillTrigger = {
  point: 'after:GeneralRemovedEvent',
  condition: (_state, _subject, _owner, registry) => !!registry,
  effect: (state, subject, _owner, registry) => (registry ? settleRemoval(state, subject as GeneralRemovedEvent, registry) : []),
};
