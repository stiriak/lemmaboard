/**
 * Saving what is drawn on a page:
 *   POST /api/v1/pages/:id/changes   add or remove elements (see packages/schema/src/page-changes.ts)
 *
 * The browser sends changes, not the whole page, so two devices drawing at the same time never
 * overwrite each other. The answer is the page's new revision.
 */
import {
  MAX_ELEMENTS_PER_PAGE,
  PageContentError,
  applyPageChanges,
  idSchema,
  migratePageContent,
  pageChangesRequestSchema,
  pageChangesResponseSchema,
} from '@lemmaboard/schema';
import { eq } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { loggedIn } from '../auth/require-login.ts';
import { pages } from '../db/schema/index.ts';
import { HttpError } from '../http-error.ts';
import { findPage } from './access.ts';
import type { OrganisationRoutesOptions } from './routes.ts';

const params = z.object({ id: idSchema });

/** Long strokes are big (up to a few hundred KB), so allow more than Fastify's default 1 MB. */
const BODY_LIMIT = 5 * 1024 * 1024;

export const pageContentRoutes: FastifyPluginAsyncZod<OrganisationRoutesOptions> = async (
  app,
  { db },
) => {
  app.post(
    '/api/v1/pages/:id/changes',
    {
      bodyLimit: BODY_LIMIT,
      schema: {
        params,
        body: pageChangesRequestSchema,
        response: { 200: pageChangesResponseSchema },
      },
    },
    async (request) => {
      const { organisationId } = loggedIn(request);
      const { id } = request.params;
      // Checks the organisation and the trash; the content itself is read again below.
      await findPage(db, organisationId, id);

      return db.transaction(async (tx) => {
        // "FOR UPDATE" locks the row until the transaction ends: a second request for the same
        // page waits here instead of reading the old content and wiping out the first one's changes.
        const [row] = await tx
          .select({ content: pages.content, revision: pages.revision })
          .from(pages)
          .where(eq(pages.id, id))
          .for('update');
        if (!row) throw new HttpError(404, 'Page not found.');

        let content;
        try {
          content = migratePageContent(row.content);
        } catch (error) {
          if (error instanceof PageContentError) {
            throw new HttpError(500, `This page cannot be changed: ${error.message}`);
          }
          throw error;
        }

        const changed = applyPageChanges(content, request.body.changes);
        if (changed.elements.length > MAX_ELEMENTS_PER_PAGE) {
          throw new HttpError(413, 'This page is full. Please continue on a new page.');
        }
        const revision = row.revision + 1;
        await tx
          .update(pages)
          .set({ content: changed, revision, updatedAt: new Date() })
          .where(eq(pages.id, id));
        return { revision };
      });
    },
  );
};
