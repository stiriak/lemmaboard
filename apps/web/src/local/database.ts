/**
 * The device database: what Lemmaboard keeps on this device, in the browser's own database
 * (IndexedDB), so writing goes on without a connection (Phase 3c).
 *
 * - `outbox`: changes waiting to be sent to the server, in order (see outbox.ts).
 * - `pages`: every page opened on this device, with its content (see page-cache.ts).
 * - `tree`: the notebooks, sections and page list, for browsing offline.
 *
 * One database per user ("lemmaboard-<user id>"), so two people sharing a school iPad never see
 * each other's notes; logging out deletes it.
 *
 * Dexie is a thin layer over IndexedDB: readable code instead of IndexedDB's event callbacks,
 * and numbered versions of the tables that it upgrades by itself when the app is updated.
 */
import type { Page, PageChange, Tree } from '@lemmaboard/schema';
import { Dexie, type EntityTable } from 'dexie';

export interface CachedPage {
  id: string;
  page: Page;
  /** When this page was last stored here (ms since 1970), to clear out old pages later. */
  storedAt: number;
}

export interface CachedTree {
  /** Always 'tree': the table holds one row. */
  key: 'tree';
  tree: Tree;
}

export interface OutboxRow {
  /** Order of the changes: 1, 2, 3, ... (never reused while changes are waiting). */
  seq: number;
  pageId: string;
  change: PageChange;
}

/**
 * `Dexie & {...}` is an "intersection type": a Dexie database that also has these three tables.
 * `EntityTable<Row, 'id'>` is a table of `Row`s whose key is the field `id`.
 */
export type DeviceDatabase = Dexie & {
  pages: EntityTable<CachedPage, 'id'>;
  tree: EntityTable<CachedTree, 'key'>;
  outbox: EntityTable<OutboxRow, 'seq'>;
};

export function databaseName(userId: string): string {
  return `lemmaboard-${userId}`;
}

export function createDeviceDatabase(name: string): DeviceDatabase {
  const db = new Dexie(name) as DeviceDatabase;
  // The tables and the fields they are looked up by (the first is the key). A later change
  // adds `db.version(2).stores({...}).upgrade(...)` below this; Dexie upgrades on opening.
  db.version(1).stores({ pages: 'id', tree: 'key', outbox: 'seq, pageId' });
  return db;
}

let current: DeviceDatabase | null = null;

/**
 * Safari's IndexedDB sometimes never answers when opened. The app waits for the device
 * database before showing anything, so it waits at most this long, then works without it.
 */
const OPEN_TIMEOUT_MS = 3000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no answer after ${ms} ms`)), ms);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/**
 * Opens the database of this user (and closes another user's). Null if the browser has none
 * (e.g. some private windows): Lemmaboard then works as before, keeping changes in memory.
 */
export async function openDeviceDatabase(userId: string): Promise<DeviceDatabase | null> {
  const name = databaseName(userId);
  if (current?.name === name) return current;
  current?.close();
  current = null;
  const db = createDeviceDatabase(name);
  try {
    await withTimeout(db.open(), OPEN_TIMEOUT_MS);
    current = db;
  } catch (error) {
    db.close();
    console.warn('Lemmaboard cannot use the device database:', error);
  }
  return current;
}

/** The logged-in user's database, if it is open. */
export function deviceDatabase(): DeviceDatabase | null {
  return current;
}

/** Deletes the open database with everything in it (logging out). */
export async function deleteDeviceDatabase(): Promise<void> {
  const db = current;
  current = null;
  await db?.delete();
}
