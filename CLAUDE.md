# Lemmaboard: notes for every Claude Code session

## Before doing anything

1. **Read `docs/SPEC.md` in full.** It is the specification for the whole project and the source of truth.
   If anything here or in other docs disagrees with it, the spec wins, unless a decision in
   `docs/phase-0-plan.md` (or a later file in `docs/decisions/`) changed it with the owner's approval.
2. **Follow the "About me and how to work with me" rules in `docs/SPEC.md`.** In short:
   plan before coding and wait for an OK, explain decisions in plain language (name the rejected alternative),
   explain TypeScript ideas the first time they appear, keep code readable and files small,
   small steps that run in Docker, commit per milestone, tests for the tricky parts, keep README and `docs/` current,
   and ask when something is unclear or seems a bad idea.
3. **Check which phase we are on** (see "Current status" below, then `git log` once the repo exists)
   before starting work. Only work on the current phase. If the owner asks for something from a later phase,
   say so and ask before doing it.

## Current status

Last updated: 2026-11-28.

- **Phase:** 3a (ink basics), **approved 2026-11-28** (`docs/phase-3a-plan.md`, answers at its end). Built, waiting for the owner's test.
  - Step 1 done: `packages/schema` has `elements.ts` (stroke element), `pen.ts` (widths, colours, default pen),
    `page-changes.ts` (add/remove changes, `applyPageChanges`); page content stays version 1. Server:
    `POST /api/v1/pages/:id/changes` (`organisation/page-content-routes.ts`, row lock, 5 MB body limit) and
    `PUT /api/v1/settings/pen`.
  - Step 2 done: `packages/ink-engine` (perfect-freehand 1.2.3). Pure, tested parts: `camera.ts`, `paper/`
    (geometry + templates), `stroke/` (points, outline), `input/input-router.ts`. Browser parts (tested from step 3
    on): `input/dom-input.ts`, `render/renderer.ts` (3 canvas layers), `engine.ts` (`InkEngine`). The Dockerfile
    copies its package.json for the install step; the server image does not need it.
  - Step 3 done: `apps/web/src/features/ink/`: `PageCanvas.tsx` (hosts the engine; replaces the old placeholder
    sheet in PageView), `page-saver.ts` (tested: batching, retries, ordering after tree changes) and `pageInk.ts`
    (the app's saver, shown = saved content + unsaved changes), `appearance.ts` (colours from tokens),
    `SaveStatus`, `ZoomControls`, `useWarnUnsaved` (in AppLayout). Tokens `--color-paper*`, `--color-ink-*` (3:1
    on paper, tested). Query client now in `src/api/queryClient.ts`. Browser tests: `tests/e2e/ink.spec.ts`
    (simulated pen/finger via dispatched PointerEvents).
  - Step 4 done: `PageWriting.tsx` (pen state: default from settings, toolbar choice per visit), `PenToolbar.tsx`,
    `useStrokeHistory.ts` (undo/redo of this visit's strokes), `PenSettingsPage.tsx` (/settings/pen, Menu → Pen),
    `ScribbleTip.tsx`, `inkDeviceStore.ts` (Draw with finger, tip seen; per device). Shortcuts gained `shift` and
    `notWhileTyping`. Engine refits a fitted page on resize. Docs: `docs/ink-engine.md`, `docs/phase-3a-testing.md`.
  - **Owner's first test (2026-11-28):** drawing, backgrounds, zoom, undo/redo, colours, dark mode work. Fixed after
    it (one commit each): straight tails on quick strokes (perfect-freehand works in px; `stroke/outline.ts` now
    uses 1/50 mm units, pen without streamline), toolbar pen stays across pages (`inkDeviceStore.pen`), paper
    colours per page + notebook default + Settings → Paper (`newPagePaper`, `paperForNewPage()`, migration 0003,
    tokens `--color-paper-*`, `--color-ink-on-light|dark-*`), resizable panel (`PanelResizer.tsx`,
    `panelWidths.ts`). Section 4 of `docs/phase-3a-testing.md` lists what to retest.
  - Known: `organise.spec.ts` "drag notebooks on the rail" failed once with 62 tests in parallel (passes alone and on
    rerun; CI retries once).
  - **Phase 3a is built; waiting for the owner's test** (`docs/phase-3a-testing.md`). The iPad-sized test config
    (Chromium with iPad size/touch, all e2e) is easy to recreate: copy playwright.config.ts's projects with
    `devices['iPad Pro 11 landscape']` and `browserName: 'chromium'`, set `webServer.cwd` to the repo.
- **Phase 2 is finished** (owner tested it, 2026-11-28). Plan and decisions: `docs/phase-2-plan.md`.
  Earlier: `docs/phase-1-plan.md` and `docs/phase-0-plan.md` (section 1, "Decisions").
- **No release yet:** the owner does not want `v0.1.0` (or any release) until Lemmaboard works as a note-taking app.
  Do not ask about it again before then.
- **Phase 1 is finished.** CI is green; the owner tested the standalone and combined runs (2026-11-27).
- **Owner's setup:** Lemmaboard runs from `~/projects/lemmaboard`, Plancil from `~/docker/plancil` (real `.env`).
  `~/projects/plancil` is Plancil's source copy with another DB password. Both Plancil folders are the same Docker
  project "plancil": never tell the owner to run `docker compose` in `~/projects/plancil`. The combined stack lives
  in `~/projects/compose.yaml` and includes `../docker/plancil/docker-compose.yml` + `plancil-combined.yaml`.
- **What Phase 2 built** (for orientation):
  - Commit 1: `packages/schema` gained `sort-keys.ts` (fractional-indexing; compare by char code), `palette.ts`
    (Okabe–Ito names), `paper.ts` (templates, sizes in mm, presets), `page-content.ts` (v1, `migratePageContent`),
    `rail-label.ts`. Tables notebooks, sections, pages, tags, page_tags, notebook_user_prefs, page_user_prefs
    (migration `0002_notebooks-sections-pages`, `sort_key` is `COLLATE "C"`). Palette tokens in `tokens.css`
    with contrast tests.
  - Supply chain (own commits): pnpm 7-day minimum release age + trust policy, lockfile rebuilt, Docker images and
    GitHub Actions pinned (`docs/updating-dependencies.md`).
  - Commit 2: API in `apps/server/src/organisation/` (tree, notebooks, sections, pages, tags, trash, settings), shapes
    in `packages/schema/src/organisation.ts` and `layout.ts`. Tests use `apiAs()` / `otherOrganisationSession()` from
    `src/testing/organisation-helpers.ts`; `isolation.test.ts` checks organisations are kept apart.
  - Commit 3: web screens. `features/tree/` (useTree, optimistic `actions.ts`), `features/bookshelf/`,
    `features/workspace/` (/page/:id with Sidebar, SectionTree, PageView), `features/notebooks/` (menu, new
    notebook), `features/paper/PaperPicker`, `features/trash/`, `app/UserMenu.tsx`. Shared: Dialog, Menu (Radix),
    ColourPicker, Toast, ConfirmDialog, NameColourDialog, `palette.ts` (`--swatch` variables). Screens use
    `shared/Screen.module.css` for spacing. Browser tests: `tests/e2e/notebooks.spec.ts`.
  - Rename in place (owner's request): `shared/InlineEdit.tsx`, "Colour" submenu in `shared/Menu.tsx`.
  - Commit 4: layout. `features/layout/` (Zustand store, rules in `layout-logic.ts`, Settings → Layout page,
    shared layout sync), `features/navigation/` (NotebookRail, AllNotebooksDialog, NotebookDropdown,
    NotebookHeading), `features/workspace/WorkspaceFrame.tsx` (arranges panels; Ctrl+\ via `shared/shortcuts.ts`),
    SectionTabs + PageListPanel (tabs layout), `useSectionMenu.tsx`. Browser tests: `tests/e2e/layout.spec.ts`;
    all e2e tests reuse the login from `tests/e2e/login.setup.ts`.
  - Commit 5: Ctrl+K (`features/switcher/`, own search in `search.ts`), drag and drop (dnd-kit; `shared/dnd.ts`,
    `features/tree/moves.ts`, `features/workspace/useTreeDrag.ts` with `treeCollisions`), tags
    (`features/tags/`, `features/tree/tag-actions.ts`), favourites/recent (`features/bookshelf/PageShortcuts.tsx`),
    "Move to…" for pages. Browser tests: `tests/e2e/organise.spec.ts`. Owner checklist: `docs/phase-2-testing.md`.
  - After the first CI run: each test browser has its own school (`E2E_SCHOOLS=1`, `tests/e2e/helpers.ts`);
    tree changes are sent in order (`scope` in `useTreeMutation.ts`) and applied on screen synchronously.
- CI is green for Phase 2 (`f5d567d`, 2026-11-27), including the iPad-sized WebKit tests. CI results can be read
  without login: `curl https://api.github.com/repos/stiriak/lemmaboard/actions/runs` (allow `api.github.com`), then
  the e2e job's check-run `/annotations`.
  - After the owner's iPad test: dragged items float above everything (`shared/DragPreview.tsx`, dnd-kit
    DragOverlay in a portal); dropping outside a list changes nothing; feedback where a page lands
    (`shared/justMoved.ts`, `shared/Highlight.module.css`: drop target highlighted while dragging, moved item lights
    up 1.6 s after a drop). Last commit of the session: `44b1bb4`.
- **Owner's test of Phase 2 (2026-11-27):** CI green; the owner worked through the app on the computer and the iPad
  (Apple Pencil): "everything's working so far". Two requests came out of it and are done (floating drag copy,
  feedback where a page lands).

## How to continue (next session)

When the owner says "let's continue" (or similar), do this, in order:

1. Read `docs/SPEC.md`, this file and `docs/phase-3a-plan.md`, then `git log --oneline -15` and `git status`.
   If commits are not pushed yet ("ahead of origin"), remind the owner to run `git push` in their own terminal.
2. Ask how the Phase 3a test went (`docs/phase-3a-testing.md`, especially writing on the iPad, a full page, dark
   mode). Fix what they report first (small commits, tests, note it in `docs/phase-3a-plan.md`).
   With the owner's OK on 3a: mark it finished here and write `docs/phase-3b-plan.md` (palm rejection with all
   rules + debug overlay, erasers, highlighter, lasso, full undo/redo incl. two-/three-finger taps, offline-first
   saving with Dexie and a service worker; see `docs/phase-0-plan.md` section 6). Wait for approval.

Update this section after every commit, so the next session can continue from here.

## Code notes

- Server code is plain `.ts` run by Node 26 directly: imports need the `.ts` extension, and no `enum`/`namespace`.
- `apps/server/src/app.ts` builds the app without listening; tests use `app.inject(...)` and
  `createMigratedTestDatabase()` from `src/testing/pglite-database.ts`.
- ``db.execute(sql`...`)`` returns `unknown` with our shared `Db` type; see the `rows()` helper in
  `src/db/migrations.test.ts`. Prefer Drizzle's query builder over raw SQL.
- Use `describeDatabaseError()` when showing database errors (Drizzle hides the real cause).
- Web app: imports use `.ts`/`.tsx` extensions too; colours only as `var(--color-...)` from `tokens.css`;
  API calls through `api<T>()` in `src/api/client.ts`. With `pnpm dev` (Vite on 5173, proxies `/api` to 8100)
  the server needs `PUBLIC_BASE_URL=http://localhost:5173`.

## Rules that are easy to forget

- Only add dependencies that were approved in a phase plan. Permissive licences only (see the plan's licence list);
  **never tldraw, GeoGebra, Graspable Math** or any proprietary embed. Record every dependency in `docs/licences.md`.
- `packages/ink-engine` contains **no React**.
- All drawing data is versioned vector JSON with `schemaVersion` and migration functions in `packages/schema`.
- Offline-first: edits save locally first, then sync.
- No third-party tracking, CDNs or externally loaded fonts (GDPR).
- `../plancil` is a separate project: you may read it to understand it, **never change it**,
  and Lemmaboard must never import or mount anything from it. The two talk only over HTTP.
- Never commit `.env` or real secrets.

## Commands

- `pnpm check` runs everything CI runs: lint, format check, type check, tests, licence check. Run it before every commit.
- `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format`.
- After adding or removing a dependency: `pnpm licences:update` and commit `docs/licences.md`.
- Supply chain: pnpm refuses versions younger than 7 days and trust downgrades (`pnpm-workspace.yaml`). Never add
  entries to `minimumReleaseAgeExclude` or loosen these settings without the owner's OK. Docker base images are
  pinned by digest, GitHub Actions by commit. See `docs/updating-dependencies.md`.
  (Not `pnpm licences`: that is a built-in pnpm command.)

## Working inside the Claude Code sandbox

The owner runs Claude Code with a sandbox that cannot write to the home folder, cannot use Docker and
cannot push to GitHub. What works:

- Node 26 and pnpm are in `~/.local/share/fnm/node-versions/v26.13.1/installation/bin` (not on PATH; add it).
- pnpm needs writable state folders: set `XDG_DATA_HOME`, `XDG_CACHE_HOME`, `XDG_STATE_HOME`,
  `XDG_CONFIG_HOME` and `XDG_RUNTIME_DIR` to folders under `$TMPDIR`.
- The npm registry (`registry.npmjs.org`) must be allowed for installs, and it can be slow (minutes).
- Playwright browsers: set `PLAYWRIGHT_BROWSERS_PATH` to a folder under `$TMPDIR`; downloading needs
  `cdn.playwright.dev` and `storage.googleapis.com` and is slow. Only Chromium runs here (WebKit needs Ubuntu
  libraries): `pnpm test:e2e --project chromium`.
- The sandbox puts `/dev/null` placeholders named `.bashrc`, `.gitconfig`, `.idea`, ... in the repo root.
  They are not real files: never `git add -A`; add paths explicitly.
- Docker commands and `git push` are done by the owner in their own terminal. Tell them when to run them.
