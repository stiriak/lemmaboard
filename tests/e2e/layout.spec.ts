/**
 * The navigation layouts (feature 16): rail or dropdown, tree or tabs, left or right,
 * hiding the panels, narrow screens, and "Use on all my devices".
 */
import { expect, test, type Page } from '@playwright/test';
import { openSettings } from './helpers.ts';

/** Creates a notebook (with "Section 1" and a page) and waits until its page is open. */
async function newNotebook(page: Page, name: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'New notebook' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/page\//);
}

async function openLayoutSettings(page: Page) {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: 'Layout' }).click();
  await expect(page.getByRole('heading', { name: 'Layout' })).toBeVisible();
}

const rail = (page: Page) => page.getByRole('navigation', { name: 'Notebooks on the rail' });

test('the rail: tiles, hiding a notebook, and finding it again in two taps', async ({ page }) => {
  await newNotebook(page, 'Physics');
  await newNotebook(page, 'Chemistry Year 10');

  // Both notebooks have a tile with a short label; the open one is marked.
  await expect(rail(page).getByRole('link', { name: 'Physics', exact: true })).toHaveText('Phy');
  const chemistry = rail(page).getByRole('link', { name: 'Chemistry Year 10', exact: true });
  await expect(chemistry).toHaveText('CY1');
  await expect(chemistry).toHaveAttribute('aria-current', 'true');

  // Own label for the tile.
  await chemistry.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Change rail label' }).click();
  await expect(page.locator('input:focus')).toBeVisible();
  await page.keyboard.type('Ch');
  await page.keyboard.press('Enter');
  await expect(chemistry).toHaveText('Ch');

  // Hide Physics from the rail...
  await rail(page).getByRole('link', { name: 'Physics', exact: true }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Hide from rail' }).click();
  await expect(rail(page).getByRole('link', { name: 'Physics', exact: true })).toHaveCount(0);

  // ...and open it in two taps: "All notebooks", then its name.
  await rail(page).getByRole('button', { name: 'All notebooks' }).click();
  const all = page.getByRole('dialog', { name: 'All notebooks' });
  await expect(all.getByText('(hidden from rail)')).toBeVisible();
  await all.getByRole('link', { name: /^Physics/ }).click();
  await expect(
    page.getByRole('navigation', { name: 'Sections and pages of Physics' }),
  ).toBeVisible();

  // Put it back on the rail.
  await rail(page).getByRole('button', { name: 'All notebooks' }).click();
  const onRail = all.getByRole('listitem').filter({ hasText: 'Physics' }).getByLabel('On rail');
  await onRail.click();
  await expect(onRail).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(rail(page).getByRole('link', { name: 'Physics', exact: true })).toBeVisible();
});

test('dropdown, tabs and the right side; hiding the panels', async ({ page }) => {
  await newNotebook(page, 'Geometry');
  const address = page.url();
  await openLayoutSettings(page);
  await page.getByLabel('Dropdown').check();
  await page.getByLabel('Tabs').check();
  await page.getByLabel('Right', { exact: true }).check();
  await page.goto(address);

  // No rail; the notebook is a dropdown button; sections are tabs; panels on the right.
  await expect(rail(page)).toHaveCount(0);
  await expect(page.locator('[data-side="right"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Section 1', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  // A second section as a new tab, with its name ready to type.
  await page.getByRole('button', { name: 'New section' }).click();
  await expect(page.getByLabel('Section name')).toBeFocused();
  await page.keyboard.type('Triangles');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Triangles', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(
    page.getByRole('navigation', { name: 'Pages' }).getByText('No pages', { exact: false }),
  ).toHaveCount(0);
  await page
    .getByRole('navigation', { name: 'Pages' })
    .getByRole('button', { name: 'New page' })
    .click();
  await expect(page.getByLabel('Page title')).toHaveValue('');
  await expect(page.getByLabel('Page title')).toBeFocused();
  await page.keyboard.type('Pythagoras');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Section 1', exact: true }).click();
  await expect(
    page.getByRole('navigation', { name: 'Pages' }).getByRole('heading', { name: 'Section 1' }),
  ).toBeVisible();

  // The dropdown lists the notebooks and has a search box.
  await page.getByRole('button', { name: /Switch notebook/ }).click();
  await expect(page.getByLabel('Find a notebook')).toBeFocused();
  await page.keyboard.type('geo');
  await expect(page.getByRole('region', { name: 'Found' }).getByText('Geometry')).toBeVisible();
  await page.keyboard.press('Escape');

  // Ctrl+\ hides every panel, and brings them back.
  await page.getByLabel('Page title').click();
  await page.keyboard.press('Control+\\');
  await expect(page.getByRole('navigation', { name: 'Pages' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Triangles', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: /Show panels/ }).click();
  await expect(page.getByRole('navigation', { name: 'Pages' })).toBeVisible();
});

test('the writing hand moves the panels to the other side', async ({ page }) => {
  await page.goto('/');
  await openSettings(page, 'Layout');
  await page.getByLabel('Left-handed').check();
  await expect(page.getByLabel('Right', { exact: true })).toBeChecked();
  await page.getByLabel('Right-handed').check();
  await expect(page.getByLabel('Left', { exact: true })).toBeChecked();
});

test('narrow screens use the dropdown', async ({ page }) => {
  await newNotebook(page, 'Statistics');
  await page.setViewportSize({ width: 600, height: 800 });
  await expect(rail(page)).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: /Switch notebook \(now: Statistics\)/ }),
  ).toBeVisible();
});

test('“Use on all my devices” reaches another device', async ({ page, browser }) => {
  await page.goto('/');
  await openSettings(page, 'Layout');
  await page.getByLabel('Tabs').check();
  await page.getByRole('button', { name: 'Use on all my devices' }).click();
  await expect(page.getByText('This layout is now used on all your devices.')).toBeVisible();

  // Another device: logged in (same cookie), but nothing of this browser's layout.
  const cookies = await page.context().cookies();
  const other = await browser.newContext({ storageState: { cookies, origins: [] } });
  const otherPage = await other.newPage();
  await otherPage.goto('/');
  await openSettings(otherPage, 'Layout');
  await expect(otherPage.getByLabel('Tabs')).toBeChecked();
  await other.close();
});

test('the sections-and-pages panel can be made wider and narrower, and keeps its width', async ({
  page,
}) => {
  await newNotebook(page, 'Wide panel');
  const panel = page.getByRole('navigation', { name: /Sections and pages/ });
  const handle = page.getByRole('separator', { name: 'Panel width' });
  const before = (await panel.boundingBox())!.width;

  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 100, box.y + 200, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await panel.boundingBox())!.width).toBeCloseTo(before + 100, 0);

  // The keyboard works too, and the width is kept after a reload.
  await handle.focus();
  await page.keyboard.press('ArrowLeft');
  const after = (await panel.boundingBox())!.width;
  expect(after).toBeCloseTo(before + 100 - 16, 0);
  await page.reload();
  await expect.poll(async () => (await panel.boundingBox())!.width).toBeCloseTo(after, 0);

  // Double-click: back to the usual width.
  await handle.dblclick();
  await expect.poll(async () => (await panel.boundingBox())!.width).toBeCloseTo(before, 0);
});

test('the page itself never scrolls: the top bar stays, the home screen scrolls under it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1194, height: 500 }); // a short landscape window
  await page.goto('/');
  // Enough notebooks that the home screen is taller than the window. (Valid sort keys before
  // all others: "Zz1" … "ZzC"; see sortKeySchema.)
  await page.evaluate(async () => {
    const id = () => crypto.randomUUID().replace(/^(.{14})./, '$17'); // a version-7-shaped UUID
    for (let i = 0; i < 12; i++) {
      await fetch('/api/v1/notebooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: id(),
          name: `Tall ${i}`,
          colour: 'okabe:blue',
          sortKey: `Zz${'123456789ABC'[i]}`,
        }),
      });
    }
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Notebooks' })).toBeVisible();

  const scrolled = await page.evaluate(`(() => {
    window.scrollTo(0, 400);
    const main = document.querySelector('main');
    main.scrollTop = 400;
    return { page: window.scrollY, main: main.scrollTop };
  })()`);
  expect(scrolled).toEqual({ page: 0, main: 400 });
  const bar = await page.getByRole('link', { name: 'Lemmaboard' }).boundingBox();
  expect(bar!.y).toBeGreaterThanOrEqual(0);
});
