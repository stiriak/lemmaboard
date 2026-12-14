/**
 * Writing on pages (Phase 3a): drawing with mouse, pen and finger, saving, zoom, dark mode.
 *
 * Playwright has no real pen, so pen and finger input is simulated by sending Pointer Events
 * with `pointerType: 'pen'` / `'touch'` and a pressure, as a tablet's browser would.
 * Code that runs inside the browser is written as text, because the tests' TypeScript has no
 * browser types.
 */
import { expect, test, type Page } from '@playwright/test';
import { chooseTheme, openSettings } from './helpers.ts';
import {
  at,
  dragAcross,
  drawnPaper,
  expectSaved,
  ids,
  mouseStroke,
  newNotebook,
  paintedPixels,
  paintedPixelsBetween,
  resetTools,
  savedPage,
  STANDARD_TOOLS,
  simulatedStroke,
  surface,
} from './ink-helpers.ts';

// The pens are saved with the user: every test starts with the standard ones.
test.beforeEach(async ({ page }) => {
  await resetTools(page);
});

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
  // (Not the colour: the Menu → Pen test may change the default at the same time.)
  expect(saved.content.elements[0]).toMatchObject({ type: 'stroke', pressure: false });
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

test('ink near the edge of the page stays visible after zooming out and back in', async ({
  page,
}) => {
  // Wide enough that the toolbar never wraps: a resized drawing area resets the canvases,
  // which used to hide this bug.
  await page.setViewportSize({ width: 1600, height: 900 });
  await newNotebook(page, 'Zoom edge');
  // A stroke near the page's left edge: outside the small view you get when zoomed out.
  const start = await at(page, 0.08, 0.3);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 40, start.y + 40, { steps: 6 });
  await page.mouse.up();
  await expectSaved(page);
  const fitted = await paintedPixels(page, 1);
  expect(fitted).toBeGreaterThan(0);

  // Ctrl+wheel in the middle of the page: out, then back in by the same amount. The event is
  // sent directly, because Playwright has no mouse wheel for the iPad's (mobile) WebKit.
  const middle = await at(page, 0.5, 0.5);
  const ctrlWheel = (deltaY: number) =>
    page.evaluate(`document.querySelector('[data-testid="page-surface"]').dispatchEvent(
      new WheelEvent('wheel', {
        bubbles: true, cancelable: true, ctrlKey: true, deltaY: ${deltaY},
        clientX: ${middle.x}, clientY: ${middle.y},
      }))`);
  await ctrlWheel(30);
  await expect.poll(() => paintedPixels(page, 1)).toBeLessThan(fitted);
  // Zoomed out, the page no longer reaches the left edge, so no ink may be left there.
  // (The bug: the old drawing stayed there, and new ink only appeared in the middle.)
  expect(await paintedPixelsBetween(page, 1, 0, 0.12)).toBe(0);
  await ctrlWheel(-30);
  // Back to (almost) the same view: zoomed out, the page was centred, so it may sit a little
  // differently. The bug drew no ink at all near the edge; now the stroke is there again.
  await expect.poll(() => paintedPixelsBetween(page, 1, 0, 0.15)).toBeGreaterThan(0);
  expect(await paintedPixels(page, 1)).toBeGreaterThan(fitted * 0.7);
});

test('dark mode shows dark paper and light ink, without changing the saved colour', async ({
  page,
}) => {
  const pageId = await newNotebook(page, 'Dark paper');
  await page
    .getByRole('group', { name: 'Pen colours' })
    .getByRole('button', { name: 'Black' })
    .click();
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

  await chooseTheme(page, 'Light');
  await expect.poll(async () => brightness(await pixel(0, 0.5, 0.6))).toBeGreaterThan(200);
  await chooseTheme(page, 'Dark');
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
  await chooseTheme(page, 'System');
});

/** A short horizontal mouse stroke at a fraction of the drawing area. */

