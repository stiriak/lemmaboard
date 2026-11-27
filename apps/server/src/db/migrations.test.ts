import { compareSortKeys, DEFAULT_PAPER_SIZE, newId } from '@lemmaboard/schema';
import { asc, sql } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestDatabase } from '../testing/pglite-database.ts';
import type { Database } from './database.ts';
import { ensureDefaultOrganisation } from './default-organisation.ts';
import { notebooks, users } from './schema/index.ts';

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
      expect.arrayContaining([
        'organisations',
        'users',
        'sessions',
        'notebooks',
        'notebook_user_prefs',
        'sections',
        'pages',
        'page_user_prefs',
        'tags',
        'page_tags',
      ]),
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

describe('sort_key columns', () => {
  it('sort by character code like the browser ("Z" before "a"), not alphabetically', async () => {
    database = createTestDatabase();
    await database.migrate();
    const organisationId = await ensureDefaultOrganisation(database.db);
    const userId = newId();
    await database.db.insert(users).values({
      id: userId,
      organisationId,
      email: 'sort@school.example',
      passwordHash: 'x',
      displayName: 'Sort test',
    });
    const keys = ['a0', 'Zz', 'a0V', 'B1', 'a1'];
    for (const key of keys) {
      await database.db.insert(notebooks).values({
        id: newId(),
        organisationId,
        ownerId: userId,
        name: key,
        colour: 'okabe:blue',
        defaultTemplate: 'blank',
        defaultSize: DEFAULT_PAPER_SIZE,
        sortKey: key,
      });
    }
    const sorted = await database.db
      .select({ sortKey: notebooks.sortKey })
      .from(notebooks)
      .orderBy(asc(notebooks.sortKey));
    expect(sorted.map((row) => row.sortKey)).toEqual([...keys].sort(compareSortKeys));
    expect(sorted.map((row) => row.sortKey)).toEqual(['B1', 'Zz', 'a0', 'a0V', 'a1']);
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
