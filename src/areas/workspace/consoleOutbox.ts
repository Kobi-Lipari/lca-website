// src/areas/workspace/consoleOutbox.ts
//
// The director console's outbox. Every result and check-in is written here, on
// the device, before it is sent, and leaves only when the server has it.
//
// - One record per change, keyed by user, event and game (or registration), so
//   a tab never rewrites another tab's records and one person's outbox is never
//   seen by another signed in on the same browser. Each game, and each player,
//   keeps only its newest change; setting a result is idempotent.
// - Every result is sent with the result the screen saw. If the server holds
//   something else by then (and not what is being set), it answers 409 with
//   what it holds; the change then waits as a conflict for the director to
//   choose. Nothing is overwritten and nothing is dropped.
// - A dropped connection, a 5xx, a page that is not our API's answer (venue
//   Wi-Fi login pages, proxies), 401 and 403 all keep the change. Only a 4xx in
//   the API's own JSON error shape is a refusal, and a refused change stays in
//   a list for the director rather than vanishing.
// - Only one tab uploads at a time (src/areas/workspace/flushLock.ts).
// Copies the pattern of src/areas/scanner/offlineQueue.ts.
import { ApiError } from '@/lib/http'
import { browserFlushLock, type FlushLock } from './flushLock'
import { outboxStore, type RecordStore } from './deviceStore'

export type OutboxKind = 'result' | 'registration'
export type OutboxState = 'queued' | 'conflict' | 'refused'

/** The fields a registration change can carry; later changes to the same player merge over earlier ones. */
export interface RegistrationChange { checkedIn?: boolean; withdrawn?: boolean; byeRounds?: number[] }

export interface OutboxEntry {
  /** The record's key: `outbox:<user>:<event>:<kind>:<target>`. */
  key: string
  userId: string
  eventId: string
  kind: OutboxKind
  /** The game or registration the change is for. */
  targetId: string
  /** For a result: the result to set, and the result the screen showed when it was entered. */
  result?: string
  expected?: string
  /** For a registration: what to change. */
  change?: RegistrationChange
  /** What to call the change in plain words ("Board 3, round 2's result"). */
  label: string
  /** When it was first entered (the order it is sent in), as an instant in milliseconds. */
  createdAt: number
  /** When it was last changed or answered; the newer record wins when places disagree. */
  updatedAt: number
  attempts: number
  state: OutboxState
  /** For a conflict: what the server holds, and who set it and when when the server's audit log says. */
  serverResult?: string
  serverEnteredBy?: string
  serverEnteredAt?: string
  /** The name of the person who entered it on this device, for the marker a main director sees. */
  enteredBy?: string
  /** For a refusal: the server's words. */
  message?: string
  /** Set when the director chose "Use mine" over a conflict; sent along so the server can log the choice. */
  resolved?: { choice: 'used_mine'; theirs: string }
}

export type FlushStatus = 'empty' | 'done' | 'offline' | 'server' | 'signin' | 'access' | 'busy'
export interface FlushOutcome {
  status: FlushStatus
  sent: number
  /** What went. */
  sentEntries: OutboxEntry[]
  /** Changes that turned into conflicts or refusals in this pass. */
  attention: number
}

export type FailureKind = 'conflict' | 'refused' | 'signin' | 'access' | 'retry'

/** What a 409 says the board holds (and, when the audit log knows, who set it and when), if its body says. */
export function conflictDetail(err: unknown): { result: string; enteredBy?: string; enteredAt?: string } | null {
  if (!(err instanceof ApiError) || err.status !== 409 || !err.fromApi) return null
  const body = err.body as { current?: { result?: unknown; enteredBy?: unknown; enteredAt?: unknown } } | null | undefined
  const c = body?.current
  if (!c || typeof c.result !== 'string') return null
  return {
    result: c.result,
    enteredBy: typeof c.enteredBy === 'string' ? c.enteredBy : undefined,
    enteredAt: typeof c.enteredAt === 'string' ? c.enteredAt : undefined,
  }
}

/** The result a 409 says the board holds, if its body says. */
export function conflictResult(err: unknown): string | null {
  return conflictDetail(err)?.result ?? null
}

/**
 * 401 needs a new sign-in and 403 may mean the same or changed access: both keep the change. A 4xx is a definite
 * refusal only when it comes in this API's own JSON error shape (not a login page or a proxy's); everything
 * else, 5xx and a dropped connection included, is worth another try.
 */
