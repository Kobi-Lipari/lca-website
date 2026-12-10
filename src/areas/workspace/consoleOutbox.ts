// src/areas/workspace/consoleOutbox.ts
//
// The director console's outbox. Every result and check-in is written here, on
// the device, before it is sent, and leaves only when the server has it. A
// dropped connection, a server error or an expired sign-in keeps the change; a
// definite refusal (a 4xx other than 401, 408 and 429) drops it and is
// reported by name. Each game, and each player's registration, keeps only its
// newest change: setting a result or a check-in is idempotent, so sending it
// again is safe. Copies the pattern of src/areas/scanner/offlineQueue.ts.
import { ApiError } from '@/lib/http'
import { deviceStore, type DeviceStore } from './deviceStore'

export const OUTBOX_KEY = 'lca.console.outbox'

export type OutboxKind = 'result' | 'registration'

/** The fields a registration change can carry; later changes to the same player merge over earlier ones. */
export interface RegistrationChange { checkedIn?: boolean; withdrawn?: boolean; byeRounds?: number[] }

export interface OutboxEntry {
  /** `result:<event>:<game>` or `registration:<event>:<registration>`. */
  key: string
  eventId: string
  kind: OutboxKind
  /** The game or registration the change is for. */
  targetId: string
  /** For a result: the result string. */
  result?: string
  /** For a registration: what to change. */
  change?: RegistrationChange
  /** What to call the change in plain words ("Board 3, round 2 result"). */
  label: string
  queuedAt: string
  /** Order of first queueing; a newer change to the same key keeps its place. */
  seq: number
  attempts: number
}

/** A change the server definitely refused, in plain words. */
export interface Refusal { label: string; message: string; status: number }

export type FlushOutcome =
  | { status: 'empty'; sent: number; refused: Refusal[] }
  | { status: 'done'; sent: number; refused: Refusal[] }
  | { status: 'offline'; sent: number; refused: Refusal[] }
  | { status: 'server'; sent: number; refused: Refusal[] }
  | { status: 'signin'; sent: number; refused: Refusal[] }

export type FailureKind = 'refused' | 'signin' | 'retry'

/** 4xx other than 401, 408 and 429 is a definite no; 401 needs a new sign-in; everything else is worth another try. */
export function classifyFailure(err: unknown): FailureKind {
  if (err instanceof ApiError) {
    if (err.status === 401) return 'signin'
    if (err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) return 'refused'
  }
  return 'retry'
}

/** Milliseconds to wait before the next try after `attempts` failures: 2 s, 4 s, 8 s, up to 30 s. */
export function backoffMs(attempts: number): number {
  return Math.min(30_000, 1000 * 2 ** Math.max(1, attempts))
}

export type Sender = (entry: OutboxEntry) => Promise<unknown>

export interface Outbox {
  /** Resolves when what the device held has been read. */
  ready: Promise<void>
  /** Queues or replaces a result for a game. */
  putResult: (eventId: string, gameId: string, result: string, label: string, now?: Date) => Promise<void>
  /** Queues or merges a change to a registration. */
  putRegistration: (eventId: string, registrationId: string, change: RegistrationChange, label: string, now?: Date) => Promise<void>
  /** Everything waiting for an event (or for all events), oldest first. */
  all: (eventId?: string) => OutboxEntry[]
  count: (eventId?: string) => number
  /** Sends what waits, oldest first. Stops at the first failure that is worth retrying, so order holds. */
  flush: (send: Sender, eventId?: string) => Promise<FlushOutcome>
  /** Tells the listener when the contents change. Returns the way to stop. */
  subscribe: (listener: () => void) => () => void
}

function parse(text: string | null): OutboxEntry[] {
  if (!text) return []
  try {
    const value: unknown = JSON.parse(text)
    if (!Array.isArray(value)) return []
    return value.filter((e): e is OutboxEntry => {
      if (!e || typeof e !== 'object') return false
      const r = e as Record<string, unknown>
      return typeof r.key === 'string' && typeof r.eventId === 'string' && typeof r.targetId === 'string'
        && (r.kind === 'result' || r.kind === 'registration') && typeof r.queuedAt === 'string' && typeof r.seq === 'number'
    }).map((e) => ({ ...e, attempts: typeof e.attempts === 'number' ? e.attempts : 0, label: typeof e.label === 'string' ? e.label : 'A change' }))
  } catch {
    return []
  }
}

