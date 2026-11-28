/**
 * All routes for notebooks, sections, pages, tags, the trash and settings.
 * Every one of them needs a logged-in user (the hook below), and every database query
 * is limited to the user's organisation (see access.ts).
 *
 *   GET /api/v1/tree   everything the navigation needs, in one answer
 */
import { treeSchema } from '@lemmaboard/schema';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { loggedIn, type RequireLogin } from '../auth/require-login.ts';
import type { Db } from '../db/database.ts';
import { notebookRoutes } from './notebook-routes.ts';
import { pageContentRoutes } from './page-content-routes.ts';
import { pageRoutes } from './page-routes.ts';
import { sectionRoutes } from './section-routes.ts';
import { settingsRoutes } from './settings-routes.ts';
import { tagRoutes } from './tag-routes.ts';
import { trashRoutes } from './trash-routes.ts';
import { loadTree } from './views.ts';

export interface OrganisationRoutesOptions {
  db: Db;
  requireLogin: RequireLogin;
}

export const organisationRoutes: FastifyPluginAsyncZod<OrganisationRoutesOptions> = async (
  app,
  options,
) => {
  // Inside this plugin, every route needs a login.
  app.addHook('preHandler', options.requireLogin);

  app.get('/api/v1/tree', { schema: { response: { 200: treeSchema } } }, async (request) => {
    const { user, organisationId } = loggedIn(request);
    return loadTree(options.db, organisationId, user.id);
  });

  await app.register(notebookRoutes, options);
  await app.register(sectionRoutes, options);
  await app.register(pageRoutes, options);
  await app.register(pageContentRoutes, options);
  await app.register(tagRoutes, options);
  await app.register(trashRoutes, options);
  await app.register(settingsRoutes, options);
};
