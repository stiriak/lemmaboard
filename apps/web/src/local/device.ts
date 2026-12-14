/**
 * Starts and stops what Lemmaboard keeps on this device for the logged-in user: opens their
 * device database, hands its outbox to the page saver (which then sends what is still waiting
 * from before), and asks the browser to keep the data.
 */
import { pageSaver } from '../features/ink/pageInk.ts';
import { deleteDeviceDatabase, openDeviceDatabase } from './database.ts';
import { openOutbox } from './outbox.ts';

let started: { userId: string; ready: Promise<void> } | null = null;

/** Safe to call again for the same user (e.g. on every render); returns the same promise. */
export function startDevice(userId: string): Promise<void> {
  if (started?.userId !== userId) started = { userId, ready: start(userId) };
  return started.ready;
}

async function start(userId: string) {
  const db = await openDeviceDatabase(userId);
  if (db) {
    try {
      await pageSaver.start(await openOutbox(db));
    } catch (error) {
      console.warn('Lemmaboard cannot use the outbox on this device:', error);
    }
  }
  // Browsers may delete website data when the device runs short of space, and Safari after
  // 7 days unused; this asks them not to. (They may say no; nothing else changes then.)
  void navigator.storage?.persist?.().catch(() => false);
}

/** Logging out: stop sending and delete this user's data from the device. */
export async function forgetDevice(): Promise<void> {
  await started?.ready;
  started = null;
  pageSaver.stop();
  await deleteDeviceDatabase().catch((error: unknown) =>
    console.warn('Lemmaboard could not delete the device database:', error),
  );
}

// The connection is back: send what is waiting now, not after the current retry pause.
window.addEventListener('online', () => pageSaver.retryNow());
