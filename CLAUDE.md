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
  - The owner approved BlueOak-1.0.0 and MPL-2.0 for development tools only (`scripts/licences/policy.ts`).
- **Next: commit 3, login and sessions** (see the plan's "Decisions in this phase"):
  - New tables `users` (with `organisation_id`) and `sessions` (token stored as SHA-256 hash), new migration via
    `pnpm --filter @lemmaboard/server db:generate --name users-and-sessions`; read the SQL before committing.
  - Libraries to add: `@node-rs/argon2`, `@fastify/cookie`, `@fastify/rate-limit`, `@fastify/helmet`.
  - Routes `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`, `POST /api/v1/auth/password`;
    a `requireLogin` hook; Origin check against `PUBLIC_BASE_URL` for requests that change data;
    10 login attempts per minute per IP.
  - First admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD` (add to `config.ts`) only when no user exists.
  - Tests for all of it (list in the plan's "Tests in this phase").
- **Then:** commit 4 (web app: theme, logo, login and home screens), commit 5 (Dockerfile, compose files,
  combined example, CI and release workflows, README, `docs/architecture.md`, `docs/reverse-proxy.md`).
- **Not yet tried:** nothing runs in Docker yet; the owner tests that after commit 5.

Update this section after every commit, so the next session can continue from here.

## Code notes

- Server code is plain `.ts` run by Node 26 directly: imports need the `.ts` extension, and no `enum`/`namespace`.
- `apps/server/src/app.ts` builds the app without listening; tests use `app.inject(...)` and
  `createMigratedTestDatabase()` from `src/testing/pglite-database.ts`.
- ``db.execute(sql`...`)`` returns `unknown` with our shared `Db` type; see the `rows()` helper in
  `src/db/migrations.test.ts`. Prefer Drizzle's query builder over raw SQL.
- Use `describeDatabaseError()` when showing database errors (Drizzle hides the real cause).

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
- Docker commands and `git push` are done by the owner in their own terminal. Tell them when to run them.
