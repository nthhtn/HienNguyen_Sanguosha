import { gainedSkillDisplayData, generalDisplayData } from './generalDisplay';
import { buildContentRegistry } from './registry';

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

describe('generalDisplayData: A skill tied to one slot', () => {
  // Zhang Fei's Kingdom Wars line reads "Berserk", while the skill he plays is Identity's Roar.
  const roar = buildContentRegistry().generals.get('kingdomWars:zhang-fei')!.skills.find((s) => s.id === 'roar')!;
  afterEach(() => delete roar.slotOnly);

  it('carries the slot on the printed line, whatever the line is called', () => {
    roar.slotOnly = 'deputy';
    expect(generalDisplayData('kingdomWars:zhang-fei')!.skills).toMatchObject([{ name: 'Berserk', slotOnly: 'deputy' }]);
    expect(generalDisplayData('zhang-fei')!.skills[0]).toMatchObject({ slotOnly: 'deputy' });
  });

  it('carries none for a skill of both slots', () => {
    expect(generalDisplayData('kingdomWars:zhang-fei')!.skills[0]).not.toHaveProperty('slotOnly');
  });
});