export function classifyFailure(err: unknown): FailureKind {
  if (!(err instanceof ApiError) || !err.fromApi) return 'retry'
  if (err.status === 401) return 'signin'
  if (err.status === 403) return 'access'
  if (conflictResult(err) !== null) return 'conflict'
  if (err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) return 'refused'
  return 'retry'
}

/** Milliseconds to wait before the next try after `attempts` failures: 2 s, 4 s, 8 s, up to 30 s. */
export function backoffMs(attempts: number): number {
  return Math.min(30_000, 1000 * 2 ** Math.max(1, attempts))
}

export type Sender = (entry: OutboxEntry) => Promise<unknown>

export interface Outbox {
  /** Resolves when what the device held has been read (never longer than the storage timeouts). */
  ready: Promise<void>
  /** Reads the device again, so another tab's changes are seen and its sent ones are gone. */
  refresh: () => Promise<void>
  /** Queues or replaces a result for a game; `expected` is what the screen showed. Answers whether the device took it. */
  putResult: (eventId: string, gameId: string, result: string, expected: string, label: string, now?: Date, enteredBy?: string) => Promise<boolean>
  /** Queues or merges a change to a registration. */
  putRegistration: (eventId: string, registrationId: string, change: RegistrationChange, label: string, now?: Date, enteredBy?: string) => Promise<boolean>
  /** Everything held for an event (or for all events), oldest first. */
  all: (eventId?: string) => OutboxEntry[]
  /** Changes waiting to upload. */
  count: (eventId?: string) => number
  /** Conflicts and refusals the director has to look at. */
  attention: (eventId?: string) => OutboxEntry[]
  /** Changes that no lasting storage on this device took; they live only while this tab is open. */
  unsaved: () => number
  /** True once a write to, or a removal from, the device's storage failed. */
  storageFailed: () => boolean
  /** Sends what waits, oldest first, in this tab only if no other tab is uploading. */
  flush: (send: Sender, eventId?: string) => Promise<FlushOutcome>
  /** Drops a change the director has decided about (their screen goes back to the server's copy). */
  discard: (key: string) => Promise<void>
  /** Puts a refused change back to wait, or a conflicted one to wait with what the server holds as its expected value. */
  requeue: (key: string) => Promise<void>
  subscribe: (listener: () => void) => () => void
}

export interface OutboxOptions {
  store?: RecordStore
  lock?: FlushLock
  now?: () => number
}

function parse(value: string): OutboxEntry | null {
  try {
    const e: unknown = JSON.parse(value)
    if (!e || typeof e !== 'object') return null
    const r = e as Record<string, unknown>
    if (typeof r.key !== 'string' || typeof r.userId !== 'string' || typeof r.eventId !== 'string' || typeof r.targetId !== 'string') return null
    if (r.kind !== 'result' && r.kind !== 'registration') return null
    if (typeof r.createdAt !== 'number' || typeof r.updatedAt !== 'number') return null
    return {
      ...(r as unknown as OutboxEntry),
      attempts: typeof r.attempts === 'number' ? r.attempts : 0,
      label: typeof r.label === 'string' ? r.label : 'A change',
      state: r.state === 'conflict' || r.state === 'refused' ? r.state : 'queued',
    }
  } catch {
    return null
  }
}

export const outboxPrefix = (userId: string) => `outbox:${userId}:`

