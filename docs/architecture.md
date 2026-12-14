# How Lemmaboard is built

This page explains how the parts fit together. It describes the state after Phase 1 and grows with every phase.
Decisions and the reasons behind them are in `docs/phase-0-plan.md` and `docs/phase-1-plan.md`.

## The big picture

```text
Browser (React app)                         Docker
┌───────────────────────┐   HTTP/JSON    ┌───────────────────────────────┐    ┌──────────────────┐
│ apps/web              │ ─────────────▶ │ lemmaboard-app (apps/server)  │ ─▶ │ lemmaboard-db    │
│ screens, theme, later │ ◀───────────── │ API under /api, and the built │    │ PostgreSQL 17    │
│ ink and offline store │   cookie login │ web app's files               │    └──────────────────┘
└───────────────────────┘                └───────────────────────────────┘
          │                                   │            │
          └──── both use packages/schema ─────┘       ./backups, ./uploads (folders on the host)
```

- **One language everywhere:** TypeScript, in the browser and on the server. Code that both need lives in
  `packages/schema` and is written only once.
- **One app container:** the server answers API requests under `/api/` and also sends the web app's files.
  So there is one address, and no second web server to configure.
- **No build step for the server:** Node 26 runs `.ts` files directly by removing the types ("type stripping").
  Only the web app is bundled, by Vite, because browsers need plain JavaScript.

## Folders

