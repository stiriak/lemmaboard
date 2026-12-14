import { expect, test, type Page } from '@playwright/test';

/** Starts on the bookshelf (already logged in: see login.setup.ts). */
async function logIn(page: Page) {
  await page.goto('/');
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
    // Safari also warns that the page is "not cross-origin isolated" (it only matters for
    // features Lemmaboard does not use); that warning is not a problem. Playwright says so when
    // it switches the service worker off (see playwright.config.ts).
    const harmless = ['401', 'cross-origin isolated', 'blocked by Playwright'].some((text) =>
      message.text().includes(text),
    );
    if (['error', 'warning'].includes(message.type()) && !harmless) {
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
  await expect(
    sidebar(page).getByRole('link', { name: 'Adding fractions', exact: true }),
  ).toBeVisible();

  // A second page: the cursor is in its title right away.
  await sidebar(page).getByRole('button', { name: 'New page' }).click();
  await expect(page.getByLabel('Page title')).toBeFocused();
  await page.keyboard.type('Subtracting fractions');
  await page.keyboard.press('Enter');
  await expect(
    sidebar(page).getByRole('link', { name: 'Subtracting fractions', exact: true }),
  ).toHaveAttribute('aria-current', 'page');

  // Change this page's paper to the 16:9 projector shape.
  await page.getByRole('button', { name: /A4 portrait · Blank/ }).click();
  const paper = page.getByRole('dialog', { name: 'Paper for this page' });
  await paper.getByLabel('Size').selectOption('screen-16-9');
  await paper.getByLabel('Paper').selectOption('grid');
  await paper.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: /Projector 16:9 · Grid/ })).toBeVisible();

  // A second section appears at once, with its name ready to type over.
  await sidebar(page).getByRole('button', { name: 'New section' }).click();
  const sectionName = sidebar(page).getByLabel('Section name');
  await expect(sectionName).toBeFocused();
  await expect(sectionName).toHaveValue('Section 2');
  await page.keyboard.type('Decimals');
  await page.keyboard.press('Enter');
  await expect(sidebar(page).getByRole('button', { name: 'Decimals', exact: true })).toBeVisible();

  // Rename in place: the notebook, a section (Escape cancels) and a page.
  await sidebar(page).getByRole('button', { name: 'Actions for Algebra Y9', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await expect(sidebar(page).getByLabel('Notebook name')).toBeFocused();
  await page.keyboard.type('Algebra Year 9');
  await page.keyboard.press('Enter');
  await expect(sidebar(page).getByRole('heading', { name: 'Algebra Year 9' })).toBeVisible();

  await sidebar(page)
    .getByRole('button', { name: 'Actions for section Decimals', exact: true })
    .click();
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await expect(page.locator('input:focus')).toBeVisible();
  await page.keyboard.type('Not saved');
  await page.keyboard.press('Escape');
  await expect(sidebar(page).getByRole('button', { name: 'Decimals', exact: true })).toBeVisible();

  await sidebar(page)
    .getByRole('button', { name: 'Actions for page Adding fractions', exact: true })
    .click();
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await expect(page.locator('input:focus')).toBeVisible();
  await page.keyboard.type('Adding fractions 1');
  await sidebar(page).getByRole('heading', { name: 'Algebra Year 9' }).click(); // clicking elsewhere saves
  await expect(
    sidebar(page).getByRole('link', { name: 'Adding fractions 1', exact: true }),
  ).toBeVisible();
  await sidebar(page)
    .getByRole('button', { name: 'Actions for page Adding fractions 1', exact: true })
    .click();
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await expect(page.locator('input:focus')).toBeVisible();
  await page.keyboard.type('Adding fractions');
  await page.keyboard.press('Enter');

  // Colour from the submenu, which shows the names of the colours.
  await sidebar(page)
    .getByRole('button', { name: 'Actions for section Decimals', exact: true })
    .click();
  await page.getByRole('menuitem', { name: 'Colour' }).click();
  await page.getByRole('menuitemradio', { name: 'Purple' }).click();
  await sidebar(page)
    .getByRole('button', { name: 'Actions for section Decimals', exact: true })
    .click();
  await page.getByRole('menuitem', { name: 'Colour' }).click();
  await expect(page.getByRole('menuitemradio', { name: 'Purple' })).toBeChecked();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  // The address works on its own: reload and the same page is open.
  const address = page.url();
  await page.reload();
  await expect(page.getByLabel('Page title')).toHaveValue('Subtracting fractions');
  expect(page.url()).toBe(address);

  // Delete the page; the neighbouring page opens. It is in Recently deleted, and comes back.
  await sidebar(page)
    .getByRole('button', { name: 'Actions for page Subtracting fractions', exact: true })
    .click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(page.getByLabel('Page title')).toHaveValue('Adding fractions');
  await expect(
    sidebar(page).getByRole('link', { name: 'Subtracting fractions', exact: true }),
  ).toHaveCount(0);

  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: 'Recently deleted' }).click();
  await expect(page.getByText('Subtracting fractions')).toBeVisible();
  await page.getByRole('button', { name: 'Restore Subtracting fractions' }).click();
  await expect(page.getByText('Nothing here.')).toBeVisible();

  // Back on the bookshelf, opening the notebook returns to the page used last.
  await page.getByRole('link', { name: 'Lemmaboard', exact: true }).click();
  await page.getByRole('link', { name: 'Algebra Year 9', exact: true }).last().click();
  await expect(page.getByLabel('Page title')).toHaveValue('Adding fractions');

  expect(errors).toEqual([]);
});

test('archive a notebook and bring it back', async ({ page }) => {
  await logIn(page);
  await page.getByRole('button', { name: 'New notebook' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Old course');
  await page.getByRole('dialog').getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/page\//);
  await page.getByRole('link', { name: 'Lemmaboard', exact: true }).click();

  // Rename on the bookshelf: the name under the cover becomes editable.
  await page.getByRole('button', { name: 'Actions for Old course', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await expect(page.getByLabel('Notebook name')).toBeFocused();
  await page.keyboard.type('Old course 2025');
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('link', { name: 'Old course 2025', exact: true }).first(),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Actions for Old course 2025', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await expect(page.locator('input:focus')).toBeVisible();
  await page.keyboard.type('Old course');
  await page.keyboard.press('Enter');

  await page.getByRole('button', { name: 'Actions for Old course', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Archive' }).click();
  await expect(page.getByRole('list', { name: 'Notebooks' }).getByText('Old course')).toHaveCount(
    0,
  );

  await page.getByText(/^Archived \(\d+\)$/).click();
  const archived = page.getByRole('list', { name: 'Archived notebooks' });
  await archived.getByRole('button', { name: 'Actions for Old course', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Bring back from archive' }).click();
  await expect(page.getByRole('list', { name: 'Notebooks' }).getByText('Old course')).toBeVisible();
});
