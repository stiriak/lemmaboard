import { chmod, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { loadConfig } from '../config.ts';
import type { Database } from '../db/database.ts';
import { createMigratedTestDatabase } from '../testing/pglite-database.ts';

let backupDir: string;
let database: Database;

beforeEach(async () => {
  backupDir = await mkdtemp(join(tmpdir(), 'lemmaboard-backups-'));
  database = await createMigratedTestDatabase();
});

afterEach(async () => {
  await chmod(backupDir, 0o755).catch(() => {});
  await rm(backupDir, { recursive: true, force: true });
  await database.close();
});

async function getHealth(dir: string, db: Database = database) {
  const config = loadConfig({ POSTGRES_PASSWORD: 'unused', BACKUP_DIR: dir });
  const app = await buildApp({ config, database: db, logger: false });
  const response = await app.inject({ method: 'GET', url: '/api/health' });
  await app.close();
  return { code: response.statusCode, body: response.json() };
}

describe('GET /api/health', () => {
  it('is ok when the database works and the backup folder is writable', async () => {
    const { code, body } = await getHealth(backupDir);
    expect(code).toBe(200);
    expect(body.status).toBe('ok');
  });

  it('is degraded (but still 200) when the backup folder is missing', async () => {
    const { code, body } = await getHealth(join(backupDir, 'does-not-exist'));
    expect(code).toBe(200);
    expect(body.status).toBe('degraded');
    expect(body.checks.backups.message).toContain('not writable');
  });

  it.skipIf(process.getuid?.() === 0)(
    'is degraded when the backup folder is read-only',
    async () => {
      await chmod(backupDir, 0o555);
      const { body } = await getHealth(backupDir);
      expect(body.status).toBe('degraded');
    },
  );

  it('returns 503 when the database cannot be reached', async () => {
    const broken: Database = {
      ...database,
      ping: () => Promise.reject(new Error('connection refused')),
    };
    const { code, body } = await getHealth(backupDir, broken);
    expect(code).toBe(503);
    expect(body.status).toBe('error');
    expect(body.checks.database.message).toContain('connection refused');
  });
});
