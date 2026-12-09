import { TestBed } from '@angular/core/testing';
import type { AdminProfile } from 'protocol';
import type { GeneralNames } from './names';
import { StatsView } from './stats-view';

const text = (el: Element | null | undefined) => el!.textContent!.replace(/\s+/g, ' ').trim();
const NAMES = { 'cao-cao': { en: 'Cao Cao', vi: 'Tào Tháo', image: '/images/cao-cao.jpg' }, 'kingdomWars:huang-zhong': { en: 'Huang Zhong', vi: 'Hoàng Trung', image: null } };
const GENERALS = Array.from({ length: 12 }, (_, i) => `general-${String(i).padStart(2, '0')}`);
const stats = (over: Partial<AdminProfile> = {}): AdminProfile => ({
  displayName: 'Ann',
  memberSince: Date.UTC(2026, 10, 1),
  mode: 'all',
  totals: { games: 5, wins: 3, losses: 2, winRate: 0.6, noOutcome: 0 },
  byForce: [
    { force: 'Wei', games: 4, wins: 3, losses: 1, winRate: 0.75 },
    { force: 'ambitionist', games: 1, wins: 0, losses: 1, winRate: 0 },
  ],
  topGenerals: [{ generalId: 'cao-cao', games: 5, wins: 3, losses: 2, winRate: 0.6 }],
  form: [
    { gameId: 'g1', finishedAt: 3, result: 'win' },
    { gameId: 'g2', finishedAt: 2, result: 'loss' },
    { gameId: 'g3', finishedAt: 1, result: 'none' },
  ],
  streak: { current: 2, best: 3 },
  byMode: [
    { deck: 'kingdomWars', games: 4, wins: 3, losses: 1, winRate: 0.75 },
    { deck: 'identity', games: 1, wins: 0, losses: 1, winRate: 0 },
  ],
  allGenerals: GENERALS.map((generalId, i) => ({ generalId, games: 12 - i, wins: i, losses: 1, winRate: i / (i + 1) })),
  ...over,
});

