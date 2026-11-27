import type { PaletteColour } from '@lemmaboard/schema';
import { sql } from 'drizzle-orm';
import {
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  index,
} from 'drizzle-orm/pg-core';
import { organisations } from './organisations.ts';
import { pages } from './pages.ts';

/** Tags that can be put on pages. */
export const tags = pgTable(
  'tags',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id),
    name: text('name').notNull(),
    colour: text('colour').$type<PaletteColour>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  // No two tags with the same name in one organisation, ignoring upper/lower case.
  (table) => [
    uniqueIndex('tags_organisation_name_idx').on(table.organisationId, sql`lower(${table.name})`),
  ],
);

/** Which page has which tags ("many to many": a page has many tags, a tag is on many pages). */
export const pageTags = pgTable(
  'page_tags',
  {
    pageId: uuid('page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.pageId, table.tagId] }),
    index('page_tags_tag_id_idx').on(table.tagId),
  ],
);
