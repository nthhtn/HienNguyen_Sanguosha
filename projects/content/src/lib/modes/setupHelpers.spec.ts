import { createRng } from 'engine';
import { buildContentRegistry } from '../registry';
import { roleModeTable } from './setupHelpers';

const registry = buildContentRegistry();
const ids = ['s0', 's1', 's2', 's3'];
const roleOf = () => ({ role: 'rebel', revealed: false });
const cardsIn = (zones: { cards: { definitionId: string }[] }[]) => zones.flatMap((z) => z.cards.map((c) => c.definitionId));

describe('roleModeTable options', () => {
  it('drops the excluded cards from the deck', () => {
    const plain = roleModeTable(ids, registry, createRng(7), roleOf);
    expect(cardsIn(plain.zones)).toEqual(expect.arrayContaining(['lightning', 'capture']));
    const filtered = roleModeTable(ids, registry, createRng(7), roleOf, { excludeCardIds: ['lightning', 'capture'] });
    const all = cardsIn(filtered.zones);
    expect(all).not.toContain('lightning');
    expect(all).not.toContain('capture');
    expect(all.length).toBeLessThan(cardsIn(plain.zones).length);
  });

  it('deals each seat its own opening hand count', () => {
    const t = roleModeTable(ids, registry, createRng(7), roleOf, { openingHand: (id) => ({ s0: 8, s1: 4, s2: 3, s3: 5 })[id]! });
    expect(ids.map((id) => t.zones.find((z) => z.id === `${id}:hand`)!.cards.length)).toEqual([8, 4, 3, 5]);
  });

  it('with no options deals 4 each and matches an empty options object', () => {
    const a = roleModeTable(ids, registry, createRng(7), roleOf);
    const b = roleModeTable(ids, registry, createRng(7), roleOf, {});
    expect(ids.map((id) => a.zones.find((z) => z.id === `${id}:hand`)!.cards.length)).toEqual([4, 4, 4, 4]);
    expect(b).toEqual(a);
  });
});
