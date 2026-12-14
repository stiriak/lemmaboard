# Phase 3c plan: tablet and offline

Status: **approved 2026-11-29** (answers at the end). Written 2026-11-29, after the owner tested
Phase 3b ("everything works").

Goal: Lemmaboard you can rely on in a classroom. **Rest your hand on the screen** while writing without stray marks,
scrolls, zooms or undos (the spec's palm rejection, feature 1), and **keep writing on a bad school Wi-Fi**: what you
write is saved on the device first and reaches the server when the connection is back; the app itself opens without
a connection; changes made on another device show up.

This finishes Phase 3 (ink engine) of the spec.

## What you will be able to test

1. **Palm rejection** (all the spec's rules):
   - **Pen-first mode:** once a pen has written on this device, a finger never draws. It switches on by itself and is
     remembered per device; a toolbar switch overrides it ("Draw with finger", as today, turns it off).
   - **Hand before pen:** in pen-first mode a new touch is held back for a moment (about 120 ms, adjustable). If the
     pen comes down meanwhile, the touch was your hand and is dropped completely. Touches that start while the pen is
     down are ignored (as today).
   - **Contact size:** touches bigger than a palm threshold are ignored, even for gestures. The thresholds are
     adjustable and calibrated on your iPad with the debug overlay (below).
   - **Writing hand:** while you write (and for a short time after the pen lifts, because the hand stays on the
     glass between words), touches on the side of your writing hand and below the pen tip are ignored. Left or right
     comes from the handedness setting you already have (Menu → Layout).
   - **Gestures:** two-finger scroll and pinch-zoom only start when exactly two small contacts move deliberately (a
     minimum distance, in a consistent direction), never while the pen is on the screen. The two- and three-finger
     taps (undo/redo) follow the same rules.
   - **Finger drawing mode** (no active pen): one finger draws, two fingers scroll; timing rules off, size rule on.
2. **Debug overlay:** a developer setting, folded away at the bottom of Settings → Writing ("For developers"),
   that draws every contact: its kind (pen, touch, mouse), its size, and whether it was accepted
   or rejected and by which rule. It makes problems visible on the real tablet, and it is how the thresholds get
   calibrated.
3. **Settings → Writing** (a new dialog in the Menu, per device): pen-first mode (automatic / on / off), the hold-back
   time, the palm size, and the writing-hand zone on or off. "Back to the standard" resets them. Per device, because
   an iPad, an Android tablet and a laptop need different values. (Step 1 brings this dialog with only the debug
   overlay switch.)
4. **Saving on the device first:** every stroke, erase and lasso change is written to the device's own database
   (IndexedDB) before it is sent. Closing the tab, a crash, a reload, or an hour without Wi-Fi loses nothing: the
   changes are sent when Lemmaboard is open and online again. The status above the page says what is going on:
   "Saved", "Saving…", "**Offline: saved on this device**", "Retrying…".
5. **Pages open without a connection:** every page you have opened on this device (and the notebooks, sections and
   page list) is kept on the device, so it opens offline and you can write on it.
6. **New pages offline** (question 2): "New page" works without a connection; the page is created on the server
   when the connection is back, before its ink.
7. **The app opens offline:** a service worker keeps Lemmaboard's own files (not your notes; those are in the device
   database) so the app starts with no connection. A new version shows "**New version ready: Reload**" instead of
   reloading by itself in the middle of writing.
8. **Changes from other devices:** an open page checks every 10 seconds (and when you come back to the tab or the
   connection returns) whether another device changed it, and shows those changes. Per element, as decided in
   Phase 0: strokes added anywhere are all kept; if the same stroke was changed on two devices, the later change
   wins. (Keeping the older one in the page history comes with the history in Phase 6.)
9. **Logging out** removes this account's notes from the device (shared school iPads, GDPR). If something was not
   sent yet, Lemmaboard says so and asks first.

## How it is built

### Palm rejection (`packages/ink-engine`, no React)

| File                      | Job                                                                                                                                                                                                                                                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `input/palm-rejection.ts` | The rules above as one tested module: gets every pointer event with its time, kind, position and size, and says _accept_, _hold back_ or _reject (reason)_. Pure logic, tested with recorded and made-up sequences (hand first then pen, pen then hand, palm-sized touches, a resting hand plus a two-finger scroll, ...) |
| `input/input-router.ts`   | Asks palm rejection before acting on a touch; held-back touches are replayed or dropped                                                                                                                                                                                                                                   |
| `input/finger-taps.ts`    | Unchanged rules, but only sees touches palm rejection accepted                                                                                                                                                                                                                                                            |
| `input/contact-log.ts`    | Keeps the last few seconds of decisions for the debug overlay                                                                                                                                                                                                                                                             |
| `render/renderer.ts`      | A fourth, topmost layer for the debug overlay (only when it is switched on)                                                                                                                                                                                                                                               |

A _held back_ touch is not lost: if the pen does not come within the delay, its events are replayed in order, so a
quick finger scroll still starts (120 ms later; you will not notice).

**Honest limits:** iPad Safari's report of the contact size may be coarse or missing; the overlay will show what your
iPad sends. If it sends no sizes, the size rule simply never triggers and the timing and writing-hand rules do the
work. Your stylus is not an Apple Pencil; the overlay will also show whether the iPad reports it as a pen (it must,
for pen-first mode; the 3b tests suggest it does).

### Saving on the device (`apps/web`, Dexie)

| Part                  | Job                                                                                                                                                                                                                                                                                 |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `local/database.ts`   | The device database (Dexie, one per user): `pages` (content, revision, when last opened), `tree` (notebooks, sections, page list), `outbox` (changes waiting to be sent, in order)                                                                                                  |
| `local/outbox.ts`     | Replaces the page saver's in-memory list: a change is written here first (the stroke shows at once and is saved within milliseconds), then sent as now (`POST /pages/:id/changes`, 50 per request, retries). Page creation offline goes into the same queue, before that page's ink |
| `local/page-cache.ts` | Every page opened is stored with its revision; opening a page shows the stored copy at once and updates it from the server when online                                                                                                                                              |
| `local/sync.ts`       | Online/offline detection, sending the outbox when online again, the 10-second revision check of the open page, and refreshing the tree                                                                                                                                              |
| Logout                | Deletes the user's device database (after asking if the outbox is not empty)                                                                                                                                                                                                        |

The page saver's logic (batches, retries, "safe to repeat") stays; only where the waiting changes live changes. Its
tests keep running against an in-memory IndexedDB (`fake-indexeddb`).

**Server:** one small addition: `GET /api/v1/pages/:id/revision` (just the number), so the 10-second check costs a
few bytes; the full page is fetched only when the revision changed. Nothing else changes on the server: the existing
per-element changes already merge safely, and the IDs are already made in the browser.

Rejected: the Phase 0 outline's general `/sync/push` and `/sync/pull?since=…` endpoints. They would need a change log
of every object on the server. Per-page changes plus a revision check do the same for what 3c needs, with much less
code; a general sync can come later if real-time collaboration ever does (a non-goal now).

Rejected: keeping React Query's whole cache on the device (another library, and it would also keep things that must
not be used offline, like search results).

