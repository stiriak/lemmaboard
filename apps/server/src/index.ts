/**
 * Starts Lemmaboard's server: read settings → upgrade the database → listen.
 * Run with `node src/index.ts` (Node 26 runs TypeScript directly).
 */
import { buildApp } from './app.ts';
import { ensureFirstAdmin } from './auth/first-admin.ts';
import { ConfigError, loadConfig } from './config.ts';
import { createPostgresDatabase, describeDatabaseError, type Database } from './db/database.ts';
import { ensureDefaultOrganisation } from './db/default-organisation.ts';

/**
 * Waits until the database answers. Docker normally starts us only once it is
 * healthy, but after a database restart it may need a few more seconds.
 */
async function waitForDatabase(database: Database, attempts = 30): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await database.ping();
      return;
    } catch (error) {
      if (attempt >= attempts) {
        throw new StartupError(
          `The database is not reachable after ${attempts} seconds: ${describeDatabaseError(error)}\n` +
            'Check that the database container is running and the POSTGRES_* settings are right.',
        );
      }
      console.log(`Waiting for the database (${attempt}/${attempts})...`);
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
}

/** A start-up problem with a clear explanation, printed without a stack trace. */
class StartupError extends Error {}

async function main(): Promise<void> {
  const config = loadConfig(process.env);
  const database = createPostgresDatabase(config.database);
  await waitForDatabase(database);

  // Apply new migrations before anything else touches the database. In Docker,
  // a dump of the database was made just before this (service lemmaboard-dbdump).
  await database.migrate();
  const organisationId = await ensureDefaultOrganisation(database.db);

  const app = await buildApp({ config, database });
  await ensureFirstAdmin(database.db, organisationId, config.firstAdmin, app.log);

  // Docker sends SIGTERM on `docker compose down`: finish open requests, then close.
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      app.log.info(`${signal} received, shutting down`);
      void app.close().then(() => database.close());
    });
  }

  await app.listen({ host: config.host, port: config.port });
  app.log.info(`Lemmaboard is running. Public address: ${config.publicBaseUrl}`);
}

main().catch((error: unknown) => {
  if (error instanceof ConfigError || error instanceof StartupError) {
    console.error(error.message);
  } else {
    console.error('Lemmaboard could not start:', error);
  }
  process.exit(1);
});
