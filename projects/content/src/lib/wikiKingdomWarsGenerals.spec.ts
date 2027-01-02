import * as fs from 'fs';
import * as path from 'path';
import { buildContentRegistry } from './registry';
import { kingdomWarsSkillFor } from './kingdomWarsSkills';
import { gainedSkillDisplayData, generalDisplayData } from './generalDisplay';
import { kingdomWarsGeneralIds, kingdomWarsGeneralRecords } from './kingdomWarsGenerals';
import { KINGDOM_WARS_PACKS } from './wiki';
import { byWikiOrder, kingdomWarsSkillStatus, recordsShown, wikiKingdomWarsGeneralTabs, wikiKingdomWarsGenerals } from './wikiKingdomWarsGenerals';

const record = (id: string) => kingdomWarsGeneralRecords().find((r) => r.id === id)!;
const skillOf = (id: string, name: string) => record(id).skills.find((s) => s.name === name)!;

describe('kingdomWarsSkillStatus', () => {
  it('works as Identity for Zhang Fei’s Berserk, which the game plays', () => {
    expect(kingdomWarsSkillStatus(record('zhang-fei'), record('zhang-fei').skills[0])).toBe('worksAsIdentity');
  });

  it('works as Kingdom Wars for Liu Bei’s Benevolence, which has a variant', () => {
    expect(kingdomWarsSkillStatus(record('liu-bei'), record('liu-bei').skills[0])).toBe('worksAsKingdomWars');
  });

  it('works as Kingdom Wars for Zhang Zhao’s Stabilization, which has a variant', () => {
    expect(kingdomWarsSkillStatus(record('zhang-zhao-and-zhang-hong'), skillOf('zhang-zhao-and-zhang-hong', 'Stabilization'))).toBe('worksAsKingdomWars');
  });

  it('works as Kingdom Wars for both of Lu Xun’s skills: Humility and Scrutinize', () => {
    expect(kingdomWarsSkillStatus(record('lu-xun'), skillOf('lu-xun', 'Humility'))).toBe('worksAsKingdomWars');
    expect(kingdomWarsSkillStatus(record('lu-xun'), skillOf('lu-xun', 'Scrutinize'))).toBe('worksAsKingdomWars');
  });

  it('works as Kingdom Wars for Cai Wenji’s Sorrow, and as Identity for her Dirge', () => {
    expect(kingdomWarsSkillStatus(record('cai-wenji'), skillOf('cai-wenji', 'Sorrow'))).toBe('worksAsKingdomWars');
    expect(kingdomWarsSkillStatus(record('cai-wenji'), skillOf('cai-wenji', 'Dirge'))).toBe('worksAsIdentity');
  });

  it('works as Kingdom Wars for Zhen Ji’s Goddess Luo', () => {
    expect(kingdomWarsSkillStatus(record('zhen-ji'), skillOf('zhen-ji', 'Goddess Luo'))).toBe('worksAsKingdomWars');
  });

  it('is not missing exactly when the matching kingdomWars: General has that skill in the registry', () => {
    const registry = buildContentRegistry();
    for (const rec of kingdomWarsGeneralRecords()) {
      const registered = registry.generals.get(`kingdomWars:${rec.id}`)!.skills.map((s) => s.id);
      for (const skill of rec.skills) {
        const def = kingdomWarsSkillFor(rec, skill);
        expect(kingdomWarsSkillStatus(rec, skill) !== 'missing').toBe(def !== undefined);
        if (def) expect(registered).toContain(def.id);
      }
    }
  });
});

describe('recordsShown', () => {
  it('shows a pack’s Generals only when the build shows the pack', () => {
    const base = kingdomWarsGeneralRecords()[0];
    const packed = { ...base, id: 'zz', pack: 'formation' };
    expect(recordsShown([base, packed], [])).toEqual([base]);
    expect(recordsShown([base, packed], ['formation'])).toEqual([base, packed]);
  });
});

describe('Deng Ai of the Formation pack', () => {
  it('is in the Wiki only of a build that shows the pack, with his slot tags', () => {
    expect(wikiKingdomWarsGenerals().map((g) => g.id)).not.toContain('deng-ai');
    const dengAi = wikiKingdomWarsGenerals(['formation']).find((g) => g.id === 'deng-ai')!;
    expect(dengAi).toMatchObject({ kingdom: 'Wei', maxHp: 4, skillsWorking: true, partners: [], differenceNote: 'Military Farm is the same. Swift Raid and Grain Supply replace the awakened skill.' });
    expect(dengAi.skills.map((s) => [s.name, s.status, s.traits])).toEqual([
      ['Military Farm', 'worksAsIdentity', []],
      ['Swift Raid', 'worksAsKingdomWars', ['mainOnly']],
      ['Grain Supply', 'worksAsKingdomWars', ['deputyOnly']],
    ]);
  });
});

