// src/areas/workspace/prepareOffline.ts
//
// "Get ready for offline", the day before: fetches and keeps on this device
// everything a director needs at the venue (the event with its entries and
// the ratings the roster holds, the games, the standings, the data the print
// pages draw from, the rating report's inputs), loads every route file the
// console and print pages use, and checks that the offline app worker is
// running. It answers a checklist, so the screen can say "Ready, saved 6:42 PM,
// 23 players" or exactly what is missing. Nothing here changes the event.
import { getLive, type LiveResponse } from '@/areas/live/api'
import { adminGetRatingReport, adminGetTournamentManage, getTournament, type ApiRatingReport } from '@/lib/api'
import { copyStore, type RecordStore } from './deviceStore'
import { saveOfflineCopy, saveOfflineReport } from './offlineCopy'
import { savePrintCopy } from './printCopy'
import { CHUNK_FAILED, preloadConsoleChunks, waitForWorker, type ChunkResult, type WorkerState } from './offlineApp'

export interface ReadyItem {
  key: 'event' | 'live' | 'print' | 'report' | 'pages' | 'worker'
  label: string
  ok: boolean
  /** Why it is missing, in words a director can act on. */
  missing?: string
  /** Not needed to be ready: a report cannot be built before the games are played. */
  optional?: boolean
}

export interface Readiness {
  savedAt: string
  players: number
  items: ReadyItem[]
}

/** Ready means everything that is not optional is in place. */
export const isReady = (r: Readiness) => r.items.every((i) => i.ok || i.optional)

export const readyKey = (userId: string, eventId: string) => `ready|${userId}|${eventId}`

export interface PrepareDeps {
  fetchManage?: typeof adminGetTournamentManage
  fetchLive?: typeof getLive
  fetchPage?: typeof getTournament
  fetchReport?: typeof adminGetRatingReport
  chunks?: () => Promise<ChunkResult[]>
  worker?: () => Promise<WorkerState>
  store?: RecordStore
  now?: () => Date
}

const why = (err: unknown) => (err instanceof Error ? err.message : 'no answer')

export async function prepareForOffline(userId: string, eventId: string, deps: PrepareDeps = {}): Promise<Readiness> {
  const store = deps.store ?? copyStore()
  const now = deps.now ?? (() => new Date())
  const at = now()
  const items: ReadyItem[] = []
  let players = 0

  try {
    const m = await (deps.fetchManage ?? adminGetTournamentManage)(eventId)
    players = m.roster.filter((p) => !p.withdrawn_at && !p.waitlisted_at).length
    await saveOfflineCopy(userId, eventId, { tournament: m.tournament, roster: m.roster, games: m.games, directors: m.directors }, undefined, at, store)
    items.push({ key: 'event', label: 'The event, its entries and their ratings', ok: true })
  } catch (err) {
    items.push({ key: 'event', label: 'The event, its entries and their ratings', ok: false, missing: `Could not load it: ${why(err)}` })
  }

  try {
    const r = await (deps.fetchLive ?? getLive)(eventId)
    if (r.kind === 'changed') await savePrintCopy<LiveResponse>('live', userId, eventId, r.data, at, store)
    items.push({ key: 'live', label: 'Pairings, results and standings', ok: r.kind === 'changed', missing: r.kind === 'changed' ? undefined : 'The server sent nothing new to keep' })
  } catch (err) {
    items.push({ key: 'live', label: 'Pairings, results and standings', ok: false, missing: `Could not load them: ${why(err)}` })
  }

  try {
    const d = await (deps.fetchPage ?? getTournament)(eventId)
    await savePrintCopy('public', userId, eventId, { ...d, myRegistration: undefined }, at, store)
    items.push({ key: 'print', label: 'What the print pages draw from', ok: true })
  } catch (err) {
    items.push({ key: 'print', label: 'What the print pages draw from', ok: false, missing: `Could not load it: ${why(err)}` })
  }

  try {
    const report: ApiRatingReport = await (deps.fetchReport ?? adminGetRatingReport)(eventId)
    await saveOfflineReport(userId, eventId, report, store)
    items.push({ key: 'report', label: 'The rating report\'s inputs', ok: true, optional: true })
  } catch (err) {
    items.push({ key: 'report', label: 'The rating report\'s inputs', ok: false, optional: true, missing: `Not available yet (${why(err)}). It can be built once games are played.` })
  }

  // The worker first: the files are stored by it as they are asked for.
  const state = await (deps.worker ?? (() => waitForWorker(15_000)))()
  const chunks = await (deps.chunks ?? preloadConsoleChunks)()
  const failed = chunks.filter((c) => !c.ok).map((c) => c.name)
  items.push({ key: 'pages', label: 'The console and print pages', ok: failed.length === 0, missing: failed.length ? `${CHUNK_FAILED}: ${failed.join(', ')}` : undefined })

  const workerMissing: Record<WorkerState, string | undefined> = {
    ready: undefined,
    unsupported: 'This browser cannot reload with no signal. Keep this page open instead, or use a current Chrome, Edge, Firefox or Safari.',
    'not-registered': 'The offline app is not installed on this device yet. Reload this page once with a signal, then run this again.',
    installing: 'The offline app is still being saved. Wait a minute and run this again.',
    waiting: 'A newer version of the offline app is waiting. Close the other tabs of this site and reload once with a signal.',
  }
  items.push({ key: 'worker', label: 'Reloading with no signal', ok: state === 'ready', missing: workerMissing[state] })

  const readiness: Readiness = { savedAt: at.toISOString(), players, items }
  try { await store.put(readyKey(userId, eventId), JSON.stringify(readiness)) } catch { /* shown this time; not kept */ }
  return readiness
}

export async function loadReadiness(userId: string, eventId: string, store: RecordStore = copyStore()): Promise<Readiness | null> {
  try {
    const key = readyKey(userId, eventId)
    const hit = (await store.list(key)).find((r) => r.key === key)
    return hit ? (JSON.parse(hit.value) as Readiness) : null
  } catch {
    return null
  }
}
