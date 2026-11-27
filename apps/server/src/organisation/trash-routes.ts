/**
 * "Recently deleted":
 *   GET    /api/v1/trash                       what is in the trash, newest first
 *   POST   /api/v1/trash/:kind/:id/restore     put it back where it was
 *   DELETE /api/v1/trash/:kind/:id             delete for good (with everything inside it)
 *
 * Deleting a notebook or section only marks that one row. What is inside stays unmarked and
 * comes back with it. So the list shows notebooks, sections whose notebook is not deleted, and
 * pages whose section and notebook are not deleted. Nothing is removed automatically.
 */
import {
  idSchema,
  trashItemSchema,
  trashKindSchema,
  type TrashItem,
  type TrashKind,
} from '@lemmaboard/schema';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { loggedIn } from '../auth/require-login.ts';
import type { Db } from '../db/database.ts';
import { notebooks, pages, sections } from '../db/schema/index.ts';
import { notFound } from './access.ts';
import type { OrganisationRoutesOptions } from './routes.ts';

const itemParams = z.object({ kind: trashKindSchema, id: idSchema });

async function listTrash(db: Db, organisationId: string): Promise<TrashItem[]> {
  const deletedNotebooks = await db
    .select({ id: notebooks.id, name: notebooks.name, deletedAt: notebooks.deletedAt })
    .from(notebooks)
    .where(and(eq(notebooks.organisationId, organisationId), isNotNull(notebooks.deletedAt)));

  const deletedSections = await db
    .select({
      id: sections.id,
      name: sections.name,
      deletedAt: sections.deletedAt,
      notebookName: notebooks.name,
    })
    .from(sections)
    .innerJoin(notebooks, eq(notebooks.id, sections.notebookId))
    .where(
      and(
        eq(sections.organisationId, organisationId),
        isNotNull(sections.deletedAt),
        isNull(notebooks.deletedAt),
      ),
    );

  const deletedPages = await db
    .select({
      id: pages.id,
      name: pages.title,
      deletedAt: pages.deletedAt,
      notebookName: notebooks.name,
      sectionName: sections.name,
    })
    .from(pages)
    .innerJoin(sections, eq(sections.id, pages.sectionId))
    .innerJoin(notebooks, eq(notebooks.id, sections.notebookId))
    .where(
      and(
        eq(pages.organisationId, organisationId),
        isNotNull(pages.deletedAt),
        isNull(sections.deletedAt),
        isNull(notebooks.deletedAt),
      ),
    );

  const items: TrashItem[] = [
    ...deletedNotebooks.map((row) => ({
      kind: 'notebook' as const,
      id: row.id,
      name: row.name,
      location: '',
      deletedAt: row.deletedAt!.toISOString(),
    })),
    ...deletedSections.map((row) => ({
      kind: 'section' as const,
      id: row.id,
      name: row.name,
      location: row.notebookName,
      deletedAt: row.deletedAt!.toISOString(),
    })),
    ...deletedPages.map((row) => ({
      kind: 'page' as const,
      id: row.id,
      name: row.name,
      location: `${row.notebookName} › ${row.sectionName}`,
      deletedAt: row.deletedAt!.toISOString(),
    })),
  ];
  // ISO dates sort correctly as text; newest first.
  return items.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

/** Throws 404 unless the item is in the list above (deleted, and its parents are not). */
async function findInTrash(db: Db, organisationId: string, kind: TrashKind, id: string) {
  const items = await listTrash(db, organisationId);
  if (!items.some((item) => item.kind === kind && item.id === id)) {
    throw notFound('Deleted item');
  }
}

const tables = { notebook: notebooks, section: sections, page: pages } as const;

export const trashRoutes: FastifyPluginAsyncZod<OrganisationRoutesOptions> = async (
  app,
  { db },
) => {
  app.get(
    '/api/v1/trash',
    { schema: { response: { 200: z.array(trashItemSchema) } } },
    async (request) => listTrash(db, loggedIn(request).organisationId),
  );

  app.post(
    '/api/v1/trash/:kind/:id/restore',
    { schema: { params: itemParams } },
    async (request, reply) => {
      const { organisationId } = loggedIn(request);
      const { kind, id } = request.params;
      await findInTrash(db, organisationId, kind, id);
      const table = tables[kind];
      await db.update(table).set({ deletedAt: null }).where(eq(table.id, id));
      return reply.code(204).send();
    },
  );

  app.delete(
    '/api/v1/trash/:kind/:id',
    { schema: { params: itemParams } },
    async (request, reply) => {
      const { organisationId } = loggedIn(request);
      const { kind, id } = request.params;
      await findInTrash(db, organisationId, kind, id);
      // What is inside (sections, pages, their tags and prefs) goes too: the tables use
      // ON DELETE CASCADE.
      const table = tables[kind];
      await db.delete(table).where(eq(table.id, id));
      return reply.code(204).send();
    },
  );
};
