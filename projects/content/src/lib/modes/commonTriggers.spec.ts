import type { ContentRegistry, GameState } from 'engine';
import { spareDeals } from './commonTriggers';

const registry: ContentRegistry = {
  cards: new Map(),
  generals: new Map([['shifter', { id: 'shifter', kingdom: 'Qun', maxHp: 3, skills: [{ id: 'forms', slotOnly: 'main', spareGenerals: 2 }] }]]),
};
const chose = (main: string, deputy: string) =>
  ({ seats: [{ id: 'seat-a', generals: { main: { generalDefinitionId: main }, deputy: { generalDefinitionId: deputy } } }] }) as unknown as GameState;

describe('spareDeals', () => {
  it('deals nothing for a skill tied to the other slot', () => {
    expect(spareDeals(chose('shifter', 'none'), 'seat-a', registry)).toEqual([{ kind: 'DealSpareGeneralsEffect', seatId: 'seat-a', slot: 'main', count: 2 }]);
    expect(spareDeals(chose('none', 'shifter'), 'seat-a', registry)).toEqual([]);
  });
});
