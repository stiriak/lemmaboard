# Lemmaboard – Claude Code starting prompt

Nov 26, 2026 · @Arndt

## How to use this prompt

Paste everything from "About me" downwards into Claude Code as your first message, with Claude Code started inside projects/lemmaboard (which already holds the logo files). This section is a note for you, not part of the prompt.

- Better still: save it in the repo as `docs/SPEC.md` and tell Claude Code "Read docs/SPEC.md and start with Phase 0." It can then re-read the spec in every later session.
- The prompt tells Claude Code to plan first and wait for your approval before writing code. Read its plan and push back on anything unclear.
- The name Lemmaboard appears throughout. If you change it, use find-and-replace before pasting.
- **Licensing is settled: Lemmaboard is free and open source for teachers and schools, and I may offer paid hosting. GeoGebra and Graspable Math are dropped to avoid licence problems**.

## About me and how to work with me

I am a maths teacher and a self-taught hobby programmer, not a professional developer. Most of my coding has been in Python, but I am far from an expert in it, and I have used some JavaScript, HTML and CSS. This project is in TypeScript, so explain TypeScript-specific ideas (types, generics, async patterns, build tools) the first time they come up. Please work with me like this:

1. **Plan before you code.** For each phase, show me a short plan (files, libraries, decisions) and wait for my OK.
2. **Explain decisions in plain language.** When you pick a library or pattern, give one or two sentences on why, and name the alternative you rejected.
3. **Keep code readable.** Prefer clear over clever. Add comments where the *why* is not obvious. Keep files small and well named.
4. **Small steps, working software.** Every phase ends with something I can run in Docker and try on my devices.
5. **Commit per milestone** with clear git messages, so I can roll back.
6. **Tests for the tricky parts** (shape recognition, backup/restore, sharing permissions, data migrations).
7. **Keep docs current:** a `README.md` for setup and a `docs/` folder for architecture and decisions, written for someone at my level.
8. **Ask when unsure.** If something in this spec is ambiguous or a bad idea, tell me before building it.

## Project summary

Lemmaboard is a self-hosted, browser-based handwriting notebook optimised for maths (and extendable to other sciences), similar to GoodNotes. It runs in Docker next to my existing teacher planner and will later become an installable app for iPad, Android and desktop.

Core ideas:

- **Pen first, mouse and keyboard equally good.** Smooth, pressure-sensitive ink on iPad (Apple Pencil), Android tablets (stylus) and Wacom tablets, and a comfortable mouse/keyboard workflow on desktop.
- **Maths tools built in:** shape recognition, an Office-style equation editor you can open anywhere with a shortcut, ruler, protractor, compass, coordinate axes, maths paper templates.
- **Organised like a notebook, linked like a wiki:** notebooks, sections, pages, tags and links between pages.
- **Shareable:** a public read-only link per page or notebook that always shows the latest version.
- **Safe:** page history, plus scheduled backups to a folder on the host.
- **Connected:** an API so my teacher planner can link lessons to note pages.

## Tech stack and Docker

The whole project is TypeScript, front end and back end. Most of the code (ink, shapes, equations, instruments, PDF, images) runs in the browser anyway, and the note data format must be read, validated and migrated identically in the browser, on the server, in backups and in shared views. One language means that code is written once and shared. My teacher planner, Plancil, is Python, but the two apps only talk over a web API, so that does not matter. Proposed stack (challenge it in Phase 0 if you see a better fit):

| Part | Choice | Why |
| --- | --- | --- |
| Repo layout | One monorepo with pnpm workspaces: `apps/web`, `apps/server`, `packages/schema`, `packages/ink-engine` | Shared code lives in one place |
| Shared data format | `packages/schema`: Zod schemas, types and migration functions for all note data | Same validation and upgrades in browser, server, backups and shared views |
| Backend | Node.js (current LTS), TypeScript, Fastify | Fast, simple, good TypeScript support, automatic API docs via OpenAPI |
| Database | PostgreSQL with Drizzle ORM and its migrations | Type-safe queries; migrations keep upgrades safe |
| Scheduled jobs | pg-boss (jobs and cron schedules stored in PostgreSQL) | Backup schedules survive restarts, no extra service |
| Frontend | TypeScript, Vite, React | Largest ecosystem; works with the maths libraries |
| Ink | Own canvas engine in `packages/ink-engine` + perfect-freehand (MIT) | Smooth pressure strokes without a paid SDK |
| Equation editor | MathLive (MIT) | Office-like typing that turns into maths, LaTeX inside |
| PDF | pdf.js (view/import), pdf-lib (export) | Open licences, run in browser or server |
| Tests | Vitest (unit), Playwright (browser, incl. touch/pen simulation) | One test setup for the whole repo |
| Later native app | PWA first, then Capacitor (iPad/Android) and Tauri (desktop) | Reuses the same web code |

