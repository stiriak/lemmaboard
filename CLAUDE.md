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

Last updated: 2026-11-26.

- **Phase:** 1 (skeleton), approved. Plan and every decision made while building: `docs/phase-1-plan.md`
  (section "Decisions in this phase"). Earlier decisions: `docs/phase-0-plan.md` section 1.
- **Done:**
  - Commit 1: monorepo and tooling (pnpm workspace, TypeScript 6, ESLint, Prettier, Vitest, licence check,
    `packages/schema` with `newId()`, logo in `assets/logo/`).
  - Commit 2: `apps/server` with settings (`config.ts`), PostgreSQL via Drizzle, first migration
    (`organisations`), default organisation on start, `GET /api/health`, tests on PGlite.
  - The owner approved MPL-2.0 for development tools only, and BlueOak-1.0.0 for all code (`scripts/licences/policy.ts`).
  - Commit 3: login and sessions. Tables `users` and `sessions` (migration `0001_users-and-sessions`),
    `src/auth/` (passwords, sessions, `requireLogin` + `loggedIn()`, first admin, routes), `src/security.ts`
    (helmet CSP, Origin check, rate limit), shapes in `packages/schema/src/auth.ts`. Tests use
    `createTestApp()` from `src/testing/test-app.ts` (sends the right `Origin` header for you).
  - Commit 4: web app (`apps/web`, React 19 + Vite + React Router 8 + TanStack Query, CSS Modules). Colour tokens
    in `src/theme/tokens.css` only (contrast test), System/Light/Dark switch, logo copied from `assets/logo` by
    `scripts/copy-logo.ts`, login/home/change-password screens. Server serves `apps/web/dist` (`src/static.ts`).
    Playwright test in `tests/e2e/` (`pnpm test:e2e`, uses `src/testing/memory-server.ts` on PGlite).
  - Commit 5: `Dockerfile`, `compose.yaml` (+ `compose.build.yaml` to build from source), `docker/dbdump.sh`,
    `.env.example`, `docs/combined-compose.example.yaml`, CI (`check`, `e2e`, `docker` jobs) and release
    workflows, README, `docs/architecture.md`, `docs/reverse-proxy.md`. `pnpm dev` runs without Docker.
- **Next: the owner tests Phase 1 in Docker** with the checklist `docs/phase-1-testing.md` (standalone, on a
  tablet, combined with Plancil, CI on GitHub) and brings the results. Fix what they find. Pushed to GitHub on
  2026-11-27: CI green (`check`, `e2e` incl. WebKit, `docker`). Plancil's real `docker-compose.yml` was read (the owner pasted it): the combined
  example now includes it with `docs/plancil-combined.example.yaml`, which keeps Plancil's volume name `plancil_db-data`.
  The owner runs Plancil from `~/docker/plancil` (real `.env`) and Lemmaboard from `~/projects/lemmaboard`;
  `~/projects/plancil` is Plancil's source copy with another DB password. Both Plancil folders are the same Docker
  project "plancil": never tell the owner to run `docker compose` in `~/projects/plancil`.
  2026-11-27: the combined run with Plancil works (step 6 of the checklist, no issues).
  Still to confirm: steps 1–5 (standalone, browser, restart, tablet) and the release workflow (step 7).
- After the owner's OK: Phase 2 starts with a plan (`docs/phase-2-plan.md`), waiting for approval.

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
