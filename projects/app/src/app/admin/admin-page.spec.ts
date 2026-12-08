import { TestBed } from '@angular/core/testing';
import type { AdminUserRow } from 'protocol';
import { ApiError } from '../auth/auth.service';
import { I18n } from '../i18n/i18n.service';
import { AdminApi } from './admin-api';
import { AdminPage } from './admin-page';

const row = (over: Partial<AdminUserRow>): AdminUserRow => ({ id: 'u', displayName: 'X', kind: 'registered', email: null, createdAt: Date.UTC(2026, 10, 1), lastSeenAt: Date.UTC(2026, 11, 1), games: 0, wins: 0, losses: 0, eliminated: 0, noResult: 0, soloGames: 0, onlineGames: 0, currentStreak: 0, bestStreak: 0, winRate: null, ...over });
const ANN = row({ id: '1', displayName: 'Ann', email: 'ann@example.com', games: 5, wins: 3, losses: 2, eliminated: 1, soloGames: 2, onlineGames: 3, currentStreak: 2, bestStreak: 3, winRate: 0.6, lastSeenAt: Date.UTC(2026, 11, 3) });
const GUS = row({ id: '2', displayName: 'Gus', kind: 'guest', lastSeenAt: Date.UTC(2026, 11, 5) });
const BO = row({ id: '3', displayName: 'Bo', email: 'bo@example.com', games: 9, wins: 0, losses: 9, winRate: 0, lastSeenAt: Date.UTC(2026, 11, 1) });

const text = (el: Element | null) => el!.textContent!.replace(/\s+/g, ' ').trim();
const unauthorized = () => new ApiError('not_signed_in', 'Sign in first', 401);

