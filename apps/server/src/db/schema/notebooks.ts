import type { PaletteColour, PaperColour, PaperSize, PaperTemplate } from '@lemmaboard/schema';
import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { softDelete, sortKey, timestamps } from './columns.ts';
import { organisations } from './organisations.ts';
import { users } from './users.ts';

/** A notebook: holds sections, which hold pages. */
export const notebooks = pgTable(
  'notebooks',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id),
    name: text('name').notNull(),
    colour: text('colour').$type<PaletteColour>().notNull(),
    // Paper for new pages in this notebook. Each page keeps its own copy.
    defaultTemplate: text('default_template').$type<PaperTemplate>().notNull(),
    defaultSize: jsonb('default_size').$type<PaperSize>().notNull(),
    defaultPaperColour: text('default_paper_colour').$type<PaperColour>().notNull().default('auto'),
    // Order on the rail and the bookshelf.
    sortKey: sortKey('sort_key').notNull(),
    ...timestamps(),
    // Archived notebooks leave the rail, dropdown and Ctrl+K and sit on the "Archived" shelf.
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    ...softDelete(),
  },
  (table) => [index('notebooks_organisation_id_idx').on(table.organisationId)],
);
