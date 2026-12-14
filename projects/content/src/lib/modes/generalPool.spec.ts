import type { ContentRegistry, GeneralDefinition } from 'engine';
import { generalPool } from './guozhan';

const general = (id: string, pack?: string): GeneralDefinition => ({ id, kingdom: 'Wei', maxHp: 4, skills: [], ...(pack ? { pack } : {}) });

const registry: ContentRegistry = {
  cards: new Map(),
  generals: new Map([general('a'), general('b'), general('okf-one', 'okf'), general('kingdomWars:k')].map((g) => [g.id, g])),
};

describe('generalPool with add-on packs', () => {
  it('leaves out a pack General when no add-on is on', () => {
    expect(generalPool(registry, 'identity')).toEqual(['a', 'b']);
  });

  it('includes a pack General when its add-on is on, sorted', () => {
    expect(generalPool(registry, 'identity', ['okf'])).toEqual(['a', 'b', 'okf-one']);
  });

  it('never lists an add-on General for kingdomWars', () => {
    expect(generalPool(registry, 'kingdomWars', ['okf'])).toEqual(['kingdomWars:k']);
  });
});
