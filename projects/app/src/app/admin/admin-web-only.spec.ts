import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { clearDisplayMode, stubDisplayMode, type StubbedDisplayMode } from '../layout.testing';
import { routes } from '../app.routes';
import { webOnly } from './admin-web-only';

describe('webOnly', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'play', children: [] },
          { path: 'private', canActivate: [webOnly], children: [] },
        ]),
      ],
    });
  });
  afterEach(() => clearDisplayMode());

  async function open(mode: StubbedDisplayMode): Promise<string> {
    stubDisplayMode(mode);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/private');
    return TestBed.inject(Router).url;
  }

  it('lets a browser tab through', async () => {
    expect(await open('browser')).toBe('/private');
  });

  it.each(['standalone', 'fullscreen'] as const)('sends the installed app (%s) to Play', async (mode) => {
    expect(await open(mode)).toBe('/play');
  });
});

describe('the admin route', () => {
  it('is guarded so that only the web version can open it', () => {
    const admin = routes.find((route) => route.path === 'admin');
    expect(admin?.canActivate).toContain(webOnly);
  });
});
