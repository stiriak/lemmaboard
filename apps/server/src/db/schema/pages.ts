import type { PageContent, PaperColour, PaperSize, PaperTemplate } from '@lemmaboard/schema';
import { index, integer, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { softDelete, sortKey, timestamps } from './columns.ts';
import { organisations } from './organisations.ts';
import { sections } from './sections.ts';

/** A page. Its drawing is one JSON document (`content`, see packages/schema/src/page-content.ts). */
export const pages = pgTable(
  'pages',
  {
    id: uuid('id').primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id),
    sectionId: uuid('section_id')
      .notNull()
      .references(() => sections.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    template: text('template').$type<PaperTemplate>().notNull(),
    size: jsonb('size').$type<PaperSize>().notNull(),
    paperColour: text('paper_colour').$type<PaperColour>().notNull().default('auto'),
    sortKey: sortKey('sort_key').notNull(),
    // Stored as it was saved; read it with migratePageContent(), which upgrades old versions.
    content: jsonb('content').$type<PageContent>().notNull(),
    // Goes up by one on every content change; used to detect edits from two devices (Phase 3b).
    revision: integer('revision').notNull().default(1),
    ...timestamps(),
    ...softDelete(),
  },
  (table) => [index('pages_section_id_idx').on(table.sectionId)],
);
