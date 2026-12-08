import { BASE_GENERAL_IDS, FIRE_GENERAL_IDS, FOREST_GENERAL_IDS, kingdomWarsGeneralId, kingdomWarsGeneralIds, MOUNTAIN_GENERAL_IDS, WIND_GENERAL_IDS } from 'content';
import { generalNames } from './generalNames';

describe('generalNames', () => {
  it("has the English and Vietnamese name of 'cao-cao'", () => {
    expect(generalNames()['cao-cao']).toEqual({ en: 'Cao Cao', vi: 'Tào Tháo' });
  });

  it('has a non-empty name in both languages for every General the game can deal, in both id forms', () => {
    const ids = [...BASE_GENERAL_IDS, ...WIND_GENERAL_IDS, ...FIRE_GENERAL_IDS, ...FOREST_GENERAL_IDS, ...MOUNTAIN_GENERAL_IDS, ...kingdomWarsGeneralIds().map(kingdomWarsGeneralId)];
    expect(ids.length).toBeGreaterThan(50);
    const names = generalNames();
    for (const id of ids) {
      expect(names[id]?.en).toEqual(expect.any(String));
      expect(names[id]?.vi).toEqual(expect.any(String));
      expect(names[id].en.length).toBeGreaterThan(0);
      expect(names[id].vi.length).toBeGreaterThan(0);
    }
  });

  it('has a Kingdom Wars General under its prefixed id', () => {
    const names = generalNames();
    expect(names['kingdomWars:huang-zhong']?.vi).toBe('Hoàng Trung');
  });

  it('is computed once', () => {
    expect(generalNames()).toBe(generalNames());
  });
});
