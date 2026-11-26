# Phase 0 plan

Status: **questions answered 2026-11-26; waiting for the OK to start Phase 1.**

---

## 1. Decisions (answered 2026-11-26)

1. **Licence:** AGPL-3.0-or-later.
2. **Allowed licences:** MIT, ISC, BSD-2/3-Clause, 0BSD, Apache-2.0, Unlicense/CC0, and SIL OFL for fonts only.
   Dual-licensed packages are fine if one licence is on the list. A check script fails the build on anything else.
3. **HEIC:** no decoder (LGPL/patents). iPadOS normally converts to JPEG; if a HEIC file still arrives, ask for a JPEG.
4. **Language:** English only for now. Other languages are added when the project is finished or nearly finished.
   No translation library until then.
5. **HTTPS:** the owner has domains and a working HTTPS setup. The README documents running behind a reverse proxy
   (an example Caddy config is enough).
6. **Keyboard:** US layout is primary. Spec defaults stay: **Alt+=** for maths, **Ctrl+\\** to collapse panels.
   Shortcuts still match the typed character, so other layouts work too, and all are configurable.
7. **Click to type:** a mouse click without dragging places a text cursor (no dot). A pen/finger tap draws a dot;
   typing on a keyboard within ~2 s turns that dot into the text position.
8. **Offline conflicts:** merge per element. Added strokes from all devices are kept; if the same element changed on
   two devices, the newer change wins and the older one goes into page history.
9. **Containers:** `lemmaboard-app` (API + web files) and `lemmaboard-db`, plus the one-shot dump service from 10.
10. **Pre-start database dump:** a one-shot `lemmaboard-dbdump` service runs `pg_dump` before the app starts
    (like Plancil), in addition to the app's zip backups.
11. **Repo and images:** public GitHub repo; images published to GHCR, with a compose override that builds from source.
12. **Plancil's Notebook plan:** Lemmaboard *is* that notebook feature, kept as a separate app so planner only,
    Lemmaboard only, or both can run. Plancil only links to Lemmaboard pages.
13. **Planner links:** stored as an opaque reference with a kind (e.g. `unit-lesson:42`, `lesson:17`);
    the planner decides what to link.
14. **Login:** password login in Phase 1; OIDC with PocketID (and so single sign-on with Plancil) in Phase 9.
15. **Git:** repo initialised in Phase 0 with the spec, CLAUDE.md and this plan.

Also decided:

- The logo files are in `lemmaboard-logo/`, not `assets/logo/` as the spec says. All files are there (8 SVGs,
  22 PNGs, favicon.ico, README). Phase 1 moves them to `assets/logo/`.
- Default port **8100** (Plancil uses 8000), bound to `127.0.0.1` by default like Plancil.
- Every table that holds user data gets an `organisation_id` now (one default organisation).
- UI font is the system font (nothing downloaded). The wordmark is already outlined.
- British spelling in the UI and docs.

---

## 2. Folder structure

```
lemmaboard/
├── CLAUDE.md                 rules for AI sessions
├── README.md                 setup, running, updating, backups
├── LICENSE                   AGPL-3.0
├── compose.yaml              standalone stack (also includable from ../compose.yaml)
├── compose.override.yaml     development: build images from source
├── .env.example
├── Dockerfile                multi-stage: build web + server, small non-root runtime image
├── package.json              root: scripts only (lint, test, build)
├── pnpm-workspace.yaml
├── tsconfig.base.json        shared TypeScript settings
├── assets/logo/              logo files (moved from lemmaboard-logo/)
├── apps/
│   ├── web/                  React app (Vite)
│   │   └── src/
│   │       ├── app/          routes, layout (rail, tabs/tree, settings)
│   │       ├── features/     one folder per feature: notebooks, editor, search, sharing, backups, …
│   │       ├── local/        offline storage (IndexedDB) and sync queue
│   │       ├── theme/        design tokens (CSS custom properties), light/dark
│   │       └── shared/       small reusable UI parts
│   └── server/               Fastify API
│       └── src/
│           ├── db/           Drizzle schema + migrations
│           ├── routes/       one file per resource; integration/ and share/ separate
│           ├── jobs/         pg-boss jobs: backups, history snapshots, cleanup
│           ├── backup/       zip writer/reader, restore
│           └── auth/         sessions, passwords, API keys
├── packages/
│   ├── schema/               Zod schemas, TypeScript types, migrations for page JSON + backup format
│   ├── ink-engine/           canvas rendering, input, palm rejection, tools; no React
│   ├── geometry/             shape recognition and instrument maths; pure functions, heavily tested
│   └── render/               page → SVG/PDF/thumbnail (used by export, shared view, thumbnails)
├── docs/
│   ├── SPEC.md, phase-0-plan.md
│   ├── architecture.md, data-format.md, licences.md, planner-integration.md
│   ├── combined-compose.example.yaml
│   └── decisions/            short notes for each important decision
└── tests/e2e/                Playwright tests
```