export function createOutbox(userId: string, options: OutboxOptions = {}): Outbox {
  const store = options.store ?? outboxStore()
  const lock = options.lock ?? browserFlushLock()
  const clock = options.now ?? Date.now
  const prefix = outboxPrefix(userId)
  let entries: OutboxEntry[] = []
  /** Keys whose write has not yet reached lasting storage (being written, or refused). */
  const unsynced = new Set<string>()
  /** Keys that were removed here; a place that could not forget them must not bring them back. */
  const forgotten = new Set<string>()
  let failed = false
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach((l) => l())
  const ordered = (list: OutboxEntry[]) => [...list].sort((a, b) => a.createdAt - b.createdAt || a.key.localeCompare(b.key))

  async function refresh(): Promise<void> {
    let stored: OutboxEntry[] = []
    try {
      stored = (await store.list(prefix)).map((r) => parse(r.value)).filter((e): e is OutboxEntry => e !== null && e.userId === userId && e.key.startsWith(prefix))
    } catch { /* unreadable: what this tab holds stands */ }
    const next = new Map<string, OutboxEntry>()
    for (const e of stored) if (!forgotten.has(e.key)) next.set(e.key, e)
    for (const mine of entries) {
      if (!unsynced.has(mine.key)) continue // gone from the device: another tab sent it
      const there = next.get(mine.key)
      if (!there || mine.updatedAt >= there.updatedAt) next.set(mine.key, mine)
    }
    entries = ordered([...next.values()])
    notify()
  }

  const ready = refresh()

  async function save(entry: OutboxEntry): Promise<boolean> {
    unsynced.add(entry.key)
    forgotten.delete(entry.key)
    const out = await store.put(entry.key, JSON.stringify(entry))
    if (out.persisted) unsynced.delete(entry.key)
    else failed = true
    notify()
    return out.persisted
  }

  async function forget(key: string): Promise<void> {
    entries = entries.filter((e) => e.key !== key)
    unsynced.delete(key)
    forgotten.add(key)
    const out = await store.remove(key)
    if (out.failed.length > 0) failed = true
    notify()
  }

  async function put(fields: Pick<OutboxEntry, 'eventId' | 'kind' | 'targetId' | 'label'> & Partial<OutboxEntry>, now: Date, build: (old: OutboxEntry | undefined) => Partial<OutboxEntry>) {
    await ready
    const key = `${prefix}${fields.eventId}:${fields.kind}:${fields.targetId}`
    const old = entries.find((e) => e.key === key)
    const at = now.getTime()
    const entry: OutboxEntry = {
      ...fields, ...build(old),
      key, userId, createdAt: old?.createdAt ?? at, updatedAt: Math.max(at, (old?.updatedAt ?? 0) + 1), attempts: 0, state: 'queued',
      serverResult: undefined, serverEnteredBy: undefined, serverEnteredAt: undefined, message: undefined, resolved: undefined,
    }
    entries = ordered(old ? entries.map((e) => (e.key === key ? entry : e)) : [...entries, entry])
    notify()
    return save(entry)
  }

  const outbox: Outbox = {
    ready, refresh,
    putResult(eventId, gameId, result, expected, label, now = new Date(clock()), enteredBy) {
      return put({ eventId, kind: 'result', targetId: gameId, label }, now, (old) => ({
        result, enteredBy,
        // The value the first change was entered over stays; an entry that was in conflict starts again from what the server holds.
        expected: old ? (old.state === 'conflict' ? (old.serverResult ?? expected) : (old.expected ?? expected)) : expected,
      }))
    },
    putRegistration(eventId, registrationId, change, label, now = new Date(clock()), enteredBy) {
      return put({ eventId, kind: 'registration', targetId: registrationId, label }, now, (old) => ({ change: { ...old?.change, ...change }, enteredBy }))
    },
    all: (eventId) => entries.filter((e) => !eventId || e.eventId === eventId),
    count: (eventId) => outbox.all(eventId).filter((e) => e.state === 'queued').length,
    attention: (eventId) => outbox.all(eventId).filter((e) => e.state !== 'queued'),
    unsaved: () => entries.filter((e) => unsynced.has(e.key)).length,
    storageFailed: () => failed,
    async flush(send, eventId) {
      await ready
      const ran = await lock(async (): Promise<FlushOutcome> => {
        await refresh()
        const waiting = outbox.all(eventId).filter((e) => e.state === 'queued')
        const out: FlushOutcome = { status: 'done', sent: 0, sentEntries: [], attention: 0 }
        if (waiting.length === 0) return { ...out, status: 'empty' }
        for (const entry of waiting) {
          try {
            await send(entry)
          } catch (err) {
            const kind = classifyFailure(err)
            const current = entries.find((e) => e.key === entry.key)
            // A newer change entered while this one was sending is left to its own turn.
            const stillThis = current && current.updatedAt === entry.updatedAt
            if ((kind === 'conflict' || kind === 'refused') && stillThis) {
              const message = err instanceof Error ? err.message : 'The server refused it'
              const held = conflictDetail(err)
              await save({ ...current, state: kind, message, serverResult: held?.result, serverEnteredBy: held?.enteredBy, serverEnteredAt: held?.enteredAt, updatedAt: current.updatedAt + 1 })
              entries = ordered(entries.map((e) => (e.key === entry.key ? { ...current, state: kind, message, serverResult: held?.result, serverEnteredBy: held?.enteredBy, serverEnteredAt: held?.enteredAt, updatedAt: current.updatedAt + 1 } : e)))
              out.attention += 1
              notify()
              continue
            }
            if (kind === 'conflict' || kind === 'refused') continue
            if (current && stillThis) {
              const bumped = { ...current, attempts: current.attempts + 1, updatedAt: current.updatedAt + 1 }
              entries = ordered(entries.map((e) => (e.key === entry.key ? bumped : e)))
              await save(bumped)
            }
            return { ...out, status: kind === 'signin' ? 'signin' : kind === 'access' ? 'access' : err instanceof ApiError && err.fromApi ? 'server' : 'offline' }
          }
          const now = entries.find((e) => e.key === entry.key)
          if (now && now.updatedAt === entry.updatedAt) await forget(entry.key)
          out.sent += 1
          out.sentEntries.push(entry)
        }
        return out
      })
      if (!ran.ran) return { status: 'busy', sent: 0, sentEntries: [], attention: 0 }
      return ran.value
    },
    async discard(key) {
      await ready
      await forget(key)
    },
    async requeue(key) {
      await ready
      const e = entries.find((x) => x.key === key)
      if (!e) return
      const next: OutboxEntry = {
        ...e, state: 'queued', attempts: 0, updatedAt: e.updatedAt + 1,
        expected: e.state === 'conflict' ? (e.serverResult ?? e.expected) : e.expected, serverResult: undefined, serverEnteredBy: undefined, serverEnteredAt: undefined, message: undefined,
        resolved: e.state === 'conflict' ? { choice: 'used_mine', theirs: e.serverResult ?? '' } : e.resolved,
      }
      entries = ordered(entries.map((x) => (x.key === key ? next : x)))
      notify()
      await save(next)
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
  return outbox
}

const shared = new Map<string, Outbox>()

/** The page's outbox for a signed-in user, so every console on the page sends from the same list. */
export function consoleOutbox(userId: string): Outbox {
  let box = shared.get(userId)
  if (!box) { box = createOutbox(userId); shared.set(userId, box) }
  return box
}

/** For tests: forget the shared outboxes. */
export function resetConsoleOutbox(): void {
  shared.clear()
}

/** What the screen shows: the server's copy with every change still waiting on the device laid over it. */
export function overlayOutbox<T extends { games: Array<{ id: string; result: string }>; roster: Array<{ registration_id: string; checked_in_at: string | null; withdrawn_at: string | null; bye_rounds: number[] }> }>(
  data: T,
  entries: readonly OutboxEntry[],
): T {
  const waiting = entries.filter((e) => e.state === 'queued')
  if (waiting.length === 0) return data
  const results = new Map<string, string>()
  const changes = new Map<string, { change: RegistrationChange; at: string }>()
  for (const e of waiting) {
    if (e.kind === 'result' && e.result !== undefined) results.set(e.targetId, e.result)
    if (e.kind === 'registration' && e.change) changes.set(e.targetId, { change: e.change, at: new Date(e.updatedAt).toISOString() })
  }
  return {
    ...data,
    games: data.games.map((g) => (results.has(g.id) ? { ...g, result: results.get(g.id)! } : g)),
    roster: data.roster.map((p) => {
      const c = changes.get(p.registration_id)
      if (!c) return p
      return {
        ...p,
        checked_in_at: c.change.checkedIn === undefined ? p.checked_in_at : c.change.checkedIn ? (p.checked_in_at ?? c.at) : null,
        withdrawn_at: c.change.withdrawn === undefined ? p.withdrawn_at : c.change.withdrawn ? (p.withdrawn_at ?? c.at) : null,
        bye_rounds: c.change.byeRounds ?? p.bye_rounds,
      }
    }),
  }
}

/** The ids of games whose shown result is a change still waiting to upload. */
export function waitingGameIds(entries: readonly OutboxEntry[]): string[] {
  return entries.filter((e) => e.state === 'queued' && e.kind === 'result').map((e) => e.targetId)
}

/** What a main director reads beside a waiting result: who entered it and when (a helper's device says its owner). */
export function waitingNotes(entries: readonly OutboxEntry[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const e of entries) {
    if (e.state !== 'queued' || e.kind !== 'result') continue
    const time = new Date(e.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    out[e.targetId] = `${e.enteredBy ? `entered by ${e.enteredBy} at ${time}` : `entered at ${time}`}, waiting to upload`
  }
  return out
}