export function createOutbox(store: DeviceStore = deviceStore(), key = OUTBOX_KEY): Outbox {
  let entries: OutboxEntry[] = []
  let nextSeq = 1
  let writing: Promise<void> = Promise.resolve()
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach((l) => l())

  // What the device held before this page opened. Changes made while it loads are kept on top.
  const ready = store.get(key).then(parse, () => []).then((held) => {
    const live = new Set(entries.map((e) => e.key))
    entries = [...held.filter((e) => !live.has(e.key)), ...entries].sort((a, b) => a.seq - b.seq)
    nextSeq = Math.max(nextSeq, ...entries.map((e) => e.seq + 1))
    notify()
  })

  const persist = () => {
    const snapshot = JSON.stringify(entries)
    const empty = entries.length === 0
    writing = writing.then(() => (empty ? store.remove(key) : store.set(key, snapshot))).catch(() => undefined)
    return writing
  }

  async function put(entry: Omit<OutboxEntry, 'seq' | 'attempts'> & { merge?: (old: OutboxEntry) => Partial<OutboxEntry> }) {
    await ready
    const { merge, ...fields } = entry
    const old = entries.find((e) => e.key === fields.key)
    const next: OutboxEntry = old
      ? { ...old, ...fields, ...(merge ? merge(old) : {}), attempts: 0, seq: old.seq }
      : { ...fields, seq: nextSeq++, attempts: 0 }
    entries = old ? entries.map((e) => (e.key === old.key ? next : e)) : [...entries, next]
    notify()
    await persist()
  }

  const outbox: Outbox = {
    ready,
    putResult(eventId, gameId, result, label, now = new Date()) {
      return put({ key: `result:${eventId}:${gameId}`, eventId, kind: 'result', targetId: gameId, result, label, queuedAt: now.toISOString() })
    },
    putRegistration(eventId, registrationId, change, label, now = new Date()) {
      return put({
        key: `registration:${eventId}:${registrationId}`, eventId, kind: 'registration', targetId: registrationId, change, label,
        queuedAt: now.toISOString(),
        merge: (old) => ({ change: { ...old.change, ...change } }),
      })
    },
    all(eventId) {
      return entries.filter((e) => !eventId || e.eventId === eventId).sort((a, b) => a.seq - b.seq)
    },
    count: (eventId) => outbox.all(eventId).length,
    async flush(send, eventId) {
      await ready
      const refused: Refusal[] = []
      let sent = 0
      const waiting = outbox.all(eventId)
      if (waiting.length === 0) return { status: 'empty', sent, refused }
      for (const entry of waiting) {
        try {
          await send(entry)
        } catch (err) {
          const kind = classifyFailure(err)
          if (kind === 'refused') {
            const message = err instanceof Error ? err.message : 'The server refused it'
            refused.push({ label: entry.label, message, status: err instanceof ApiError ? err.status : 400 })
            // Drop it only if nothing newer was queued for the same key while it was sending.
            entries = entries.filter((e) => !(e.key === entry.key && e.queuedAt === entry.queuedAt))
            notify()
            await persist()
            continue
          }
          entries = entries.map((e) => (e.key === entry.key ? { ...e, attempts: e.attempts + 1 } : e))
          await persist()
          const offline = !(err instanceof ApiError)
          return { status: kind === 'signin' ? 'signin' : offline ? 'offline' : 'server', sent, refused }
        }
        // A newer change queued while this one sent stays for the next pass.
        const now = entries.find((e) => e.key === entry.key)
        if (now && now.queuedAt === entry.queuedAt && JSON.stringify(now.change) === JSON.stringify(entry.change) && now.result === entry.result) {
          entries = entries.filter((e) => e.key !== entry.key)
          notify()
          await persist()
        }
        sent += 1
      }
      return { status: 'done', sent, refused }
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
  return outbox
}

let shared: Outbox | null = null

/** The page's one outbox, so every console on the page sends from the same list. */
export function consoleOutbox(): Outbox {
  shared ??= createOutbox()
  return shared
}

/** For tests: forget the shared outbox. */
export function resetConsoleOutbox(): void {
  shared = null
}

/** What the screen shows: the server's copy with every change still waiting on the device laid over it. */
export function overlayOutbox<T extends { games: Array<{ id: string; result: string }>; roster: Array<{ registration_id: string; checked_in_at: string | null; withdrawn_at: string | null; bye_rounds: number[] }> }>(
  data: T,
  entries: readonly OutboxEntry[],
): T {
  if (entries.length === 0) return data
  const results = new Map<string, string>()
  const changes = new Map<string, { change: RegistrationChange; at: string }>()
  for (const e of entries) {
    if (e.kind === 'result' && e.result !== undefined) results.set(e.targetId, e.result)
    if (e.kind === 'registration' && e.change) changes.set(e.targetId, { change: e.change, at: e.queuedAt })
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
