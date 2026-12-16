// src/areas/scanner/offlineQueue.ts
//
// Fixes made while offline wait in this browser and go when the connection
// returns (WS15 part 4). Each game keeps only its latest list of fixes: a
// list is the whole of the member's changes in order, so sending the newest
// one is enough and sending it twice does no harm.
//
// The browser's storage can be missing, full or refused (a private window,
// blocked site data), so every read and write is inside try/catch; when it
// fails the queue holds the fixes in memory for as long as the page is open.
import type { ReviewFix } from './reviewSession'

export const PENDING_FIXES_KEY = 'lca.scanner.pendingFixes'

export interface PendingFixes {
  gameId: string
  fixes: ReviewFix[]
  /** When the list was queued, as an ISO instant. */
  queuedAt: string
}

/** The part of the Storage interface the queue uses. */
export type QueueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export interface FixQueue {
  /** Keeps a game's latest fixes to send later, in place of any it held. */
  put: (gameId: string, fixes: readonly ReviewFix[], now?: Date) => void
  get: (gameId: string) => PendingFixes | null
  all: () => PendingFixes[]
  remove: (gameId: string) => void
  /**
   * Sends every waiting list, oldest first, and drops each one that went.
   * It stops at the first that fails, so the order holds; that one and the
   * rest stay for the next try. Answers how many were sent.
   */
  flush: (send: (gameId: string, fixes: ReviewFix[]) => Promise<unknown>) => Promise<number>
}

/** The page's localStorage, or null where reading it throws. */
export function browserStorage(): QueueStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

function isFix(value: unknown): value is ReviewFix {
  if (!value || typeof value !== 'object') return false
  const fix = value as Record<string, unknown>
  if (fix.kind === 'keep-result') return true
  if (fix.kind === 'cut') return Number.isInteger(fix.ply)
  return fix.kind === 'move' && Number.isInteger(fix.ply) && typeof fix.san === 'string'
}

function isPending(value: unknown): value is PendingFixes {
  if (!value || typeof value !== 'object') return false
  const entry = value as Record<string, unknown>
  return typeof entry.gameId === 'string' && typeof entry.queuedAt === 'string' && Array.isArray(entry.fixes) && entry.fixes.every(isFix)
}

export function createFixQueue(storage: QueueStorage | null = browserStorage(), key = PENDING_FIXES_KEY): FixQueue {
  let memory: PendingFixes[] = []

  function read(): PendingFixes[] {
    try {
      const text = storage?.getItem(key)
      if (text) {
        const parsed: unknown = JSON.parse(text)
        if (Array.isArray(parsed)) memory = parsed.filter(isPending)
      }
    } catch {
      // Unreadable or refused: what this page already holds stands.
    }
    return memory
  }

  function write(entries: PendingFixes[]): void {
    memory = entries
    try {
      if (entries.length === 0) storage?.removeItem(key)
      else storage?.setItem(key, JSON.stringify(entries))
    } catch {
      // Full or refused: the fixes wait in memory while the page is open.
    }
  }

  const queue: FixQueue = {
    put(gameId, fixes, now = new Date()) {
      const others = read().filter((e) => e.gameId !== gameId)
      write([...others, { gameId, fixes: [...fixes], queuedAt: now.toISOString() }])
    },
    get(gameId) {
      return read().find((e) => e.gameId === gameId) ?? null
    },
    all() {
      return [...read()].sort((a, b) => a.queuedAt.localeCompare(b.queuedAt))
    },
    remove(gameId) {
      write(read().filter((e) => e.gameId !== gameId))
    },
    async flush(send) {
      let sent = 0
      for (const entry of queue.all()) {
        try {
          await send(entry.gameId, entry.fixes)
        } catch {
          break
        }
        // A newer list queued while this one was sending stays for next time.
        const now = queue.get(entry.gameId)
        if (now && now.queuedAt === entry.queuedAt && JSON.stringify(now.fixes) === JSON.stringify(entry.fixes)) {
          queue.remove(entry.gameId)
        }
        sent += 1
      }
      return sent
    },
  }
  return queue
}