test('the eraser removes whole strokes; undo and redo bring them back and take them again', async ({
  page,
}) => {
  const pageId = await newNotebook(page, 'Eraser');
  await mouseStroke(page, 0.3, 0.3);
  await mouseStroke(page, 0.3, 0.6);
  await expect.poll(() => ids(page, pageId)).toHaveLength(2);
  const [first, second] = await ids(page, pageId);

  await page.getByRole('button', { name: 'Eraser', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Whole strokes' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await dragAcross(page, 0.3, 0.3);
  await expect.poll(() => ids(page, pageId)).toEqual([second]);

  await page.getByRole('button', { name: /^Undo/ }).click();
  await expect.poll(() => ids(page, pageId)).toEqual(expect.arrayContaining([first, second]));
  await page.keyboard.press('Control+Shift+Z');
  await expect.poll(() => ids(page, pageId)).toEqual([second]);
  // Back to the pen for the other tests (the tool is remembered on this device).
  await page.getByRole('button', { name: 'Pen', exact: true }).click();
});

test('the partial eraser cuts a stroke in two', async ({ page }) => {
  const pageId = await newNotebook(page, 'Partial eraser');
  await mouseStroke(page, 0.3, 0.3);
  await expect.poll(() => ids(page, pageId)).toHaveLength(1);
  const [original] = await ids(page, pageId);

  await page.getByRole('button', { name: 'Eraser', exact: true }).click();
  await page.getByRole('button', { name: 'Partial', exact: true }).click();
  await page.getByRole('button', { name: 'Small eraser' }).click();
  await dragAcross(page, 0.3, 0.3);
  await expect.poll(() => ids(page, pageId)).toHaveLength(2);
  expect(await ids(page, pageId)).not.toContain(original);

  // Undo puts the whole stroke back.
  await page.keyboard.press('Control+Z');
  await expect.poll(() => ids(page, pageId)).toEqual([original]);
  await page.getByRole('button', { name: 'Whole strokes' }).click();
  await page.getByRole('button', { name: 'Pen', exact: true }).click();
});

test('the eraser end of a pen erases while the pen tool is chosen', async ({ page }) => {
  const pageId = await newNotebook(page, 'Eraser end');
  await mouseStroke(page, 0.3, 0.3);
  await expect.poll(() => ids(page, pageId)).toHaveLength(1);
  await expect(page.getByRole('button', { name: 'Pen', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const start = await at(page, 0.3, 0.3);
  const across = Array.from({ length: 10 }, (_, i) => ({
    x: start.x + 50,
    y: start.y - 40 + i * 10,
    pressure: 0.5,
  }));
  await simulatedStroke(page, 'pen', across, 7, true);
  await expect.poll(() => ids(page, pageId)).toEqual([]);
});

/** Brightness (0–255) of the ink layer at a point of the window. */
function inkBrightnessAt(page: Page, point: { x: number; y: number }) {
  return page.evaluate(`(() => {
    const canvas = document.querySelectorAll('[data-testid="page-surface"] canvas')[1];
    const rect = canvas.getBoundingClientRect();
    const scale = canvas.width / rect.width;
    const x = Math.round((${point.x} - rect.left) * scale);
    const y = Math.round((${point.y} - rect.top) * scale);
    const [r, g, b, a] = canvas.getContext('2d').getImageData(x, y, 1, 1).data;
    return a === 0 ? 255 : (r + g + b) / 3;
  })()`) as Promise<number>;
}

const tools = (page: Page) => page.getByRole('group', { name: 'Tool' });

test('pencil and highlighter keep their own colour and width; highlighting lies behind the ink', async ({
  page,
}) => {
  const pageId = await newNotebook(page, 'Highlighter');
  await chooseTheme(page, 'Light');
  await mouseStroke(page, 0.3, 0.3);
  await expect.poll(() => ids(page, pageId)).toHaveLength(1);

  await tools(page).getByRole('button', { name: 'Highlighter' }).click();
  const yellow = page.getByRole('group', { name: 'Highlighter colours' }).getByRole('button', {
    name: 'Yellow',
  });
  await expect(yellow).toHaveAttribute('aria-pressed', 'true');
  await mouseStroke(page, 0.3, 0.3); // right over the ink
  await expect.poll(async () => (await savedPage(page, pageId)).content.elements).toHaveLength(2);
  expect((await savedPage(page, pageId)).content.elements[1]).toMatchObject({
    tool: 'highlighter',
    colour: 'okabe:yellow',
    width: 5,
    pressure: false,
  });
  // The middle of the (black) ink line is still dark: the yellow is behind it, not over it.
  const start = await at(page, 0.3, 0.3);
  await expect
    .poll(() => inkBrightnessAt(page, { x: start.x + 50, y: start.y + 5 }))
    .toBeLessThan(60);

  await tools(page).getByRole('button', { name: 'Pencil' }).click();
  await page
    .getByRole('group', { name: 'Pencil colours' })
    .getByRole('button', { name: 'Blue', exact: true })
    .click();
  await mouseStroke(page, 0.3, 0.6);
  await expect.poll(async () => (await savedPage(page, pageId)).content.elements).toHaveLength(3);
  expect((await savedPage(page, pageId)).content.elements[2]).toMatchObject({
    tool: 'pencil',
    colour: 'okabe:blue',
  });

  // Each tool still has its own colour.
  await tools(page).getByRole('button', { name: 'Highlighter' }).click();
  await expect(yellow).toHaveAttribute('aria-pressed', 'true');
  await tools(page).getByRole('button', { name: 'Pen', exact: true }).click();
  await expect(
    page
      .getByRole('group', { name: 'Pen colours' })
      .getByRole('button', { name: 'Blue', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false');
  await chooseTheme(page, 'System');
});

test('the laser pointer shows a trail that fades away, and saves nothing', async ({ page }) => {
  const pageId = await newNotebook(page, 'Laser');
  await tools(page)
    .getByRole('button', { name: /Laser pointer/ })
    .click();
  // On the top layer while drawing (checked before lifting: on a slow machine the trail may
  // already have faded by the time the count comes back)...
  const start = await at(page, 0.3, 0.3);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 100, start.y + 10, { steps: 8 });
  // The trail shows only the last second of movement, and a slow machine (CI's WebKit) may
  // take longer than that between moving and counting: keep moving while checking.
  let x = start.x + 100;
  await expect
    .poll(async () => {
      x += 4;
      await page.mouse.move(x, start.y + 10);
      return paintedPixels(page, 2);
    })
    .toBeGreaterThan(0);
  await page.mouse.up();
  // ...gone after about a second.
  await expect.poll(() => paintedPixels(page, 2), { timeout: 4000 }).toBe(0);
  expect(await paintedPixels(page, 1)).toBe(0);
  expect(await ids(page, pageId)).toEqual([]);
  await expect(page.getByRole('button', { name: /^Undo/ })).toBeDisabled();
});

test('“Highlighter only” erases the highlighting and keeps the ink', async ({ page }) => {
  const pageId = await newNotebook(page, 'Highlighter only');
  await mouseStroke(page, 0.3, 0.3);
  await tools(page).getByRole('button', { name: 'Highlighter' }).click();
  await mouseStroke(page, 0.3, 0.3);
  await expect.poll(() => ids(page, pageId)).toHaveLength(2);
  const [ink] = await ids(page, pageId);

  await tools(page).getByRole('button', { name: 'Eraser' }).click();
  await page.getByRole('checkbox', { name: 'Highlighter only' }).check();
  await dragAcross(page, 0.3, 0.3);
  await expect.poll(() => ids(page, pageId)).toEqual([ink]);
});

test('undo and redo strokes, with the buttons and the keyboard', async ({ page }) => {
  const pageId = await newNotebook(page, 'Undo');
  const undo = page.getByRole('button', { name: /^Undo/ });
  const redo = page.getByRole('button', { name: /^Redo/ });
  await expect(undo).toBeDisabled();
  await mouseStroke(page, 0.3, 0.3);
  await mouseStroke(page, 0.3, 0.5);
  await undo.click();
  await expectSaved(page);
  expect((await savedPage(page, pageId)).content.elements).toHaveLength(1);
  await page.keyboard.press('Control+z');
  await expectSaved(page);
  expect((await savedPage(page, pageId)).content.elements).toHaveLength(0);
  expect(await paintedPixels(page, 1)).toBe(0);
  await expect(undo).toBeDisabled();
  await redo.click();
  await page.keyboard.press('Control+Shift+Z');
  await expectSaved(page);
  expect((await savedPage(page, pageId)).content.elements).toHaveLength(2);
  await expect(redo).toBeDisabled();
});

test('the toolbar changes colour and width of the next stroke', async ({ page }) => {
  const pageId = await newNotebook(page, 'Toolbar');
  await page
    .getByRole('group', { name: 'Pen colours' })
    .getByRole('button', { name: 'Red' })
    .click();
  await page.getByRole('button', { name: /Thick/ }).click();
  await expect(page.getByRole('button', { name: /Thick/ })).toHaveAttribute('aria-pressed', 'true');
  await mouseStroke(page, 0.3, 0.3);
  await expectSaved(page);
  expect((await savedPage(page, pageId)).content.elements[0]).toMatchObject({
    colour: 'okabe:vermillion',
    width: 1,
  });
});

test('the pen chosen in the toolbar stays when switching pages', async ({ page }) => {
  await newNotebook(page, 'Pen stays');
  await page.getByRole('button', { name: /Fine/ }).click();
  await page
    .getByRole('group', { name: 'Pen colours' })
    .getByRole('button', { name: 'Green' })
    .click();
  const firstPage = page.url();
  await page.getByRole('button', { name: 'New page' }).first().click();
  await expect(page).not.toHaveURL(firstPage);
  await expect(page.getByRole('button', { name: /Fine/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByRole('group', { name: 'Pen colours' }).getByRole('button', { name: 'Green' }),
  ).toHaveAttribute('aria-pressed', 'true');
});

test('Menu → Pens: the slots of every tool, and back to the standard colours', async ({ page }) => {
  await newNotebook(page, 'Pens dialog');
  const dialog = await openSettings(page, 'Pens');
  const penColours = dialog.getByRole('group', { name: 'Pen colours' });
  // In the dialog a tap opens the slot's popover at once.
  await penColours.getByRole('button', { name: 'Blue', exact: true }).click();
  await page.getByRole('button', { name: 'Remove this colour' }).click();
  await expect(penColours.getByRole('button', { name: 'Blue', exact: true })).toHaveCount(0);
  await expect
    .poll(async () => (await (await page.request.get('/api/v1/settings')).json()).tools.pen.colours)
    .not.toContain('okabe:blue');
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(
    page
      .getByRole('group', { name: 'Pen colours' })
      .getByRole('button', { name: 'Blue', exact: true }),
  ).toHaveCount(0);

  await openSettings(page, 'Pens');
  await dialog
    .getByRole('group', { name: 'Pen', exact: true })
    .getByRole('button', { name: 'Back to the standard colours' })
    .click();
  await expect(penColours.getByRole('button', { name: 'Blue', exact: true })).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Done' }).click();
});

test('colour slots: change in place, own colour, remove, reorder; the same after a reload', async ({
  page,
}) => {
  const pageId = await newNotebook(page, 'Colour slots');
  const colours = page.getByRole('group', { name: 'Pen colours' });
  const labels = () =>
    colours
      .getByRole('button')
      .evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label')));

  // Tap the colour in use again: its popover; remove it, the neighbour is used instead.
  await colours.getByRole('button', { name: 'Black' }).click();
  await page.getByRole('button', { name: 'Remove this colour' }).click();
  await expect(colours.getByRole('button', { name: 'Black' })).toHaveCount(0);
  await expect(colours.getByRole('button', { name: 'Blue', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  // "+" adds a slot: an own colour, which is then in use.
  await colours.getByRole('button', { name: 'Add a pen colour' }).click();
  const picker = page.getByLabel('Own colour', { exact: true });
  await picker.fill('#ff8800'); // sends "input" and "change", as the picker does when closed
  const own = colours.getByRole('button', { name: 'Own colour #ff8800' });
  await expect(own).toHaveAttribute('aria-pressed', 'true');
  await mouseStroke(page, 0.3, 0.3);
  await expect
    .poll(async () => (await savedPage(page, pageId)).content.elements[0]?.colour)
    .toBe('custom:#ff8800');

  // Drag the own colour to the front.
  const from = (await own.boundingBox())!;
  const to = (await colours.getByRole('button', { name: 'Blue', exact: true }).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + 4, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect.poll(async () => (await labels())[0]).toBe('Own colour #ff8800');

  const order = await labels();
  await expect
    .poll(
      async () => (await (await page.request.get('/api/v1/settings')).json()).tools.pen.colours[0],
    )
    .toBe('custom:#ff8800');
  await page.reload();
  await expect.poll(labels).toEqual(order);
});

test('more than 8 colours: the rest are behind “More colours” in the toolbar', async ({ page }) => {
  const extra = ['custom:#ff8800', 'custom:#7a3fbf'];
  await resetTools(page, {
    ...STANDARD_TOOLS,
    pen: { ...STANDARD_TOOLS.pen, colours: [...STANDARD_TOOLS.pen.colours, ...extra] },
  });
  const pageId = await newNotebook(page, 'More colours');
  const colours = page.getByRole('group', { name: 'Pen colours' });
  await expect(colours.getByRole('button', { name: /^Own colour/ })).toHaveCount(0);
  await colours.getByRole('button', { name: 'More colours (2)' }).click();
  await page.getByRole('button', { name: 'Own colour #7a3fbf' }).click();
  // In use now: the "More colours" button shows it.
  await expect(colours.getByRole('button', { name: 'More colours (2)' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await mouseStroke(page, 0.3, 0.3);
  await expect
    .poll(async () => (await savedPage(page, pageId)).content.elements[0]?.colour)
    .toBe('custom:#7a3fbf');
  // Menu → Pens shows all ten.
  const dialog = await openSettings(page, 'Pens');
  await expect(
    dialog.getByRole('group', { name: 'Pen colours' }).getByRole('button', { name: /^Own colour/ }),
  ).toHaveCount(2);
  await dialog.getByRole('button', { name: 'Done' }).click();
});

test('width slots: tap the width in use again to set it in mm', async ({ page }) => {
  const pageId = await newNotebook(page, 'Width slots');
  const medium = page.getByRole('button', { name: /^Medium \(/ });
  await expect(medium).toHaveAttribute('aria-pressed', 'true');
  await medium.click();
  const field = page.getByLabel('Medium width in mm');
  await field.fill('5');
  await expect(page.getByRole('button', { name: 'Set' })).toBeDisabled(); // a pen is at most 3 mm
  await field.fill('0.8');
  await field.press('Enter');
  await expect(page.getByRole('button', { name: 'Medium (0.8 mm)' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await mouseStroke(page, 0.3, 0.3);
  await expect
    .poll(async () => (await savedPage(page, pageId)).content.elements[0]?.width)
    .toBe(0.8);
});

test('a page fitted to the width stays fitted when the window changes size', async ({ page }) => {
  await newNotebook(page, 'Turning');
  const level = page.getByRole('button', { name: /^\d+ %/ });
  const before = await level.textContent();
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: Math.round(size.width * 0.75), height: size.height });
  await expect(level).not.toHaveText(before!);
  await page.keyboard.press('Control+0'); // fitting again changes nothing: it is fitted already
  const fitted = await level.textContent();
  await page.setViewportSize(size);
  await expect(level).toHaveText(before!);
  expect(fitted).not.toBe(before);
});

test('paper colour: dark paper in light mode shows light ink; Menu → Paper gives new pages my pattern', async ({
  page,
}) => {
  const pageId = await newNotebook(page, 'Paper colour');
  await chooseTheme(page, 'Light');
  await page
    .getByRole('group', { name: 'Pen colours' })
    .getByRole('button', { name: 'Black' })
    .click();
  await mouseStroke(page, 0.3, 0.3);
  await expectSaved(page);

  await page.getByRole('button', { name: /A4 portrait/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Paper for this page' });
  await dialog.getByText('Dark', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: /A4 portrait · Blank · Dark/ })).toBeVisible();

  const paperBrightness = () =>
    page.evaluate(`(() => {
      const canvas = document.querySelectorAll('[data-testid="page-surface"] canvas')[0];
      const [r, g, b] = canvas.getContext('2d').getImageData(canvas.width / 2, canvas.height * 0.7, 1, 1).data;
      return (r + g + b) / 3;
    })()`) as Promise<number>;
  await expect.poll(paperBrightness).toBeLessThan(60);
  // The width dots sit on the light toolbar, so they stay dark (light ink would be invisible).
  const dotBrightness = await page.evaluate(`(() => {
    const dot = document.querySelector('[aria-label="Pen widths"] button[aria-pressed="true"] span');
    const [r, g, b] = getComputedStyle(dot).backgroundColor.match(/\\d+/g).map(Number);
    return (r + g + b) / 3;
  })()`);
  expect(dotBrightness).toBeLessThan(100);
  const response = await page.request.get(`/api/v1/pages/${pageId}`);
  expect((await response.json()).paperColour).toBe('dark');

  // This notebook's new pages are lined...
  await page.getByRole('button', { name: 'Actions for Paper colour', exact: true }).first().click();
  await page.getByRole('menuitem', { name: 'Paper for new pages…' }).click();
  const notebookPaper = page.getByRole('dialog', { name: 'Paper for new pages' });
  await notebookPaper.getByLabel('Paper', { exact: true }).selectOption({ label: 'Lined' });
  await notebookPaper.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'New page' }).first().click();
  await expect(page.getByRole('button', { name: /A4 portrait · Lined/ })).toBeVisible();

  // ...until Menu → Paper says "my pattern" (blank, as the standard paper, so that tests
  // running at the same time are not affected).
  const standard = {
    template: 'blank',
    size: { kind: 'fixed', preset: 'a4', width: 210, height: 297 },
    colour: 'auto',
  };
  const all = (from: string) => ({ template: from, size: from, colour: from });
  await page.request.put('/api/v1/settings/new-page-paper', {
    data: { from: all('notebook'), paper: standard },
  });
  const settings = await openSettings(page, 'Paper');
  await settings.getByRole('radio', { name: 'Pattern: mine' }).click();
  await expect(settings.getByRole('region', { name: 'My paper' })).toBeVisible();
  await expect
    .poll(async () => (await (await page.request.get('/api/v1/settings')).json()).newPagePaper)
    .toEqual({ from: { ...all('notebook'), template: 'mine' }, paper: standard });
  // Only my part is shown: the pattern, not size or colour.
  const mine = settings.getByRole('region', { name: 'My paper' });
  await expect(mine.getByLabel('Paper', { exact: true })).toBeVisible();
  await expect(mine.getByLabel('Size')).toHaveCount(0);
  await settings.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'New page' }).first().click();
  // Blank pattern (mine), size from the notebook (A4 portrait).
  await expect(page.getByRole('button', { name: /^A4 portrait · Blank$/ })).toBeVisible();

  await page.request.put('/api/v1/settings/new-page-paper', {
    data: { from: all('notebook'), paper: standard },
  });
  await chooseTheme(page, 'System');
});

/**
 * Simulated fingers touching down together at (fx, fy) and lifted at once. All events go in one
 * call: a tap must be over within 0.35 s, and every call to the browser takes time.
 */
async function fingerTap(page: Page, fingers: number, fx: number, fy: number) {
  const start = await at(page, fx, fy);
  await page.evaluate(`(() => {
    const surface = document.querySelector('[data-testid="page-surface"]');
    const send = (type, id) => surface.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, isPrimary: id === 0, pointerId: 20 + id,
      pointerType: 'touch', clientX: ${start.x} + id * 60, clientY: ${start.y},
      pressure: type === 'pointerup' ? 0 : 0.5, button: 0, buttons: type === 'pointerup' ? 0 : 1,
      width: 10, height: 10,
    }));
    for (let id = 0; id < ${fingers}; id++) send('pointerdown', id);
    for (let id = 0; id < ${fingers}; id++) send('pointerup', id);
  })()`);
}

test('a two-finger tap undoes, a three-finger tap redoes', async ({ page }) => {
  const pageId = await newNotebook(page, 'Finger taps');
  await mouseStroke(page, 0.3, 0.3);
  await mouseStroke(page, 0.3, 0.5);
  await expect.poll(() => ids(page, pageId)).toHaveLength(2);
  await fingerTap(page, 2, 0.5, 0.7);
  await expect.poll(() => ids(page, pageId)).toHaveLength(1);
  await fingerTap(page, 3, 0.5, 0.7);
  await expect.poll(() => ids(page, pageId)).toHaveLength(2);
});

test('Menu → Writing: the touch debug overlay shows contacts on its own layer', async ({
  page,
}) => {
  await newNotebook(page, 'Debug overlay');
  const canvases = page.locator('[data-testid="page-surface"] canvas');
  await expect(canvases).toHaveCount(3);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: 'Writing' }).click();
  const dialog = page.getByRole('dialog', { name: 'Writing' });
  await dialog.getByText('For developers').click();
  await dialog.getByRole('checkbox', { name: 'Show the touch debug overlay' }).check();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(canvases).toHaveCount(4);

  const start = await at(page, 0.3, 0.3);
  await simulatedStroke(page, 'pen', [
    { x: start.x, y: start.y, pressure: 0.12 },
    { x: start.x + 80, y: start.y + 10, pressure: 0.12 },
  ]);
  await expect.poll(() => paintedPixels(page, 3)).toBeGreaterThan(100);

  // Off again (the setting is remembered on this device).
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: 'Writing' }).click();
  await dialog.getByText('For developers').click();
  await dialog.getByRole('checkbox', { name: 'Show the touch debug overlay' }).uncheck();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(canvases).toHaveCount(3);
});

/**
 * Simulated touches and pen strokes sent in one call, in order, so they happen within
 * palm rejection's take-back time. Each step: [type, kind, pointerId, fx, fy, size].
 */
type Step = ['down' | 'move' | 'up', 'pen' | 'touch', number, number, number, number?];
async function contacts(page: Page, steps: Step[]) {
  const box = await page.getByTestId('page-surface').boundingBox();
  const events = steps.map(([type, kind, id, fx, fy, size = 1]) => ({
    type: `pointer${type}`,
    kind,
    id,
    x: box!.x + box!.width * fx,
    y: box!.y + box!.height * fy,
    size,
  }));
  await page.evaluate(`(() => {
    const surface = document.querySelector('[data-testid="page-surface"]');
    for (const e of ${JSON.stringify(events)}) {
      surface.dispatchEvent(new PointerEvent(e.type, {
        bubbles: true, cancelable: true, pointerId: e.id, pointerType: e.kind,
        clientX: e.x, clientY: e.y, pressure: e.type === 'pointerup' ? 0 : 0.5,
        button: e.type === 'pointermove' ? -1 : 0, buttons: e.type === 'pointerup' ? 0 : 1,
        width: e.size, height: e.size,
      }));
    }
  })()`);
}

/** A finger (or palm) moving 0.25 of the page's height upwards in steps: a deliberate scroll. */
const swipe = (id: number, fx: number, size: number): Step[] => [
  ['down', 'touch', id, fx, 0.7, size],
  ...Array.from({ length: 5 }, (_, i): Step => [
    'move',
    'touch',
    id,
    fx,
    0.7 - (i + 1) * 0.05,
    size,
  ]),
  ['up', 'touch', id, fx, 0.45, size],
];

test('palm rejection: a hand before the pen and a palm neither scroll nor draw', async ({
  page,
}) => {
  const pageId = await newNotebook(page, 'Palm');
  // The first pen stroke on this device switches pen-first mode on ("automatic").
  await contacts(page, [
    ['down', 'pen', 7, 0.3, 0.3],
    ['move', 'pen', 7, 0.4, 0.32],
    ['up', 'pen', 7, 0.4, 0.32],
  ]);
  await expect.poll(() => ids(page, pageId)).toHaveLength(1);
  const paper = await drawnPaper(page);

  // The hand lands and slides (the page scrolls at once), then the pen writes, within the
  // take-back time: the scroll is taken back and the pen's stroke is kept.
  const hand = swipe(30, 0.15, 63).slice(0, -1);
  await contacts(page, [
    ...hand,
    ['down', 'pen', 8, 0.5, 0.5],
    ['move', 'pen', 8, 0.6, 0.52],
    ['up', 'pen', 8, 0.6, 0.52],
    ['up', 'touch', 30, 0.15, 0.45, 63],
  ]);
  await expect.poll(() => ids(page, pageId)).toHaveLength(2);
  await page.waitForTimeout(400);
  expect(await paintedPixels(page, 0)).toBe(paper);

  // A palm-sized contact sliding over the page: ignored (well away from the writing hand's
  // zone and after its time, so only its size decides).
  await page.waitForTimeout(600);
  await contacts(page, swipe(31, 0.15, 200));
  await page.waitForTimeout(400);
  expect(await paintedPixels(page, 0)).toBe(paper);

  // A fingertip scrolls.
  await contacts(page, swipe(32, 0.15, 63));
  await expect.poll(() => paintedPixels(page, 0)).not.toBe(paper);
  expect(await ids(page, pageId)).toHaveLength(2);
});

test('Menu → Writing: the palm size applies at once', async ({ page }) => {
  await newNotebook(page, 'Palm size');
  const paper = await drawnPaper(page);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: 'Writing' }).click();
  const dialog = page.getByRole('dialog', { name: 'Writing' });
  await expect(dialog.getByRole('radio', { name: /^Automatic/ })).toBeChecked();
  // Smaller than a fingertip (63 px): every finger counts as a palm.
  await dialog.getByRole('slider', { name: /Palm size/ }).fill('60');
  await expect(dialog.getByText('Palm size: 60 px')).toBeVisible();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await contacts(page, swipe(40, 0.5, 63));
  await page.waitForTimeout(400);
  expect(await paintedPixels(page, 0)).toBe(paper);

  // Back to the standard: the finger scrolls again.
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('menuitem', { name: 'Writing' }).click();
  await dialog.getByRole('button', { name: 'Back to the standard' }).click();
  await expect(dialog.getByText('Palm size: 120 px')).toBeVisible();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await contacts(page, swipe(41, 0.5, 63));
  await expect.poll(() => paintedPixels(page, 0)).not.toBe(paper);
});
