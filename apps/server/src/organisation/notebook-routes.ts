/**
 * Notebooks:
 *   POST   /api/v1/notebooks            create (the browser sends the new ID and sort key)
 *   PATCH  /api/v1/notebooks/:id        rename, recolour, reorder, paper defaults, archive
 *   PATCH  /api/v1/notebooks/:id/prefs  the user's own choices: rail label, on the rail, pinned
 *   DELETE /api/v1/notebooks/:id        move to the trash
 */
import {
  DEFAULT_PAPER_COLOUR,
  DEFAULT_PAPER_SIZE,
  DEFAULT_PAPER_TEMPLATE,
  createNotebookSchema,
  idSchema,
  notebookSchema,
  updateNotebookPrefsSchema,
  updateNotebookSchema,
} from '@lemmaboard/schema';
import { eq } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { loggedIn } from '../auth/require-login.ts';
import { notebookUserPrefs, notebooks } from '../db/schema/index.ts';
import { alreadyExists, findNotebook } from './access.ts';
import type { OrganisationRoutesOptions } from './routes.ts';
import { notebookView } from './views.ts';

const params = z.object({ id: idSchema });

export const notebookRoutes: FastifyPluginAsyncZod<OrganisationRoutesOptions> = async (
  app,
  { db },
) => {
  app.post(
    '/api/v1/notebooks',
    { schema: { body: createNotebookSchema, response: { 201: notebookSchema } } },
    async (request, reply) => {
      const { user, organisationId } = loggedIn(request);
      const body = request.body;
      const inserted = await db
        .insert(notebooks)
        .values({
          id: body.id,
          organisationId,
          ownerId: user.id,
          name: body.name,
          colour: body.colour,
          sortKey: body.sortKey,
          defaultTemplate: body.defaultTemplate ?? DEFAULT_PAPER_TEMPLATE,
          defaultSize: body.defaultSize ?? DEFAULT_PAPER_SIZE,
          defaultPaperColour: body.defaultPaperColour ?? DEFAULT_PAPER_COLOUR,
        })
        .onConflictDoNothing()
        .returning({ id: notebooks.id });
      if (inserted.length === 0) throw alreadyExists('A notebook');
      if (body.showOnRail === false) {
        await db
          .insert(notebookUserPrefs)
          .values({ userId: user.id, notebookId: body.id, showOnRail: false });
      }
      return reply.code(201).send(await notebookView(db, user.id, body.id));
    },
  );

  app.patch(
    '/api/v1/notebooks/:id',
    { schema: { params, body: updateNotebookSchema, response: { 200: notebookSchema } } },
    async (request) => {
      const { user, organisationId } = loggedIn(request);
      const { id } = request.params;
      await findNotebook(db, organisationId, id);
      const { archived, ...changes } = request.body;
      await db
        .update(notebooks)
        .set({
          ...changes,
          // `undefined` leaves the column as it is; null clears it.
          archivedAt: archived === undefined ? undefined : archived ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(eq(notebooks.id, id));
      return notebookView(db, user.id, id);
    },
  );

  app.patch(
    '/api/v1/notebooks/:id/prefs',
    { schema: { params, body: updateNotebookPrefsSchema, response: { 200: notebookSchema } } },
    async (request) => {
      const { user, organisationId } = loggedIn(request);
      const { id } = request.params;
      await findNotebook(db, organisationId, id);
      const changes = request.body;
      if (Object.keys(changes).length > 0) {
        // "Upsert": insert the row, or update it if this user already has one for this notebook.
        await db
          .insert(notebookUserPrefs)
          .values({ userId: user.id, notebookId: id, ...changes })
          .onConflictDoUpdate({
            target: [notebookUserPrefs.userId, notebookUserPrefs.notebookId],
            set: changes,
          });
      }
      return notebookView(db, user.id, id);
    },
  );

  app.delete('/api/v1/notebooks/:id', { schema: { params } }, async (request, reply) => {
    const { organisationId } = loggedIn(request);
    const { id } = request.params;
    await findNotebook(db, organisationId, id);
    await db.update(notebooks).set({ deletedAt: new Date() }).where(eq(notebooks.id, id));
    return reply.code(204).send();
  });
};
