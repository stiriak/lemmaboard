/**
 * Pages:
 *   GET    /api/v1/pages/:id         one page with its content (for /page/<id> links)
 *   POST   /api/v1/pages             create in a section (paper defaults from the notebook)
 *   PATCH  /api/v1/pages/:id         rename, reorder, move to another section, paper, favourite
 *   POST   /api/v1/pages/:id/opened  remember it as opened (recent pages, last page of the notebook)
 *   PUT    /api/v1/pages/:id/tags    set its tags
 *   DELETE /api/v1/pages/:id         move to the trash
 */
import {
  PageContentError,
  createPageSchema,
  emptyPageContent,
  idSchema,
  migratePageContent,
  pageSchema,
  pageSummarySchema,
  paperForNewPage,
  setPageTagsSchema,
  updatePageSchema,
} from '@lemmaboard/schema';
import { and, eq, inArray } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { loggedIn } from '../auth/require-login.ts';
import { notebookUserPrefs, pageTags, pageUserPrefs, pages, tags } from '../db/schema/index.ts';
import { HttpError } from '../http-error.ts';
import { alreadyExists, findPage, findSection } from './access.ts';
import { readSettings } from './settings-routes.ts';
import type { OrganisationRoutesOptions } from './routes.ts';
import { pageSummaryView } from './views.ts';

const params = z.object({ id: idSchema });

export const pageRoutes: FastifyPluginAsyncZod<OrganisationRoutesOptions> = async (app, { db }) => {
  app.get(
    '/api/v1/pages/:id',
    { schema: { params, response: { 200: pageSchema } } },
    async (request) => {
      const { user, organisationId } = loggedIn(request);
      const { id } = request.params;
      const { page, notebook } = await findPage(db, organisationId, id);
      let content;
      try {
        content = migratePageContent(page.content);
      } catch (error) {
        // Stored content that cannot be read is a server-side problem, not the browser's.
        if (error instanceof PageContentError) {
          request.log.error({ pageId: id, error: error.message }, 'unreadable page content');
          throw new HttpError(500, `This page cannot be opened: ${error.message}`);
        }
        throw error;
      }
      const summary = await pageSummaryView(db, user.id, id);
      return { ...summary, notebookId: notebook.id, content, revision: page.revision };
    },
  );

  app.post(
    '/api/v1/pages',
    { schema: { body: createPageSchema, response: { 201: pageSummarySchema } } },
    async (request, reply) => {
      const { user, organisationId } = loggedIn(request);
      const body = request.body;
      const { notebook } = await findSection(db, organisationId, body.sectionId);
      // Paper not given: from the notebook, or the user's own (Settings → Paper).
      const paper = paperForNewPage(notebook, (await readSettings(db, user.id)).newPagePaper);
      const inserted = await db
        .insert(pages)
        .values({
          id: body.id,
          organisationId,
          sectionId: body.sectionId,
          title: body.title,
          sortKey: body.sortKey,
          template: body.template ?? paper.template,
          size: body.size ?? paper.size,
          paperColour: body.paperColour ?? paper.colour,
          content: emptyPageContent(),
        })
        .onConflictDoNothing()
        .returning({ id: pages.id });
      if (inserted.length === 0) throw alreadyExists('A page');
      return reply.code(201).send(await pageSummaryView(db, user.id, body.id));
    },
  );

  app.patch(
    '/api/v1/pages/:id',
    { schema: { params, body: updatePageSchema, response: { 200: pageSummarySchema } } },
    async (request) => {
      const { user, organisationId } = loggedIn(request);
      const { id } = request.params;
      await findPage(db, organisationId, id);
      const { favourite, ...changes } = request.body;
      // Moving: the new section must exist in the same organisation (and not be in the trash).
      if (changes.sectionId) await findSection(db, organisationId, changes.sectionId);
      await db
        .update(pages)
        .set({ ...changes, updatedAt: new Date() })
        .where(eq(pages.id, id));
      if (favourite !== undefined) {
        await db
          .insert(pageUserPrefs)
          .values({ userId: user.id, pageId: id, favourite })
          .onConflictDoUpdate({
            target: [pageUserPrefs.userId, pageUserPrefs.pageId],
            set: { favourite },
          });
      }
      return pageSummaryView(db, user.id, id);
    },
  );

  app.post('/api/v1/pages/:id/opened', { schema: { params } }, async (request, reply) => {
    const { user, organisationId } = loggedIn(request);
    const { id } = request.params;
    const { notebook } = await findPage(db, organisationId, id);
    const now = new Date();
    await db
      .insert(pageUserPrefs)
      .values({ userId: user.id, pageId: id, lastOpenedAt: now })
      .onConflictDoUpdate({
        target: [pageUserPrefs.userId, pageUserPrefs.pageId],
        set: { lastOpenedAt: now },
      });
    // Reopening the notebook later goes back to this page.
    await db
      .insert(notebookUserPrefs)
      .values({ userId: user.id, notebookId: notebook.id, lastPageId: id, lastOpenedAt: now })
      .onConflictDoUpdate({
        target: [notebookUserPrefs.userId, notebookUserPrefs.notebookId],
        set: { lastPageId: id, lastOpenedAt: now },
      });
    return reply.code(204).send();
  });

  app.put(
    '/api/v1/pages/:id/tags',
    { schema: { params, body: setPageTagsSchema, response: { 200: pageSummarySchema } } },
    async (request) => {
      const { user, organisationId } = loggedIn(request);
      const { id } = request.params;
      await findPage(db, organisationId, id);
      const tagIds = [...new Set(request.body.tagIds)];
      if (tagIds.length > 0) {
        const known = await db
          .select({ id: tags.id })
          .from(tags)
          .where(and(eq(tags.organisationId, organisationId), inArray(tags.id, tagIds)));
        if (known.length !== tagIds.length) throw new HttpError(400, 'Unknown tag.');
      }
      // Replace the page's tags in one transaction, so it never has half of them.
      await db.transaction(async (tx) => {
        await tx.delete(pageTags).where(eq(pageTags.pageId, id));
        if (tagIds.length > 0) {
          await tx.insert(pageTags).values(tagIds.map((tagId) => ({ pageId: id, tagId })));
        }
      });
      return pageSummaryView(db, user.id, id);
    },
  );

  app.delete('/api/v1/pages/:id', { schema: { params } }, async (request, reply) => {
    const { organisationId } = loggedIn(request);
    const { id } = request.params;
    await findPage(db, organisationId, id);
    await db.update(pages).set({ deletedAt: new Date() }).where(eq(pages.id, id));
    return reply.code(204).send();
  });
};
