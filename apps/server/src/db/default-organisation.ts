import { newId } from '@lemmaboard/schema';
import { asc } from 'drizzle-orm';
import type { Db } from './database.ts';
import { organisations } from './schema/index.ts';

/**
 * Makes sure one organisation exists and returns its ID. Runs on every start;
 * only the very first start creates it.
 */
export async function ensureDefaultOrganisation(db: Db): Promise<string> {
  const existing = await db
    .select({ id: organisations.id })
    .from(organisations)
    .orderBy(asc(organisations.createdAt))
    .limit(1);
  if (existing[0]) return existing[0].id;

  const id = newId();
  await db.insert(organisations).values({ id, name: 'My school' });
  return id;
}
