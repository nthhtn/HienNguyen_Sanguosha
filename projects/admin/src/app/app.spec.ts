import { TestBed } from '@angular/core/testing';
import { AdminApi, ApiError } from './api';
import { App } from './app';

const text = (el: Element | null) => el!.textContent!.replace(/\s+/g, ' ').trim();

describe('App', () => {
  const api = { users: jest.fn(), signIn: jest.fn(), signOut: jest.fn() };

  async function create(locale: 'en' | 'vi' = 'en') {
    localStorage.setItem('admin.locale', locale);
    TestBed.configureTestingModule({ providers: [{ provide: AdminApi, useValue: api }] });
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
    expect(el.querySelector('.ready')).toBeNull();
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
    expect(el.querySelector('.ready adm-dashboard')).not.toBeNull();
    expect(button(el, 'Sign Out')).toBeDefined();
  });

  it('shows the dashboard after a sign-in, and goes back to the form on Sign Out', async () => {
    api.users.mockRejectedValueOnce(new ApiError('not_signed_in', 'x', 401));
    const { el, component, settle } = await create();
    await component.onSignedIn();
    await settle();
    expect(el.querySelector('.ready adm-dashboard')).not.toBeNull();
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
});
