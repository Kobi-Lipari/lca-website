// src/lib/reloadOnStaleChunk.ts
//
// A tab left open across a deploy recovers by itself. Such a tab still asks
// for the site's pages and editors by the file names of the build it first
// loaded, and a deploy replaces those files, so the next page or editor it
// opens fails to load. When that happens the build loader fires the
// 'vite:preloadError' event on window; left alone, the error reaches the
// "Something went wrong" screen of ErrorBoundary.
//
// This guard answers the event by reloading the page once, which loads the
// new build. A mark in sessionStorage (this tab only) records the reload, and
// while it is set the guard steps aside: the next failure reaches the error
// screen as before, so a file that fails for any other reason can never start
// a loop of reloads. The guard never clears the mark. When storage cannot be
// read or written (a private window, blocked site data) it steps aside as
// well, since it could not keep the reload to once.
//
// A stylesheet the loader could not load is not the guard's to answer. The
// looks' stylesheets are the only ones a page asks for on demand, and
// src/lib/scopeStylesheets.ts, which asks for them, tries once more and then
// draws the page without one, so such a failure never reaches the error
// screen. The loader names a stylesheet it could not load in its error's
// message, and the guard leaves that event as it is.
//
// Three imports are not loaded through lazy() but awaited inside a try of
// their own (the third, the sign-in library in src/lib/authClient.ts, throws
// its own words when it cannot be fetched). The first two are: the
// governance documents' file reader, in handleFile of
// src/areas/governance/components/GovernanceDocuments.tsx, and the scanner's
// decoder, which src/lib/scanner/decodeInBackground.ts loads on demand only
// in a browser without Web Workers. The one reload comes before that
// handler's catch, which then meets a TypeError, since the loader answers
// with nothing, in place of the load error; and the reload replaces the
// page, with whatever its open form or scan held.
//
// A reload can land while the deploy is still going out, when the new page
// names files that are not served yet. So the page the reload brought, if a
// file fails there too within a minute, waits RETRY_DELAY_MS and reloads one
// more time, unless the visitor has moved on to another address. That second
// reload has a mark of its own, so a tab never reloads more than twice.
//
// This guard runs only once the app's own files have loaded. When one of those
// is missing the page stays blank, and the small script in index.html applies
// the same two reloads, with the same two marks.
//
// With no signal it steps aside and spends neither mark, so the page stays in
// the site: the error screen says to check the connection.
//
// No switch governs it. What a visitor sees changes only when a file fails
// to load, and only through the one reload in a tab: a stale tab mends
// itself, and the two handlers above meet the reload as
// set out here. src/main.tsx calls it before the app is drawn. Its window,
// storage and reload are passed in, so a test can drive it without a browser.

/** The event the build loader fires on window when a page's file fails to load. */
export const PRELOAD_ERROR_EVENT = 'vite:preloadError'

/** The sessionStorage key that marks a tab as already reloaded once. */
export const STALE_RELOAD_KEY = 'lca-stale-reload'

/** The sessionStorage key that holds when the first reload was asked for, and 'done' once the delayed second one has been. */
export const STALE_RETRY_KEY = 'lca-stale-retry'

/** How long the second reload waits, for a deploy to finish going out. */
export const RETRY_DELAY_MS = 15_000

/** How soon after the first reload a failure counts as the same deploy. */
export const RETRY_WINDOW_MS = 60_000

/** How the build loader's message for a stylesheet it could not load begins. */
export const STYLESHEET_FAILURE = 'Unable to preload CSS'

/** The parts of a window used here: somewhere to listen for the event. */
export interface EventSourceLike {
  addEventListener(type: string, listener: (event: Event) => void): void
}

/** The parts of sessionStorage used here. */
export interface MarkStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** True when the loader's event is about a stylesheet: its payload is the loader's error naming one. */
function forStylesheet(event: Event): boolean {
  const payload = (event as Event & { payload?: unknown }).payload
  return payload instanceof Error && payload.message.startsWith(STYLESHEET_FAILURE)
}

/** True only when the browser knows it has no connection. */
function offline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

/** What the second reload needs: a timer, a clock and the address now. */
export interface Retry {
  later(run: () => void, ms: number): void
  now(): number
  address(): string
}

const browserRetry: Retry = {
  later: (run, ms) => { setTimeout(run, ms) },
  now: () => Date.now(),
  address: () => (typeof window === 'undefined' ? '' : window.location.href),
}

/**
 * Listens on `win` for the build loader's event. The first time a script
 * fails to load with no mark set, the guard sets the mark, keeps the error
 * from being thrown and reloads the page. On the page that reload brought, a
 * failure within RETRY_WINDOW_MS goes on to the error screen and the guard
 * asks for one more reload after RETRY_DELAY_MS. Otherwise, or when storage
 * throws, it does nothing; a stylesheet's failure it always leaves to the code
 * that asked for it.
 *
 * `getStorage` is a function, not the storage itself, because some browsers
 * throw on the mere mention of window.sessionStorage when site data is
 * blocked; calling it inside the guard keeps that from stopping the page.
 */
export function reloadOnStaleChunk(
  win: EventSourceLike = window,
  getStorage: () => MarkStorage = () => window.sessionStorage,
  reload: () => void = () => window.location.reload(),
  retry: Retry = browserRetry,
): void {
  // Set once this page has asked for a reload, so a second file failing on the same page spends nothing.
  let asked = false
  win.addEventListener(PRELOAD_ERROR_EVENT, (event) => {
    // With no signal a reload would leave the site for the browser's offline page: the failure goes on to the error screen.
    if (asked || event.defaultPrevented || forStylesheet(event) || offline()) return
    try {
      const storage = getStorage()
      if (storage.getItem(STALE_RELOAD_KEY) !== null) {
        const first = Number(storage.getItem(STALE_RETRY_KEY))
        if (!first || retry.now() - first >= RETRY_WINDOW_MS) return
        storage.setItem(STALE_RETRY_KEY, 'done')
        asked = true
        const from = retry.address()
        retry.later(() => { if (retry.address() === from && !offline()) reload() }, RETRY_DELAY_MS)
        return
      }
      storage.setItem(STALE_RELOAD_KEY, '1')
      storage.setItem(STALE_RETRY_KEY, String(retry.now()))
    } catch {
      return
    }
    asked = true
    event.preventDefault()
    reload()
  })
}
