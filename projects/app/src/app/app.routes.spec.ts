import { routes } from './app.routes';

describe('the game app routes', () => {
  it('has no admin route: the admin dashboard is its own app', () => {
    expect(routes.some((route) => route.path === 'admin')).toBe(false);
  });
});
