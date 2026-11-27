/**
 * Sections:
 *   POST   /api/v1/sections       create in a notebook
 *   PATCH  /api/v1/sections/:id   rename, recolour, reorder
 *   DELETE /api/v1/sections/:id   move to the trash (its pages go with it)
 */
import {
  createSectionSchema,
  idSchema,
  sectionSchema,
  updateSectionSchema,
} from '@lemmaboard/schema';
import { eq } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { loggedIn } from '../auth/require-login.ts';
import { sections } from '../db/schema/index.ts';
import { alreadyExists, findNotebook, findSection } from './access.ts';
import type { OrganisationRoutesOptions } from './routes.ts';
import { toSection } from './views.ts';

const params = z.object({ id: idSchema });

export const sectionRoutes: FastifyPluginAsyncZod<OrganisationRoutesOptions> = async (
  app,
  { db },
) => {
  app.post(
    '/api/v1/sections',
    { schema: { body: createSectionSchema, response: { 201: sectionSchema } } },
    async (request, reply) => {
      const { organisationId } = loggedIn(request);
      const body = request.body;
      await findNotebook(db, organisationId, body.notebookId);
      const [section] = await db
        .insert(sections)
        .values({ ...body, organisationId })
        .onConflictDoNothing()
        .returning();
      if (!section) throw alreadyExists('A section');
      return reply.code(201).send(toSection(section));
    },
  );

  app.patch(
    '/api/v1/sections/:id',
    { schema: { params, body: updateSectionSchema, response: { 200: sectionSchema } } },
    async (request) => {
      const { organisationId } = loggedIn(request);
      const { id } = request.params;
      await findSection(db, organisationId, id);
      const [section] = await db
        .update(sections)
        .set({ ...request.body, updatedAt: new Date() })
        .where(eq(sections.id, id))
        .returning();
      return toSection(section!);
    },
  );

  app.delete('/api/v1/sections/:id', { schema: { params } }, async (request, reply) => {
    const { organisationId } = loggedIn(request);
    const { id } = request.params;
    await findSection(db, organisationId, id);
    await db.update(sections).set({ deletedAt: new Date() }).where(eq(sections.id, id));
    return reply.code(204).send();
  });
};
