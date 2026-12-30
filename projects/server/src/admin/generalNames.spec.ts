import { BASE_GENERAL_IDS, FIRE_GENERAL_IDS, FOREST_GENERAL_IDS, kingdomWarsGeneralId, kingdomWarsGeneralIds, MOUNTAIN_GENERAL_IDS, WIND_GENERAL_IDS } from 'content';
import { generalNames } from './generalNames';

describe('generalNames', () => {
  it("has the English and Vietnamese name of 'cao-cao'", () => {
    expect(generalNames()['cao-cao']).toMatchObject({ en: 'Cao Cao', vi: 'Tào Tháo' });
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

  it('has Lord Liu Bei as a General of his own, apart from Liu Bei', () => {
    const names = generalNames();
    expect(names['kingdomWars:lord-liu-bei']).toEqual({ en: 'Lord Liu Bei', vi: 'Quân chủ Lưu Bị', image: '/images/generals/skins/classic/shu/lordliubei.webp' });
    expect(names['kingdomWars:liu-bei'].en).toBe('Liu Bei');
  });

  it('is computed once', () => {
    expect(generalNames()).toBe(generalNames());
  });

  it("gives 'cao-cao' the classic portrait URL (Review Focus 5)", () => {
    expect(generalNames()['cao-cao'].image).toMatch(/^\/images\/generals\/skins\/classic\//);
  });

  it('gives a Kingdom Wars General the portrait of its base General', () => {
    const names = generalNames();
    expect(names['kingdomWars:huang-zhong'].image).toBe(names['huang-zhong'].image);
    expect(names['kingdomWars:huang-zhong'].image).not.toBeNull();
  });

  it('gives every name an image that is a string or null', () => {
    for (const [id, name] of Object.entries(generalNames())) expect([id, typeof name.image === 'string' || name.image === null]).toEqual([id, true]);
  });
});
