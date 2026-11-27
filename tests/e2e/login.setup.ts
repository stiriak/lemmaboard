/**
 * Runs before the other browser tests: logs in once and saves the login cookie, so the tests
 * do not each log in (the server allows only 10 login attempts per minute).
 *
 * It also fixes the starting layout to the desktop defaults (rail, tree, left), so tests behave
 * the same on the iPad-sized browser, and dates it far in the future, so a layout shared with
 * "Use on all my devices" by one test never changes the others.
 */
import { expect, test as setup } from '@playwright/test';
import { ADMIN, LOGGED_IN } from './helpers.ts';

setup('log in', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'Notebooks' })).toBeVisible();
  await page.evaluate(() => {
    const layout = {
      notebookSwitcher: 'rail',
      sectionStyle: 'tree',
      side: 'left',
      handedness: 'right',
      newNotebooksOnRail: true,
    };
    localStorage.setItem(
      'lemmaboard.layout',
      JSON.stringify({ layout, changedAt: '2100-01-01T00:00:00.000Z' }),
    );
  });
  await page.context().storageState({ path: LOGGED_IN });
});
