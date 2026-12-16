// Fixes made offline wait in this browser and go when the connection
// returns (src/areas/scanner/offlineQueue.ts, WS15 part 4). Each game keeps
// its latest list; sending stops at the first failure and keeps the rest;
// and storage that is missing, full, refused or holds something unreadable
// never throws, with the fixes then held in memory.
import { describe, expect, it, vi } from 'vitest'
import { PENDING_FIXES_KEY, createFixQueue, type QueueStorage } from '@/areas/scanner/offlineQueue'
import type { ReviewFix } from '@/areas/scanner/reviewSession'

function memoryStorage(): QueueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }
}

const FIX_A: ReviewFix[] = [{ kind: 'move', ply: 5, san: 'Qf3' }]
const FIX_B: ReviewFix[] = [{ kind: 'move', ply: 5, san: 'Qf3' }, { kind: 'cut', ply: 9 }]
const at = (minute: number) => new Date(Date.UTC(2026, 9, 24, 19, minute))

describe('the offline queue of fixes', () => {
  it('keeps the latest list for each game, in the browser\'s storage', () => {
    const storage = memoryStorage()
    const queue = createFixQueue(storage)
    queue.put('game-a', FIX_A, at(0))
    queue.put('game-a', FIX_B, at(1))
    queue.put('game-b', [{ kind: 'keep-result' }], at(2))
    expect(queue.get('game-a')?.fixes).toEqual(FIX_B)
    expect(queue.all().map((e) => e.gameId)).toEqual(['game-a', 'game-b'])
    // A second queue on the same storage, as after a reload, finds them.
    expect(createFixQueue(storage).get('game-b')?.fixes).toEqual([{ kind: 'keep-result' }])
    expect(JSON.parse(storage.data.get(PENDING_FIXES_KEY)!)).toHaveLength(2)
  })

  it('sends them oldest first and forgets each one that went', async () => {
    const storage = memoryStorage()
    const queue = createFixQueue(storage)
    queue.put('game-b', FIX_A, at(5))
    queue.put('game-a', FIX_B, at(1))
    const send = vi.fn(async () => {})
    expect(await queue.flush(send)).toBe(2)
    expect(send.mock.calls).toEqual([['game-a', FIX_B], ['game-b', FIX_A]])
    expect(queue.all()).toEqual([])
    expect(storage.data.has(PENDING_FIXES_KEY)).toBe(false)
  })

  it('stops at the first that fails and keeps it and the rest for the next try', async () => {
    const queue = createFixQueue(memoryStorage())
    queue.put('game-a', FIX_A, at(1))
    queue.put('game-b', FIX_B, at(2))
    const send = vi.fn(async (gameId: string) => {
      if (gameId === 'game-a') throw new Error('offline')
    })
    expect(await queue.flush(send)).toBe(0)
    expect(send).toHaveBeenCalledTimes(1)
    expect(queue.all().map((e) => e.gameId)).toEqual(['game-a', 'game-b'])
  })

  it('keeps a newer list queued while an older one was sending', async () => {
    const queue = createFixQueue(memoryStorage())
    queue.put('game-a', FIX_A, at(1))
    await queue.flush(async () => {
      queue.put('game-a', FIX_B, at(1))
    })
    expect(queue.get('game-a')?.fixes).toEqual(FIX_B)
  })

  it('never throws when the storage refuses, and holds the fixes in memory', () => {
    const refusing: QueueStorage = {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
      removeItem: () => {
        throw new Error('SecurityError')
      },
    }
    const queue = createFixQueue(refusing)
    expect(() => queue.put('game-a', FIX_A, at(1))).not.toThrow()
    expect(queue.get('game-a')?.fixes).toEqual(FIX_A)
    expect(() => queue.remove('game-a')).not.toThrow()
    expect(queue.get('game-a')).toBeNull()
  })

  it('works with no storage at all', () => {
    const queue = createFixQueue(null)
    queue.put('game-a', FIX_A, at(1))
    expect(queue.all()).toHaveLength(1)
  })

  it('ignores what it cannot read in storage', () => {
    const storage = memoryStorage()
    storage.data.set(PENDING_FIXES_KEY, '{not json')
    expect(createFixQueue(storage).all()).toEqual([])
    storage.data.set(
      PENDING_FIXES_KEY,
      JSON.stringify([
        { gameId: 'game-a', queuedAt: at(1).toISOString(), fixes: FIX_A },
        { gameId: 'game-b', queuedAt: at(2).toISOString(), fixes: [{ kind: 'move', ply: 'five' }] },
        { gameId: 7 },
      ]),
    )
    expect(createFixQueue(storage).all().map((e) => e.gameId)).toEqual(['game-a'])
  })
})
