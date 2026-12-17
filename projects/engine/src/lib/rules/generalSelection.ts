import { GameState } from '../domain/types';
import { ContentRegistry } from '../registry/types';
import { lookupGeneral } from '../registry/lookup';
import { Action } from '../pipeline/actions';
import { GeneralsChosenEvent } from '../pipeline/events';
import { getActingSeatIds } from './activeSeat';
import { combinedMaxHp } from '../domain/factories';

export type ChooseGeneralsAction = Extract<Action, { kind: 'ChooseGeneralsAction' }>;

// Every ordered (main, deputy) pair of distinct candidates that share a
// kingdom, main-major in the seat's candidate order.
export function getLegalGeneralChoices(
  state: GameState,
  seatId: string,
  registry: ContentRegistry
): ChooseGeneralsAction[] {
  const candidates = state.generalSelection?.candidates[seatId] ?? [];
  if (state.generalSelection?.generalsPerSeat === 1) {
    return candidates.map((mainId) => ({ kind: 'ChooseGeneralsAction', seatId, mainId }));
  }
  const choices: ChooseGeneralsAction[] = [];
  for (const mainId of candidates) {
    for (const deputyId of candidates) {
      if (mainId === deputyId) continue;
      if (lookupGeneral(registry, mainId).kingdom === lookupGeneral(registry, deputyId).kingdom) {
        choices.push({ kind: 'ChooseGeneralsAction', seatId, mainId, deputyId });
      }
    }
  }
  return choices;
}

export function applyGeneralChoice(
  state: GameState,
  action: ChooseGeneralsAction,
  registry: ContentRegistry
): { state: GameState; event: GeneralsChosenEvent } {
  const selection = state.generalSelection;
  if (state.phase !== 'GeneralSelection' || !selection) {
    throw new Error('Generals can only be chosen during the GeneralSelection phase');
  }
  if (!getActingSeatIds(state).includes(action.seatId)) {
    throw new Error(`It is not seat ${action.seatId}'s turn to choose generals`);
  }
  if (selection.generalsPerSeat === 1) return applyOneGeneralChoice(state, action, registry);
  const deputyId = action.deputyId;
  if (deputyId === undefined) throw new Error('A Deputy General is required');
  const candidates = selection.candidates[action.seatId];
  for (const id of [action.mainId, deputyId]) {
    if (!candidates.includes(id)) throw new Error(`General ${id} is not a candidate for seat ${action.seatId}`);
  }
  if (action.mainId === deputyId) {
    throw new Error('Main and deputy must be different generals');
  }
  const main = lookupGeneral(registry, action.mainId);
  const deputy = lookupGeneral(registry, deputyId);
  if (main.kingdom !== deputy.kingdom) {
    throw new Error(`${main.id} (${main.kingdom}) and ${deputy.id} (${deputy.kingdom}) do not share a kingdom`);
  }

  const maxCombinedHp = combinedMaxHp(main.maxHp, deputy.maxHp);
  const seats = state.seats.map((s) =>
    s.id === action.seatId
      ? {
          ...s,
          kingdom: main.kingdom,
          generals: {
            main: { generalDefinitionId: main.id, revealed: false },
            deputy: { generalDefinitionId: deputy.id, revealed: false },
          },
          combinedHp: maxCombinedHp,
          maxCombinedHp,
        }
      : s
  );
  const remaining = Object.fromEntries(
    Object.entries(selection.candidates).filter(([seatId]) => seatId !== action.seatId)
  );
  const finished = Object.keys(remaining).length === 0;
  const event: GeneralsChosenEvent = { kind: 'GeneralsChosenEvent', seatId: action.seatId };
  return {
    state: {
      ...state,
      seats,
      phase: finished ? 'Start' : 'GeneralSelection',
      generalSelection: finished ? null : { candidates: remaining },
      log: [...state.log, event],
    },
    event,
  };
}

// A one-General table: the chosen General is seated revealed with its printed
// HP and kingdom. Choosing by the first seat clears firstSeatId so that every
// other seat then chooses at the same time.
function applyOneGeneralChoice(
  state: GameState,
  action: ChooseGeneralsAction,
  registry: ContentRegistry
): { state: GameState; event: GeneralsChosenEvent } {
  const selection = state.generalSelection!;
  if (action.deputyId !== undefined) throw new Error('A one-General table has no Deputy General');
  if (!selection.candidates[action.seatId].includes(action.mainId)) {
    throw new Error(`General ${action.mainId} is not a candidate for seat ${action.seatId}`);
  }
  const general = lookupGeneral(registry, action.mainId);
  const seats = state.seats.map((s) =>
    s.id === action.seatId
      ? {
          ...s,
          kingdom: general.kingdom,
          generals: { main: { generalDefinitionId: general.id, revealed: true } },
          combinedHp: general.maxHp,
          maxCombinedHp: general.maxHp,
        }
      : s
  );
  const remaining: Record<string, string[]> = Object.fromEntries(
    Object.entries(selection.candidates).filter(([seatId]) => seatId !== action.seatId)
  );
  // The first seat's choice deals everyone else from the rest of the shuffled pool, its unchosen candidates included.
  const later = selection.laterDeal && action.seatId === selection.firstSeatId ? selection.laterDeal : null;
  let spareGenerals = state.spareGenerals;
  if (later) {
    // The priority seat is dealt first, from its own pool; the rest are dealt from what it left.
    const priorityDealt = later.priority ? later.priority.pool.filter((id) => id !== action.mainId).slice(0, later.priority.perSeat) : [];
    if (later.priority) remaining[later.priority.seatId] = priorityDealt;
    const rest = later.pool.filter((id) => id !== action.mainId && !priorityDealt.includes(id));
    later.seatIds.forEach((seatId, index) => {
      remaining[seatId] = rest.slice(index * later.perSeat, (index + 1) * later.perSeat);
    });
    // Nobody's Generals are the spare pool for Forms (a General that deals Forms stays out of it).
    spareGenerals = rest
      .slice(later.seatIds.length * later.perSeat)
      .filter((id) => !(registry.generals.get(id)?.skills ?? []).some((s) => s.spareGenerals));
  }
  const finished = Object.keys(remaining).length === 0;
  const event: GeneralsChosenEvent = { kind: 'GeneralsChosenEvent', seatId: action.seatId };
  return {
    state: {
      ...state,
      seats,
      ...(later ? { spareGenerals } : {}),
      phase: finished ? 'Start' : 'GeneralSelection',
      generalSelection: finished ? null : { candidates: remaining, generalsPerSeat: 1 },
      log: [...state.log, event],
    },
    event,
  };
}
