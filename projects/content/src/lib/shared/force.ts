import type { ContentRegistry, GameState, Kingdom } from 'engine';
import { slotSilenced } from 'engine';

// A seat's Force, as the Lord skills read it: the printed Force of its shown
// General, or of the Form a seat has chosen (Zuo Ci), which replaces that of the
// General holding it unless that General lost its skills. A seat that holds
// Forms and has chosen none is in no Force; so is a seat with nothing shown.
// `seat.kingdom` is never changed by a Form, so it is not read here.
export function seatForce(state: GameState, seatId: string, registry: ContentRegistry): Kingdom | null {
  const seat = state.seats.find((s) => s.id === seatId);
  const generals = seat?.generals;
  if (!seat || !generals) return null;
  const slot = generals.main.revealed ? 'main' : generals.deputy?.revealed ? 'deputy' : null;
  if (!slot) return null;
  if (seat.forms?.chosen && seat.forms.slot === slot && !slotSilenced(seat, slot)) return registry.generals.get(seat.forms.chosen.generalId)?.kingdom ?? null;
  const general = registry.generals.get(generals[slot]!.generalDefinitionId);
  if (general?.skills.some((s) => s.spareGenerals)) return null; // Zuo Ci before he picks a Form
  return general?.kingdom ?? null;
}
