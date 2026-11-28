<p align="center">
  <img src="assets/logo/svg/lemmaboard-logo-light.svg" alt="Lemmaboard" height="64">
</p>

Lemmaboard is a self-hosted, browser-based handwriting notebook for maths teachers: pen-first ink, built-in maths
tools, notebooks linked like a wiki, sharing by link and backups to a folder you control. It runs in Docker, on its
own or next to the teacher planner Plancil.

**Status: early development (Phase 3a, ink basics, is finished; Phase 3b is being planned).** You can create notebooks, sections and pages, arrange
them by drag and drop, tag pages, find anything with Ctrl+K and choose how the navigation looks (rail or dropdown,
tree or tabs, left or right). You can write on pages with a pen or the mouse, on any paper template, in any
paper colour. Erasers, highlighter, laser pointer and selecting ink come in Phase 3b; palm rejection and offline
saving in Phase 3c (proposed, see [docs/phase-3b-plan.md](docs/phase-3b-plan.md)). The full plan is in [docs/SPEC.md](docs/SPEC.md).

## Using Lemmaboard

- **Bookshelf** (home): your notebooks as covers, plus favourite and recently opened pages. Drag covers to
  reorder them. "New notebook" makes one with a first section and page.
- **Notebook view**: the sections and pages in a panel next to the page. Every "⋯" menu also opens with right-click
  or a long press. Rename happens in place; deleted things go to **Menu → Recently deleted**.
- **Drag and drop**: notebooks on the rail and the bookshelf, sections, and pages (also onto another section).
  With a finger, hold for a moment before moving. With the keyboard: Space picks up, arrow keys move, Space drops.
  A page's menu also has "Move to…" for any notebook.
- **Keyboard**: **Ctrl+K** (⌘K on a Mac) finds notebooks, sections and pages by title (`#tag` finds tagged pages);
  **Ctrl+\\** hides the panels for full-width writing.
- **Writing**: a pen (Apple Pencil, Wacom, S Pen) writes with pressure, the mouse with an even width. One finger
  scrolls, two fingers zoom; on a touch screen, "Draw with finger" lets a finger write instead. With the mouse,
  the wheel scrolls, Ctrl+wheel zooms, and the right button or Space+drag moves the page. **Ctrl+Z** /
  **Ctrl+Shift+Z** undo and redo strokes drawn since the page was opened; **Ctrl+=**, **Ctrl+−**, **Ctrl+0** zoom.
  The toolbar above the page chooses colour and width (it stays when you switch pages); **Menu → Pen** sets your
  usual pen for all devices.
  Ink is saved a moment after you lift the pen ("Saved" above the page).
- **Paper**: the paper button above a page sets its pattern, size and colour (white, cream, pastels, dark, or
  following light/dark mode). **Menu → Paper** chooses whether new pages take their notebook's paper or your own.
- **Tags**: the "Tags" button above a page; **Menu → Tags** lists every tag and its pages.
- **Layout**: **Menu → Layout** chooses rail or dropdown, tree or tabs, left or right and your writing hand, for
  this device. "Use on all my devices" sends it to your other devices. Drag the line between the sections panel and
  the page to change the panel's width.

## Contents