Rules:

- **Do not use tldraw** (its production licence needs a key and shows a watermark on the free tier). Only use libraries with permissive licences (MIT, Apache 2.0, BSD). List every dependency and its licence in `docs/licences.md`.
- Keep the **ink/canvas engine in its own package** (`packages/ink-engine`) with no React inside, so it can be reused in a native app later.
- Store all drawing data as **versioned vector JSON** (never just images), with a `schemaVersion` field and migration functions.
- Build **offline-friendly**: edits save locally first and sync to the server, so the app keeps working on a bad school Wi-Fi.

Docker:

- Services: `lemmaboard-api`, `lemmaboard-web` (static files served by a small web server, or by the API), `lemmaboard-db`.
- A standalone `compose.yaml` that runs Lemmaboard on its own.
- Must also run together with Plancil (see Folder structure below). Use Compose `include` or profiles so I can run **planner only, Lemmaboard only, or both**. Explain the exact steps in the README.
- Both apps join a shared Docker network (e.g. `teacher-net`) when run together; each keeps its own database.
- All settings via environment variables with a documented `.env.example` (ports, secrets, public base URL, backup path, timezone default `Europe/Berlin`).
- Volumes: a named volume for the database, a bind mount for uploaded files, and a bind mount `./backups:/backups` for backups.
- Images must run as a non-root user and include health checks.

Folder structure:

```
projects/
├── plancil/       teacher planner (Python), its own git repo
├── lemmaboard/    this project, its own git repo; logo files already here
└── compose.yaml   optional: runs both together
```

- Plancil and Lemmaboard are **separate projects** with separate git repos, Docker setups and databases. Each must build and run on its own from its own folder (`cd lemmaboard && docker compose up`).
- To run both, an optional `projects/compose.yaml` uses Compose `include` to pull in both projects' compose files and defines the shared network. Write it as an example in `lemmaboard/docs/combined-compose.example.yaml` and explain how to copy it to `projects/`.
- Lemmaboard must never depend on files in `../plancil` (no relative imports, no shared volumes or databases). The two only talk over HTTP.
- You may read `../plancil` to understand it for the integration doc, but never change anything there.

## Data model and organisation

Organise notes as **Notebooks → Sections → Pages**, with tags and wiki-style links on top. Every object has a permanent UUID, so links never break when things are moved or renamed.

| Object | Holds | Notes |
| --- | --- | --- |
| User | Login, settings, shortcuts, pen preferences | Start with one admin user; design for more later |
| Notebook | Name, colour, cover, default paper template | Can be nested in folders (optional, one level is enough at first) |
| Section | Name, colour, order | Like OneNote tabs |
| Page | Title, paper template, size (A4 portrait default, or infinite), elements | Has a permanent ID and URL |
| Element | Stroke, shape, equation, text box, image, stamp, PDF page background | Stored as vector JSON with z-order and layer |
| Tag | Name, colour | Many-to-many with pages |
| Link | From page → to page (or to a spot on a page) | Used for backlinks |
| PageVersion | Snapshot of a page | For history and restore |
| ShareLink | Token, target (page or notebook), created, revoked | Read-only public access |
| BackupJob / BackupRun | Schedule, scope, retention / result, file, size, status | See Backup and restore |
| PlannerLink | External lesson ID ↔ page ID | See planner integration |

Organisation features:

- Sidebar tree of notebooks, sections and pages with drag-and-drop reordering and moving.
- Tags on pages, filter and search by tag.
- Type `[[` in a text box to search and link another page (like Obsidian/OneNote). Each page shows its **backlinks**.
- Global search across page titles, typed text, equations (LaTeX) and tags. (Handwriting search is a later feature.)
- Favourites and "recently opened".

## Features with acceptance criteria

Each feature lists what "done" means. Treat these as the test checklist.

### 1. Pen, mouse and touch input

