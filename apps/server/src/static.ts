/**
 * Serves the built web app (apps/web/dist) from the same server as the API, so there is
 * only one container and one address. Any app address such as /settings/password gets
 * index.html, and React then shows the right screen ("single-page app").
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import fastifyStatic from '@fastify/static';
import type { FastifyInstance } from 'fastify';

export async function registerWebApp(app: FastifyInstance, webDir: string): Promise<void> {
  if (!existsSync(join(webDir, 'index.html'))) {
    // Normal while developing with `pnpm dev` (Vite serves the app then).
    app.log.warn(`No web app found in ${webDir}; only the API is available.`);
    return;
  }

  await app.register(fastifyStatic, {
    root: webDir,
    // Files in assets/ have a content hash in their name (index-BBW-kWyu.js), so browsers
    // may keep them for a year. Everything else (index.html) is checked on every visit,
    // so an update shows up right away.
    cacheControl: false, // we set Cache-Control ourselves, just below
    setHeaders: (reply, path) => {
      const immutable = path.startsWith(join(webDir, 'assets'));
      reply.header('Cache-Control', immutable ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  });

  app.setNotFoundHandler((request, reply) => {
    const wantsPage =
      request.method === 'GET' &&
      !request.url.startsWith('/api/') &&
      (request.headers.accept ?? '').includes('text/html');
    if (wantsPage) {
      return reply.header('Cache-Control', 'no-cache').sendFile('index.html');
    }
    return reply.code(404).send({ statusCode: 404, error: 'Not Found', message: 'Not found.' });
  });
}
