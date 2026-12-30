import { createSeat, createPlayer, combinedMaxHp } from './factories';

describe('domain factories', () => {
  it('creates a seat with combined HP from both generals and both hidden', () => {
    const maxHp = (id: string) => (id === 'main-general' ? 4 : 3);
    const seat = createSeat('seat-1', 0, 'Wei', 'main-general', 'deputy-general', maxHp);

    expect(seat.maxCombinedHp).toBe(3);
    expect(seat.combinedHp).toBe(3);
    expect(seat.generals!.main).toEqual({ generalDefinitionId: 'main-general', revealed: false });
    expect(seat.generals!.deputy).toEqual({ generalDefinitionId: 'deputy-general', revealed: false });
    expect(seat.eliminated).toBe(false);
  });

  it('creates a player bound to a seat', () => {
    const player = createPlayer('player-1', 'seat-1', 'bot', 'Seat 1');
    expect(player).toEqual({ id: 'player-1', seatId: 'seat-1', kind: 'bot', name: 'Seat 1' });
  });

  it('halves the two generals\' HP and rounds down', () => {
    expect(combinedMaxHp(4, 4)).toBe(4);
    expect(combinedMaxHp(3, 4)).toBe(3);
    expect(combinedMaxHp(3, 3)).toBe(3);
    expect(combinedMaxHp(5, 4)).toBe(4);
  });
  it('gives a seat a Judgment slot next to its hand and equipment', () => {
    const seat = createSeat('seat-a', 0, 'Wei', 'g1', 'g2', () => 4);
    expect(seat.judgment).toEqual({ zoneId: 'seat-a:judgment' });
  });
});

describe('createSeat lookup', () => {
  it('asks each General for its HP in the slot it takes', () => {
    const asked: string[] = [];
    createSeat('seat-a', 0, 'Wei', 'g1', 'g2', (id, slot) => asked.push(`${id} ${slot}`) && 4);
    expect(asked).toEqual(['g1 main', 'g2 deputy']);
  });
});