describe('Cao Hong of the Formation pack', () => {
  it('is in the Wiki only of a build that shows the pack, his formation skill tagged', () => {
    expect(wikiKingdomWarsGenerals().map((g) => g.id)).not.toContain('cao-hong');
    const caoHong = wikiKingdomWarsGenerals(['formation']).find((g) => g.id === 'cao-hong')!;
    expect(caoHong).toMatchObject({ kingdom: 'Wei', maxHp: 4, gender: 'male', skillsWorking: true, partners: ['Cao Ren 曹仁'], differenceNote: 'A new General for Kingdom Wars. Identity has no General like this.' });
    expect(caoHong.skills.map((s) => [s.name, s.status, s.traits])).toEqual([
      ['Guardian Aid', 'worksAsKingdomWars', []],
      ['Crane Wing', 'worksAsKingdomWars', ['formation']],
    ]);
  });
});

describe('Jiang Wei of the Formation pack', () => {
  it('is in the Wiki only of a build that shows the pack, his skills tagged', () => {
    expect(wikiKingdomWarsGenerals().map((g) => g.id)).not.toContain('jiang-wei');
    const jiangWei = wikiKingdomWarsGenerals(['formation']).find((g) => g.id === 'jiang-wei')!;
    expect(jiangWei).toMatchObject({ kingdom: 'Shu', maxHp: 4, gender: 'male', skillsWorking: true, partners: [], differenceNote: "Instigate is the same. Heaven's Cover and Inherited Will replace the awakened skill." });
    expect(jiangWei.skills.map((s) => [s.name, s.status])).toEqual([
      ['Instigate', 'worksAsIdentity'],
      ["Heaven's Cover", 'worksAsKingdomWars'],
      ['Inherited Will', 'worksAsKingdomWars'],
    ]);
  });
});

describe('Jiang Wan and Fei Yi of the Formation pack', () => {
  it('are one General, in the Wiki only of a build that shows the pack', () => {
    expect(wikiKingdomWarsGenerals().map((g) => g.id)).not.toContain('jiang-wan-and-fei-yi');
    const pair = wikiKingdomWarsGenerals(['formation']).find((g) => g.id === 'jiang-wan-and-fei-yi')!;
    expect(pair).toMatchObject({ name: 'Jiang Wan & Fei Yi', kingdom: 'Shu', maxHp: 3, gender: 'male', skillsWorking: true, partners: ['Wang Ping 王平'], differenceNote: 'A new General for Kingdom Wars. Identity has no General like this.' });
    expect(pair.skills.map((s) => [s.name, s.status, s.traits])).toEqual([
      ['Quiet Growth', 'worksAsKingdomWars', []],
      ['Keep the Realm', 'worksAsKingdomWars', []],
    ]);
  });
});

describe('Jiang Qin of the Formation pack', () => {
  it('is in the Wiki only of a build that shows the pack, his skills tagged', () => {
    expect(wikiKingdomWarsGenerals().map((g) => g.id)).not.toContain('jiang-qin');
    const jiangQin = wikiKingdomWarsGenerals(['formation']).find((g) => g.id === 'jiang-qin')!;
    expect(jiangQin).toMatchObject({ kingdom: 'Wu', maxHp: 4, gender: 'male', skillsWorking: true, partners: ['Zhou Tai 周泰'], differenceNote: 'A new General for Kingdom Wars. Identity has no General like this.' });
    expect(jiangQin.skills.map((s) => [s.name, s.status, s.traits])).toEqual([
      ['Noble Candour', 'worksAsKingdomWars', []],
      ['Soaring Birds', 'worksAsKingdomWars', ['formation']],
    ]);
  });
});

