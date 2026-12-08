import { TestBed } from '@angular/core/testing';
import type { AdminGameRow, AdminProfile, AdminUserRow } from 'protocol';
import { AdminApi, ApiError } from './api';
import { Detail } from './detail';

const text = (el: Element | null | undefined) => el!.textContent!.replace(/\s+/g, ' ').trim();
const NAMES = { 'cao-cao': { en: 'Cao Cao', vi: 'Tào Tháo' }, 'zhang-liao': { en: 'Zhang Liao', vi: 'Trương Liêu' } };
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

describe('Detail', () => {
  const api = { profile: jest.fn(), games: jest.fn() };

  async function create(locale: 'en' | 'vi' = 'en', row: AdminUserRow = user()) {
    localStorage.setItem('admin.locale', locale);
    TestBed.configureTestingModule({ providers: [{ provide: AdminApi, useValue: api }] });
    const fixture = TestBed.createComponent(Detail);
    fixture.componentRef.setInput('user', row);
    fixture.componentRef.setInput('names', NAMES);
    const closed = jest.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fixture.detectChanges();
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();
    const setUser = async (next: AdminUserRow) => {
      fixture.componentRef.setInput('user', next);
      await settle();
    };
    return { el: fixture.nativeElement as HTMLElement, closed, settle, setUser };
  }
  const click = (el: Element | null | undefined) => (el as HTMLElement).click();
  const tab = (el: HTMLElement, name: string) => [...el.querySelectorAll('[role="tab"]')].find((b) => text(b) === name);
  const modeButton = (el: HTMLElement, label: string) => [...el.querySelectorAll('.modes button')].find((b) => text(b) === label);

  beforeEach(() => {
    api.profile.mockReset().mockResolvedValue(stats());
    api.games.mockReset().mockResolvedValue([game('g2'), game('g1', { outcome: 'loss', finishedAt: Date.UTC(2026, 11, 2), mainGeneralId: null, deputyGeneralId: null, deck: 'identity' })]);
  });
  afterEach(() => localStorage.clear());

  it("shows the user's name, kind and email, and closes on the Close button and on Escape", async () => {
    const { el, closed } = await create();
    expect(text(el.querySelector('h2'))).toBe('Ann');
    expect(text(el.querySelector('.meta'))).toBe('Registered ann@example.com');
    click(el.querySelector('button.close'));
    el.querySelector('aside')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(closed).toHaveBeenCalledTimes(2);
  });

  it('shows a guest without an email', async () => {
    const { el } = await create('en', user({ kind: 'guest', email: null, displayName: 'Gus' }));
    expect(text(el.querySelector('.meta'))).toBe('Guest');
  });

  it('Stats tab shows the stats view, and the All, Solo and Online filter fetches with the mode', async () => {
    const { el, settle } = await create();
    expect(api.profile).toHaveBeenCalledWith('u1', 'all');
    expect(el.querySelector('adm-stats-view')).not.toBeNull();
    expect([...el.querySelectorAll('.modes button')].map(text)).toEqual(['All Games', 'Solo', 'Online']);
    click(modeButton(el, 'Solo'));
    await settle();
    expect(api.profile).toHaveBeenLastCalledWith('u1', 'solo');
    expect(modeButton(el, 'Solo')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('passes the General names to the stats view', async () => {
    const { el } = await create('vi');
    expect(text(el.querySelector('table.top-generals tbody tr td'))).toBe('Tào Tháo');
  });

  it('History tab lists games newest first with date, mode, result, the Generals and the players, and has no link', async () => {
    const { el, settle } = await create();
    click(tab(el, 'History'));
    await settle();
    const rows = [...el.querySelectorAll('table.history tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map(text));
    expect(rows).toHaveLength(2);
    expect(rows[0].slice(1)).toEqual(['Kingdom Wars', 'Won', 'Cao Cao, Zhang Liao', 'Bo, Ann']);
    expect(rows[1].slice(1, 3)).toEqual(['Identity', 'Lost']);
    expect(rows[1][3]).toBe('');
    expect(el.querySelector('table.history a')).toBeNull();
  });

  it('shows the empty states, and no error, for a user with no games (Review Focus 2)', async () => {
    api.profile.mockResolvedValue(stats({ totals: { games: 0, wins: 0, losses: 0, winRate: null, noOutcome: 0 }, byForce: [], topGenerals: [], byMode: [], allGenerals: [], streak: { current: 0, best: 0 } }));
    api.games.mockResolvedValue([]);
    const { el, settle } = await create('en', user({ games: 0 }));
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(el.querySelector('adm-stats-view .empty')).not.toBeNull();
    click(tab(el, 'History'));
    await settle();
    expect(text(el.querySelector('.empty'))).toBe('No finished games yet');
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });

  it("shows the server's error when the Stats request fails, only on the Stats tab", async () => {
    api.profile.mockRejectedValue(new ApiError('internal', 'Boom', 500));
    const { el, settle } = await create();
    expect(el.querySelector('[role="alert"]')).not.toBeNull();
    expect(el.querySelector('adm-stats-view')).toBeNull();
    click(tab(el, 'History'));
    await settle();
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(el.querySelectorAll('table.history tbody tr')).toHaveLength(2);
  });

  it('keeps a failed History request on the History tab, even after the filter changes', async () => {
    api.games.mockRejectedValue(new ApiError('internal', 'Boom', 500));
    const { el, settle } = await create();
    expect(el.querySelector('[role="alert"]')).toBeNull();
    click(modeButton(el, 'Solo'));
    await settle();
    expect(el.querySelector('[role="alert"]')).toBeNull();
    click(tab(el, 'History'));
    await settle();
    expect(el.querySelector('[role="alert"]')).not.toBeNull();
    expect(el.querySelector('.loading')).toBeNull();
  });

  it("never lets a slow answer for the previous user replace the selected user's data (Review Focus 4)", async () => {
    let releaseA!: (value: AdminProfile) => void;
    api.profile.mockImplementation((id: string) => (id === 'a' ? new Promise<AdminProfile>((resolve) => (releaseA = resolve)) : Promise.resolve(stats({ totals: { games: 9, wins: 9, losses: 0, winRate: 1, noOutcome: 0 } }))));
    const { el, settle, setUser } = await create('en', user({ id: 'a', displayName: 'Ann' }));
    await setUser(user({ id: 'b', displayName: 'Bo' }));
    releaseA(stats({ totals: { games: 1, wins: 0, losses: 1, winRate: 0, noOutcome: 0 } }));
    await settle();
    expect(text(el.querySelector('h2'))).toBe('Bo');
    expect(text(el.querySelector('.tile'))).toBe('Games9');
  });

  it('is in Vietnamese, in sentence case', async () => {
    const { el, settle } = await create('vi');
    expect([...el.querySelectorAll('[role="tab"]')].map(text)).toEqual(['Thống kê', 'Lịch sử']);
    expect(text(el.querySelector('button.close'))).toBe('Đóng');
    expect([...el.querySelectorAll('.modes button')].map(text)).toEqual(['Tất cả ván', 'Một mình', 'Trực tuyến']);
    click(tab(el, 'Lịch sử'));
    await settle();
    expect([...el.querySelectorAll('table.history thead th')].map(text)).toEqual(['Kết thúc', 'Chế độ', 'Kết quả', 'Các Tướng', 'Người chơi']);
  });
});
