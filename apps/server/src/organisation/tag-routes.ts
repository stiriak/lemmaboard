/**
 * Tags:
 *   POST   /api/v1/tags       create (names are unique per organisation, ignoring upper/lower case)
 *   PATCH  /api/v1/tags/:id   rename, recolour
 *   DELETE /api/v1/tags/:id   delete for good (removes it from every page; pages are not changed otherwise)
 *
 * The list of tags comes with GET /api/v1/tree.
 */
import { createTagSchema, idSchema, tagSchema, updateTagSchema } from '@lemmaboard/schema';
import { and, eq, ne, sql } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { loggedIn } from '../auth/require-login.ts';
import type { Db } from '../db/database.ts';
import { tags } from '../db/schema/index.ts';
import { HttpError } from '../http-error.ts';
import { alreadyExists, findTag } from './access.ts';
import type { OrganisationRoutesOptions } from './routes.ts';
import { toTag } from './views.ts';

const params = z.object({ id: idSchema });

/** Refuses a name that another tag of the organisation already has. */
async function checkNameFree(db: Db, organisationId: string, name: string, exceptId?: string) {
  const [existing] = await db
    .select({ id: tags.id })
    .from(tags)
    .where(
      and(
        eq(tags.organisationId, organisationId),
        eq(sql`lower(${tags.name})`, name.toLowerCase()),
        exceptId ? ne(tags.id, exceptId) : undefined,
      ),
    );
  if (existing) throw new HttpError(409, `A tag called "${name}" already exists.`);
}

export const tagRoutes: FastifyPluginAsyncZod<OrganisationRoutesOptions> = async (app, { db }) => {
  app.post(
    '/api/v1/tags',
    { schema: { body: createTagSchema, response: { 201: tagSchema } } },
    async (request, reply) => {
      const { organisationId } = loggedIn(request);
      const body = request.body;
      await checkNameFree(db, organisationId, body.name);
      const [tag] = await db
        .insert(tags)
        .values({ ...body, organisationId })
        .onConflictDoNothing()
        .returning();
      if (!tag) throw alreadyExists('A tag');
      return reply.code(201).send(toTag(tag));
    },
  );

  app.patch(
    '/api/v1/tags/:id',
    { schema: { params, body: updateTagSchema, response: { 200: tagSchema } } },
    async (request) => {
      const { organisationId } = loggedIn(request);
      const { id } = request.params;
      const existing = await findTag(db, organisationId, id);
      const changes = request.body;
      if (changes.name !== undefined) await checkNameFree(db, organisationId, changes.name, id);
      if (Object.keys(changes).length === 0) return toTag(existing);
      const [tag] = await db.update(tags).set(changes).where(eq(tags.id, id)).returning();
      return toTag(tag!);
    },
  );

  app.delete('/api/v1/tags/:id', { schema: { params } }, async (request, reply) => {
    const { organisationId } = loggedIn(request);
    const { id } = request.params;
    await findTag(db, organisationId, id);
    // The links to pages (page_tags) are deleted with it by the database ("cascade").
    await db.delete(tags).where(eq(tags.id, id));
    return reply.code(204).send();
  });
};
