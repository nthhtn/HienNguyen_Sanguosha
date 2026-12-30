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

  it('reads a Kingdom Wars skill, which another General of that deck prints', () => {
    expect(gainedSkillDisplayData('kingdomWars:benevolence')).toEqual(generalDisplayData('kingdomWars:liu-bei')!.skills[0]);
    expect(gainedSkillDisplayData('kingdomWars:benevolence')?.name).toBe('Benevolence');
    expect(gainedSkillDisplayData('kingdomWars:benevolence', 'vi')?.name).toBe('Nhân đức');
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

describe('generalDisplayData: the Generals of the Formation pack', () => {
  it('tags each of Deng Ai’s skills with its slot', () => {
    expect(generalDisplayData('kingdomWars:deng-ai')!.skills).toMatchObject([
      { name: 'Military Farm', inGame: true, traits: [] },
      { name: 'Swift Raid', inGame: true, traits: ['mainOnly'], slotOnly: 'main' },
      { name: 'Grain Supply', inGame: true, traits: ['deputyOnly'], slotOnly: 'deputy' },
    ]);
    expect(generalDisplayData('kingdomWars:deng-ai', 'vi')!.skills.map((s) => s.name)).toEqual(['Đồn điền', 'Cấp tập', 'Tư lương']);
  });

  it('tags Cao Hong’s formation skill, and nothing else of his', () => {
    expect(generalDisplayData('kingdomWars:cao-hong')!.skills).toMatchObject([
      { name: 'Guardian Aid', inGame: true, traits: [] },
      { name: 'Crane Wing', inGame: true, traits: ['formation'] },
    ]);
    expect(generalDisplayData('kingdomWars:cao-hong', 'vi')!.skills.map((s) => s.name)).toEqual(['Hộ viện', 'Hạc dực']);
  });

  it('tags Jiang Wei’s skills: Heaven’s Cover is a formation skill of the Main General', () => {
    expect(generalDisplayData('kingdomWars:jiang-wei')!.skills).toMatchObject([
      { name: 'Instigate', inGame: true, traits: ['oncePerTurn'] },
      { name: "Heaven's Cover", inGame: true, traits: expect.arrayContaining(['mainOnly', 'formation']), slotOnly: 'main' },
      { name: 'Inherited Will', inGame: true, traits: ['deputyOnly'], slotOnly: 'deputy' },
    ]);
    expect(generalDisplayData('kingdomWars:jiang-wei', 'vi')!.skills.map((s) => s.name)).toEqual(['Khiêu hấn', 'Thiên phúc', 'Di chí']);
  });

  it('has Jiang Wan and Fei Yi as one General, with no tag', () => {
    expect(generalDisplayData('kingdomWars:jiang-wan-and-fei-yi')).toMatchObject({ name: 'Jiang Wan and Fei Yi', skills: [{ name: 'Quiet Growth', inGame: true, traits: [] }, { name: 'Keep the Realm', inGame: true, traits: [] }] });
    expect(generalDisplayData('kingdomWars:jiang-wan-and-fei-yi', 'vi')).toMatchObject({ name: 'Tưởng Uyển & Phí Y', skills: [{ name: 'Sinh tức' }, { name: 'Thủ thành' }] });
  });

  it('tags Jiang Qin’s formation skill', () => {
    expect(generalDisplayData('kingdomWars:jiang-qin')!.skills).toMatchObject([
      { name: 'Noble Candour', inGame: true, traits: [] },
      { name: 'Soaring Birds', inGame: true, traits: ['formation'] },
    ]);
    expect(generalDisplayData('kingdomWars:jiang-qin', 'vi')).toMatchObject({ name: 'Tưởng Khâm', title: 'Độ lượng như Kỳ Hề', skills: [{ name: 'Thượng nghĩa' }, { name: 'Điểu tường' }] });
  });

  it('has Xu Sheng with a skill of his own, not Identity’s Broken Arms', () => {
    expect(generalDisplayData('kingdomWars:xu-sheng')).toMatchObject({ name: 'Xu Sheng', title: 'Iron Arm of Jiang Dong', skills: [{ name: 'Decoy Walls', inGame: true, traits: [] }] });
    expect(generalDisplayData('kingdomWars:xu-sheng', 'vi')).toMatchObject({ name: 'Từ Thịnh', title: 'Cánh tay sắt Giang Đông', skills: [{ name: 'Nghi thành' }] });
    expect(generalDisplayData('xu-sheng')!.skills.map((s) => s.name)).toEqual(['Broken Arms']);
  });

  it('has Yu Ji with a skill of his own, not Identity’s', () => {
    expect(generalDisplayData('kingdomWars:yu-ji')).toMatchObject({ name: 'Yu Ji', title: 'The Haunting Spirit', skills: [{ name: 'Thousand Illusions', inGame: true, traits: [] }] });
    expect(generalDisplayData('kingdomWars:yu-ji', 'vi')).toMatchObject({ name: 'Vu Cát', title: 'Hồn quanh quẩn bên người', skills: [{ name: 'Thiên huyễn' }] });
    expect(generalDisplayData('yu-ji')!.skills.map((s) => s.name)).not.toContain('Thousand Illusions');
  });

  it('has Empress He, with no tag', () => {
    expect(generalDisplayData('kingdomWars:empress-he')).toMatchObject({ name: 'Empress He', title: 'The Viper of the Court', skills: [{ name: 'Poisoned Wine', inGame: true, traits: [] }, { name: 'Palace Revolt', inGame: true, traits: [] }] });
    expect(generalDisplayData('kingdomWars:empress-he', 'vi')).toMatchObject({ name: 'Hà Thái hậu', title: 'Rắn độc lộng quyền', skills: [{ name: 'Trấm độc' }, { name: 'Thích loạn' }] });
  });

  it('names Instigate alike in both decks', () => {
    expect(generalDisplayData('jiang-wei', 'vi')!.skills[0].name).toBe('Khiêu hấn');
  });
});

describe('the skills Bestowed Command makes stronger', () => {
  const command = (locale = 'en') => generalDisplayData('kingdomWars:lord-liu-bei', locale)!.skills.find((s) => s.id === 'kingdomWars:bestowed-command')!;

  it('are listed with it, by the names their Generals print and with their stronger texts', () => {
    expect(command().strengthens!.map((s) => s.name)).toEqual(['Warrior Saint', 'Berserk', 'Dragon Heart', 'Fearsome Archer', 'Iron Calvary']);
    expect(command().strengthens!.every((s) => s.text.length > 0)).toBe(true);
  });

  it('are in the language asked for', () => {
    const [en, vi] = [command().strengthens!, command('vi').strengthens!];
    expect(vi).toHaveLength(5);
    vi.forEach((s, i) => expect(s.text).not.toBe(en[i].text));
  });

  it('are on no other line', () => {
    const others = generalDisplayData('kingdomWars:lord-liu-bei')!.skills.filter((s) => s.id !== 'kingdomWars:bestowed-command');
    expect([...others, ...generalDisplayData('kingdomWars:guan-yu')!.skills].filter((s) => s.strengthens)).toEqual([]);
  });
});

it('a line names the skill the game plays for it, whatever its own name', () => {
  expect(generalDisplayData('kingdomWars:ma-chao')!.skills.map((s) => [s.name, s.id])).toContainEqual(['Iron Calvary', 'iron-cavalry']);
});
