import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { strengthenedSkillText, type SkillNote } from 'content';
import { I18n } from '../i18n/i18n.service';
import { GeneralInfoDialog } from './general-info-dialog';

// Every Kingdom Wars skill is registered after slice 4, so the registry has no General left that reads "not in the game yet":
// this one is pretended, to test how the UI shows the flag.
jest.mock('content', () => {
  const actual = jest.requireActual('content');
  return {
    ...actual,
    generalDisplayData: (id: string, locale?: string) => {
      const data = actual.generalDisplayData(id, locale);
      return id === 'kingdomWars:guan-yu' && data ? { ...data, skills: data.skills.map((s: object) => ({ ...s, inGame: false })) } : data;
    },
  };
});


function render(generalDefinitionId: string, gainedSkillIds?: string[], skillNotes?: SkillNote[]): HTMLElement {
  TestBed.configureTestingModule({
    imports: [GeneralInfoDialog],
    providers: [{ provide: MAT_DIALOG_DATA, useValue: { generalDefinitionId, gainedSkillIds, skillNotes } }],
  });
  const fixture = TestBed.createComponent(GeneralInfoDialog);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('GeneralInfoDialog', () => {
  afterEach(() => localStorage.clear());

  it('shows the General’s name, title, art and each skill with its text', () => {
    const el = render('guan-yu');
    expect(el.querySelector('h2')!.textContent).toContain('Guan Yu');
    expect(el.textContent).toContain('Bearded Gentleman');
    expect((el.querySelector('app-card-art img') as HTMLImageElement).getAttribute('src')).toBe('/images/generals/skins/classic/shu/guanyu.webp');
    const skills = [...el.querySelectorAll('.skills li')].map((li) => li.textContent!.trim());
    expect(skills).toHaveLength(1);
    expect(skills[0]).toContain('Fighting Saint');
    expect(skills[0]).toContain('Guan Yu can use any red hand card as an attack.');
  });

  describe('what the game did to a skill', () => {
    const rowOf = (el: HTMLElement, name: string) => [...el.querySelectorAll('.skills li')].find((li) => li.textContent!.includes(name))!;
    const tags = (row: Element) => [...row.querySelectorAll('.state')].map((s) => s.textContent!.trim());

    it('strengthened: its stronger text in place of the printed one, with its tag', () => {
      const row = rowOf(render('kingdomWars:zhao-yun', undefined, [{ skillId: 'dragon-courage', state: 'strengthened' }]), 'Dragon Heart');
      expect(tags(row)).toEqual(['Five Tigers Banner']);
      expect(row.textContent).toContain(strengthenedSkillText('dragon-courage', 'en'));
    });

    it('used and lost: tagged, and only the lost one greyed', () => {
      const el = render('kingdomWars:lord-liu-bei', ['kingdomWars:benevolence'], [{ skillId: 'kingdomWars:stirring-edict', state: 'used' }, { skillId: 'kingdomWars:bestowed-command', slot: 'main', state: 'lost' }]);
      expect(tags(rowOf(el, 'Stirring Edict'))).toEqual(['Used']);
      const lost = [...el.querySelectorAll('.skills li.lost')];
      expect(lost).toHaveLength(1);
      expect(tags(lost[0])).toEqual(['Lost']);
      expect(rowOf(el, 'Benevolence')).toBeDefined();
    });
  });

  it('lists the five skills Bestowed Command strengthens under it', () => {
    expect([...render('kingdomWars:lord-liu-bei').querySelectorAll('.stronger strong')].map((s) => s.textContent)).toEqual(['Warrior Saint:', 'Berserk:', 'Dragon Heart:', 'Fearsome Archer:', 'Iron Calvary:']);
  });

  it('shows a badge next to a skill that is once per turn', () => {
    const el = render('kingdomWars:ding-feng');
    const row = [...el.querySelectorAll('.skills li')].find((li) => li.textContent!.includes('Swift and Deadly'))!;
    expect([...row.querySelectorAll('.trait')].map((b) => b.textContent!.trim())).toEqual(['Once Per Turn']);
  });

  it('shows no badge on a skill with no trait', () => {
    expect(render('guan-yu').querySelector('.trait')).toBeNull();
  });

  it('shows a Landlord seat’s gained skills, Soar and Domineer, after the printed ones, with their effect text', () => {
    const el = render('cao-cao', ['soar', 'domineer']);
    const rows = [...el.querySelectorAll('.skills li')].map((li) => li.textContent!.replace(/\s+/g, ' ').trim());
    expect(rows).toHaveLength(4);
    expect(rows[2]).toContain('Soar');
    expect(rows[2]).toContain('At the start of your Judgment Phase, you may discard 2 hand cards to discard 1 card from your judgment area.');
    expect(rows[3]).toContain('Domineer');
    expect(rows[3]).toContain('Compulsory. At the start of your Prepare Phase, draw 1 card. In your Play Phase, you may use 1 extra Sha.');
    // Domineer is compulsory, so it carries the Locked badge like any printed compulsory skill.
    expect([...el.querySelectorAll('.skills li')[3].querySelectorAll('.trait')].map((b) => b.textContent!.trim())).toEqual(['Locked']);
  });

  it('shows them in Vietnamese', async () => {
    TestBed.configureTestingModule({ providers: [{ provide: MAT_DIALOG_DATA, useValue: { generalDefinitionId: 'cao-cao', gainedSkillIds: ['soar', 'domineer'] } }] });
    await TestBed.inject(I18n).setLocale('vi');
    const fixture = TestBed.createComponent(GeneralInfoDialog);
    fixture.detectChanges();
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.skills li')].map((li) => li.textContent!.replace(/\s+/g, ' ').trim());
    expect(rows[2]).toContain('Phi dương');
    expect(rows[2]).toContain('Đầu giai đoạn phán xét, có thể bỏ 2 lá bài trên tay để bỏ 1 lá trong khu phán xét của mình.');
    expect(rows[3]).toContain('Bạt hỗ');
    expect(rows[3]).toContain('Kỹ năng bắt buộc. Đầu giai đoạn chuẩn bị, rút 1 lá. Trong giai đoạn ra bài, được dùng thêm 1 lá Sát.');
  });

  describe('in Hulao Gate', () => {
    const rowsOf = (el: HTMLElement) => [...el.querySelectorAll('.skills li')].map((li) => li.textContent!.replace(/\s+/g, ' ').trim());
    const traits = (el: HTMLElement, i: number) => [...el.querySelectorAll('.skills li')[i].querySelectorAll('.trait')].map((b) => b.textContent!.trim());

    it("lists Lü Bu's two skills before the flip, Horsemanship from the mode", () => {
      const el = render('lu-bu', ['horsemanship']);
      const rows = rowsOf(el);
      expect(rows).toHaveLength(2);
      expect(rows[0]).toContain('Matchless');
      expect(rows[1]).toContain('Horsemanship');
      expect(rows[1]).toContain('increasing your attack range by 1');
      expect(traits(el, 0)).toEqual(['Locked']);
      expect(traits(el, 1)).toEqual(['Locked']);
    });

    it('lists five after the flip, the mode skills with their effect text and badges', () => {
      const el = render('lu-bu', ['horsemanship', 'asura', 'divine-wrath', 'divine-halberd']);
      const rows = rowsOf(el);
      expect(rows).toHaveLength(5);
      expect(rows.slice(2).map((r) => r.replace(/(Locked)?\s.*/, ''))).toEqual(['Asura', 'Divine Wrath', 'Divine Halberd'].map((n) => n.split(' ')[0]));
      expect(traits(el, 3)).toEqual(['Locked']);
      expect(traits(el, 2)).toEqual([]);
    });

    it('lists an Ally General then Reforge, and shows them in Vietnamese', async () => {
      const ally = rowsOf(render('liu-bei', ['ally-reforge']));
      expect(ally).toHaveLength(3);
      expect(ally[0]).toContain('Kindness');
      expect(ally[2]).toContain('Reforge');
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [{ provide: MAT_DIALOG_DATA, useValue: { generalDefinitionId: 'lu-bu', gainedSkillIds: ['horsemanship', 'divine-wrath'] } }] });
      await TestBed.inject(I18n).setLocale('vi');
      const fixture = TestBed.createComponent(GeneralInfoDialog);
      fixture.detectChanges();
      const rows = rowsOf(fixture.nativeElement as HTMLElement);
      expect(rows).toHaveLength(3);
      expect(rows[1]).toContain('Mã thuật');
      expect(rows[2]).toContain('Thần uy');
    });
  });

  it('shows only the printed skills for a seat with no gained skills', () => {
    expect([...render('lu-bu').querySelectorAll('.skills li')]).toHaveLength(1);
  });

  it('falls back to a readable name and an empty-state line for an unknown General', () => {
    const el = render('no-such-general');
    expect(el.querySelector('h2')!.textContent).toContain('No Such General');
    expect(el.textContent).toContain('No skills listed');
    expect(el.textContent).not.toContain('no-such-general');
  });

  it('flags a Kingdom Wars skill the game does not play yet, and not a ready or Identity one', () => {
    const notReady = render('kingdomWars:guan-yu');
    expect(notReady.textContent).toContain('Warrior Saint');
    expect(notReady.querySelectorAll('.not-in-game-hint')).toHaveLength(1);
    expect(notReady.querySelector('.not-in-game-hint')!.textContent).toContain('Not in the game yet');
    TestBed.resetTestingModule();
    expect(render('kingdomWars:zhang-fei').querySelector('.not-in-game-hint')).toBeNull();
    TestBed.resetTestingModule();
    expect(render('guan-yu').querySelector('.not-in-game-hint')).toBeNull();
  });
});

it('shows a Soldier, and whom he stands in for', () => {
  TestBed.configureTestingModule({
    imports: [GeneralInfoDialog],
    providers: [{ provide: MAT_DIALOG_DATA, useValue: { generalDefinitionId: 'kingdomWars:soldier-wei-male', removedGeneralId: 'kingdomWars:zhang-liao' } }],
  });
  const fixture = TestBed.createComponent(GeneralInfoDialog);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  expect(el.querySelector('h2')!.textContent!.trim()).toBe('Soldier');
  expect(el.querySelector('.stands-in')!.textContent!.trim()).toBe('Stands in for Zhang Liao, who was removed.');
  expect(el.textContent).toContain('No skills listed.');
});
