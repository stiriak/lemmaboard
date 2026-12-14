/**
 * Whether Lemmaboard's server can be reached right now, for the "Offline" status.
 *
 * Not simply the browser's `navigator.onLine`: that only says whether a network is there (on
 * bad school Wi-Fi it says "online" while the server cannot be reached, and on a computer with
 * no network it says "offline" even when Lemmaboard runs on that computer). So:
 * - a request that cannot reach the server, or the browser going offline (airplane mode),
 *   means "not reachable";
 * - any answer from the server means "reachable";
 * - when the browser says it is online again, the server is asked at once (/api/health).
 */
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';

const connection = createStore(() => ({ reachable: true }));

/** Called by api() after every request. */
export function noteReachable(reachable: boolean) {
  if (connection.getState().reachable !== reachable) connection.setState({ reachable });
}

export function useServerReachable(): boolean {
  return useStore(connection, (state) => state.reachable);
}

// (Only in the browser: the unit tests run without one.)
if (typeof window !== 'undefined') {
  window.addEventListener('offline', () => noteReachable(false));
  window.addEventListener('online', () => {
    fetch('/api/health', { cache: 'no-store' }).then(
      () => noteReachable(true),
      () => noteReachable(false),
    );
  });
}