describe('Xu Sheng of the Formation pack', () => {
  it('is in the Wiki only of a build that shows the pack, partnered with Ding Feng both ways', () => {
    expect(wikiKingdomWarsGenerals().map((g) => g.id)).not.toContain('xu-sheng');
    const generals = wikiKingdomWarsGenerals(['formation']);
    const xuSheng = generals.find((g) => g.id === 'xu-sheng')!;
    expect(xuSheng).toMatchObject({ kingdom: 'Wu', maxHp: 4, gender: 'male', skillsWorking: true, partners: ['Ding Feng 丁奉'], differenceNote: "His skill is different from Identity's." });
    expect(xuSheng.skills.map((s) => [s.name, s.status, s.traits])).toEqual([['Decoy Walls', 'worksAsKingdomWars', []]]);
    expect(generals.find((g) => g.id === 'ding-feng')!.partners).toEqual(['Xu Sheng 徐盛']);
  });
});

describe('Yu Ji of the Formation pack', () => {
  it('is in the Wiki only of a build that shows the pack, partnered with Zuo Ci, who is not in the deck yet', () => {
    expect(wikiKingdomWarsGenerals().map((g) => g.id)).not.toContain('yu-ji');
    const yuJi = wikiKingdomWarsGenerals(['formation']).find((g) => g.id === 'yu-ji')!;
    expect(yuJi).toMatchObject({ kingdom: 'Qun', maxHp: 3, gender: 'male', skillsWorking: true, partners: ['Zuo Ci 左慈'], differenceNote: "His skill is different from Identity's." });
    expect(yuJi.skills.map((s) => [s.name, s.status, s.traits])).toEqual([['Thousand Illusions', 'worksAsKingdomWars', []]]);
  });
});

describe('Empress He of the Formation pack', () => {
  it('is in the Wiki only of a build that shows the pack, with no partner', () => {
    expect(wikiKingdomWarsGenerals().map((g) => g.id)).not.toContain('empress-he');
    const empressHe = wikiKingdomWarsGenerals(['formation']).find((g) => g.id === 'empress-he')!;
    expect(empressHe).toMatchObject({ kingdom: 'Qun', maxHp: 3, gender: 'female', skillsWorking: true, partners: [], differenceNote: 'A new General for Kingdom Wars. Identity has no General like this.' });
    expect(empressHe.skills.map((s) => [s.name, s.status, s.traits])).toEqual([['Poisoned Wine', 'worksAsKingdomWars', []], ['Palace Revolt', 'worksAsKingdomWars', []]]);
  });
});

describe('Lord Liu Bei of the Formation pack', () => {
  it('is in the Wiki only of a build that shows the pack, apart from Liu Bei, his skills tagged', () => {
    expect(wikiKingdomWarsGenerals().map((g) => g.id)).not.toContain('lord-liu-bei');
    const generals = wikiKingdomWarsGenerals(['formation']);
    const lord = generals.find((g) => g.id === 'lord-liu-bei')!;
    expect(lord).toMatchObject({ name: 'Lord Liu Bei', title: 'Dragon over Shu Han', kingdom: 'Shu', maxHp: 4, gender: 'male', skillsWorking: true, partners: ['Every Shu General'], differenceNote: 'A new General for Kingdom Wars. Identity has no General like this.' });
    expect(lord.skills.map((s) => [s.name, s.status, s.traits])).toEqual([
      ['Reign of Zhangwu', 'worksAsKingdomWars', ['locked']],
      ['Bestowed Command', 'worksAsKingdomWars', ['lordSkill', 'locked']],
      ['Stirring Edict', 'worksAsKingdomWars', ['limited']],
    ]);
    expect(generals.find((g) => g.id === 'liu-bei')!.skills.map((s) => s.name)).toEqual(['Benevolence']);
  });
});

describe('Li Dian of the Momentum pack', () => {
  it('is in the Wiki only of a build that shows the pack, partnered with Yue Jin both ways', () => {
    expect(wikiKingdomWarsGenerals(['formation']).map((g) => g.id)).not.toContain('li-dian');
    const generals = wikiKingdomWarsGenerals(['momentum']);
    const liDian = generals.find((g) => g.id === 'li-dian')!;
    expect(liDian).toMatchObject({ name: 'Li Dian', title: 'Man of Principle', kingdom: 'Wei', maxHp: 3, gender: 'male', expansion: 'Momentum', skillsWorking: true, partners: ['Yue Jin 乐进'], differenceNote: 'A new General for Kingdom Wars. Identity has no General like this.' });
    expect(liDian.skills.map((s) => [s.name, s.status, s.traits])).toEqual([['Quiet Respect', 'worksAsKingdomWars', []], ['Forget Grudges', 'worksAsKingdomWars', []]]);
    expect(generals.find((g) => g.id === 'yue-jin')!.partners).toEqual(['Li Dian 李典']);
  });
});

