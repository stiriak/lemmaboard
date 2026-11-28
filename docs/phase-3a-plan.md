# Phase 3a plan: ink basics

Status: **approved 2026-11-28** (answers at the end); built in steps 1–4, waiting for the owner's test
(`docs/phase-3a-testing.md`).

Goal: write and draw on a page with the Apple Pencil, a Wacom pen or the mouse; the ink is smooth and follows
pressure; zoom and pan; the page shows its paper (lined, grid, ...); everything drawn is saved to the server and is
still there after a reload or on another device. Pen colours come from the Okabe–Ito palette and adapt to dark mode.

**Not in 3a** (they are Phase 3b): palm rejection, erasers, highlighter, lasso, full undo/redo, offline saving and
sync. So in 3a, rest your hand off the screen; "undo last stroke" (answer 2) takes mistakes back.

## What you will be able to test

1. Open a page: the sheet shows its paper template (blank, lined, grid, dotted, graph, isometric, Cornell) in its
   real proportions, for every page size including infinite.
2. **Pen** (Apple Pencil, Wacom, S Pen) draws ink that gets thicker when you press harder. **Mouse** draws with an
   even width. A **finger** scrolls and pinch-zooms; "Draw with finger" lets it draw instead.
3. **Zoom and pan:** pinch with two fingers; Ctrl+wheel or Ctrl+= / Ctrl+− with the mouse; the wheel or a
   right-drag or Space+drag scrolls. Ink stays sharp at every zoom level. "Fit width" button and Ctrl+0.
4. A **pen toolbar** above the page: 8 colours (Okabe–Ito plus black, each with its name as a tooltip and for screen
   readers), 3 widths and **Undo** (Ctrl+Z) / **Redo** (Ctrl+Shift+Z) for strokes drawn since the page was opened.
   **Settings → Pen** sets the default colour and width (any width from 0.1 to 3 mm), the same on all your devices.
   Each page opens with the default pen; a choice in the toolbar lasts until you leave the page.
5. **Dark mode:** the paper turns dark with dimmed lines; black ink shows light, the other colours switch to their
   dark-mode shade. The saved colours do not change (switch back and everything looks as before).
6. **Saving:** a few moments after you lift the pen, the stroke is saved. A small status shows "Saving…", "Saved" or
   "Not saved – retrying". Reload, or open the page on the iPad: the ink is there.
7. Writing a full page of equations stays smooth (no visible lag, no stutter while zooming).

## How it is built

### `packages/ink-engine` (new package, no React)

Plain TypeScript that gets a `<div>` from the web app and does everything inside it. The web app only says "show
this content", "use this pen" and listens for "a stroke was finished". This is what the spec asks for, so the same
engine can later run in a Capacitor/Tauri app.

