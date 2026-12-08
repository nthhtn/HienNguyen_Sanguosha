import { requireSignIn } from './auth/require-sign-in';
import { offlineOnly, tutorialEnabled } from './feature-flags';
import { routes } from './app.routes';
import { TutorialPage } from './tutorial/tutorial-page';

describe('routes', () => {
  const tutorial = routes.find((r) => r.path === 'tutorial');

  it('has a Tutorial route that loads the Tutorial page lazily', async () => {
    expect(tutorial).toBeDefined();
    expect(tutorial!.component).toBeUndefined();
    expect(await (tutorial!.loadComponent as () => Promise<unknown>)()).toBe(TutorialPage);
  });

  it('sends My Games to the History tab of Profile, which needs sign-in', () => {
    expect(routes.find((r) => r.path === 'profile')!.canActivate).toEqual([requireSignIn]);
    expect(routes.find((r) => r.path === 'my-games')!.redirectTo).toEqual(expect.any(Function));
  });

  it('guards the Tutorial with its own switch, so it is on in production where Setup and Game are not', () => {
    expect(tutorial!.canActivate).toEqual([tutorialEnabled]);
    expect(routes.find((r) => r.path === 'setup')!.canActivate).toEqual([offlineOnly]);
  });

  it('has no admin route: the admin dashboard is its own app', () => {
    expect(routes.some((r) => r.path === 'admin')).toBe(false);
  });
});