describe('Zang Ba of the Momentum pack', () => {
  it('is in the Wiki only of a build that shows the pack, partnered with Zhang Liao both ways', () => {
    expect(wikiKingdomWarsGenerals(['formation']).map((g) => g.id)).not.toContain('zang-ba');
    const generals = wikiKingdomWarsGenerals(['momentum']);
    const zangBa = generals.find((g) => g.id === 'zang-ba')!;
    expect(zangBa).toMatchObject({ name: 'Zang Ba', title: 'Warden of Qing and Xu', kingdom: 'Wei', maxHp: 4, gender: 'male', expansion: 'Momentum', skillsWorking: true, partners: ['Zhang Liao 张辽'], differenceNote: 'A new General for Kingdom Wars. Identity has no General like this.' });
    expect(zangBa.skills.map((s) => [s.name, s.status, s.traits])).toEqual([['Bar the River', 'worksAsKingdomWars', []]]);
    expect(generals.find((g) => g.id === 'zhang-liao')!.partners).toEqual(['Zang Ba 臧霸']);
  });
});

describe('Chen Wu and Dong Xi of the Momentum pack', () => {
  it('are in the Wiki only of a build that shows the pack, with no partner', () => {
    expect(wikiKingdomWarsGenerals(['formation']).map((g) => g.id)).not.toContain('chen-wu-and-dong-xi');
    const pair = wikiKingdomWarsGenerals(['momentum']).find((g) => g.id === 'chen-wu-and-dong-xi')!;
    expect(pair).toMatchObject({ name: 'Chen Wu & Dong Xi', title: 'Fierce in Spirit', kingdom: 'Wu', maxHp: 4, gender: 'male', expansion: 'Momentum', skillsWorking: true, partners: [], differenceNote: 'A new General for Kingdom Wars. Identity has no General like this.' });
    expect(pair.skills.map((s) => [s.name, s.status, s.traits])).toEqual([['Shared Shackles', 'worksAsKingdomWars', []], ['Fight to the Death', 'worksAsKingdomWars', []]]);
  });
});

describe('Dong Zhuo of the Momentum pack', () => {
  it('is in the Wiki only of a build that shows the pack; Collapse, which he gains, is not one of his lines', () => {
    expect(wikiKingdomWarsGenerals(['formation']).map((g) => g.id)).not.toContain('dong-zhuo');
    const zhuo = wikiKingdomWarsGenerals(['momentum']).find((g) => g.id === 'dong-zhuo')!;
    expect(zhuo).toMatchObject({ name: 'Dong Zhuo', title: 'Daemon King', kingdom: 'Qun', maxHp: 4, gender: 'male', expansion: 'Momentum', skillsWorking: true, partners: [], differenceNote: "Maximum HP is 4, not 8, and his skills are different from Identity's." });
    expect(zhuo.skills.map((s) => [s.name, s.status, s.traits])).toEqual([['Extortion', 'worksAsKingdomWars', []], ['Brutality', 'worksAsKingdomWars', ['mainOnly', 'locked']]]);
  });
});

describe('Zhang Ren of the Momentum pack', () => {
  it('is in the Wiki only of a build that shows the pack, with no partner', () => {
    expect(wikiKingdomWarsGenerals(['formation']).map((g) => g.id)).not.toContain('zhang-ren');
    const ren = wikiKingdomWarsGenerals(['momentum']).find((g) => g.id === 'zhang-ren')!;
    expect(ren).toMatchObject({ name: 'Zhang Ren', title: 'Deadly Marksman', kingdom: 'Qun', maxHp: 4, gender: 'male', expansion: 'Momentum', skillsWorking: true, partners: [], differenceNote: 'A new General for Kingdom Wars. Identity has no General like this.' });
    expect(ren.skills.map((s) => [s.name, s.status, s.traits])).toEqual([['Pierce the Heart', 'worksAsKingdomWars', []], ['Arrowhead', 'worksAsKingdomWars', ['formation']]]);
  });
});

describe('the pack of a Kingdom Wars General', () => {
  it('is Base in the deck itself and the add-on pack’s own name in a pack', () => {
    const packs = new Map(kingdomWarsGeneralRecords().map((r) => [r.id, r.pack]));
    const generals = wikiKingdomWarsGenerals(['formation']);
    for (const g of generals) expect([g.id, g.expansion]).toEqual([g.id, packs.get(g.id) === 'formation' ? 'Formation' : 'Base']);
    expect(generals.filter((g) => g.expansion === 'Formation')).toHaveLength(9);
  });

  it('has a name for every pack a record uses', () => {
    const used = [...new Set(kingdomWarsGeneralRecords().flatMap((r) => (r.pack ? [r.pack] : [])))];
    expect(used.filter((id) => !KINGDOM_WARS_PACKS[id])).toEqual([]);
  });
});

