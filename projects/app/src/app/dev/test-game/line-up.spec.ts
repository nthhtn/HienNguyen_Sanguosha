import { buildContentRegistry, isGodGeneral, roleSet } from 'content';
import { createRng } from 'engine';
import { LineUp, defaultLineUp, fillLineUp, generalOptions, normalizeLineUp, roleOptions, withRole } from './line-up';

const registry = buildContentRegistry();
const kingdom = (id: string | null) => registry.generals.get(id ?? '')?.kingdom;
const roles = (lineUp: LineUp) => lineUp.seats.map((s) => s.role);
const withSeats = (lineUp: LineUp, count: number): LineUp =>
  normalizeLineUp({ ...lineUp, seats: Array.from({ length: count }, (_, i) => lineUp.seats[i] ?? { main: null, deputy: null }) }, registry);
const pick = (lineUp: LineUp, seat: number, main: string | null, deputy: string | null = null): LineUp =>
  normalizeLineUp({ ...lineUp, seats: lineUp.seats.map((s, i) => (i === seat ? { ...s, main, deputy } : s)) }, registry);

describe('test game line-up', () => {
  it('starts empty, with the roles the table needs', () => {
    expect(defaultLineUp('guozhan', registry).seats).toEqual(Array(4).fill({ main: null, deputy: null }));
    for (const n of [4, 5, 6, 7, 8]) {
      expect(roles(withSeats(defaultLineUp('identity', registry), n)).sort()).toEqual([...roleSet(n)].sort());
    }
    expect(roles(defaultLineUp('landlord', registry))).toEqual(['landlord', 'peasant', 'peasant']);
    expect(roles(defaultLineUp('hulao-gate', registry))).toEqual(['lubu', 'vanguard', 'center', 'marshal']);
  });

  it('offers only the roles at the table', () => {
    expect(roleOptions(defaultLineUp('guozhan', registry))).toEqual([]);
    expect(roleOptions(defaultLineUp('identity', registry))).toEqual(['lord', 'rebel', 'traitor']);
    expect(roleOptions(defaultLineUp('landlord', registry))).toEqual(['landlord', 'peasant']);
  });

  it('swaps a role with a seat that holds it, and turns the Hulao Gate table', () => {
    const identity = withSeats(defaultLineUp('identity', registry), 5);
    const lord = roles(identity).indexOf('lord');
    const traitor = roles(identity).indexOf('traitor');
    const swapped = withRole(identity, traitor, 'lord', registry);
    expect(swapped.seats[traitor].role).toBe('lord');
    expect(swapped.seats[lord].role).toBe('traitor');
    expect(roles(withRole(defaultLineUp('landlord', registry), 2, 'landlord', registry))).toEqual(['peasant', 'peasant', 'landlord']);
    expect(roles(withRole(defaultLineUp('hulao-gate', registry), 0, 'center', registry))).toEqual(['center', 'marshal', 'lubu', 'vanguard']);
  });

  it('never offers a General another seat has', () => {
    const lineUp = pick(defaultLineUp('identity', registry), 1, 'zhang-fei');
    expect(lineUp.seats[1].main).toBe('zhang-fei');
    expect(generalOptions(lineUp, 2, 'main', registry)).not.toContain('zhang-fei');
    expect(generalOptions(lineUp, 1, 'main', registry)).toContain('zhang-fei');
    expect(pick(lineUp, 2, 'zhang-fei').seats[2].main).toBeNull();
  });

  it('offers God Generals to the Traitor alone, and clears one when the role goes', () => {
    const base = normalizeLineUp({ ...defaultLineUp('identity', registry), addOnPackIds: ['god'] }, registry);
    const traitor = roles(base).indexOf('traitor');
    const gods = generalOptions(base, traitor, 'main', registry).filter(isGodGeneral);
    expect(gods).toHaveLength(8);
    base.seats.forEach((_, i) => {
      if (i !== traitor) expect(generalOptions(base, i, 'main', registry).some(isGodGeneral)).toBe(false);
    });
    const withGod = pick(base, traitor, gods[0]);
    expect(withGod.seats[traitor].main).toBe(gods[0]);
    expect(withRole(withGod, traitor, 'lord', registry).seats[traitor].main).toBeNull();
    expect(normalizeLineUp({ ...withGod, addOnPackIds: [] }, registry).seats[traitor].main).toBeNull();
  });

  it('fixes Lü Bu in Hulao Gate and keeps its banned Generals out', () => {
    const lineUp = defaultLineUp('hulao-gate', registry);
    expect(generalOptions(lineUp, 0, 'main', registry)).toEqual([]);
    for (const banned of ['lu-bu', 'zuo-ci', 'yu-ji']) expect(generalOptions(lineUp, 1, 'main', registry)).not.toContain(banned);
  });

  it('offers the Generals of a ticked Guozhan pack, and never a Lord version', () => {
    const base = defaultLineUp('guozhan', registry);
    const withPack = normalizeLineUp({ ...base, addOnPackIds: ['formation'] }, registry);
    expect(generalOptions(base, 0, 'main', registry)).not.toContain('kingdomWars:jiang-wei');
    expect(generalOptions(withPack, 0, 'main', registry)).toContain('kingdomWars:jiang-wei');
    expect(generalOptions(withPack, 0, 'main', registry)).not.toContain('kingdomWars:lord-liu-bei');
    expect(registry.generals.has('kingdomWars:lord-liu-bei')).toBe(true);
  });

  it('keeps a Guozhan pair in one Force', () => {
    const empty = defaultLineUp('guozhan', registry);
    const wei = generalOptions(empty, 0, 'main', registry).filter((id) => kingdom(id) === 'Wei');
    const shu = generalOptions(empty, 0, 'main', registry).filter((id) => kingdom(id) === 'Shu');
    const half = pick(empty, 0, wei[0]);
    const deputies = generalOptions(half, 0, 'deputy', registry);
    expect(new Set(deputies.map(kingdom))).toEqual(new Set(['Wei']));
    expect(deputies).not.toContain(wei[0]);
    expect(pick(empty, 0, wei[0], shu[0]).seats[0]).toEqual({ main: wei[0], deputy: null });
  });

  it('can always complete half-filled pairs, however many share a Force', () => {
    let lineUp = withSeats(defaultLineUp('guozhan', registry), 12);
    for (let i = 0; i < 12; i++) {
      const wei = generalOptions(lineUp, i, 'main', registry).find((id) => kingdom(id) === 'Wei');
      if (wei) lineUp = pick(lineUp, i, wei);
    }
    for (let seed = 0; seed < 20; seed++) {
      const filled = fillLineUp(lineUp, registry, createRng(seed));
      expect(filled.seats.every((s) => s.main && s.deputy && kingdom(s.main) === kingdom(s.deputy))).toBe(true);
      expect(new Set(filled.seats.flatMap((s) => [s.main, s.deputy])).size).toBe(24);
    }
  });

  it('repairs a line-up with an unknown General, pack, role or seat count', () => {
    const odd: LineUp = { modeId: 'identity', addOnPackIds: ['nope'], seats: [{ role: 'emperor', main: 'gone', deputy: 'cao-cao' }] };
    expect(normalizeLineUp(odd, registry)).toEqual(defaultLineUp('identity', registry));
  });
});
