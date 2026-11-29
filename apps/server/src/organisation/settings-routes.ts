/**
 * The user's settings stored on the server:
 *   GET /api/v1/settings                 all of them
 *   PUT /api/v1/settings/shared-layout   "Use on all my devices": saves this device's layout
 *   PUT /api/v1/settings/tools           pens, pencil, highlighter, eraser (Menu → Pens, toolbar)
 *   PUT /api/v1/settings/new-page-paper  where new pages get their paper, part by part
 *
 * Settings that only concern one device (the layout, the theme) are kept in the browser;
 * see packages/schema/src/layout.ts for how the shared layout reaches other devices.
 */
import {
  layoutSettingsSchema,
  newPagePaperSchema,
  sharedLayoutSchema,
  toolsSettingsSchema,
  upgradeUserSettings,
  userSettingsSchema,
} from '@lemmaboard/schema';
import { eq } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { loggedIn } from '../auth/require-login.ts';
import type { Db } from '../db/database.ts';
import { users } from '../db/schema/index.ts';
import type { OrganisationRoutesOptions } from './routes.ts';

export async function readSettings(db: Db, userId: string) {
  const [row] = await db
    .select({ settings: users.settings })
    .from(users)
    .where(eq(users.id, userId));
  // Older stored forms are brought up to date first. Anything that still does not fit the
  // schema is dropped rather than breaking the app.
  const parsed = userSettingsSchema.safeParse(upgradeUserSettings(row?.settings ?? {}));
  return parsed.success ? parsed.data : {};
}

export const settingsRoutes: FastifyPluginAsyncZod<OrganisationRoutesOptions> = async (
  app,
  { db },
) => {
  app.get(
    '/api/v1/settings',
    { schema: { response: { 200: userSettingsSchema } } },
    async (request) => readSettings(db, loggedIn(request).user.id),
  );

  app.put(
    '/api/v1/settings/shared-layout',
    {
      schema: {
        body: z.object({ layout: layoutSettingsSchema }),
        response: { 200: sharedLayoutSchema },
      },
    },
    async (request) => {
      const { user } = loggedIn(request);
      // The server's clock decides the time, so all devices compare against the same clock.
      const sharedLayout = { layout: request.body.layout, savedAt: new Date().toISOString() };
      const settings = { ...(await readSettings(db, user.id)), sharedLayout };
      await db.update(users).set({ settings }).where(eq(users.id, user.id));
      return sharedLayout;
    },
  );

  app.put(
    '/api/v1/settings/tools',
    { schema: { body: toolsSettingsSchema, response: { 200: toolsSettingsSchema } } },
    async (request) => {
      const { user } = loggedIn(request);
      const tools = request.body;
      // The old default pen is in `tools` now (the browser took it over): it goes.
      const settings = { ...(await readSettings(db, user.id)), tools, pen: undefined };
      await db.update(users).set({ settings }).where(eq(users.id, user.id));
      return tools;
    },
  );

  app.put(
    '/api/v1/settings/new-page-paper',
    { schema: { body: newPagePaperSchema, response: { 200: newPagePaperSchema } } },
    async (request) => {
      const { user } = loggedIn(request);
      const newPagePaper = request.body;
      const settings = { ...(await readSettings(db, user.id)), newPagePaper };
      await db.update(users).set({ settings }).where(eq(users.id, user.id));
      return newPagePaper;
    },
  );
};
