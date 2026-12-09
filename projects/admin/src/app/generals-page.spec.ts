import { TestBed } from '@angular/core/testing';
import type { AdminGeneralTotal } from 'protocol';
import { AdminApi, ApiError } from './api';
import { Directory } from './directory';
import { GeneralsPage } from './generals-page';

const text = (el: Element | null | undefined) => el!.textContent!.replace(/\s+/g, ' ').trim();
const NAMES = {
  'cao-cao': { en: 'Cao Cao', vi: 'Tào Tháo', image: '/images/cao-cao.jpg' },
  'liu-bei': { en: 'Liu Bei', vi: 'Lưu Bị', image: '/images/liu-bei.jpg' },
  'kingdomWars:liu-bei': { en: 'Liu Bei', vi: 'Lưu Bị', image: '/images/liu-bei.jpg' },
  'kingdomWars:huang-zhong': { en: 'Huang Zhong', vi: 'Hoàng Trung', image: null },
};
const total = (generalId: string, players: number, games: number, wins: number, losses: number): AdminGeneralTotal => ({ generalId, players, games, wins, losses, winRate: wins + losses === 0 ? null : wins / (wins + losses) });
const DATA = [total('cao-cao', 2, 3, 2, 1), total('kingdomWars:huang-zhong', 1, 1, 1, 0), total('liu-bei', 1, 2, 0, 2)];

describe('GeneralsPage', () => {
  const api = { generals: jest.fn() };

  async function create(locale: 'en' | 'vi' = 'en') {
    localStorage.setItem('admin.locale', locale);
    TestBed.configureTestingModule({ providers: [{ provide: AdminApi, useValue: api }] });
    TestBed.inject(Directory).names.set(NAMES);
    const fixture = TestBed.createComponent(GeneralsPage);
    fixture.detectChanges();
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();
    return { el: fixture.nativeElement as HTMLElement, settle };
  }
  const rows = (el: HTMLElement) => [...el.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map(text));
  const header = (el: HTMLElement, label: string) => [...el.querySelectorAll('thead th button')].find((b) => text(b) === label) as HTMLButtonElement;
  const modeButton = (el: HTMLElement, label: string) => [...el.querySelectorAll('.modes button')].find((b) => text(b) === label) as HTMLButtonElement;

  beforeEach(() => api.generals.mockReset().mockResolvedValue(DATA));
  afterEach(() => localStorage.clear());

  it('lists the Generals with name, Mode, Players, Games, Wins, Losses and Win Rate, most games first', async () => {
    const { el } = await create();
    expect(text(el.querySelector('h2'))).toBe('Generals');
    expect([...el.querySelectorAll('thead th')].map(text)).toEqual(['General', 'Mode', 'Players', 'Games', 'Wins', 'Losses', 'Win Rate']);
    expect(rows(el)).toEqual([
      ['Cao Cao', 'Identity', '2', '3', '2', '1', '67%'],
      ['Liu Bei', 'Identity', '1', '2', '0', '2', '0%'],
      ['Huang Zhong', 'Kingdom Wars', '1', '1', '1', '0', '100%'],
    ]);
    expect(api.generals).toHaveBeenCalledWith('all');
  });

  it('shows the classic picture beside a name, and the name alone for a General with no picture (Review Focus 1)', async () => {
    const { el } = await create();
    const pictures = [...el.querySelectorAll('tbody tr')].map((tr) => tr.querySelector('td img')?.getAttribute('src') ?? null);
    expect(pictures).toEqual(['/images/cao-cao.jpg', '/images/liu-bei.jpg', null]);
  });

  it("labels the Mode from the id's prefix, and keeps both id forms as separate rows (Review Focus 4)", async () => {
    api.generals.mockResolvedValue([total('liu-bei', 1, 2, 1, 1), total('kingdomWars:liu-bei', 1, 1, 1, 0)]);
    const { el } = await create();
    expect(rows(el).map((r) => r.slice(0, 2))).toEqual([['Liu Bei', 'Identity'], ['Liu Bei', 'Kingdom Wars']]);
  });

  it('shows the General by its id in Title Case when the names have no entry', async () => {
    api.generals.mockResolvedValue([total('kingdomWars:zhang-fei', 1, 1, 1, 0)]);
    const { el } = await create();
    expect(rows(el)[0][0]).toBe('Zhang Fei');
  });

  it('refetches with the mode when the filter changes, and the rows follow (Review Focus 2)', async () => {
    const { el, settle } = await create();
    api.generals.mockResolvedValue([total('cao-cao', 1, 1, 1, 0)]);
    modeButton(el, 'Solo').click();
    await settle();
    expect(api.generals).toHaveBeenLastCalledWith('solo');
    expect(modeButton(el, 'Solo').getAttribute('aria-pressed')).toBe('true');
    expect(rows(el)).toEqual([['Cao Cao', 'Identity', '1', '1', '1', '0', '100%']]);
    expect([...el.querySelectorAll('.modes button')].map(text)).toEqual(['All Games', 'Solo', 'Online']);
  });

  it('sorts by each column, and a second click reverses it', async () => {
    const { el, settle } = await create();
    const names = () => rows(el).map((r) => r[0]);
    header(el, 'General').click();
    await settle();
    expect(names()).toEqual(['Cao Cao', 'Huang Zhong', 'Liu Bei']);
    header(el, 'General').click();
    await settle();
    expect(names()).toEqual(['Liu Bei', 'Huang Zhong', 'Cao Cao']);
    header(el, 'Wins').click();
    await settle();
    expect(names()[0]).toBe('Cao Cao');
    header(el, 'Win Rate').click();
    await settle();
    expect(names()).toEqual(['Huang Zhong', 'Cao Cao', 'Liu Bei']);
    header(el, 'Mode').click();
    await settle();
    expect(rows(el).map((r) => r[1])).toEqual(['Identity', 'Identity', 'Kingdom Wars']);
    expect(el.querySelector('thead th[aria-sort="ascending"]')).not.toBeNull();
  });

  it('shows the count line, and the empty state', async () => {
    const full = await create();
    expect(text(full.el.querySelector('.count'))).toBe('3 Generals played');
    TestBed.resetTestingModule();
    api.generals.mockResolvedValue([]);
    const empty = await create();
    expect(text(empty.el.querySelector('.empty'))).toBe('No Generals played yet');
    expect(empty.el.querySelector('table')).toBeNull();
  });

  it('shows its error, and no table', async () => {
    api.generals.mockRejectedValue(new ApiError('internal', 'Boom', 500));
    const { el } = await create();
    expect(el.querySelector('[role="alert"]')).not.toBeNull();
    expect(el.querySelector('table')).toBeNull();
  });

  it('is in Vietnamese, with the Generals in Vietnamese', async () => {
    const { el } = await create('vi');
    expect(text(el.querySelector('h2'))).toBe('Tướng');
    expect([...el.querySelectorAll('thead th')].map(text)).toEqual(['Tướng', 'Chế độ', 'Người chơi', 'Số ván', 'Thắng', 'Thua', 'Tỷ lệ thắng']);
    expect(rows(el)[0][0]).toBe('Tào Tháo');
    expect(rows(el)[2][1]).toBe('Quốc chiến');
    expect(text(el.querySelector('.count'))).toBe('3 Tướng đã được chơi');
  });
});
