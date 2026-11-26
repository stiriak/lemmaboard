import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './users.ts';

/**
 * One row per logged-in browser. The browser keeps a random token in a cookie; we only
 * store its SHA-256 hash, so someone who steals a copy of the database cannot log in with it.
 */
export const sessions = pgTable(
  'sessions',
  {
    // A separate ID (not the token) so sessions can later be listed and ended in settings
    // without ever showing the token or its hash.
    id: uuid('id').primaryKey(),
    tokenHash: text('token_hash').notNull().unique(),
    // Deleting a user deletes their sessions too ("cascade").
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    // Which browser/device, to recognise it in a future "your sessions" list.
    userAgent: text('user_agent'),
  },
  (table) => [index('sessions_user_id_idx').on(table.userId)],
);
