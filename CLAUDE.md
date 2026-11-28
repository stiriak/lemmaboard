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

Last updated: 2026-11-29.

### Where we left off

- **Phase 3a is finished** (owner's OK 2026-11-29, CI green). Plan, answers and all fixes from the owner's two
  iPad tests: `docs/phase-3a-plan.md`; how the engine works: `docs/ink-engine.md`.
- **Phase 3b plan approved 2026-11-29** (`docs/phase-3b-plan.md`, all recommendations accepted). **Steps 1 (erasers)
  and 2 (pencil, highlighter, laser) are done** (see "Progress" at the end of the plan); next is step 3 (lasso).
  Home screen now two columns (pages left, notebooks right). **Open bug:** on the iPad, scrolling the home screen up
  slides back down to "Notebooks"; asked the owner for details (finger on a cover? order changed? portrait or
  landscape? Safari or home-screen app?). Suspect: a touch drag on a cover (0.3 s hold) starting by accident. Split into 3b (tools: erasers first, pencil, highlighter, laser pointer (owner's wish), lasso, full
  undo/redo with finger taps, GoodNotes-like pen organisation: colour/width slots edited in place, number of
  colours, own colours) and 3c (palm rejection + debug overlay, offline-first with Dexie, service worker, sync).
  Answers: split yes; lasso = mostly inside; own colours yes; pencil yes; laser red, fades after ~1 s.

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
  repo. (WebKit itself does not run in the sandbox; CI runs it.) Known flaky: `organise.spec.ts` "drag notebooks on
  the rail" when all tests run in parallel (passes alone; CI retries once).

### Earlier phases

- **Phase 3a is finished** (2026-11-29), see above.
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

When the owner says "let's pick up where we left off", "let's continue" (or similar), it means: **continue Phase 3b
from "Where we left off" above.** Do this, in order:

1. Read `docs/SPEC.md`, this file and `docs/phase-3b-plan.md`, then `git log --oneline -15` and `git status`.
   If commits are not pushed ("ahead of origin"), remind the owner to run `git push` in their own terminal. Check CI.
2. If the plan has no answers yet: ask the owner the plan's questions (briefly, in one message) and wait for the
   approval. Write the answers into the plan ("Answers" section), update the plan's status, commit.
3. Then build step by step as in the plan (erasers first), one commit per step, `pnpm check` and the browser tests
   (desktop and iPad size) before each commit. Only libraries approved in the plan.
4. At the end: `docs/phase-3b-testing.md` for the owner's test on the iPad.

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
