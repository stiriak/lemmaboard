# Phase 1: test checklist

Written 2026-11-26 for the owner's test of Phase 1 in Docker. Work through the steps in order, note what happens
(✅ or what went wrong, with the error text), and bring the notes to the next Claude Code session.

Everything here is done in your own terminal, not inside Claude Code's sandbox (it cannot run Docker or push).

## 0. Push to GitHub (starts CI)

```sh
cd ~/projects/lemmaboard
git push
```

Then open the repository on GitHub → **Actions**. The workflow **CI** has three jobs: `check`, `e2e` and `docker`.
They take a few minutes. Note which ones are green. If one is red, open it and copy the first error lines.
(`e2e` is the first run of the WebKit/Safari browser test; `docker` is the first real Docker build.)

## 1. Prepare the settings

```sh
cd ~/projects/lemmaboard
cp .env.example .env
mkdir -p backups uploads
id -u && id -g          # note both numbers
```

Open `.env` in an editor and set:

- `POSTGRES_PASSWORD=` → a long random text, e.g. the output of `openssl rand -base64 32`
- `ADMIN_EMAIL=` → your email
- `ADMIN_PASSWORD=` → at least 12 characters
- `LEMMABOARD_UID` / `LEMMABOARD_GID` → the two numbers from `id -u` / `id -g` (only if they are not 1000)
- At the very end: remove the `#` in front of `COMPOSE_FILE=compose.yaml:compose.build.yaml`
  (builds the image here, because no release exists yet)

## 2. Start Lemmaboard on its own

```sh
docker compose up -d --build      # the first build takes a few minutes
docker compose ps
```

Expected:

- [ ] `lemmaboard-db` and `lemmaboard-app` show **healthy** (wait up to a minute; run `docker compose ps` again)
- [ ] `lemmaboard-dbdump` shows **exited (0)**; that is normal
- [ ] `ls -l backups/` shows a file `lemmaboard-db-<date>.sql.gz` that belongs to you (not root)

If something is not healthy: `docker compose logs lemmaboard-app` (or `lemmaboard-dbdump`), and copy the messages.

## 3. Try it in the browser

Open <http://localhost:8100>.

- [ ] The login screen shows the full logo
- [ ] A wrong password shows "Email or password is wrong."
- [ ] Logging in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` shows "Welcome, …" and "Your notebooks will appear here."
- [ ] System / Light / Dark switches the colours and the logo; after a reload the choice is still there
- [ ] With "System" chosen, changing your computer's light/dark setting changes the app
- [ ] The browser tab icon (favicon) shows the Lemmaboard icon
- [ ] **Change password**: wrong current password → message; two different new passwords → message;
      correct → "Password changed."; then log out and log in with the new password
- [ ] Log out → back to the login screen
- [ ] Open <http://localhost:8100/settings/password> while logged out → login → you land on the password page

## 4. Restart and update behaviour

```sh
docker compose restart lemmaboard-app
docker compose up -d
ls backups/
```

- [ ] After the restart you are still logged in (reload the page)
- [ ] `docker compose up -d` made a second dump in `backups/`
- [ ] The log says the admin settings are ignored now:
      `docker compose logs lemmaboard-app | grep -i ignored`

## 5. On the tablet (iPad / Android)

Find your computer's IP address in the home network (`ip -4 addr`, usually `192.168.x.x`). In `.env` set:

```text
LEMMABOARD_BIND=0.0.0.0
PUBLIC_BASE_URL=http://192.168.x.x:8100
```

```sh
docker compose up -d
```

If Fedora/Nobara's firewall blocks it: `sudo firewall-cmd --add-port=8100/tcp` (until reboot).

On the tablet, open `http://192.168.x.x:8100`:

- [ ] Login works (iPad Safari and, if available, Android Chrome)
- [ ] Tapping a text field does not zoom the page
- [ ] Light/dark switch works; the top bar shows only icons if the screen is narrow
- [ ] On the computer, <http://localhost:8100> now refuses to log in with a message about `PUBLIC_BASE_URL`;
      this is expected (the Origin check). Set `PUBLIC_BASE_URL` back to `http://localhost:8100` afterwards.

## 6. Together with Plancil

(Done: Plancil's `docker-compose.yml` was checked on 2026-11-27. That found a wrong file name and a different
database volume for Plancil in the combined stack; both are fixed with the extra file `plancil-combined.yaml`.)

Your running Plancil is in `~/docker/plancil` (not the source copy in `~/projects/plancil`, whose `.env` has a
different database password).

```sh
cd ~/projects
(cd ~/docker/plancil && docker compose down)
(cd lemmaboard && docker compose down)
cp lemmaboard/docs/combined-compose.example.yaml compose.yaml
cp lemmaboard/docs/plancil-combined.example.yaml plancil-combined.yaml
```

In `~/projects/compose.yaml`, change `plancil/docker-compose.yml` to `../docker/plancil/docker-compose.yml`.

Because no Lemmaboard release exists yet, edit `projects/compose.yaml`: comment out the line
`- path: lemmaboard/compose.yaml` and switch on the three commented lines below it that list
`lemmaboard/compose.yaml` and `lemmaboard/compose.build.yaml`. Then:

```sh
docker compose up -d --build
docker compose ps
```

- [ ] All Plancil and Lemmaboard containers are running/healthy
- [ ] Plancil works at <http://localhost:8000> **with your existing data** (same database as when run alone)
- [ ] Docker did not build Plancil (it uses the released image); if it did, note it
- [ ] Lemmaboard works at <http://localhost:8100> **with the same login and data as in step 3** (same database)
- [ ] Both are on one network:
      `docker compose exec lemmaboard-app wget -qO- http://app:8000/ | head -c 200` prints something from Plancil
- [ ] Starting Lemmaboard alone now fails, as intended:
      `cd lemmaboard && docker compose up -d` → "container name ... is already in use"
- [ ] `docker volume ls | grep teacher_db-data` prints nothing (no empty extra Plancil database was made)

Back to normal afterwards:

```sh
cd ~/projects && docker compose down
cd ~/docker/plancil && docker compose up -d
cd ~/projects/lemmaboard && docker compose up -d
```

## 7. Optional: first release

Only if everything above worked:

```sh
cd ~/projects/lemmaboard
git tag v0.1.0
git push origin v0.1.0
```

- [ ] GitHub → Actions → **Release** finishes green (builds for x86 and ARM; can take 10–20 minutes)
- [ ] GitHub → your profile → **Packages** → `lemmaboard` → Package settings → change visibility to **Public**
- [ ] In `.env`, put the `#` back in front of `COMPOSE_FILE`, then `docker compose pull && docker compose up -d`
      runs the downloaded image

## What to bring to the next session

- The ticks and crosses above, with error messages (copy the text; screenshots are fine for visual problems)
- Anything that looked wrong or confusing, even if it worked