- Use the **Pointer Events** API for everything; branch on `pointerType` (`pen`, `mouse`, `touch`).
- **Pen:** draws ink with pressure. Use coalesced events where the browser supports them; fall back gracefully on iPad Safari.
- **Mouse:** draws with constant width (mouse reports a fake pressure of 0.5, ignore it); right-drag or space+drag pans; Ctrl+wheel zooms.
- Pen button / eraser end (Wacom, some Android pens) switches to eraser when the device reports it.
- Show a one-time tip on iPad to turn off "Scribble" in Apple Pencil settings, because it can swallow pen events.
- **Palm rejection** (put this logic in its own tested module inside `packages/ink-engine`):
  - **Pen-first mode:** once a pen has been used on this device, touch never draws. Remember this per device and switch to it automatically; a toolbar toggle overrides it.
  - **Palm lands before the pen:** in pen-first mode, hold back any new touch for a short delay (default about 120 ms, configurable). If a pen goes down during that delay, discard the touch completely. Touches that start while the pen is down are ignored.
  - **Contact size:** ignore touches whose reported contact area (`width` / `height`) is above a palm threshold, even for gestures. Calibrate defaults on real devices and make them adjustable.
  - **Handedness:** a left-/right-handed setting; while writing, ignore touches in the area on the writing-hand side of and below the pen tip.
  - **Gestures:** two-finger pan and pinch-zoom only count when exactly two small contacts move deliberately (a minimum distance and a consistent direction), and never while the pen is on the screen. Two-finger tap = undo, three-finger tap = redo, with the same rules.
  - **Browser behaviour off on the canvas:** `touch-action: none`, no text selection, no iOS long-press callout or magnifier loupe, no double-tap zoom, no pull-to-refresh or overscroll bounce, and no context menu on long press.
  - **Finger drawing mode:** for devices without an active pen, or with a passive rubber-tip stylus (which looks exactly like a finger to the browser), a toggle lets one finger draw and two fingers pan. Palm rejection by timing is off in this mode, but contact-size filtering stays on.
  - **Debug overlay:** a hidden developer setting that shows each contact's type, size and whether it was accepted or rejected, so problems can be diagnosed on a real tablet.
- Done when: on an iPad with Apple Pencil, an Android tablet with an active pen (e.g. Samsung S Pen) and a Windows touchscreen with a pen, I can rest my whole hand on the screen, set it down before the pen, and write a full page of equations with no stray marks, scrolls or zooms. Handwriting looks smooth with no visible lag, and mouse-only and finger-only use still work.

### 2. Smooth ink

- perfect-freehand for stroke shapes, with pen types: pen, pencil, highlighter (behind ink, translucent), and stroke eraser + pixel/partial eraser.
- Lasso select: move, resize, recolour, copy, delete selected ink and objects.
- Undo/redo (Ctrl+Z / Ctrl+Shift+Z, and two-finger tap / three-finger tap on tablets).
- Done when: writing a page of equations stays responsive and zooming in keeps ink crisp (vector rendering).

### 3. Shape recognition

- Draw a rough shape and **hold the pen still for about 0.5 s** at the end (like GoodNotes) to snap it. Also a toggle for "always snap".
- Recognise: straight line, arrow, circle, ellipse, square, rectangle, triangle (right-angled detected when one angle is within ±5° of 90°, isosceles and equilateral when sides are within a tolerance), general polygon, coordinate axes (two crossing perpendicular lines → offers to convert to an axes object).
- Snapped shapes become editable objects with handles (move vertices, resize, rotate) and show side lengths / angles on request.
- Write this as a separate, well-tested module (geometric fitting, no machine learning needed at first).
- Done when: unit tests with sample strokes pass and it feels right on a tablet.

### 4. Equation editor

- **Click or tap anywhere and start typing:** plain text by default; press the equation shortcut to switch to maths at that spot.
- Default shortcut **Alt+=** (same as Microsoft Word); all shortcuts configurable in settings, with conflict detection.
- Office-style typing via MathLive: `x^2`, `a/b`, `sqrt`, `alpha`, `int`, `sum`, arrows move between slots. On-screen maths keyboard on tablets.
- Equations are stored as LaTeX and stay editable (double-click/tap to edit). Copy as LaTeX.
- Done when: I can type a quadratic formula with fractions and roots without touching the mouse.

### 5. Geometry instruments

- **Ruler:** visible on the page, moved and rotated with two fingers or the mouse; pen strokes near its edge snap to a straight line; shows length in cm.
- **Protractor:** semicircle and full-circle modes; shows the current angle; strokes snap along its edge.
- **Compass:** set centre and radius, draw arcs and circles.
- **Coordinate axes tool:** place x/y axes with adjustable range, scale and tick labels; optional grid; points snap to grid values.
- **Snap-to-grid** toggle for shapes and lines on grid/graph paper.
- Instruments are teaching aids: they look like real tools so students can see how to use them.

