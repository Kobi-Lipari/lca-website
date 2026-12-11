// src/areas/workspace/offlineApp.ts
//
// The app half of "works with no signal": registering the console's small
// service worker (public/console-sw.js) and fetching ahead of time every route
// file the console and the print pages will want, so a reload with no signal
// opens them. See docs/offline-console.md.

export type WorkerState = 'unsupported' | 'not-registered' | 'installing' | 'waiting' | 'ready'

/** The build the page is running, taken from the entry script's own file name (it changes with every build). */
export function buildIdOf(doc: Pick<Document, 'querySelectorAll'> | null = typeof document === 'undefined' ? null : document): string {
  const scripts = doc ? [...doc.querySelectorAll('script[type="module"][src]')] : []
  for (const s of scripts) {
    const m = /\/assets\/([^/?#]+)\.js/.exec(s.getAttribute('src') ?? '')
    if (m) return m[1]
  }
  return 'dev'
}

export function workerUrl(build: string, extraRoutes: readonly string[] = []): string {
  const q = new URLSearchParams({ v: build })
  if (extraRoutes.length > 0) q.set('routes', extraRoutes.join(','))
  return `/console-sw.js?${q.toString()}`
}

/**
 * Registers the worker. It does nothing where the browser has none, and it never throws: the console works the
 * same without it. A new release's worker waits until the tabs running the old one are closed.
 */
export async function registerConsoleWorker(extraRoutes: readonly string[] = [], nav: Pick<Navigator, 'serviceWorker'> | null = typeof navigator === 'undefined' ? null : navigator): Promise<WorkerState> {
  try {
    if (!nav || !('serviceWorker' in nav) || !nav.serviceWorker) return 'unsupported'
    await nav.serviceWorker.register(workerUrl(buildIdOf(), extraRoutes), { scope: '/' })
    return await workerState(nav)
  } catch {
    return 'not-registered'
  }
}

/** Where the worker stands: ready means it is active and this page runs under it. */
export async function workerState(nav: Pick<Navigator, 'serviceWorker'> | null = typeof navigator === 'undefined' ? null : navigator): Promise<WorkerState> {
  try {
    if (!nav || !('serviceWorker' in nav) || !nav.serviceWorker) return 'unsupported'
    const reg = await nav.serviceWorker.getRegistration('/')
    if (!reg) return 'not-registered'
    if (reg.waiting) return 'waiting'
    if (reg.installing) return 'installing'
    if (reg.active && nav.serviceWorker.controller) return 'ready'
    return reg.active ? 'waiting' : 'installing'
  } catch {
    return 'not-registered'
  }
}

/** Waits (up to `ms`) for the worker to be ready; answers where it stands. */
export async function waitForWorker(ms = 15_000, nav: Pick<Navigator, 'serviceWorker'> | null = typeof navigator === 'undefined' ? null : navigator): Promise<WorkerState> {
  const until = Date.now() + ms
  let state = await workerState(nav)
  while ((state === 'installing' || state === 'waiting') && Date.now() < until) {
    await new Promise((r) => setTimeout(r, 250))
    state = await workerState(nav)
  }
  return state
}

/** What a route file that could not be loaded is called in the checklist: "Could not load: Print pages". */
export const CHUNK_FAILED = 'Could not load'

export interface ChunkResult { name: string; ok: boolean }

/** Every file under /assets/ this page has loaded so far, from the browser's own record of them. */
export function loadedAssetUrls(perf: Pick<Performance, 'getEntriesByType'> | null = typeof performance === 'undefined' ? null : performance): string[] {
  try {
    const names = (perf?.getEntriesByType('resource') ?? []).map((e) => e.name)
    return [...new Set(names.filter((n) => /\/assets\/[^/?#]+\.(js|css)(\?|$)/.test(n)))]
  } catch {
    return []
  }
}

/**
 * Loads the route files, then asks for every file under /assets/ this page holds once more, so the worker (which
 * must already be controlling the page) stores them: a file this page loaded before the worker took over is in the
 * browser's memory but not in the worker's store, and a reload with no signal would miss it.
 */
/** The names of the route files the console and the print pages use, in the order they are loaded. */
export const CONSOLE_CHUNK_NAMES = ['Event console', 'Print pages', 'Hall TV', 'Pairings', 'Standings'] as const

/** Loads each of those route files, each in its own try: a file that is gone is named, not thrown. */
export async function loadRouteFiles(): Promise<ChunkResult[]> {
  const out: ChunkResult[] = []
  const done = (name: string, ok: boolean) => { out.push({ name, ok }) }
  try { await import('@/pages/TournamentManagePage'); done('Event console', true) } catch { done('Event console', false) }
  try { await import('@/pages/TournamentPrintPage'); done('Print pages', true) } catch { done('Print pages', false) }
  try { await import('@/pages/TournamentTvPage'); done('Hall TV', true) } catch { done('Hall TV', false) }
  try { await import('@/pages/TournamentPairingsPage'); done('Pairings', true) } catch { done('Pairings', false) }
  try { await import('@/pages/TournamentStandingsPage'); done('Standings', true) } catch { done('Standings', false) }
  return out
}

export async function preloadConsoleChunks(
  load: () => Promise<ChunkResult[]> = loadRouteFiles,
  fetchFile: (url: string) => Promise<unknown> = (u) => fetch(u),
  assets: () => string[] = loadedAssetUrls,
): Promise<ChunkResult[]> {
  const out = await load()
  await Promise.all(assets().map((u) => Promise.resolve(fetchFile(u)).catch(() => undefined)))
  return out
}
