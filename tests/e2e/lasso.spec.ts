/**
 * The lasso (Phase 3b): select strokes with a loop, then move, resize, recolour, copy, paste,
 * duplicate and delete them; every change can be undone and redone.
 */
import { expect, test, type Page } from '@playwright/test';
import {
  at,
  expectSaved,
  ids,
  mouseStroke,
  newNotebook,
  savedPage,
  simulatedStroke,
} from './ink-helpers.ts';

/** Draws a loop with the mouse around the stroke `mouseStroke` draws at (fx, fy). */
async function loopAround(page: Page, fx: number, fy: number) {
  const s = await at(page, fx, fy);
  await page.mouse.move(s.x - 20, s.y - 25);
  await page.mouse.down();
  for (const [x, y] of [
    [s.x + 125, s.y - 25],
    [s.x + 125, s.y + 35],
    [s.x - 20, s.y + 35],
    [s.x - 20, s.y - 20],
  ]) {
    await page.mouse.move(x!, y!, { steps: 6 });
  }
  await page.mouse.up();
}

/** A mouse drag from one point to another (moves a selection or a corner handle). */
async function drag(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 8 });
  await page.mouse.up();
}

async function chooseLasso(page: Page) {
  await page.getByRole('button', { name: 'Lasso (select)' }).click();
}

/** Back to the pen for the other tests (the tool is remembered on this device). */
async function choosePen(page: Page) {
  await page.getByRole('button', { name: 'Pen', exact: true }).click();
}

const firstX = async (page: Page, pageId: string, id: string) =>
  (await savedPage(page, pageId)).content.elements.find((e) => e.id === id)?.points[0]?.[0];

test('lasso: select a stroke, move it, and undo and redo the move', async ({ page }) => {
  const pageId = await newNotebook(page, 'Lasso move');
  await mouseStroke(page, 0.2, 0.2);
  await mouseStroke(page, 0.2, 0.6);
  await expect.poll(() => ids(page, pageId)).toHaveLength(2);
  const before = await savedPage(page, pageId);

  await chooseLasso(page);
  await expect(page.getByRole('button', { name: 'Delete (Delete key)' })).toBeDisabled();
  await loopAround(page, 0.2, 0.2);
  await expect(page.getByRole('button', { name: 'Delete (Delete key)' })).toBeEnabled();

  // Drag from the middle of the selected stroke, 80 px to the right.
  const s = await at(page, 0.2, 0.2);
  await drag(page, { x: s.x + 50, y: s.y + 5 }, 80, 0);
  await expectSaved(page);
  const [moved, other] = before.content.elements;
  const startX = moved!.points[0]![0]!;
  await expect.poll(() => firstX(page, pageId, moved!.id)).toBeGreaterThan(startX + 10);
  // The other stroke stayed where it was; IDs are kept.
  expect(await firstX(page, pageId, other!.id)).toBe(other!.points[0]![0]);

  await page.keyboard.press('Control+Z');
  await expect.poll(() => firstX(page, pageId, moved!.id)).toBe(startX);
  await page.keyboard.press('Control+Shift+Z');
  await expect.poll(() => firstX(page, pageId, moved!.id)).toBeGreaterThan(startX + 10);
  await choosePen(page);
});

test('lasso: resize from a corner keeps the proportions and scales the width', async ({ page }) => {
  const pageId = await newNotebook(page, 'Lasso resize');
  await mouseStroke(page, 0.3, 0.3);
  await expect.poll(() => ids(page, pageId)).toHaveLength(1);
  const [original] = (await savedPage(page, pageId)).content.elements;

  await chooseLasso(page);
  await loopAround(page, 0.3, 0.3);
  // The frame's bottom-right handle is a little beyond the stroke's end (+100, +10 px).
  const s = await at(page, 0.3, 0.3);
  const corner = await findCorner(page, s);
  await drag(page, corner, 100, 10);
  await expectSaved(page);
  const [resized] = (await savedPage(page, pageId)).content.elements;
  expect(resized!.id).toBe(original!.id);
  const length = (e: typeof original) => e!.points.at(-1)![0]! - e!.points[0]![0]!;
  expect(length(resized) / length(original)).toBeGreaterThan(1.5);
  expect(resized!.width).toBeGreaterThan(original!.width * 1.5);
  await page.keyboard.press('Control+Z');
  await expect
    .poll(async () => (await savedPage(page, pageId)).content.elements[0])
    .toEqual(original);
  await choosePen(page);
});

/**
 * The bottom-right corner handle: the frame lies 8 px around the ink, so it is near the
 * stroke's end. Search where the live layer has painted the handle's square.
 */
async function findCorner(page: Page, strokeStart: { x: number; y: number }) {
  const box = (await page.getByTestId('page-surface').boundingBox())!;
  const found = (await page.evaluate(`(() => {
    const canvas = document.querySelectorAll('[data-testid="page-surface"] canvas')[2];
    const ratio = canvas.width / ${box.width};
    const ctx = canvas.getContext('2d');
    // Scan down-right of the stroke's end for the lowest, rightmost painted pixel.
    const x0 = Math.round((${strokeStart.x - box.x} + 90) * ratio);
    const y0 = Math.round((${strokeStart.y - box.y}) * ratio);
    const w = Math.round(60 * ratio), h = Math.round(60 * ratio);
    const data = ctx.getImageData(x0, y0, w, h).data;
    let best = null;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 0 && (!best || x + y > best.x + best.y)) best = { x, y };
    }
    return best && { x: (x0 + best.x) / ratio, y: (y0 + best.y) / ratio };
  })()`)) as { x: number; y: number } | null;
  expect(found).not.toBeNull();
  // The handle is 12 px; its outer corner was found: grab its middle.
  return { x: box.x + found!.x - 5, y: box.y + found!.y - 5 };
}

