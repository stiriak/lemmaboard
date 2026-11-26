import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * A school or other group of users. For now there is exactly one (created on first start).
 * Every table with user data will point to an organisation, so that schools can be kept
 * strictly apart if Lemmaboard is hosted for several of them later.
 */
export const organisations = pgTable('organisations', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