describe('byWikiOrder', () => {
  it('lists each Kingdom’s base deck first, by name, then the pack’s Generals, its Lord ahead of the others', () => {
    const generals = wikiKingdomWarsGenerals(['formation']);
    const packs = new Map(kingdomWarsGeneralRecords().map((r) => [r.id, r.pack]));
    expect([...new Set(generals.map((g) => g.kingdom))]).toEqual(['Wei', 'Shu', 'Wu', 'Qun']);
    const added = { Wei: ['cao-hong', 'deng-ai'], Shu: ['lord-liu-bei', 'jiang-wan-and-fei-yi', 'jiang-wei'], Wu: ['jiang-qin', 'xu-sheng'], Qun: ['empress-he', 'yu-ji'] };
    for (const [kingdom, ids] of Object.entries(added)) {
      const list = generals.filter((g) => g.kingdom === kingdom);
      const base = list.slice(0, 15);
      expect(base.every((g) => packs.get(g.id) === undefined)).toBe(true);
      expect(base.map((g) => g.name)).toEqual(base.map((g) => g.name).sort((a, b) => a.localeCompare(b)));
      expect(list.slice(15).map((g) => g.id)).toEqual(ids);
    }
  });

  it('puts the packs in the order they are registered, whatever the names', () => {
    const rec = (name: string, pack?: string) => ({ force: 'wei' as const, name, pack });
    const sorted = [rec('A', 'formation'), rec('B', 'strategicAdvantage'), rec('Z')].sort(byWikiOrder);
    expect(sorted.map((r) => r.name)).toEqual(['Z', 'B', 'A']);
  });
});

