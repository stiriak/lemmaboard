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

Last updated: 2026-11-27.

- **Phase:** 2 (organisation), built, waiting for the owner's test. Plan, answers and decisions: `docs/phase-2-plan.md`.
  Earlier: `docs/phase-1-plan.md` and `docs/phase-0-plan.md` (section 1, "Decisions").
- **Phase 1 is finished.** CI is green; the owner tested the standalone and combined runs (2026-11-27). Not done yet:
  the first release (`v0.1.0`, step 7 of `docs/phase-1-testing.md`), optional.
- **Owner's setup:** Lemmaboard runs from `~/projects/lemmaboard`, Plancil from `~/docker/plancil` (real `.env`).
  `~/projects/plancil` is Plancil's source copy with another DB password. Both Plancil folders are the same Docker
  project "plancil": never tell the owner to run `docker compose` in `~/projects/plancil`. The combined stack lives
  in `~/projects/compose.yaml` and includes `../docker/plancil/docker-compose.yml` + `plancil-combined.yaml`.
- **Phase 2 done so far:**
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
- **Next: the owner tests Phase 2** with `docs/phase-2-testing.md` (computer and tablet). Fix what they find.
- After the owner's OK on Phase 2: Phase 3a starts with a plan (`docs/phase-3a-plan.md`), waiting for approval.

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
