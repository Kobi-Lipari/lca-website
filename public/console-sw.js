// public/console-sw.js
//
// The director console's service worker. It does one job: with no signal, a
// reload of the console, the print pages or the hall TV still opens the app,
// which then draws from the copy of the event kept on the device
// (src/areas/workspace/offlineCopy.ts, printCopy.ts).
//
// Scope, on purpose, is small:
// - Only same-origin GET requests are ever answered here. Sign-in (the
//   sign-in service is another origin), every /api request, and every write
//   go straight to the network and are never cached.
// - A page is answered here only for the console, print, hall TV, pairings and
//   standings addresses (and any the page names in ?routes= when it registers,
//   which only the accessibility test build does). Other pages are the
//   browser's own.
// - The app shell (the page's HTML and the files it names under /assets/) is
//   stored at install under a name made from the build (?v= when the page
//   registers), so each release has its own store. Lazy route files are stored as they are fetched
//   (the console asks for them all ahead of time, in "Get ready for offline").
// - There is no skipWaiting: a new version waits until every tab running the
//   old one is closed, so a release never swaps the app under a live event.
//   Old stores are deleted when the new version takes over.
'use strict'

const PREFIX = 'lca-console-shell-'
const SHELL_URL = '/'
const NETWORK_WAIT_MS = 4000
const params = new URL(self.location.href).searchParams
const extra = (params.get('routes') || '').split(',').filter(Boolean)
// Each release has a store of its own, named for the build the page that registered this worker was running.
const STORE = PREFIX + (params.get('v') || 'dev').replace(/[^a-z0-9._-]/gi, '')

const ROUTES = [
  /^\/admin\/tournaments\/[^/]+\/?$/,
  /^\/tournaments\/[^/]+\/(print|tv|pairings|standings)\/?$/,
  ...extra.map((p) => new RegExp(`^${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/?$`)),
]
const isRoute = (path) => ROUTES.some((r) => r.test(path))

async function currentStore() {
  return caches.open(STORE)
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const response = await fetch(SHELL_URL, { cache: 'reload' })
    if (!response.ok) throw new Error(`The app shell answered ${response.status}`)
    const html = await response.clone().text()
    const files = [...new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]))]
    const store = await caches.open(STORE)
    await store.put(SHELL_URL, response)
    await Promise.all(files.map(async (f) => {
      const r = await fetch(f)
      if (!r.ok) throw new Error(`${f} answered ${r.status}`)
      await store.put(f, r)
    }))
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Only this release's store is kept; the older ones go now that nothing runs from them.
    for (const n of await caches.keys()) if (n.startsWith(PREFIX) && n !== STORE) await caches.delete(n)
    await self.clients.claim()
  })())
})

async function shell() {
  return (await currentStore()).match(SHELL_URL)
}

async function navigate(request) {
  let timer
  try {
    const net = await Promise.race([
      fetch(request),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('slow')), NETWORK_WAIT_MS) }),
    ])
    if (net.ok || net.status < 500) return net
  } catch { /* no signal, or too slow: the stored shell opens instead */ } finally { clearTimeout(timer) }
  return (await shell()) || fetch(request)
}

async function asset(request) {
  const store = await currentStore()
  const hit = await store.match(request)
  if (hit) return hit
  const net = await fetch(request)
  if (net.ok) store.put(request, net.clone()).catch(() => undefined)
  return net
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return
  if (request.mode === 'navigate') {
    if (isRoute(url.pathname)) event.respondWith(navigate(request))
    return
  }
  if (url.pathname.startsWith('/assets/')) event.respondWith(asset(request))
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'version') {
    if (event.source) event.source.postMessage({ type: 'version', store: STORE })
  }
})