Change from the spec: two extra packages. `geometry` keeps shape recognition testable without a canvas,
`render` lets export, thumbnails and the shared view draw pages the same way.

---

## 3. Libraries and licences

All will be checked again from the installed package metadata in Phase 1 (`pnpm licenses list` in a test).

| Purpose | Library | Licence | Why / rejected alternative |
| --- | --- | --- | --- |
| Runtime | Node.js, current Active LTS (26 since Oct 2026; I'll confirm in Phase 1) | MIT | — |
| Package manager | pnpm (workspaces) | MIT | Fast, strict; npm workspaces rejected (looser) |
| Language | TypeScript | Apache-2.0 | — |
| Shared validation | Zod | MIT | Same schema checks everywhere; Valibot rejected (smaller ecosystem) |
| API | Fastify 5, @fastify/cookie, /multipart, /rate-limit, /static, /swagger | MIT | Express rejected (slower, weaker TypeScript) |
| Zod ↔ Fastify | fastify-type-provider-zod | MIT | Route types and OpenAPI docs from the same Zod schemas |
| Database | PostgreSQL 17 (image) | PostgreSQL (permissive) | — |
| ORM / migrations | Drizzle ORM + drizzle-kit, `pg` driver | Apache-2.0 / MIT | Prisma rejected (separate engine binary, heavier) |
| Jobs / schedules | pg-boss | MIT | Lives in PostgreSQL; BullMQ rejected (needs Redis) |
| Passwords | @node-rs/argon2 | MIT | Argon2id; prebuilt, no compiler needed in Docker |
| Zip backups | yazl / yauzl | MIT | Streaming, so big backups don't fill memory |
| Frontend | React 19, Vite | MIT | — |
| Routing | React Router | MIT | — |
| Server data | TanStack Query | MIT | Caching and retries; hand-written fetch code rejected |
| Local state | Zustand | MIT | Small and plain; Redux rejected (boilerplate) |
| Offline storage | Dexie (IndexedDB) | Apache-2.0 | Readable API over IndexedDB |
| Offline app / PWA | vite-plugin-pwa (Workbox) | MIT | — |
| Accessible menus, dialogs | Radix UI primitives | MIT | Keyboard and screen-reader support built in |
| Icons | Lucide | ISC | — |
| Drag and drop | dnd-kit | MIT | Works with touch and pen |
| Ctrl+K switcher | cmdk | MIT | — |
| Ink outlines | perfect-freehand | MIT | — |
| Equation editing | MathLive | MIT | — |
| Equations as vectors (PDF, thumbnails) | MathJax (SVG output) | Apache-2.0 | MathLive renders HTML, not SVG; PDF export needs real vectors |
| PDF view/import | pdfjs-dist | Apache-2.0 | — |
| PDF export | pdf-lib + @pdf-lib/fontkit | MIT | — |
| SVG sanitising | DOMPurify | Apache-2.0 (dual MPL) | — |
| Tests | Vitest, Playwright, fast-check (random stroke tests) | MIT / Apache-2.0 / MIT | — |
| Code style | ESLint, Prettier | MIT | — |

Image downscaling, cropping and thumbnails run **in the browser** (canvas), so the server needs no image library
(sharp/libvips rejected: native LGPL parts, and not needed for offline-first).

Licence flags: **tldraw, GeoGebra, Graspable Math** excluded as specified; **HEIC decoders** (decision 3);
Okabe–Ito colours are a published palette, free to use. UI strings stay in plain English for now (decision 4).

---

## 4. Data model

IDs are **UUIDv7** (random enough to be unguessable, but sorted by time, which keeps database indexes fast).
They are created **in the browser**, so notebooks and pages can be created offline.

| Table | Main columns |
| --- | --- |
| organisations | id, name (one default row for now) |
| users | id, organisation_id, email, password_hash, display_name, role, settings (JSON), created_at |
| sessions | id (random token, stored hashed), user_id, expires_at, user_agent |
| notebooks | id, organisation_id, owner_id, folder_id?, name, colour, cover, default_template, keep_paper_light, archived_at |
| notebook_user_prefs | user_id, notebook_id, rail_label, show_on_rail, rail_order, last_page_id, pinned, favourite |
| sections | id, notebook_id, name, colour, sort_key |
| pages | id, section_id, title, template, size, sort_key, **content (JSONB)**, revision, content_schema_version, thumbnail_file_id, updated_at, deleted_at |
| page_text | page_id, kind (text / latex / title), text — for search (PostgreSQL full-text) |
| page_versions | id, page_id, revision, content (JSONB), created_at, reason (auto/restore/conflict) |
| tags, page_tags | id, organisation_id, name, colour / page_id, tag_id |
| links | from_page_id, from_element_id, to_page_id, to_element_id? — rebuilt from content on each save, used for backlinks |
| files | id, organisation_id, sha256 (unique), mime, size, width, height, original_file_id?, storage_path |
| share_links | id, token_hash, target_type (page/notebook), target_id, created_at, revoked_at |
| api_keys | id, name, key_hash, prefix (to recognise it), created_at, last_used_at, revoked_at |
| planner_links | id, page_id, external_ref (e.g. `unit-lesson:42`), created_at |
| backup_jobs / backup_runs | schedule, timezone, scope, notebook_ids, include_history, keep_last / job_id, started_at, finished_at, status, file, size, error |

Ordering uses **sort keys** (strings that sort between neighbours) so drag-and-drop changes one row, not all.
Folders for notebooks: one optional `notebook_folders` table (one level).

**Page content** (one JSON document per page, validated by `packages/schema`):

```jsonc
{
  "schemaVersion": 1,
  "layers": [{ "id": "…", "name": "Ink" }],
  "elements": [
    { "id": "…", "type": "stroke", "layer": "…", "z": "a0", "tool": "pen",
      "colour": "okabe:blue", "width": 0.6,
      "points": [[x, y, pressure], …] },          // raw points, not the drawn outline
    { "id": "…", "type": "equation", "x": 20, "y": 40, "latex": "\\frac{a}{b}" },
    { "id": "…", "type": "image", "fileId": "…", "x": …, "y": …, "w": …, "h": …, "crop": …, "locked": true }
    // also: shape, text, stamp, pdfBackground, axes, group (for step reveal)
  ]
}
```

- Coordinates are in **millimetres** on the page, so the ruler shows real cm and A4 is exactly 210 × 297.
- Raw points are stored (not the outline), so smoothing can be improved later without changing saved notes.
- Colours are stored as palette names (`okabe:blue`) or hex, so dark mode can show a dark variant without changing data.
- Each element has its own ID, which makes per-element offline merging (decision 8) and links to "a spot on a page" possible.
- Big files (images, PDFs) are only referenced by `fileId`; the files sit in the uploads folder, named by their SHA-256.
- Why one JSON per page instead of one row per stroke: pages load in one request, history is a simple copy,
  backups are simple. A page with thousands of strokes is still well under a few MB.

---

## 5. API outline

All under `/api/v1/`, JSON, validated with Zod, OpenAPI docs at `/api/docs` (only when logged in).

- **Auth:** `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/password`
- **Organisation:** `GET/POST /notebooks`, `GET/PATCH/DELETE /notebooks/:id`, `GET/POST /notebooks/:id/sections`,
  `PATCH/DELETE /sections/:id`, `GET/POST /sections/:id/pages`, `POST /pages/:id/move`
- **Pages:** `GET /pages/:id`, `PUT /pages/:id/content` (with `baseRevision`; server merges or returns a conflict),
  `GET /pages/:id/versions`, `POST /pages/:id/versions/:vid/restore`, `GET /pages/:id/backlinks`
- **Sync:** `POST /sync/push`, `GET /sync/pull?since=…` (changes since the device's last sync)
- **Tags, search:** `GET/POST /tags`, `PUT /pages/:id/tags`, `GET /search?q=…&tag=…`
- **Files:** `POST /files` (upload, de-duplicated), `GET /files/:id`
- **Settings:** `GET/PATCH /settings`, `GET/POST/DELETE /api-keys`
- **Sharing:** `GET/POST /share-links`, `DELETE /share-links/:id`; public read-only view at `/s/:token`
  with `GET /api/v1/public/:token` (sends `X-Robots-Tag: noindex`)
- **Backups:** `GET/POST /backup-jobs`, `PATCH/DELETE /backup-jobs/:id`, `POST /backup-jobs/:id/run`,
  `GET /backup-runs`, `GET /backups` (files in /backups), `POST /restore/preview`, `POST /restore`
- **Integration** (API key in `Authorization: Bearer …`): `GET /integration/notebooks` (with sections and pages),
  `POST /integration/pages` (title, section, template, external_ref), `GET /integration/pages?external_ref=…`,
  `GET /integration/pages/:id/thumbnail`, `POST /integration/pages/:id/share-link`, `DELETE /integration/links/:id`
- **Health:** `GET /healthz` (process alive), `GET /readyz` (database reachable, `/backups` writable)
- **Deep links:** `/page/:id` opens the page in the app.

Page thumbnails are drawn by the browser when a page is saved and uploaded with it (the server cannot render MathLive
or ink without a headless browser, which would be a big extra dependency).

---

## 6. Changes to the phases

| Phase | Content | Change |
| --- | --- | --- |
| 0 | Plan | — |
| 1 | Skeleton: monorepo, Docker (standalone + includable + combined example), PostgreSQL, migrations, login, health checks, LICENSE, README, `.env.example`, licence check | **+ design tokens, light/dark/system switch and logo** (from feature 15), because every later screen needs them |
| 2 | Organisation: notebooks, sections, pages, rail/dropdown × tabs/tree × left/right, Ctrl+K, drag and drop, tags, title search, bookshelf | — |
| 3a | Ink basics: pointer input for pen/mouse/touch, pressure ink, zoom/pan, paper templates, save to server, **Okabe–Ito palettes** incl. dark variants | split from 3; palettes moved here from 5 because pens need colours |
| 3b | Ink for real use: palm rejection (all rules + debug overlay), erasers, highlighter, lasso, undo/redo, **offline-first saving and sync, service worker** | split from 3; the service worker moves here from 9 because offline needs it |
| 4 | Text and equations | — |
| 5 | Shapes and instruments | palettes moved out |
| 6 | History and backups | — |
| 7 | Links, sharing, presentation mode | — |
| 8 | PDF, images, stamps | — |
| 9 | Planner integration, API keys, deep links, integration doc, PWA install, **OIDC/PocketID login** | — |

Phase 3 as written is the biggest and riskiest phase (palm rejection needs your real devices), so splitting it
gives you a test build in between. Backup tests are written in Phase 6 and extended in each later phase as new
element types appear, so "backup → wipe → restore is identical" keeps covering everything.

---

## 7. What Phase 1 will deliver (for your test)

`cp .env.example .env && docker compose up -d`, open `http://localhost:8100`, log in with the admin account from
`.env`, see an empty home screen with the logo that follows light/dark mode, and `docker compose ps` shows both
services healthy. Plus the same stack started from `projects/compose.yaml` together with Plancil.
