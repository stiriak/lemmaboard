# Phase 3c: test checklist

Phase 3c has two short iPad tests during the phase (owner's choice, see `docs/phase-3c-plan.md`), then the full test
at the end. Note ✅ or what went wrong (with a screenshot) and bring the notes to the next Claude Code session.
Run Docker commands in your own terminal.

## Test 1 (after step 1): what your iPad reports

Nothing about writing changes yet; this only shows what the iPad sends, so palm rejection (step 2) can use the right
numbers.

```sh
cd ~/projects/lemmaboard
git push
docker compose up -d --build
```

1. On the iPad, open a page. Menu → **Writing** → "For developers" → **Show the touch debug overlay** → Done.
2. Every contact now shows as a circle the size the iPad reports, with a label: **✓** used (draw, pan/zoom) or
   **✗** ignored (and why). The newest contacts are listed in the top-left corner.
3. Please do each of these and take **one screenshot right after each** (the list stays until the next touch):
   - [ ] Write a short word with your stylus, hand **in the air**
   - [ ] Write a word with your hand **resting** on the screen (put the hand down first, then the pen)
   - [ ] Put only your **palm** down (no pen), then lift it
   - [ ] Scroll with **one finger**, then pinch-zoom with **two fingers**
   - [ ] Tap with **two fingers** (undo) and with **three fingers** (redo)
4. What to look for (and tell me): does the stylus show as **pen**? Do touches have **sizes** (e.g. 30×40) or only
   **1×1**? Is the palm bigger than a fingertip? Does any line say "cancelled by the browser"?
5. Switch the overlay off again (same place).

Results (2026-11-29): stylus = pen ✅; touches have sizes (fingertip 63 × 63) ✅; a palm never shows up (iPadOS
filters it) ✅; no "cancelled by the browser" ✅. Press and hold sometimes opened iOS's "Insert / Search" menu
(fixed in step 2).

## Test 2 (after step 2): palm rejection

```sh
cd ~/projects/lemmaboard
git push
docker compose up -d --build
```

Reload the page on the iPad first (so it gets the new version). Switching the debug overlay on (Menu → Writing →
For developers) helps: every ignored touch says by which rule.

1. Menu → **Writing**: "Pen-first mode" says **Automatic (now on)** once you have written with the stylus.
2. Write a few lines of equations with your **hand resting** on the screen, also putting the hand down **before**
   the pen: no stray marks, no scrolling, no zooming, no undo. ✅ / what happened
3. With the hand in the air: **one finger** scrolls, **two fingers** scroll and zoom (it starts a moment late,
   about a tenth of a second: is that noticeable?). ✅ / what happened
4. **Two-finger tap** undoes, **three-finger tap** redoes (also a moment late). ✅ / what happened
5. Right after writing a word, try to scroll with a finger **below and to the right** of the pen (left-handed: to
   the left): it is ignored for about 1.5 s, then it works. ✅ / is 1.5 s too long?
6. **Press and hold** a finger on the page for two seconds: no iOS menu ("Insert", "Search") any more. ✅ / what
   happened
7. Turn **"Draw with finger"** on in the toolbar: one finger draws at once, two fingers scroll. Turn it off again.
8. Menu → Writing: change "Palm size" to 60 px: a fingertip (63 px) no longer scrolls. **Back to the standard**
   makes it scroll again.

Results (2026-11-29): the wait before finger scrolling and taps was clearly noticeable; the 1.5 s writing-hand zone
felt too long; no long-press menu ✅. Changed: fingers act at once and are taken back if the pen follows within
120 ms; the writing-hand time is 0.5 s and adjustable.

### Test 2b (after the change)

Rebuild as above and reload the page on the iPad.

1. One finger and two fingers scroll and zoom **at once** again, like before. Taps undo/redo at once. ✅ / what
   happened
2. Put your hand down and **slide it a little**, then start writing straight away: if the page moved, it jumps back
   when the pen touches, and the stroke is where you put the pen. ✅ / is the jump back disturbing?
3. Right after writing, scroll with a finger below and to the right of the pen: ignored for about half a second,
   then it works. Menu → Writing → "After the pen lifts" changes that time. ✅ / which time feels right?

Results (2026-11-29): fingers immediate again ✅; the jump back is fine ✅; 0.5 s after writing still a little
long → standard now 0.3 s (adjustable).

## Test 3 (after steps 3 and 4): working without a connection

```sh
cd ~/projects/lemmaboard
git push
docker compose up -d --build
```

Use your **HTTPS address** on the iPad: browsers only allow the service worker (which lets the app start offline)
over HTTPS or on `localhost`. Open Lemmaboard once with the connection on and open two or three pages, so they are
kept on the iPad.

1. **Write offline:** open a page, switch on **airplane mode**, write a few lines. The status above the page says
   **"Saved on device"** (tap and hold it for the whole sentence). Switch airplane mode off: within a few seconds it
   says **"Saved"**. ✅ / what happened
   On a page you have not written on since going offline it says **"Offline"**.
2. **Start offline:** in airplane mode, close the Safari tab (or the Home Screen app, see 5) and open Lemmaboard
   again. It starts, and the pages you opened before show with their ink. Write something; switch the connection
   back on; it is saved. ✅ / what happened
3. **Browse offline:** in airplane mode, switch between notebooks and pages you opened before. A page never opened
   on this iPad says it cannot be reached. Renaming or "New page" say **"Not saved: Lemmaboard cannot be reached"**
   (new pages offline come in step 5). ✅ / what happened
4. **New version:** after the next `docker compose up -d --build` (any change), open Lemmaboard: a message at the
   top says **"New version of Lemmaboard ready"**; nothing reloads until you tap **Reload**. ✅ / what happened
5. **Home Screen:** in Safari, Share → **Add to Home Screen**. The icon is the Lemmaboard logo; it opens without
   Safari's address bar. ✅ / what happened
6. **Log out with something unsent:** in airplane mode, write a stroke, then Menu → Log out: it asks first ("1 change
   is only saved on this device"). Cancel. ✅ / what happened
