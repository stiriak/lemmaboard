/**
 * The service worker's decisions, kept apart from the worker itself so they can be tested:
 * which requests it answers, and which caches are old.
 */

/** Every cache of the app's files starts with this; the rest of the name is the version. */
const PREFIX = 'lemmaboard-app-';

export function appCacheName(version: string): string {
  return PREFIX + version;
}

/** A cache of an earlier version of the app (deleted once the new version runs). */
export function isOldAppCache(name: string, current: string): boolean {
  return name.startsWith(PREFIX) && name !== current;
}

/**
 * - `app-page`: opening an address of the app (e.g. /page/…): always the app's index.html,
 *   from the cache, so the app starts without a connection.
 * - `app-file`: one of the app's own files (JavaScript, CSS, logo): from the cache if it is there.
 * - `pass`: everything else goes to the network untouched, above all the API (/api/…): notes are
 *   never kept by the service worker; they are in the device database (src/local/).
 */
export type Handling = 'app-page' | 'app-file' | 'pass';

export function handling(
  request: { method: string; url: string; mode: string },
  origin: string,
): Handling {
  if (request.method !== 'GET') return 'pass';
  const url = new URL(request.url);
  if (url.origin !== origin || url.pathname.startsWith('/api/')) return 'pass';
  return request.mode === 'navigate' ? 'app-page' : 'app-file';
}

/** Where the cached copy of the app's start page is kept. */
export const APP_PAGE = '/index.html';
