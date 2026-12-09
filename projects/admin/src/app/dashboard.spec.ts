import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { AdminUserRow } from 'protocol';
import { Dashboard } from './dashboard';
import { Directory } from './directory';

const row = (over: Partial<AdminUserRow>): AdminUserRow => ({ id: 'u', displayName: 'X', kind: 'registered', email: null, createdAt: Date.UTC(2026, 10, 1), lastSeenAt: Date.UTC(2026, 11, 1), games: 0, wins: 0, losses: 0, eliminated: 0, noResult: 0, soloGames: 0, onlineGames: 0, currentStreak: 0, bestStreak: 0, winRate: null, ...over });
const ANN = row({ id: '1', displayName: 'Ann', email: 'ann@example.com', games: 5, wins: 3, losses: 2, eliminated: 1, soloGames: 2, onlineGames: 3, currentStreak: 2, bestStreak: 3, winRate: 0.6, lastSeenAt: Date.UTC(2026, 11, 3) });
const GUS = row({ id: '2', displayName: 'Gus', kind: 'guest', lastSeenAt: Date.UTC(2026, 11, 5) });
const BO = row({ id: '3', displayName: 'Bo', email: 'bo@example.com', games: 9, wins: 0, losses: 9, winRate: 0, lastSeenAt: Date.UTC(2026, 11, 1) });

const text = (el: Element | null | undefined) => el!.textContent!.replace(/\s+/g, ' ').trim();

