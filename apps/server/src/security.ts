/**
 * Protection that applies to the whole server:
 * - security headers (helmet), including a strict Content-Security-Policy that only
 *   allows files from Lemmaboard itself (no CDNs, no outside fonts or trackers);
 * - the Origin check against cross-site requests;
 * - the limit on login attempts.
 */
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Config } from './config.ts';
import { HttpError } from './http-error.ts';

/** Route setting for login and password checks: 10 attempts per minute per IP address. */
export const attemptLimit = { rateLimit: { max: 10, timeWindow: '1 minute' } };

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export async function registerSecurity(app: FastifyInstance, config: Config): Promise<void> {
  const https = config.publicBaseUrl.startsWith('https://');

  await app.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        connectSrc: ["'self'"],
        fontSrc: ["'self'", 'data:'],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        objectSrc: ["'none'"],
        scriptSrc: ["'self'"],
        scriptSrcAttr: ["'none'"],
        // Inline styles are needed by UI libraries (e.g. MathLive later); they cannot run code.
        styleSrc: ["'self'", "'unsafe-inline'"],
        // Only over HTTPS: on http://192.168.x.x this would break loading on a tablet.
        upgradeInsecureRequests: https ? [] : null,
      },
    },
    // Tell browsers to always use HTTPS for this site, but only if it is served over HTTPS.
    strictTransportSecurity: https,
  });

  // `global: false`: only routes with a `rateLimit` setting (see attemptLimit) are limited.
  // With TRUST_PROXY=true, request.ip is the visitor's address from the reverse proxy.
  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: (_request, context) => ({
      statusCode: 429,
      error: 'Too Many Requests',
      message: `Too many attempts. Please wait ${context.after} and try again.`,
    }),
  });

  const expectedOrigin = new URL(config.publicBaseUrl).origin;
  app.addHook('onRequest', async (request) => checkOrigin(request, expectedOrigin));
}

/**
 * Cross-site request protection. Browsers add an `Origin` header to every request that
 * can change data. If it is not our own address, another website is trying to act with
 * the user's login cookie, so we refuse. Requests without Origin (scripts, curl) are
 * refused too; the planner integration (Phase 9) will use API keys on separate routes.
 */
function checkOrigin(request: FastifyRequest, expectedOrigin: string): void {
  if (SAFE_METHODS.has(request.method)) return;
  const origin = request.headers.origin;
  if (origin === expectedOrigin) return;

  request.log.warn({ origin, expectedOrigin }, 'Request refused: wrong Origin');
  throw new HttpError(
    403,
    `This request came from ${origin ?? 'an unknown page'}, but Lemmaboard is set up for ` +
      `${expectedOrigin}. If you opened Lemmaboard under another address, set PUBLIC_BASE_URL to it.`,
  );
}