| File                     | Job                                                                                                                                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `engine.ts`              | `InkEngine` class: `mount(element)`, `setContent()`, `setPen()`, `setColourResolver()`, `onStrokeFinished`, `destroy()`                                                                                                   |
| `input/pointer-input.ts` | Pointer Events → clean samples `[x, y, pressure]` in mm. Branches on `pointerType` (pen / mouse / touch); uses coalesced events where the browser has them (more points per frame, smoother curves); mouse pressure fixed |
| `input/gestures.ts`      | Two-finger pinch/pan, wheel, Space/right-drag (simple rules; the strict palm-rejection rules come in 3b)                                                                                                                  |
| `camera.ts`              | Zoom and pan: converts between screen pixels and page millimetres, keeps zoom between 25 % and 800 %, zooms around the fingers or the mouse pointer                                                                       |
| `stroke/outline.ts`      | Wraps perfect-freehand: raw points → the outline shape that is filled. Settings per input type (pen: pressure; mouse/finger: even width)                                                                                  |
| `stroke/points.ts`       | Rounds stored points (0.01 mm, pressure to 3 decimals) and drops points closer than 0.1 mm, so pages stay small                                                                                                           |
| `paper/templates.ts`     | Each template as a list of lines/dots in mm for a given visible area (pure maths, tested; Phase 8's PDF export can reuse it)                                                                                              |
| `render/`                | Draws on three stacked `<canvas>` layers: paper, finished ink, and the stroke being drawn right now                                                                                                                       |

**Three canvas layers** keep the pen fast: while you write, only the top layer (one stroke) is redrawn on every
frame; finished strokes are drawn once onto the middle layer; the paper only changes when you zoom or scroll. While
pinching, the layers are stretched as pictures (instant) and redrawn sharp from the vectors when the fingers stop.
Rejected: **SVG** (one element per stroke; slow with thousands of strokes on an iPad) and **WebGL** (much more code
for little gain at this size).

### Data: the "stroke" element (`packages/schema`)

```jsonc
{
  "id": "0193…",            // UUIDv7, made in the browser
  "type": "stroke",
  "z": "a0",                // sort key (same idea as the page order): what lies on top
  "tool": "pen",            // later also "pencil", "highlighter"
  "colour": "okabe:blue",   // a palette name, never a hex value, so dark mode can show its own shade
  "width": 0.6,             // base width in mm
  "pressure": true,         // false for mouse/finger: drawn with an even width
  "points": [[12.5, 40.25, 0.512], …]  // x mm, y mm, pressure 0–1: the raw points, not the outline
}
```

- Raw points are stored, so the smoothing can be improved later without changing saved notes (as decided in Phase 0).
- Limits checked by the schema: at most 10 000 points per stroke, widths 0.1–10 mm, coordinates within ±100 000 mm.
- **Stays version 1** (answer 1): allowing a new element type changes no saved page.
- Layers (from the Phase 0 sketch) are left out until something needs them; `z` already gives the order.

### Saving (server)

New endpoint `POST /api/v1/pages/:id/changes` with a list of changes, e.g. `[{ "op": "add", "element": {…} }]` or
`[{ "op": "remove", "id": "…" }]` (for undo).
The server checks every element with the schema, applies the changes to the stored page in one transaction, raises
`revision` by one and answers with the new revision.

- Sending **changes** instead of the whole page means small requests (one stroke, not the whole page) and two tabs
  or devices writing on the same page never overwrite each other: adding a stroke cannot conflict. This is the
  groundwork for 3b's offline sync and the per-element merging decided in Phase 0. Rejected: `PUT` of the whole
  document (bigger, and the last save would wipe out strokes from another device).
- Adding an element whose ID is already there, or removing one that is gone, does nothing, so a change that is sent twice (after a network error)
  is harmless.
- The browser collects strokes and sends them 0.5 s after the pen is lifted (or at once when you leave the page),
  through the same ordered queue as the other changes (`scope` in `useTreeMutation.ts`). Failed saves are retried.
  If you close the tab with unsaved ink, the browser warns you (3b replaces this with real offline saving).
- Pages opened on another device show the new ink after a reload (live updates are not planned before 3b).
- Request size limit: 1 MB per request (Fastify's default; one stroke is a few KB).

### Web app (`apps/web/src/features/ink/`)

| File                | Job                                                                                                               |
| ------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `InkSurface.tsx`    | Mounts the engine in the page view (replaces the "Writing arrives in Phase 3" placeholder)                        |
| `PenToolbar.tsx`    | Colours and widths; buttons with labels/tooltips, never colour alone                                              |
| `penStore.ts`       | The pen in use on the open page (Zustand); starts from the default pen                                            |
| `PenSettings.tsx`   | Settings → Pen: default colour and width (saved in the user's settings on the server, `PUT /api/v1/settings/pen`) |
| `useUndo.ts`        | Undo/redo of this visit's strokes: undo sends a "remove" change, redo adds the stroke again                       |
| `inkColours.ts`     | Turns a palette name into a colour for the current light/dark mode, from `tokens.css`                             |
| `usePageChanges.ts` | Collects finished strokes, sends them, keeps the save status                                                      |
| `SaveStatus.tsx`    | "Saving…" / "Saved" / "Not saved – retrying"                                                                      |

- **Pen colours:** the 8 palette colours already in `tokens.css`, black first. New tokens for ink on dark paper
  (`--color-ink-…`) where the existing dark shade is too dim; a test checks every ink colour has at least 3:1
  contrast against its paper in both modes (WCAG's rule for graphics).
- **Widths:** fine 0.35 mm, medium 0.6 mm, thick 1.0 mm. If the default width from Settings is none of these, the
  toolbar shows it as a fourth button.
- **Paper look:** lines in a soft blue-grey (token, with a dimmed dark-mode version). Spacing: lined 8 mm with a red
  margin line, grid 5 mm, dotted 5 mm, graph 1 mm with stronger 5 mm and 10 mm lines, isometric 5 mm, Cornell =
  lined with a 60 mm cue column and a 50 mm summary area at the bottom. On infinite pages the patterns
  continue in all directions; Cornell becomes lined there (it needs page edges).
- **Browser behaviour off on the canvas:** `touch-action: none`, no text selection, no iOS callout/magnifier, no
  double-tap zoom, no context menu. (The full palm-rejection rules are 3b.)
- **One-time tip on iPad** to switch off "Scribble" in the Apple Pencil settings (it can swallow pen strokes).
- A page opens fitted to the width of the window, scrolled to the top.

## Libraries

| Library          | Version                           | Licence | Why                                                                                                                                            |
| ---------------- | --------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| perfect-freehand | 1.2.3 (Feb 2026, no dependencies) | MIT     | On the Phase 0 list: smooth pressure outlines from raw points. Rejected: writing our own smoothing (a lot of fiddly maths for the same result) |

Nothing else new. (Recorded in `docs/licences.md`.)

## Tests

- **ink-engine (Vitest):** camera maths (zoom around a point, limits, screen↔mm round trip), input with made-up
  pointer events (pen pressure kept, mouse pressure ignored, coalesced events used, other pointers ignored while
  drawing), point rounding/thinning, template geometry (right spacing, only lines in the visible area, Cornell
  areas).
- **schema:** stroke element valid/invalid (limits, unknown colour, too many points), old empty pages still load.
- **server:** `/changes` adds strokes and raises the revision; repeated adds are harmless; invalid elements refused;
  pages of another organisation refused (`isolation.test.ts`); pages in the trash refused.
- **Browser (Playwright):** draw with the mouse and with a simulated pen (pressure), reload, the stroke is still
  there; zoom buttons and Ctrl+wheel; dark mode switch. Also run with the iPad-sized browser (memory: simulate the
  iPad in Chromium before hand-over).
- **Speed:** a manual check with a generated page of 2 000 strokes (a script that fills a page), on the iPad.

## Steps (one commit each)

1. Schema (stroke element, pen widths, pen settings), the `/changes` endpoint and `PUT /settings/pen`, with tests.
2. `packages/ink-engine`: input, camera, outlines, point rounding, templates, with tests.
3. Web: the surface on the page, drawing, zoom/pan, paper templates, dark mode.
4. Web: pen toolbar, undo/redo, Settings → Pen, saving with status, Scribble tip; browser tests; `docs/phase-3a-testing.md` and
   `docs/ink-engine.md` (how the engine works, for someone at your level).

## Questions

1. **Schema version.** All saved pages today are `{ "schemaVersion": 1, "elements": [] }`. Adding the stroke type
   does not change any of them. (a) **Recommended:** keep version 1 and allow strokes in it. The rule becomes:
   the version goes up when old documents would have to be changed, not when something new is allowed. (b) Make it
   version 2 with a migration that only changes the number. That is just as safe, but every new element type in
   later phases would then raise the version too, so we would end up with many migrations that do nothing.
2. **Undo in 3a?** Full undo/redo (two-finger tap, together with the eraser and lasso) is planned for 3b. Should
   3a already have a simple **"undo last stroke"** (Ctrl+Z and a button, for strokes drawn since the page was
   opened)? Recommended: yes. It is small with the `/changes` endpoint (a "remove" change), and testing ink is much
   nicer when you can take a stroke back.
3. **Fingers in 3a:** recommended: pen and mouse draw, fingers only scroll and zoom, plus a "Draw with finger"
   button for devices without a pen. That button becomes 3b's finger drawing mode.
4. **Pen widths** 0.35 / 0.6 / 1.0 mm. OK, or do you want different ones (or a slider)?
5. **Lined paper:** 8 mm lines with a margin, or a German school ruling (Lineatur) you use with your classes? If
   the latter, tell me which one; I'll check its exact measurements. Grid stays 5 mm as in the spec.

## Answers (2026-11-28)

1. **Schema version:** stays 1. Rule from now on: the version goes up only when old documents would have to change
   (a migration is needed), not when something new is allowed. Written into `page-content.ts`.
2. **Undo in 3a:** yes, "undo last stroke" and redo for strokes drawn since the page was opened (Ctrl+Z,
   Ctrl+Shift+Z, buttons). Two-finger tap and undo of erasing/lasso come in 3b.
3. **Fingers:** scroll and zoom; a "Draw with finger" button for devices without a pen.
4. **Pen widths:** 0.35 / 0.6 / 1.0 mm, **plus a default pen width in settings** (owner's request). Done as
   Settings → Pen with default colour and width, stored with the user (same on all devices, like the spec's
   "default pen" in feature 13). Each page opens with the default; toolbar choices last until you leave the page.
5. **Lined paper:** 8 mm.

## Changes found while building

- **While pinching, all layers are redrawn from the vectors in every frame** (with each stroke's outline computed
  once and kept), instead of first stretching a picture of them. It is simpler and was smooth in the browser tests;
  if a full page stutters on the iPad, stretching is the planned fallback.
- **On white paper, four Okabe–Ito ink colours are a little darker** (sky blue, yellow, orange, purple), so every
  ink colour has at least 3:1 contrast on the paper (tested). Yellow on white looks olive as a result; the bright
  yellow returns with the highlighter in 3b. On dark paper the original colours are used.
- **While a pen is writing, touches are ignored** (a resting hand does not scroll the page). This is the first,
  simple part of palm rejection; the full rules are 3b.
- **A page fitted to the width stays fitted when the window changes size** (turning the iPad, opening the panels):
  found in the iPad-sized test.
- **"Draw with finger" only appears on touch screens**, and is remembered per device (like the layout).
- **The page's content is not reloaded when the window gets focus** (as other data is): every stroke would be
  new to the engine, which would then redraw the whole page. It is loaded when the page is opened.
- **Ink that is still being saved stays on screen** (shown = saved content + changes on their way); closing the tab
  in that moment asks first.

## Found in the owner's test on the iPad (2026-11-28)

- **Quick strokes ("=", "+", "x") had a straight tail, and the line behind the pen was straight until the pen
  moved on.** Cause: perfect-freehand is made for screen pixels and draws the last 3 units of a stroke as a straight
  line; our units are mm, so that was the last 3 mm. It now works in 1/50 mm and the outline is scaled back
  (`stroke/outline.ts`, with a test that a short, quick curve is covered exactly). The pen also no longer uses
  "streamline" (it made the line lag behind the pen and jump to it at the end); mouse and finger use a little.
- **With Scribble on, the next stroke had to wait:** that is Scribble; the tip tells you to switch it off.
- **The pen chosen in the toolbar now stays when you switch pages** (owner's request; before, each page started
  with the default pen). It is remembered per device; Settings → Pen is the usual pen on all devices and also takes
  it into use on this one.
- **Paper colours** (owner's request): every page has its own paper colour, chosen in the paper dialog: "Light
  or dark mode" (the default, as before), white, cream, light blue, light green, light pink or dark. Ink and lines
  follow the paper, not the app's mode: on dark paper black ink shows light, also in light mode. New columns
  `pages.paper_colour` and `notebooks.default_paper_colour` (migration `0003_paper-colour`, default "auto").
  One set of ink shades for all light papers, each with at least 3:1 contrast on every one of them (tested).
- **Settings → Paper** (owner's request): new pages take their paper (pattern, size, colour) either from their
  notebook ("Paper for new pages…", as before) or from the user's own paper, the same in every notebook. Stored
  in the user's settings (`newPagePaper`); the server applies it too (`paperForNewPage()` in
  `packages/schema/src/paper.ts`, used by browser and server).
- **The sections-and-pages panel can be resized** (owner's request): drag the line between panel and page (mouse,
  pen or finger), or focus it and use the arrow keys; double-click returns to the usual width. Widths are kept per
  device and per layout (tree panel, page list next to tabs) in `features/workspace/panelWidths.ts`.

## Found in the owner's second test (2026-11-28)

- **Zooming sometimes showed only the middle part of the ink** (PC and iPad). Cause: a canvas keeps its clipping
  area (the page's edge, so ink beyond it is hidden) until it is removed, and each new `clip()` only shrinks it.
  After zooming out, the small page became the clipping area and stayed so when zooming back in. Only resizing
  the canvas reset it, which is why it came and went (the toolbar changing between one and two rows resized it).
  The renderer now removes the clipping area after each drawing (`save` … `restore`). Browser test: "ink near the
  edge of the page stays visible after zooming out and back in".
- **The pen-width dots took the paper's ink shade**, so a black pen gave black dots on the dark toolbar when the
  paper was light (and light dots on a light toolbar with dark paper). The dots sit on the toolbar, so they now
  follow the app's mode; the colour swatches still show ink as it looks on the page.
- **A straight line between two recent points on very fast strokes** (rare; gone when zoomed in). The owner's page
  data showed the cause: iPad Safari sends about one pen position per screen frame, so on fast strokes the points
  were 2–5 mm apart and were joined by straight lines. The drawing now goes through them on a smooth curve
  (centripetal Catmull–Rom, `stroke/smooth.ts`): extra points every 0.25 mm where the gap is over 0.5 mm. Only the
  drawing changes; the saved points stay as recorded, so old strokes get smoother too.
- **The owner's stylus sends no real pressure** (every point 0.12), so all lines were drawn at about half the chosen
  width. A pen stroke whose pressure never changes is now drawn with an even width, like a mouse stroke (also for
  strokes already saved).
- **Paper for new pages, part by part** (owner's wish: "a mix between the two"): Settings → Paper now has a row
  each for pattern, size and colour, each "from the notebook" or "mine". The setting's `from` is now one choice per
  part; the old form (`from: 'mine'` or `'notebook'`) is upgraded when it is read (`upgradeUserSettings()` in
  `packages/schema`, used by the server), so nothing stored is lost.
- **Pen, Paper and Layout settings are dialogs over the page** (owner's wish) instead of their own screens:
  `PenSettingsDialog`, `PaperSettingsDialog` ("My paper for new pages"), `LayoutSettingsDialog`, opened from the
  Menu. Changes still save at once, so each has only "Done". The `/settings/pen|paper|layout` addresses are gone.
- **Tidier screen** (owner's wish): the page title, star and tags are on the logo's line (top-bar slot, a React
  portal: `app/TopBarSlot.tsx`); at most two tag chips, the Tags button counts the rest ("+2"), and on narrow
  screens shows only the number. The light/dark choice moved into the Menu (spec feature 15 asked for a toolbar
  toggle; changed with the owner's OK). The panels and paper buttons are in the pen toolbar; the paper button shows
  only the pattern and "Draw with finger" only its icon (both named in full in the tooltip), and the finger button
  now shows when it is on. "Saved" has a fixed width, so the toolbar no longer jumps between one and two rows.
