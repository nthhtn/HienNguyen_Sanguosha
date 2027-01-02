import type { Action, GeneralDefinition } from 'engine';
import { pairKey } from 'content';
import { bestPair, generalValueIn, HP_TIEBREAK, KINGDOM_WARS_TABLE, pairScore, pickTablesOf, PickTables } from './general-values';
import { registry } from './testing';

type Choice = Extract<Action, { kind: 'ChooseGeneralsAction' }>;
const choose = (mainId: string, deputyId: string): Choice => ({ kind: 'ChooseGeneralsAction', seatId: 's', mainId, deputyId });
const wei = [...registry.generals.values()].filter((g) => g.kingdom === 'Wei' && !g.soldier).sort((a, b) => b.maxHp - a.maxHp);
const [bigA, bigB, ...rest] = wei;
const small = rest[rest.length - 1];
const smaller = rest[rest.length - 2];

describe('pairScore', () => {
  it('adds the two values and a small max HP term', () => {
    expect(pairScore({ [bigA.id]: 0.1, [bigB.id]: -0.02 }, registry, choose(bigA.id, bigB.id))).toBeCloseTo(0.08 + HP_TIEBREAK * (bigA.maxHp + bigB.maxHp), 10);
  });
  it('counts an absent id as 0', () => {
    expect(pairScore({}, registry, choose(bigA.id, bigB.id))).toBeCloseTo(HP_TIEBREAK * (bigA.maxHp + bigB.maxHp), 10);
  });
});

describe('pairScore with Kingdom Wars ids', () => {
  it('scores a Kingdom Wars pair as its Identity pair, apart from the registry HP tiebreak', () => {
    const values = { 'cao-cao': 0.3, 'zhang-liao': 0.1 };
    const alt = pairScore(values, registry, choose('kingdomWars:cao-cao', 'kingdomWars:zhang-liao'));
    const def = pairScore(values, registry, choose('cao-cao', 'zhang-liao'));
    const hp = (id: string) => registry.generals.get(id)?.maxHp ?? 0;
    expect(alt - HP_TIEBREAK * (hp('kingdomWars:cao-cao') + hp('kingdomWars:zhang-liao'))).toBeCloseTo(0.4, 10);
    expect(def - HP_TIEBREAK * (hp('cao-cao') + hp('zhang-liao'))).toBeCloseTo(0.4, 10);
  });
});

describe('bestPair', () => {
  it('prefers a higher-valued pair over a higher-HP pair', () => {
    expect(bigA.maxHp + bigB.maxHp).toBeGreaterThan(small.maxHp + smaller.maxHp);
    const values = { [small.id]: 0.05, [smaller.id]: 0.05 };
    expect(bestPair(values, registry, [choose(bigA.id, bigB.id), choose(small.id, smaller.id)])).toEqual(choose(small.id, smaller.id));
  });
  it('falls back to max HP, then to the first legal choice, with no table', () => {
    expect(bestPair({}, registry, [choose(small.id, smaller.id), choose(bigA.id, bigB.id)])).toEqual(choose(bigA.id, bigB.id));
    expect(bestPair({}, registry, [choose(bigA.id, bigB.id), choose(bigB.id, bigA.id)])).toEqual(choose(bigA.id, bigB.id));
  });
});

// Rule R5: per-deck tables, with pair bonuses for Kingdom Wars.
describe('pairScore with per-deck tables', () => {
  const hp = (id: string) => registry.generals.get(id)?.maxHp ?? 0;
  const CAO = 'kingdomWars:cao-cao';
  const LIAO = 'kingdomWars:zhang-liao';
  const tables: PickTables = {
    identity: { 'cao-cao': 0.3, 'zhang-liao': 0.1 },
    kingdomWars: { values: { [CAO]: 0.02, [LIAO]: 0.05 }, pairBonuses: { [pairKey(CAO, LIAO)]: 0.04 } },
  };

  it('a plain record scores a Kingdom Wars choice by base id, as before', () => {
    const plain = { 'cao-cao': 0.3, 'zhang-liao': 0.1 };
    expect(pairScore(plain, registry, choose(CAO, LIAO))).toBeCloseTo(0.4 + HP_TIEBREAK * (hp(CAO) + hp(LIAO)), 10);
    expect(pickTablesOf(plain)).toEqual({ identity: plain, kingdomWars: null });
  });
  it('a Kingdom Wars choice uses full-id values and adds the pair bonus', () => {
    expect(pairScore(tables, registry, choose(CAO, LIAO))).toBeCloseTo(0.02 + 0.05 + 0.04 + HP_TIEBREAK * (hp(CAO) + hp(LIAO)), 10);
    expect(pairScore(tables, registry, choose(LIAO, CAO))).toBeCloseTo(pairScore(tables, registry, choose(CAO, LIAO)), 10);
  });
  it('an Identity choice ignores the Kingdom Wars table', () => {
    expect(pairScore(tables, registry, choose('cao-cao', 'zhang-liao'))).toBeCloseTo(0.4 + HP_TIEBREAK * (hp('cao-cao') + hp('zhang-liao')), 10);
  });
  it('a Kingdom Wars id absent from the table counts 0', () => {
    expect(generalValueIn(tables, 'kingdomWars:xu-chu')).toBe(0);
    expect(generalValueIn(tables, CAO)).toBe(0.02);
    expect(generalValueIn(tables, 'cao-cao')).toBe(0.3);
  });
  it('the pair bonus can change the best pair', () => {
    const XU = 'kingdomWars:xu-chu';
    const t: PickTables = { identity: {}, kingdomWars: { values: { [CAO]: 0.05, [LIAO]: 0.01, [XU]: 0.03 }, pairBonuses: { [pairKey(CAO, LIAO)]: 0.05 } } };
    expect(bestPair(t, registry, [choose(CAO, XU), choose(CAO, LIAO)])).toEqual(choose(CAO, LIAO));
    expect(bestPair({ ...t, kingdomWars: { ...t.kingdomWars!, pairBonuses: {} } }, registry, [choose(CAO, XU), choose(CAO, LIAO)])).toEqual(choose(CAO, XU));
  });
});

