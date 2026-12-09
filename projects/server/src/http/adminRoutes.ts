import { FastifyReply, FastifyRequest } from 'fastify';
import { AdminSignInBodySchema, AdminUserParamsSchema, ProfileQuerySchema } from 'protocol/schemas';
import { generalNames } from '../admin/generalNames';
import { AdminService, ADMIN_SESSION_MS } from '../admin/adminService';
import { AuthRateLimits } from '../auth/rateLimits';
import { errorBody } from './errors';
import { sessionCookieSecure } from './session';
import { TypedApp } from './types';

export const ADMIN_COOKIE = 'sgs_admin';
const ADMIN_PATH = '/api/admin';

export interface AdminRouteDeps {
  admin: AdminService;
  limits: AuthRateLimits;
  cookieSecure: boolean;
  production: boolean;
  now: () => number;
}

// The admin dashboard's API (Admin dashboard design). Registered only when an admin is configured.
// The admin has its own cookie and its own sessions, apart from the player's `sgs_session`.
export function registerAdminRoutes(app: TypedApp, deps: AdminRouteDeps): void {
  const { admin, limits, cookieSecure, production, now } = deps;
  const secure = (request: FastifyRequest) => sessionCookieSecure(production, cookieSecure, request.headers);
  const cookieOptions = (request: FastifyRequest) => ({ httpOnly: true, secure: secure(request), sameSite: 'strict' as const, path: ADMIN_PATH });
  const clear = (request: FastifyRequest, reply: FastifyReply) => reply.clearCookie(ADMIN_COOKIE, cookieOptions(request));

  // Runs before the body is parsed, so a signed-out request is told to sign in, and a stale cookie is cleared.
  const adminOnly = async (request: FastifyRequest, reply: FastifyReply) => {
    const token = request.cookies[ADMIN_COOKIE];
    if (token && admin.isSignedIn(token)) return;
    if (token) clear(request, reply);
    return reply.code(401).send(errorBody('not_signed_in'));
  };

  app.post('/api/admin/sign-in', { schema: { body: AdminSignInBodySchema } }, async (request, reply) => {
    const ipAllowed = limits.adminIp.hit(request.ip, now());
    const nameAllowed = limits.adminUsername.hit(request.body.username.trim().toLowerCase(), now());
    if (!ipAllowed || !nameAllowed) return reply.code(429).send(errorBody('rate_limited'));
    const session = await admin.signIn(request.body.username, request.body.password);
    if (!session) return reply.code(401).send(errorBody('invalid_credentials'));
    const previous = request.cookies[ADMIN_COOKIE];
    if (previous) admin.signOut(previous);
    reply.setCookie(ADMIN_COOKIE, session.token, { ...cookieOptions(request), expires: session.expiresAt, maxAge: ADMIN_SESSION_MS / 1000 });
    return reply.code(200).send({ ok: true });
  });

  app.post('/api/admin/sign-out', async (request, reply) => {
    const token = request.cookies[ADMIN_COOKIE];
    if (token) admin.signOut(token);
    clear(request, reply);
    return reply.code(204).send();
  });

  app.get('/api/admin/users', { onRequest: adminOnly }, async () => ({ users: await admin.listUsers() }));

  app.get('/api/admin/general-names', { onRequest: adminOnly }, async () => ({ names: generalNames() }));

  app.get('/api/admin/generals', { onRequest: adminOnly, schema: { querystring: ProfileQuerySchema } }, async (request) => admin.generalTotals(request.query.mode ?? 'all'));

  app.get('/api/admin/modes', { onRequest: adminOnly, schema: { querystring: ProfileQuerySchema } }, async (request) => admin.modeTotals(request.query.mode ?? 'all'));

  // A malformed id is an id that matches no user (404), not a bad request; a bad mode is still a bad request.
  // `attachValidation` lets the handler tell the two apart.
  const detail = { onRequest: adminOnly, attachValidation: true } as const;
  const invalid = (request: FastifyRequest, reply: FastifyReply) => {
    const error = request.validationError;
    if (!error) return null;
    return reply.code(error.validationContext === 'params' ? 404 : 400).send(errorBody(error.validationContext === 'params' ? 'not_found' : 'invalid_body'));
  };

  app.get('/api/admin/users/:id/profile', { ...detail, schema: { params: AdminUserParamsSchema, querystring: ProfileQuerySchema } }, async (request, reply) => {
    const refused = invalid(request, reply);
    if (refused) return refused;
    const profile = await admin.userProfile(request.params.id, request.query.mode ?? 'all');
    return profile ?? reply.code(404).send(errorBody('not_found'));
  });

  app.get('/api/admin/users/:id/games', { ...detail, schema: { params: AdminUserParamsSchema } }, async (request, reply) => {
    const refused = invalid(request, reply);
    if (refused) return refused;
    const games = await admin.userGames(request.params.id);
    return games ?? reply.code(404).send(errorBody('not_found'));
  });
}