**Safari deletes website data** that has not been used for 7 days, unless the site is on the Home Screen. Two
defences: Lemmaboard asks the browser to keep its data (`navigator.storage.persist()`), and question 4 (the Home
Screen icon). Changes waiting in the outbox are a risk only if an iPad is offline _and_ unused for a week.

### The service worker

It keeps the app's own built files (HTML, JavaScript, CSS, fonts, logo) so Lemmaboard starts without a connection;
your notes never go through it. A new version is downloaded in the background and used after "Reload". A service
worker needs HTTPS (or `localhost`): on the iPad that is your HTTPS address, as now.

Question 3 is how to build it: with **vite-plugin-pwa** (on the Phase 0 list) or **our own small service worker**.

## Libraries

| Library         | Licence    | Version (published) | For                                                                                                            |
| --------------- | ---------- | ------------------- | -------------------------------------------------------------------------------------------------------------- |
| dexie           | Apache-2.0 | 4.4.7 (2026-10-19)  | The device database: readable code over IndexedDB, with versioned upgrades of its tables (on the Phase 0 list) |
| fake-indexeddb  | Apache-2.0 | 6.2.8 (2026-11-08)  | Tests only: IndexedDB in Vitest (new, needs your OK)                                                           |
| vite-plugin-pwa | MIT        | 2.0.0 (2026-10-03)  | Only if question 3 says so (on the Phase 0 list)                                                               |