describe('a half-HP cost', () => {
  const stand = { kingdom: 'Wei' as const, maxHp: 4 };
  const withStandIns = {
    ...registry,
    generals: new Map([
      ...registry.generals,
      ['cost', { id: 'cost', ...stand, skills: [{ id: 'costly', slotOnly: 'main' as const, halfHpCost: true as const }] }],
      ['four', { id: 'four', ...stand, skills: [] }],
    ]),
  };

  it('counts in the max HP tiebreak, so the pair without the cost wins', () => {
    expect(bestPair({}, withStandIns, [choose('cost', 'four'), choose('four', 'cost')])).toEqual(choose('four', 'cost'));
  });
});

describe('slot values', () => {
  const G = 'kingdomWars:g';
  const H = 'kingdomWars:h';
  const tables: PickTables = { identity: {}, kingdomWars: { values: { [G]: 0.2, [H]: 0.5 }, pairBonuses: {}, slotValues: { [G]: { main: 1, deputy: 0 } } } };

  it('reads the slot value first, then the plain value', () => {
    expect(generalValueIn(tables, G, 'main')).toBe(1);
    expect(generalValueIn(tables, G, 'deputy')).toBe(0);
    expect(generalValueIn(tables, H, 'main')).toBe(0.5);
    expect(generalValueIn(tables, G)).toBe(0.2);
  });
  it('seats each General where the pair is worth most', () => {
    expect(bestPair(tables, registry, [choose(H, G), choose(G, H)])).toEqual(choose(G, H));
  });
});

describe('Dong Zhuo of the Kingdom Wars deck', () => {
  it('is seated as Main General, where he has Brutality', () => {
    const zhuo = 'kingdomWars:dong-zhuo';
    const bu = 'kingdomWars:lu-bu';
    expect(bestPair({ identity: {}, kingdomWars: KINGDOM_WARS_TABLE }, registry, [choose(bu, zhuo), choose(zhuo, bu)])).toEqual(choose(zhuo, bu));
  });
});

describe('Sun Ce of the Kingdom Wars deck', () => {
  it('is seated as Deputy General, where he has Fallen Soul', () => {
    const ce = 'kingdomWars:sun-ce';
    const ci = 'kingdomWars:taishi-ci';
    expect(bestPair({ identity: {}, kingdomWars: KINGDOM_WARS_TABLE }, registry, [choose(ce, ci), choose(ci, ce)])).toEqual(choose(ci, ce));
  });
});

describe('a Main General who may become a Lord', () => {
  const LIU = 'kingdomWars:liu-bei';
  const LORD = 'kingdomWars:lord-liu-bei';
  const FEI = 'kingdomWars:zhang-fei';
  const tables: PickTables = { identity: {}, kingdomWars: KINGDOM_WARS_TABLE };
  const score = (mainId: string, deputyId: string, packs?: string[]) => pairScore(tables, registry, choose(mainId, deputyId), packs);

  it('is worth the Lord with his pack ticked, as Main General only', () => {
    const lift = KINGDOM_WARS_TABLE.values[LORD] - KINGDOM_WARS_TABLE.values[LIU];
    expect(lift).toBeGreaterThan(0);
    expect(score(LIU, FEI, ['formation']) - score(LIU, FEI)).toBeCloseTo(lift, 10);
    expect(score(FEI, LIU, ['formation'])).toBe(score(FEI, LIU));
    expect(bestPair(tables, registry, [choose(FEI, LIU), choose(LIU, FEI)], ['formation'])).toEqual(choose(LIU, FEI));
  });

  it('is worth what he was without it', () => {
    expect(score(LIU, FEI, ['strategicAdvantage'])).toBe(score(LIU, FEI));
    expect(bestPair(tables, registry, [choose(FEI, LIU), choose(LIU, FEI)])).toEqual(choose(FEI, LIU));
  });

  it('is worth himself when his Lord has no value yet', () => {
    const SUN = 'kingdomWars:sun-quan';
    const lord: GeneralDefinition = { ...registry.generals.get(SUN)!, id: 'kingdomWars:t-lord', lordOf: SUN, pack: 't-pack' };
    const withLord = { ...registry, generals: new Map([...registry.generals, [lord.id, lord]]) };
    const pair = choose(SUN, FEI);
    for (const own of [0.3, -0.3]) {
      const mine: PickTables = { identity: {}, kingdomWars: { values: { [SUN]: own }, pairBonuses: {}, slotValues: {} } };
      expect(pairScore(mine, withLord, pair, ['t-pack'])).toBe(pairScore(mine, withLord, pair));
    }
    const slotOnly: PickTables = { identity: {}, kingdomWars: { values: { [SUN]: 0.3 }, pairBonuses: {}, slotValues: { [lord.id]: { main: 1 } } } };
    expect(pairScore(slotOnly, withLord, pair, ['t-pack']) - pairScore(slotOnly, withLord, pair)).toBeCloseTo(0.7, 10);
  });

  it('counts nothing for a policy with no Kingdom Wars table', () => {
    const identity = { 'liu-bei': 0.09 };
    expect(pairScore(identity, registry, choose(LIU, FEI), ['formation'])).toBe(pairScore(identity, registry, choose(LIU, FEI)));
  });
});
