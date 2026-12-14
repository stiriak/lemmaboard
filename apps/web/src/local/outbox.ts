/**
 * The outbox: changes waiting to be sent to the server. The page saver
 * (features/ink/page-saver.ts) decides when to send; this module only keeps them.
 *
 * A change is written to the device database the moment it is made, before it is sent, so
 * closing the tab, a crash or an hour without Wi-Fi loses nothing. After a reload, `load()`
 * gives back everything still waiting, in the order it was made.
 *
 * Writes happen one after another in a queue: so "remove" (the server has it) can never
 * overtake the "add" of the same change.
 */
import type { PageChange } from '@lemmaboard/schema';
import type { DeviceDatabase } from './database.ts';

export interface OutboxEntry {
  seq: number;
  pageId: string;
  change: PageChange;
}

export interface Outbox {
  /** True if the changes survive closing the tab (false: kept in memory only). */
  readonly durable: boolean;
  /** Everything waiting, oldest first (e.g. after a reload). */
  load(): Promise<OutboxEntry[]>;
  /** Keeps new changes of a page. The entries are returned at once; writing them takes a moment. */
  add(pageId: string, changes: readonly PageChange[]): OutboxEntry[];
  /** The server has these (or refused them for good): forget them. */
  remove(entries: readonly OutboxEntry[]): void;
  /** How many writes are not finished yet (if > 0, closing the tab now could lose changes). */
  writing(): number;
  /** Resolves when every write started so far is finished. */
  settled(): Promise<void>;
}

/**
 * The outbox in the device database. Reads the highest number in use first, so new changes
 * are numbered after the ones still waiting from before a reload.
 */
export async function openOutbox(
  db: DeviceDatabase,
  onError: (error: unknown) => void = (error) => console.error(error),
): Promise<Outbox> {
  const last = await db.outbox.orderBy('seq').last();
  let seq = last?.seq ?? 0;
  let queue: Promise<void> = Promise.resolve();
  let pending = 0;

  function write(job: () => Promise<unknown>) {
    pending++;
    queue = queue
      .then(job)
      .then(
        () => undefined,
        (error: unknown) => onError(error),
      )
      .finally(() => pending--);
  }

  return {
    durable: true,
    load: async () => {
      await queue;
      return db.outbox.orderBy('seq').toArray();
    },
    add(pageId, changes) {
      const entries = changes.map((change) => ({ seq: ++seq, pageId, change }));
      if (entries.length > 0) write(() => db.outbox.bulkAdd(entries));
      return entries;
    },
    remove(entries) {
      if (entries.length > 0) write(() => db.outbox.bulkDelete(entries.map((e) => e.seq)));
    },
    writing: () => pending,
    settled: () => queue,
  };
}

/** An outbox in memory only: before login, or when the browser has no device database. */
export function memoryOutbox(): Outbox {
  let seq = 0;
  return {
    durable: false,
    load: () => Promise.resolve([]),
    add: (pageId, changes) => changes.map((change) => ({ seq: ++seq, pageId, change })),
    remove: () => undefined,
    writing: () => 0,
    settled: () => Promise.resolve(),
  };
}
