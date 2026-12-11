# Working with no signal: the director console

This describes what the console keeps on a director's device, what a reload with no signal does, and how the
sign-in session behaves over a long day. Everything here is behind the `consoleOutbox` switch in
`src/lib/features.ts`.

## What is kept on the device

| What | Where | Kept for |
| --- | --- | --- |
| Results and check-ins not yet uploaded (the outbox) | IndexedDB and localStorage, one record per change | until the server has them; a refused or conflicting change stays until the director settles it |
| The event as last loaded (entries, ratings, games, directors, rating report) | IndexedDB only, 2 MB cap | until the next good load replaces it |
| What the print pages draw from (the live answer and the event page answer) | IndexedDB only | until the next good load |
| The last "Get ready for offline" result | IndexedDB | until run again |
| The event file made when a round closed | IndexedDB | the latest round only |
| The signed-in person's profile | localStorage, one key | replaced at each load, removed at sign-out |
| The app itself (page, scripts, route files) | the browser's cache store, one per release | until a newer release takes over |

Every record is keyed by the signed-in user. Another person signing in on the same browser sees none of it and
uploads none of it; it stays on the device, untouched, until its owner signs in again. Nothing is cleared after an
event.

## Get ready for offline (the day before)

The console's "Get ready for offline" button fetches and stores the event, its entries and their ratings, the games and
standings, the data the print pages draw from and the rating report's inputs (this last one is optional: it cannot be
built before games are played). It loads every route file the console and print pages use, then checks that the
offline app is installed and controlling the page. It answers "Ready, saved 6:42 PM, 23 players" or lists exactly
what is missing and what to do. Running it again is always safe.

## The service worker (`public/console-sw.js`)

- It exists so that a reload with no signal still opens the console, the print pages and the hall TV address, which then
  draw from the copy above.
- It answers only same-origin GET requests. Requests to `/api/`, every write, and every other origin (the sign-in
  service, fonts) go straight to the network and are never cached or answered by it.
- It answers a page request only for `/admin/tournaments/<id>`, `/tournaments/<id>/print`, `/tv`, `/pairings` and
  `/standings`. Network first, with a four second wait; when the network fails or is too slow, the stored app shell opens.
  Files under `/assets/` come from the store first.
- Each release has a store of its own, named for the build. A new release's worker installs, then **waits**: there is no
  `skipWaiting`, so it takes over only when every tab running the old one is closed. A release never swaps the app under
  an event that is running. The old store is deleted when the new one takes over.
- The hall TV page opens offline but draws from the live answer, which the console does not yet keep a TV-specific copy of;
  it shows the last live answer the device kept for print.

## The sign-in session over a long day

The sign-in library keeps its session in the browser and renews the access token (about an hour) by itself while a
signal is there. With no signal:

1. The token cannot be renewed. Requests to the server get 401 or 403. The outbox treats both as "keep everything":
   nothing is dropped, nothing is cleared, and the band says "Sign in again to upload; your results are safe on this device".
2. A reload offline would normally show the page a "no session" answer and send the director to the sign-in page. With
   `consoleOutbox` on, if the library still has the person's stored session, the page runs as that person from the
   profile it last loaded, so the console opens from the offline copy and results keep being entered. This cannot sign
   anyone in: the server still decides, and every upload waits for a real session.
3. When the signal returns, the library renews the session by itself (it checks about every thirty seconds while the tab
   is visible), the page picks up the new session, and the outbox uploads on the `online` event, on tab focus and on its
   own timer.
4. If the stored session is gone (the refresh token expired or was revoked, or the person signed out), the page asks for a
   sign-in. The outbox is untouched: after signing in as the same person it uploads as before.

Signing out never deletes the outbox.

## What is not covered

- The pairing engine runs on the server; pairing, colour swaps and finishing the event need a signal.
- Issue notes are not built (there is no notes API).
- A browser with no service worker support keeps the console working as long as the page stays open.

## Updating the offline app

A new release's worker installs and then **waits**; it takes over only when every tab running the old one is closed, so a
release never changes the app under an event that is running. To force an update an organizer has two ways:

1. Close every tab of the site on the device (the console, print and TV pages included) and open the console again with a
   signal. The new version takes over on that load.
2. In the console's Get ready for offline panel, **Update now** appears when a newer version is waiting, nothing waits to
   upload and no event is under way (its status is not Active). It makes the waiting version take over and reloads the page.
   It is never offered while results wait to upload or while the event is Active.

## Switching it off

With `consoleOutbox` off (the shipped state), every page load asks each registration of `/console-sw.js` to retire, unregisters
it and deletes the worker's stores (`lca-console-shell-*`), once per load; if a registration cannot be removed, the page
registers `/console-sw.js?kill=1`, a version that takes over at once, deletes the stores and unregisters itself. The kept
copies and the outbox in IndexedDB and localStorage are not deleted by this.

## Signing out

Sign-out always works with or without a signal: it ends the session on the server when it can, ends it on this device
otherwise, and in every case removes the library's stored session and the kept profile and shows the signed-out page,
saying nothing alarming. The outbox and the per-user copies stay on the device and are not cleared.

## How "Get ready" checks itself

Each copy it saves (event, live answer, print answer, report) is read back from the device and its size compared with
what was written; every route file it loads and the app page are looked up in the worker's store; and a copy skipped for
being over 2 million characters, or refused by a full device, is listed as missing by name. "Ready" is said only when every
required item checks out. The kept sign-in profile expires after 36 hours.
