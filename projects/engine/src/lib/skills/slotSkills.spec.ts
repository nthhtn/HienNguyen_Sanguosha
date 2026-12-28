import type { SkillDefinition } from '../registry/types';
import { pairHpSum, pairMaxHp, slotHp, slotSkills } from './slotSkills';

const skills: SkillDefinition[] = [{ id: 'main-skill', slotOnly: 'main' }, { id: 'plain' }, { id: 'deputy-skill', slotOnly: 'deputy' }];
const ids = (slot: 'main' | 'deputy') => slotSkills({ skills }, slot).map((s) => s.id);

describe('slotSkills', () => {
  it('gives the printed skills in order, less those tied to the other slot', () => {
    expect(ids('main')).toEqual(['main-skill', 'plain']);
    expect(ids('deputy')).toEqual(['plain', 'deputy-skill']);
  });

  it('is empty for no General', () => {
    expect(slotSkills(undefined, 'main')).toEqual([]);
  });
});

describe('the half-HP cost', () => {
  const cost = { maxHp: 4, skills: [{ id: 'costly', slotOnly: 'main' as const, halfHpCost: true as const }] };
  const four = { maxHp: 4, skills: [] };
  const three = { maxHp: 3, skills: [] };

  it('counts a General 1 lower in the slot of the skill, only there', () => {
    expect([slotHp(cost, 'main'), slotHp(cost, 'deputy'), slotHp(four, 'main')]).toEqual([3, 4, 4]);
  });

  it('adds the two slots and halves, rounding down', () => {
    expect([pairHpSum(cost, four), pairMaxHp(cost, four)]).toEqual([7, 3]);
    expect([pairHpSum(cost, three), pairMaxHp(cost, three)]).toEqual([6, 3]);
    expect([pairHpSum(four, cost), pairMaxHp(four, cost)]).toEqual([8, 4]); // Deputy: no cost
  });
});
