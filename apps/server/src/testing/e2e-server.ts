/**
 * For browser tests only (Playwright): starts the real server with the built web app,
 * but on an in-memory PGlite database instead of PostgreSQL, so no Docker is needed.
 * All data is gone when it stops. Run from the repo root: `node apps/server/src/testing/e2e-server.ts`.
 */
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../app.ts';
import { ensureFirstAdmin } from '../auth/first-admin.ts';
import { loadConfig } from '../config.ts';
import { ensureDefaultOrganisation } from '../db/default-organisation.ts';
import { createMigratedTestDatabase } from './pglite-database.ts';

const port = process.env.PORT ?? '8199';
const config = loadConfig({
  POSTGRES_PASSWORD: 'unused',
  HOST: '127.0.0.1',
  PORT: port,
  PUBLIC_BASE_URL: `http://localhost:${port}`,
  ADMIN_EMAIL: 'admin@school.example',
  ADMIN_PASSWORD: 'correct horse battery',
  BACKUP_DIR: await mkdtemp(join(tmpdir(), 'lemmaboard-e2e-backups-')),
  LOG_LEVEL: 'warn',
});

const database = await createMigratedTestDatabase();
const organisationId = await ensureDefaultOrganisation(database.db);
const app = await buildApp({ config, database });
await ensureFirstAdmin(database.db, organisationId, config.firstAdmin, app.log);
await app.listen({ host: config.host, port: config.port });
console.log(`Test server running at ${config.publicBaseUrl}`);
