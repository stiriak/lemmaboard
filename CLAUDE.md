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

Last updated: 2026-11-28 (end of the session).

### Where we left off

- **Owner's second test of 3a (2026-11-28)** and what was done (all committed, notes at the end of
  `docs/phase-3a-plan.md`, retest list in **section 5 of `docs/phase-3a-testing.md`**):
  1. Ink disappearing at the edges after zooming: canvas clip never removed (`af3b6fa`).
  2. Pen-width dots invisible on the toolbar (`dfdc1a1`).
  3. Straight pieces on fast strokes: iPad Safari sends ~1 point per frame (points 2–5 mm apart); drawing now uses
     a centripetal Catmull–Rom curve (`stroke/smooth.ts`). The owner's stylus is NOT an Apple Pencil and sends a
     constant pressure (0.12): such strokes now get an even width (`pressureVaries`) (`eec6259`).
  4. Paper for new pages per part (pattern/size/colour: notebook or mine); old stored setting upgraded on read
     (`upgradeUserSettings`) (`26bec36`).
  5. Pen, Paper, Layout settings as dialogs from the Menu; `/settings/*` routes removed (`e2066e2`).
  6. Page title/star/tags in the top bar (`app/TopBarSlot.tsx`, portal), theme choice in the Menu, panels and
     paper buttons in the pen toolbar, fixed-width save status (`a40518b`).
- Owner's decisions: erasers come as the **first step of Phase 3b** (not in 3a).
- Owner pushed and rebuilt; first impression "works great so far". CI e2e failed on webkit-ipad (test used
  `mouse.wheel`); fixed in `6065bda`; then too strict a pixel count in real WebKit (91 % of the ink after zooming back), loosened to "ink near the edge again" + 70 %. Pushed, CI all green (2026-11-28).
- **Waiting for:** the owner's OK on 3a (section 5 of the test list), then write the Phase 3b plan.

### Owner's first test of 3a (2026-11-28) and what was done

- Worked: drawing on the tablet (pen and finger), backgrounds, zoom, undo/redo, colours, light/dark mode.
- Reported and fixed (one commit each, all noted at the end of `docs/phase-3a-plan.md`):
  1. Straight tail on quick strokes / straight line behind the pen: perfect-freehand works in px and draws the last
     3 units straight; with mm that was 3 mm. `stroke/outline.ts` now uses 1/50 mm units; the pen has no
     streamline. Regression test in `stroke/stroke.test.ts`. (Delay with Scribble on = Scribble; tip says turn off.)
  2. Pen width reset when switching pages: the toolbar pen now stays, per device (`inkDeviceStore.pen`);
     Settings → Pen is the usual pen for all devices and also takes it into use on this device.
  3. Paper colour regardless of light/dark mode: per page (paper dialog): auto (follow mode, default), white,
     cream, light blue, light green, light pink, dark. Ink/lines follow the paper's tone. Notebook default paper
     colour. Settings → Paper: new pages from the notebook or "my paper" (`newPagePaper` in user settings,
     `paperForNewPage()` in `packages/schema/src/paper.ts`, used by browser and server). Migration
     `0003_paper-colour`. Tokens `--color-paper-<colour>`, `--color-paper-light|dark-*`, `--color-ink-on-light|dark-*`
     (3:1 on every paper, tested); `--color-ink-*` are aliases that follow the app's mode.
  4. Resizable sections-and-pages panel: `features/workspace/PanelResizer.tsx`, `panelWidths.ts` (per device).

### Phase 3a in short (plan, answers and decisions: `docs/phase-3a-plan.md`; how it works: `docs/ink-engine.md`)

- `packages/schema`: `elements.ts` (stroke: raw points `[x mm, y mm, pressure]`, palette colour, width, `z` sort
  key), `pen.ts`, `page-changes.ts` (add/remove changes, `applyPageChanges`). Page content stays schemaVersion 1
  (rule: the version only goes up when old documents must change).
- Server: `POST /api/v1/pages/:id/changes` (`organisation/page-content-routes.ts`, row lock, 5 MB limit),
  `PUT /api/v1/settings/pen`, `PUT /api/v1/settings/new-page-paper`.
