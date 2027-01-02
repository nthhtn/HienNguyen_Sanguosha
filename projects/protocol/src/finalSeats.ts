import type { GameState, GeneralInstance, Kingdom } from 'engine';

// What the Game Over screen needs of one seat, once the game has ended and
// every General is shown.
export interface FinalSeatView {
  seatId: string;
  // The printed Kingdom.
  kingdom: Kingdom;
  // null: never decided.
  allegiance: 'kingdom' | 'ambitionist' | null;
  // null when absent or 'hidden'. A removed General is named, not the Soldier who took its place.
  mainGeneralId: string | null;
  deputyGeneralId: string | null;
  eliminated: boolean;
  // The seat's mode role (Identity: lord, loyalist, rebel, traitor); null in a mode without roles.
  role: string | null;
  // In Retreat when the game ended (Hulao Gate): not eliminated, yet not a survivor. Absent in other modes and old results.
  retreating?: boolean;
  // The seat's marks when it has any (Hulao Gate reads Lü Bu's flip from one). Absent otherwise and in old results.
  marks?: Readonly<Record<string, number>>;
}

const HIDDEN_GENERAL_ID = 'hidden';

// As the engine's printedGeneralId: this package takes only types from it.
function shownGeneralId(general: GeneralInstance | undefined): string | null {
  const id = general && (general.removed ?? general.generalDefinitionId);
  return id && id !== HIDDEN_GENERAL_ID ? id : null;
}

// One view per seat, in seat order.
export function finalSeatViews(state: Pick<GameState, 'seats'>): FinalSeatView[] {
  return state.seats.map((seat) => ({
    seatId: seat.id,
    kingdom: seat.kingdom,
    allegiance: seat.allegiance ?? null,
    mainGeneralId: shownGeneralId(seat.generals?.main),
    deputyGeneralId: shownGeneralId(seat.generals?.deputy),
    eliminated: seat.eliminated,
    role: seat.role ?? null,
    ...(seat.retreat ? { retreating: true } : {}),
    ...(seat.marks && Object.keys(seat.marks).length > 0 ? { marks: seat.marks } : {}),
  }));
}
