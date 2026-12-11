// src/areas/workspace/flushLock.ts
//
// Only one tab at a time uploads the console's outbox. Web Locks where the
// browser has them; otherwise a short election over a BroadcastChannel (a tab
// that is uploading answers any other tab's claim with "held"); and where
// neither exists the tab simply goes ahead, as nothing else can be told of.
// Sending a change twice is harmless (the server checks what it expects), so
// the election only has to make a clash rare.

export type FlushLock = <T>(run: () => Promise<T>) => Promise<{ ran: true; value: T } | { ran: false }>

const NAME = 'lca-console-outbox-flush'

export function webLocksLock(locks: LockManager): FlushLock {
  return async (run) => {
    const out = await locks.request(NAME, { ifAvailable: true }, async (lock) => (lock ? { ran: true as const, value: await run() } : { ran: false as const }))
    return out as { ran: true; value: Awaited<ReturnType<typeof run>> } | { ran: false }
  }
}

export function channelLock(open: () => BroadcastChannel, waitMs = 150): FlushLock {
  let holding = false
  let channel: BroadcastChannel | null = null
  return async (run) => {
    if (holding) return { ran: false }
    channel ??= (() => {
      const c = open()
      c.onmessage = (e: MessageEvent) => { if (holding && (e.data as { t?: string } | null)?.t === 'claim') c.postMessage({ t: 'held' }) }
      return c
    })()
    const c = channel
    const heard = await new Promise<boolean>((resolve) => {
      const on = (e: MessageEvent) => { if ((e.data as { t?: string } | null)?.t === 'held') done(true) }
      const timer = setTimeout(() => done(false), waitMs)
      const done = (v: boolean) => { clearTimeout(timer); c.removeEventListener('message', on); resolve(v) }
      c.addEventListener('message', on)
      c.postMessage({ t: 'claim' })
    })
    if (heard) return { ran: false }
    holding = true
    try { return { ran: true, value: await run() } } finally { holding = false }
  }
}

/** This page's lock, from what the browser has. */
export function browserFlushLock(): FlushLock {
  try {
    if (typeof navigator !== 'undefined' && navigator.locks) return webLocksLock(navigator.locks)
  } catch { /* fall through */ }
  try {
    if (typeof BroadcastChannel !== 'undefined') return channelLock(() => new BroadcastChannel(NAME))
  } catch { /* fall through */ }
  let holding = false
  return async (run) => {
    if (holding) return { ran: false }
    holding = true
    try { return { ran: true, value: await run() } } finally { holding = false }
  }
}
