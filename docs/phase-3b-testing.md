# Phase 3b: test checklist

Written 2026-11-29 for the owner's test of Phase 3b (tools). Steps 1–4 were already tested on the iPad during the
phase (erasers, pencil, highlighter, laser, lasso, finger taps); this list repeats them briefly and covers step 5
(organising the pens) in detail. Note ✅ or what went wrong (with a screenshot or the error text) and bring the
notes to the next Claude Code session. Run Docker commands in your own terminal.

Not part of 3b (so not a bug yet): palm rejection beyond "touches are ignored while the pen writes", saving on the
device without a connection (both Phase 3c), pasting pictures or text (Phase 8).

## 0. Update and start

```sh
cd ~/projects/lemmaboard
git push                          # starts CI: check that check, e2e and docker are green on GitHub
docker compose up -d --build
```

No database migration in this phase (the new settings live in the existing user settings).

## 1. Your pens were taken over

- [ ] The first time you open a page after the update, the pen has the colour and width you used before (also the
      pencil, highlighter and eraser you had chosen on this device)
- [ ] On a second device (or another browser) you get the same pens

## 2. Colour slots (toolbar, on the iPad and on the computer)

- [ ] Tap a colour: the next stroke has it
- [ ] Tap the colour in use **again**: a small popover opens right there with the 8 colours, "Own colour…" and
      "Remove this colour". Colours you already have in another slot are greyed out
- [ ] Choose another palette colour: the slot changes, and it is the colour in use
- [ ] **Own colour…**: the iPad's colour picker opens; pick a colour and close the picker: the slot has it
- [ ] Pick a very light own colour (pale yellow) and write on white paper: the line is shown in a darker shade
      you can read. On dark paper, a very dark own colour is shown lighter. The swatch in the toolbar shows the same
      shade
- [ ] "Remove this colour" removes the slot; the colour next to it is used instead. The last colour cannot be removed
- [ ] **"+"** after the colours adds a slot (the same popover)
- [ ] More than 8 colours: the toolbar shows 8 and a **"+1" … "+4"** button; it opens the others (and "+" up to
      12). When the colour in use is one of those, the button shows it. The toolbar does **not** grow a third row,
      and the page does not jump when you switch tools
- [ ] **Drag** a colour to another place (iPad: hold a moment, then move; mouse: press and move)
- [ ] Right-click a colour (computer): its popover opens
- [ ] Pencil and highlighter have their own slots; the highlighter may have own colours too

## 3. Width slots

- [ ] Tap a width: the next stroke has it
- [ ] Tap the width in use again: a popover with the width in mm. Enter 0.8 and press Enter (or "Set"): the button
      shows 0.8 mm. Pen and pencil allow 0.1–3 mm, the highlighter 1–10 mm; other numbers cannot be set

## 4. Menu → Pens

- [ ] Menu → **Pens** shows pen, pencil and highlighter with all their colours and widths
- [ ] A tap on a colour or width opens its popover at once; changes show in the toolbar after "Done"
- [ ] **"Back to the standard colours"** gives a tool its 8 (highlighter: 4) standard colours again
- [ ] Reload the page: everything is still as you set it

## 5. Lasso recolour with own colours

- [ ] Lasso → select strokes → **Recolour**: the popover shows the pen's colours, own colours included

## 6. Short repeat of steps 1–4

- [ ] Erasers: whole strokes, partial, three sizes, "Highlighter only", the pen's eraser end (if your pen has one)
- [ ] Pencil, highlighter (behind the ink), laser (fades, nothing saved)
- [ ] Lasso: select, move, resize from a corner, copy/paste, duplicate, delete, Escape, tap outside
- [ ] Two-finger tap = undo, three-finger tap = redo; pinching and scrolling never undo
- [ ] Everything above can be undone and redone (Ctrl+Z / Ctrl+Shift+Z, the buttons, the finger taps)
