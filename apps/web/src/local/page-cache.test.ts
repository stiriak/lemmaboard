// An IndexedDB in memory, so the device database can be tested without a browser.
import 'fake-indexeddb/auto';
import {
  emptyPageContent,
  newId,
  type Page,
  type PageChange,
  type Stroke,
  type Tree,
} from '@lemmaboard/schema';
import { Dexie } from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import {
  databaseName,
  deleteDeviceDatabase,
  deviceDatabase,
  openDeviceDatabase,
} from './database.ts';
import { applyToCachedPage, cachedPage, cachedTree, storePage, storeTree } from './page-cache.ts';

afterEach(async () => {
  await deleteDeviceDatabase();
});

function page(revision: number, elements: Stroke[] = []): Page {
  return {
    id: 'page-1',
    sectionId: newId(),
    notebookId: newId(),
    title: 'Quadratics',
    sortKey: 'a0',
    template: 'grid',
    size: { kind: 'infinite' },
    paperColour: 'auto',
    tagIds: [],
    favourite: false,
    lastOpenedAt: null,
    updatedAt: '2026-12-14T10:00:00.000Z',
    revision,
    content: { ...emptyPageContent(), elements },
  };
}

function stroke(): Stroke {
  return {
    id: newId(),
    type: 'stroke',
    z: 'a0',
    tool: 'pen',
    colour: 'okabe:black',
    width: 2,
    pressure: false,
    points: [
      [0, 0, 0.5],
      [10, 10, 0.5],
    ],
  };
}

describe('pages on the device', () => {
  it('keeps a page and gives it back', async () => {
    await openDeviceDatabase(newId());
    const one = stroke();
    await storePage(page(3, [one]));
    expect((await cachedPage('page-1'))?.content.elements).toEqual([one]);
    expect(await cachedPage('other')).toBeUndefined();
  });

  it('never replaces a copy with an older one (a slow answer arriving late)', async () => {
    await openDeviceDatabase(newId());
    await storePage(page(5, [stroke()]));
    await storePage(page(4));
    expect((await cachedPage('page-1'))?.revision).toBe(5);
  });

  it('puts changes the server saved into the copy', async () => {
    await openDeviceDatabase(newId());
    await storePage(page(1));
    const added = stroke();
    const changes: PageChange[] = [{ op: 'add', element: added }];
    await applyToCachedPage('page-1', changes, 2);
    await applyToCachedPage('page-1', changes, 2); // a second time changes nothing
    const copy = await cachedPage('page-1');
    expect(copy?.revision).toBe(2);
    expect(copy?.content.elements).toEqual([added]);
  });

  it('gives nothing for a broken copy', async () => {
    await openDeviceDatabase(newId());
    const broken = { ...page(1), content: { schemaVersion: 99, elements: [] } };
    await deviceDatabase()!.pages.put({ id: 'page-1', page: broken as Page, storedAt: 0 });
    expect(await cachedPage('page-1')).toBeUndefined();
  });

  it('keeps the tree', async () => {
    await openDeviceDatabase(newId());
    const tree: Tree = { notebooks: [], sections: [], pages: [], tags: [] };
    await storeTree(tree);
    expect(await cachedTree()).toEqual(tree);
  });

  it('works without a device database (nothing kept)', async () => {
    await storePage(page(1));
    expect(await cachedPage('page-1')).toBeUndefined();
  });
});

describe('one device database per user', () => {
  it("keeps users apart and deletes a user's database when logging out", async () => {
    const [anna, ben] = [newId(), newId()];
    await openDeviceDatabase(anna);
    await storePage(page(1));
    await openDeviceDatabase(ben);
    expect(await cachedPage('page-1')).toBeUndefined();

    await openDeviceDatabase(anna);
    expect(await cachedPage('page-1')).toBeDefined();
    await deleteDeviceDatabase();
    expect(await Dexie.exists(databaseName(anna))).toBe(false);
    expect(await Dexie.exists(databaseName(ben))).toBe(true);
  });
});
