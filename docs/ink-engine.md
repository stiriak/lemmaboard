# How drawing on pages works

Written for Phase 3a, updated for Phase 3b (tools, lasso, finger taps, own colours) and Phase 3c (palm rejection). The code is in `packages/ink-engine` (no React) and `apps/web/src/features/ink` (the React
side).

## The big picture

```
 pen / mouse / finger
        │  Pointer Events
        ▼
 input/dom-input.ts ──► input/palm-rejection.ts ──► input/input-router.ts ──► draw? pan? zoom?
                        (pass or drop; take back)  (input/input-pipeline.ts joins them)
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
   page-saver.ts writes it to the device's outbox at once and sends it to
   POST /api/v1/pages/:id/changes half a second later
```

## Coordinates

Everything on a page is in **millimetres**: A4 is 210 × 297, a stroke's points are mm. The **camera** turns mm into
screen pixels: `screen = mm × scale + offset`. Zooming changes `scale`, scrolling changes the offset. 100 % zoom
is real size on a normal screen (3.78 pixels per mm).

## Input

`dom-input.ts` listens to the browser's Pointer Events (one API for pen, mouse and touch) and asks for
**coalesced events**: a pen reports more positions than the screen shows frames, and without them fast curves
would look jagged. Every event first goes through **palm rejection** (below); then `input-router.ts` decides what
each pointer does (tested in `input-router.test.ts`):

| Input | Does |
| --- | --- |
| Pen | Writes, with pressure. While it writes, touches are ignored. |
| Mouse, left button | Writes with an even width (a mouse always reports a pretend pressure of 0.5). |
| Mouse, right/middle button, or Space + left | Moves the page |
| Wheel / Ctrl+wheel | Scrolls / zooms around the pointer (a trackpad pinch arrives as Ctrl+wheel) |
| One finger | Scrolls (or writes, with "Draw with finger") |
| Two fingers | Scroll and pinch-zoom once they move deliberately (`input/gestures.ts`: the distance between them changed by 10 px, or both moved the same way); a finger stroke that has just started is dropped |
| Two- / three-finger tap | Undo / redo (`input/finger-taps.ts`: all fingers lifted within 0.35 s, none moved more than 10 px, no pen meanwhile) |
| The pen's eraser end | Erases, whatever tool is chosen |

The drawing area switches off the browser's own touch behaviour (`touch-action: none`, no text selection, no
long-press menu or magnifier, no pull-to-refresh). iPad Safari still showed its long-press menu ("Insert",
"Search") until the `touchstart` event itself was cancelled too (`dom-input.ts`).

### Palm rejection

`input/palm-rejection.ts` (tested in `palm-rejection.test.ts` with made-up event sequences) decides which touches
reach the router at all. Pens and mice always pass. A new touch is checked in this order:

