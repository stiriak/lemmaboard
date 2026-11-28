import { expect, test, type Page } from '@playwright/test';
import { ADMIN, chooseTheme } from './helpers.ts';

// These tests are about logging in, so they start logged out.
test.use({ storageState: { cookies: [], origins: [] } });

/** Fails the test on any browser error, e.g. a file blocked by the Content-Security-Policy. */
function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    // A 401 from /auth/me before logging in is expected; browsers log it as an error.
    if (message.type() === 'error' && !message.text().includes('401')) errors.push(message.text());
  });
  return errors;
}

async function logIn(page: Page, password = ADMIN.password) {
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
}

function visibleLogo(page: Page) {
  return page.locator('img[alt="Lemmaboard"]:visible');
}

test('log in, switch the theme, log out', async ({ page }) => {
  const errors = collectErrors(page);

  // Not logged in: the app sends us to the login screen, which shows the full logo.
  await page.goto('/');
  await expect(page).toHaveURL(/\/login/);
  await expect(visibleLogo(page)).toHaveCount(1);

  // A wrong password shows a message and keeps us on the login screen.
  await logIn(page, 'wrong password');
  await expect(page.getByRole('alert')).toContainText('Email or password is wrong');

  await logIn(page);
  await expect(page.getByRole('heading', { name: 'Notebooks' })).toBeVisible();

  // Dark mode: the page and the logo switch, and the choice survives a reload.
  const html = page.locator('html');
  await chooseTheme(page, 'Dark');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('img[src*="mark-dark"]')).toBeVisible();
  await expect(page.locator('img[src*="mark-light"]')).toBeHidden();
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('menuitemradio', { name: 'Dark' })).toBeChecked();
  await page.keyboard.press('Escape');

  // "System" follows the device setting.
  await chooseTheme(page, 'System');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(html).toHaveAttribute('data-theme', 'dark');

  await chooseTheme(page, 'Light');
  await expect(html).toHaveAttribute('data-theme', 'light');

  // Log out: back to the login screen, and the home screen is no longer reachable.
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto('/');
  await expect(page).toHaveURL(/\/login/);

  expect(errors).toEqual([]);
});

test('opening an app address directly returns there after logging in', async ({ page }) => {
  await page.goto('/settings/password');
  await expect(page).toHaveURL(/\/login\?next=/);
  await logIn(page);
  await expect(page).toHaveURL(/\/settings\/password$/);
  await expect(page.getByRole('heading', { name: 'Change password' })).toBeVisible();
});
