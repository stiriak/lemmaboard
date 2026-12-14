/**
 * Working without a connection (Phase 3c): strokes are kept in the browser's own database
 * (IndexedDB) until the server has them (step 3), pages opened before open without the server,
 * logging out deletes the copy on the device, and the service worker lets the app start
 * offline (step 4).
 *
 * "The server cannot be reached" is simulated in two ways: `context.setOffline` (the browser
 * knows it is offline), and refusing some requests with `page.route` (bad Wi-Fi, or the server
 * stopped, while the browser thinks it is online).
 */
import { expect, test, type Page } from '@playwright/test';
import { TEST_USERS } from './helpers.ts';
import {
  expectSaved,
  mouseStroke,
  newNotebook,
  paintedPixels,
  savedPage,
  surface,
} from './ink-helpers.ts';

const CHANGES = '**/api/v1/pages/*/changes';
const status = (page: Page) => page.locator('[data-save-status]');

test('strokes kept on the device survive a reload and are sent when the server is back', async ({
  page,
}) => {
  const pageId = await newNotebook(page, 'Offline reload');
  await expectSaved(page);

  await page.route(CHANGES, (route) => route.abort('internetdisconnected'));
  await mouseStroke(page, 0.3, 0.3);
  await expect(status(page)).toHaveAttribute('data-save-status', 'offline');
  await expect(status(page)).toHaveText('Saved on device');

  // The tab is reloaded before the stroke reached the server: it is still there.
  await page.reload();
  await expect(surface(page)).toBeVisible();
  await expect.poll(() => paintedPixels(page, 1)).toBeGreaterThan(100);
  await expect(status(page)).toHaveAttribute('data-save-status', 'offline');
  expect((await savedPage(page, pageId)).content.elements).toHaveLength(0);

  // The server is reachable again: the stroke arrives, once.
  await page.unroute(CHANGES);
  await expect
    .poll(async () => (await savedPage(page, pageId)).content.elements.length, { timeout: 15_000 })
    .toBe(1);
  await expectSaved(page);
});

test('writing offline: sent at once when the connection is back', async ({ page, context }) => {
  const pageId = await newNotebook(page, 'Offline writing');
  await expectSaved(page);
  await page.waitForLoadState('networkidle');

  await context.setOffline(true);
  await mouseStroke(page, 0.3, 0.3);
  await mouseStroke(page, 0.3, 0.5);
  await expect(status(page)).toHaveText('Saved on device');
  await expect(status(page)).toHaveAttribute('title', /Offline: saved on this device/);

  await context.setOffline(false);
  // Well before the next retry pause would end.
  await expectSaved(page);
  expect((await savedPage(page, pageId)).content.elements).toHaveLength(2);
});

test('offline, organising says it needs a connection, and ink is still kept', async ({
  page,
  context,
}) => {
  await newNotebook(page, 'Offline title');
  await expectSaved(page);
  await page.waitForLoadState('networkidle');

  await context.setOffline(true);
  const title = page.getByRole('textbox', { name: 'Page title' });
  await title.fill('Written offline');
  await title.press('Enter');
  await expect(page.getByText('Not saved: Lemmaboard cannot be reached')).toBeVisible();
  // Nothing waiting on the page: it says it is offline (not "Saved", which suggests a
  // connection; owner's test 3).
  await expect(status(page)).toHaveText('Offline');
  await mouseStroke(page, 0.3, 0.3);
  await expect(status(page)).toHaveText('Saved on device');
  await context.setOffline(false);
  await expectSaved(page);
});

test('a page opened before opens from the device when the server cannot be reached', async ({
  page,
}) => {
  await newNotebook(page, 'Kept on the device');
  await mouseStroke(page, 0.3, 0.3);
  await expectSaved(page);

  // The page and the notebook list cannot be loaded from the server now.
  await page.route('**/api/v1/pages/**', (route) => route.abort('internetdisconnected'));
  await page.route('**/api/v1/tree', (route) => route.abort('internetdisconnected'));
  await page.reload();
  await expect(surface(page)).toBeVisible();
  await expect.poll(() => paintedPixels(page, 1)).toBeGreaterThan(100);
  await expect(page.getByRole('textbox', { name: 'Page title' })).toBeVisible();
});

