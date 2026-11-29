/**
 * Saves what is drawn: collects the changes of each page (new strokes, undo, redo) and sends
 * them to the server shortly after the pen is lifted.
 *
 * - Changes wait here until the server has them ("unsaved"). The page shows the saved content
 *   with the unsaved changes applied on top, so nothing disappears while it is on its way.
 * - Sending waits 0.5 s after the last change, so quick writing becomes one request.
 * - Network problems are retried with growing pauses, forever; changes are only dropped when
 *   the server says they can never be saved (invalid, page full, page gone).
 * - It lives outside React, so leaving a page does not stop its changes from being saved.
 *
 * Phase 3b replaces "wait here" with saving on the device first (offline).
 */
import type { PageChange } from '@lemmaboard/schema';
import { createStore } from 'zustand/vanilla';
import { ApiError } from '../../api/client.ts';

export type SaveStatus = 'saved' | 'saving' | 'retrying';

export interface PageSaveState {
  /** Changes the server does not have yet, oldest first. */
  unsaved: readonly PageChange[];
  status: SaveStatus;
  /** Why changes were dropped (the server refused them for good); cleared by the next save. */
  error?: string;
  /**
   * The changes saved last, with the page revision the server gave them. The saved copy of the
   * page (`saved` below) is updated a moment later than this store (React Query tells React
   * on its next tick), so for that moment the page showed neither: strokes flickered away and
   * the lasso lost pasted strokes from its selection. They are shown until the copy has caught
   * up (see `shownChanges`).
   */
  sent?: { changes: readonly PageChange[]; revision: number };
}

/**
 * The changes to show on top of the saved copy of a page (at `revision`): the ones saved last
 * if the copy does not have them yet, then the unsaved ones. Showing a change twice is harmless
 * (every change is safe to repeat).
 */
export function shownChanges(
  state: Pick<PageSaveState, 'unsaved' | 'sent'>,
  revision: number,
): readonly PageChange[] {
  const { sent, unsaved } = state;
  return sent && revision < sent.revision ? [...sent.changes, ...unsaved] : unsaved;
}

export interface SaverDeps {
  send(pageId: string, changes: readonly PageChange[]): Promise<{ revision: number }>;
  /** The server has these changes now: put them into the saved copy of the page. */
  saved(pageId: string, changes: readonly PageChange[], revision: number): void;
  /** False while other changes are still on their way (e.g. creating this very page). */
  mayStart(): boolean;
}

/** Wait this long after the last change before sending. */
export const SEND_DELAY_MS = 500;
/** Pauses between retries after a failure; the last one repeats. */
export const RETRY_DELAYS_MS = [1000, 2000, 5000, 10_000, 30_000];
/** At most this many changes per request (long strokes are big). */
export const CHANGES_PER_REQUEST = 50;
/** "Page not found" may only mean "not created on the server yet": retry this often first. */
const NOT_FOUND_RETRIES = 5;
const WAIT_FOR_OTHERS_MS = 300;

const EMPTY: PageSaveState = { unsaved: [], status: 'saved' };

export function createPageSaver(deps: SaverDeps) {
  const store = createStore<Record<string, PageSaveState>>(() => ({}));
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const sending = new Set<string>();
  const failures = new Map<string, number>();

  const get = (pageId: string) => store.getState()[pageId] ?? EMPTY;
  const set = (pageId: string, change: Partial<PageSaveState>) =>
    store.setState({ [pageId]: { ...get(pageId), ...change } });

  function schedule(pageId: string, delay: number) {
    clearTimeout(timers.get(pageId));
    timers.set(
      pageId,
      setTimeout(() => void send(pageId), delay),
    );
  }

  async function send(pageId: string) {
    timers.delete(pageId);
    if (sending.has(pageId)) return; // the running request schedules the next one
    const batch = get(pageId).unsaved.slice(0, CHANGES_PER_REQUEST);
    if (batch.length === 0) return;
    if (!deps.mayStart()) {
      schedule(pageId, WAIT_FOR_OTHERS_MS);
      return;
    }

    sending.add(pageId);
    try {
      const { revision } = await deps.send(pageId, batch);
      failures.delete(pageId);
      // New changes may have arrived meanwhile: remove only the ones that were sent.
      const rest = get(pageId).unsaved.slice(batch.length);
      deps.saved(pageId, batch, revision);
      set(pageId, {
        unsaved: rest,
        sent: { changes: batch, revision },
        status: rest.length > 0 ? 'saving' : 'saved',
        error: undefined,
      });
    } catch (error) {
      const count = (failures.get(pageId) ?? 0) + 1;
      failures.set(pageId, count);
      if (canNeverSucceed(error, count)) {
        failures.delete(pageId);
        const rest = get(pageId).unsaved.slice(batch.length);
        set(pageId, {
          unsaved: rest,
          status: rest.length > 0 ? 'saving' : 'saved',
          error: error instanceof Error ? error.message : String(error),
        });
      } else {
        set(pageId, { status: 'retrying' });
        schedule(pageId, RETRY_DELAYS_MS[Math.min(count, RETRY_DELAYS_MS.length) - 1]!);
        return;
      }
    } finally {
      sending.delete(pageId);
    }
    if (get(pageId).unsaved.length > 0 && !timers.has(pageId)) schedule(pageId, 0);
  }

  return {
    store,

    /** A new change for a page: shown at once (see `unsaved`), sent a moment later. */
    add(pageId: string, change: PageChange) {
      // After a failure, the retry pause that is already running decides when to send again.
      const retrying = failures.has(pageId);
      set(pageId, {
        unsaved: [...get(pageId).unsaved, change],
        status: retrying ? 'retrying' : 'saving',
      });
      if (!retrying) schedule(pageId, SEND_DELAY_MS);
    },

    stateOf: get,

    /** True while any page has changes the server does not have (warn before closing). */
    hasUnsaved: () => Object.values(store.getState()).some((page) => page.unsaved.length > 0),

    /** Sends a page's changes now instead of after the pause (e.g. when leaving the page). */
    flush(pageId: string) {
      if (get(pageId).unsaved.length > 0 && !failures.has(pageId)) schedule(pageId, 0);
    },
  };
}

export type PageSaver = ReturnType<typeof createPageSaver>;

function canNeverSucceed(error: unknown, failures: number): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.status === 404) return failures > NOT_FOUND_RETRIES;
  // 400 invalid, 403 not allowed, 413 page full: sending again gives the same answer.
  return error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429;
}
