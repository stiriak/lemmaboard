# Phase 2 plan: organisation

Status: **finished.** Built in commits 1–5 plus fixes; tested by the owner on the computer and the iPad
(`docs/phase-2-testing.md`, 2026-11-27/28). No release yet (owner's decision: not until it works as a note-taking app).

Goal: notebooks, sections and pages you can create, rename, colour, reorder and move, with every navigation layout
from feature 16 (rail/dropdown × tabs/tree × left/right), the Ctrl+K switcher, the bookshelf home screen, tags and
search on titles. Pages are still empty: writing on them starts in Phase 3.

## What you will be able to test

1. The home screen is a **bookshelf**: every notebook as a cover in its colour. "New notebook" asks for a name and
   colour.
2. Open a notebook: its sections and pages appear in a **tree** (desktop) or as **tabs** with a page list (tablet).
   Create, rename, recolour and delete sections and pages; "New page" at the end of each section.
3. Opening a page shows its title (editable), tags and paper settings, and a placeholder "Writing arrives in Phase 3".
   Its address `/page/<id>` can be bookmarked and opened directly.
4. The **rail** on the left lists notebooks as coloured tiles with short labels; right-click or long-press a tile to
   rename, recolour, change its label, pin it or hide it from the rail. "All notebooks" at the bottom lists every
   notebook, hidden ones included.
5. In **Settings → Layout**: rail or dropdown, tabs or tree, left or right side, left- or right-handed, pages as a
   list. "Use on all my devices" copies this device's layout to your other devices.
6. **Ctrl+\\** (or a button) hides all panels; **Ctrl+K** finds any notebook, section or page by name.
7. **Drag and drop**: reorder notebooks on the rail, sections and pages, and move a page to another section or
   notebook. Works with mouse, pen and finger (long-press to pick up on touch screens).
8. **Tags**: add tags to a page, give them colours, filter pages by tag. Favourite pages and "recently opened".
9. Reopening a notebook returns to the last page you had open in it.
10. **Archive** a notebook: it leaves the rail, dropdown and Ctrl+K and appears on an "Archived" shelf, from where
    you can bring it back. **Delete** moves notebooks, sections and pages to "Recently deleted" (in Settings),
    where you can restore them or delete them for good.
11. Each page has a **paper size**: A4 by default, other paper sizes, projector shapes, a custom size or infinite.
12. On a narrow window (below about 700 px) the dropdown is used automatically.

## Data model (new tables)

All with UUIDv7 IDs made in the browser (ready for offline saving in Phase 3b) and an `organisation_id`, as decided
in Phase 0.

| Table | Columns |
| --- | --- |
| notebooks | id, organisation_id, owner_id, name, colour, default_template, default_size (JSON), sort_key, created_at, updated_at, archived_at, deleted_at |
| notebook_user_prefs | user_id, notebook_id, rail_label, show_on_rail, pinned, last_page_id, last_opened_at |
| sections | id, notebook_id, name, colour, sort_key, created_at, updated_at, deleted_at |
| pages | id, section_id, title, template, size (JSON), sort_key, content (JSON), revision, created_at, updated_at, deleted_at |
| page_user_prefs | user_id, page_id, favourite, last_opened_at |
| tags | id, organisation_id, name, colour |
| page_tags | page_id, tag_id |

- **Order with sort keys:** each row has a short text key, and the list is sorted by it. Moving an item gives it a
  new key *between* its new neighbours (e.g. between `a0` and `a1` → `a0V`), so a drag changes one row, not all.
  Rejected: numbered positions (1, 2, 3 …), where moving one item renumbers many rows, which clashes with offline
  editing later.
- **Rail order** uses the notebooks' sort key. The spec stores rail order per user. With one user that is the same
  thing; a per-user order is added when there are more users.
- **Deleting** sets `deleted_at` instead of removing the row; "Recently deleted" lists these rows. Deleting for good
  removes the row (and, for a notebook, its sections and pages). Nothing is removed automatically.
- **Archiving** sets `archived_at`; restoring clears it.
- **Page content:** every new page gets an empty, versioned content document (`{ "schemaVersion": 1, "elements": [] }`),
  checked by a Zod schema in `packages/schema`, together with the small framework for migration functions
  (`migratePageContent()`), so Phase 3 starts on a tested base.
- **Templates** are stored now (blank, lined, grid, dotted, graph, isometric, Cornell) but only drawn from Phase 3 on.
- **Paper sizes** are stored as `{ "kind": "fixed", "preset": "a4", "width": 210, "height": 297 }` or
  `{ "kind": "infinite" }`, in millimetres. Width and height are always stored, so a page keeps its size even if
  a preset is renamed later, and landscape is simply width > height. Presets (each portrait or landscape):

  | Group | Presets |
  | --- | --- |
  | Paper | **A4 (default)** 210 × 297, A5 148 × 210, A3 297 × 420, US Letter 216 × 279, US Legal 216 × 356 |
  | Projector / screen | 16:9 320 × 180, 16:10 320 × 200, 4:3 280 × 210 |
  | Other | Custom (width and height between 50 and 1000 mm), Infinite |

  Projector shapes have no real paper size; their sizes are chosen so that handwriting looks about as big as on an
  A4 page in landscape, and they fill a projector of that shape exactly in presentation mode (Phase 7).
- **Colours** are stored as names from the Okabe–Ito palette (`okabe:blue`, …), not as hex values, so dark mode can
  show its own variant. The palette with light and dark values arrives now for notebook, section and tag colours
  (the pen palette in Phase 3a builds on it).

## Settings: per device, or on all devices

Layout settings are kept **per device in the browser**, as the spec asks. "Use on all my devices" saves this device's
layout on the server (in `users.settings`) with a time stamp. Every device compares on start: if the server's copy is
newer than its own last change, it takes the server's layout. So the button changes all devices, and a change made on
one device stays on that device. Defaults: rail, left side, right-handed; tree when the device has a mouse or trackpad,
tabs when it only has touch (checked with the CSS media query `(pointer: fine)`).

## API

All under `/api/v1/`, logged in, checked with Zod, and every query limited to the user's organisation.

- `GET /tree`: all notebooks with their sections and page titles (no content) in one answer. The web app keeps it
  in memory; the sidebar, rail, bookshelf, Ctrl+K and title search all read from it, so they are instant.
  For one teacher this is a few hundred KB at most. Rejected: one request per notebook or per keystroke (slow on
  school Wi-Fi).
- `POST /notebooks`, `PATCH /notebooks/:id`, `DELETE /notebooks/:id`; the same for `/sections` and `/pages`.
  Moving and reordering is a `PATCH` with a new `sortKey` (and `sectionId` / `notebookId` when it moves).
- `GET /pages/:id`, `PATCH /notebook-prefs/:id`, `PATCH /page-prefs/:id`
- `GET /tags`, `POST /tags`, `PATCH /tags/:id`, `DELETE /tags/:id`, `PUT /pages/:id/tags`
- `GET /settings`, `PATCH /settings` (the "all my devices" layout)

## Web app

```
apps/web/src/
├── app/            routes: /, /notebook/:id, /page/:id, /settings/layout
├── features/
│   ├── tree/       useTree (TanStack Query), optimistic updates, sort keys
│   ├── bookshelf/  home screen with covers
│   ├── navigation/ Rail, NotebookDropdown, SectionTabs, SectionTree, PageList, PanelLayout (left/right, collapse)
│   ├── notebooks/, sections/, pages/   dialogs and menus to create, rename, colour, delete
│   ├── switcher/   Ctrl+K quick switcher
│   ├── tags/       tag chips, tag manager, tag filter
│   ├── trash/      "Recently deleted": restore or delete for good
│   └── settings/   layout settings, per-device storage, "use on all my devices"
└── shared/         Dialog, Menu, ColourPicker, Icon buttons
```

- **Shortcuts** (Ctrl+K, Ctrl+\\) are kept in one list, so Phase 4 can make them configurable.
- **Rail labels** are made from the name: initials of the words plus digits, e.g. "Algebra Y9" → "AY9",
  "Physics" → "Phy". You can edit them (up to 3 characters).
- **Text on coloured tiles** is dark or light, whichever has the better contrast (tested for every palette colour,
  in both modes).
- Long-press menus, drag and drop and the panel layout get the same touch settings as Phase 1 (no text selection,
  no iOS callout).

## New libraries

All on the approved list from Phase 0, except one:

| Library | Licence | Why |
| --- | --- | --- |
| Radix UI (dialog, dropdown-menu, context-menu, popover) | MIT | Accessible menus and dialogs; right-click and long-press menus |
| dnd-kit (core, sortable) | MIT | Drag and drop with mouse, touch and pen, and also with the keyboard |
| cmdk | MIT | The Ctrl+K switcher |
| Zustand | MIT | Layout state shared by many components (panels open, current notebook) |
| **fractional-indexing** (new) | CC0-1.0 | Makes the sort keys "between" two neighbours. Tiny and well tested. Rejected: writing it ourselves (easy to get subtly wrong) |

Not in this phase: thumbnails as a page list option (need page content: Phase 3), the calendar icon for Plancil
links (Phase 9), search inside pages (Phase 4 onwards).

## Tests

- Sort keys: inserting between, at the start and end, many moves in a row stay sorted.
- Rail labels: examples, emoji, very short and very long names.
- Page content schema: valid and invalid documents; `migratePageContent()` on version 1.
- Paper sizes: every preset in portrait and landscape; custom sizes outside the limits are refused.
- API: create/rename/move/delete, archive/restore and restore from trash for each object; deleting for good; moving a page to another notebook; **another organisation's
  notebooks can be neither seen nor changed** (a second organisation is created in the test).
- Layout settings: per-device vs "all my devices" (newer wins); narrow window uses the dropdown.
- Contrast: tile text on every palette colour in light and dark.
- Playwright: create a notebook, section and pages; reorder by drag; Ctrl+K to a page; switch rail/dropdown,
  tabs/tree, left/right; collapse panels; in Chromium and on iPad size in WebKit (CI).

## Commits

1. Schema and database: tables and migration, Zod shapes, page content v1 with migrations, paper sizes, palette,
   sort keys, rail labels.
2. API: tree, notebooks, sections, pages, prefs, tags, settings; tests incl. organisation isolation.
3. Web: bookshelf, notebook view with tree, page view, create/rename/colour/delete, deep links, last page.
4. Layout: rail/dropdown, tabs/tree, left/right, collapse, narrow screens, Settings → Layout, all-devices button.
5. Ctrl+K, drag and drop, tags and tag filter, favourites and recent, archive shelf and trash; Playwright tests; README, architecture doc,
   test checklist for you.

## Decisions in this phase

- **Changes found while building commit 1:**
  - **Sort keys need byte order in the database.** The keys mix upper and lower case; PostgreSQL normally sorts text
    like a dictionary (ignoring case), which would put them in the wrong order. The `sort_key` columns use
    `COLLATE "C"` (compare by character code, like the browser), and a test checks it.
  - **Sections, pages and tags also get an `organisation_id`** (not only notebooks), as Phase 0 decided for every
    table with user data. Each query can then check the organisation directly. Rejected: finding the organisation
    through the notebook (a join in every query, easy to forget).
  - **Page content** may only have an empty element list for now (`z.never()`); Phase 3 adds element types.
    Migrations are run by `runMigrations()` and the result is checked by `migratePageContent()`.
  - **Palette colours as tile backgrounds:** text on every palette colour passes WCAG AA (tested). Three shades
    differ from the original Okabe–Ito values: vermillion is a little lighter in light mode (`#e66600`), blue a little
    lighter in dark mode (`#0083cd`), and "black" is shown near-white in dark mode, as black ink will be. The stored
    names never change.
  - **Rail labels** count emoji and accented letters as one character each (`Intl.Segmenter`, built into
    browsers and Node).

- **Changes found while building commit 2 (API):**
  - **One extra route, `POST /pages/:id/opened`,** instead of the planned `PATCH /page-prefs/:id`: opening a page
    updates both "recently opened" and the notebook's last page in one request. Favourites are a field of
    `PATCH /pages/:id`, rail label/pin/visibility are `PATCH /notebooks/:id/prefs`.
  - **Deleting marks only the one row.** What is inside a deleted notebook or section is hidden with it and comes back
    with it; the trash lists only the top item. A page deleted on its own stays in the trash when its section comes
    back. "Delete for good" works only on items in the trash and takes everything inside with it.
  - **Not found and forbidden look the same (404)**, so nobody can probe for other organisations' IDs. Creating
    something with an ID that exists anywhere gives 409; IDs are random (UUIDv7), so this reveals nothing useful.
  - **Unreadable stored page content** (e.g. from a newer Lemmaboard) is answered with a clear error instead of being
    sent to the browser.
  - **"Use on all my devices"** saves the layout with the server's clock, so all devices compare against one clock.
- **Changes found while building commit 3 (web):**
  - **A new notebook starts with "Section 1" and one empty page** and opens on it, so you can start writing at once.
    A new page opens with the cursor in its title.
  - **Changes show at once and are undone if the server refuses** (with a message at the bottom of the screen).
    Rejected: waiting for the server on every change (slow on school Wi-Fi).
  - **Deleting asks first for notebooks and sections, not for pages:** a page is one click away in Recently deleted,
    and asking every time gets in the way.
  - **The top bar has one "Menu"** (Recently deleted, Change password, Log out) instead of separate buttons; Layout
    settings join it in commit 4.
  - **Renaming happens in place (owner's request after testing commit 3):** "Rename" in a menu turns the name of
    the notebook (sidebar or bookshelf), section or page into a text field; Enter or clicking elsewhere saves, Escape
    cancels. Colours are chosen in a "Colour" submenu that names each colour. A new section appears at once as
    "Section N" with its name ready to type over. Only "New notebook" keeps its dialog (it needs a name and colour
    before it exists, then opens its first page). Rejected: rename dialogs (an extra window for a small change).
  - **After changes, the tree is loaded once more from the server** (when the last of several quick changes is
    done). Found by the browser tests: a reload that started while a change was on its way could bring back the
    old data and show it until the next reload.
  - **Paper choices use the browser's own drop-down lists,** which tablets show as their touch-friendly picker.
  - **The web bundle is 163 KB compressed** (mostly React and Zod). Big libraries of later phases (MathLive, pdf.js)
    will be loaded only when needed.
  - **Tests may take up to 30 s** each (was 5 s): with many test files in parallel, starting the in-memory
    PostgreSQL can take longer than 5 s.
- **Changes found while building commit 4 (layout):**
  - **Rail tiles have no "Rename"** (a tile is too small to edit a whole name): their menu has "Change rail label"
    and "Hide from rail", plus the notebook's other actions. Renaming happens in the panel or on the bookshelf.
    An empty rail label goes back to the automatic one.
  - **"All notebooks" at the bottom of the rail** is also the "Manage notebooks" list: each notebook has an
    "On rail" tick box. Archived notebooks stay on the bookshelf only.
  - **Layout A (tabs):** the notebook (name, or the dropdown) sits at the start of the tab row; the selected
    section's pages are in the side panel. Choosing a tab opens that section's page used last.
  - **Hidden panels are not remembered:** each visit starts with the panels shown.
  - **Changing the writing hand also moves the panels** to the other side; the side can then still be changed.
  - **The layout lives in a Zustand store** (`features/layout/layoutStore.ts`), saved in the browser. Rejected:
    React context (redraws everything below it on each change).
  - **Browser tests log in once** (`tests/e2e/login.setup.ts`) and reuse the cookie: with both browsers in CI,
    logging in per test would hit the limit of 10 login attempts per minute. The setup also fixes the starting
    layout, so the iPad-sized browser (which would default to tabs) runs the same tests.
- **Changes found while building commit 5:**
  - **Ctrl+K searches with our own simple rule** (`features/switcher/search.ts`, tested): every typed word must
    appear in the title, ignoring case and accents; `#tag` lists tagged pages; at most 50 results per kind. cmdk
    only provides the list and keyboard handling. Rejected: cmdk's fuzzy matching (finds odd matches, harder to
    predict). A "Go to" button in the top bar opens it on tablets.
  - **The tag filter is a Tags screen** (`/tags/<id>`, Menu → Tags): every tag with its page count, rename, colour,
    delete, and the tagged pages. Tag chips above a page lead there.
  - **Favourites:** a star next to the page title and in the page menu; favourites and recently opened pages are
    on the bookshelf and in Ctrl+K.
  - **Drag and drop rules** (`shared/dnd.ts`): mouse/pen after moving 6 px; finger after holding 0.3 s (so a swipe
    still scrolls and holding still opens the long-press menu); keyboard with Space and the arrow keys (Enter keeps
    opening things). Pages can be dropped onto another section's name or tab. Moving a page into another
    **notebook** is done with "Move to…" in the page menu (dragging across notebooks would need both open at once).
  - **Found by the browser tests and fixed:** after a drop the browser followed the dragged link with a full page
    reload (a window-wide click guard now cancels that click); a page dropped onto another section's name landed
    back in its own section (own rule for what is "under" the pointer); the Ctrl+K window put the focus on its
    Close button instead of the search box; in the tabs layout a newly chosen tab jumped back after every reload.
- **Found by the first CI run with both browsers (2026-11-27):**
  - **The test browsers now each have their own school** on the test server (`E2E_SCHOOLS=1` in
    `memory-server.ts`; users `admin@school.example` and `ipad@school.example`). Chromium and the iPad-sized WebKit
    run at the same time and used to see each other's notebooks, which made name lookups ambiguous.
  - **All changes go to the server one after another, in the order they were made** (TanStack Query mutation
    `scope`). Before, "page opened" or a title change for a just-created page could reach the server before the
    page itself, which refused it; the app then showed "Not saved" and undid the title. A test slows the server down
    on purpose to check this.
  - **Changes appear on screen in the same moment as the click** (not a moment later), so a new page never
    flashes "This page is not here". A reload that was already running is cancelled and the change applied again.
  - **A new page's empty content is kept in memory**, so opening it does not ask the server for it.
  - **The paper dialogs take their starting values only when they open:** a reload while one was open reset the
    choice, so the old paper was saved.
  - Safari's warning "not cross-origin isolated" is ignored by the browser tests (harmless; Lemmaboard uses no
    feature that needs it).
