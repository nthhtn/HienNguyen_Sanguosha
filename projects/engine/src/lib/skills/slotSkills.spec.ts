import type { SkillDefinition } from '../registry/types';
import { slotSkills } from './slotSkills';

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
