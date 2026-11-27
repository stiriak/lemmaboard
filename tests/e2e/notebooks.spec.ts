import { expect, test, type Page } from '@playwright/test';

const ADMIN = { email: 'admin@school.example', password: 'correct horse battery' };

async function logIn(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'Notebooks' })).toBeVisible();
}

/** The sidebar of the open notebook. */
function sidebar(page: Page) {
  return page.getByRole('navigation', { name: /Sections and pages/ });
}

test('create a notebook, pages and a section; rename, change paper, delete and restore', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    // A 401 from /auth/me before logging in is expected; browsers log it as an error.
    if (['error', 'warning'].includes(message.type()) && !message.text().includes('401')) {
      errors.push(message.text());
    }
  });
  await logIn(page);

  // A new notebook opens on its first, empty page.
  await page.getByRole('button', { name: 'New notebook' }).click();
  const dialog = page.getByRole('dialog', { name: 'New notebook' });
  await dialog.getByLabel('Name').fill('Algebra Y9');
  await dialog.getByText('Green').click();
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/page\/[0-9a-f-]+$/);
  await expect(sidebar(page).getByRole('heading', { name: 'Algebra Y9' })).toBeVisible();
  await expect(sidebar(page).getByRole('button', { name: 'Section 1', exact: true })).toBeVisible();

  // Name the page in place.
  const title = page.getByLabel('Page title');
  await title.fill('Adding fractions');
  await title.press('Enter');
  await expect(sidebar(page).getByRole('link', { name: 'Adding fractions' })).toBeVisible();

  // A second page: the cursor is in its title right away.
  await sidebar(page).getByRole('button', { name: 'New page' }).click();
  await expect(page.getByLabel('Page title')).toBeFocused();
  await page.keyboard.type('Subtracting fractions');
  await page.keyboard.press('Enter');
  await expect(sidebar(page).getByRole('link', { name: 'Subtracting fractions' })).toHaveAttribute(
    'aria-current',
    'page',
  );

  // Change this page's paper to the 16:9 projector shape.
  await page.getByRole('button', { name: /A4 portrait · Blank/ }).click();
  const paper = page.getByRole('dialog', { name: 'Paper for this page' });
  await paper.getByLabel('Size').selectOption('screen-16-9');
  await paper.getByLabel('Paper').selectOption('grid');
  await paper.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: /Projector 16:9 · Grid/ })).toBeVisible();

  // A second section.
  await sidebar(page).getByRole('button', { name: 'New section' }).click();
  const sectionDialog = page.getByRole('dialog', { name: 'New section' });
  await sectionDialog.getByLabel('Name').fill('Decimals');
  await sectionDialog.getByRole('button', { name: 'Create' }).click();
  await expect(sidebar(page).getByRole('button', { name: 'Decimals', exact: true })).toBeVisible();

  // The address works on its own: reload and the same page is open.
  const address = page.url();
  await page.reload();
  await expect(page.getByLabel('Page title')).toHaveValue('Subtracting fractions');
  expect(page.url()).toBe(address);

  // Delete the page; the neighbouring page opens. It is in Recently deleted, and comes back.
  await sidebar(page)
    .getByRole('button', { name: 'Actions for page Subtracting fractions' })
    .click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(page.getByLabel('Page title')).toHaveValue('Adding fractions');
  await expect(sidebar(page).getByRole('link', { name: 'Subtracting fractions' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: 'Recently deleted' }).click();
  await expect(page.getByText('Subtracting fractions')).toBeVisible();
  await page.getByRole('button', { name: 'Restore Subtracting fractions' }).click();
  await expect(page.getByText('Nothing here.')).toBeVisible();

  // Back on the bookshelf, opening the notebook returns to the page used last.
  await page.getByRole('link', { name: 'Lemmaboard' }).click();
  await page.getByRole('link', { name: 'Algebra Y9' }).last().click();
  await expect(page.getByLabel('Page title')).toHaveValue('Adding fractions');

  expect(errors).toEqual([]);
});

test('archive a notebook and bring it back', async ({ page }) => {
  await logIn(page);
  await page.getByRole('button', { name: 'New notebook' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Old course');
  await page.getByRole('dialog').getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/page\//);
  await page.getByRole('link', { name: 'Lemmaboard' }).click();

  await page.getByRole('button', { name: 'Actions for Old course' }).click();
  await page.getByRole('menuitem', { name: 'Archive' }).click();
  await expect(page.getByRole('list', { name: 'Notebooks' }).getByText('Old course')).toHaveCount(
    0,
  );

  await page.getByText(/^Archived \(\d+\)$/).click();
  const archived = page.getByRole('list', { name: 'Archived notebooks' });
  await archived.getByRole('button', { name: 'Actions for Old course' }).click();
  await page.getByRole('menuitem', { name: 'Bring back from archive' }).click();
  await expect(page.getByRole('list', { name: 'Notebooks' }).getByText('Old course')).toBeVisible();
});
