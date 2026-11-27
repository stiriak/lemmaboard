import type { PaletteColour } from '@lemmaboard/schema';
import { index, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { softDelete, sortKey, timestamps } from './columns.ts';
import { notebooks } from './notebooks.ts';
import { organisations } from './organisations.ts';

/** A section of a notebook (like a OneNote tab). */
export const sections = pgTable(
  'sections',
  {
    id: uuid('id').primaryKey(),
    // Also stored here (not only on the notebook), so every query can check it directly.
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id),
    // Deleting a notebook for good deletes its sections ("cascade").
    notebookId: uuid('notebook_id')
      .notNull()
      .references(() => notebooks.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    colour: text('colour').$type<PaletteColour>().notNull(),
    sortKey: sortKey('sort_key').notNull(),
    ...timestamps(),
    ...softDelete(),
  },
  (table) => [index('sections_notebook_id_idx').on(table.notebookId)],
);
