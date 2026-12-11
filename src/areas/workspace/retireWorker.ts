// src/areas/workspace/retireWorker.ts
//
// The console switch (consoleOutbox) is off: take the offline app worker back out. A visitor may still hold the
// worker from when the switch was on, and it would go on answering the console, print and TV addresses from its store.
// main.tsx calls this once per page load while the switch is off, and nothing else imports it, so the main bundle holds
// this file and not the rest of the offline app.
const WORKER_SCOPE = '/'

/** Registrations of the console's worker on this page's site. */
async function consoleRegistrations(nav: Pick<Navigator, 'serviceWorker'> | null): Promise<ServiceWorkerRegistration[]> {
  if (!nav || !('serviceWorker' in nav) || !nav.serviceWorker) return []
  const all = await nav.serviceWorker.getRegistrations()
  return all.filter((r) => [r.active, r.waiting, r.installing].some((w) => w && /\/console-sw\.js/.test(w.scriptURL)))
}

/**
 * The console switch is off: this page's visitor may still hold the worker from when it was on. Once per page load,
 * each registration is told to retire (it deletes its stores and unregisters itself), is unregistered from here too,
 * and the worker's stores are deleted. If a registration cannot be removed, the killer version of the worker (?kill=1) replaces it.
 * Never throws.
 */
export async function retireConsoleWorker(
  nav: Pick<Navigator, 'serviceWorker'> | null = typeof navigator === 'undefined' ? null : navigator,
  cacheStore: Pick<CacheStorage, 'keys' | 'delete'> | null = typeof caches === 'undefined' ? null : caches,
): Promise<{ retired: number }> {
  let retired = 0
  try {
    for (const reg of await consoleRegistrations(nav)) {
      try { (reg.active ?? reg.waiting ?? reg.installing)?.postMessage({ type: 'retire' }) } catch { /* the unregister below still goes */ }
      const gone = await reg.unregister().catch(() => false)
      if (gone) retired += 1
      else await nav?.serviceWorker.register(`/console-sw.js?kill=1`, { scope: WORKER_SCOPE }).catch(() => undefined)
    }
  } catch { /* nothing to retire */ }
  try {
    for (const name of (await cacheStore?.keys()) ?? []) if (name.startsWith('lca-console-shell-')) await cacheStore?.delete(name)
  } catch { /* nothing to delete */ }
  return { retired }
}

