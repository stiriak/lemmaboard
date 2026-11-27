import { boolean, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { notebooks } from './notebooks.ts';
import { pages } from './pages.ts';
import { users } from './users.ts';

/**
 * What each user chose for a notebook. Kept apart from the notebook, because with several
 * users (later) each one has their own rail, pins and last page.
 */
export const notebookUserPrefs = pgTable(
  'notebook_user_prefs',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    notebookId: uuid('notebook_id')
      .notNull()
      .references(() => notebooks.id, { onDelete: 'cascade' }),
    // Up to 3 characters on the rail tile; null = made from the name (makeRailLabel).
    railLabel: text('rail_label'),
    showOnRail: boolean('show_on_rail').notNull().default(true),
    // Pinned notebooks come first in the dropdown.
    pinned: boolean('pinned').notNull().default(false),
    // Reopening the notebook goes back to this page. Cleared if the page is deleted for good.
    lastPageId: uuid('last_page_id').references(() => pages.id, { onDelete: 'set null' }),
    lastOpenedAt: timestamp('last_opened_at', { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.notebookId] })],
);

/** Favourites and "recently opened", per user and page. */
export const pageUserPrefs = pgTable(
  'page_user_prefs',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    pageId: uuid('page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    favourite: boolean('favourite').notNull().default(false),
    lastOpenedAt: timestamp('last_opened_at', { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.pageId] })],
);
