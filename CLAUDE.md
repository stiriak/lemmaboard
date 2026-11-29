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

Last updated: 2026-11-29 (late night).

### Where we left off

2026-11-29 (late night): **Phase 3c step 2 (palm rejection + Menu → Writing) is done**, after the owner's iPad
test 1 (stylus = pen, fingertip 63 × 63 px, palm never reported because iPadOS filters it, iOS "Insert / Search"
long-press menu seen). Owner's iPad test 2: the 120 ms wait felt slow, 1.5 s writing-hand zone too long. Changed
the same evening (owner's choices): touches act at once and are **taken back** if the pen follows within 120 ms;
writing-hand time 0.5 s, adjustable. Waiting for the owner's **test 2b** (`docs/phase-3c-testing.md`). Remind the
owner to `git push` and rebuild Docker if they have not.

- **Phase 3a is finished** (owner's OK 2026-11-29). Plan, answers and all fixes from the owner's iPad tests:
  `docs/phase-3a-plan.md`; how the engine works: `docs/ink-engine.md`.
- **Phase 3b (tools) is finished** (owner's test 2026-11-29). Plan approved 2026-11-29: `docs/phase-3b-plan.md` (answers and a "Progress"
  list at the end). Owner's answers: split 3b/3c yes; lasso selects strokes with _most of their length_ inside the
  loop; own colours (`custom:#rrggbb`) yes, with an automatic shade on paper where too faint; pencil yes; laser red,
  fades after ~1 s.
  - **Step 1, erasers: done** (`42734e3`). Stroke and partial eraser, 3 screen-fixed sizes, the pen's eraser end,
    undo/redo kept by the engine (`packages/ink-engine/src/history.ts`), page change `replace`.
  - **Step 2, pencil, highlighter, laser: done** (`8a553e9`). Five tools; each drawing tool has its own colour and
    width (per device for now, `inkDeviceStore.ts`); highlighter behind the ink; "Highlighter only" eraser switch.
  - After step 2, from the owner's test: home screen with pages left / notebooks right (`3410032`); iPad landscape
    page scrolling fixed with `#root { height: 100dvh }` and a non-scrolling document (`465cb42`); sort keys now
    validated with the ordering library (`7ce4185`).
  - **Step 3, the lasso: done** (see the plan's "Progress"). Engine: `tools/lasso.ts` (`LassoTool`: loop,
    move, resize; `replaceStep`/`recolourStep`/`deleteStep`/`addStep`), `geometry/lasso.ts`; engine methods
    `deleteSelection`, `recolourSelection`, `duplicateSelection`, `paste`, `clearSelection`, `selectedElements`,
    option `onSelectionChange`. Web: `LassoActions.tsx` (Recolour popover, Copy, Duplicate, Paste, Delete; always
    shown so the toolbar keeps its height on the iPad), `useLassoKeys.ts`, `inkClipboard.ts`. Page saver fix:
    `sent` + `shownChanges` (saved strokes no longer vanish for a moment after a save).
  - **Step 4, finger taps: done.** `input/finger-taps.ts` (`FingerTaps`; 2 fingers = undo, 3 = redo; within
    350 ms, 10 px slop, no pen); the router emits `{ kind: 'undo' | 'redo' }`, the engine calls `undo()`/`redo()`.
  - **Step 5, organising the pens: done.** Own colours `custom:#rrggbb` (`schema/ink-colour.ts`, Zod
    `templateLiteral`), shown readable at 3:1 (`ink-engine/render/contrast.ts`, OKLCH). User setting `tools`
    (`schema/pen.ts`: colour slots 1–12, 3 width slots, in use, eraser; `readToolsSettings` per part;
    `toolsFromLegacy`), `PUT /api/v1/settings/tools` (drops the old `pen`). Web: `toolSettings.ts` (`useTools`,
    `saveTools`: debounced PUT, unsent tools in a zustand store so React sees them at once; one-time takeover in
    the browser), `ColourSlots.tsx` (dnd-kit, popover, "More colours" beyond 8 in the toolbar),
    `ColourChoices.tsx`, `WidthSlots.tsx`, `PensDialog.tsx` (Menu → Pens). `inkDeviceStore.ts` keeps only tool,
    finger drawing and the Scribble tip. Differences from the plan: in the plan's "Progress".
- Small open point: on dark paper the highlighter looks muted (opacity 0.45 in `features/ink/appearance.ts`); the
  owner was told to say if it should be brighter. No answer yet; do not change it unasked.
- **Phase 3c (tablet and offline) is in progress.** Plan approved 2026-11-29: `docs/phase-3c-plan.md` (answers,
  steps and a "Progress" list at the end). Own small service worker (not vite-plugin-pwa); Dexie and fake-indexeddb
  (tests) approved; web app manifest now; offline: writing, browsing and new pages; pages opened are kept on the
  device. Steps: 1 debug overlay (done) → owner's iPad test 1 (done) → 2 palm rejection + Settings → Writing (done)
  → iPad test 2 (done, changes made) → **test 2b** → 3 device database/outbox → 4 service worker + manifest → 5 sync, new pages offline, testing doc.
  - Palm rejection: `input/palm-rejection.ts` (rules: palm-sized → pen is down → writing hand → in pen-first
    mode a touch is on probation and taken back if the pen follows), `input/gestures.ts` (deliberate movement), `input/input-pipeline.ts` (palm rejection → router →
    contact log, remember/restore the view). Web: `usePalmRejection.ts`, settings in `inkDeviceStore.ts` (penFirst
    auto/on/off, penSeen, takeBackMs, palmSizePx, writingHandZone, handZoneMs), `WritingSettingsDialog.tsx`, `shared/Choice.tsx`.
    How it works: `docs/ink-engine.md` → "Palm rejection".

### How the ink code fits together

- Input: `dom-input.ts` → `input-pipeline.ts` (palm rejection, router, contact log) → engine `handle(actions)`.
  The engine has `setFingerDraws`, `setPalmRejection`, `setDebugOverlay` and option `onPenUsed`.
- `InkEngine` (`packages/ink-engine/src/engine.ts`): the app sets `setTool` ('pen' | 'pencil' | 'highlighter' |
  'eraser' | 'lasso' | 'laser'), `setPen`, `setEraser`. Every edit is an `EditStep`
  (`{ changes, undo }` page changes) recorded in `History` and handed to the app via `onChanges`; the app sends them
  through `pageSaver` (`features/ink/pageInk.ts`). `undo()`/`redo()` on the engine; the web app only shows buttons
  (`PageWriting.tsx` gets the engine via `PageCanvas`'s `onEngine`). Touch input decisions: `input/input-router.ts`
  (finger taps: `input/finger-taps.ts`).
- Tools live in `packages/ink-engine/src/tools/` (`eraser.ts` shows how a gesture builds one undo step by diffing
  before/after; `laser.ts`), geometry in `geometry/` (`hit.ts`, `split.ts`). Rendering: `render/renderer.ts`
  (3 canvas layers; highlighters sorted first; `drawLive`, `drawEraser`, `drawLaser`, `drawSelection`), `render/pencil.ts`.
- Toolbar: `features/ink/PenToolbar.tsx` (tools + per-tool options), `EraserOptions.tsx`, `LassoActions.tsx`. On
  the iPad (landscape, panels open) the toolbar is two rows for every tool: keep it so (check its height at iPad
  size when adding buttons), or the page jumps when switching tools.
- Schema: tool settings in `packages/schema/src/pen.ts`, ink colours in `ink-colour.ts`; `replace` in
  `page-changes.ts`.
- Browser test helpers for ink: `tests/e2e/ink-helpers.ts` (used by `ink.spec.ts` and `lasso.spec.ts`). Tool
  settings are saved **per user** and all tests of a browser share one user: tests that change the pens belong in
  `ink.spec.ts` (its tests run one after another; `resetTools` in `beforeEach`). Other files must not depend on
  which colours exist. `page.request` calls before the first `page.goto` need an `origin` header (see
  `resetTools`), or the server refuses them.

### Things to know about the owner's setup and tests

- The owner's iPad stylus is **not an Apple Pencil** and sends a constant pressure (0.12): such strokes are drawn
  with an even width (`pressureVaries` in `stroke/smooth.ts`). iPad Safari sends ~1 point per frame; drawing
  smooths with a centripetal Catmull–Rom curve (`stroke/smooth.ts`).
- Settings (Pen, Paper, Layout) are dialogs from the Menu; the theme choice is in the Menu; the page title, star
  and tags sit in the top bar (`app/TopBarSlot.tsx`, a React portal).
- Browser tests: `page.mouse.wheel` does not work in CI's webkit-ipad project (mobile WebKit); dispatch a
  `WheelEvent` instead. The local iPad-size run uses Chromium and does not catch this. Pixel counts can differ a
  little in real WebKit: assert what matters, not exact counts.
- iPad-sized local test run: a Playwright config with the projects of `playwright.config.ts`, the webkit-ipad
  project using `devices['iPad Pro 11 landscape']` with `browserName: 'chromium'`, and `webServer.cwd` set to the
  repo; the setup project needs `testDir` set to the repo's `tests/e2e` (keep the file out of git). (WebKit itself does not run in the sandbox; CI runs it.) Known flaky: `organise.spec.ts` "drag notebooks on
  the rail" when all tests run in parallel (passes alone; CI retries once).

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

When the owner says "let's pick up where we left off", "let's continue" (or similar), it means: **go through the
owner's iPad test 2b of Phase 3c (palm rejection, take back), adjust, then build step 3 (device database and
outbox)**. In order:

1. Read `docs/SPEC.md` (feature 1 and the offline-first rules), this file and `docs/phase-3c-plan.md`, then
   `git log --oneline -15` and `git status`. If commits are not pushed ("ahead of origin"), remind the owner to run
   `git push` in their own terminal. Check CI (see "Earlier phases" for how).
2. Ask for the results of test 2b in `docs/phase-3c-testing.md` (fingers at once again, the jump back when the pen
   follows a sliding hand, the writing-hand time). Fix what they report; note results in the plan's
   "Progress".
3. Build **step 3** as in the plan: Dexie device database (`local/database.ts`), outbox replacing the page saver's
   in-memory list (`local/outbox.ts`), page cache, status texts, logout clears; tests with fake-indexeddb
   (approved; add with `pnpm licences:update`). Then steps 4–5. One commit per step, `pnpm check` and the browser
   tests (desktop and the local iPad-size run) before each commit.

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