1. **Palm-sized:** bigger than the palm size (standard 120 px; a fingertip on the owner's iPad reports 63 px) →
   ignored, in every mode, also for gestures. A touch that grows that big later is dropped then (the router is told
   to cancel it). Devices that report no size (1 × 1) never trigger this rule.
2. **Pen is down** → ignored until lifted.
3. **Writing hand:** while the pen writes and for a moment after it lifts (standard 0.3 s, adjustable), touches on the writing-hand side of the pen
   tip and below it (with a 40 px margin) are ignored. The side comes from Menu → Layout → Writing hand.
4. **Hand before pen** (pen-first mode, not with "Draw with finger"): the touch acts **at once** (scrolls, zooms)
   but is *on probation* (standard 120 ms). If the pen comes down meanwhile, the touch was the hand: the router
   is told to cancel it, and the view goes back to where it was before the touch (then the pen's first point is
   placed). Touches that come down close together share one probation.

   The first version held touches back for the 120 ms instead; on the owner's iPad that delay was clearly
   noticeable (test 2), so touches now act at once and are taken back when needed. A two-finger tap's undo is
   not taken back: it only happens when the fingers lift, and the pen touching during a tap already spoils it.

`input/input-pipeline.ts` joins palm rejection, the router and the contact log: it asks the engine to remember the
view when a probation starts and to restore it on "take back", and writes each decision into the debug overlay
("ignored: writing hand", "ignored: hand before pen (taken back)", ...).

**Pen-first mode** is per device (Menu → Writing): *automatic* (standard) switches on the first time a pen touches
the screen on this device (`onPenUsed` → `usePalmRejection.ts`, which also switches "Draw with finger" off once),
or *on* / *off*. The take-back time, palm size and writing-hand zone (and its time) are adjustable there too
(`inkDeviceStore.ts`). On the owner's iPad, iPadOS itself already filters out a resting palm (test 1, 2026-11-29),
so there the timing and writing-hand rules are the second line of defence; on Android and Windows tablets they do
the main work.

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
30 seconds, and at once when the browser says the connection is back (`online` event). The server applies the
changes inside a database transaction with a row lock, so two devices saving at the same moment both keep their
strokes. Adding or removing the same element twice does nothing, so a retried request is harmless.

Until the server has a change, the page shows the saved content with the waiting changes applied on top; the
changes saved last stay on top until the page's copy has caught up (`shownChanges`), so nothing flickers.

### On the device first (Phase 3c)

What Lemmaboard keeps on the device is in `apps/web/src/local/` (tests with `fake-indexeddb`, an IndexedDB in
memory):

- `database.ts`: the **device database** (Dexie over IndexedDB), one per user (`lemmaboard-<user id>`), with three
  tables: `outbox`, `pages`, `tree`. `device.ts` opens it after login (`RequireLogin` waits for it, a few
  milliseconds, so nothing can be drawn before the outbox is ready) and deletes it on logout.
- `outbox.ts`: every change is **written here before it is sent**, numbered in order (`seq`); the saver removes it
  when the server has it (or refused it for good). Writes run one after another, so a "remove" never overtakes its
  "add". After a reload, `pageSaver.start(outbox)` sends whatever is still waiting. If the browser has no IndexedDB
  (some private windows), a memory-only outbox is used and closing the tab warns as before (`useWarnUnsaved`).
- `page-cache.ts`: every page opened is stored with its revision, and kept up to date when its changes reach the
  server. `loadPage` (in `pageInk.ts`) shows the stored copy at once and replaces it when the server's copy arrives
  (only if that is newer, or the engine would redraw every stroke for nothing). The tree is stored too and used when
  the server cannot be reached. Both queries use React Query's `networkMode: 'always'`, or it would not even try
  while the browser is offline.

Status texts (`SaveStatus.tsx`): "Saved", "Saving…", "Saved on device" (offline; the tooltip says "Offline: saved on
this device"), "Offline" (offline with nothing waiting: "Saved" alone suggested a connection; whether the server can be
reached is tracked by `api/connection.ts` from real requests and the browser's offline/online events, not from
`navigator.onLine` alone), "Retrying…" (the server answered with an error that may pass), "Not saved: …" (refused for good). A
401 ("not logged in") keeps the changes waiting instead of dropping them. Logging out with changes still waiting
asks first, then deletes the device database.

### The service worker (Phase 3c, step 4)

`apps/web/src/service-worker/sw.ts` keeps the app's own built files (about 1 MB: HTML, JavaScript, CSS, logo) so
Lemmaboard starts without a connection; its decisions are in `rules.ts` (tested): opening any app address gives the
cached `index.html`, the app's files come from the cache, and **`/api/` is never touched** (notes live in the device
database, not in the service worker). `scripts/service-worker-build.ts` is a small Vite plugin: after `vite build`
it lists the files in `dist/`, makes a version from their contents, and builds `dist/sw.js` with both written in.
Any change to the app gives a new `sw.js`, which the browser downloads in the background; it then **waits**, and
`app/serviceWorker.ts` shows "New version of Lemmaboard ready" (`UpdateBanner.tsx`) until you choose Reload. Only in
the built app (`pnpm dev` has no service worker), and only over HTTPS or on `localhost`.

Starting offline also needs the user: `useCurrentUser` remembers the last user on this device (`lemmaboard.lastUser`
in localStorage) and uses it when the server cannot be reached; logging out or a 401 forgets it. The device database
is opened with a time limit of 3 s (Safari's IndexedDB sometimes never answers); after that the app works without it.
Organising changes (`useTreeMutation`) use `networkMode: 'always'`: offline they fail at once and say so, instead of
being held by React Query (which also held back the ink behind them). "Page opened" stays quiet offline
(`quietOffline`). The web app manifest (`public/manifest.webmanifest`) gives the Home Screen icon.