test.describe('the service worker', () => {
  test.use({ serviceWorkers: 'allow' });

  test('the app starts without a connection, with the pages opened before', async ({
    page,
    context,
  }) => {
    const pageId = await newNotebook(page, 'Started offline');
    await mouseStroke(page, 0.3, 0.3);
    await expectSaved(page);
    // The service worker has kept the app's files and looks after this page.
    await serviceWorkerReady(page);

    await context.setOffline(true);
    await page.reload();
    await expect(surface(page)).toBeVisible();
    await expect.poll(() => paintedPixels(page, 1)).toBeGreaterThan(100);
    await mouseStroke(page, 0.3, 0.5);
    await expect(status(page)).toHaveText('Saved on device');
    // Opening a page offline says nothing about "page opened" not being saved.
    await expect(page.getByText(/Not saved/)).toHaveCount(0);

    await context.setOffline(false);
    await expectSaved(page);
    expect((await savedPage(page, pageId)).content.elements).toHaveLength(2);
  });

  test('a new version waits until "Reload" is chosen', async ({ page }) => {
    await newNotebook(page, 'New version');
    await serviceWorkerReady(page);
    const banner = page.getByText('New version of Lemmaboard ready');
    await expect(banner).toHaveCount(0);

    // A new version: the browser treats the worker under another address as one. (Playwright
    // cannot change the sw.js the browser downloads for itself.)
    await page.evaluate('window.notReloaded = true');
    await page.evaluate(`navigator.serviceWorker.register('/sw.js?next').then(() => true)`);
    await expect(banner).toBeVisible();
    // It waits: the page was not reloaded behind the user's back.
    expect(await page.evaluate('window.notReloaded')).toBe(true);

    await page.getByRole('button', { name: 'Reload' }).click();
    // The page reloads (waitForFunction keeps waiting across the reload).
    await page.waitForFunction('window.notReloaded === undefined');
    await expect(surface(page)).toBeVisible();
  });
});

test('the Home Screen icon: a web app manifest', async ({ page }) => {
  const response = await page.request.get('/manifest.webmanifest');
  expect(response.ok()).toBe(true);
  const manifest = (await response.json()) as { name: string; display: string; icons: unknown[] };
  expect(manifest).toMatchObject({ name: 'Lemmaboard', display: 'standalone' });
  expect(manifest.icons).toHaveLength(2);
});

test.describe('logging out', () => {
  // Logs in by itself: logging out ends the session, which the other tests share.
  test.use({ storageState: { cookies: [], origins: [] } });

  test('asks first if something is not on the server, then deletes the device copy', async ({
    page,
  }, testInfo) => {
    const user = TEST_USERS[testInfo.project.name]!;
    await page.goto('/login');
    await page.getByLabel('Email').fill(user.email);
    await page.getByLabel('Password').fill(user.password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page.getByRole('heading', { name: 'Notebooks' })).toBeVisible();
    expect(await deviceDatabases(page)).toHaveLength(1);

    await newNotebook(page, 'Logging out');
    await expectSaved(page);
    await page.route(CHANGES, (route) => route.abort('internetdisconnected'));
    await mouseStroke(page, 0.3, 0.3);
    await expect(status(page)).toHaveText('Saved on device');

    const logOut = async () => {
      await page.getByRole('button', { name: 'Menu' }).click();
      await page.getByRole('menuitem', { name: 'Log out' }).click();
    };
    await logOut();
    const dialog = page.getByRole('dialog', { name: 'Not everything is on the server yet' });
    await expect(dialog).toContainText('1 change is only saved on this device');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(/\/page\//);

    await logOut();
    await dialog.getByRole('button', { name: 'Log out anyway' }).click();
    await expect(page).toHaveURL(/\/login/);
    expect(await deviceDatabases(page)).toEqual([]);
  });
});

/** The names of Lemmaboard's device databases in this browser. */
function deviceDatabases(page: Page): Promise<string[]> {
  return page.evaluate(`indexedDB.databases().then((all) =>
    all.map((db) => db.name).filter((name) => name.startsWith('lemmaboard-')))`);
}

/**
 * Waits until the service worker looks after the page. Skips the test in a browser without
 * service workers (Playwright's WebKit on Linux may lack them; real Safari has them).
 */
async function serviceWorkerReady(page: Page) {
  const supported = (await page.evaluate("'serviceWorker' in navigator")) as boolean;
  test.skip(!supported, 'This browser build has no service workers');
  await page.waitForFunction('navigator.serviceWorker.controller !== null');
}
