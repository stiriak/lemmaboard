/**
 * For tests only: a real PostgreSQL that runs inside Node (PGlite, compiled to
 * WebAssembly), in memory, so database tests need no Docker and leave nothing behind.
 */
import { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { migrationsFolder, type Database } from '../db/database.ts';
import * as schema from '../db/schema/index.ts';

/** A fresh, empty database. Call `migrate()` to create the tables. */
export function createTestDatabase(): Database {
  const client = new PGlite();
  const db = drizzle({ client, schema });
  return {
    db,
    migrate: () => migrate(db, { migrationsFolder }),
    ping: async () => {
      await db.execute(sql`select 1`);
    },
    close: () => client.close(),
  };
}

/** A fresh database with all migrations applied. */
export async function createMigratedTestDatabase(): Promise<Database> {
  const database = createTestDatabase();
  await database.migrate();
  return database;
}
