# Phase 2: test checklist

Written 2026-11-27 for the owner's test of Phase 2 (organisation). Note ✅ or what went wrong (with the error text or
a screenshot) and bring the notes to the next Claude Code session. Run Docker commands in your own terminal.

## 0. Update and start

```sh
cd ~/projects/lemmaboard
git push                          # starts CI: check that check, e2e and docker are green on GitHub
docker compose up -d --build
```

Open <http://localhost:8100> and log in. (For quick looks without Docker: `pnpm dev`, then <http://localhost:5173>,
with a temporary database that starts empty.)

Your Phase 1 data is kept: the database upgrades itself on start (the dump in `backups/` from just before is your
safety copy).

## 1. Notebooks, sections, pages (computer)

- [ ] **New notebook** → name and colour → it opens on its first page, with the cursor in the title
- [ ] Rename the notebook, a section and a page with **Rename** in their "⋯" menu: the name becomes editable in
      place; Enter saves, Escape cancels
- [ ] **Colour** submenu changes the colour of a notebook and a section
- [ ] **New section** appears at once as "Section 2" with its name ready to type
- [ ] A page's paper button: change pattern and size (try a projector shape, a custom size and infinite); the sheet
      changes shape
- [ ] **Paper for new pages…** in the notebook menu: new pages then start with that paper
- [ ] Delete a page (no question), a section and a notebook (they ask first) → **Menu → Recently deleted** lists
      them → **Restore** brings them back where they were → **Delete for good** asks once more
- [ ] **Archive** a notebook → it moves to "Archived" at the bottom of the bookshelf → bring it back
- [ ] Reload the browser on a page: the same page opens. Open the notebook from the bookshelf: the page you used
      last opens

## 2. Finding and tagging

- [ ] **Ctrl+K** (or "Go to" in the top bar): type part of a page title → Enter opens it. Also try a section and a
      notebook name, and a word with an accent missing ("ubung" finds "Übung")
- [ ] "Tags" above a page: create two tags, tick and untick them; chips appear under the title
- [ ] Click a chip → the Tags screen shows the pages with that tag; rename and recolour a tag there
- [ ] **Ctrl+K** with `#` and a tag name lists the tagged pages
- [ ] The star next to the title makes a page a favourite → it appears under "Favourites" on the bookshelf; recently
      opened pages appear under "Recently opened"

## 3. Drag and drop (computer)

- [ ] Drag pages up and down in a section; drag a page onto another section's name (it moves to the end there)
- [ ] Drag a section above another
- [ ] Drag notebook tiles on the rail, and covers on the bookshelf (both change the same order)
- [ ] After dropping, nothing else opens (the dragged page or notebook is not opened by the drop)
- [ ] A page's "⋯" → **Move to…** moves it into another notebook
- [ ] Keyboard: Tab to a page in the panel, **Space** picks it up, arrow keys move it, **Space** drops it

## 4. Layout (computer)

- [ ] **Menu → Layout**: try every combination of rail/dropdown × tree/tabs × left/right on a notebook
- [ ] With **tabs**: choose a tab → its pages show at the side; "+" adds a section; drag a page from the list onto a
      tab to move it into that section; drag tabs to reorder
- [ ] **Left-handed** moves the panels to the right
- [ ] **Ctrl+\\** (or the panel button left of the title) hides all panels and shows them again
- [ ] Rail: right-click a tile → **Change rail label** (up to 3 characters; empty = automatic); **Hide from rail**
      → the tile goes; **All notebooks** (bottom of the rail) lists it as hidden; open it from there (two clicks);
      tick "On rail" to bring it back
- [ ] Make the window narrow (below about 700 px): the dropdown replaces the rail

## 5. On the tablet (iPad / Android)

Same address setup as in Phase 1 (`LEMMABOARD_BIND=0.0.0.0`, `PUBLIC_BASE_URL=http://<computer's IP>:8100`).

- [ ] The default layout on the tablet is **tabs** (the computer's is tree), unless you used "Use on all my devices"
- [ ] **Long-press** a page, a section, a tile and a cover: the menu opens (no iOS link preview or text selection)
- [ ] **Hold, then drag** a page and a tile: they move. A quick swipe still scrolls the panel
- [ ] Renaming in place: the keyboard comes up, the page does not zoom in
- [ ] The dropdown and the Tags list are easy to use with a finger
- [ ] On the computer: **Menu → Layout → Use on all my devices**; then reload the tablet: it takes that layout.
      Change something on the tablet: it stays on the tablet

## What to bring to the next session

- The ticks and crosses, with error messages or screenshots
- Anything that felt slow, awkward or confusing on the tablet, especially long-press vs. drag
- Whether the CI run on GitHub was green (the iPad-sized browser tests run only there)
