/** Shared by the browser tests. */
import { expect, type Page } from '@playwright/test';

export const ADMIN = { email: 'admin@school.example', password: 'correct horse battery' };

/**
 * Each test browser logs in as its own user in its own school (see memory-server.ts), so tests
 * running at the same time in Chromium and WebKit never see each other's notebooks.
 */
export const TEST_USERS: Record<string, { email: string; password: string }> = {
  chromium: ADMIN,
  'webkit-ipad': { email: 'ipad@school.example', password: ADMIN.password },
};

/** Where login.setup.ts saves the login of each browser project (see playwright.config.ts). */
export function loggedInFile(project: string): string {
  return `test-results/.auth/${project}.json`;
}

/** Menu → Colour theme → System, Light or Dark. */
export async function chooseTheme(page: Page, theme: 'System' | 'Light' | 'Dark') {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitemradio', { name: theme }).click();
}

/** Opens Menu → Layout, Pens or Paper (dialogs over the current screen). */
export async function openSettings(page: Page, item: 'Layout' | 'Pens' | 'Paper') {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: item }).click();
  const title = item === 'Paper' ? 'My paper for new pages' : item;
  const dialog = page.getByRole('dialog', { name: title });
  await expect(dialog).toBeVisible();
  return dialog;
}
