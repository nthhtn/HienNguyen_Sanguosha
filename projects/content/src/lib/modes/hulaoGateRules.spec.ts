import type { GameState } from 'engine';
import { hulaoGateResult, HULAO_GATE_SEATS, OPENING_HANDS, BANNED_GENERAL_IDS, EXCLUDED_CARD_IDS, type HulaoGateRole } from './hulaoGateRules';

const ROLES: HulaoGateRole[] = ['lubu', 'vanguard', 'center', 'marshal'];

// A four seat table: seat-0 Lü Bu, seat-1 Vanguard, seat-2 Center, seat-3 Marshal.
function table(opts: { eliminated?: string[]; retreat?: string[] } = {}): GameState {
  return {
    turn: { turnNumber: 7 },
    seats: ROLES.map((role, i) => ({
      id: `seat-${i}`,
      role,
      eliminated: opts.eliminated?.includes(`seat-${i}`) ?? false,
      retreat: opts.retreat?.includes(`seat-${i}`) ? { turnsLeft: 2 } : undefined,
    })),
  } as unknown as GameState;
}

describe('Hulao Gate constants', () => {
  it('has the agreed values', () => {
    expect(HULAO_GATE_SEATS).toBe(4);
    expect(OPENING_HANDS).toEqual({ lubu: 8, vanguard: 4, center: 3, marshal: 5 });
    expect([...BANNED_GENERAL_IDS]).toEqual(['lu-bu', 'zuo-ci', 'yu-ji']);
    expect([...EXCLUDED_CARD_IDS]).toEqual(['lightning', 'capture']);
  });
});

describe('hulaoGateResult', () => {
  it('is null while Lü Bu lives and an Ally is in play', () => {
    expect(hulaoGateResult(table())).toBeNull();
    expect(hulaoGateResult(table({ retreat: ['seat-1', 'seat-2'] }))).toBeNull();
    expect(hulaoGateResult(table({ retreat: ['seat-1'], eliminated: ['seat-2'] }))).toBeNull();
  });

  it('the Allies win when Lü Bu is eliminated, even with all Allies retreating', () => {
    const r = hulaoGateResult(table({ eliminated: ['seat-0'], retreat: ['seat-1', 'seat-2', 'seat-3'] }))!;
    expect(r.winningSide).toBe('ally');
    expect(r.winningSeatIds).toEqual(['seat-1', 'seat-2', 'seat-3']);
    expect(r.losingSeatIds).toEqual(['seat-0']);
    expect(r.endedAt).toBe(7);
  });

  it('Lü Bu wins when all three Allies are retreating or eliminated', () => {
    const r = hulaoGateResult(table({ retreat: ['seat-1', 'seat-3'], eliminated: ['seat-2'] }))!;
    expect(r.winningSide).toBe('lubu');
    expect(r.winningSeatIds).toEqual(['seat-0']);
    expect(r.losingSeatIds).toEqual(['seat-1', 'seat-2', 'seat-3']);
  });

  it('lists all four roles', () => {
    const r = hulaoGateResult(table({ eliminated: ['seat-0'] }))!;
    expect(r.seatRoles).toEqual({ 'seat-0': 'lubu', 'seat-1': 'vanguard', 'seat-2': 'center', 'seat-3': 'marshal' });
    expect([...r.winningSeatIds, ...r.losingSeatIds].sort()).toEqual(['seat-0', 'seat-1', 'seat-2', 'seat-3']);
  });
});
