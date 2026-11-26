/**
 * Creates the first admin account from ADMIN_EMAIL / ADMIN_PASSWORD on the very first
 * start. Once any user exists, these settings are ignored, so changing the password in
 * the app is never undone by a restart.
 */
import { newId } from '@lemmaboard/schema';
import { ConfigError, type Config } from '../config.ts';
import type { Db } from '../db/database.ts';
import { users } from '../db/schema/index.ts';
import { hashPassword } from './passwords.ts';

interface Log {
  info(message: string): void;
}

/** Returns true if an admin was created. */
export async function ensureFirstAdmin(
  db: Db,
  organisationId: string,
  firstAdmin: Config['firstAdmin'],
  log: Log,
): Promise<boolean> {
  const anyUser = await db.select({ id: users.id }).from(users).limit(1);
  if (anyUser.length > 0) {
    if (firstAdmin) {
      log.info('Users already exist, so ADMIN_EMAIL and ADMIN_PASSWORD are ignored.');
    }
    return false;
  }

  if (!firstAdmin) {
    throw new ConfigError(
      'There is no user yet. Set ADMIN_EMAIL and ADMIN_PASSWORD in .env to create the first ' +
        'admin account, then start Lemmaboard again.',
    );
  }

  await db.insert(users).values({
    id: newId(),
    organisationId,
    email: firstAdmin.email,
    passwordHash: await hashPassword(firstAdmin.password),
    // "anna.schmidt@school.de" → "anna.schmidt"; can be changed later in settings.
    displayName: firstAdmin.email.split('@')[0] ?? firstAdmin.email,
    role: 'admin',
  });
  log.info(`Created the first admin account: ${firstAdmin.email}`);
  return true;
}
