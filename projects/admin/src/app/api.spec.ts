import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AdminApi, ApiError } from './api';
import { Session } from './session';

describe('AdminApi', () => {
  let api: AdminApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(AdminApi);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('reads the users', async () => {
    const promise = api.users();
    const req = http.expectOne('/api/admin/users');
    expect(req.request.method).toBe('GET');
    req.flush({ users: [{ id: 'u1' }] });
    expect(await promise).toEqual([{ id: 'u1' }]);
  });

  it("reads a user's profile with the mode, and the games", async () => {
    const profile = api.profile('a b', 'solo');
    const profileReq = http.expectOne((r) => r.url === '/api/admin/users/a%20b/profile');
    expect(profileReq.request.params.get('mode')).toBe('solo');
    profileReq.flush({ displayName: 'Ann' });
    expect(await profile).toEqual({ displayName: 'Ann' });

    const games = api.games('u1');
    http.expectOne('/api/admin/users/u1/games').flush({ games: [{ gameId: 'g1' }] });
    expect(await games).toEqual([{ gameId: 'g1' }]);
  });

  it('reads the General names', async () => {
    const promise = api.generalNames();
    http.expectOne('/api/admin/general-names').flush({ names: { 'cao-cao': { en: 'Cao Cao', vi: 'Tào Tháo', image: '/images/cao-cao.jpg' } } });
    expect(await promise).toEqual({ 'cao-cao': { en: 'Cao Cao', vi: 'Tào Tháo', image: '/images/cao-cao.jpg' } });
  });

  it('signs in and out with a POST', async () => {
    const signIn = api.signIn({ username: 'owner', password: 'x' });
    const inReq = http.expectOne('/api/admin/sign-in');
    expect(inReq.request.method).toBe('POST');
    expect(inReq.request.body).toEqual({ username: 'owner', password: 'x' });
    inReq.flush({ ok: true });
    await signIn;

    const signOut = api.signOut();
    const outReq = http.expectOne('/api/admin/sign-out');
    expect(outReq.request.method).toBe('POST');
    outReq.flush(null, { status: 204, statusText: 'No Content' });
    await signOut;
  });

  it("turns a failed call into an ApiError with the server's code, message and status", async () => {
    const promise = api.users();
    http.expectOne('/api/admin/users').flush({ code: 'not_signed_in', message: 'Sign in first' }, { status: 401, statusText: 'Unauthorized' });
    await expect(promise).rejects.toMatchObject({ code: 'not_signed_in', message: 'Sign in first', status: 401 });
    await expect(promise).rejects.toBeInstanceOf(ApiError);
  });

  it('turns a network error into an ApiError with status 0, and an unreadable body into internal', async () => {
    const down = api.users();
    http.expectOne('/api/admin/users').error(new ProgressEvent('error'));
    await expect(down).rejects.toMatchObject({ code: 'network', status: 0 });

    const odd = api.users();
    http.expectOne('/api/admin/users').flush('<html>bad gateway</html>', { status: 502, statusText: 'Bad Gateway' });
    await expect(odd).rejects.toMatchObject({ code: 'internal', status: 502 });
  });

  it('reads the Generals and the modes across all users, with the mode', async () => {
    const generals = api.generals('solo');
    const generalsReq = http.expectOne((r) => r.url === '/api/admin/generals');
    expect(generalsReq.request.method).toBe('GET');
    expect(generalsReq.request.params.get('mode')).toBe('solo');
    generalsReq.flush({ mode: 'solo', generals: [{ generalId: 'cao-cao' }] });
    expect(await generals).toEqual([{ generalId: 'cao-cao' }]);

    const modes = api.modes('online');
    const modesReq = http.expectOne((r) => r.url === '/api/admin/modes');
    expect(modesReq.request.params.get('mode')).toBe('online');
    modesReq.flush({ mode: 'online', modes: [{ deck: 'identity' }] });
    expect(await modes).toEqual([{ deck: 'identity' }]);
  });

  describe('an expired session', () => {
    it('tells the session when a call answers not_signed_in', async () => {
      const session = TestBed.inject(Session);
      const before = session.expired();
      const promise = api.profile('u1', 'all');
      http.expectOne((r) => r.url === '/api/admin/users/u1/profile').flush({ code: 'not_signed_in', message: 'Sign in first' }, { status: 401, statusText: 'Unauthorized' });
      await expect(promise).rejects.toMatchObject({ code: 'not_signed_in' });
      expect(session.expired()).toBe(before + 1);
    });

    it('does not tell the session for a refused sign-in, a network error or any other error', async () => {
      const session = TestBed.inject(Session);
      const before = session.expired();
      const signIn = api.signIn({ username: 'owner', password: 'nope' });
      http.expectOne('/api/admin/sign-in').flush({ code: 'invalid_credentials', message: 'x' }, { status: 401, statusText: 'Unauthorized' });
      await expect(signIn).rejects.toMatchObject({ code: 'invalid_credentials' });
      const down = api.users();
      http.expectOne('/api/admin/users').error(new ProgressEvent('error'));
      await expect(down).rejects.toMatchObject({ code: 'network' });
      const broken = api.games('u1');
      http.expectOne('/api/admin/users/u1/games').flush({ code: 'internal', message: 'x' }, { status: 500, statusText: 'Server Error' });
      await expect(broken).rejects.toMatchObject({ code: 'internal' });
      expect(session.expired()).toBe(before);
    });
  });
});
