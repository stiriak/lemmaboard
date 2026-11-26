/**
 * The `requireLogin` hook: put it in front of any route that needs a logged-in user.
 *
 *   app.get('/api/v1/something', { preHandler: requireLogin }, handler)
 *
 * or for a whole group of routes: `api.addHook('preHandler', requireLogin)`.
 * Afterwards `loggedIn(request)` gives the user and session.
 */
import type { CurrentUser } from '@lemmaboard/schema';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from '../config.ts';
import type { Db } from '../db/database.ts';
import { HttpError } from '../http-error.ts';
import { SESSION_COOKIE, findSession, sessionCookieOptions } from './sessions.ts';

export interface LoginInfo {
  user: CurrentUser;
  organisationId: string;
  sessionId: string;
}

// "Declaration merging": Fastify's request type is an interface, and TypeScript lets us
// add a field to it from here. Every request then has a typed `login` field.
declare module 'fastify' {
  interface FastifyRequest {
    /** Set by requireLogin; null on routes that do not require a login. */
    login: LoginInfo | null;
  }
}

export type RequireLogin = (request: FastifyRequest, reply: FastifyReply) => Promise<void>;

export function createRequireLogin(db: Db, config: Config): RequireLogin {
  return async (request, reply) => {
    const token = request.cookies[SESSION_COOKIE];
    const found = token ? await findSession(db, token) : null;
    if (!found) {
      // Remove a stale cookie, so the browser stops sending it.
      if (token) reply.clearCookie(SESSION_COOKIE, sessionCookieOptions(config));
      throw new HttpError(401, 'Please log in.');
    }
    if (found.extendedUntil) {
      reply.setCookie(SESSION_COOKIE, token!, sessionCookieOptions(config, found.extendedUntil));
    }
    request.login = {
      user: found.user,
      organisationId: found.organisationId,
      sessionId: found.sessionId,
    };
  };
}

/** The login info inside a route protected by requireLogin. */
export function loggedIn(request: FastifyRequest): LoginInfo {
  if (!request.login) throw new Error('loggedIn() used on a route without requireLogin');
  return request.login;
}