describe('wikiKingdomWarsGenerals', () => {
  const generals = wikiKingdomWarsGenerals();
  const byId = (id: string) => generals.find((g) => g.id === id)!;

  it('lists sixty Generals, fifteen per Kingdom, in Kingdom order', () => {
    expect(generals).toHaveLength(60);
    expect([...new Set(generals.map((g) => g.kingdom))]).toEqual(['Wei', 'Shu', 'Wu', 'Qun']);
    for (const k of ['Wei', 'Shu', 'Wu', 'Qun']) expect(generals.filter((g) => g.kingdom === k)).toHaveLength(15);
  });

  it('gives every General HP, gender and at least one skill', () => {
    for (const g of generals) {
      expect([3, 4, 5]).toContain(g.maxHp);
      expect(['male', 'female']).toContain(g.gender);
      expect(g.skills.length).toBeGreaterThan(0);
    }
  });

  it('keeps the two Zhuge Liangs on Identity’s ids', () => {
    for (const id of ['zhuge-liang', 'fire-zhuge-liang']) {
      expect(byId(id)).toMatchObject({ kingdom: 'Shu', maxHp: 3, gender: 'male' });
    }
  });

  it('plays both of Zou Shi’s skills, as Kingdom Wars variants of their own', () => {
    expect(byId('zou-shi').skills.map((s) => s.status)).toEqual(['worksAsKingdomWars', 'worksAsKingdomWars']);
    expect(byId('zou-shi').skillsWorking).toBe(true);
  });

  it('plays both of Gan Fu Ren’s skills, as Kingdom Wars variants of their own', () => {
    expect(byId('gan-fu-ren').skills.map((s) => s.status)).not.toContain('missing');
    expect(byId('gan-fu-ren').skills.map((s) => s.status)).toEqual(['worksAsKingdomWars', 'worksAsKingdomWars']);
  });

  it('plays both of Ding Feng’s skills, as Kingdom Wars variants of their own', () => {
    expect(byId('ding-feng').skills.map((s) => s.status)).toEqual(['worksAsKingdomWars', 'worksAsKingdomWars']);
  });

  it('plays Tian Feng’s skills, as Kingdom Wars variants of their own', () => {
    expect(byId('tian-feng').skills.map((s) => s.status)).toEqual(['worksAsKingdomWars', 'worksAsKingdomWars']);
  });

  it('plays Kong Rong’s skills, as Kingdom Wars variants of their own', () => {
    expect(byId('kong-rong').skills.map((s) => s.status)).toEqual(['worksAsKingdomWars', 'worksAsKingdomWars']);
  });

  it('plays Ji Ling’s skill, as a Kingdom Wars variant of its own', () => {
    expect(byId('ji-ling').skills.map((s) => s.status)).toEqual(['worksAsKingdomWars']);
  });

  it('plays Ma Teng’s skills, as Kingdom Wars variants of their own', () => {
    expect(byId('ma-teng').skills.map((s) => s.status)).toEqual(['worksAsKingdomWars', 'worksAsKingdomWars']);
  });

  it('plays Pan Feng’s skill, as a Kingdom Wars variant of its own', () => {
    expect(byId('pan-feng').skills.map((s) => s.status)).toEqual(['worksAsKingdomWars']);
  });

  it('plays Yue Jin’s skill, as a Kingdom Wars variant of its own', () => {
    expect(byId('yue-jin').skills.map((s) => s.status)).toEqual(['worksAsKingdomWars']);
  });

  it('pins exactly which Kingdom Wars skills the game plays as the Identity skill (Nil Generals and the slice 4 wording-only skills)', () => {
    const working = generals.flatMap((g) => g.skills.filter((s) => s.status === 'worksAsIdentity').map((s) => `${g.id}/${s.name}`)).sort();
    expect(working).toEqual([
      'cai-wenji/Dirge', 'da-qiao/Displacement', 'da-qiao/National Beauty', 'dian-wei/Ferocious Assault',
      'fire-zhuge-liang/Arson', 'fire-zhuge-liang/Eight Trigrams', 'fire-zhuge-liang/Scient',
      'gan-ning/Surprise Raid', 'hua-tuo/First Aid', 'hua-tuo/Green Salve', 'huang-gai/Trojan Flesh', 'huang-yueying/Genius',
      'lu-meng/Self-Mastery', 'lu-su/Alliance', 'lu-su/Altruism', 'meng-huo/Arise Again', 'meng-huo/The Smoking Gun',
      'pang-de/Fearsome Advance', 'pang-de/Horsemanship', 'sun-jian/Heroic Spirit', 'taishi-ci/Justice of Heaven',
      'wei-yan/Insanity Streak', 'xiahou-dun/An Eye for an Eye', 'xiahou-yuan/Godspeed', 'xu-chu/Bare-Chested',
      'xu-huang/Blockade', 'yan-liang-and-wen-chou/Dual Heroes', 'zhang-fei/Berserk',
      'zhang-zhao-and-zhang-hong/Blunt advice', 'zhao-yun/Dragon Heart', 'zhou-tai/Refuting Death',
      // Slice 4: wording-only differences, cleared as Identity's.
      'cao-cao/Villainous Hero',
      'cao-pi/Banish',
      'cao-pi/Scavenge',
      'cao-ren/Entrenched',
      'guan-yu/Warrior Saint',
      'guo-jia/Envy of Heaven',
      'huang-zhong/Fearsome Archer',
      'jia-xu/Unmitigated Murder',
      'liu-shan/Devolution',
      'liu-shan/Relish',
      'lu-bu/Without Equal',
      'ma-chao/Horsemanship',
      'ma-chao/Iron Calvary',
      'pang-tong/Shackle',
      'sima-yi/Demonic Talent',
      'sima-yi/Retaliation',
      'sun-shangxiang/Marriage',
      'xiao-qiao/Heavenly Scent',
      'xiao-qiao/Rosy Cheeks',
      'xun-yu/Rouse the Tiger',
      'yuan-shao/Barrage',
      'zhang-he/Flexibility',
      'zhang-jiao/Dark Sorcery',
      'zhang-liao/Sudden Strike',
      'zhen-ji/Stunning Beauty',
      'zhou-yu/Heroic Demeanor',
      'zhou-yu/Sow Dissension',
      'zhu-rong/Giant Elephant',
      'zhuge-liang/Star Gazing',
    ].sort());
  });

  it('carries the partners and the Difference note from the data', () => {
    expect(byId('liu-bei').partners).toContain('Guan Yu 关羽 (Sworn Brother)');
    expect(byId('liu-bei').differenceNote).toMatch(/three or more cards/);
  });

  it('is in step with the per-General files the crawl writes', () => {
    const root = path.join(__dirname, '../../data/decks/kingdom-wars/generals');
    const files = fs.readdirSync(root).flatMap((force) =>
      fs.statSync(path.join(root, force)).isDirectory()
        ? fs.readdirSync(path.join(root, force)).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(root, force, f), 'utf8')))
        : [],
    );
    const sort = (list: { id: string }[]) => [...list].sort((a, b) => a.id.localeCompare(b.id));
    expect(sort(kingdomWarsGeneralRecords())).toEqual(sort(files));
    expect(kingdomWarsGeneralRecords().filter((r) => !r.pack)).toHaveLength(60);
    expect(kingdomWarsGeneralIds()).toHaveLength(kingdomWarsGeneralRecords().length);
  });
});

