/**
 * Organising: Ctrl+K, tags, favourites, "Move to…" and drag and drop (mouse and keyboard).
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

/** A notebook with one section and the given pages (titles), opened on its last page. */
async function notebookWithPages(page: Page, name: string, titles: string[]) {
  await page.goto('/');
  await page.getByRole('button', { name: 'New notebook' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/page\//);
  for (const [i, title] of titles.entries()) {
    if (i > 0) {
      await panel(page, name).getByRole('button', { name: 'New page' }).first().click();
      // Wait for the new page: its title is empty and has the cursor (not the previous page's).
      await expect(page.getByLabel('Page title')).toHaveValue('');
      await expect(page.getByLabel('Page title')).toBeFocused();
    }
    await page.getByLabel('Page title').fill(title);
    await page.getByLabel('Page title').press('Enter');
    await expect(panel(page, name).getByRole('link', { name: title, exact: true })).toBeVisible();
  }
}

const panel = (page: Page, notebook: string) =>
  page.getByRole('navigation', { name: `Sections and pages of ${notebook}` });

/** The page titles in the panel, in order. */
async function pageOrder(page: Page, notebook: string): Promise<string[]> {
  return panel(page, notebook).locator('a[href^="/page/"]').allInnerTexts();
}

/** Drags with the mouse in small steps, as dnd-kit needs real movement. */
async function drag(page: Page, from: Locator, to: Locator, below = false) {
  // Other tests add notebooks too, so lists can be longer than the window.
  await to.scrollIntoViewIfNeeded();
  await from.scrollIntoViewIfNeeded();
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + 10, { steps: 5 });
  await page.mouse.move(b.x + b.width / 2, b.y + (below ? b.height * 0.8 : b.height / 2), {
    steps: 15,
  });
  await page.mouse.up();
}

test('Ctrl+K finds pages, sections and notebooks by title, and pages by #tag', async ({ page }) => {
  await notebookWithPages(page, 'Trigonometry', ['Sine rule', 'Cosine rule']);

  // A tag on "Sine rule", made in the page's tag list.
  await panel(page, 'Trigonometry').getByRole('link', { name: 'Sine rule', exact: true }).click();
  await page.getByRole('button', { name: 'Tags' }).click();
  await page.getByLabel('New tag name').fill('Formula sheet');
  await page.getByLabel('New tag name').press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('link', { name: 'Formula sheet' })).toBeVisible();

  await page.getByLabel('Page title').click();
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: /Go to/ });
  await page.keyboard.type('cosine');
  await expect(dialog.getByRole('option', { name: /Cosine rule/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Page title')).toHaveValue('Cosine rule');

  await page.keyboard.press('Control+k');
  await page.keyboard.type('#formula');
  await expect(dialog.getByRole('option')).toHaveCount(1);
  await expect(dialog.getByRole('option', { name: /Sine rule/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Page title')).toHaveValue('Sine rule');

  // The "Go to" button does the same on a tablet.
  await page.getByRole('button', { name: /Go to/ }).click();
  await page.keyboard.type('trigo');
  await expect(dialog.getByRole('option', { name: /Trigonometry/ })).toBeVisible();
  await page.keyboard.press('Escape');
});

test('tags: on pages, the Tags screen, rename and delete', async ({ page }) => {
  await notebookWithPages(page, 'Statistics', ['Mean and median']);
  await page.getByRole('button', { name: 'Tags' }).click();
  await page.getByLabel('New tag name').fill('Year 10');
  await page.getByLabel('New tag name').press('Enter');
  await page.keyboard.press('Escape');

  // The chip leads to the Tags screen with the tagged pages.
  await page.getByRole('link', { name: 'Year 10', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pages tagged “Year 10”' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Mean and median/ })).toBeVisible();

  await page.getByRole('button', { name: 'Actions for tag Year 10' }).click();
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await expect(page.getByLabel('Tag name')).toBeFocused();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Y10');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Pages tagged “Y10”' })).toBeVisible();

  await page.getByRole('button', { name: 'Actions for tag Y10' }).click();
  await page.getByRole('menuitem', { name: 'Delete…' }).click();
  await page.getByRole('button', { name: 'Delete tag' }).click();
  await expect(page.getByRole('link', { name: /Y10/ })).toHaveCount(0);
});

test('favourites and recently opened pages on the bookshelf', async ({ page }) => {
  await notebookWithPages(page, 'Calculus', ['Limits', 'Derivatives']);
  await page.getByRole('button', { name: 'Add to favourites' }).click();
  await expect(page.getByRole('button', { name: 'Remove from favourites' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.getByRole('link', { name: 'Lemmaboard' }).click();
  await expect(
    page.getByRole('region', { name: 'Favourites' }).getByRole('link', { name: /Derivatives/ }),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Recently opened' }).getByRole('link', { name: /Limits/ }),
  ).toBeVisible();
});

test('“Move to…” moves a page into another notebook', async ({ page }) => {
  await notebookWithPages(page, 'Target book', ['Already here']);
  await notebookWithPages(page, 'Source book', ['Wanderer', 'Stays']);
  await panel(page, 'Source book')
    .getByRole('button', { name: 'Actions for page Wanderer' })
    .click();
  await page.getByRole('menuitem', { name: 'Move to…' }).click();
  const dialog = page.getByRole('dialog', { name: /Move/ });
  await dialog.getByLabel('Notebook').selectOption({ label: 'Target book' });
  await dialog.getByRole('button', { name: 'Move' }).click();
  await expect(panel(page, 'Source book').getByRole('link', { name: 'Wanderer' })).toHaveCount(0);

  await page.keyboard.press('Control+k');
  await page.keyboard.type('wanderer');
  await page.keyboard.press('Enter');
  await expect(panel(page, 'Target book')).toBeVisible();
  expect(await pageOrder(page, 'Target book')).toEqual(['Already here', 'Wanderer']);
});

test('drag and drop: pages and sections with the mouse, and with the keyboard', async ({
  page,
}) => {
  await notebookWithPages(page, 'Dragging', ['One', 'Two', 'Three']);
  const tree = panel(page, 'Dragging');
  const link = (title: string) => tree.getByRole('link', { name: title, exact: true });

  // Mouse: drag "Three" onto "One".
  await drag(page, link('Three'), link('One'));
  await expect.poll(() => pageOrder(page, 'Dragging')).toEqual(['Three', 'One', 'Two']);

  // Keyboard: Space picks up, arrow down moves, Space drops.
  // Each step waits for what a screen reader announces.
  await link('Three').focus();
  await page.keyboard.press('Space');
  // (The second message replaces the first at once.)
  await expect(
    page.getByText(/Picked up page Three\.|page Three is at its current place\./),
  ).toBeAttached();
  // dnd-kit measures where the items are in the next moments; a person is never faster than this.
  await page.waitForTimeout(300);
  await page.keyboard.press('ArrowDown');
  await expect(page.getByText('page Three is over page One.')).toBeAttached();
  await page.keyboard.press('Space');
  await expect.poll(() => pageOrder(page, 'Dragging')).toEqual(['One', 'Three', 'Two']);

  // A second section; drop a page on its name to move it there.
  await tree.getByRole('button', { name: 'New section' }).click();
  await expect(page.getByLabel('Section name')).toBeFocused();
  await page.keyboard.type('Other');
  await page.keyboard.press('Enter');
  await drag(page, link('Two'), tree.getByRole('button', { name: 'Other', exact: true }));
  const other = tree
    .getByRole('listitem')
    .filter({ has: page.getByRole('button', { name: 'Other', exact: true }) });
  await expect(other.getByRole('link', { name: 'Two', exact: true })).toBeVisible();

  // Sections: drag "Other" above "Section 1".
  await drag(
    page,
    tree.getByRole('button', { name: 'Other', exact: true }),
    tree.getByRole('button', { name: 'Section 1', exact: true }),
  );
  await expect
    .poll(() => tree.locator('[aria-controls^="section-"]').allInnerTexts())
    .toEqual(['Other', 'Section 1']);
});

test('drag notebooks on the rail', async ({ page }) => {
  await notebookWithPages(page, 'Rail A', ['a']);
  await notebookWithPages(page, 'Rail B', ['b']);
  const rail = page.getByRole('navigation', { name: 'Notebooks on the rail' });
  const tiles = () =>
    rail.locator('a').evaluateAll((links) => links.map((l) => l.getAttribute('aria-label')));
  const before = await tiles();
  expect(before.indexOf('Rail B')).toBeGreaterThan(before.indexOf('Rail A'));
  await drag(
    page,
    rail.getByRole('link', { name: 'Rail B', exact: true }),
    rail.getByRole('link', { name: 'Rail A', exact: true }),
  );
  await expect
    .poll(async () => {
      const after = await tiles();
      return after.indexOf('Rail B') < after.indexOf('Rail A');
    })
    .toBe(true);
});

test('on a slow connection, a new page can be named at once', async ({ page }) => {
  await notebookWithPages(page, 'Slow school Wi-Fi', ['First']);
  // From now on, the server takes a second to create a page.
  await page.route('**/api/v1/pages', async (route) => {
    if (route.request().method() === 'POST') await new Promise((done) => setTimeout(done, 1000));
    await route.continue();
  });
  await panel(page, 'Slow school Wi-Fi').getByRole('button', { name: 'New page' }).click();
  await expect(page.getByLabel('Page title')).toBeFocused();
  await page.keyboard.type('Named before the server answered');
  await page.keyboard.press('Enter');

  // Everything waits for the page to exist on the server; nothing is refused or undone.
  await expect(page.getByText(/Not saved/)).toHaveCount(0);
  await page.waitForTimeout(1500);
  await expect(page.getByText(/Not saved/)).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('Page title')).toHaveValue('Named before the server answered');
});

test('a dragged page floats above the note, not behind it', async ({ page }) => {
  await notebookWithPages(page, 'Floating', ['Above everything', 'Second']);
  const from = (await panel(page, 'Floating')
    .getByRole('link', { name: 'Above everything', exact: true })
    .boundingBox())!;
  const sheet = (await page.getByText('Writing on pages arrives in Phase 3.').boundingBox())!;

  // Drag the page out of the panel, over the middle of the note.
  await page.mouse.move(from.x + 20, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y + from.height / 2 + 10, { steps: 5 });
  const x = sheet.x + sheet.width / 2;
  const y = sheet.y - 100;
  await page.mouse.move(x, y, { steps: 15 });

  const preview = page.locator('[data-drag-preview]');
  await expect(preview).toHaveText('Above everything');
  // The floating copy is the topmost thing under the pointer.
  // (Runs in the browser; written as text because the tests' TypeScript has no browser types.)
  const onTop = await page.evaluate(
    `document.elementFromPoint(${x}, ${y})?.closest('[data-drag-preview]') !== null`,
  );
  expect(onTop).toBe(true);
  await page.screenshot({ path: test.info().outputPath('dragging.png') });

  // Dropped over the note (not a list), nothing moves.
  await page.mouse.up();
  await expect(preview).toHaveCount(0);
  expect(await pageOrder(page, 'Floating')).toEqual(['Above everything', 'Second']);
});

test('feedback: the target section lights up while dragging, the moved page after dropping', async ({
  page,
}) => {
  await notebookWithPages(page, 'Feedback', ['Mover', 'Stayer']);
  const tree = panel(page, 'Feedback');
  await tree.getByRole('button', { name: 'New section' }).click();
  await expect(page.getByLabel('Section name')).toBeFocused();
  await page.keyboard.type('Target');
  await page.keyboard.press('Enter');
  const target = tree.getByRole('button', { name: 'Target', exact: true });
  await expect(target).toBeVisible();

  // While dragging "Mover" over "Target", the Target section is marked as the drop target.
  const from = (await tree.getByRole('link', { name: 'Mover', exact: true }).boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y + from.height / 2 + 10, { steps: 5 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 15 });
  await expect(tree.locator('[data-drop-target]')).toContainText('Target');
  await page.mouse.up();

  // After the drop: the marking is gone, and the moved page lights up in its new place.
  await expect(tree.locator('[data-drop-target]')).toHaveCount(0);
  const moved = tree.locator('[data-just-moved]');
  await expect(moved).toContainText('Mover');
  await expect(moved).toBeInViewport();
  // ...and only for a moment.
  await expect(moved).toHaveCount(0, { timeout: 4000 });
});
