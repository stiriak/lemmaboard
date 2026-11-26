import { sql } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestDatabase } from '../testing/pglite-database.ts';
import type { Database } from './database.ts';
import { ensureDefaultOrganisation } from './default-organisation.ts';

let database: Database | undefined;
afterEach(async () => {
  await database?.close();
  database = undefined;
});

// Raw SQL results have a `rows` list with both drivers (pg and PGlite), but the shared
// database type cannot know that, so we tell TypeScript what the rows look like.
function rows<Row>(result: unknown): Row[] {
  return (result as { rows: Row[] }).rows;
}

async function tableNames(db: Database['db']): Promise<string[]> {
  const result = await db.execute(
    sql`select table_name from information_schema.tables where table_schema = 'public' order by table_name`,
  );
  return rows<{ table_name: string }>(result).map((row) => row.table_name);
}

describe('migrations', () => {
  it('run on an empty database and create the tables', async () => {
    database = createTestDatabase();
    await database.migrate();
    expect(await tableNames(database.db)).toEqual(
      expect.arrayContaining(['organisations', 'users', 'sessions']),
    );
  });

  it('can run again without changing anything (as on every server start)', async () => {
    database = createTestDatabase();
    await database.migrate();
    const before = await tableNames(database.db);
    await database.migrate();
    expect(await tableNames(database.db)).toEqual(before);
  });
});

describe('ensureDefaultOrganisation', () => {
  it('creates one organisation on the first start and reuses it afterwards', async () => {
    database = createTestDatabase();
    await database.migrate();
    const first = await ensureDefaultOrganisation(database.db);
    const second = await ensureDefaultOrganisation(database.db);
    expect(second).toBe(first);
    const count = await database.db.execute(sql`select count(*)::int as n from organisations`);
    expect(rows<{ n: number }>(count)[0]?.n).toBe(1);
  });
});
