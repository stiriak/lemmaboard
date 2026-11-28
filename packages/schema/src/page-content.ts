/**
 * What is drawn on a page: one JSON document per page, with a `schemaVersion`.
 *
 * When old documents would have to change (a field renamed, a unit changed, ...), the version
 * goes up by one and a migration function turns a document of the old version into the new
 * one. `migratePageContent()` runs all needed migrations, so old pages (from the database, a
 * backup or an offline device) always load.
 *
 * Allowing something *new* (a new element type, a new optional field) changes no saved page,
 * so it does not raise the version (owner's decision 2026-11-28, docs/phase-3a-plan.md).
 */
import { z } from 'zod';
import { elementSchema } from './elements.ts';

/** The version this code writes. */
export const PAGE_CONTENT_VERSION = 1;

/** A generous limit (a full page of handwriting is a few thousand strokes). */
export const MAX_ELEMENTS_PER_PAGE = 50_000;

export const pageContentSchema = z.object({
  schemaVersion: z.literal(PAGE_CONTENT_VERSION),
  elements: z.array(elementSchema).max(MAX_ELEMENTS_PER_PAGE),
});

export type PageContent = z.infer<typeof pageContentSchema>;

/** The content of a new, empty page. */
export function emptyPageContent(): PageContent {
  return { schemaVersion: PAGE_CONTENT_VERSION, elements: [] };
}

/**
 * A migration turns a document of version N into version N + 1. The input is only checked
 * loosely (it is old data), the output of the last step is checked with the current schema.
 */
export type PageContentMigration = (document: Record<string, unknown>) => Record<string, unknown>;

/**
 * Migration functions, by the version they start from: `MIGRATIONS[1]` turns version 1 into 2.
 * Empty while there is only version 1. Never change a migration once released; add a new one.
 */
const MIGRATIONS: Readonly<Record<number, PageContentMigration>> = {};

export class PageContentError extends Error {}

/**
 * Runs the migrations from the document's version up to `currentVersion`. Only checks the
 * version, not the rest: that is done by the caller with the current schema.
 * Exported for tests, which use made-up migrations.
 */
export function runMigrations(
  stored: unknown,
  migrations: Readonly<Record<number, PageContentMigration>>,
  currentVersion: number,
): Record<string, unknown> {
  if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) {
    throw new PageContentError('Page content is not a JSON object.');
  }
  let document = stored as Record<string, unknown>;
  const version = document['schemaVersion'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new PageContentError('Page content has no valid schemaVersion.');
  }
  if (version > currentVersion) {
    throw new PageContentError(
      `Page content has version ${version}, but this Lemmaboard only knows up to ${currentVersion}. ` +
        'Update Lemmaboard to open it.',
    );
  }
  for (let from = version; from < currentVersion; from++) {
    const migrate = migrations[from];
    if (!migrate) throw new PageContentError(`No migration from page content version ${from}.`);
    document = { ...migrate(document), schemaVersion: from + 1 };
  }
  return document;
}

/**
 * Brings stored page content of any older version up to the current one and checks it.
 * Throws `PageContentError` for documents that are broken or from a newer Lemmaboard.
 */
export function migratePageContent(stored: unknown): PageContent {
  const document = runMigrations(stored, MIGRATIONS, PAGE_CONTENT_VERSION);
  const result = pageContentSchema.safeParse(document);
  if (!result.success) {
    throw new PageContentError(`Page content is not valid: ${z.prettifyError(result.error)}`);
  }
  return result.data;
}
