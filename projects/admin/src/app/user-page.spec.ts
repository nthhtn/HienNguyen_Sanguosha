import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { AdminGameRow, AdminProfile, AdminUserRow } from 'protocol';
import { AdminApi, ApiError } from './api';
import { Directory } from './directory';
import { UserPage } from './user-page';

const text = (el: Element | null | undefined) => el!.textContent!.replace(/\s+/g, ' ').trim();
const NAMES = { 'cao-cao': { en: 'Cao Cao', vi: 'Tào Tháo', image: '/images/cao-cao.jpg' }, 'zhang-liao': { en: 'Zhang Liao', vi: 'Trương Liêu', image: '/images/zhang-liao.jpg' } };
const user = (over: Partial<AdminUserRow> = {}): AdminUserRow => ({ id: 'u1', displayName: 'Ann', kind: 'registered', email: 'ann@example.com', createdAt: Date.UTC(2026, 10, 1), lastSeenAt: Date.UTC(2026, 11, 1), games: 5, wins: 3, losses: 2, eliminated: 1, noResult: 0, soloGames: 2, onlineGames: 3, currentStreak: 2, bestStreak: 3, winRate: 0.6, ...over });
const stats = (over: Partial<AdminProfile> = {}): AdminProfile => ({
  displayName: 'Ann',
  memberSince: Date.UTC(2026, 10, 1),
  mode: 'all',
  totals: { games: 5, wins: 3, losses: 2, winRate: 0.6, noOutcome: 0 },
  byForce: [{ force: 'Wei', games: 5, wins: 3, losses: 2, winRate: 0.6 }],
  topGenerals: [{ generalId: 'cao-cao', games: 5, wins: 3, losses: 2, winRate: 0.6 }],
  form: [],
  streak: { current: 2, best: 3 },
  byMode: [{ deck: 'kingdomWars', games: 4, wins: 3, losses: 1, winRate: 0.75 }],
  allGenerals: [{ generalId: 'cao-cao', games: 5, wins: 3, losses: 2, winRate: 0.6 }],
  ...over,
});
const game = (id: string, over: Partial<AdminGameRow> = {}): AdminGameRow => ({ gameId: id, finishedAt: Date.UTC(2026, 11, 3), deck: 'kingdomWars', outcome: 'win', yourSeat: 'seat-1', mainGeneralId: 'cao-cao', deputyGeneralId: 'zhang-liao', players: [{ seatId: 'seat-0', name: 'Bo', kind: 'human' }, { seatId: 'seat-1', name: 'Ann', kind: 'human' }], ...over });