describe('wikiKingdomWarsGeneralTabs', () => {
  it('has the four Kingdoms in order, 15 Generals each', () => {
    const tabs = wikiKingdomWarsGeneralTabs();
    expect(tabs.map((t) => t.key)).toEqual(['wei', 'shu', 'wu', 'qun']);
    expect(tabs.map((t) => t.label)).toEqual(['Wei', 'Shu', 'Wu', 'Qun']);
    expect(tabs.map((t) => t.entries.length)).toEqual([15, 15, 15, 15]);
  });
});

describe('slice 2 variant Generals', () => {
  const SLICE_2 = ['liu-bei', 'sun-quan', 'xun-yu', 'zhu-rong', 'huang-yueying', 'sun-shangxiang', 'diao-chan', 'zhuge-liang', 'lu-xun', 'jia-xu', 'guo-jia', 'zhang-zhao-and-zhang-hong', 'zhen-ji', 'cai-wenji'];

  it('leaves no slice 2 General’s skill reading missing', () => {
    const missing = wikiKingdomWarsGenerals()
      .filter((g) => SLICE_2.includes(g.id))
      .flatMap((g) => g.skills.filter((s) => s.status === 'missing').map((s) => `${g.id}/${s.name}`))
      .sort();
    expect(missing).toEqual([]);
  });
});

// Slice 4 leaves none missing: every Kingdom Wars skill is Identity's or a variant.
const MISSING_ELSEWHERE: string[] = [];

describe('slice 3 new Generals', () => {
  const NEW = ['gan-fu-ren', 'yue-jin', 'ding-feng', 'pan-feng', 'tian-feng', 'kong-rong', 'ma-teng', 'ji-ling', 'zou-shi'];
  const statuses = () =>
    wikiKingdomWarsGenerals()
      .filter((g) => NEW.includes(g.id))
      .flatMap((g) => g.skills.map((s) => `${g.id}/${s.name}=${s.status}`))
      .sort();

  it('reads worksAsKingdomWars for every skill of the nine, none missing (Ma Teng’s Horsemanship included)', () => {
    expect(statuses()).toEqual([
      'ding-feng/Close Combat=worksAsKingdomWars', 'ding-feng/Swift and Deadly=worksAsKingdomWars',
      'gan-fu-ren/Divine Wisdom=worksAsKingdomWars', 'gan-fu-ren/Prudence=worksAsKingdomWars',
      'ji-ling/Double Edged=worksAsKingdomWars',
      'kong-rong/Celebrity=worksAsKingdomWars', 'kong-rong/Comity=worksAsKingdomWars',
      'ma-teng/Call of Valour=worksAsKingdomWars', 'ma-teng/Horsemanship=worksAsKingdomWars',
      'pan-feng/Insanity Axe=worksAsKingdomWars',
      'tian-feng/Deathly Counsel=worksAsKingdomWars', 'tian-feng/With the Tide=worksAsKingdomWars',
      'yue-jin/Dauntless=worksAsKingdomWars',
      'zou-shi/Femme Fatale=worksAsKingdomWars', 'zou-shi/Impetus for Conflicts=worksAsKingdomWars',
    ].sort());
  });

  it('leaves no skill of the nine in the missing list, and pins every other General’s missing skills', () => {
    const missing = wikiKingdomWarsGenerals()
      .flatMap((g) => g.skills.filter((s) => s.status === 'missing').map((s) => `${g.id}/${s.name}`));
    expect(missing.filter((m) => NEW.includes(m.split('/')[0]))).toEqual([]);
    expect(missing.sort()).toEqual(MISSING_ELSEWHERE);
  });

  it('marks each of the nine In game through the registry', () => {
    const registry = buildContentRegistry();
    for (const id of NEW) {
      const display = generalDisplayData(`kingdomWars:${id}`, 'en')!;
      const registered = registry.generals.get(`kingdomWars:${id}`)!.skills.map((s) => s.id);
      expect(registered.length).toBe(display.skills.length);
      expect(display.skills.every((s) => s.inGame)).toBe(true);
    }
  });
});