describe('StatsView', () => {
  async function create(value: AdminProfile = stats(), names: GeneralNames = NAMES, locale: 'en' | 'vi' = 'en') {
    localStorage.setItem('admin.locale', locale);
    const fixture = TestBed.createComponent(StatsView);
    fixture.componentRef.setInput('stats', value);
    fixture.componentRef.setInput('names', names);
    fixture.detectChanges();
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();
    return { el: fixture.nativeElement as HTMLElement, settle };
  }
  const rows = (el: HTMLElement, table: string) => [...el.querySelectorAll(`table.${table} tbody tr`)].map((tr) => [...tr.querySelectorAll('td')].map(text));
  afterEach(() => localStorage.clear());

  it('shows the tiles and the streak, and a No Result tile only when there is one', async () => {
    const { el } = await create();
    expect([...el.querySelectorAll('.tile')].map(text)).toEqual(['Games5', 'Wins3', 'Losses2', 'Win Rate60%']);
    expect(text(el.querySelector('.streak'))).toBe('Current streak: 2, best streak: 3');
    const withNone = await create(stats({ totals: { games: 6, wins: 3, losses: 2, winRate: 0.6, noOutcome: 1 } }));
    expect([...withNone.el.querySelectorAll('.tile')].map(text)).toContain('No Result1');
  });

  it('shows a dash for an undecided win rate', async () => {
    const { el } = await create(stats({ totals: { games: 1, wins: 0, losses: 0, winRate: null, noOutcome: 1 } }));
    expect(text(el.querySelectorAll('.tile')[3])).toBe('Win Rate—');
  });

  it('shows the empty text for no games, and says so for a filter that matches none', async () => {
    const empty = stats({ totals: { games: 0, wins: 0, losses: 0, winRate: null, noOutcome: 0 }, byForce: [], topGenerals: [], form: [], byMode: [], allGenerals: [], streak: { current: 0, best: 0 } });
    const all = await create(empty);
    expect(text(all.el.querySelector('.empty'))).toBe('No finished games yet');
    expect(all.el.querySelectorAll('h3')).toHaveLength(0);
    const solo = await create({ ...empty, mode: 'solo' });
    expect(text(solo.el.querySelector('.empty'))).toBe('No finished games match this filter');
  });

  it('shows Recent Form as labelled chips', async () => {
    const { el } = await create();
    expect([...el.querySelectorAll('.form-chip')].map((c) => c.getAttribute('aria-label'))).toEqual(['Won', 'Lost', 'No Result']);
    expect([...el.querySelectorAll('.form-chip')].map(text)).toEqual(['✓', '✗', '–']);
  });

  it('shows By Force with the Force names, Ambitionist included', async () => {
    const { el } = await create();
    expect(rows(el, 'by-force')).toEqual([
      ['Wei', '4', '3', '1', '75%'],
      ['Ambitionist', '1', '0', '1', '0%'],
    ]);
  });

  it("shows the Generals' names from the names map, and the id in Title Case when it has none (Review Focus 4)", async () => {
    const { el } = await create(stats({ topGenerals: [{ generalId: 'cao-cao', games: 2, wins: 1, losses: 1, winRate: 0.5 }, { generalId: 'kingdomWars:zhang-fei', games: 1, wins: 1, losses: 0, winRate: 1 }] }));
    expect(rows(el, 'top-generals').map((r) => r[0])).toEqual(['Cao Cao', 'Zhang Fei']);
    const empty = await create(stats(), {});
    expect(rows(empty.el, 'top-generals')[0][0]).toBe('Cao Cao');
  });

  it("shows a General's name in Vietnamese when the language is Vietnamese", async () => {
    const { el } = await create(stats(), NAMES, 'vi');
    expect(rows(el, 'top-generals')[0][0]).toBe('Tào Tháo');
  });

  it("shows By Game Mode with each deck's name, and an unknown deck as its id", async () => {
    const { el } = await create();
    expect(rows(el, 'by-mode')).toEqual([
      ['Kingdom Wars', '4', '3', '1', '75%'],
      ['Identity', '1', '0', '1', '0%'],
    ]);
    const odd = await create(stats({ byMode: [{ deck: 'mystery', games: 1, wins: 1, losses: 0, winRate: 1 }] }));
    expect(rows(odd.el, 'by-mode')[0][0]).toBe('mystery');
  });

  it('lists every General in By General, and a header sorts them, a second click reversing', async () => {
    const { el, settle } = await create();
    expect(rows(el, 'by-general')).toHaveLength(12);
    const header = (label: string) => [...el.querySelectorAll('table.by-general thead th button')].find((b) => text(b) === label) as HTMLButtonElement;
    header('Wins').click();
    await settle();
    const desc = rows(el, 'by-general').map((r) => Number(r[2]));
    expect(desc).toEqual([...desc].sort((a, b) => b - a));
    header('Wins').click();
    await settle();
    const asc = rows(el, 'by-general').map((r) => Number(r[2]));
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
    expect(el.querySelector('table.by-general th[aria-sort="ascending"]')).not.toBeNull();
  });

  it('is in Vietnamese, in sentence case', async () => {
    const { el } = await create(stats(), NAMES, 'vi');
    expect([...el.querySelectorAll('h3')].map(text)).toEqual(['Phong độ gần đây', 'Theo thế lực', 'Tướng chơi nhiều nhất', 'Theo chế độ chơi', 'Theo Tướng']);
    expect([...el.querySelectorAll('table.by-general thead th')].map(text)).toEqual(['Tướng', 'Số ván', 'Thắng', 'Thua', 'Tỷ lệ thắng']);
    expect(rows(el, 'by-force')[1][0]).toBe('Dã tâm gia');
    expect(rows(el, 'by-mode')[0][0]).toBe('Quốc chiến');
    expect(text(el.querySelector('.streak'))).toBe('Chuỗi hiện tại: 2, chuỗi dài nhất: 3');
  });
});