| Folder | What is in it |
| --- | --- |
| `apps/server` | The API server (Fastify). `src/index.ts` starts it; `src/app.ts` puts the parts together. |
| `apps/server/src/db` | Database connection, table definitions (`schema/`), and the start-up helpers. |
| `apps/server/drizzle` | Database migrations: SQL files that create and change tables, applied in order. |
| `apps/server/src/auth` | Passwords, sessions, the login routes and the `requireLogin` check. |
| `apps/server/src/organisation` | Notebooks, sections, pages, tags, the trash and settings: one routes file each, `access.ts` (lookups limited to the user's organisation), `views.ts` (the shapes the API sends). |
| `apps/web` | The React app. `src/features/` has one folder per feature, `src/shared/` small UI parts, `src/theme/` colours and light/dark mode, `src/local/` what is kept on the device (IndexedDB: outbox, pages, tree; see `docs/ink-engine.md` → "Saving"). |
| `packages/schema` | Data shapes shared by browser and server (Zod schemas): IDs, API shapes, sort keys, colours, paper, layout settings, page content (elements such as strokes) and its migrations, page changes, pens. |
| `packages/ink-engine` | Drawing on a page, without React: pointer input, pressure ink, zoom/pan, paper templates. See [ink-engine.md](ink-engine.md). |
| `tests/e2e` | Browser tests (Playwright). |
| `scripts` | The licence check. |
| `assets/logo` | The logo files (the only copy; the web app copies what it needs when it is built). |

## What happens when the stack starts

1. `lemmaboard-db` starts; Docker waits until PostgreSQL answers.
2. `lemmaboard-dbdump` writes a dump of the database to `./backups`, then stops. If it fails (for example because
   the folder is not writable), Lemmaboard does not start: no upgrade without a fresh dump.
3. `lemmaboard-app` starts:
   1. reads and checks all settings (`src/config.ts`); anything wrong is listed and it stops;
   2. waits up to 30 seconds for the database;
   3. applies new migrations (each one only once; the database remembers which ones ran);
   4. makes sure the default organisation exists, and creates the first admin if there is no user yet;
   5. listens on port 8100. Docker asks `GET /api/health` every 30 seconds.

## What happens on a request

Take "log in" as an example:

1. The login screen (`apps/web/src/features/auth/LoginPage.tsx`) sends `POST /api/v1/auth/login` with email and
   password, through the small helper `api()` in `apps/web/src/api/client.ts`.
2. On the server, before the route itself, the security layer (`src/security.ts`) checks:
   - **Origin:** the request must come from `PUBLIC_BASE_URL`, so another website cannot act with your login;
   - **rate limit:** at most 10 login attempts per minute per IP address.
3. Fastify checks the request body against the Zod schema from `packages/schema` (the same rules the browser uses).
4. The route (`src/auth/routes.ts`) finds the user and checks the password against its Argon2id hash.
5. It creates a session: a random token goes to the browser in a cookie that page scripts cannot read; the
   database only stores a SHA-256 hash of it.
6. Later requests send the cookie automatically. Routes that need a login run `requireLogin` first, which looks
   the session up and makes the user available to the route.

Every answer carries security headers, including a Content-Security-Policy that only allows files from Lemmaboard
itself: no CDNs, outside fonts or trackers (GDPR).

## The web app

- **Screens and addresses:** React Router (`src/app/App.tsx`). Everything except `/login` needs a login. When you
  open an address directly, the server answers with `index.html` and React shows the right screen.
- **Screens:** `/` the bookshelf, `/notebook/<id>` opens a notebook at its last page, `/page/<id>` a page with its
  notebook's sidebar (bookmarkable), `/settings/trash` Recently deleted, `/settings/password`.
- **Data from the server:** TanStack Query keeps answers (for example "who is logged in") and shares them between
  screens. The navigation data comes from one request (`src/features/tree/useTree.ts`); every screen reads that
  one copy.
- **Changes show at once** ("optimistic"): `src/features/tree/actions.ts` changes the copy in memory and sends the
  request; if the server refuses, the change is undone and a message appears at the bottom
  (`src/shared/Toast.tsx`). Requests are sent one after another in the order of the changes. New things get
  their ID and sort key in the browser.
- **Layout** (feature 16): `src/features/layout/` keeps this device's layout (rail/dropdown, tree/tabs,
  left/right) in a small Zustand store saved in the browser; `layout-logic.ts` has the rules (narrow screens use
  the dropdown; "Use on all my devices" is taken when newer than the device's own last change).
  `src/features/workspace/WorkspaceFrame.tsx` arranges the rail, the panel and the page from it.
- **Drag and drop:** dnd-kit, set up in `src/shared/dnd.ts` (how a drag starts for mouse, finger and keyboard;
  screen reader messages). Sort keys for a drop come from `src/features/tree/moves.ts`;
  `src/features/workspace/useTreeDrag.ts` handles sections and pages.
- **Ctrl+K:** `src/features/switcher/` (cmdk for the list, `search.ts` for matching titles and `#tags`).
- **Menus and dialogs:** Radix UI (`src/shared/Menu.tsx`, `Dialog.tsx`): keyboard, screen reader, mouse, pen and
  touch. Every "⋯" menu also opens with right-click or long-press.
- **Colours:** only in `src/theme/tokens.css`, as CSS custom properties, one set for light and one for dark mode.
  Components use `var(--color-...)`. A test checks the contrast of every text colour, and fails if a colour is
  written anywhere else.
- **Light/dark:** `public/theme-init.js` sets `<html data-theme="light|dark">` before anything is drawn; the switch
  and the "System" setting are in `src/theme/theme.ts`. The choice is in the Menu (and on the login screen).
- **Top bar:** the open page puts its title, star and tags into the top bar through a React portal
  (`src/app/TopBarSlot.tsx`), so they share the logo's line.
- **Styles:** each component has a small `.module.css` file next to it (CSS Modules), so class names cannot clash.

## Database

PostgreSQL, used through Drizzle ORM: tables are defined in TypeScript (`apps/server/src/db/schema/`), and
`drizzle-kit` writes the SQL migration when a definition changes. Migrations are only ever added, never edited
after a release.

| Table | Holds |
| --- | --- |
| `organisations` | Schools. One for now; every table with user data points to one, so schools can be kept apart later. |
| `users` | Login, password hash, role, personal settings. |
| `sessions` | One row per logged-in browser (hash of the token, expiry). |
| `notebooks`, `sections`, `pages` | The notebook structure. `pages.content` is the page's drawing as versioned JSON. Deleting sets `deleted_at` (the trash); archiving sets `archived_at`. |
| `notebook_user_prefs`, `page_user_prefs` | Each user's own choices: rail label, on the rail, pinned, last page; favourite, last opened. |
| `tags`, `page_tags` | Tags and which page has which. |

**Order** comes from `sort_key` columns: short texts that sort between their neighbours, so moving an item changes
only that item. They use `COLLATE "C"` so the database sorts them like the browser (by character code).

**Organisations** are checked in every query: sections, pages and tags carry their own `organisation_id`, and
`apps/server/src/organisation/access.ts` only finds things of the logged-in user's organisation. Anything else, and
anything in the trash, is "not found" (404). `isolation.test.ts` tries every route from a second organisation.

## API

All under `/api/v1/`, JSON, checked with the Zod shapes from `packages/schema`. Everything except login needs a
session cookie.

| Route | What it does |
| --- | --- |
| `GET /tree` | All notebooks (archived too), sections, page titles and tags, in one answer, for the navigation |
| `POST /notebooks`, `PATCH /notebooks/:id`, `PATCH /notebooks/:id/prefs`, `DELETE /notebooks/:id` | Create, change (also archive), the user's rail/pin choices, move to the trash |
| `POST /sections`, `PATCH /sections/:id`, `DELETE /sections/:id` | The same for sections |
| `GET /pages/:id`, `POST /pages`, `PATCH /pages/:id`, `DELETE /pages/:id` | One page with content; create; change or move (new `sectionId`), favourite; move to the trash |
| `POST /pages/:id/opened`, `PUT /pages/:id/tags` | Remember as opened (and as the notebook's last page); set the page's tags |
| `POST /tags`, `PATCH /tags/:id`, `DELETE /tags/:id` | Tags (names unique per organisation, ignoring case) |
| `GET /trash`, `POST /trash/:kind/:id/restore`, `DELETE /trash/:kind/:id` | "Recently deleted": list, restore, delete for good |
| `POST /pages/:id/changes` | Save what is drawn: add or remove elements (safe to repeat; never overwrites another device's strokes) |
| `GET /settings`, `PUT /settings/shared-layout`, `PUT /settings/pen`, `PUT /settings/new-page-paper` | Settings on the server; "use this layout on all my devices"; the default pen; where new pages get their paper |

The browser makes the IDs (UUIDv7) and sort keys of new things, so it can later create them offline; the server
checks them and answers 409 if an ID is already taken.

## Tests

- **Unit tests** (`*.test.ts`, Vitest): run against PGlite, a real PostgreSQL compiled to WebAssembly that runs in
  memory, so no Docker is needed. Each test gets a fresh, empty database.
- **Browser tests** (`tests/e2e`, Playwright): start the real server with the built web app on PGlite
  (`apps/server/src/testing/memory-server.ts`) and click through the app in Chromium and WebKit.
  `login.setup.ts` logs in once; the other tests reuse that login.
- **CI** (`.github/workflows/ci.yml`) runs both on every push, plus a full Docker start with a test login.
