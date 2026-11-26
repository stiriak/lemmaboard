/**
 * GET /api/health: is the server working?
 *
 * Docker calls this every few seconds (see the health check in the Dockerfile).
 * - database unreachable → HTTP 503, Docker marks the container "unhealthy";
 * - backup folder missing or not writable → still HTTP 200 (notes still work), but
 *   status "degraded", so the app can show a warning (spec: Backup and restore).
 */
import { access, constants } from 'node:fs/promises';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { describeDatabaseError, type Database } from '../db/database.ts';

const checkSchema = z.object({ ok: z.boolean(), message: z.string().optional() });
const healthSchema = z.object({
  status: z.enum(['ok', 'degraded', 'error']),
  checks: z.object({ database: checkSchema, backups: checkSchema }),
});

export interface HealthOptions {
  database: Database;
  backupDir: string;
}

type Check = z.infer<typeof checkSchema>;

async function checkDatabase(database: Database): Promise<Check> {
  try {
    await database.ping();
    return { ok: true };
  } catch (error) {
    return { ok: false, message: `Database not reachable: ${describeDatabaseError(error)}` };
  }
}

async function checkBackupDir(dir: string): Promise<Check> {
  try {
    await access(dir, constants.W_OK);
    return { ok: true };
  } catch {
    return { ok: false, message: `Backup folder ${dir} is missing or not writable` };
  }
}

export const healthRoutes: FastifyPluginAsyncZod<HealthOptions> = async (app, options) => {
  app.get(
    '/api/health',
    { schema: { response: { 200: healthSchema, 503: healthSchema } } },
    async (_request, reply) => {
      const [database, backups] = await Promise.all([
        checkDatabase(options.database),
        checkBackupDir(options.backupDir),
      ]);
      const status = !database.ok ? 'error' : backups.ok ? 'ok' : 'degraded';
      return reply.code(database.ok ? 200 : 503).send({ status, checks: { database, backups } });
    },
  );
};
