import type { Action } from '../pipeline/actions';
import type { GameResult, GeneralSelectionState, Seat } from './types';

describe('generic mode seams in the engine types', () => {
  it('accepts a role, a one-General selection, a winning side and a deputy-less choice', () => {
    const seat: Pick<Seat, 'role' | 'roleRevealed'> = { role: 'lord', roleRevealed: true };
    const selection: GeneralSelectionState = { candidates: {}, generalsPerSeat: 1, firstSeatId: 'seat-0' };
    const result: GameResult = { endedAt: 1, winningSeatIds: [], losingSeatIds: [], winningSide: 'rebels' };
    const choose: Action = { kind: 'ChooseGeneralsAction', seatId: 'seat-0', mainId: 'g1' };
    expect(seat.role).toBe('lord');
    expect(selection.generalsPerSeat).toBe(1);
    expect(result.winningSide).toBe('rebels');
    expect(choose.kind).toBe('ChooseGeneralsAction');
  });
});