All are older than the 7-day rule. Rejected: idb (smaller, but no table upgrades: we would write those ourselves),
localStorage (too small and blocks the page while saving).

## Tests

- **ink-engine (Vitest):** palm rejection with event sequences: hand first then pen (touch dropped), pen then hand
  (ignored), a held-back finger without a pen (replayed), palm-sized contacts (ignored even for gestures), touches in
  the writing-hand zone, a resting palm plus two-finger scroll, two small contacts that hardly move (no scroll), taps
  under the same rules, finger drawing mode.
- **web (Vitest + fake-indexeddb):** outbox order (page creation before its ink), survives a "reload" (new outbox on
  the same database), retries, logout clears; page cache; merge of other devices' changes with local unsent ones.
- **server:** `GET /pages/:id/revision` (and that it checks access like the page itself).
- **Browser (Playwright, desktop and iPad size):** write offline (`context.setOffline`), reload offline: the app and
  the page open, the strokes are there; back online: they reach the server. A second browser changes a page: the
  first one shows it within the check interval. A simulated palm (big touch) next to a pen stroke changes nothing.
- **On your iPad:** the debug overlay, and the test list `docs/phase-3c-testing.md`. Palm rejection can only really
  be judged with your hand on your iPad.

## Steps (one commit each, each tested)

1. **Debug overlay and contact log.** First, so you can show me on the iPad what it reports (sizes, kinds) before
   the rules use those numbers. **A short iPad test here** (5 minutes: draw, rest your hand, scroll; send me a
   screenshot).
2. **Palm rejection** (all rules) and **Settings → Writing**. **iPad test:** write a page with your hand resting.
3. **Device database and outbox:** saving on the device first, page cache, status texts, logout.
4. **Service worker** and the "New version ready" message (and the Home Screen icon, if question 4 says yes).
5. **Sync:** the revision check, other devices' changes, new pages offline (if question 2 says yes);
   `docs/phase-3c-testing.md`, `docs/ink-engine.md` and the README (offline, HTTPS) updated.

## Questions

1. **Two test points on the iPad (after step 1 and after step 2) before the offline part?** **Recommended:** yes.
   Palm rejection depends on what your iPad reports, and it is quicker to adjust before steps 3–5 build on it. The
   alternative is one test at the end.
2. **What works offline?** (a) **Recommended:** writing on every page opened on this device, browsing notebooks and
   pages, and **creating new pages**; other organising (new notebooks or sections, renaming, moving, tags, trash)
   needs a connection and says so. (b) Writing only, no new pages offline (simpler). (c) Everything offline (much more
   work: every organising action would go through the outbox and need merging).
3. **Service worker: own or vite-plugin-pwa?** (a) **Recommended:** our own, about 100 lines with tests, plus a tiny
   build step that lists the built files. We only need "keep the app's files and update on Reload"; vite-plugin-pwa
   brings Workbox's build tools along (37 packages directly, among them Babel and Rollup), which is a lot of
   supply-chain surface for that. (b) vite-plugin-pwa, as planned in Phase 0: well tested, more features we do not use
   yet (it may come back in Phase 9 for the installable app).
