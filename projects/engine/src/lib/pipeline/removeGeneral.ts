import { GameState } from '../domain/types';
import { isInPlay } from '../domain/inPlay';
import { canBeRemoved } from '../domain/seatGenerals';
import { lookupGeneral, soldierFor } from '../registry/lookup';
import { ContentRegistry } from '../registry/types';
import type { ApplyResult, Effect } from './effects';
import type { EngineEvent } from './events';

// RemoveGeneralEffect: the Soldier is looked up only now, as the General leaves. The effect may wait in the queue or in a
// choice's option, which every seat receives, so it must not say who the Soldier will be.
export function applyRemoveGeneral(state: GameState, effect: Extract<Effect, { kind: 'RemoveGeneralEffect' }>, registry: ContentRegistry): ApplyResult {
  const seat = state.seats.find((s) => s.id === effect.seatId);
  if (!seat) throw new Error(`Unknown seat: ${effect.seatId}`);
  const general = seat.generals?.[effect.slot];
  if (!isInPlay(seat) || !seat.generals || !general || !canBeRemoved(general)) return { state, events: [] };
  if (!general.revealed) throw new Error('A face-down General is revealed before it is removed');
  const generalId = general.generalDefinitionId;
  const soldier = soldierFor(registry, lookupGeneral(registry, generalId));
  const generals = { ...seat.generals, [effect.slot]: { generalDefinitionId: soldier.id, revealed: true, removed: generalId } };
  const event: EngineEvent = { kind: 'GeneralRemovedEvent', seatId: seat.id, slot: effect.slot, generalId, ...(effect.abilityId ? { abilityId: effect.abilityId } : {}) };
  return { state: { ...state, seats: state.seats.map((s) => (s.id === seat.id ? { ...s, generals } : s)), log: [...state.log, event] }, events: [event] };
}
