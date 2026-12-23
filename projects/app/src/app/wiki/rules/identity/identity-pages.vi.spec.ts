import { cardArtUrl } from 'content';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../app.routes';
import { FEATURE_FLAGS, featureFlagsFor } from '../../../feature-flags';
import { I18n } from '../../../i18n/i18n.service';

// Vietnamese words that belong to Guozhan: two Generals, Forces and allegiance, the face-down General.
const GUOZHAN_ONLY_VI = /Phó tướng|Chủ tướng|thế lực|phe phái|Dã tâm|(?<!\p{L})úp(?!\p{L})/iu;

// The Identity rules pages in Vietnamese (draft text): their titles, their links, and nothing from Guozhan.
describe('the Identity rules pages in Vietnamese', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  async function open(page: string, root = 'identity') {
    TestBed.configureTestingModule({ providers: [provideRouter(routes), { provide: FEATURE_FLAGS, useValue: featureFlagsFor(true) }] });
    await TestBed.inject(I18n).setLocale('vi');
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/wiki/rules/${root}/${page}`);
    await harness.fixture.whenStable();
    harness.detectChanges();
    const el = (harness.routeNativeElement as HTMLElement).querySelector('.rules-page') as HTMLElement;
    const lines = [...el.querySelectorAll('h2, h3, h4, h5, p, li, th, td, dt, dd, .cap, figcaption')].map((node) => node.textContent!.replace(/\s+/g, ' ').trim());
    return { el, lines, links: [...el.querySelectorAll('a')].map((a) => `${a.getAttribute('href')} ${a.textContent!.trim()}`) };
  }

  it.each([
    ['overview', 'Tổng quan'],
    ['setup', 'Chuẩn bị và vai trò'],
    ['winning', 'Chiến thắng và hạ sát'],
    ['lord-skills', 'Kỹ năng Chủ công'],
    ['turn', 'Cấu trúc lượt'],
    ['glossary', 'Thuật ngữ'],
  ])('%s: the title', async (page, title) => {
    const { lines } = await open(page);
    expect(lines[0]).toBe(title);
  });

  it.each(['overview', 'setup', 'winning', 'lord-skills', 'turn', 'attack', 'judgment', 'glossary'])('%s: no Guozhan words', async (page) => {
    const { lines } = await open(page);
    expect(lines.filter((line) => GUOZHAN_ONLY_VI.test(line))).toEqual([]);
  });

  it('Landlord entry: the title, the sections, six rules once each and the two skills', async () => {
    const { lines, el } = await open('landlord', 'other');
    expect(lines[0]).toBe('Địa chủ');
    expect([...el.querySelectorAll('section')].map((section) => section.id)).toEqual(['setup', 'changes', 'winning', 'skills']);
    expect(lines.join(' ').split('Địa chủ thắng khi cả 2 Nông dân trận vong.')).toHaveLength(2);
    expect(lines).toContain('Phi dương');
    expect(lines).toContain('Bạt hỗ');
    expect(lines.join(' ')).toContain('Kỹ năng bắt buộc. Đầu giai đoạn chuẩn bị, rút 1 lá.');
  });

  it('Hulao Gate entry: the title, four sections of rules and the skills of both sides', async () => {
    const { el, lines } = await open('hulao-gate', 'other');
    expect(lines[0]).toBe('Hổ Lao Quan');
    expect([...el.querySelectorAll('section')].map((section) => section.id)).toEqual(['setup', 'flip', 'allies', 'winning', 'skills']);
    expect([...el.querySelectorAll('h3')].map((h) => h.textContent!.trim())).toEqual(['Chuẩn bị', 'Biến thân', 'Liên quân', 'Thắng thua', 'Kỹ năng']);
    expect(el.querySelectorAll('section ul > li')).toHaveLength(16);
    expect([...el.querySelectorAll('h5 + p')].map((p) => p.textContent!.trim() !== '')).toEqual([true, true, true, true, true, true]);
    // The skills are grouped by form, each form with its picture and a Vietnamese alt text.
    const groups = [...el.querySelectorAll('#skills .group')];
    expect(groups.map((g) => g.querySelector('h4')!.textContent!.trim())).toEqual(['Tối cường thần thoại', 'Chiến thần cuồng nộ', 'Kỹ năng của Liên quân']);
    expect(groups.map((g) => g.querySelector('img')?.getAttribute('alt') ?? null)).toEqual(['Tối cường thần thoại', 'Chiến thần cuồng nộ', null]);
    expect(groups.map((g) => g.querySelector('img')?.getAttribute('src') ?? null)).toEqual([cardArtUrl('hulao-lu-bu'), cardArtUrl('hulao-lu-bu-enraged'), null]);
    expect(groups[1].querySelector('.note')!.textContent!.trim()).toBe('Lã Bố có các kỹ năng này khi biến thân.');
    expect(lines.join(' ')).toContain('trùng chỉnh');
    expect(lines.join(' ')).not.toMatch(/bị loại|gục/);
  });

  it('Setup and Roles: the four role names and the role table', async () => {
    const { el, lines } = await open('setup');
    expect([...el.querySelectorAll('table.roles thead th')].map((th) => th.textContent!.trim())).toEqual(['Số ghế', 'Chủ công', 'Trung thần', 'Phản tặc', 'Nội gián']);
    expect(lines.join(' ')).toContain('Chủ công đi lượt đầu tiên');
  });

  it('Winning and Kills: the links stay on the Identity pages', async () => {
    expect((await open('winning')).links).toEqual(['/wiki/rules/identity/setup Chuẩn bị và vai trò']);
    TestBed.resetTestingModule();
    expect((await open('overview')).links.map((l) => l.split(' ')[0])).toEqual(expect.arrayContaining(['/wiki/rules/identity/setup', '/wiki/rules/identity/winning']));
  });

  it('names dying one way, "trận vong", on the three Identity pages', async () => {
    for (const page of ['overview', 'setup', 'winning']) {
      TestBed.resetTestingModule();
      const { lines } = await open(page);
      expect(lines.filter((line) => /gục/.test(line))).toEqual([]);
    }
  });

  it('no sentence starts with a lowercase letter', async () => {
    for (const page of ['overview', 'setup', 'winning', 'glossary']) {
      TestBed.resetTestingModule();
      const { lines } = await open(page);
      expect(lines.filter((line) => /^\p{Ll}/u.test(line))).toEqual([]);
    }
  });
});
