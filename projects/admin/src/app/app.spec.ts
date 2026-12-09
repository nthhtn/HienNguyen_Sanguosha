import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import type { AdminUserRow } from 'protocol';
import { AdminApi, ApiError } from './api';
import { App } from './app';
import { Directory } from './directory';
import { routes } from './routes';
import { Session } from './session';

const text = (el: Element | null) => el!.textContent!.replace(/\s+/g, ' ').trim();
const user = (id: string, displayName: string): AdminUserRow => ({ id, displayName, kind: 'registered', email: null, createdAt: 0, lastSeenAt: 0, games: 0, wins: 0, losses: 0, eliminated: 0, noResult: 0, soloGames: 0, onlineGames: 0, currentStreak: 0, bestStreak: 0, winRate: null });

describe('App', () => {
  const api = { users: jest.fn(), signIn: jest.fn(), signOut: jest.fn(), generalNames: jest.fn(), profile: jest.fn(), games: jest.fn(), generals: jest.fn(), modes: jest.fn() };

  async function create(locale: 'en' | 'vi' = 'en', url = '/') {
    localStorage.setItem('admin.locale', locale);
    TestBed.configureTestingModule({ providers: [provideRouter(routes, withComponentInputBinding()), { provide: AdminApi, useValue: api }] });
    await TestBed.inject(Router).navigateByUrl(url);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await settle();
    return { fixture, component: fixture.componentInstance, el: fixture.nativeElement as HTMLElement, settle };
  }
  const button = (el: HTMLElement, label: string) => [...el.querySelectorAll('header button')].find((b) => text(b) === label) as HTMLButtonElement | undefined;

  beforeEach(() => {
    api.users.mockReset().mockResolvedValue([]);
    api.signIn.mockReset().mockResolvedValue(undefined);
    api.signOut.mockReset().mockResolvedValue(undefined);
    api.generalNames.mockReset().mockResolvedValue({});
    api.profile.mockReset().mockResolvedValue({ displayName: 'Ann', memberSince: 0, mode: 'all', totals: { games: 0, wins: 0, losses: 0, winRate: null, noOutcome: 0 }, byForce: [], topGenerals: [], form: [], streak: { current: 0, best: 0 }, byMode: [], allGenerals: [] });
    api.games.mockReset().mockResolvedValue([]);
    api.generals.mockReset().mockResolvedValue([]);
    api.modes.mockReset().mockResolvedValue([]);
  });
  afterEach(() => localStorage.clear());

  it('renders the title bar with the name Admin, and no Sign Out while signed out', async () => {
    api.users.mockRejectedValue(new ApiError('not_signed_in', 'x', 401));
    const { el } = await create();
    expect(text(el.querySelector('header h1'))).toBe('Admin');
    expect(button(el, 'Sign Out')).toBeUndefined();
  });

  it('shows the sign-in form when the first users call answers 401', async () => {
    api.users.mockRejectedValue(new ApiError('not_signed_in', 'x', 401));
    const { el } = await create();
    expect(el.querySelector('adm-sign-in')).not.toBeNull();
    expect(el.querySelector('adm-dashboard')).toBeNull();
  });

  it('says "Admin is not available" when the first users call answers 404', async () => {
    api.users.mockRejectedValue(new ApiError('not_found', 'x', 404));
    const { el } = await create();
    expect(text(el.querySelector('.unavailable'))).toBe('Admin is not available');
    expect(el.querySelector('adm-sign-in')).toBeNull();
  });

  it('shows the form with the error when the first call fails for another reason (the server is down)', async () => {
    api.users.mockRejectedValue(new ApiError('network', 'x', 0));
    const { el } = await create();
    expect(el.querySelector('adm-sign-in')).not.toBeNull();
    expect(text(el.querySelector('.load-error'))).toBe("Can't reach the server. Check your connection and try again");
  });

  it('shows the dashboard slot, and Sign Out, when the users call answers', async () => {
    const { el } = await create();
    expect(el.querySelector('main adm-dashboard')).not.toBeNull();
    expect(el.querySelector('adm-user-page')).toBeNull();
    expect(button(el, 'Sign Out')).toBeDefined();
  });

  it('shows the dashboard after a sign-in, and goes back to the form on Sign Out', async () => {
    api.users.mockRejectedValueOnce(new ApiError('not_signed_in', 'x', 401));
    const { el, component, settle } = await create();
    await component.onSignedIn();
    await settle();
    expect(el.querySelector('main adm-dashboard')).not.toBeNull();
    api.users.mockRejectedValue(new ApiError('not_signed_in', 'x', 401));
    button(el, 'Sign Out')!.click();
    await settle();
    expect(api.signOut).toHaveBeenCalled();
    expect(el.querySelector('adm-sign-in')).not.toBeNull();
    expect(button(el, 'Sign Out')).toBeUndefined();
  });

  it('goes back to the form even when the sign-out call fails', async () => {
    const { el, settle } = await create();
    api.signOut.mockRejectedValue(new ApiError('network', 'x', 0));
    button(el, 'Sign Out')!.click();
    await settle();
    expect(el.querySelector('adm-sign-in')).not.toBeNull();
  });

  it('switches the language with the switch, in the title bar, and remembers it', async () => {
    const { el, settle } = await create('vi');
    expect(text(el.querySelector('header h1'))).toBe('Quản trị');
    button(el, 'English')!.click();
    await settle();
    expect(text(el.querySelector('header h1'))).toBe('Admin');
    expect(button(el, 'English')!.getAttribute('aria-pressed')).toBe('true');
    expect(button(el, 'Tiếng Việt')!.getAttribute('aria-pressed')).toBe('false');
    expect(localStorage.getItem('admin.locale')).toBe('en');
  });

  it('has one main landmark around every screen: the form, the unavailable text and the load error too', async () => {
    api.users.mockRejectedValue(new ApiError('not_signed_in', 'x', 401));
    const form = await create();
    expect(form.el.querySelectorAll('main')).toHaveLength(1);
    expect(form.el.querySelector('main adm-sign-in')).not.toBeNull();
    TestBed.resetTestingModule();
    api.users.mockRejectedValue(new ApiError('not_found', 'x', 404));
    const off = await create();
    expect(off.el.querySelector('main .unavailable')).not.toBeNull();
    TestBed.resetTestingModule();
    api.users.mockRejectedValue(new ApiError('network', 'x', 0));
    const down = await create();
    expect(down.el.querySelector('main .load-error')).not.toBeNull();
    TestBed.resetTestingModule();
    api.users.mockResolvedValue([]);
    const ready = await create();
    expect(ready.el.querySelectorAll('main')).toHaveLength(1);
  });

  it('puts the users and the General names into the directory, loading the names once', async () => {
    api.users.mockResolvedValue([user('u1', 'Ann')]);
    api.generalNames.mockResolvedValue({ 'cao-cao': { en: 'Cao Cao', vi: 'Tào Tháo', image: '/images/cao-cao.jpg' } });
    await create();
    expect(TestBed.inject(Directory).users().map((u) => u.id)).toEqual(['u1']);
    expect(TestBed.inject(Directory).names()['cao-cao']?.en).toBe('Cao Cao');
    expect(api.generalNames).toHaveBeenCalledTimes(1);
  });

  it('is ready even when the General names fail to load', async () => {
    api.users.mockResolvedValue([user('u1', 'Ann')]);
    api.generalNames.mockRejectedValue(new Error('down'));
    const { el } = await create();
    expect(el.querySelector('main adm-dashboard')).not.toBeNull();
  });

  it("shows the sign-in form for a signed-out visit to a user's URL, and after signing in that user's page, not the list (Review Focus 1)", async () => {
    api.users.mockRejectedValueOnce(new ApiError('not_signed_in', 'x', 401));
    const { el, component, settle } = await create('en', '/users/u1');
    expect(el.querySelector('adm-sign-in')).not.toBeNull();
    expect(el.querySelector('adm-user-page')).toBeNull();
    api.users.mockResolvedValue([user('u1', 'Ann')]);
    await component.onSignedIn();
    await settle();
    expect(text(el.querySelector('adm-user-page h2'))).toBe('Ann');
    expect(el.querySelector('adm-dashboard')).toBeNull();
  });

  it('shows the user page straight away for a signed-in visit to its URL, and a made-up id as User not found', async () => {
    api.users.mockResolvedValue([user('u1', 'Ann')]);
    const found = await create('en', '/users/u1');
    expect(text(found.el.querySelector('adm-user-page h2'))).toBe('Ann');
    TestBed.resetTestingModule();
    api.users.mockResolvedValue([user('u1', 'Ann')]);
    const missing = await create('en', '/users/nobody');
    expect(text(missing.el.querySelector('adm-user-page .not-found'))).toBe('User not found');
  });

  it("returns from a user's page to the list from memory, without asking for the users again (Review Focus 3)", async () => {
    api.users.mockResolvedValue([user('u1', 'Ann'), user('u2', 'Bo')]);
    const { el, settle } = await create('en', '/users/u1');
    (el.querySelector('adm-user-page a.back') as HTMLElement).click();
    await settle();
    expect(TestBed.inject(Router).url).toBe('/');
    expect(el.querySelectorAll('adm-dashboard tbody tr')).toHaveLength(2);
    expect(api.users).toHaveBeenCalledTimes(1);
  });

  it('sends an unknown path to the list', async () => {
    api.users.mockResolvedValue([]);
    const { el } = await create('en', '/no/such/page');
    expect(TestBed.inject(Router).url).toBe('/');
    expect(el.querySelector('main adm-dashboard')).not.toBeNull();
  });

  it('empties the directory on Sign Out', async () => {
    api.users.mockResolvedValue([user('u1', 'Ann')]);
    const { el, settle } = await create();
    expect(TestBed.inject(Directory).users()).toHaveLength(1);
    api.users.mockRejectedValue(new ApiError('not_signed_in', 'x', 401));
    button(el, 'Sign Out')!.click();
    await settle();
    expect(TestBed.inject(Directory).users()).toEqual([]);
    expect(TestBed.inject(Directory).names()).toEqual({});
  });

  describe('navigation', () => {
    const links = (el: HTMLElement) => [...el.querySelectorAll('header nav a')];
    const current = (el: HTMLElement) => links(el).filter((a) => a.getAttribute('aria-current') === 'page').map(text);

    it('shows Users, Generals and Modes in the title bar only when signed in', async () => {
      const ready = await create();
      expect(links(ready.el).map(text)).toEqual(['Users', 'Generals', 'Modes']);
      expect(links(ready.el).map((a) => a.getAttribute('href'))).toEqual(['/', '/generals', '/modes']);
      expect(ready.el.querySelector('header nav')?.getAttribute('aria-label')).toBe('Sections');
      TestBed.resetTestingModule();
      api.users.mockRejectedValue(new ApiError('not_signed_in', 'x', 401));
      const out = await create();
      expect(links(out.el)).toHaveLength(0);
    });

    it('marks the current page, and Users also on a user page', async () => {
      api.users.mockResolvedValue([user('u1', 'Ann')]);
      const { el, settle } = await create();
      expect(current(el)).toEqual(['Users']);
      await TestBed.inject(Router).navigateByUrl('/generals');
      await settle();
      expect(current(el)).toEqual(['Generals']);
      await TestBed.inject(Router).navigateByUrl('/modes');
      await settle();
      expect(current(el)).toEqual(['Modes']);
      await TestBed.inject(Router).navigateByUrl('/users/u1');
      await settle();
      expect(current(el)).toEqual(['Users']);
    });

    it('shows the Generals page and the Modes page, and the nav moves between them', async () => {
      const { el, settle } = await create('en', '/generals');
      expect(el.querySelector('adm-generals-page')).not.toBeNull();
      (links(el)[2] as HTMLElement).click();
      await settle();
      expect(el.querySelector('adm-modes-page')).not.toBeNull();
      expect(el.querySelector('adm-generals-page')).toBeNull();
    });

    it.each(['/generals', '/modes'])('shows the sign-in form for a signed-out visit to %s, then the page (Review Focus 6)', async (url) => {
      api.users.mockRejectedValueOnce(new ApiError('not_signed_in', 'x', 401));
      const { el, component, settle } = await create('en', url);
      expect(el.querySelector('adm-sign-in')).not.toBeNull();
      expect(el.querySelector('adm-generals-page, adm-modes-page')).toBeNull();
      api.users.mockResolvedValue([]);
      await component.onSignedIn();
      await settle();
      expect(el.querySelector(url === '/generals' ? 'adm-generals-page' : 'adm-modes-page')).not.toBeNull();
    });
  });

  describe('an expired session', () => {
    it('goes back to the sign-in form, empties the directory and keeps the URL, then shows the same page after signing in again', async () => {
      api.users.mockResolvedValue([user('u1', 'Ann')]);
      const { el, component, settle } = await create('en', '/users/u1');
      expect(text(el.querySelector('adm-user-page h2'))).toBe('Ann');
      TestBed.inject(Session).expire();
      await settle();
      expect(el.querySelector('adm-sign-in')).not.toBeNull();
      expect(el.querySelector('adm-user-page')).toBeNull();
      expect(TestBed.inject(Directory).users()).toEqual([]);
      expect(button(el, 'Sign Out')).toBeUndefined();
      expect(TestBed.inject(Router).url).toBe('/users/u1');
      await component.onSignedIn();
      await settle();
      expect(text(el.querySelector('adm-user-page h2'))).toBe('Ann');
    });

    it('does nothing when the session expires while the form is already showing', async () => {
      api.users.mockRejectedValue(new ApiError('not_signed_in', 'x', 401));
      const { el, settle } = await create();
      TestBed.inject(Session).expire();
      await settle();
      expect(el.querySelector('adm-sign-in')).not.toBeNull();
      expect(el.querySelector('.load-error')).toBeNull();
    });
  });
});
