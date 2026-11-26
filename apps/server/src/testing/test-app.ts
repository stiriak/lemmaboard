/**
 * For tests only: a complete app on an in-memory database, with one admin account.
 */
import type { InjectOptions, LightMyRequestResponse } from 'fastify';
import { buildApp } from '../app.ts';
import { ensureFirstAdmin } from '../auth/first-admin.ts';
import { SESSION_COOKIE } from '../auth/sessions.ts';
import { loadConfig } from '../config.ts';
import type { Database } from '../db/database.ts';
import { ensureDefaultOrganisation } from '../db/default-organisation.ts';
import { createMigratedTestDatabase } from './pglite-database.ts';

export const ADMIN = { email: 'admin@school.example', password: 'correct horse battery' };
export const ORIGIN = 'http://localhost:8100';

export async function createTestApp(env: Record<string, string> = {}) {
  const config = loadConfig({
    POSTGRES_PASSWORD: 'unused',
    ADMIN_EMAIL: ADMIN.email,
    ADMIN_PASSWORD: ADMIN.password,
    ...env,
  });
  const database: Database = await createMigratedTestDatabase();
  const organisationId = await ensureDefaultOrganisation(database.db);
  await ensureFirstAdmin(database.db, organisationId, config.firstAdmin, { info() {} });
  const app = await buildApp({ config, database, logger: false });

  /** Sends a request as a browser on our own site would (with the right Origin header). */
  function request(options: InjectOptions & { session?: string }) {
    const { session, headers, ...rest } = options;
    return app.inject({
      ...rest,
      headers: { origin: new URL(config.publicBaseUrl).origin, ...headers },
      cookies: session ? { [SESSION_COOKIE]: session } : undefined,
    });
  }

  /** Logs in and returns the session token from the cookie. */
  async function login(password = ADMIN.password): Promise<string> {
    const response = await request({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: ADMIN.email, password },
    });
    const token = sessionCookie(response)?.value;
    if (!token) throw new Error(`Login failed: ${response.statusCode} ${response.body}`);
    return token;
  }

  async function close() {
    await app.close();
    await database.close();
  }

  return { app, config, database, db: database.db, organisationId, request, login, close };
}

export function sessionCookie(response: LightMyRequestResponse) {
  return response.cookies.find((cookie) => cookie.name === SESSION_COOKIE);
}