- [Using Lemmaboard](#using-lemmaboard)
- [Run Lemmaboard with Docker](#run-lemmaboard-with-docker)
- [Update](#update)
- [Backups](#backups)
- [Behind a reverse proxy (HTTPS)](#behind-a-reverse-proxy-https)
- [Run together with Plancil](#run-together-with-plancil)
- [Development](#development)
- [Documentation](#documentation)
- [Licence](#licence)

## Run Lemmaboard with Docker

You need Docker with the Compose plugin (`docker compose version` should print 2.20 or newer).

```sh
git clone https://github.com/stiriak/lemmaboard.git
cd lemmaboard
cp .env.example .env
mkdir -p backups uploads
```

Open `.env` in an editor and fill in at least:

- `POSTGRES_PASSWORD`: any long random text, e.g. the output of `openssl rand -base64 32`.
- `ADMIN_EMAIL` and `ADMIN_PASSWORD`: your login (password at least 12 characters). Only used on the very first
  start; afterwards you change your password in the app.
- `LEMMABOARD_UID` / `LEMMABOARD_GID`: the output of `id -u` and `id -g`, if they are not 1000. The containers
  write backups as this user, so the files in `backups/` belong to you.
- Until the first release image is published: remove the `#` in front of `COMPOSE_FILE=...` at the end, so the
  image is built from this folder.

Then start it:

```sh
docker compose up -d          # add --build when building from source
docker compose ps             # lemmaboard-db and lemmaboard-app should become "healthy"
```

Open <http://localhost:8100> and log in.

`lemmaboard-dbdump` shows as "exited (0)": that is normal. It dumps the database into `backups/` before every
start and then stops.

**On a tablet in your home network:** set `LEMMABOARD_BIND=0.0.0.0` and
`PUBLIC_BASE_URL=http://<your computer's IP>:8100` in `.env`, run `docker compose up -d` again, and open that
address on the tablet. Lemmaboard refuses logins from any address other than `PUBLIC_BASE_URL` (protection against
other websites acting with your login), so the two must match.

**If something goes wrong:** `docker compose logs lemmaboard-app` shows the server's messages. Missing or wrong
settings are listed there in plain words.

## Update

```sh
git pull                      # new compose files and docs
docker compose pull           # new image (skip when building from source)
docker compose up -d          # add --build when building from source
```

On every start, the database is dumped first, and only then does Lemmaboard upgrade its database tables. If an
update goes wrong, you have a dump from just before it (see [Backups](#backups)).

To stay on a particular version, set `LEMMABOARD_VERSION=0.1.0` (for example) in `.env`.

## Backups

- `backups/lemmaboard-db-<date>.sql.gz`: a complete database dump, made on every `docker compose up`. The newest
  14 are kept (`DB_DUMP_KEEP`). Point your own backup tool at this folder.
- Notebook backups as zip files, with schedules set in the app, arrive in Phase 6.
- Uploaded files (images, PDFs) will be in `uploads/` from Phase 8.

To restore a database dump (this **replaces** everything in Lemmaboard's database):

```sh
docker compose stop lemmaboard-app
gunzip -c backups/lemmaboard-db-2026-11-26_220000.sql.gz \
  | docker compose exec -T lemmaboard-db sh -c 'dropdb -U lemmaboard lemmaboard && createdb -U lemmaboard lemmaboard && psql -q -U lemmaboard lemmaboard'
docker compose up -d
```

## Behind a reverse proxy (HTTPS)

For use outside your home network, put Lemmaboard behind a reverse proxy that handles HTTPS, and set
`PUBLIC_BASE_URL=https://notes.example.org` and `TRUST_PROXY=true`. See
[docs/reverse-proxy.md](docs/reverse-proxy.md) for a Caddy example and the settings that matter.

## Run together with Plancil

Lemmaboard and Plancil are separate projects with their own folders, `.env` files and databases. They can also run
as one stack:

```text
projects/
├── plancil/
├── lemmaboard/
├── compose.yaml            ← copied from lemmaboard/docs/combined-compose.example.yaml
└── plancil-combined.yaml   ← copied from lemmaboard/docs/plancil-combined.example.yaml
```

```sh
cd projects
(cd plancil && docker compose down)       # stop the standalone stacks first
(cd lemmaboard && docker compose down)
cp lemmaboard/docs/combined-compose.example.yaml compose.yaml
cp lemmaboard/docs/plancil-combined.example.yaml plancil-combined.yaml
docker compose up -d
```

- Each project still reads its own `.env` from its own folder.
- Both use the same data as when run alone. Lemmaboard's database volume has the fixed name `lemmaboard-db-data`.
  Plancil's volume would get a new name in the combined stack (`teacher_db-data` instead of `plancil_db-data`, an
  empty database), so `plancil-combined.yaml` points it back to `plancil_db-data`. If your Plancil folder has another
  name, change that file to match (`docker volume ls` lists the volumes).
- If you run Plancil from another folder (e.g. `~/docker/plancil`), change the Plancil path in `compose.yaml` to
  that folder. Its `.env` holds the real database password; a source-code copy of Plancil usually has another one,
  and Plancil then fails with "password authentication failed".
- Two Plancil folders that are both called `plancil` (e.g. a running copy and a source-code copy) are the same Docker
  project: `docker compose down` in either one stops the running Plancil, and both use the volume `plancil_db-data`.
- Never run a project alone and in the combined stack at the same time. For Lemmaboard, Docker prevents it (fixed
  container names: "container name ... is already in use"); a second Plancil fails because port 8000 is taken.
- Inside the shared network `teacher-net`, Plancil reaches Lemmaboard at `http://lemmaboard-app:8100`.
- `COMPOSE_FILE` in `lemmaboard/.env` is not read in the combined stack. To build Lemmaboard from source there, use
  the commented lines in the combined file instead.

To go back to running one project alone: `docker compose down` in `projects/`, then `docker compose up -d` in the
project's folder.

## Development

You need Node.js 26 and pnpm 12 (`npm install --global pnpm@12`).

```sh
pnpm install
pnpm dev
```

`pnpm dev` starts the server on port 8100 and the web app on <http://localhost:5173> with instant reload. The server
uses an in-memory database: no Docker needed, but data is lost when the server restarts. Log in with
`admin@school.example` / `correct horse battery`.

| Command | What it does |
| --- | --- |
| `pnpm check` | Everything CI checks: lint, formatting, types, tests, licences. Run before every commit. |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm test:e2e` | Browser tests (Playwright). First time: `pnpm exec playwright install chromium webkit` |
| `pnpm format` | Formats the code (Prettier) |
| `pnpm licences:update` | Rewrites `docs/licences.md` after adding or removing a library |
| `pnpm --filter @lemmaboard/server db:generate --name <change>` | Writes a database migration after changing a table |
| `pnpm --filter @lemmaboard/server dev:postgres` | Server on a real PostgreSQL (`POSTGRES_*` settings needed) |

Dependencies are protected against supply-chain attacks (packages younger than 7 days are refused, images and
GitHub Actions are pinned); see [docs/updating-dependencies.md](docs/updating-dependencies.md) before updating any.

Every push runs the checks on GitHub (`.github/workflows/ci.yml`), including a full Docker start. A version tag
(`git tag v0.1.0 && git push origin v0.1.0`) publishes the image to `ghcr.io/stiriak/lemmaboard`. After the first
release, set the package to public once in GitHub (your profile → Packages → lemmaboard → Package settings).

## Documentation

- [docs/architecture.md](docs/architecture.md): how the parts fit together
- [docs/SPEC.md](docs/SPEC.md): the full specification
- [docs/phase-0-plan.md](docs/phase-0-plan.md), [docs/phase-1-plan.md](docs/phase-1-plan.md),
  [docs/phase-2-plan.md](docs/phase-2-plan.md), [docs/phase-3a-plan.md](docs/phase-3a-plan.md): plans and decisions
- [docs/ink-engine.md](docs/ink-engine.md): how drawing on pages works
- [docs/reverse-proxy.md](docs/reverse-proxy.md): HTTPS with a reverse proxy
- [docs/phase-1-testing.md](docs/phase-1-testing.md), [docs/phase-2-testing.md](docs/phase-2-testing.md),
  [docs/phase-3a-testing.md](docs/phase-3a-testing.md): checklists
  for testing each phase
- [docs/licences.md](docs/licences.md): every library and its licence
- [docs/updating-dependencies.md](docs/updating-dependencies.md): how packages and images are kept safe and updated

## Licence

Lemmaboard is free software under the [GNU Affero General Public License v3.0 or later](LICENSE). If you run a
changed version for others over a network, you must offer them its source code.