- **Found in the owner's test on the iPad (2026-11-27):**
  - **A dragged page disappeared behind the note** when dragged out of the panel: it was moved inside the panel,
    which cuts off what sticks out (so that it can scroll). Now a floating copy follows the pen above everything
    (`shared/DragPreview.tsx`, dnd-kit's DragOverlay drawn outside all panels) and the original stays faded in
    its place. Same for sections, tabs, rail tiles and bookshelf covers.
  - **Feedback where a page lands** (owner's request): while dragging, the section or tab the page will land in
    is highlighted (dashed outline and highlight colour); after a drop the moved item lights up for 1.6 s in its
    new place, its section opens if folded, and the list scrolls to it (`shared/justMoved.ts`,
    `shared/Highlight.module.css`). Also for sections, rail tiles, covers and "Move to…". With "reduce motion"
    switched on, the highlight shows without fading. New colour token `--color-highlight` (contrast tested).
  - **Dropping over the note no longer moves anything.** With a pointer, the target must be under it; before, the
    nearest page was taken. (The keyboard still moves to the nearest item.)
- **Supply-chain protection (owner's decision 2026-11-27, own commit before the API):**
  - `pnpm-workspace.yaml`: `minimumReleaseAge: 10080` (7 days, strict), `trustPolicy: no-downgrade`,
    `blockExoticSubdeps: true`. pnpm's built-in default (1 day, not strict) was too weak.
  - 29 packages in the lockfile were younger than 7 days. Instead of excluding them, the lockfile was rebuilt with the
    newest versions that are at least 7 days old (e.g. vitest 5.1.2 → 5.1.1, PGlite 0.6.0 → 0.5.17, React Query
    5.108.4 → 5.108.2). Only those 29 changed.
  - Docker base images pinned by checksum: `node:26-alpine@sha256:6bd9…` (the one the owner's first build used) and
    `postgres:17-alpine@sha256:f9cf…`. They no longer update by themselves; `docs/updating-dependencies.md` says how
    and when to update them.
  - GitHub Actions pinned to exact commits (the version as a comment); all are the commits their version names
    already pointed to when CI last passed, and months old. `pnpm/action-setup` stays on v4.3.0, which `v4` points to
    (v4.4.0 is a breaking release the maintainers did not move `v4` to).
  - No automatic update bots. Rejected: Dependabot/Renovate (they propose new versions automatically, the opposite
    of waiting).

## Answers (2026-11-27)

1. **Notebook folders:** later.
2. **Deleting:** a trash ("Recently deleted"), nothing removed automatically.
3. **Archiving:** now. It is small (one column, one shelf, filters that already exist for hidden notebooks), and
   adding it later would mean touching the rail, dropdown and switcher again.
4. **Paper sizes:** A4 by default; other paper sizes, the common projector shapes, custom and infinite (table above).
5. **Notebook covers:** colour only for now; image covers in Phase 8.
