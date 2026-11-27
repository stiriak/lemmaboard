/**
 * Finding notebooks, sections and pages for a request.
 *
 * Every lookup is limited to the user's organisation, and something in the trash (or inside a
 * notebook or section in the trash) counts as missing. Both give the same "404 not found", so
 * nobody can find out whether an ID exists in another organisation.
 *
 * Use these in every route before reading or changing anything.
 */
import { and, eq, isNull } from 'drizzle-orm';
import type { Db } from '../db/database.ts';
import { notebooks, pages, sections, tags } from '../db/schema/index.ts';
import { HttpError } from '../http-error.ts';

export function notFound(what: string): HttpError {
  return new HttpError(404, `${what} not found.`);
}

/** A notebook that is not in the trash (it may be archived). */
export async function findNotebook(db: Db, organisationId: string, id: string) {
  const [notebook] = await db
    .select()
    .from(notebooks)
    .where(
      and(
        eq(notebooks.id, id),
        eq(notebooks.organisationId, organisationId),
        isNull(notebooks.deletedAt),
      ),
    );
  if (!notebook) throw notFound('Notebook');
  return notebook;
}

/** A section that is not in the trash, in a notebook that is not in the trash. */
export async function findSection(db: Db, organisationId: string, id: string) {
  const [row] = await db
    .select({ section: sections, notebook: notebooks })
    .from(sections)
    .innerJoin(notebooks, eq(notebooks.id, sections.notebookId))
    .where(
      and(
        eq(sections.id, id),
        eq(sections.organisationId, organisationId),
        isNull(sections.deletedAt),
        isNull(notebooks.deletedAt),
      ),
    );
  if (!row) throw notFound('Section');
  return row;
}

/** A page that is not in the trash, nor inside a section or notebook in the trash. */
export async function findPage(db: Db, organisationId: string, id: string) {
  const [row] = await db
    .select({ page: pages, section: sections, notebook: notebooks })
    .from(pages)
    .innerJoin(sections, eq(sections.id, pages.sectionId))
    .innerJoin(notebooks, eq(notebooks.id, sections.notebookId))
    .where(
      and(
        eq(pages.id, id),
        eq(pages.organisationId, organisationId),
        isNull(pages.deletedAt),
        isNull(sections.deletedAt),
        isNull(notebooks.deletedAt),
      ),
    );
  if (!row) throw notFound('Page');
  return row;
}

export async function findTag(db: Db, organisationId: string, id: string) {
  const [tag] = await db
    .select()
    .from(tags)
    .where(and(eq(tags.id, id), eq(tags.organisationId, organisationId)));
  if (!tag) throw notFound('Tag');
  return tag;
}

/** For `INSERT ... ON CONFLICT DO NOTHING`: nothing inserted means the ID was taken. */
export function alreadyExists(what: string): HttpError {
  return new HttpError(409, `${what} with this ID already exists.`);
}
