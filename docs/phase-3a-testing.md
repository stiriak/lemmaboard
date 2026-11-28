# Phase 3a: test checklist

Written 2026-11-28 for the owner's test of Phase 3a (ink basics). Note ✅ or what went wrong (with a screenshot or
the error text) and bring the notes to the next Claude Code session. Run Docker commands in your own terminal.

Not part of 3a (so not a bug yet): palm rejection beyond "touches are ignored while the pen writes", erasers,
highlighter, lasso, undo with two fingers, offline saving.

## 0. Update and start

```sh
cd ~/projects/lemmaboard
git push                          # starts CI: check that check, e2e and docker are green on GitHub
docker compose up -d --build
```

Open <http://localhost:8100> (or your HTTPS address on the iPad) and log in. No database change in this phase.

## 1. Computer (mouse)

- [ ] Open a page and draw with the mouse: the line follows without lag and has an even width
- [ ] "Saved" appears above the page a moment later; reload: the drawing is still there
- [ ] Toolbar: each colour (tooltip shows its name) and each width change the **next** stroke
- [ ] **Ctrl+Z** takes the last stroke back, **Ctrl+Shift+Z** (or Ctrl+Y) brings it back; the arrow buttons too.
      In the page title, Ctrl+Z still undoes typing
- [ ] Wheel scrolls, Shift+wheel scrolls sideways, **Ctrl+wheel** zooms around the pointer
- [ ] Right-drag and **Space+drag** move the page
- [ ] **Ctrl+=**, **Ctrl+−**, the zoom buttons; **Ctrl+0** or a click on the percentage fits the page again
- [ ] Zoom in a lot (800 %): ink and paper lines stay sharp
- [ ] Paper button: try every pattern (lined, grid, dotted, graph, isometric, Cornell) and some sizes (A5 landscape,
      projector 16:9, infinite). On an infinite page you can scroll in every direction; Ctrl+0 goes back to the start
- [ ] Switch to **Dark**: dark paper, dimmed lines, black ink shows light, colours stay recognisable. Back to
      **Light**: everything as before
- [ ] **Menu → Pen**: choose a default colour and width (try 0.45 mm). A new page opens with it; the toolbar shows
      the width as an extra button
- [ ] Draw a stroke and close the tab within half a second: the browser asks whether to leave

## 2. iPad with Apple Pencil

- [ ] The Scribble tip appears once; "Got it" hides it for good on this iPad. (If it is on: switch Scribble off in
      Settings → Apple Pencil)
- [ ] Write a few lines of equations: smooth, no visible lag, pressing harder makes the line thicker
- [ ] One finger scrolls the page, two fingers pinch-zoom; neither draws
- [ ] Rest your hand on the screen **while** writing: it does not scroll or draw. (Putting the hand down **before**
      the pen may still scroll: that is 3b's palm rejection)
- [ ] Turn the iPad: the page fits the new width
- [ ] "Draw with finger" (toolbar): now one finger writes, two fingers still zoom. Switch it off again
- [ ] No long-press menu, magnifier or text selection appears while writing
- [ ] The ink drawn on the computer is there, and ink drawn on the iPad appears on the computer after a reload

## 3. A full page

- [ ] Fill a whole A4 page with handwriting on the iPad: writing stays smooth at the end, and zooming/scrolling
      does not stutter. If it does, note how full the page was — there is a planned improvement for that

## 4. After the first test (2026-11-28)

- [ ] Quick strokes ("=", "+", "x", short ticks) look like what you drew: no straight tail, no straight piece
      behind the pen while writing
- [ ] Choose a width and colour in the toolbar, open another page: they are still chosen
- [ ] Paper button: each paper colour (white, cream, light blue, light green, light pink, dark). On dark paper in
      light mode, black ink shows light; on cream paper in dark mode, ink is dark
- [ ] **Menu → Paper**: "My paper, in every notebook" with your choice → a new page in any notebook gets it;
      back to "Each notebook's paper" → new pages follow the notebook's "Paper for new pages…" again
- [ ] Drag the edge of the sections/pages panel to make it wider or narrower; the width is kept after a reload
