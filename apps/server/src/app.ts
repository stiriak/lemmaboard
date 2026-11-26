/**
 * Builds the web server with all its routes, but does not start listening.
 * Keeping this separate from index.ts lets the tests create a server and send it
 * requests directly (app.inject), without a network port or a real database.
 */
import Fastify from 'fastify';
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import type { Config } from './config.ts';
import type { Database } from './db/database.ts';
import { healthRoutes } from './routes/health.ts';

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

  await app.register(healthRoutes, { database, backupDir: config.backupDir });

  return app;
}