4. **A Home Screen icon now?** The web app manifest (name, icons, colours) is small; with it you can add Lemmaboard to
   the iPad's Home Screen, it opens without Safari's bars, and Safari no longer deletes its data after 7 days unused.
   **Recommended:** yes, now (the rest of the installable app stays in Phase 9).
5. **The test library fake-indexeddb** (Apache-2.0, tests only): OK?
6. **Pages kept on the device:** every page you open (**recommended**; a page of handwriting is a few hundred KB),
   or also every page of the open notebook in the background (more data, but the whole notebook works offline even
   for pages you have not opened yet on this device)?

## Answers (2026-11-29)

The owner accepted every recommendation:

1. **Two iPad tests during the phase:** yes, after step 1 (debug overlay) and after step 2 (palm rejection).
2. **Offline:** writing on every page opened on the device, browsing notebooks and pages, and creating new pages;
   other organising needs a connection.
3. **Service worker:** our own small one, not vite-plugin-pwa.
4. **Home Screen icon (web app manifest):** yes, now.
5. **fake-indexeddb** for tests: yes.
6. **Pages kept on the device:** every page opened on it.

## Progress

- **Step 1, debug overlay (2026-11-29):** done. Menu → **Writing** (per device) → "For developers" → "Show the
  touch debug overlay". The engine logs every contact (`input/contact-log.ts`, tested): kind, the biggest size
  reported, pressure range, how far it moved, how long, cancelled or not, and the router's decision
  (`InputRouter.lastDecision`: "draw", "pan/zoom", "ignored: pen is down", "ignored: third finger", ...).
  `render/debug-overlay.ts` draws it on a fourth canvas that exists only while the overlay is on: ellipses of the
  reported size (solid = used, dashed red = ignored) with labels, and the 8 newest contacts as text in the corner.
  Pointer samples now carry `width` and `height`. **Next: the owner's iPad test 1** (`docs/phase-3c-testing.md`).
- **iPad test 1 (owner, 2026-11-29):** the stylus reports as **pen**; touches report **sizes** (a fingertip
  63 × 63 px); a **palm never shows up at all** (iPadOS filters it out before Safari, so writing with the palm
  resting already worked); no "cancelled by the browser". Pressing and holding sometimes opened iOS's menu
  ("Insert", "Search"). Consequences for step 2: palm size standard 120 px (about twice a fingertip); on this
  iPad the timing and writing-hand rules are the second line of defence; cancel `touchstart` on the drawing area.
- **Step 2, palm rejection and Settings → Writing (2026-11-29):** done. `input/palm-rejection.ts` (all four rules,
  tested), `input/gestures.ts` (fingers scroll or zoom only after moving deliberately: 10 px, both the same way, or
  the distance changing), `input/input-pipeline.ts` (palm rejection → router → contact log, the hold-back timer;
  `engine.ts` got smaller). The overlay shows each decision with the rule's name. Menu → Writing: pen-first mode
  (automatic / on / off), "Wait for the pen" (0–300 ms, standard 120), "Palm size" (60–300 px, standard 120),
  "Ignore touches next to the writing hand", "Back to the standard"; all per device (`inkDeviceStore.ts`).
  Differences from the plan: a new file `input-pipeline.ts`, and one finger also waits for 10 px of movement before
  it scrolls (the plan only said so for two fingers; it keeps a tap's wobble from moving the page). `Choice` (radio
  group) moved to `shared/` for both settings dialogs. Also fixed: the laser test that failed on CI because the
  trail could fade before the check.
