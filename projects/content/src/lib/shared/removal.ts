import type { ContentRegistry, Effect, GameState } from 'engine';
import { canBeRemoved, isInPlay, slotSkills } from 'engine';
import { dyingRound } from '../modes/commonTriggers';
import { soldierIdFor } from '../soldiers';

// Removes the General in `slot` of `seatId` for good: a Soldier takes its place. Nothing for a Lord, a Soldier, an empty place
// or a seat out of play. `abilityId`: the skill that does it, for the history.
export function removeGeneral(state: GameState, seatId: string, slot: 'main' | 'deputy', registry: ContentRegistry, abilityId?: string): Effect[] {
  const seat = state.seats.find((s) => s.id === seatId);
  const general = seat?.generals?.[slot];
  const definition = general && registry.generals.get(general.generalDefinitionId);
  if (!seat || !isInPlay(seat) || !definition || !canBeRemoved(general)) return [];
  const places = new Set(slotSkills(definition, slot).flatMap((skill) => skill.keepsCards ?? []));
  const stored = [...places].flatMap((place) => {
    const zoneId = seat[place]?.zoneId;
    return zoneId ? [{ place, zoneId }] : [];
  });
  // Zhou Tai at 0 HP or less lives only by the cards in his pile: once they are gone he is dying.
  const livedByPile = seat.combinedHp <= 0 && stored.some(({ place, zoneId }) => place === 'pile' && !!state.zones.find((z) => z.id === zoneId)?.cards.length);
  return [
    // A normal reveal: its bonuses and the skills it triggers are over before the next effect.
    ...(general!.revealed ? [] : [{ kind: 'RevealGeneralEffect' as const, seatId, slot }]),
    { kind: 'RemoveGeneralEffect', seatId, slot, soldierId: soldierIdFor(definition), ...(abilityId ? { abilityId } : {}) },
    ...stored.map(({ zoneId }) => ({ kind: 'DiscardZoneEffect' as const, zoneId })),
    ...(livedByPile ? [dyingRound(state, seat, registry)] : []),
  ];
}