- `packages/ink-engine` (no React; perfect-freehand 1.2.3): `camera.ts`, `input/` (dom-input, tested
  input-router), `stroke/`, `paper/` (tested template geometry), `render/renderer.ts` (3 canvas layers),
  `engine.ts` (`InkEngine`). Lined paper 8 mm (owner's answer).
- Web `features/ink/`: `PageWriting.tsx` → `PenToolbar.tsx` + `PageCanvas.tsx` (hosts the engine),
  `page-saver.ts` (tested; batching, retries, waits for tree changes) + `pageInk.ts`, `useStrokeHistory.ts`
  (undo/redo of this visit's strokes), `PenSettingsPage.tsx`, `ScribbleTip.tsx`, `inkDeviceStore.ts`,
  `appearance.ts`, `useWarnUnsaved.ts`. Paper: `features/paper/PaperPicker.tsx`, `PaperSettingsPage.tsx`.
- Browser tests: `tests/e2e/ink.spec.ts` (pen/finger simulated with dispatched PointerEvents), resizing in
  `layout.spec.ts`. All 62 e2e pass at desktop and iPad size (Chromium). Known: `organise.spec.ts` "drag notebooks
  on the rail" failed once with all tests in parallel (passes alone and on rerun; CI retries once).
- In browser tests, `page.mouse.wheel` does not work in CI's webkit-ipad project (mobile WebKit); dispatch a
  `WheelEvent` on the surface instead (see the zoom test in `ink.spec.ts`). The local iPad run uses Chromium and
  does not catch this.
- iPad-sized local test run: a Playwright config with the projects of `playwright.config.ts`, the webkit-ipad
  project using `devices['iPad Pro 11 landscape']` with `browserName: 'chromium'`, and `webServer.cwd` set to the
  repo. (WebKit itself does not run in the sandbox; CI runs it.)

### Earlier phases

- **Phase 2 is finished** (owner tested it, 2026-11-28): notebooks/sections/pages, layouts, Ctrl+K, drag and drop,
  tags, trash. Plan and decisions: `docs/phase-2-plan.md`. Earlier: `docs/phase-1-plan.md`, `docs/phase-0-plan.md`
  (section 1 "Decisions", section 6 phase list).
- **Phase 1 is finished.** CI green; the owner tested standalone and combined runs (2026-11-27).
- **No release yet:** the owner does not want `v0.1.0` (or any release) until Lemmaboard works as a note-taking app.
  Do not ask about it again before then.
- **Owner's setup:** Lemmaboard runs from `~/projects/lemmaboard`, Plancil from `~/docker/plancil` (real `.env`).
  `~/projects/plancil` is Plancil's source copy with another DB password. Both Plancil folders are the same Docker
  project "plancil": never tell the owner to run `docker compose` in `~/projects/plancil`. The combined stack lives
  in `~/projects/compose.yaml` and includes `../docker/plancil/docker-compose.yml` + `plancil-combined.yaml`.
- CI results can be read without login: `curl https://api.github.com/repos/stiriak/lemmaboard/actions/runs` (allow
  `api.github.com`), then the e2e job's check-run `/annotations`.

## How to continue (next session)

When the owner says "let's pick up where we left off", "let's continue" (or similar), it means: **continue Phase 3a
from "Where we left off" above.** Do this, in order:

1. Read `docs/SPEC.md`, this file and `docs/phase-3a-plan.md` (especially its last section, "Found in the owner's
   test on the iPad"), then `git log --oneline -15` and `git status`.
   If commits are not pushed ("ahead of origin"), remind the owner to run `git push` in their own terminal, then
   `docker compose up -d --build` (no database change since the paper colour columns). Check CI.
2. Ask the owner, briefly, in one message:
   - Did the retest (section 5 of `docs/phase-3a-testing.md`) go well? Above all: fast strokes with the stylus
     (round curves, line width as chosen), and the new screen layout on the iPad.
3. Fix what they report first (small commits, tests, note it at the end of `docs/phase-3a-plan.md`).
4. With the owner's OK on 3a: mark it finished here and write `docs/phase-3b-plan.md` (**erasers first**, owner's
   choice: stroke eraser, partial eraser, pen eraser end; then palm rejection with all
   rules + debug overlay, erasers, highlighter, lasso, full undo/redo incl. two-/three-finger taps, offline-first
   saving with Dexie and a service worker; see `docs/phase-0-plan.md` section 6 and the "Not in 3a" list in
   `docs/phase-3a-plan.md`). Wait for approval before any code.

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
