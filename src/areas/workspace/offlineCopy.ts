// src/areas/workspace/offlineCopy.ts
//
// The last good copy of an event, kept on the director's device after every
// successful load: the tournament, roster, games and directors the console
// shows, and the rating report once it has been built. When a load fails
// (no signal at the venue), the console opens this copy with a banner that
// says when it was taken. Nothing here calls the network.
import { deviceStore, type DeviceStore } from './deviceStore'

export const OFFLINE_COPY_PREFIX = 'lca.console.copy.'

export interface OfflineCopy<T, R = unknown> {
  /** When the server last answered, as an instant. */
  savedAt: string
  data: T
  report: R | null
}

const keyFor = (eventId: string) => `${OFFLINE_COPY_PREFIX}${eventId}`

function isCopy(value: unknown): value is OfflineCopy<unknown> {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  return typeof v.savedAt === 'string' && !!v.data && typeof v.data === 'object'
}

/** Keeps `data` (and, if given, the report) as the event's offline copy. A failed write is ignored. */
export async function saveOfflineCopy<T, R>(eventId: string, data: T, report?: R | null, now = new Date(), store: DeviceStore = deviceStore()): Promise<void> {
  try {
    const held = report === undefined ? await loadOfflineCopy<T, R>(eventId, store) : null
    const copy: OfflineCopy<T, R> = { savedAt: now.toISOString(), data, report: report === undefined ? (held?.report ?? null) : report }
    await store.set(keyFor(eventId), JSON.stringify(copy))
  } catch { /* nothing to do: the copy is a convenience */ }
}

/** Keeps the rating report with the event's copy, leaving the rest as it was. */
export async function saveOfflineReport<R>(eventId: string, report: R, store: DeviceStore = deviceStore()): Promise<void> {
  try {
    const held = await loadOfflineCopy<unknown, R>(eventId, store)
    if (!held) return
    await store.set(keyFor(eventId), JSON.stringify({ ...held, report }))
  } catch { /* ignored */ }
}

export async function loadOfflineCopy<T, R = unknown>(eventId: string, store: DeviceStore = deviceStore()): Promise<OfflineCopy<T, R> | null> {
  try {
    const text = await store.get(keyFor(eventId))
    if (!text) return null
    const value: unknown = JSON.parse(text)
    return isCopy(value) ? (value as OfflineCopy<T, R>) : null
  } catch {
    return null
  }
}
