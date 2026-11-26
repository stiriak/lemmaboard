/**
 * Login routes:
 *   POST /api/v1/auth/login     email + password → session cookie
 *   POST /api/v1/auth/logout    ends the session
 *   GET  /api/v1/auth/me        who is logged in (401 if nobody)
 *   POST /api/v1/auth/password  change the own password
 */
import {
  changePasswordRequestSchema,
  currentUserSchema,
  loginRequestSchema,
} from '@lemmaboard/schema';
import { eq } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Config } from '../config.ts';
import type { Db } from '../db/database.ts';
import { users } from '../db/schema/index.ts';
import { HttpError } from '../http-error.ts';
import { attemptLimit } from '../security.ts';
import { hashPassword, verifyAgainstDummy, verifyPassword } from './passwords.ts';
import { loggedIn, type RequireLogin } from './require-login.ts';
import {
  SESSION_COOKIE,
  createSession,
  deleteOtherSessions,
  deleteSessionByToken,
  sessionCookieOptions,
} from './sessions.ts';

export interface AuthRoutesOptions {
  db: Db;
  config: Config;
  requireLogin: RequireLogin;
}

export const authRoutes: FastifyPluginAsyncZod<AuthRoutesOptions> = async (app, options) => {
  const { db, config, requireLogin } = options;

  app.post(
    '/api/v1/auth/login',
    {
      config: attemptLimit,
      schema: { body: loginRequestSchema, response: { 200: currentUserSchema } },
    },
    async (request, reply) => {
      const { email, password } = request.body;
      const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      const passwordOk = user
        ? await verifyPassword(user.passwordHash, password)
        : await verifyAgainstDummy(password);
      // Same message for "unknown email" and "wrong password", so the answer does not
      // reveal which emails have an account.
      if (!user || !passwordOk) throw new HttpError(401, 'Email or password is wrong.');

      const session = await createSession(db, user.id, request.headers['user-agent']);
      reply.setCookie(
        SESSION_COOKIE,
        session.token,
        sessionCookieOptions(config, session.expiresAt),
      );
      return { id: user.id, email: user.email, displayName: user.displayName, role: user.role };
    },
  );

  // Works without a valid session too, so "log out" never fails.
  app.post('/api/v1/auth/logout', async (request, reply) => {
    const token = request.cookies[SESSION_COOKIE];
    if (token) await deleteSessionByToken(db, token);
    reply.clearCookie(SESSION_COOKIE, sessionCookieOptions(config));
    return reply.code(204).send();
  });

  app.get(
    '/api/v1/auth/me',
    { preHandler: requireLogin, schema: { response: { 200: currentUserSchema } } },
    async (request) => loggedIn(request).user,
  );

  app.post(
    '/api/v1/auth/password',
    {
      preHandler: requireLogin,
      config: attemptLimit,
      schema: { body: changePasswordRequestSchema },
    },
    async (request, reply) => {
      const login = loggedIn(request);
      const { currentPassword, newPassword } = request.body;
      const [user] = await db
        .select({ passwordHash: users.passwordHash })
        .from(users)
        .where(eq(users.id, login.user.id));
      if (!user || !(await verifyPassword(user.passwordHash, currentPassword))) {
        // 400, not 401: the user is still logged in, only this form was filled in wrongly.
        throw new HttpError(400, 'The current password is wrong.');
      }
      await db
        .update(users)
        .set({ passwordHash: await hashPassword(newPassword) })
        .where(eq(users.id, login.user.id));
      // Anyone else who was logged in with the old password is logged out now.
      await deleteOtherSessions(db, login.user.id, login.sessionId);
      return reply.code(204).send();
    },
  );
};
