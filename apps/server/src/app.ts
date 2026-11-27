/**
 * Builds the web server with all its routes, but does not start listening.
 * Keeping this separate from index.ts lets the tests create a server and send it
 * requests directly (app.inject), without a network port or a real database.
 */
import cookie from '@fastify/cookie';
import Fastify from 'fastify';
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { createRequireLogin } from './auth/require-login.ts';
import { authRoutes } from './auth/routes.ts';
import type { Config } from './config.ts';
import type { Database } from './db/database.ts';
import { organisationRoutes } from './organisation/routes.ts';
import { healthRoutes } from './routes/health.ts';
import { registerSecurity } from './security.ts';
import { registerWebApp } from './static.ts';

export interface AppOptions {
  config: Config;
  database: Database;
  /** false turns logging off (used in tests). */
  logger?: boolean;
}

export async function buildApp({ config, database, logger = true }: AppOptions) {
  const app = Fastify({
    logger: logger ? { level: config.logLevel } : false,
    trustProxy: config.trustProxy,
  }).withTypeProvider<ZodTypeProvider>();

  // Every route describes its input and output with Zod; these two lines make
  // Fastify use those descriptions to check requests and responses.
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  // Security first, so it covers every route registered after it.
  await registerSecurity(app, config);
  await app.register(cookie);
  // Every request gets a `login` field (see auth/require-login.ts); empty until requireLogin fills it.
  app.decorateRequest('login', null);
  const requireLogin = createRequireLogin(database.db, config);

  await app.register(healthRoutes, { database, backupDir: config.backupDir });
  await app.register(authRoutes, { db: database.db, config, requireLogin });
  await app.register(organisationRoutes, { db: database.db, requireLogin });
  // Last, so API routes always win over files.
  await registerWebApp(app, config.webDir);

  return app;
}
