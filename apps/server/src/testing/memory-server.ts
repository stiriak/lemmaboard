/**
 * The real server with the built web app, but on an in-memory PGlite database instead
 * of PostgreSQL, so no Docker is needed. All data is gone when it stops.
 *
 * Used by the browser tests (playwright.config.ts) and by `pnpm dev` for quick development.
 * Log in with admin@school.example / correct horse battery.
 */
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { newId } from '@lemmaboard/schema';
import { buildApp } from '../app.ts';
import { hashPassword } from '../auth/passwords.ts';
import { ensureFirstAdmin } from '../auth/first-admin.ts';
import { loadConfig } from '../config.ts';
import { ensureDefaultOrganisation } from '../db/default-organisation.ts';
import { organisations, users } from '../db/schema/index.ts';
import { createMigratedTestDatabase } from './pglite-database.ts';

const port = process.env.PORT ?? '8199';
const config = loadConfig({
  POSTGRES_PASSWORD: 'unused',
  HOST: '127.0.0.1',
  PORT: port,
  // With the Vite dev server in front, the browser's address is Vite's (see apps/web/vite.config.ts).
  PUBLIC_BASE_URL: process.env.PUBLIC_BASE_URL ?? `http://localhost:${port}`,
  ADMIN_EMAIL: 'admin@school.example',
  ADMIN_PASSWORD: 'correct horse battery',
  BACKUP_DIR: await mkdtemp(join(tmpdir(), 'lemmaboard-memory-backups-')),
  LOG_LEVEL: process.env.LOG_LEVEL ?? 'warn',
});

const database = await createMigratedTestDatabase();
const organisationId = await ensureDefaultOrganisation(database.db);
const app = await buildApp({ config, database });
await ensureFirstAdmin(database.db, organisationId, config.firstAdmin, app.log);

// For the browser tests (playwright.config.ts sets E2E_SCHOOLS=1): a second school with its own
// user, so the two test browsers never see each other's notebooks, like two real schools.
if (process.env.E2E_SCHOOLS === '1') {
  const secondSchool = newId();
  await database.db.insert(organisations).values({ id: secondSchool, name: 'iPad test school' });
  await database.db.insert(users).values({
    id: newId(),
    organisationId: secondSchool,
    email: 'ipad@school.example',
    passwordHash: await hashPassword('correct horse battery'),
    displayName: 'iPad tester',
    role: 'admin',
  });
}
await app.listen({ host: config.host, port: config.port });
console.log(
  `In-memory test server on http://localhost:${port} (open ${config.publicBaseUrl}). ` +
    'Log in with admin@school.example / correct horse battery',
);
