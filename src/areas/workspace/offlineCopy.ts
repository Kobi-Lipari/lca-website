// src/areas/workspace/offlineCopy.ts
//
// The last good copy of an event, kept on the director's device after every
// successful load: the tournament, roster, games and directors the console
// shows, and the rating report once it has been built. When a load fails
// (no signal at the venue), the console opens this copy with a banner that
// says when it was taken. Nothing here calls the network.
//
// A copy belongs to the signed-in user who loaded it: another user on the same
// browser never sees it. It lives in IndexedDB only (never localStorage) and is
// not kept at all above a size cap.
import { copyStore, type RecordStore } from './deviceStore'

/** Over this many characters of JSON a copy is not kept. */
export const OFFLINE_COPY_MAX_CHARS = 2_000_000

export interface OfflineCopy<T, R = unknown> {
  /** When the server last answered, as an instant. */
  savedAt: string
  data: T
  report: R | null
}

export const copyKey = (userId: string, eventId: string) => `copy:${userId}:${eventId}`

function isCopy(value: unknown): value is OfflineCopy<unknown> {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  return typeof v.savedAt === 'string' && !!v.data && typeof v.data === 'object'
}

export async function loadOfflineCopy<T, R = unknown>(userId: string, eventId: string, store: RecordStore = copyStore()): Promise<OfflineCopy<T, R> | null> {
  try {
    const key = copyKey(userId, eventId)
    const hit = (await store.list(key)).find((r) => r.key === key)
    if (!hit) return null
    const value: unknown = JSON.parse(hit.value)
    return isCopy(value) ? (value as OfflineCopy<T, R>) : null
  } catch {
    return null
  }
}

/** How a keep went: it was stored, it was over the size cap and skipped, or this device refused it. */
export type KeepResult = 'saved' | 'too-big' | 'failed'

/**
 * Keeps `data` as the event's offline copy, with the report already held unless a new one is given. The console's own
 * keeping ignores the answer (the copy is a convenience); "Get ready for offline" reads it, and reads the copy back.
 */
export async function saveOfflineCopy<T, R>(userId: string, eventId: string, data: T, report?: R | null, now = new Date(), store: RecordStore = copyStore()): Promise<KeepResult> {
  try {
    const held = report === undefined ? await loadOfflineCopy<T, R>(userId, eventId, store) : null
    const copy: OfflineCopy<T, R> = { savedAt: now.toISOString(), data, report: report === undefined ? (held?.report ?? null) : report }
    const text = JSON.stringify(copy)
    if (text.length > OFFLINE_COPY_MAX_CHARS) return 'too-big'
    return (await store.put(copyKey(userId, eventId), text)).persisted ? 'saved' : 'failed'
  } catch {
    return 'failed'
  }
}

/** Keeps the rating report with the event's copy, leaving the rest as it was. */
export async function saveOfflineReport<R>(userId: string, eventId: string, report: R, store: RecordStore = copyStore()): Promise<KeepResult> {
  try {
    const held = await loadOfflineCopy<unknown, R>(userId, eventId, store)
    if (!held) return 'failed'
    const text = JSON.stringify({ ...held, report })
    if (text.length > OFFLINE_COPY_MAX_CHARS) return 'too-big'
    return (await store.put(copyKey(userId, eventId), text)).persisted ? 'saved' : 'failed'
  } catch {
    return 'failed'
  }
}
