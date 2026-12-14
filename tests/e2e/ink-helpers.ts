/**
 * Helpers for the browser tests of writing on pages (ink.spec.ts, lasso.spec.ts).
 * Code that runs inside the browser is written as text, because the tests' TypeScript has no
 * browser types.
 */
import { expect, test, type Page } from '@playwright/test';

export interface SavedPage {
  revision: number;
  content: {
    elements: {
      id: string;
      type: string;
      tool: string;
      width: number;
      pressure: boolean;
      colour: string;
      points: number[][];
    }[];
  };
}

/** A new notebook, opened on its first page; returns the page's ID. */
export async function newNotebook(page: Page, name: string): Promise<string> {
  await page.goto('/');
  await page.getByRole('button', { name: 'New notebook' }).click();
  const dialog = page.getByRole('dialog', { name: 'New notebook' });
  await dialog.getByLabel('Name').fill(name);
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/page\/[0-9a-f-]+$/);
  await expect(surface(page)).toBeVisible();
  return page.url().split('/').pop()!;
}

export function surface(page: Page) {
  return page.getByTestId('page-surface');
}

export async function savedPage(page: Page, pageId: string): Promise<SavedPage> {
  const response = await page.request.get(`/api/v1/pages/${pageId}`);
  expect(response.ok()).toBe(true);
  return (await response.json()) as SavedPage;
}

/** A position inside the drawing area, as a fraction of its size. */
export async function at(page: Page, fx: number, fy: number) {
  const box = (await surface(page).boundingBox())!;
  return { x: box.x + box.width * fx, y: box.y + box.height * fy };
}

/** How many pixels of a layer are not transparent (0 paper, 1 ink, 2 live). */
export function paintedPixels(page: Page, layer: number): Promise<number> {
  return page.evaluate(`(() => {
    const canvas = document.querySelectorAll('[data-testid="page-surface"] canvas')[${layer}];
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count++;
    return count;
  })()`);
}

/** The paper layer's painted pixels, once the engine has drawn it (0 before that). */
export async function drawnPaper(page: Page): Promise<number> {
  await expect.poll(() => paintedPixels(page, 0)).toBeGreaterThan(0);
  return paintedPixels(page, 0);
}

/** Like `paintedPixels`, but only in a band of columns (fractions of the width). */
export function paintedPixelsBetween(page: Page, layer: number, from: number, to: number) {
  return page.evaluate(`(() => {
    const canvas = document.querySelectorAll('[data-testid="page-surface"] canvas')[${layer}];
    const x0 = Math.round(canvas.width * ${from}), x1 = Math.round(canvas.width * ${to});
    const data = canvas.getContext('2d').getImageData(x0, 0, x1 - x0, canvas.height).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count++;
    return count;
  })()`) as Promise<number>;
}

/** Sends a simulated pen or finger stroke through the given points. */
export async function simulatedStroke(
  page: Page,
  kind: 'pen' | 'touch',
  points: { x: number; y: number; pressure: number }[],
  pointerId = 7,
  /** The pen's eraser end instead of its tip (Wacom, Surface pen, S Pen with button). */
  eraserEnd = false,
) {
  const down = eraserEnd ? 32 : 1;
  const send = (type: string, p: { x: number; y: number; pressure: number }, buttons: number) =>
    page.evaluate(`document.querySelector('[data-testid="page-surface"]').dispatchEvent(
      new PointerEvent('${type}', {
        bubbles: true, cancelable: true, isPrimary: true, pointerId: ${pointerId},
        pointerType: '${kind}', clientX: ${p.x}, clientY: ${p.y}, pressure: ${p.pressure},
        button: ${type === 'pointermove' ? -1 : eraserEnd ? 5 : 0}, buttons: ${buttons},
        width: 1, height: 1,
      }))`);
  await send('pointerdown', points[0]!, down);
  for (const point of points.slice(1)) await send('pointermove', point, down);
  await send('pointerup', points.at(-1)!, 0);
}

export async function expectSaved(page: Page) {
  await expect(page.locator('[data-save-status]')).toHaveText('Saved');
}

export async function mouseStroke(page: Page, fx: number, fy: number) {
  const start = await at(page, fx, fy);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 100, start.y + 10, { steps: 8 });
  await page.mouse.up();
}

/** A vertical mouse drag through the middle of the stroke `mouseStroke` draws at (fx, fy). */
export async function dragAcross(page: Page, fx: number, fy: number) {
  const start = await at(page, fx, fy);
  await page.mouse.move(start.x + 50, start.y - 40);
  await page.mouse.down();
  await page.mouse.move(start.x + 50, start.y + 50, { steps: 10 });
  await page.mouse.up();
}

export const ids = async (page: Page, pageId: string) =>
  (await savedPage(page, pageId)).content.elements.map((e) => e.id);

const PEN_COLOURS = [
  'okabe:black',
  'okabe:blue',
  'okabe:sky-blue',
  'okabe:bluish-green',
  'okabe:yellow',
  'okabe:orange',
  'okabe:vermillion',
  'okabe:reddish-purple',
];

/** The standard tools (as STANDARD_TOOLS in packages/schema/src/pen.ts). */
export const STANDARD_TOOLS = {
  pen: { colours: PEN_COLOURS, widths: [0.35, 0.6, 1], colour: 'okabe:black', width: 0.6 },
  pencil: { colours: PEN_COLOURS, widths: [0.35, 0.6, 1], colour: 'okabe:black', width: 0.6 },
  highlighter: {
    colours: ['okabe:yellow', 'okabe:bluish-green', 'okabe:reddish-purple', 'okabe:sky-blue'],
    widths: [3, 5, 8],
    colour: 'okabe:yellow',
    width: 5,
  },
  eraser: { mode: 'stroke', size: 'medium', highlighterOnly: false },
};

/**
 * Back to the standard tools (or saves the given ones). They are saved with the user, and all tests of a browser share one
 * user: tests that change the pens live in ink.spec.ts (its tests run one after another) and
 * start from here.
 */
export async function resetTools(page: Page, tools: object = STANDARD_TOOLS) {
  // Before the first page is opened there is no page to send the request from: name the app's
  // address, or the server refuses it (protection against requests from other sites).
  const origin = String(test.info().project.use.baseURL);
  const response = await page.request.put('/api/v1/settings/tools', {
    data: tools,
    headers: { origin },
  });
  expect(response.ok(), await response.text()).toBe(true);
}
