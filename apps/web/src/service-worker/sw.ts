/**
 * Lemmaboard's service worker: a small script the browser keeps running next to the app. It
 * keeps the app's own files (HTML, JavaScript, CSS, logo) on the device, so Lemmaboard starts
 * without a connection. Notes never pass through it (see rules.ts).
 *
 * Built by scripts/service-worker-build.ts, which fills in the list of files and a version
 * (a fingerprint of all files). A new version is downloaded in the background, then waits
 * until the app asks it to take over ("New version ready: Reload"), so nothing changes in the
 * middle of writing.
 */
import { APP_PAGE, appCacheName, handling, isOldAppCache } from './rules.ts';

// `declare` tells TypeScript that these exist without creating them: `self` is the worker
// itself (not a browser window), and the two constants are put in by the build.
declare const self: ServiceWorkerGlobalScope;
declare const __APP_FILES__: string[];
declare const __APP_VERSION__: string;

const CACHE = appCacheName(__APP_VERSION__);

// Installing: download every file of this version (past the browser's own cache, which may
// still hold an older index.html).
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll(__APP_FILES__.map((file) => new Request(file, { cache: 'reload' }))),
      ),
  );
});

// Taking over: delete the files of earlier versions, and look after the open app at once
// (on the first visit, so the app works offline without reloading once).
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (isOldAppCache(name, CACHE)) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

// The app's "Reload" button: stop waiting and take over now.
self.addEventListener('message', (event) => {
  if ((event.data as { type?: string } | null)?.type === 'skip-waiting') void self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const kind = handling(event.request, self.location.origin);
  if (kind === 'pass') return; // not answered here: the browser asks the network as usual
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(kind === 'app-page' ? APP_PAGE : event.request);
      return cached ?? fetch(event.request);
    })(),
  );
});
