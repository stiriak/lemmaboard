# How drawing on pages works

Written for Phase 3a, updated for Phase 3b (tools, lasso, finger taps, own colours). The code is in `packages/ink-engine` (no React) and `apps/web/src/features/ink` (the React
side).

## The big picture

```
 pen / mouse / finger
        │  Pointer Events
        ▼
 input/dom-input.ts ──► input/input-router.ts ──► draw? pan? zoom?
                                                     │
            ┌────────────────────────────────────────┤
            ▼                                        ▼
   stroke points (mm, pressure)               camera.ts (zoom, scroll)
            │                                        │
            ▼                                        ▼
   render/renderer.ts: three <canvas> layers: paper · finished ink · stroke being drawn
            │
            ▼  stroke finished
   web app (PageCanvas.tsx): gives it an ID and a place on top, shows it, and
   page-saver.ts sends it to POST /api/v1/pages/:id/changes half a second later
```

## Coordinates

Everything on a page is in **millimetres**: A4 is 210 × 297, a stroke's points are mm. The **camera** turns mm into
screen pixels: `screen = mm × scale + offset`. Zooming changes `scale`, scrolling changes the offset. 100 % zoom
is real size on a normal screen (3.78 pixels per mm).

## Input

`dom-input.ts` listens to the browser's Pointer Events (one API for pen, mouse and touch) and asks for
**coalesced events**: a pen reports more positions than the screen shows frames, and without them fast curves
would look jagged. `input-router.ts` decides what each pointer does (tested in `input-router.test.ts`):

| Input | Does |
| --- | --- |
| Pen | Writes, with pressure. While it writes, touches are ignored. |
| Mouse, left button | Writes with an even width (a mouse always reports a pretend pressure of 0.5). |
| Mouse, right/middle button, or Space + left | Moves the page |
| Wheel / Ctrl+wheel | Scrolls / zooms around the pointer (a trackpad pinch arrives as Ctrl+wheel) |
| One finger | Scrolls (or writes, with "Draw with finger") |
| Two fingers | Scroll and pinch-zoom; a finger stroke that has just started is dropped |
| Two- / three-finger tap | Undo / redo (`input/finger-taps.ts`: all fingers lifted within 0.35 s, none moved more than 10 px, no pen meanwhile) |
| The pen's eraser end | Erases, whatever tool is chosen |

The drawing area switches off the browser's own touch behaviour (`touch-action: none`, no text selection, no
long-press menu or magnifier, no pull-to-refresh).

## Ink

A stroke is stored as its **raw points** `[x, y, pressure]`, rounded to 0.01 mm, skipping points that are almost
on top of each other (`stroke/points.ts`). The visible shape is made by **perfect-freehand** (`stroke/outline.ts`):
it draws a smooth outline around the points, wider where the pressure is higher. Because only the points are
saved, the smoothing can be improved later without changing anybody's notes.

Colours are stored as palette names (`okabe:blue`) or as your own colours (`custom:#1f6f8b`). The web app turns
a palette name into a colour from `tokens.css` (`--color-ink-*`), with a light and a dark set, so dark mode changes
how ink looks but never what is saved. An own colour is shown as picked unless it would be too faint on the paper
(below 3:1 contrast): then `render/contrast.ts` makes it lighter or darker in the OKLCH colour space (hue kept)
just enough to reach 3:1.

## Tools

One small module per tool in `tools/`; the engine (`engine.ts`) sends each pen-down, move and pen-up to the tool in
use. Every edit becomes one **undo step** (`history.ts`): the page changes it made and the changes that undo it.

| Tool | How |
| --- | --- |
| Pen, pencil, highlighter | A stroke with `tool` set; the pencil gets a fine grain (`render/pencil.ts`); highlighters are always drawn first, behind the ink |
| Eraser (`tools/eraser.ts`) | Whole strokes (`geometry/hit.ts`) or only where it rubs (`geometry/split.ts` cuts strokes; the pieces get new IDs). One gesture = one undo step, found by comparing the page before and after |
| Laser (`tools/laser.ts`) | A fading trail on the live layer; never saved |
| Lasso (`tools/lasso.ts`) | A loop selects strokes with more than half their length inside (`geometry/lasso.ts`). Moving and resizing are one formula (a `Transform`); while dragging, the selected strokes are drawn on the live layer with that transform, and on release they become `replace` changes |

Recolour, delete, copy, paste and duplicate are methods on the engine (`recolourSelection`, `deleteSelection`,
`paste`, ...), called by the toolbar and the keys (`useLassoKeys.ts`). Copied strokes go to the system clipboard as
page content JSON with its `schemaVersion`, checked like a page when pasted (`inkClipboard.ts`).

The tools' colours and widths are **slots** saved with the user (`tools` in the user settings, `PUT
/api/v1/settings/tools`; `toolSettings.ts`, `ColourSlots.tsx`, `WidthSlots.tsx`, Menu → Pens). Which tool is in use
stays per device (`inkDeviceStore.ts`).

## Drawing on screen

Three canvases lie on top of each other (`render/renderer.ts`):

1. **Paper**: the sheet and its pattern. Patterns are computed as lines and dots in mm for the visible part
   only (`paper/templates.ts`, tested), and lines too close together when zoomed out are left out.
2. **Finished ink**: every stroke, sorted by its `z` key. A stroke's outline is computed once and kept.
3. **Live**: only the stroke being drawn (or the eraser's outline, the laser trail, the lasso's loop and frame,
   and strokes being moved). While writing, only this small layer is redrawn, once per screen frame.

When a stroke is finished it moves to the ink layer at once (only that stroke is drawn on top), so nothing flickers.
Zooming redraws everything from the vectors, so ink is sharp at every zoom level.

## Saving

`apps/web/src/features/ink/page-saver.ts` (tested in `page-saver.test.ts`) collects changes per page and sends them
0.5 s after the last one, at most 50 per request. Network errors are retried after 1, 2, 5, 10 and then every
30 seconds. The server applies the changes inside a database transaction with a row lock, so two devices saving at
the same moment both keep their strokes. Adding or removing the same element twice does nothing, so a retried
request is harmless.

Until the server has a change, the page shows the saved content with the waiting changes applied on top; the
changes saved last stay on top until the page's copy has caught up (`shownChanges`), so nothing flickers. Phase 3c
adds saving on the device first, so ink survives closing the tab without a connection.