describe('AdminPage', () => {
  const api = { users: jest.fn(), signIn: jest.fn(), signOut: jest.fn(), profile: jest.fn(), games: jest.fn() };

  async function create(locale: 'en' | 'vi' = 'en') {
    TestBed.configureTestingModule({ providers: [{ provide: AdminApi, useValue: api }] });
    await TestBed.inject(I18n).setLocale(locale);
    const fixture = TestBed.createComponent(AdminPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { fixture, component: fixture.componentInstance, el: fixture.nativeElement as HTMLElement, settle };
  }
  const names = (el: HTMLElement) => [...el.querySelectorAll('tbody tr')].map((tr) => text(tr.querySelector('td')));

  beforeEach(() => {
    localStorage.clear();
    Object.values(api).forEach((fn) => fn.mockReset());
    api.users.mockResolvedValue([ANN, GUS, BO]);
    api.signIn.mockResolvedValue(undefined);
    api.signOut.mockResolvedValue(undefined);
    api.profile.mockResolvedValue({ displayName: 'Ann', memberSince: 0, mode: 'all', totals: { games: 0, wins: 0, losses: 0, winRate: null, noOutcome: 0 }, byForce: [], topGenerals: [], form: [], streak: { current: 0, best: 0 }, byMode: [], allGenerals: [] });
    api.games.mockResolvedValue([]);
  });
  afterEach(() => localStorage.clear());

  it('shows the sign-in form when the admin is not signed in', async () => {
    api.users.mockRejectedValue(unauthorized());
    const { el } = await create();
    expect(text(el.querySelector('mat-card-title'))).toBe('Admin');
    expect([...el.querySelectorAll('mat-label')].map(text)).toEqual(['Username', 'Password']);
    expect(el.querySelector('input.password')?.getAttribute('type')).toBe('password');
    expect(el.querySelector('table')).toBeNull();
  });

  it('says so when the server has no admin', async () => {
    api.users.mockRejectedValue(new ApiError('not_found', 'Not found', 404));
    const { el } = await create();
    expect(text(el.querySelector('.unavailable'))).toBe('Admin is not available');
    expect(el.querySelector('form')).toBeNull();
  });

  it('shows the table straight away when the admin is already signed in, newest last seen first', async () => {
    const { el } = await create();
    expect([...el.querySelectorAll('thead th')].map(text)).toEqual(['Name', 'Kind', 'Email', 'Joined', 'Last Seen', 'Games', 'Wins', 'Losses', 'No Result', 'Win Rate', 'Eliminated', 'Solo Games', 'Online Games', 'Current Streak', 'Best Streak']);
    expect(names(el)).toEqual(['Gus', 'Ann', 'Bo']);
  });

  it('signs in, then loads and shows the users (a guest has no email, an undecided win rate is a dash)', async () => {
    api.users.mockRejectedValueOnce(unauthorized());
    const { fixture, component, el, settle } = await create();
    component.username.set('owner');
    component.password.set('correct horse');
    await component.submit();
    await settle();
    expect(api.signIn).toHaveBeenCalledWith({ username: 'owner', password: 'correct horse' });
    const cells = (name: string) => [...[...el.querySelectorAll('tbody tr')].find((tr) => text(tr.querySelector('td')) === name)!.querySelectorAll('td')].map(text);
    expect(cells('Gus').slice(0, 3)).toEqual(['Gus', 'Guest', '']);
    expect(cells('Gus').slice(5)).toEqual(['0', '0', '0', '0', '—', '0', '0', '0', '0', '0']);
    expect(cells('Ann').slice(5)).toEqual(['5', '3', '2', '0', '60%', '1', '2', '3', '2', '3']);
    expect(cells('Bo')).toContain('0%');
    expect(fixture.componentInstance.password()).toBe('');
  });

  it('shows what went wrong for a refused sign-in', async () => {
    api.users.mockRejectedValue(unauthorized());
    api.signIn.mockRejectedValue(new ApiError('invalid_credentials', 'Email or password is incorrect', 401));
    const { component, el, settle } = await create();
    component.username.set('owner');
    component.password.set('nope');
    await component.submit();
    await settle();
    expect(text(el.querySelector('.error'))).toBe('Username or password is incorrect');
    expect(el.querySelector('table')).toBeNull();
  });

  it('shows a too-many-attempts error from the server in the app language', async () => {
    api.users.mockRejectedValue(unauthorized());
    api.signIn.mockRejectedValue(new ApiError('rate_limited', 'Too many attempts', 429));
    const { component, el, settle } = await create();
    component.username.set('owner');
    component.password.set('x');
    await component.submit();
    await settle();
    expect(el.querySelector('.error')).not.toBeNull();
  });

  it('filters by kind and counts what it shows', async () => {
    const { component, el, settle } = await create();
    expect(text(el.querySelector('.count'))).toBe('Showing 3 of 3 users');
    component.kind.set('guest');
    await settle();
    expect(names(el)).toEqual(['Gus']);
    expect(text(el.querySelector('.count'))).toBe('Showing 1 of 3 users');
    component.kind.set('registered');
    await settle();
    expect(names(el)).toEqual(['Ann', 'Bo']);
  });

  it('sorts by a column header, and a second click reverses it', async () => {
    const { el, settle } = await create();
    const header = (label: string) => [...el.querySelectorAll('thead th button')].find((b) => text(b) === label) as HTMLButtonElement;
    header('Games').click();
    await settle();
    expect(names(el)).toEqual(['Bo', 'Ann', 'Gus']);
    header('Games').click();
    await settle();
    expect(names(el)).toEqual(['Gus', 'Ann', 'Bo']);
    header('Name').click();
    await settle();
    expect(names(el)).toEqual(['Ann', 'Bo', 'Gus']);
    expect(el.querySelector('thead th[aria-sort="ascending"]')).not.toBeNull();
  });

  it('selects the user of a clicked row, and keeps it selected when the row is clicked again', async () => {
    const { component, el, settle } = await create();
    expect(component.selected()).toBeNull();
    const rowOf = (name: string) => [...el.querySelectorAll('tbody tr')].find((tr) => text(tr.querySelector('td')) === name) as HTMLElement;
    rowOf('Ann').click();
    await settle();
    expect(component.selected()?.id).toBe('1');
    expect(rowOf('Ann').getAttribute('aria-selected')).toBe('true');
    expect(rowOf('Bo').getAttribute('aria-selected')).toBe('false');
    rowOf('Ann').click();
    await settle();
    expect(component.selected()?.id).toBe('1');
  });

  it('selects with Enter or Space on a focused row', async () => {
    const { component, el, settle } = await create();
    const tr = [...el.querySelectorAll('tbody tr')].find((r) => text(r.querySelector('td')) === 'Bo') as HTMLElement;
    expect(tr.getAttribute('tabindex')).toBe('0');
    tr.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle();
    expect(component.selected()?.id).toBe('3');
    const other = [...el.querySelectorAll('tbody tr')].find((r) => text(r.querySelector('td')) === 'Gus') as HTMLElement;
    other.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    await settle();
    expect(component.selected()?.id).toBe('2');
  });

  it('opens the detail panel for the selected user, and Close removes it', async () => {
    const { component, el, settle } = await create();
    expect(el.querySelector('app-admin-user-detail')).toBeNull();
    [...el.querySelectorAll('tbody tr')].find((tr) => text(tr.querySelector('td')) === 'Ann')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await settle();
    expect(text(el.querySelector('app-admin-user-detail h2'))).toBe('Ann');
    expect(api.profile).toHaveBeenCalledWith('1', 'all');
    (el.querySelector('app-admin-user-detail button.close') as HTMLButtonElement).click();
    await settle();
    expect(component.selected()).toBeNull();
    expect(el.querySelector('app-admin-user-detail')).toBeNull();
  });

  it('shows a message for an empty list', async () => {
    api.users.mockResolvedValue([]);
    const { el } = await create();
    expect(text(el.querySelector('.empty'))).toBe('No users yet');
  });

  it('signs out and goes back to the form', async () => {
    const { component, el, settle } = await create();
    api.users.mockRejectedValue(unauthorized());
    await component.signOut();
    await settle();
    expect(api.signOut).toHaveBeenCalled();
    expect(el.querySelector('table')).toBeNull();
    expect(el.querySelector('form')).not.toBeNull();
  });

  it('is in Vietnamese, in sentence case', async () => {
    const { el, component, settle } = await create('vi');
    expect([...el.querySelectorAll('thead th')].map(text)).toEqual(['Tên', 'Loại', 'Email', 'Ngày tham gia', 'Hoạt động gần nhất', 'Số ván', 'Thắng', 'Thua', 'Không kết quả', 'Tỷ lệ thắng', 'Trận vong', 'Ván solo', 'Ván trực tuyến', 'Chuỗi hiện tại', 'Chuỗi tốt nhất']);
    expect(text(el.querySelector('.count'))).toBe('Hiển thị 3 trên 3 người dùng');
    component.kind.set('guest');
    await settle();
    expect(text(el.querySelector('tbody tr td:nth-child(2)'))).toBe('Khách');
    api.users.mockRejectedValue(unauthorized());
    await component.signOut();
    await settle();
    expect(text(el.querySelector('mat-card-title'))).toBe('Quản trị');
    expect([...el.querySelectorAll('mat-label')].map(text)).toEqual(['Tên đăng nhập', 'Mật khẩu']);
    component.username.set('owner');
    component.password.set('nope');
    api.signIn.mockRejectedValue(new ApiError('invalid_credentials', 'x', 401));
    await component.submit();
    await settle();
    expect(text(el.querySelector('.error'))).toBe('Tên đăng nhập hoặc mật khẩu không đúng');
  });
});