- **iPad test 2 (owner, 2026-11-29):** the 120 ms wait before finger scrolling and taps was **clearly noticeable**
  ("it felt better before"); the 1.5 s writing-hand zone felt **too long**; the long-press menu is gone ✅.
  Owner's choices: (1) **act at once, take back**: touches scroll at once and are on probation for 120 ms; if the
  pen comes meanwhile, the scroll is taken back (the view jumps back) and the touch is ignored. One finger scrolls
  at once again (no 10 px wait; two fingers keep the deliberate-movement rule). Rejected: a shorter wait (still
  late), or no wait on the iPad (Android and Windows tablets would lose the rule). (2) The writing-hand time is
  **adjustable**: standard 0.5 s, slider 0–2 s in Menu → Writing. Done the same evening (setting renamed
  `takeBackMs`; `handZoneMs` added). - **iPad test 2b (owner, 2026-11-29):** fingers immediate again ✅, the jump back is fine ✅; 0.5 s after writing
  still a little long → standard **0.3 s**. **Step 2 is finished.** Next: step 3 (device database and outbox).
- **Step 3, device database and outbox (2026-12-14):** done. `apps/web/src/local/`: `database.ts` (Dexie, one
  database per user, tables `outbox`, `pages`, `tree`), `outbox.ts` (written before sending, in order; memory-only
  fallback), `page-cache.ts` (pages and tree), `device.ts` (open after login, `navigator.storage.persist()`, the
  `online` event, delete on logout). The page saver keeps its logic but its waiting changes live in the outbox; it
  sends what is left from before a reload. Status: "Saved", "Saving…", "**Saved on device**" (offline; the full
  sentence "Offline: saved on this device" is the tooltip, so the iPad toolbar keeps its two rows), "Retrying…".
  Logging out with changes waiting asks ("Log out anyway"). Differences from the plan: a fifth file `device.ts`; the
  visible offline text is shorter than planned (see above); a 401 now keeps changes waiting instead of dropping
  them (an expired session would have lost ink); the close-tab warning stays only for changes not yet on the device.
  Tests: Vitest with fake-indexeddb (outbox order across a reload, removal, 401, logout, page and tree copies, one
  database per user), browser tests `tests/e2e/offline.spec.ts`. **Next: step 4** (service worker and manifest).
- **Step 4, service worker and manifest (2026-12-14):** done. Our own service worker
  (`apps/web/src/service-worker/`: `sw.ts`, `rules.ts`, own `tsconfig.json` for the worker's types) and a small Vite
  plugin (`apps/web/scripts/service-worker-build.ts`) that lists the built files and versions them; no new
  dependency. "New version of Lemmaboard ready · Reload" at the top (`app/UpdateBanner.tsx`). Web app manifest with
  the light icons (192, 512; manifests cannot switch icons for dark mode). The app starts offline for the user last
  logged in on the device. Also, after CI failed on step 3: organising changes always try at once (offline: "Not
  saved: Lemmaboard cannot be reached") instead of being held by React Query, which on some browsers also kept the
  ink waiting ("Saving…" for ever); the device database gets 3 s to open (Safari's IndexedDB can hang); "page
  opened" says nothing offline; two iPad-size tests wait for the paper/laser to be drawn instead of measuring once.
  Tests: `rules.test.ts`, `service-worker-build.test.ts`, browser tests for starting offline, the update message
  and the manifest. **Next: owner's test 3** (`docs/phase-3c-testing.md`), then **step 5** (sync).
  - After CI on step 4: real WebKit showed "New version ready" on the very first visit (fixed: only an update when a
    version was already active as the download started), and with a service worker WebKit's requests bypass
    Playwright's `page.route`, so the browser tests block service workers except in the tests about them.
- **Owner's test 3 (2026-12-14):** writing, browsing and logging out offline ✅. Reopening offline failed because the
  iPad used `http://192.168.30.188:8100` (service workers need HTTPS): to be retested over the HTTPS address. Offline,
  pages with nothing waiting said "Saved": now **"Offline"** (`api/connection.ts`: the server counts as unreachable
  after a failed request or the browser's offline event, reachable after any answer). The writing-hand rule ignored a
  scroll started straight after writing: as intended (owner's answer). The palm now shows (208 × 208 px) and is
  ignored as palm-sized.
