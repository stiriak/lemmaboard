/**
 * Saves what is drawn: collects the changes of each page (new strokes, undo, redo) and sends
 * them to the server shortly after the pen is lifted.
 *
 * - Each change goes into the outbox first (src/local/outbox.ts: the device database), so it
 *   survives closing the tab or a crash, and is sent when Lemmaboard is open and online again.
 * - The page shows the saved content with the waiting changes ("unsaved") applied on top, so
 *   nothing disappears while it is on its way.
 * - Sending waits 0.5 s after the last change, so quick writing becomes one request.
 * - Network problems are retried with growing pauses, forever (and at once when the browser
 *   says the connection is back); changes are only dropped when the server says they can never
 *   be saved (invalid, page full, page gone).
 * - It lives outside React, so leaving a page does not stop its changes from being saved.
 */
import type { PageChange } from '@lemmaboard/schema';
import { createStore } from 'zustand/vanilla';
import { ApiError, isNetworkError } from '../../api/client.ts';
import { memoryOutbox, type Outbox, type OutboxEntry } from '../../local/outbox.ts';

/** `offline`: the server cannot be reached; `retrying`: it answered with a (passing) error. */
export type SaveStatus = 'saved' | 'saving' | 'offline' | 'retrying';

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
  /** The outbox entries behind each page's `unsaved` list (same order). */
  const waiting = new Map<string, readonly OutboxEntry[]>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const sending = new Set<string>();
  const failures = new Map<string, number>();
  let outbox: Outbox = memoryOutbox();
  /** Counts `start`/`stop`: a request answered after a stop must not change anything. */
  let generation = 0;

  const get = (pageId: string) => store.getState()[pageId] ?? EMPTY;
  const set = (pageId: string, change: Partial<PageSaveState>) =>
    store.setState({ [pageId]: { ...get(pageId), ...change } });
  const waitingOf = (pageId: string) => waiting.get(pageId) ?? [];

  /** Sets the waiting entries of a page (and the `unsaved` list React shows). */
  function setWaiting(pageId: string, entries: readonly OutboxEntry[], change = {}) {
    waiting.set(pageId, entries);
    set(pageId, { ...change, unsaved: entries.map((entry) => entry.change) });
  }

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
    const batch = waitingOf(pageId).slice(0, CHANGES_PER_REQUEST);
    if (batch.length === 0) return;
    if (!deps.mayStart()) {
      schedule(pageId, WAIT_FOR_OTHERS_MS);
      return;
    }

    const started = generation;
    sending.add(pageId);
    try {
      const changes = batch.map((entry) => entry.change);
      const { revision } = await deps.send(pageId, changes);
      if (started !== generation) return;
      failures.delete(pageId);
      outbox.remove(batch);
      // New changes may have arrived meanwhile: remove only the ones that were sent.
      const rest = waitingOf(pageId).slice(batch.length);
      deps.saved(pageId, changes, revision);
      setWaiting(pageId, rest, {
        sent: { changes, revision },
        status: rest.length > 0 ? 'saving' : 'saved',
        error: undefined,
      });
    } catch (error) {
      if (started !== generation) return;
      const count = (failures.get(pageId) ?? 0) + 1;
      failures.set(pageId, count);
      if (canNeverSucceed(error, count)) {
        failures.delete(pageId);
        outbox.remove(batch);
        const rest = waitingOf(pageId).slice(batch.length);
        setWaiting(pageId, rest, {
          status: rest.length > 0 ? 'saving' : 'saved',
          error: error instanceof Error ? error.message : String(error),
        });
      } else {
        set(pageId, { status: isNetworkError(error) ? 'offline' : 'retrying' });
        schedule(pageId, RETRY_DELAYS_MS[Math.min(count, RETRY_DELAYS_MS.length) - 1]!);
        return;
      }
    } finally {
      sending.delete(pageId);
    }
    if (waitingOf(pageId).length > 0 && !timers.has(pageId)) schedule(pageId, 0);
  }

  /** Forgets everything in memory (not in the outbox). */
  function reset() {
    generation++;
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
    waiting.clear();
    failures.clear();
    sending.clear();
    store.setState({}, true);
  }

  return {
    store,

    /**
     * Uses this outbox from now on (the device database after login), and sends what is still
     * waiting in it from before (e.g. written offline, then the tab was closed).
     */
    async start(next: Outbox) {
      reset();
      outbox = next;
      const started = generation;
      const entries = await next.load();
      if (started !== generation) return;
      for (const entry of entries) {
        setWaiting(entry.pageId, [...waitingOf(entry.pageId), entry], { status: 'saving' });
      }
      for (const pageId of waiting.keys()) schedule(pageId, 0);
    },

    /** Stops sending and forgets everything in memory (logging out). */
    stop() {
      reset();
      outbox = memoryOutbox();
    },

    /** New changes of a page: shown at once (see `unsaved`), sent a moment later. */
    add(pageId: string, changes: readonly PageChange[]) {
      if (changes.length === 0) return;
      const entries = outbox.add(pageId, changes);
      // After a failure, the retry pause that is already running decides when to send again.
      const retrying = failures.has(pageId);
      setWaiting(pageId, [...waitingOf(pageId), ...entries], {
        status: retrying ? get(pageId).status : 'saving',
      });
      if (!retrying) schedule(pageId, SEND_DELAY_MS);
    },

    stateOf: get,

    /** How many changes the server does not have yet (all pages). */
    waitingCount: () => [...waiting.values()].reduce((sum, entries) => sum + entries.length, 0),

    /** True while closing the tab would lose changes (not even on the device yet). */
    hasUnwritten: () =>
      outbox.durable ? outbox.writing() > 0 : [...waiting.values()].some((e) => e.length > 0),

    /** True if waiting changes are kept on the device (not only in memory). */
    isDurable: () => outbox.durable,

    /** Sends a page's changes now instead of after the pause (e.g. when leaving the page). */
    flush(pageId: string) {
      if (waitingOf(pageId).length > 0 && !failures.has(pageId)) schedule(pageId, 0);
    },

    /** The connection is back: try every waiting page now instead of after its pause. */
    retryNow() {
      for (const pageId of failures.keys()) {
        if (waitingOf(pageId).length > 0 && !sending.has(pageId)) schedule(pageId, 0);
      }
    },
  };
}

export type PageSaver = ReturnType<typeof createPageSaver>;

function canNeverSucceed(error: unknown, failures: number): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.status === 404) return failures > NOT_FOUND_RETRIES;
  // Logged out on the server (e.g. the session ran out): keep the changes until logged in again.
  if (error.status === 401) return false;
  // 400 invalid, 403 not allowed, 413 page full: sending again gives the same answer.
  return error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429;
}
