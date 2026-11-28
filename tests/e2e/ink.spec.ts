/**
 * Writing on pages (Phase 3a): drawing with mouse, pen and finger, saving, zoom, dark mode.
 *
 * Playwright has no real pen, so pen and finger input is simulated by sending Pointer Events
 * with `pointerType: 'pen'` / `'touch'` and a pressure, as a tablet's browser would.
 * Code that runs inside the browser is written as text, because the tests' TypeScript has no
 * browser types.
 */
import { expect, test, type Page } from '@playwright/test';

interface SavedPage {
  revision: number;
  content: { elements: { type: string; pressure: boolean; colour: string; points: number[][] }[] };
}

/** A new notebook, opened on its first page; returns the page's ID. */
async function newNotebook(page: Page, name: string): Promise<string> {
  await page.goto('/');
  await page.getByRole('button', { name: 'New notebook' }).click();
  const dialog = page.getByRole('dialog', { name: 'New notebook' });
  await dialog.getByLabel('Name').fill(name);
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/page\/[0-9a-f-]+$/);
  await expect(surface(page)).toBeVisible();
  return page.url().split('/').pop()!;
}

function surface(page: Page) {
  return page.getByTestId('page-surface');
}

async function savedPage(page: Page, pageId: string): Promise<SavedPage> {
  const response = await page.request.get(`/api/v1/pages/${pageId}`);
  expect(response.ok()).toBe(true);
  return (await response.json()) as SavedPage;
}

/** A position inside the drawing area, as a fraction of its size. */
async function at(page: Page, fx: number, fy: number) {
  const box = (await surface(page).boundingBox())!;
  return { x: box.x + box.width * fx, y: box.y + box.height * fy };
}

/** How many pixels of a layer are not transparent (0 paper, 1 ink, 2 live). */
function paintedPixels(page: Page, layer: number): Promise<number> {
  return page.evaluate(`(() => {
    const canvas = document.querySelectorAll('[data-testid="page-surface"] canvas')[${layer}];
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count++;
    return count;
  })()`);
}

/** Sends a simulated pen or finger stroke through the given points. */
async function simulatedStroke(
  page: Page,
  kind: 'pen' | 'touch',
  points: { x: number; y: number; pressure: number }[],
  pointerId = 7,
) {
  const send = (type: string, p: { x: number; y: number; pressure: number }, buttons: number) =>
    page.evaluate(`document.querySelector('[data-testid="page-surface"]').dispatchEvent(
      new PointerEvent('${type}', {
        bubbles: true, cancelable: true, isPrimary: true, pointerId: ${pointerId},
        pointerType: '${kind}', clientX: ${p.x}, clientY: ${p.y}, pressure: ${p.pressure},
        button: ${type === 'pointermove' ? -1 : 0}, buttons: ${buttons}, width: 1, height: 1,
      }))`);
  await send('pointerdown', points[0]!, 1);
  for (const point of points.slice(1)) await send('pointermove', point, 1);
  await send('pointerup', points.at(-1)!, 0);
}

async function expectSaved(page: Page) {
  await expect(page.locator('[data-save-status]')).toHaveText('Saved');
}

test('a stroke drawn with the mouse is saved and still there after a reload', async ({ page }) => {
  const pageId = await newNotebook(page, 'Mouse ink');
  const start = await at(page, 0.3, 0.3);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 120, start.y + 40, { steps: 12 });
  await page.mouse.move(start.x + 200, start.y - 20, { steps: 8 });
  await page.mouse.up();
  expect(await paintedPixels(page, 1)).toBeGreaterThan(100);
  await expectSaved(page);

  const saved = await savedPage(page, pageId);
  expect(saved.content.elements).toHaveLength(1);
  expect(saved.content.elements[0]).toMatchObject({
    type: 'stroke',
    pressure: false,
    colour: 'okabe:black',
  });
  expect(saved.content.elements[0]!.points.length).toBeGreaterThan(5);

  await page.reload();
  await expect(surface(page)).toBeVisible();
  await expect.poll(() => paintedPixels(page, 1)).toBeGreaterThan(100);
});