test('lasso: recolour, then delete with the Delete key; undo brings it back', async ({ page }) => {
  const pageId = await newNotebook(page, 'Lasso recolour');
  await mouseStroke(page, 0.3, 0.3);
  await expect.poll(() => ids(page, pageId)).toHaveLength(1);
  const [original] = (await savedPage(page, pageId)).content.elements;
  const colour = async () => (await savedPage(page, pageId)).content.elements[0]?.colour;

  await chooseLasso(page);
  await loopAround(page, 0.3, 0.3);
  // The pen's colours are offered (they are saved with the user, and ink.spec.ts changes them
  // meanwhile): take the last one that is not the stroke's colour.
  await page.getByRole('button', { name: 'Recolour', exact: true }).click();
  const offered = page.getByRole('group', { name: 'Recolour selection' }).getByRole('button');
  await expect(offered.first()).toBeVisible();
  const choices = await offered.all();
  await choices.at(-1)!.click();
  await expect(offered).toHaveCount(0); // the popover closed
  await expect.poll(colour).not.toBe(original!.colour);

  await page.keyboard.press('Delete');
  await expect.poll(() => ids(page, pageId)).toEqual([]);
  await page.keyboard.press('Control+Z');
  await expect.poll(() => ids(page, pageId)).toEqual([original!.id]);
  await page.keyboard.press('Control+Z');
  await expect.poll(colour).toBe(original!.colour);
  await choosePen(page);
});

test('lasso: a tap outside the frame ends the selection', async ({ page }) => {
  const pageId = await newNotebook(page, 'Lasso tap');
  await mouseStroke(page, 0.3, 0.3);
  await expect.poll(() => ids(page, pageId)).toHaveLength(1);
  await chooseLasso(page);
  await loopAround(page, 0.3, 0.3);
  await expect(page.getByRole('button', { name: 'Delete (Delete key)' })).toBeEnabled();
  const away = await at(page, 0.8, 0.8);
  await page.mouse.click(away.x, away.y);
  await expect(page.getByRole('button', { name: 'Delete (Delete key)' })).toBeDisabled();
  await page.keyboard.press('Delete');
  await expectSaved(page);
  expect(await ids(page, pageId)).toHaveLength(1);
  await choosePen(page);
});

test('lasso: copy and paste with the keyboard, duplicate and paste with the buttons', async ({
  page,
}) => {
  const pageId = await newNotebook(page, 'Lasso copy');
  await mouseStroke(page, 0.2, 0.2);
  await expect.poll(() => ids(page, pageId)).toHaveLength(1);
  const [original] = await ids(page, pageId);

  await chooseLasso(page);
  await loopAround(page, 0.2, 0.2);
  await page.keyboard.press('Control+C');
  // Paste where the mouse is.
  const there = await at(page, 0.6, 0.6);
  await page.mouse.move(there.x, there.y);
  await page.keyboard.press('Control+V');
  await expect.poll(() => ids(page, pageId)).toHaveLength(2);
  const pasted = (await savedPage(page, pageId)).content.elements.find((e) => e.id !== original)!;
  const first = (await savedPage(page, pageId)).content.elements.find((e) => e.id === original)!;
  expect(pasted.points[0]![0]!).toBeGreaterThan(first.points[0]![0]! + 20);

  // The pasted strokes are selected: Duplicate copies them again.
  await page.getByRole('button', { name: 'Duplicate' }).click();
  await expect.poll(() => ids(page, pageId)).toHaveLength(3);
  await page.getByRole('button', { name: 'Paste (Ctrl+V)' }).click();
  await expect.poll(() => ids(page, pageId)).toHaveLength(4);

  // Each was one step: three undos leave the original.
  for (let i = 0; i < 3; i++) await page.keyboard.press('Control+Z');
  await expect.poll(() => ids(page, pageId)).toEqual([original]);
  await choosePen(page);
});

test('lasso with a pen: loop and move', async ({ page }) => {
  const pageId = await newNotebook(page, 'Lasso pen');
  await mouseStroke(page, 0.3, 0.3);
  await expect.poll(() => ids(page, pageId)).toHaveLength(1);
  const [stroke] = (await savedPage(page, pageId)).content.elements;
  await chooseLasso(page);
  const s = await at(page, 0.3, 0.3);
  const loop = [
    [-20, -25],
    [125, -25],
    [125, 35],
    [-20, 35],
    [-20, -20],
  ].map(([dx, dy]) => ({ x: s.x + dx!, y: s.y + dy!, pressure: 0.12 }));
  await simulatedStroke(page, 'pen', loop);
  await simulatedStroke(page, 'pen', [
    { x: s.x + 50, y: s.y + 5, pressure: 0.12 },
    { x: s.x + 70, y: s.y + 45, pressure: 0.12 },
    { x: s.x + 90, y: s.y + 85, pressure: 0.12 },
  ]);
  await expectSaved(page);
  const [moved] = (await savedPage(page, pageId)).content.elements;
  expect(moved!.points[0]![1]!).toBeGreaterThan(stroke!.points[0]![1]! + 10);
  await choosePen(page);
});
