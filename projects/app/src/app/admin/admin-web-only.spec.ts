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

  async function open(mode: StubbedDisplayMode, coarse: boolean): Promise<string> {
    stubDisplayMode(mode, { coarse });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/private');
    return TestBed.inject(Router).url;
  }

  it.each([true, false])('lets a browser tab through (touch screen: %s)', async (coarse) => {
    expect(await open('browser', coarse)).toBe('/private');
  });

  it.each([true, false])('sends an installed standalone window to Play (touch screen: %s)', async (coarse) => {
    expect(await open('standalone', coarse)).toBe('/play');
  });

  it('sends the installed app on a touch screen, which is fullscreen, to Play', async () => {
    expect(await open('fullscreen', true)).toBe('/play');
  });

  it('lets a desktop browser through when its window is in fullscreen (F11): that is not the installed app', async () => {
    expect(await open('fullscreen', false)).toBe('/private');
  });
});

describe('the admin route', () => {
  it('is guarded so that only the web version can open it', () => {
    const admin = routes.find((route) => route.path === 'admin');
    expect(admin?.canActivate).toContain(webOnly);
  });
});