describe('Dashboard', () => {
  async function create(users: AdminUserRow[] = [ANN, GUS, BO], locale: 'en' | 'vi' = 'en') {
    localStorage.setItem('admin.locale', locale);
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'users/:id', children: [] }])] });
    TestBed.inject(Directory).users.set(users);
    const fixture = TestBed.createComponent(Dashboard);
    fixture.detectChanges();
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();
    return { fixture, component: fixture.componentInstance, el: fixture.nativeElement as HTMLElement, settle };
  }
  const names = (el: HTMLElement) => [...el.querySelectorAll('tbody tr')].map((tr) => text(tr.querySelector('td')));
  const rowOf = (el: HTMLElement, name: string) => [...el.querySelectorAll('tbody tr')].find((tr) => text(tr.querySelector('td')) === name) as HTMLElement;
  const cells = (el: HTMLElement, name: string) => [...rowOf(el, name).querySelectorAll('td')].map(text);
  const header = (el: HTMLElement, label: string) => [...el.querySelectorAll('thead th button')].find((b) => text(b) === label) as HTMLButtonElement;

  afterEach(() => localStorage.clear());

  it('shows the fifteen headers in order, newest last seen first by default', async () => {
    const { el } = await create();
    expect([...el.querySelectorAll('thead th')].map(text)).toEqual(['Name', 'Kind', 'Email', 'Joined', 'Last Seen', 'Games', 'Wins', 'Losses', 'No Result', 'Win Rate', 'Eliminated', 'Solo Games', 'Online Games', 'Current Streak', 'Best Streak']);
    expect(names(el)).toEqual(['Gus', 'Ann', 'Bo']);
    expect(el.querySelector('thead th[aria-sort="descending"]')).not.toBeNull();
  });

  it('shows the numbers, a blank email for a guest and a dash for an undecided win rate', async () => {
    const { el } = await create();
    expect(cells(el, 'Gus').slice(0, 3)).toEqual(['Gus', 'Guest', '']);
    expect(cells(el, 'Gus').slice(5)).toEqual(['0', '0', '0', '0', '—', '0', '0', '0', '0', '0']);
    expect(cells(el, 'Ann').slice(0, 3)).toEqual(['Ann', 'Registered', 'ann@example.com']);
    expect(cells(el, 'Ann').slice(5)).toEqual(['5', '3', '2', '0', '60%', '1', '2', '3', '2', '3']);
    expect(cells(el, 'Bo')[9]).toBe('0%');
  });

  it('filters by kind and counts what it shows', async () => {
    const { component, el, settle } = await create();
    expect(text(el.querySelector('.count'))).toBe('Showing 3 of 3 users');
    const filter = (label: string) => [...el.querySelectorAll('.filter button')].find((b) => text(b) === label) as HTMLButtonElement;
    expect(el.querySelector('.filter')?.getAttribute('aria-label')).toBe('Kind');
    filter('Guest').click();
    await settle();
    expect(names(el)).toEqual(['Gus']);
    expect(text(el.querySelector('.count'))).toBe('Showing 1 of 3 users');
    expect(filter('Guest').getAttribute('aria-pressed')).toBe('true');
    filter('Registered').click();
    await settle();
    expect(names(el)).toEqual(['Ann', 'Bo']);
    expect(component.kind()).toBe('registered');
  });

  it('sorts by a header, a second click reverses it, and a number sorts descending first', async () => {
    const { el, settle } = await create();
    header(el, 'Games').click();
    await settle();
    expect(names(el)).toEqual(['Bo', 'Ann', 'Gus']);
    header(el, 'Games').click();
    await settle();
    expect(names(el)).toEqual(['Gus', 'Ann', 'Bo']);
    header(el, 'Name').click();
    await settle();
    expect(names(el)).toEqual(['Ann', 'Bo', 'Gus']);
    expect(el.querySelector('thead th[aria-sort="ascending"]')).not.toBeNull();
  });

  it('shows a message for an empty list', async () => {
    const { el } = await create([]);
    expect(text(el.querySelector('.empty'))).toBe('No users yet');
    expect(el.querySelector('table')).toBeNull();
  });

  it("opens that user's page when a row is clicked", async () => {
    const { el, settle } = await create();
    rowOf(el, 'Ann').click();
    await settle();
    expect(TestBed.inject(Router).url).toBe('/users/1');
  });

  it('opens the page with Enter or Space on a focused row', async () => {
    const { el, settle } = await create();
    expect(rowOf(el, 'Bo').getAttribute('tabindex')).toBe('0');
    rowOf(el, 'Bo').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle();
    expect(TestBed.inject(Router).url).toBe('/users/3');
    rowOf(el, 'Gus').dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    await settle();
    expect(TestBed.inject(Router).url).toBe('/users/2');
  });

  it('has the name as a link to the user page, which can open in a new browser tab', async () => {
    const { el } = await create();
    const link = rowOf(el, 'Ann').querySelector('a.name-link');
    expect(text(link)).toBe('Ann');
    expect(link?.getAttribute('href')).toBe('/users/1');
  });

  it('opens the page once when the name link is clicked, not twice through the row as well', async () => {
    const { el, settle } = await create();
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate');
    (rowOf(el, 'Ann').querySelector('a.name-link') as HTMLElement).click();
    await settle();
    expect(navigate).not.toHaveBeenCalled();
    expect(TestBed.inject(Router).url).toBe('/users/1');
  });

  it('is in Vietnamese, in sentence case', async () => {
    const { el, component, settle } = await create([ANN, GUS, BO], 'vi');
    expect([...el.querySelectorAll('thead th')].map(text)).toEqual(['Tên', 'Loại', 'Email', 'Ngày tham gia', 'Hoạt động gần nhất', 'Số ván', 'Thắng', 'Thua', 'Không kết quả', 'Tỷ lệ thắng', 'Trận vong', 'Ván solo', 'Ván trực tuyến', 'Chuỗi hiện tại', 'Chuỗi tốt nhất']);
    expect(text(el.querySelector('.count'))).toBe('Hiển thị 3 trên 3 người dùng');
    component.kind.set('guest');
    await settle();
    expect(text(el.querySelector('tbody tr td:nth-child(2)'))).toBe('Khách');
  });

  describe('pages of 20', () => {
    const many = Array.from({ length: 45 }, (_, i) => row({ id: `id-${i + 1}`, displayName: `User ${String(i + 1).padStart(2, '0')}`, lastSeenAt: Date.UTC(2026, 11, 1) - i * 60_000, games: i }));
    const pager = (el: HTMLElement) => el.querySelector('.pager') as HTMLElement;
    const pageButton = (el: HTMLElement, label: string) => [...el.querySelectorAll('.pager button')].find((b) => text(b) === label) as HTMLButtonElement;

    it('shows the first 20, newest last seen first, with the range', async () => {
      const { el } = await create(many);
      expect(names(el)).toHaveLength(20);
      expect(names(el)[0]).toBe('User 01');
      expect(names(el)[19]).toBe('User 20');
      expect(text(pager(el).querySelector('.range'))).toBe('1–20 of 45');
    });

    it('moves with Next and Previous, and the last page has what is left', async () => {
      const { el, settle } = await create(many);
      pageButton(el, 'Next').click();
      await settle();
      expect(names(el)[0]).toBe('User 21');
      expect(text(pager(el).querySelector('.range'))).toBe('21–40 of 45');
      pageButton(el, 'Next').click();
      await settle();
      expect(names(el)).toHaveLength(5);
      expect(text(pager(el).querySelector('.range'))).toBe('41–45 of 45');
      expect(pageButton(el, 'Next').disabled).toBe(true);
      pageButton(el, 'Previous').click();
      await settle();
      expect(names(el)[0]).toBe('User 21');
    });

    it('disables Previous on the first page, and jumps with the page numbers', async () => {
      const { el, settle } = await create(many);
      expect(pageButton(el, 'Previous').disabled).toBe(true);
      expect([...el.querySelectorAll('.pager .pages button')].map(text)).toEqual(['1', '2', '3']);
      pageButton(el, '3').click();
      await settle();
      expect(names(el)[0]).toBe('User 41');
      expect(pageButton(el, '3').getAttribute('aria-current')).toBe('page');
      expect(pageButton(el, '1').getAttribute('aria-current')).toBeNull();
    });

    it('goes back to page 1 when the filter or the sort changes', async () => {
      const { el, settle } = await create(many);
      pageButton(el, '3').click();
      await settle();
      header(el, 'Games').click();
      await settle();
      expect(text(pager(el).querySelector('.range'))).toBe('1–20 of 45');
      expect(names(el)[0]).toBe('User 45');
      pageButton(el, '2').click();
      await settle();
      ([...el.querySelectorAll('.filter button')].find((b) => text(b) === 'Guest') as HTMLButtonElement).click();
      await settle();
      expect(names(el)).toEqual([]);
      expect(text(pager(el).querySelector('.range'))).toBe('0 of 0');
    });

    it('has no buttons, only the range, when everything fits on one page', async () => {
      const { el } = await create();
      expect(text(pager(el).querySelector('.range'))).toBe('1–3 of 3');
      expect(pager(el).querySelector('button')).toBeNull();
    });

    it('is in Vietnamese', async () => {
      const { el } = await create(many, 'vi');
      expect(text(pager(el).querySelector('.range'))).toBe('1–20 trên 45');
      expect(pageButton(el, 'Trước')).toBeDefined();
      expect(pageButton(el, 'Sau')).toBeDefined();
      expect(pager(el).getAttribute('aria-label')).toBe('Các trang');
    });
  });
});
