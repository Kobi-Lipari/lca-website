// src/lib/authClient.ts
//
// Loads the sign-in library (src/lib/supabase.ts and the client it builds)
// only when it is needed, so a page that needs no session paints without
// waiting for it. This file imports nothing from the library itself: the
// library's own module is reached through import() alone.
//
// When it is needed: a stored session or a sign-in link's markers in the
// address (mayHaveSession), or the first action that must talk to the
// library (signing in, signing up, a call that sends the session's token).
// A visitor with neither is known to be signed out without the library,
// which then loads after the page has settled (afterSettled).
import type { SupabaseClient } from '@supabase/supabase-js'
import { FEATURES } from '@/lib/features'

let loaded = false
let pending: Promise<SupabaseClient> | null = null
let created: SupabaseClient | null = null
const createdWaiters: Array<(client: SupabaseClient) => void> = []

/**
 * Whether this browser may hold a session, or be arriving with one: the
 * library keeps its session in localStorage under a name that starts with
 * "sb-", and a sign-in, recovery or confirmation link carries tokens, a
 * code or an error in the address, which only the library reads. When this
 * is false the visitor is signed out and nothing has to be asked of the
 * library to know it.
 */
export function mayHaveSession(): boolean {
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      if (localStorage.key(i)?.startsWith('sb-')) return true
    }
  } catch {
    // Storage that cannot be read: ask the library, as before.
    return true
  }
  const hash = location.hash
  if (/(^|[#&])(access_token|refresh_token|error|error_code|error_description|type)=/.test(hash)) return true
  if (/[?&](code|token_hash|error|error_code|error_description)=/.test(location.search)) return true
  return false
}

/**
 * Whether this visitor is known to be signed out without the library: the
 * lazyAuth switch is on and mayHaveSession says no. With the switch off it
 * is always false, so the library loads with the page as it always has.
 */
export function knownSignedOut(): boolean {
  return FEATURES.lazyAuth && !mayHaveSession()
}

/** Whether the library's module has been fetched and has built its client. */
export function authClientLoaded(): boolean {
  return loaded
}

/**
 * Runs the callback in the same turn that builds the client, or at once if
 * it is built already. The listener the site registers for sign-in events
 * must be in place before the library finishes starting up, or it would
 * miss the event a sign-in link raises; src/lib/supabase.ts calls
 * clientCreated the moment it has built the client for exactly this.
 */
export function whenClientCreated(callback: (client: SupabaseClient) => void): void {
  if (created) callback(created)
  else createdWaiters.push(callback)
}

/** Called by src/lib/supabase.ts as soon as it has built the client. */
export function clientCreated(client: SupabaseClient): void {
  created = client
  loaded = true
  for (const waiter of createdWaiters.splice(0)) waiter(client)
}

/**
 * The one place the library is fetched. A tab left open across a deploy
 * meets the one stale-tab reload first (src/lib/reloadOnStaleChunk.ts); the
 * words below are what a caller sees when the file cannot be fetched and the
 * page is not reloaded.
 */
async function fetchLibrary(): Promise<SupabaseClient> {
  try {
    const library = await import('@/lib/supabase')
    return library.supabase
  } catch {
    throw new Error('Sign-in could not be loaded. Check your connection and try again.')
  }
}

/** Fetches the library once, and returns its client. */
export function loadAuthClient(): Promise<SupabaseClient> {
  if (!pending) {
    pending = fetchLibrary()
    pending.catch(() => {
      pending = null
    })
  }
  return pending
}

/** Runs the callback once the page has loaded and the browser is idle (or after a short wait, where idling is not offered). */
export function afterSettled(callback: () => void): () => void {
  let done = false
  let idleHandle: number | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  const run = () => {
    if (done) return
    done = true
    callback()
  }
  const schedule = () => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number }
    // A short wait first, so the library's file does not take the line from the page's own files and first data.
    timer = setTimeout(() => {
      if (typeof w.requestIdleCallback === 'function') idleHandle = w.requestIdleCallback(run, { timeout: 4000 })
      else run()
    }, 2000)
  }
  if (document.readyState === 'complete') schedule()
  else window.addEventListener('load', schedule, { once: true })
  return () => {
    done = true
    window.removeEventListener('load', schedule)
    if (idleHandle !== null) (window as Window & { cancelIdleCallback?: (h: number) => void }).cancelIdleCallback?.(idleHandle)
    if (timer !== null) clearTimeout(timer)
  }
}