describe('Kingdom Wars skill traits', () => {
  it('marks Ding Feng\'s Swift and Deadly once per turn', () => {
    const skill = wikiKingdomWarsGenerals().find((g) => g.id === 'ding-feng')!.skills.find((s) => s.name === 'Swift and Deadly')!;
    expect(skill.traits).toEqual(['oncePerTurn']);
  });

  it('marks Call of Valour Limited', () => {
    const traits = wikiKingdomWarsGenerals().flatMap((g) => g.skills).filter((s) => s.traits.includes('limited'));
    expect(traits.length).toBeGreaterThan(0);
  });
});

describe('Sun Ce of the Momentum pack', () => {
  it('is in the Wiki only of a build that shows the pack, partnered with Zhou Yu, Taishi Ci and Da Qiao both ways', () => {
    expect(wikiKingdomWarsGenerals(['formation']).map((g) => g.id)).not.toContain('sun-ce');
    const generals = wikiKingdomWarsGenerals(['momentum']);
    const ce = generals.find((g) => g.id === 'sun-ce')!;
    expect(ce).toMatchObject({
      name: 'Sun Ce', title: 'Little Conqueror of Jiangdong', kingdom: 'Wu', maxHp: 4, gender: 'male', expansion: 'Momentum', skillsWorking: true,
      partners: ['Zhou Yu 周瑜', 'Taishi Ci 太史慈', 'Da Qiao 大乔'],
      differenceNote: "Passion is optional and counts once per card. Eagle's Flight and Fallen Soul are new.",
    });
    expect(ce.skills.map((s) => [s.name, s.status, s.traits])).toEqual([['Passion', 'worksAsKingdomWars', []], ["Eagle's Flight", 'worksAsKingdomWars', []], ['Fallen Soul', 'worksAsKingdomWars', ['deputyOnly']]]);
    for (const id of ['zhou-yu', 'taishi-ci', 'da-qiao']) expect(generals.find((g) => g.id === id)!.partners).toContain('Sun Ce 孙策');
  });
});

describe('Ma Dai of the Momentum pack', () => {
  it('is in the Wiki only of a build that shows the pack, partnered with Ma Chao both ways', () => {
    expect(wikiKingdomWarsGenerals(['formation']).map((g) => g.id)).not.toContain('ma-dai');
    const generals = wikiKingdomWarsGenerals(['momentum']);
    const dai = generals.find((g) => g.id === 'ma-dai')!;
    expect(dai).toMatchObject({
      name: 'Ma Dai', title: 'Takes Charge in Danger', kingdom: 'Shu', maxHp: 4, gender: 'male', expansion: 'Momentum', skillsWorking: true,
      partners: ['Ma Chao 马超'],
      differenceNote: 'Horsemanship is the same. Sneak Attack bars a colour of hand cards instead of lowering max HP.',
    });
    expect(dai.skills.map((s) => [s.name, s.status])).toEqual([['Horsemanship', 'worksAsIdentity'], ['Sneak Attack', 'worksAsKingdomWars']]);
    expect(generals.find((g) => g.id === 'ma-chao')!.partners).toContain('Ma Dai 马岱');
  });
});

describe('Lady Mi of the Momentum pack', () => {
  it('is in the Wiki only of a build that shows the pack, with no partner; Bold Resolve, which she gives, is not one of her lines', () => {
    expect(wikiKingdomWarsGenerals(['formation']).map((g) => g.id)).not.toContain('mi-fu-ren');
    const mi = wikiKingdomWarsGenerals(['momentum']).find((g) => g.id === 'mi-fu-ren')!;
    expect(mi).toMatchObject({
      name: 'Lady Mi', title: 'Fragrance in Troubled Times', kingdom: 'Shu', maxHp: 3, gender: 'female', expansion: 'Momentum', skillsWorking: true, partners: [],
      differenceNote: 'A new General for Kingdom Wars. Identity has no General like this.',
    });
    expect(mi.skills.map((s) => [s.name, s.status, s.traits])).toEqual([['Gentlewoman', 'worksAsKingdomWars', []], ['Save the Heir', 'worksAsKingdomWars', []]]);
    expect([gainedSkillDisplayData('kingdomWars:bold-resolve'), gainedSkillDisplayData('kingdomWars:bold-resolve', 'vi')]).toMatchObject([{ name: 'Bold Resolve' }, { name: 'Dũng quyết' }]);
  });
});
