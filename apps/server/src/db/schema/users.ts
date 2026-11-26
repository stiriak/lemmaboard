import type { UserRole } from '@lemmaboard/schema';
import { jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { organisations } from './organisations.ts';

/**
 * People who can log in. For now only the first admin (created from ADMIN_EMAIL /
 * ADMIN_PASSWORD); the table is ready for more users per organisation later.
 */
export const users = pgTable('users', {
  id: uuid('id').primaryKey(),
  organisationId: uuid('organisation_id')
    .notNull()
    .references(() => organisations.id),
  // Stored in lower case. Unique across all organisations, because the login form only
  // asks for the email, not the school.
  email: text('email').notNull().unique(),
  // Argon2id hash including its salt and settings; the password itself is never stored.
  passwordHash: text('password_hash').notNull(),
  displayName: text('display_name').notNull(),
  // `$type<...>()` tells TypeScript which texts can be in this column.
  role: text('role').$type<UserRole>().notNull().default('member'),
  // Personal settings (shortcuts, pen, layout, ...), filled from Phase 2 on.
  settings: jsonb('settings').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
