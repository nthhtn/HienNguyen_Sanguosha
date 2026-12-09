import { TestBed } from '@angular/core/testing';
import { AdminApi, ApiError } from './api';
import { SignIn } from './sign-in';

const text = (el: Element | null) => el!.textContent!.replace(/\s+/g, ' ').trim();

describe('SignIn', () => {
  const api = { signIn: jest.fn() };

  async function create(locale: 'en' | 'vi' = 'en') {
    localStorage.setItem('admin.locale', locale);
    TestBed.configureTestingModule({ providers: [{ provide: AdminApi, useValue: api }] });
    const fixture = TestBed.createComponent(SignIn);
    const signedIn = jest.fn();
    fixture.componentInstance.signedIn.subscribe(signedIn);
    fixture.detectChanges();
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { fixture, component: fixture.componentInstance, el: fixture.nativeElement as HTMLElement, signedIn, settle };
  }

  beforeEach(() => api.signIn.mockReset().mockResolvedValue(undefined));
  afterEach(() => localStorage.clear());

  it('has the title, the two fields and the button', async () => {
    const { el } = await create();
    expect(text(el.querySelector('h2'))).toBe('Admin');
    expect([...el.querySelectorAll('label')].map(text)).toEqual(['Username', 'Password']);
    expect(el.querySelector('input.password')?.getAttribute('type')).toBe('password');
    expect(text(el.querySelector('button.submit'))).toBe('Sign In');
  });

  it('keeps the button disabled until both fields are filled', async () => {
    const { component, el, settle } = await create();
    const button = el.querySelector('button.submit') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    component.username.set('owner');
    await settle();
    expect(button.disabled).toBe(true);
    component.password.set('x');
    await settle();
    expect(button.disabled).toBe(false);
  });

  it('signs in with the trimmed username, clears the password and says it signed in', async () => {
    const { component, signedIn } = await create();
    component.username.set(' owner ');
    component.password.set('secret');
    await component.submit();
    expect(api.signIn).toHaveBeenCalledWith({ username: 'owner', password: 'secret' });
    expect(component.password()).toBe('');
    expect(signedIn).toHaveBeenCalledTimes(1);
  });

  it('shows "Username or password is incorrect" for a refused sign-in, and does not say it signed in', async () => {
    api.signIn.mockRejectedValue(new ApiError('invalid_credentials', 'Email or password is incorrect', 401));
    const { component, el, signedIn, settle } = await create();
    component.username.set('owner');
    component.password.set('nope');
    await component.submit();
    await settle();
    expect(text(el.querySelector('.error'))).toBe('Username or password is incorrect');
    expect(signedIn).not.toHaveBeenCalled();
  });

  it("shows the app's text for a rate limit, a network error and an unknown code (the server's message)", async () => {
    const { component, el, settle } = await create();
    component.username.set('owner');
    component.password.set('x');
    api.signIn.mockRejectedValue(new ApiError('rate_limited', 'Too many', 429));
    await component.submit();
    await settle();
    expect(text(el.querySelector('.error'))).toBe('Too many attempts. Wait a few minutes and try again');
    api.signIn.mockRejectedValue(new ApiError('network', 'x', 0));
    await component.submit();
    await settle();
    expect(text(el.querySelector('.error'))).toBe("Can't reach the server. Check your connection and try again");
    api.signIn.mockRejectedValue(new ApiError('something_new', 'The server says no', 400));
    await component.submit();
    await settle();
    expect(text(el.querySelector('.error'))).toBe('The server says no');
  });

  it('is in Vietnamese', async () => {
    api.signIn.mockRejectedValue(new ApiError('invalid_credentials', 'x', 401));
    const { component, el, settle } = await create('vi');
    expect(text(el.querySelector('h2'))).toBe('Quản trị');
    expect([...el.querySelectorAll('label')].map(text)).toEqual(['Tên đăng nhập', 'Mật khẩu']);
    expect(text(el.querySelector('button.submit'))).toBe('Đăng nhập');
    component.username.set('owner');
    component.password.set('x');
    await component.submit();
    await settle();
    expect(text(el.querySelector('.error'))).toBe('Tên đăng nhập hoặc mật khẩu không đúng');
  });
});
