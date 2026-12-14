/**
 * Registers the service worker (src/service-worker/sw.ts) and notices new versions of the app.
 *
 * A new version is downloaded in the background and then waits. The app shows "New version
 * ready" (UpdateBanner.tsx); only when you choose "Reload" does it take over and the page
 * reload. So an update never reloads the page in the middle of writing.
 */
import { create } from 'zustand';

interface UpdateState {
  /** The new version, downloaded and waiting to take over (null: none). */
  waiting: ServiceWorker | null;
}

export const useUpdateState = create<UpdateState>(() => ({ waiting: null }));

/** How often to ask the server for a new version while the app stays open. */
const CHECK_EVERY_MS = 30 * 60 * 1000;

export function registerServiceWorker() {
  // Only in the built app: with `pnpm dev`, Vite reloads changed code by itself.
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    register().catch((error: unknown) =>
      console.warn('Lemmaboard could not start its service worker:', error),
    );
  });
}

async function register() {
  const registration = await navigator.serviceWorker.register('/sw.js');
  // Only an update needs "Reload". On the very first visit nothing was running before, and the
  // worker simply starts looking after the open app.
  const offer = (worker: ServiceWorker | null) => {
    if (worker && navigator.serviceWorker.controller) useUpdateState.setState({ waiting: worker });
  };
  offer(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed') offer(worker);
    });
  });
  // Browsers look for a new sw.js whenever the app is opened; an app left open all day (on a
  // classroom iPad) also looks every half hour.
  setInterval(() => void registration.update().catch(() => undefined), CHECK_EVERY_MS);
}

/** "Reload": the waiting version takes over, then the page reloads with it. */
export function reloadWithNewVersion() {
  const worker = useUpdateState.getState().waiting;
  if (!worker) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), {
    once: true,
  });
  worker.postMessage({ type: 'skip-waiting' });
}
