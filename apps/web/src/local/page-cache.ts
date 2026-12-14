/**
 * Copies of pages and of the tree (notebooks, sections, page list) on this device, so they
 * open without a connection. Every page opened is stored, and kept up to date as its changes
 * reach the server.
 *
 * Storing never holds anything up: it runs in the background, and a failure (e.g. the device
 * is full) only means the copy is missing offline. Reading a broken or too new copy gives
 * nothing, as if it were not there.
 */
import {
  applyPageChanges,
  migratePageContent,
  type Page,
  type PageChange,
  type Tree,
} from '@lemmaboard/schema';
import { deviceDatabase } from './database.ts';

function warn(error: unknown) {
  console.warn('Lemmaboard could not store a copy on this device:', error);
}

/** The stored copy of a page, brought up to the current content format. */
export async function cachedPage(pageId: string): Promise<Page | undefined> {
  try {
    const row = await deviceDatabase()?.pages.get(pageId);
    if (!row) return undefined;
    return { ...row.page, content: migratePageContent(row.page.content) };
  } catch {
    return undefined;
  }
}

/** Stores a page, unless the stored copy is newer (a slow answer arriving late). */
export function storePage(page: Page): Promise<void> {
  const db = deviceDatabase();
  if (!db) return Promise.resolve();
  return db
    .transaction('rw', db.pages, async () => {
      const stored = await db.pages.get(page.id);
      if (stored && stored.page.revision > page.revision) return;
      await db.pages.put({ id: page.id, page, storedAt: Date.now() });
    })
    .catch(warn);
}

/**
 * The server has these changes now (at `revision`): put them into the stored copy too, for a
 * page that is no longer in memory.
 */
export function applyToCachedPage(
  pageId: string,
  changes: readonly PageChange[],
  revision: number,
): Promise<void> {
  const db = deviceDatabase();
  if (!db) return Promise.resolve();
  return db
    .transaction('rw', db.pages, async () => {
      const stored = await db.pages.get(pageId);
      if (!stored || stored.page.revision >= revision) return;
      const content = applyPageChanges(stored.page.content, changes);
      await db.pages.put({ ...stored, page: { ...stored.page, content, revision } });
    })
    .catch(warn);
}

export async function cachedTree(): Promise<Tree | undefined> {
  try {
    return (await deviceDatabase()?.tree.get('tree'))?.tree;
  } catch {
    return undefined;
  }
}

export function storeTree(tree: Tree): Promise<void> {
  return (
    deviceDatabase()
      ?.tree.put({ key: 'tree', tree })
      .then(() => undefined, warn) ?? Promise.resolve()
  );
}
