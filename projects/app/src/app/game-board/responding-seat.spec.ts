import type { DecisionReason, PendingResponse } from 'engine';
import { hidesAnswerer, respondingSeatId } from './responding-seat';

const pending = (reason?: DecisionReason): PendingResponse =>
  ({ id: 'p', respondingSeatId: 'seat-2', allowedActionKinds: [], context: { effect: {} }, ...(reason ? { reason } : {}) }) as unknown as PendingResponse;

describe('responding seat', () => {
  it('hides the answerer in Peach and Wuxie windows', () => {
    expect(hidesAnswerer(pending({ kind: 'dying', seatId: 'seat-0' }))).toBe(true);
    expect(hidesAnswerer(pending({ kind: 'counter-wuxie', wuxieSeatId: 'seat-1' }))).toBe(true);
    expect(respondingSeatId({ pendingResponse: pending({ kind: 'dying', seatId: 'seat-0' }) })).toBeNull();
  });

  it('still points at the answerer in other windows', () => {
    expect(hidesAnswerer(pending())).toBe(false);
    expect(respondingSeatId({ pendingResponse: pending() })).toBe('seat-2');
  });
});