### 6. Paper templates

- Blank, lined, grid (5 mm), dotted, graph/millimetre paper, isometric, and Cornell layout.
- Set per page, with a default per notebook. Templates render as vectors and appear in PDF export.

### 7. Presentation mode with step reveal

- Full-screen view for the projector, hiding all tools except a laser pointer and pen.
- **Step reveal:** I can mark objects or groups as steps; in presentation mode they appear one by one (click, arrow key or presenter remote). Also a "cover sheet" that slides down to reveal the page gradually.

### 8. PDF tools

- Import a PDF (e.g. a worksheet): each PDF page becomes a page background I can write on.
- Insert a blank page between PDF pages.
- Export a page, section or notebook to PDF with ink, shapes, equations and templates as vectors.

### 9. Page history

- Automatic snapshots (e.g. after 2 minutes of inactivity, and at least hourly while editing), with a retention setting.
- A history panel to preview any version and restore it (restoring creates a new version, nothing is lost).

### 10. Stamp library

- Insertable, editable diagrams: unit circle, standard triangles (30-60-90, 45-45-90), number line, coordinate grid, Venn diagrams, common graphs (linear, quadratic, sine, exponential), angle types.
- I can save my own selection as a new stamp.

### 11. Colour-blind-safe palettes

- Default pen palette based on the Okabe–Ito colour-blind-safe set plus black; option to switch palettes.
- Never rely on colour alone in the UI (icons or labels too).

### 12. Public sharing by URL

- Share a page or a whole notebook with an unguessable link (random token of at least 128 bits).
- The shared view is **read-only and always shows the latest saved version**, so later additions appear automatically.
- Links can be revoked and regenerated; a list of all active share links in settings.
- Sharing is off by default; shared pages send `noindex` so search engines skip them.
- Done when: a link opened in a private browser window shows the page, updates after I edit it, and stops working after I revoke it.

### 13. Settings and accounts

- Login with secure password hashing and sessions; HTTPS expected behind a reverse proxy (document it).
- Settings for shortcuts, default pen, palm rejection, snapping, autosave and history retention.

### 14. Images and screenshots

- **Paste from the clipboard** with Ctrl+V / Cmd+V (e.g. a screenshot from Snipping Tool or macOS) and via the long-press Paste menu on iPad and Android. The image lands where the cursor or last tap was, otherwise in the centre of the view.
- Also **drag and drop** image files onto a page, a file picker, and "take photo" on tablets.
- Formats: PNG, JPEG, WebP, GIF (first frame), HEIC from iPad (convert to JPEG), SVG (sanitised to strip scripts).
- Large images are downscaled (default longest side 4096 px, configurable) to keep pages fast; a setting keeps the original file too.
- Images can be moved, resized (keeping proportions by default), rotated, cropped, set behind ink, and locked so writing on top does not move them.
- Pasted plain text becomes a text box; pasted LaTeX (e.g. `\frac{a}{b}`) can be turned into an equation.
- Files are stored in the uploads folder, de-duplicated by content hash, with a maximum upload size setting.
- Images appear in PDF export, shared pages and backups.
- Done when: I can take a screenshot on Windows, Mac and iPad, paste it into a page, crop it and write on top of it.

### 15. Light and dark mode

