/**
 * Reads the server's settings from environment variables (set in .env / compose.yaml).
 *
 * Every setting is checked once at start-up. If anything is missing or wrong, the
 * server stops with a message that lists every problem, instead of failing later
 * in some unrelated place.
 */
import { fileURLToPath } from 'node:url';
import { emailSchema, newPasswordSchema } from '@lemmaboard/schema';
import { z } from 'zod';

/** "true"/"false" (as text, because environment variables are always text) → boolean. */
const booleanText = z
  .enum(['true', 'false'], { error: 'must be "true" or "false"' })
  .default('false')
  .transform((value) => value === 'true');

function isValidTimezone(name: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

const envSchema = z.object({
  // Database connection, given as separate parts so a password with special
  // characters needs no escaping (it would inside a single URL).
  POSTGRES_HOST: z.string().min(1).default('lemmaboard-db'),
  POSTGRES_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
  POSTGRES_DB: z.string().min(1).default('lemmaboard'),
  POSTGRES_USER: z.string().min(1).default('lemmaboard'),
  POSTGRES_PASSWORD: z.string({ error: 'is required' }).min(1, 'is required'),

  // Where the server listens inside the container.
  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8100),

  // The address people type into the browser, e.g. https://notes.example.org.
  // Used for login cookies, the cross-site check and share links.
  PUBLIC_BASE_URL: z
    .url({ protocol: /^https?$/, error: 'must be a full http:// or https:// address' })
    .default('http://localhost:8100')
    .transform((url) => url.replace(/\/+$/, '')),

  // true when a reverse proxy (Caddy, Traefik, ...) sits in front of Lemmaboard,
  // so the real visitor address is taken from the proxy's headers.
  TRUST_PROXY: booleanText,

  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  BACKUP_DIR: z.string().min(1).default('/backups'),
  UPLOAD_DIR: z.string().min(1).default('/uploads'),
  // The built web app. The default fits both the repo and the Docker image.
  WEB_DIR: z
    .string()
    .min(1)
    .default(fileURLToPath(new URL('../../web/dist', import.meta.url))),
  TZ: z
    .string()
    .default('Europe/Berlin')
    .refine(isValidTimezone, 'is not a known time zone (example: Europe/Berlin)'),

  // The first admin account, created on the very first start (when no user exists yet).
  // Ignored afterwards: change the password in the app.
  ADMIN_EMAIL: emailSchema.optional(),
  ADMIN_PASSWORD: newPasswordSchema.optional(),
});

/** The checked settings, with friendlier names. */
export interface Config {
  database: { host: string; port: number; name: string; user: string; password: string };
  host: string;
  port: number;
  publicBaseUrl: string;
  trustProxy: boolean;
  logLevel: z.infer<typeof envSchema>['LOG_LEVEL'];
  backupDir: string;
  uploadDir: string;
  webDir: string;
  timezone: string;
  /** Only used when the database has no users yet. */
  firstAdmin: { email: string; password: string } | null;
}

/** Thrown when settings are missing or wrong. The message lists every problem. */
export class ConfigError extends Error {}

/** Reads and checks the settings. `env` is normally `process.env`. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  // Treat empty values ("FOO=" in .env) as not set, so defaults apply.
  const cleaned = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ''));
  const result = envSchema.safeParse(cleaned);

  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `  ${issue.path.join('.')} ${issue.message}`,
    );
    throw new ConfigError(`Some settings are missing or wrong:\n${problems.join('\n')}`);
  }

  const e = result.data;
  if ((e.ADMIN_EMAIL === undefined) !== (e.ADMIN_PASSWORD === undefined)) {
    throw new ConfigError(
      'Some settings are missing or wrong:\n  ADMIN_EMAIL and ADMIN_PASSWORD must be set together',
    );
  }
  return {
    database: {
      host: e.POSTGRES_HOST,
      port: e.POSTGRES_PORT,
      name: e.POSTGRES_DB,
      user: e.POSTGRES_USER,
      password: e.POSTGRES_PASSWORD,
    },
    host: e.HOST,
    port: e.PORT,
    publicBaseUrl: e.PUBLIC_BASE_URL,
    trustProxy: e.TRUST_PROXY,
    logLevel: e.LOG_LEVEL,
    backupDir: e.BACKUP_DIR,
    uploadDir: e.UPLOAD_DIR,
    webDir: e.WEB_DIR,
    timezone: e.TZ,
    firstAdmin:
      e.ADMIN_EMAIL !== undefined && e.ADMIN_PASSWORD !== undefined
        ? { email: e.ADMIN_EMAIL, password: e.ADMIN_PASSWORD }
        : null,
  };
}
