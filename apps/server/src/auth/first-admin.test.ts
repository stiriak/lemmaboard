import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { ConfigError } from '../config.ts';
import type { Database } from '../db/database.ts';
import { ensureDefaultOrganisation } from '../db/default-organisation.ts';
import { users } from '../db/schema/index.ts';
import { createMigratedTestDatabase } from '../testing/pglite-database.ts';
import { ensureFirstAdmin } from './first-admin.ts';
import { verifyPassword } from './passwords.ts';

let database: Database | undefined;
afterEach(async () => {
  await database?.close();
  database = undefined;
});

const quiet = { info() {} };
const first = { email: 'anna@school.example', password: 'first password 123' };

async function setUp() {
  database = await createMigratedTestDatabase();
  const organisationId = await ensureDefaultOrganisation(database.db);
  return { db: database.db, organisationId };
}

describe('ensureFirstAdmin', () => {
  it('creates an admin from the settings when there is no user', async () => {
    const { db, organisationId } = await setUp();
    expect(await ensureFirstAdmin(db, organisationId, first, quiet)).toBe(true);

    const all = await db.select().from(users);
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({
      email: 'anna@school.example',
      displayName: 'anna',
      role: 'admin',
      organisationId,
    });
    expect(await verifyPassword(all[0]!.passwordHash, first.password)).toBe(true);
  });

  it('never creates a second admin or overwrites the password on later starts', async () => {
    const { db, organisationId } = await setUp();
    await ensureFirstAdmin(db, organisationId, first, quiet);
    const messages: string[] = [];
    const created = await ensureFirstAdmin(
      db,
      organisationId,
      { email: 'other@school.example', password: 'another password 456' },
      { info: (message) => messages.push(message) },
    );

    expect(created).toBe(false);
    expect(messages.join()).toContain('ignored');
    const all = await db.select().from(users);
    expect(all).toHaveLength(1);
    expect(await verifyPassword(all[0]!.passwordHash, first.password)).toBe(true);
  });

  it('starts fine without the settings once a user exists', async () => {
    const { db, organisationId } = await setUp();
    await ensureFirstAdmin(db, organisationId, first, quiet);
    expect(await ensureFirstAdmin(db, organisationId, null, quiet)).toBe(false);
  });

  it('stops with a clear message when there is no user and no settings', async () => {
    const { db, organisationId } = await setUp();
    await expect(ensureFirstAdmin(db, organisationId, null, quiet)).rejects.toThrow(ConfigError);
    await expect(ensureFirstAdmin(db, organisationId, null, quiet)).rejects.toThrow(/ADMIN_EMAIL/);
    expect(await db.select().from(users).where(eq(users.email, first.email))).toHaveLength(0);
  });
});
