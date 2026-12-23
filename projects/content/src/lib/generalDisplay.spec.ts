import { gainedSkillDisplayData } from './generalDisplay';

describe('gainedSkillDisplayData', () => {
  it('reads a mode skill with its badges, in each language', () => {
    expect(gainedSkillDisplayData('divine-wrath')).toMatchObject({ name: 'Divine Wrath', traits: ['locked'] });
    expect(gainedSkillDisplayData('asura')).toMatchObject({ name: 'Asura', traits: [] });
    expect(gainedSkillDisplayData('divine-wrath', 'vi')).toMatchObject({ name: 'Thần uy', traits: ['locked'] });
  });

  it('reads a skill some General prints, which a mode gave to another seat', () => {
    expect(gainedSkillDisplayData('horsemanship')).toMatchObject({ name: 'Horsemanship', traits: ['locked'] });
    expect(gainedSkillDisplayData('horsemanship', 'vi')?.name).toBe('Mã thuật');
  });

  it('is null for an id nobody defines', () => {
    expect(gainedSkillDisplayData('no-such-skill')).toBeNull();
  });
});