- Three choices in settings and a quick toolbar toggle: **System** (default, follows the device), **Light**, **Dark**. Remembered per device.
- Build all UI colours from design tokens (CSS custom properties) with a light and a dark set, so no colour is hard-coded in components. Every text and icon colour must pass WCAG AA contrast in both modes.
- **Pages in dark mode:** paper turns dark (e.g. near-black with dimmed grid lines) and ink is shown adapted for display only: black and very dark ink appears light, other pen colours switch to a dark-mode variant of the same palette colour. The stored colours never change.
- A per-page or per-notebook option keeps the paper light in dark mode (useful for PDF worksheets and photos).
- PDF export and print always use light paper. Shared pages follow the viewer's system setting, with a toggle.
- Presentation mode has its own light/dark choice, because projectors often look better with one or the other.
- Pen palettes (Okabe–Ito based) need a tested dark-mode variant of each colour.
- Logo: the logo files are in \`lemmaboard/assets/logo/\` (SVG and PNG, light and dark, plus favicon.ico; its README.md says which file is for what). Use the SVGs in the app and the PNGs for favicons and PWA icons. In Phase 0, confirm you found them. Use the light version in light mode and the dark version in dark mode, for the toolbar, login screen, favicon and PWA icons. Mark colours: ink #1B2430 / #EEF2F6, accent #0072B2 / #56B4E9 (light / dark). Provide favicon and PWA icons in both.

### 16. Navigation and layout

Users choose how they switch notebooks and how sections and pages are shown. All choices live in settings and are stored per device (a tablet and a desktop often want different layouts), with a "use on all my devices" button.

**Notebook switcher: Rail or Dropdown**

- **Rail:** a slim vertical strip (about 56 px) at the outer edge. Each notebook is a tile with a short label (auto-generated from its name, editable, up to 3 characters) and its colour. The current notebook is outlined. Drag tiles to reorder.
- **Dropdown:** a notebook button with name and colour, in the top bar (layout A) or at the top of the sidebar (layout B). Lists pinned notebooks first, then recent, then all, with a search box.
- On narrow screens (below about 700 px wide) the app uses the dropdown automatically, whatever the setting.

**Showing and hiding notebooks on the rail**

- Every notebook has a "Show on rail" setting, changed by right-click / long-press on its tile, or in a "Manage notebooks" list with a checkbox per notebook.
- Hidden notebooks are never lost: an **"All notebooks" button** at the bottom of the rail opens a list of every notebook (hidden ones included, marked as such), and they also appear in the dropdown, the Ctrl+K switcher and the bookshelf home screen.
- New notebooks are shown on the rail by default (setting).
- Hiding from the rail is separate from archiving. Store `railLabel`, `showOnRail` and rail order per user.

**Sections and pages: Tabs or Tree**

- **Tabs (layout A):** sections as coloured tabs along the top; the current section's pages in a list panel at the side. Extra tabs scroll sideways.
- **Tree (layout B):** a sidebar with every section of the current notebook, each folding open to show its pages.
- Both use the same data; switching is display only.

**Left or right side**

- A setting puts the rail, sidebar and page list on the **left or right**; the whole layout mirrors.
- Default follows the handedness setting from palm rejection: right-handed → left side, left-handed → right side, so the writing hand does not rest on the panels.

**Shared behaviour in every combination**

- One button and a shortcut (default Ctrl+\\) collapse all panels for full-width writing. No edge-swipe to open panels (it clashes with palm rejection on tablets).
- **Ctrl+K quick switcher** searches notebooks, sections and pages together, including hidden notebooks.
- **Bookshelf home screen** (home button) shows all notebooks as covers, for browsing and managing.
- Pages as a list or as thumbnails; section colours from the colour-blind-safe palette; drag and drop to reorder pages and sections or move a page to another section; "New page" at the end of each section using the notebook's default paper.
- Reopening a notebook returns to the last page used in it.
- Pages linked to a Plancil lesson show a small calendar icon.
- Defaults: rail, left side, Tree on desktop, Tabs on tablets.
- Done when: every combination (rail/dropdown × tabs/tree × left/right) works on desktop and tablet, a hidden notebook can still be opened in two taps, and collapsing panels gives the page the full width.

## Backup and restore

Backups must work per notebook or for everything at once, run on a schedule I set in the app, and land in a bind-mounted folder (`/backups` in the container) that my own backup system can pick up.

Backup format:

- One `.zip` file per backup, named like `lemmaboard_<scope>_<YYYY-MM-DD_HHMM>.zip` (e.g. `lemmaboard_all_2026-11-26_0200.zip` or `lemmaboard_nb-algebra-y9_2026-11-26_0200.zip`).
- Inside: `manifest.json` (app version, `schemaVersion`, scope, created time, checksums), notebooks/sections/pages as JSON, page history (optional, a checkbox), and uploaded files (PDFs, images).
- Independent of PostgreSQL, so a backup can be restored into a fresh install or a newer version. Older formats are migrated on import.
- Write to a temporary file first, then rename, so a half-written backup never looks complete.

Scheduling (in the app's settings UI):

- Create one or more backup jobs: scope (all notebooks, or chosen notebooks), frequency (hourly, daily, weekly, or a custom cron expression for advanced users), time of day, timezone, include history yes/no.
- **Retention:** keep the last N backups per job (default 14) and delete older ones.
- "Run now" button for every job, and a manual one-off backup from any notebook's menu.
- Backup log showing time, scope, size, duration and success/failure with the error message.
- Show a clear warning in the UI if `/backups` is missing or not writable, or if the last scheduled backup failed.

Restore:

- Restore from a file in `/backups` (pick from a list) or by uploading a `.zip`.
- Preview first: list what the backup contains before anything changes.
- Choose per notebook: **restore as a copy** (safe default, e.g. "Algebra Y9 (restored 2026-11-26)") or **replace existing** (requires typing the notebook name to confirm).
- A full restore of everything requires an explicit confirmation and makes an automatic backup of the current state first.
- Done when: tests prove that backing up, wiping the database and restoring gives identical notebooks, pages, links, tags and files.

## Plancil integration

My teacher planner, Plancil (Python, some JavaScript/HTML/CSS, also in Docker, code on GitHub, at ../plancil), will link lessons to Lemmaboard pages. Do not change the planner in this project; build Lemmaboard's side and write `docs/planner-integration.md` explaining exactly what the planner needs to add.

- A versioned REST API under `/api/v1/integration/`, secured with an API key I generate in Lemmaboard's settings (stored hashed, revocable).
- Endpoints (adjust in Phase 0 if needed): list notebooks/sections/pages; create a page (optionally from a template) linked to an external lesson ID; get pages linked to a lesson ID; get a page's thumbnail image; create or get a share link for a page.
- Deep links: `https://<lemmaboard>/page/<id>` opens the page directly, so the planner can show an "Open notes" button.
- When both apps run together they talk over the shared Docker network using the service name; document both the internal and the public URL settings.
- Keep the integration loosely coupled: either app must work fully if the other is not running.
- Later (not now): single sign-on between the two apps.

