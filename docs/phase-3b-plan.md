# Phase 3b plan: tools for writing

Status: **finished 2026-11-29** (owner's test passed). Approved 2026-11-29 (answers at the end). Written 2026-11-29, after Phase 3a was finished.

Goal: everything you need to really work on a page, not just write on it: **erasers** (first, as you asked),
pencil and highlighter, a **laser pointer**, the **lasso** to move and change what you wrote, **undo/redo for
everything** (also with two and three fingers), and a pen toolbar you can **organise like in GoodNotes**: choose
which colours it shows, how many, and in which order.

## Splitting Phase 3b in two

Phase 0 planned 3b as: palm rejection, erasers, highlighter, lasso, full undo/redo, offline saving and the service
worker. With the laser pointer and the pen organisation added, that is too much for one test build. I propose
(question 1):

| Phase  | Content                                                                                                                                        |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **3b** | **Tools:** erasers, pencil, highlighter, laser pointer, lasso, full undo/redo (incl. finger taps), organising the pens and their colours       |
| **3c** | **Tablet and offline:** palm rejection with all the spec's rules and the debug overlay, offline-first saving (Dexie), the service worker, sync |

3b first, because you can use and test every part of it right away on any device (even with the mouse), and 3c's
palm rejection needs to know all the tools (for example, the eraser end of a pen). Until 3c: rest your hand on
the screen only while the pen is already writing.

**Your question about the pens:** organising the pens belongs here, not later. The Phase 0 plan moved the
palettes into Phase 3 because pens need colours, so it fits 3b. Only _other palettes_ (another colour-blind-safe
set to switch to) stay in Phase 5 with the shapes, unless you want them now.

## What you will be able to test

1. **Toolbar with tools:** Pen, Pencil, Highlighter, Eraser, Lasso, Laser. Each button has its name as a tooltip
   and for screen readers. Next to the tools are the options of the chosen tool (colours and widths, eraser
   kind and size, …). Each tool remembers its own colour and width, like GoodNotes: switching from highlighter
   back to pen gives you your pen again.
2. **Eraser** (two kinds, chosen in the eraser's options):
   - **Stroke eraser:** every stroke you touch disappears completely. Quick for wrong numbers.
   - **Partial eraser:** erases only where you rub, like a real eraser; a stroke can be cut in two.
   - Three sizes. An option **"Highlighter only"** erases highlighting and leaves the ink alone.
   - **The eraser end** of a pen (Wacom, Surface pen, S Pen with button) erases, whatever tool is chosen. (The
     Apple Pencil's double tap does not reach web pages; a native app could add it later.)
3. **Pencil:** looks like pencil: a little lighter, with a fine grain, and darker when you press harder.
4. **Highlighter:** wide (3, 5 or 8 mm), see-through, with flat ends, and always **behind** the ink, so
   highlighting over writing never covers it. Its own colours (yellow, green, pink, blue by default).
5. **Laser pointer:** a bright red line that follows the pen, mouse or finger and fades away after about a second.
   Nothing is saved. Made for showing things on the projector; Phase 7's presentation mode will use the same tool.
6. **Lasso:** draw a loop around strokes to select them. Then:
   - **move** them (drag inside the frame), **resize** them (drag a corner; keeps proportions),
   - **recolour** them, **copy** and **paste** (also Ctrl+C / Ctrl+V; paste puts them at the pointer or in the
     middle of the view), **duplicate**, **delete** (also Delete / Backspace),
   - a tap outside the frame ends the selection.
7. **Undo/redo for everything:** drawing, erasing, lasso changes, pasting, deleting. Ctrl+Z / Ctrl+Shift+Z, the
   buttons, and on tablets a **two-finger tap = undo**, **three-finger tap = redo**. The history belongs to the
   page and lasts while the page is open (going back to a page after leaving it starts a new history; page
   history with older versions is Phase 6).
8. **Organising the pens (GoodNotes-like):**
   - Each colour button in the toolbar is a **slot**. **Tap the chosen colour again** (or right-click / long-press
     any colour) to change that slot: choose another colour, or remove the slot.
   - A **"+"** after the colours adds a slot. So you decide **how many colours** the toolbar shows (1 to 12) and
     **which**. Drag the colours to change their order.
   - The three **widths** are slots too: tap the chosen width again to set its size in mm.
   - Pen, pencil and highlighter each have their own colour and width slots.
   - Your slots are saved with your user, so they are the same on all your devices. **Menu → Pens** shows them
     all at once and has "Back to the standard colours".
   - **Your own colours** (question 3): besides the 8 colour-blind-safe palette colours, any colour you like
     (colour picker). On dark paper they are shown in a lighter shade automatically, like the palette colours.

## How it is built

### Data (`packages/schema`)

- **Stroke tools:** `tool` may now be `"pen"`, `"pencil"` or `"highlighter"`. Laser strokes are never saved.
  Allowing new values changes no saved page, so pages **stay schemaVersion 1** (the rule from 3a).
- **Colours** (if question 3 is yes): a stroke's `colour` is a palette name as before (`"okabe:blue"`) **or** your
  own colour as `"custom:#1f6f8b"`. A palette name keeps its hand-made dark-mode shade; for an own colour the shade
  for dark paper is computed (see "Colours" below). Old pages are unchanged.
- **A new page change `"replace"`:** `{ "op": "replace", "element": {…} }` puts a changed element in place of the
  one with the same ID (lasso move, resize, recolour, and their undo). If that element is gone (erased on another
  device), nothing happens, so it is safe to repeat like "add" and "remove". Erasing is "remove" plus, for the
  partial eraser, "add" for the pieces that are left (each piece is a new stroke with its own ID and the same place
  in the drawing order).
- **Tool settings** in the user's settings on the server (`tools`): for pen, pencil and highlighter the colour
  slots, the width slots and the one in use; for the eraser its kind and size. The current tool stays per device
  (like the pen today). The old "default pen" setting becomes the pen's settings (upgraded when read, like the
  paper setting).

### Ink engine (`packages/ink-engine`, still no React)

| New or changed file     | Job                                                                                                                                                                   |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tools/`                | One small module per tool behind a common interface (what happens on pen down / move / up): `draw.ts` (pen, pencil, highlighter), `eraser.ts`, `lasso.ts`, `laser.ts` |
| `geometry/hit.ts`       | Does an eraser path touch a stroke? Distance from the eraser's centre line to the stroke's centre line, compared with the eraser radius plus half the stroke width    |
| `geometry/split.ts`     | The partial eraser: cuts a stroke where the eraser crosses it (exactly at the eraser's edge, not just at the nearest point) and returns the pieces that are left      |
| `geometry/lasso.ts`     | Which strokes lie inside a loop (a stroke counts when most of its length is inside), the selection frame, moving and resizing points                                  |
| `render/renderer.ts`    | Highlighters first (behind), then pen and pencil; pencil grain; the laser trail on the live layer; the selection frame and handles                                    |
| `history.ts`            | Undo/redo as a list of steps. Each step is a list of page changes **and** the changes that undo it, so undo of an erase puts the strokes back with their IDs          |
| `input/input-router.ts` | Two- and three-finger taps (short, nearly still, no pen down) become undo and redo; the pen's eraser end (`buttons` 32) chooses the eraser for that stroke            |

Rejected: erasing by painting the background colour over the ink (what simple apps do). It would look right but
leave the strokes in the data, so the eraser would not really remove anything, PDF export and the lasso would see
erased ink, and dark mode would show the "paint". Vector cutting is more work but keeps the data honest.

Hit tests check each stroke's bounding box first, so erasing stays fast on a full page (a few thousand strokes).
If a full page is slow on the iPad, a grid index of strokes is the planned improvement.

### Web app

- `PenToolbar.tsx` becomes `ToolBar.tsx` with the tool buttons and one options component per tool
  (`PenOptions`, `EraserOptions`, `LassoActions`). Colour and width slots: `ColourSlots.tsx`, `WidthSlots.tsx`,
  edited in place with a small popover (your preference: change things where they are, dialogs only when needed).
  Reordering by drag uses dnd-kit, already in the project.
- `useStrokeHistory.ts` is replaced by the engine's `history.ts`; the web app only shows the buttons and sends the
  changes through the page saver as today.
- Menu → Pen becomes **Menu → Pens** (all tools' slots, "Back to the standard colours").
- Copy/paste inside Lemmaboard keeps the strokes in memory (and in the system clipboard as JSON, so pasting into
  another tab works). Pasting images and text is Phase 8.

### Colours

- Palette colours keep their hand-made light and dark shades (tested for 3:1 contrast on every paper).
- Own colours (question 3): saved as the colour you picked. For display, a colour that would be too faint on the
  paper (less than 3:1 contrast) is made lighter (on dark paper) or darker (on light paper) until it reaches 3:1,
  keeping its hue. This is done in the OKLCH colour space, which changes lightness the way eyes see it. About 60
  lines of tested code, no library. Only the display changes, never the saved colour.
- Highlighter colours are see-through (about 35 %), so they work on every paper; on dark paper a slightly stronger
  shade is used.

## Libraries

**None new.** dnd-kit (drag to reorder slots) and Radix popovers are already in the project; the colour picker is
the browser's own (`<input type="color">`, which opens the system colour picker on the iPad). Dexie and
vite-plugin-pwa (on the Phase 0 list) come with 3c.

## Tests

- **ink-engine (Vitest):** eraser hit tests (touching, just missing, wide strokes, highlighter-only); cutting
  strokes (one cut, two cuts, erasing the start or end, erasing everything, pressure kept at the cut); lasso
  (inside/outside, "most of its length"); moving and resizing points; undo/redo steps (erase → undo gives back the
  same strokes); finger taps (two fingers = undo, three = redo; a pinch, a long press or a tap while the pen is
  down is not a tap); OKLCH shading (every computed shade reaches 3:1 on its paper).
- **schema/server:** new tools and colours accepted, unknown ones refused; `replace` replaces, is harmless when
  repeated or when the element is gone; tool settings saved and the old default pen upgraded.
- **Browser (Playwright, desktop and iPad size):** erase a stroke with the mouse and with a simulated pen's eraser
  end; partial erase leaves two pieces; highlighter is drawn behind ink; the laser leaves nothing saved; lasso
  move, resize, recolour, copy/paste, delete, each undone and redone; two-finger tap undoes; adding, changing and
  removing colour slots, and they are the same after a reload.

## Steps (one commit each, each tested)

1. **Erasers:** schema `replace`, engine hit test and cutting, eraser tool and options, the pen's eraser end, undo
   history for drawing and erasing. (First, as you asked; you can test it on its own.)
2. **Pencil, highlighter, laser:** new stroke tools, rendering (grain, behind the ink, the fading trail), tool
   buttons, each tool with its own colour and width.
3. **Lasso:** select, move, resize, recolour, copy/paste, duplicate, delete, with undo.
4. **Finger taps:** two-finger undo, three-finger redo.
5. **Organising the pens:** colour and width slots edited in place, own colours (if yes), Menu → Pens, settings
   saved with the user; `docs/phase-3b-testing.md`, `docs/ink-engine.md` updated.

## Questions

1. **Split into 3b (tools) and 3c (palm rejection, offline)?** Recommended: yes, as above. The alternative is one
   big 3b with a test only at the end.
2. **Lasso: which strokes are selected?** (a) **Recommended:** strokes with most of their length inside the loop
   (forgiving when the loop cuts a corner off a letter). (b) Only strokes completely inside (exact, but a loop that
   clips a letter misses it). (c) Every stroke the loop touches (GoodNotes calls this "touching"; picks up too
   much in dense writing).
3. **Your own colours, or palette colours only?** (a) **Recommended:** both: the 8 colour-blind-safe colours plus
   any colour you pick, with an automatic shade on dark paper. Own colours may be hard to tell apart for
   colour-blind students; the standard colours stay the default. (b) Only the 8 palette colours (choose which, how
   many and their order).
4. **Pencil now?** The spec lists pen, pencil and highlighter. (a) **Recommended:** yes, as a simple pencil look
   (lighter, fine grain, darker when pressed). Note your stylus sends no pressure, so on your iPad it will look
   even. (b) Leave it for later.
5. **The laser pointer:** red and fading after about a second, as described. OK, or do you want to choose its
   colour or have it stay until the pen is lifted?

## Answers (2026-11-29)

The owner accepted every recommendation:

1. **Split:** yes. 3b = tools (this plan), 3c = palm rejection with debug overlay, offline-first saving, service
   worker and sync.
2. **Lasso:** selects strokes with most of their length inside the loop.
3. **Colours:** the 8 palette colours plus own colours (`custom:#rrggbb`), with an automatic shade on paper where
   they would be too faint. The standard colours stay the default.
4. **Pencil:** yes, as a simple pencil look (lighter, fine grain, darker when pressed).
5. **Laser:** red, fades after about a second, as described.

## Progress

- **Step 1, erasers (2026-11-29):** done. Tool buttons Pen / Eraser; eraser options "Whole strokes" / "Partial" and
  three sizes (10, 24, 48 px on screen, the same at every zoom, so zooming in erases more precisely). The eraser's
  outline shows where it is while erasing. The pen's eraser end erases whatever tool is chosen. Undo/redo now lives
  in the engine (`history.ts`) for drawing and erasing; `useStrokeHistory.ts` is gone. Page change `replace` added
  (for the lasso). "Highlighter only" is built into the eraser and gets its switch with the highlighter (step 2).
  The tool and eraser are remembered per device until step 5 moves them to the user.
- **Step 2, pencil, highlighter, laser (2026-11-29):** done. Toolbar tools: Pen, Pencil, Highlighter, Eraser,
  Laser pointer. Each drawing tool keeps its own colour and width (per device until step 5). Pencil: lighter, a fine
  grain (a fixed speckle tile, one speckle per screen pixel), darker with more pressure. Highlighter: the bright
  Okabe–Ito colours (`--color-highlighter-*`), see-through (35 %, 45 % on dark paper), flat ends, even width,
  widths 3/5/8 mm, always drawn behind the ink (also while drawing, by blending its layer). Laser: red
  (`--color-laser`) with a glow, fades in 1 s, never saved or undone. The eraser got its "Highlighter only" switch.
- **Owner's notes after step 2 (2026-11-29):** the home screen now has favourite and recent pages on the left (one
  box above the other) and the notebooks on the right; one column on narrow screens. Reported: on the iPad in landscape, the
  whole page could be scrolled so the top bar disappeared (until rotating or reloading). Cause: Safari's 100 % height
  leaves out its own bars, so the app was taller than the visible screen. Fixed: `#root` is `100dvh` and the
  document never scrolls or bounces (`global.css`); the login screen scrolls on its own.
- While testing that, a browser test stored invalid sort keys, after which no notebook could be created. The schema
  now refuses keys the ordering library cannot work with (`isValidSortKey`).
- **Step 3, the lasso (2026-11-29):** done. Tool button "Lasso (select)". Draw a loop: strokes with more than half
  their length inside are selected and get a dashed frame with four corner handles. Drag inside the frame to move,
  drag a corner to resize (the opposite corner stays, proportions are kept, and the stroke width grows and shrinks
  with it, like a picture). A tap outside the frame ends the selection (Escape too). The toolbar's lasso options:
  **Recolour** (a small popover with the 8 pen colours), Copy, Duplicate (5 mm right and down), Paste, Delete. They
  are always there, greyed out while nothing is selected: on the iPad, buttons appearing on selecting (and 8 colour
  swatches in the toolbar) made the toolbar wrap onto a third row and the page jump under the pen. Keys: Ctrl+C,
  Ctrl+V (at the mouse pointer, or in the middle of the view), Delete / Backspace, Escape. Copied strokes are kept
  in memory for this tab and put on the system clipboard as JSON page content (checked and upgraded like a page
  when pasted), so pasting into another tab works. Pasting selects the pasted strokes and switches to the lasso.
  Every move, resize, recolour, delete, paste and duplicate is one undo step (`replace`, `remove`, `add`).
- Found while building the lasso: after each save, the strokes just saved were missing from the page for one
  moment (the saver's list was cleared before React Query passed on the updated page). It could flicker, and it
  dropped pasted strokes from the selection. The saver now keeps the last saved changes (`sent`) until the page
  copy has the new revision (`shownChanges` in `page-saver.ts`).
- **Owner's test of step 3 (2026-11-29):** on the iPad, select, move, copy, duplicate, delete and paste all work.
- **Step 4, finger taps (2026-11-29):** done. A quick tap with two fingers undoes, with three fingers redoes
  (`input/finger-taps.ts`, used by the input router). It counts when all fingers are lifted within 0.35 s of the
  first touching, none moved more than 10 px, and the pen did not touch the screen meanwhile; a pinch, a scroll, a
  long press or a finger cancelled by the browser is not a tap. With "Draw with finger" on, the stroke the first
  finger began is dropped as before. Palm rejection (3c) will add the contact-size rule.
- **Owner's test of step 4 (2026-11-29):** finger taps work on the iPad.

## Step 5 in detail: organising the pens

Step 5 changes what is saved (stroke colours and the user's settings), so its data part is shown here first.

### What you will see

- **Colour slots:** the colours in the toolbar are slots. **Tap the chosen colour again** (or right-click it, or
  press and hold it on the iPad) to open a small popover right there: the 8 palette colours, **"Own colour…"** (the
  system colour picker) and **Remove** (not for the last one). A **"+"** after the colours adds a slot (the same
  popover picks its colour). 1 to 12 colours per tool. **Drag** a colour to move it (dnd-kit, already in the app).
- **Width slots:** three per tool. Tap the chosen width again: a popover with a number field in mm (pen and
  pencil 0.1–3 mm, highlighter 1–10 mm) and a little preview.
- Pen, pencil and highlighter each have their own slots; the highlighter may use own colours too (it is
  see-through, so it needs no automatic shade).
- **Menu → Pens** (replaces Menu → Pen): all three tools' slots in one dialog, edited the same way, with
  **"Back to the standard colours"** per tool.
- The lasso's **Recolour** popover shows the pen's colour slots (so your own colours are there too).
- Everything is saved with your user at once: the same slots, chosen colours and widths, and eraser settings on
  every device. The **tool in use** stays per device (a laptop with a mouse and the iPad often want different
  tools).

### Data

1. **Stroke colours** (`packages/schema`): a stroke's `colour` may be a palette name (`"okabe:blue"`, as now) **or**
   `"custom:#1f6f8b"` (lower-case hex, 6 digits). In TypeScript this becomes a _template literal type_:
   `` `custom:#${string}` `` means "any text that starts with custom:#", and the Zod check adds the exact 6-digit
   rule. Notebook, section and tag colours stay palette-only. Allowing a new value changes no saved page, so pages
   **stay schemaVersion 1** (the rule from 3a).
2. **Showing own colours:** the colour you pick is saved unchanged. For display only, a colour with less than 3:1
   contrast to the paper is made lighter (dark paper) or darker (light paper) in OKLCH until it reaches 3:1, hue
   kept. Small tested module in the ink engine (`render/contrast.ts`, no library), used by the web app's
   `appearance.ts` and by the toolbar swatches.
3. **User setting `tools`** (replaces `pen`):

   ```json
   "tools": {
     "pen":         { "colours": ["okabe:black", "okabe:blue", "custom:#1f6f8b"], "widths": [0.35, 0.6, 1],
                      "colour": "okabe:blue", "width": 0.6 },
     "pencil":      { "colours": [...], "widths": [...], "colour": ..., "width": ... },
     "highlighter": { "colours": [...], "widths": [3, 5, 8], "colour": ..., "width": ... },
     "eraser":      { "mode": "stroke", "size": "medium", "highlighterOnly": false }
   }
   ```

   `colour` and `width` are the ones in use; they may also be values no slot holds any more (after removing a
   slot, the stroke you draw next still has a colour). Checked with Zod; broken parts fall back to the standard.

4. **Upgrading:** your saved default pen (`pen`) becomes `tools.pen`'s colour and width when the settings are read
   (like the paper setting in Phase 2); if its width is not one of the three, it replaces the nearest width slot.
   The pencil, highlighter and eraser choices this device has kept so far (in the browser) are taken over once
   when the server has no `tools` yet, so nothing you chose is lost.
5. **Server:** `PUT /api/v1/settings/tools` saves the whole `tools` object (the web app sends it a moment after
   the last change, so quick clicking is one request); `PUT /api/v1/settings/pen` goes away.

Rejected: keeping the slots per device (simpler, but you asked for the same pens everywhere) and saving each slot
change as its own small request (more endpoints for no gain: the whole object is a few hundred bytes).

### Toolbar room on the iPad

With 12 colours and the "+", the pen's options are 5 buttons wider than now. I will check at iPad size (panels
open) that the toolbar stays at two rows for every tool, so the page never jumps when switching tools. If it does
not fit, the colours beyond the 8th go into a "more colours" popover in the toolbar, and I will tell you.

### Tests

- schema: `custom:` colours accepted (only 6-digit hex), refused for notebooks/tags; `tools` checked; old `pen`
  upgraded; width replacing the nearest slot.
- contrast: every computed shade reaches 3:1 on white, cream, blue, green, pink and dark paper; palette colours
  untouched; hue kept.
- server: `PUT /settings/tools` saves and returns; invalid input refused; old settings upgraded on read.
- browser (desktop and iPad size): add, change, remove and reorder colour slots; own colour drawn and shown on dark
  paper; width slot edited; still the same after a reload; Menu → Pens "Back to the standard colours".

### Questions (answered 2026-11-29: plan OK, all three as recommended)

1. **Your choices so far:** take over this device's current pencil, highlighter and eraser choices once (as in 4),
   or simply start from the standard? **Recommended:** take them over.
2. **Width slots:** three per tool, each editable (as planned), or should the number of widths be adjustable like
   the colours? **Recommended:** three.
3. **Own colours for the highlighter too?** **Recommended:** yes.

- **Step 5, organising the pens (2026-11-29):** done, as in "Step 5 in detail", with these differences found while
  building it:
  - The old default pen is turned into `tools` **in the browser**, the first time (with this device's pencil,
    highlighter and eraser), not when the server reads the settings: only the browser knows the device's choices.
    Saving `tools` removes the old `pen` setting.
  - **Press and hold** a colour picks it up for dragging (as everywhere else in the app), so it does not open the
    popover; tapping the colour in use again (or right-clicking) does.
  - **More than 8 colours:** with 12, the toolbar grew a third row on the iPad. The toolbar shows the first 8; the
    rest are behind a **"+4"** button (which shows the colour in use when that is one of them), with "+" there too.
    Menu → Pens shows all.
  - Built CSS shortens `#ffffff` to `#fff`; the contrast code reads both (a page crashed on it in a test).
  - React Query passes a change on to React one tick later, so the "Highlighter only" checkbox flipped back for an
    instant: tools not yet sent are kept in a small store that React reads at once (`toolSettings.ts`).
- **Owner's test of Phase 3b (2026-11-29):** everything in `docs/phase-3b-testing.md` works. **Phase 3b is
  finished.** Next: Phase 3c (`docs/phase-3c-plan.md`).
