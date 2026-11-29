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