## Future work and non-goals

Do not build these now, but design so they can be added without rewrites:

- **Native apps:** make the web app an installable PWA first; later wrap with Capacitor (iPad, Android) and Tauri (desktop). On iPad, a wrapped app still uses Safari's engine, so a native PencilKit layer may come later. Keep the ink engine separate for this reason.
- **Open source licence:** Lemmaboard will be free and open source. I am leaning towards AGPL-3.0 so nobody can host a closed fork; confirm the choice with me in Phase 0. Every dependency must be compatible with it.
- **Paid hosting by me:** I may host Lemmaboard for schools. Design the data model so several schools (organisations) and their users can be kept strictly separate later (multi-tenant), without building that now.
- **No GeoGebra or Graspable Math:** both are dropped because their licences do not fit free software with paid hosting. Do not add them or other proprietary embeds.
- **Handwriting recognition** (handwriting to LaTeX, handwriting search): likely a paid service; keep a pluggable interface and make it optional.
- **Real-time collaboration** and student accounts.
- **Data protection:** I am in Germany (GDPR). Notes may contain student information, and hosting for schools makes me their data processor. Keep data self-hosted, add no third-party tracking or CDNs, keep sharing off by default, and make data export and deletion per school easy.

Non-goals for now: mobile phone layout (tablet and desktop first), AI features, payment or licensing systems.

Flag any dependency or feature that would cause a licence problem for free open-source use or for paid hosting.

## Build phases and first task

Build in this order. Each phase ends with a working Docker build I test on my devices before we continue.

0. **Plan (no code):** read this spec, ask me your questions, propose the folder structure, final library list with licences, data model, API outline and any changes to these phases. Wait for my approval.
1. **Skeleton:** repo layout, Docker Compose (standalone + includable), PostgreSQL, migrations, login, health checks, LICENSE file, README, `.env.example`.
2. **Organisation:** notebooks, sections, pages, navigation and layout options (feature 16), Ctrl+K switcher, drag-and-drop, tags, search on titles.
3. **Ink engine:** pen/mouse/touch handling, palm rejection, smooth pressure ink, eraser, lasso, undo/redo, zoom/pan, autosave, offline-first saving, paper templates.
4. **Equation editor and text:** click-anywhere text, Alt+= maths, configurable shortcuts, LaTeX storage.
5. **Shapes and instruments:** shape recognition, editable shapes, ruler, protractor, compass, axes tool, snap-to-grid, colour-blind-safe palettes.
6. **History and backups:** page history with restore, backup/restore, scheduled backup jobs with retention.
7. **Links and sharing:** `[[links]]`, backlinks, public share links, presentation mode with step reveal.
8. **PDF, images and stamps:** PDF import/annotate/export, image and screenshot paste, stamp library.
9. **Planner integration and PWA:** integration API, API keys, deep links, integration doc, installable PWA.

**Your first task:** do Phase 0 only. Do not write application code yet.
