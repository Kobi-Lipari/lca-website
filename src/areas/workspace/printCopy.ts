// src/areas/workspace/printCopy.ts
//
// What the print pages draw from, kept on the director's device so a loaded
// console prints with no connection. Two answers are kept per event and user:
// the live answer (the print kit's pairings by board and by name, standings,
// wall chart, poster, final report and checklist) and the event's page answer
// (today's print page). The console fetches both after it loads, and the print
// pages keep what they fetch themselves; when a fetch fails, the print page
// opens the copy with a note of when it was taken. Nothing here is a service
// worker, and nothing runs when a page is printed: window.print() never asks
// the server for anything.
import { getLive, type LiveResponse } from '@/areas/live/api'
import { getTournament } from '@/lib/api'
import { copyStore, type RecordStore } from './deviceStore'
import { OFFLINE_COPY_MAX_CHARS, type KeepResult } from './offlineCopy'

export type PrintKind = 'live' | 'public'

export interface PrintCopy<T> { savedAt: string; data: T }

export const printKey = (kind: PrintKind, userId: string, eventId: string) => `printcopy|${kind}|${userId}|${eventId}`

export async function savePrintCopy<T>(kind: PrintKind, userId: string, eventId: string, data: T, now = new Date(), store: RecordStore = copyStore()): Promise<KeepResult> {
  try {
    const text = JSON.stringify({ savedAt: now.toISOString(), data })
    if (text.length > OFFLINE_COPY_MAX_CHARS) return 'too-big'
    return (await store.put(printKey(kind, userId, eventId), text)).persisted ? 'saved' : 'failed'
  } catch {
    return 'failed'
  }
}

export async function loadPrintCopy<T>(kind: PrintKind, userId: string, eventId: string, store: RecordStore = copyStore()): Promise<PrintCopy<T> | null> {
  try {
    const key = printKey(kind, userId, eventId)
    const hit = (await store.list(key)).find((r) => r.key === key)
    if (!hit) return null
    const v = JSON.parse(hit.value) as Partial<PrintCopy<T>>
    return typeof v.savedAt === 'string' && v.data ? (v as PrintCopy<T>) : null
  } catch {
    return null
  }
}

const lastWarm = new Map<string, number>()
/** At most one warm-up per event a minute. */
export const WARM_EVERY_MS = 60_000

/** Fetches the print pages' two answers and keeps them. Best effort: a failure leaves the older copy. */
export async function warmPrintCopies(userId: string, eventId: string, now = Date.now()): Promise<void> {
  const key = `${userId}:${eventId}`
  if (now - (lastWarm.get(key) ?? 0) < WARM_EVERY_MS) return
  lastWarm.set(key, now)
  await Promise.all([
    getLive(eventId).then((r) => (r.kind === 'changed' ? savePrintCopy<LiveResponse>('live', userId, eventId, r.data) : undefined)).catch(() => undefined),
    getTournament(eventId).then((d) => savePrintCopy('public', userId, eventId, { ...d, myRegistration: undefined })).catch(() => undefined),
  ])
}

/** For tests. */
export function resetPrintWarmups(): void {
  lastWarm.clear()
}
