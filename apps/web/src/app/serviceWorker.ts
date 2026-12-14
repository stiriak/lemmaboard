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

function offerUpdate(worker: ServiceWorker) {
  useUpdateState.setState({ waiting: worker });
}

async function register() {
  const registration = await navigator.serviceWorker.register('/sw.js');
  // (Browsers always give one; the browser tests switch service workers off, and then do not.)
  if (!(registration as ServiceWorkerRegistration | undefined)) return;
  // Only an update needs "Reload": a new version while another one is already running. On the
  // very first visit nothing was running before, and the worker simply starts looking after the
  // open app. (Decided when the download starts: by the time it is installed, Safari may already
  // say the page is looked after, by this same first worker.)
  if (registration.waiting && registration.active) offerUpdate(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    if (!worker || !registration.active) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') offerUpdate(worker);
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