describe('UserPage', () => {
  const api = { profile: jest.fn(), games: jest.fn() };

  async function create(locale: 'en' | 'vi' = 'en', id = 'u1', users: AdminUserRow[] = [user()]) {
    localStorage.setItem('admin.locale', locale);
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AdminApi, useValue: api }] });
    const directory = TestBed.inject(Directory);
    directory.users.set(users);
    directory.names.set(NAMES);
    const fixture = TestBed.createComponent(UserPage);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();
    const setId = async (next: string) => {
      fixture.componentRef.setInput('id', next);
      await settle();
    };
    return { el: fixture.nativeElement as HTMLElement, settle, setId };
  }
  const click = (el: Element | null | undefined) => (el as HTMLElement).click();
  const modeButton = (el: HTMLElement, label: string) => [...el.querySelectorAll('.modes button')].find((b) => text(b) === label);
  const historyRows = (el: HTMLElement) => [...el.querySelectorAll('table.history tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map(text));

  beforeEach(() => {
    api.profile.mockReset().mockResolvedValue(stats());
    api.games.mockReset().mockResolvedValue([game('g2'), game('g1', { outcome: 'loss', finishedAt: Date.UTC(2026, 11, 2), mainGeneralId: null, deputyGeneralId: null, deck: 'identity' })]);
  });
  afterEach(() => localStorage.clear());

  it("has a Back to Users link to the list, and the user's name, kind and email", async () => {
    const { el } = await create();
    const back = el.querySelector('a.back');
    expect(text(back)).toBe('Back to Users');
    expect(back?.getAttribute('href')).toBe('/');
    expect(text(el.querySelector('h2'))).toBe('Ann');
    expect(text(el.querySelector('.meta'))).toBe('Registered ann@example.com');
  });

  it('shows a guest without an email', async () => {
    const { el } = await create('en', 'g1', [user({ id: 'g1', kind: 'guest', email: null, displayName: 'Gus' })]);
    expect(text(el.querySelector('.meta'))).toBe('Guest');
  });

  it('shows the stats and the History on the same page, with no tabs', async () => {
    const { el } = await create();
    expect(el.querySelector('[role="tab"]')).toBeNull();
    expect(el.querySelector('section.stats-section adm-stats-view')).not.toBeNull();
    expect(el.querySelector('section.history-section table.history')).not.toBeNull();
    expect(el.querySelector('button.close')).toBeNull();
    expect([...el.querySelectorAll('h3.section-title')].map(text)).toEqual(['Stats', 'History']);
  });

  it('refetches the profile with the mode from the All, Solo and Online filter, and does not refetch the games', async () => {
    const { el, settle } = await create();
    expect(api.profile).toHaveBeenCalledWith('u1', 'all');
    expect([...el.querySelectorAll('.modes button')].map(text)).toEqual(['All Games', 'Solo', 'Online']);
    click(modeButton(el, 'Solo'));
    await settle();
    expect(api.profile).toHaveBeenLastCalledWith('u1', 'solo');
    expect(modeButton(el, 'Solo')!.getAttribute('aria-pressed')).toBe('true');
    expect(api.games).toHaveBeenCalledTimes(1);
    expect(historyRows(el)).toHaveLength(2);
  });

  it('uses the General names of the directory, in the stats and in the History', async () => {
    const english = await create();
    expect(historyRows(english.el)[0][3]).toBe('Cao Cao, Zhang Liao');
    TestBed.resetTestingModule();
    const vietnamese = await create('vi');
    expect(text(vietnamese.el.querySelector('table.top-generals tbody tr td'))).toBe('Tào Tháo');
    expect(historyRows(vietnamese.el)[0][3]).toBe('Tào Tháo, Trương Liêu');
  });

  it("shows a picture for each General in the History, with the cell's text unchanged", async () => {
    const { el } = await create();
    const cell = el.querySelectorAll('table.history tbody tr')[0].querySelectorAll('td')[3];
    expect(text(cell)).toBe('Cao Cao, Zhang Liao');
    expect([...cell.querySelectorAll('img')].map((i) => i.getAttribute('src'))).toEqual(['/images/cao-cao.jpg', '/images/zhang-liao.jpg']);
    expect(el.querySelectorAll('table.history tbody tr')[1].querySelectorAll('td')[3].querySelector('img')).toBeNull();
  });

  it('lists the games newest first with date, mode, result, Generals and players, and has no link', async () => {
    const { el } = await create();
    const rows = historyRows(el);
    expect(rows).toHaveLength(2);
    expect(rows[0].slice(1)).toEqual(['Kingdom Wars', 'Won', 'Cao Cao, Zhang Liao', 'Bo, Ann']);
    expect(rows[1].slice(1, 3)).toEqual(['Identity', 'Lost']);
    expect(rows[1][3]).toBe('');
    expect(el.querySelector('table.history a')).toBeNull();
  });

  it('shows the empty states, and no error, for a user with no games', async () => {
    api.profile.mockResolvedValue(stats({ totals: { games: 0, wins: 0, losses: 0, winRate: null, noOutcome: 0 }, byForce: [], topGenerals: [], byMode: [], allGenerals: [], streak: { current: 0, best: 0 } }));
    api.games.mockResolvedValue([]);
    const { el } = await create('en', 'u1', [user({ games: 0 })]);
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(el.querySelector('adm-stats-view .empty')).not.toBeNull();
    expect(text(el.querySelector('section.history-section .empty'))).toBe('No finished games yet');
  });

  it('shows a failed Stats request in the Stats section only, and the History still lists the games (Review Focus 5)', async () => {
    api.profile.mockRejectedValue(new ApiError('internal', 'Boom', 500));
    const { el } = await create();
    expect(el.querySelector('section.stats-section [role="alert"]')).not.toBeNull();
    expect(el.querySelector('section.history-section [role="alert"]')).toBeNull();
    expect(el.querySelector('adm-stats-view')).toBeNull();
    expect(historyRows(el)).toHaveLength(2);
  });

  it('shows a failed History request in the History section only, and the stats still show, also after the filter changes (Review Focus 5)', async () => {
    api.games.mockRejectedValue(new ApiError('internal', 'Boom', 500));
    const { el, settle } = await create();
    expect(el.querySelector('section.history-section [role="alert"]')).not.toBeNull();
    expect(el.querySelector('section.stats-section [role="alert"]')).toBeNull();
    expect(el.querySelector('adm-stats-view')).not.toBeNull();
    click(modeButton(el, 'Solo'));
    await settle();
    expect(el.querySelector('section.history-section [role="alert"]')).not.toBeNull();
    expect(el.querySelector('section.history-section .loading')).toBeNull();
  });

  it("never lets a slow answer for the previous user replace the current one when the id changes (Review Focus 4)", async () => {
    let releaseA!: (value: AdminProfile) => void;
    api.profile.mockImplementation((id: string) => (id === 'a' ? new Promise<AdminProfile>((resolve) => (releaseA = resolve)) : Promise.resolve(stats({ totals: { games: 9, wins: 9, losses: 0, winRate: 1, noOutcome: 0 } }))));
    const { el, settle, setId } = await create('en', 'a', [user({ id: 'a', displayName: 'Ann' }), user({ id: 'b', displayName: 'Bo' })]);
    await setId('b');
    releaseA(stats({ totals: { games: 1, wins: 0, losses: 1, winRate: 0, noOutcome: 0 } }));
    await settle();
    expect(text(el.querySelector('h2'))).toBe('Bo');
    expect(text(el.querySelector('.tile'))).toBe('Games9');
  });

  it('says "User not found" with a Back link, and calls neither profile nor games, for an id that is not in the directory (Review Focus 2)', async () => {
    const { el } = await create('en', 'not-in-the-list');
    expect(text(el.querySelector('.not-found'))).toBe('User not found');
    expect(el.querySelector('a.back')?.getAttribute('href')).toBe('/');
    expect(el.querySelector('adm-stats-view')).toBeNull();
    expect(api.profile).not.toHaveBeenCalled();
    expect(api.games).not.toHaveBeenCalled();
  });

  it('is in Vietnamese, in sentence case', async () => {
    const { el } = await create('vi');
    expect(text(el.querySelector('a.back'))).toBe('Quay lại danh sách người dùng');
    expect([...el.querySelectorAll('h3.section-title')].map(text)).toEqual(['Thống kê', 'Lịch sử']);
    expect([...el.querySelectorAll('.modes button')].map(text)).toEqual(['Tất cả ván', 'Một mình', 'Trực tuyến']);
    expect([...el.querySelectorAll('table.history thead th')].map(text)).toEqual(['Kết thúc', 'Chế độ', 'Kết quả', 'Các Tướng', 'Người chơi']);
  });
});