test('a pen stroke keeps its pressure', async ({ page }) => {
  const pageId = await newNotebook(page, 'Pen ink');
  const start = await at(page, 0.3, 0.4);
  const points = Array.from({ length: 20 }, (_, i) => ({
    x: start.x + i * 8,
    y: start.y + Math.sin(i / 3) * 20,
    pressure: 0.2 + (i / 20) * 0.7,
  }));
  await simulatedStroke(page, 'pen', points);
  await expectSaved(page);
  const [stroke] = (await savedPage(page, pageId)).content.elements;
  expect(stroke!.pressure).toBe(true);
  const pressures = stroke!.points.map((p) => p[2]!);
  expect(Math.min(...pressures)).toBeLessThan(0.3);
  expect(Math.max(...pressures)).toBeGreaterThan(0.8);
});

test('a finger scrolls instead of drawing', async ({ page }) => {
  const pageId = await newNotebook(page, 'Finger');
  const start = await at(page, 0.5, 0.6);
  const before = await paintedPixels(page, 0);
  await simulatedStroke(
    page,
    'touch',
    Array.from({ length: 10 }, (_, i) => ({ x: start.x, y: start.y - i * 20, pressure: 0 })),
  );
  // The paper moved up (scrolled), and nothing was drawn or saved.
  await page.waitForTimeout(800);
  expect(await paintedPixels(page, 1)).toBe(0);
  expect((await savedPage(page, pageId)).content.elements).toHaveLength(0);
  expect(await paintedPixels(page, 0)).not.toBe(before);
});

test('zoom with the buttons and the keyboard; Ctrl+0 fits the page again', async ({ page }) => {
  await newNotebook(page, 'Zoom');
  const level = page.getByRole('button', { name: /^\d+ %/ });
  const fitted = await level.textContent();
  await page.getByRole('button', { name: /Zoom in/ }).click();
  await expect(level).not.toHaveText(fitted!);
  await page.keyboard.press('Control+0');
  await expect(level).toHaveText(fitted!);
  await page.keyboard.press('Control+-');
  await expect(level).not.toHaveText(fitted!);
  await level.click();
  await expect(level).toHaveText(fitted!);
});

test('dark mode shows dark paper and light ink, without changing the saved colour', async ({
  page,
}) => {
  const pageId = await newNotebook(page, 'Dark paper');
  const start = await at(page, 0.4, 0.3);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 150, start.y, { steps: 10 });
  await page.mouse.up();
  await expectSaved(page);

  const pixel = (layer: number, fx: number, fy: number) =>
    page.evaluate(`(() => {
      const canvas = document.querySelectorAll('[data-testid="page-surface"] canvas')[${layer}];
      const x = Math.round(canvas.width * ${fx}), y = Math.round(canvas.height * ${fy});
      return Array.from(canvas.getContext('2d').getImageData(x, y, 1, 1).data);
    })()`) as Promise<number[]>;
  const brightness = ([r, g, b]: number[]) => (r! + g! + b!) / 3;

  await page.getByRole('radio', { name: 'Light' }).click();
  await expect.poll(async () => brightness(await pixel(0, 0.5, 0.6))).toBeGreaterThan(200);
  await page.getByRole('radio', { name: 'Dark' }).click();
  await expect.poll(async () => brightness(await pixel(0, 0.5, 0.6))).toBeLessThan(60);
  // The stroke is drawn in a light colour now.
  const inkLine = await page.evaluate(`(() => {
    const canvas = document.querySelectorAll('[data-testid="page-surface"] canvas')[1];
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let best = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 255) best = Math.max(best, (data[i] + data[i + 1] + data[i + 2]) / 3);
    }
    return best;
  })()`);
  expect(inkLine).toBeGreaterThan(200);
  expect((await savedPage(page, pageId)).content.elements[0]!.colour).toBe('okabe:black');
  await page.getByRole('radio', { name: 'System' }).click();
});
