// The director console's outbox (src/areas/workspace/consoleOutbox.ts): every
// change waits on the device until the server has it; each game and player
// keeps its newest change in a record of its own; only a 4xx in the API's own
// shape is a refusal; a conflict is kept for the director, never overwritten
// and never dropped; one user's changes are invisible to another; storage that
// fails or hangs is said, not swallowed.
import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/http'
import {
  backoffMs, classifyFailure, conflictResult, createOutbox, overlayOutbox, waitingGameIds, type OutboxEntry,
} from '@/areas/workspace/consoleOutbox'
import { channelLock, type FlushLock } from '@/areas/workspace/flushLock'
import { deviceStatusText } from '@/areas/workspace/deviceStatus'
import { indexedDbBackend, localStorageBackend, memoryBackend, multiStore, type Backend } from '@/areas/workspace/deviceStore'
import { loadOfflineCopy, OFFLINE_COPY_MAX_CHARS, saveOfflineCopy } from '@/areas/workspace/offlineCopy'

const at = (m: number) => new Date(Date.UTC(2026, 9, 24, 19, m))
const api = (message: string, status: number, body?: unknown) => new ApiError(message, status, { fromApi: true, body })

/** A place that keeps records, standing in for IndexedDB or localStorage. */
function fakeBackend(name = 'fake', persistent = true): Backend & { data: Map<string, string>; failPut: boolean; failRemove: boolean } {
  const data = new Map<string, string>()
  const b = {
    name, persistent, data, failPut: false, failRemove: false,
    list: async (prefix: string) => [...data].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value })),
    put: async (k: string, v: string) => { if (b.failPut) throw new Error('full'); data.set(k, v) },
    remove: async (k: string) => { if (b.failRemove) throw new Error('refused'); data.delete(k) },
  }
  return b
}
const storeOf = (...b: Backend[]) => multiStore(b)

/** One lock shared by every tab in a test: whoever asks while it is held is told no. */
function sharedLock(): FlushLock {
  let held = false
  return async (run) => {
    if (held) return { ran: false }
    held = true
    try { return { ran: true, value: await run() } } finally { held = false }
  }
}

describe('classifying a failed send', () => {
  it('keeps the change for a dropped connection, a 5xx, a timeout and too many requests', () => {
    for (const err of [new TypeError('Failed to fetch'), api('x', 500), api('x', 503), api('x', 408), api('x', 429)]) {
      expect(classifyFailure(err)).toBe('retry')
    }
  })
  it('treats a 4xx that is not in the API\'s own shape (a Wi-Fi login page, a proxy) as a network failure', () => {
    for (const status of [400, 403, 404, 409, 422]) {
      expect(classifyFailure(new ApiError('Request failed', status, { fromApi: false }))).toBe('retry')
    }
  })
  it('asks for a new sign-in on 401, says access may have changed on 403, and refuses on any other API 4xx', () => {
    expect(classifyFailure(api('x', 401))).toBe('signin')
    expect(classifyFailure(api('x', 403))).toBe('access')
    for (const status of [400, 404, 422]) expect(classifyFailure(api('x', status))).toBe('refused')
  })
  it('calls a 409 that says what the board holds a conflict, and any other 409 a refusal', () => {
    const conflict = api('different', 409, { error: 'different', current: { result: '1/2-1/2' } })
    expect(classifyFailure(conflict)).toBe('conflict')
    expect(conflictResult(conflict)).toBe('1/2-1/2')
    expect(classifyFailure(api('Already paired', 409, { error: 'Already paired' }))).toBe('refused')
  })
  it('backs off 2, 4, 8 seconds and stops at 30', () => {
    expect([1, 2, 3, 4, 5, 9].map(backoffMs)).toEqual([2000, 4000, 8000, 16000, 30000, 30000])
  })
})

describe('the outbox', () => {
  const make = (backend = fakeBackend(), user = 'u1', lock: FlushLock = sharedLock()) => ({ backend, box: createOutbox(user, { store: storeOf(backend, memoryBackend()), lock }) })

  it('keeps only the newest result for a game, with the result first seen, and sends oldest game first', async () => {
    const { box } = make()
    await box.putResult('e1', 'g1', '1-0', 'pending', 'Board 1', at(0))
    await box.putResult('e1', 'g2', '0-1', 'pending', 'Board 2', at(1))
    await box.putResult('e1', 'g1', '1/2-1/2', '1-0', 'Board 1', at(2))
    expect(box.all().map((e) => [e.targetId, e.result, e.expected])).toEqual([['g1', '1/2-1/2', 'pending'], ['g2', '0-1', 'pending']])
    const sent: string[] = []
    const out = await box.flush(async (e) => { sent.push(`${e.targetId}:${e.result}:${e.expected}`) })
    expect(out).toMatchObject({ status: 'done', sent: 2 })
    expect(sent).toEqual(['g1:1/2-1/2:pending', 'g2:0-1:pending'])
    expect(box.count()).toBe(0)
  })

  it('merges changes to one player and keeps events apart', async () => {
    const { box } = make()
    await box.putRegistration('e1', 'r1', { checkedIn: true }, 'Ann', at(0))
    await box.putRegistration('e1', 'r1', { withdrawn: true }, 'Ann', at(1))
    await box.putResult('e2', 'g9', '1-0', 'pending', 'Other', at(2))
    expect(box.all('e1')[0].change).toEqual({ checkedIn: true, withdrawn: true })
    expect([box.count('e1'), box.count('e2'), box.count()]).toEqual([1, 1, 2])
  })

  it('stops at a dropped connection and keeps that change and the rest, in order', async () => {
    const { box } = make()
    for (const [i, g] of ['g1', 'g2', 'g3'].entries()) await box.putResult('e1', g, '1-0', 'pending', g, at(i))
    const tried: string[] = []
    const out = await box.flush(async (e) => { tried.push(e.targetId); if (e.targetId === 'g2') throw new TypeError('Failed to fetch') })
    expect(out).toMatchObject({ status: 'offline', sent: 1 })
    expect(tried).toEqual(['g1', 'g2'])
    expect(box.all().map((e) => e.targetId)).toEqual(['g2', 'g3'])
    expect(box.all()[0].attempts).toBe(1)
  })

  it('keeps everything on a 5xx, a login page, a 401 and a 403, and says which', async () => {
    const { box } = make()
    await box.putResult('e1', 'g1', '1-0', 'pending', 'one', at(0))
    expect(await box.flush(async () => { throw api('boom', 502) })).toMatchObject({ status: 'server', sent: 0 })
    expect(await box.flush(async () => { throw new ApiError('Request failed (403)', 403, { fromApi: false }) })).toMatchObject({ status: 'offline' })
    expect(await box.flush(async () => { throw api('expired', 401) })).toMatchObject({ status: 'signin' })
    expect(await box.flush(async () => { throw api('no', 403) })).toMatchObject({ status: 'access' })
    expect(box.count()).toBe(1)
  })

  it('keeps a refused change in the attention list, names it, and carries on with the rest', async () => {
    const { box } = make()
    await box.putResult('e1', 'g1', 'bogus', 'pending', 'Board 1, round 2\'s result', at(0))
    await box.putResult('e1', 'g2', '1-0', 'pending', 'Board 2', at(1))
    const out = await box.flush(async (e) => { if (e.targetId === 'g1') throw api('That is not a result', 400, { error: 'That is not a result' }) })
    expect(out).toMatchObject({ status: 'done', sent: 1, attention: 1 })
    expect(box.attention().map((e) => [e.label, e.state, e.message])).toEqual([['Board 1, round 2\'s result', 'refused', 'That is not a result']])
    expect(box.count()).toBe(0)
    // A later save does not clear it; only the director does.
    await box.putResult('e1', 'g3', '0-1', 'pending', 'Board 3', at(2))
    await box.flush(async () => undefined)
    expect(box.attention()).toHaveLength(1)
    await box.requeue(box.attention()[0].key)
    expect(box.count()).toBe(1)
    await box.putResult('e1', 'g4', '0-1', 'pending', 'Board 4', at(3))
    await box.discard(box.all().find((e) => e.targetId === 'g4')!.key)
    expect(box.all().map((e) => e.targetId)).toEqual(['g1'])
  })

  it('keeps a conflict, never sends over it, and lets the director use theirs or mine', async () => {
    const { box, backend } = make()
    await box.putResult('e1', 'g1', '1-0', 'pending', 'Board 12', at(0))
    await box.putResult('e1', 'g2', '0-1', 'pending', 'Board 13', at(1))
    const sent: string[] = []
    const out = await box.flush(async (e) => {
      if (e.targetId === 'g1') throw api('different', 409, { error: 'different', current: { result: '1/2-1/2' } })
      sent.push(e.targetId)
    })
    expect(out).toMatchObject({ sent: 1, attention: 1 })
    const [conflict] = box.attention()
    expect(conflict).toMatchObject({ state: 'conflict', result: '1-0', serverResult: '1/2-1/2' })
    expect(backend.data.size).toBe(1) // still on the device
    // The screen shows the server's value for it, not mine, while it waits.
    expect(overlayOutbox({ games: [{ id: 'g1', result: '1/2-1/2' }], roster: [] }, box.all()).games[0].result).toBe('1/2-1/2')
    // Use mine: queued again, expecting what the server holds, and carrying the choice.
    await box.requeue(conflict.key)
    const [again] = box.all()
    expect(again).toMatchObject({ state: 'queued', result: '1-0', expected: '1/2-1/2', resolved: { choice: 'used_mine', theirs: '1/2-1/2' } })
    await box.flush(async (e) => { sent.push(`${e.targetId}:${e.expected}`) })
    expect(sent).toEqual(['g2', 'g1:1/2-1/2'])
    expect(box.all()).toEqual([])
  })

  it('keeps a newer change entered while an older one was sending', async () => {
    const { box } = make()
    await box.putResult('e1', 'g1', '1-0', 'pending', 'one', at(0))
    await box.flush(async () => { await box.putResult('e1', 'g1', '0-1', 'pending', 'one', at(5)) })
    expect(box.all().map((e) => [e.result, e.expected])).toEqual([['0-1', 'pending']])
  })

  it('survives a restart: a second outbox on the same device finds the changes, and sent ones are gone', async () => {
    const backend = fakeBackend()
    const first = createOutbox('u1', { store: storeOf(backend), lock: sharedLock() })
    await first.putResult('e1', 'g1', '1-0', 'pending', 'one', at(0))
    await first.putRegistration('e1', 'r1', { checkedIn: true }, 'Ann', at(1))
    const second = createOutbox('u1', { store: storeOf(backend), lock: sharedLock() })
    await second.ready
    expect(second.all().map((e) => e.kind)).toEqual(['result', 'registration'])
    await second.flush(async () => undefined)
    const third = createOutbox('u1', { store: storeOf(backend), lock: sharedLock() })
    await third.ready
    expect(third.count()).toBe(0)
    expect(backend.data.size).toBe(0)
  })

  it('reads localStorage and ignores unreadable records', async () => {
    const data = new Map<string, string>([['outbox:u1:e1:result:gx', 'not json']])
    const storage = {
      getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k),
      key: (i: number) => [...data.keys()][i] ?? null, get length() { return data.size },
    }
    const box = createOutbox('u1', { store: storeOf(localStorageBackend(storage)), lock: sharedLock() })
    await box.ready
    expect(box.count()).toBe(0)
    await box.putResult('e1', 'g1', '1-0', 'pending', 'one', at(0))
    const again = createOutbox('u1', { store: storeOf(localStorageBackend(storage)), lock: sharedLock() })
    await again.ready
    expect(again.count()).toBe(1)
  })

  it('tells listeners when its contents change', async () => {
    const { box } = make()
    let n = 0
    const stop = box.subscribe(() => { n += 1 })
    await box.putResult('e1', 'g1', '1-0', 'pending', 'one', at(0))
    await box.flush(async () => undefined)
    stop()
    const seen = n
    await box.putResult('e1', 'g2', '1-0', 'pending', 'two', at(1))
    expect(seen).toBeGreaterThanOrEqual(2)
    expect(n).toBe(seen)
  })
})

describe('two tabs on one device', () => {
  it('each writes only its own record, and each sees the other\'s after reading again', async () => {
    const backend = fakeBackend()
    const lock = sharedLock()
    const a = createOutbox('u1', { store: storeOf(backend), lock })
    const b = createOutbox('u1', { store: storeOf(backend), lock })
    await a.ready; await b.ready
    await a.putResult('e1', 'g1', '1-0', 'pending', 'one', at(0))
    await b.putResult('e1', 'g2', '0-1', 'pending', 'two', at(1))
    expect([...backend.data.keys()].sort()).toEqual(['outbox:u1:e1:result:g1', 'outbox:u1:e1:result:g2'])
    await a.refresh()
    expect(a.all().map((e) => e.targetId)).toEqual(['g1', 'g2'])
    // B sends g1 and g2; A learns they are gone and does not send them again.
    await b.flush(async () => undefined)
    const aSent: string[] = []
    await a.flush(async (e) => { aSent.push(e.targetId) })
    expect(aSent).toEqual([])
    expect(backend.data.size).toBe(0)
  })

  it('lets only one tab upload at a time', async () => {
    const backend = fakeBackend()
    const lock = sharedLock()
    const a = createOutbox('u1', { store: storeOf(backend), lock })
    const b = createOutbox('u1', { store: storeOf(backend), lock })
    await a.putResult('e1', 'g1', '1-0', 'pending', 'one', at(0))
    let release: () => void = () => undefined
    const gate = new Promise<void>((r) => { release = r })
    const first = a.flush(async () => { await gate })
    await new Promise((r) => setTimeout(r, 5))
    expect(await b.flush(async () => undefined)).toMatchObject({ status: 'busy', sent: 0 })
    release()
    expect(await first).toMatchObject({ status: 'done', sent: 1 })
  })

  it('elects over a BroadcastChannel when there are no Web Locks: a tab that holds the lock answers a claim', async () => {
    const channels: FakeChannel[] = []
    class FakeChannel {
      onmessage: ((e: MessageEvent) => void) | null = null
      private listeners = new Set<(e: MessageEvent) => void>()
      constructor() { channels.push(this) }
      postMessage(data: unknown) { for (const c of channels) if (c !== this) { c.onmessage?.({ data } as MessageEvent); c.listeners.forEach((l) => l({ data } as MessageEvent)) } }
      addEventListener(_: string, l: (e: MessageEvent) => void) { this.listeners.add(l) }
      removeEventListener(_: string, l: (e: MessageEvent) => void) { this.listeners.delete(l) }
    }
    const tabA = channelLock(() => new FakeChannel() as unknown as BroadcastChannel, 20)
    const tabB = channelLock(() => new FakeChannel() as unknown as BroadcastChannel, 20)
    let release: () => void = () => undefined
    const gate = new Promise<void>((r) => { release = r })
    const first = tabA(async () => { await gate; return 'a' })
    await new Promise((r) => setTimeout(r, 40))
    expect(await tabB(async () => 'b')).toEqual({ ran: false })
    release()
    expect(await first).toEqual({ ran: true, value: 'a' })
    expect(await tabB(async () => 'b')).toEqual({ ran: true, value: 'b' })
  })
})

describe('what is saved on the device', () => {
  it('says the device took a change only when a lasting place did', async () => {
    const memoryOnly = createOutbox('u1', { store: storeOf(memoryBackend()), lock: sharedLock() })
    expect(await memoryOnly.putResult('e1', 'g1', '1-0', 'pending', 'one', at(0))).toBe(false)
    expect(memoryOnly.unsaved()).toBe(1)
    const lasting = createOutbox('u1', { store: storeOf(fakeBackend(), memoryBackend()), lock: sharedLock() })
    expect(await lasting.putResult('e1', 'g1', '1-0', 'pending', 'one', at(0))).toBe(true)
    expect(lasting.unsaved()).toBe(0)
  })

  it('does not swallow a failed write: the change is held in memory and counted as not saved', async () => {
    const backend = fakeBackend()
    backend.failPut = true
    const box = createOutbox('u1', { store: storeOf(backend, memoryBackend()), lock: sharedLock() })
    expect(await box.putResult('e1', 'g1', '1-0', 'pending', 'one', at(0))).toBe(false)
    expect(box.unsaved()).toBe(1)
    expect(box.storageFailed()).toBe(true)
    expect(box.count()).toBe(1)
    // It still uploads from memory, and then it is gone.
    await box.flush(async () => undefined)
    expect(box.unsaved()).toBe(0)
    expect(box.count()).toBe(0)
  })

  it('writes to every place, reads them all and merges by time, and removes from every place', async () => {
    const idb = fakeBackend('IndexedDB')
    const ls = fakeBackend('localStorage')
    const box = createOutbox('u1', { store: storeOf(idb, ls), lock: sharedLock() })
    await box.putResult('e1', 'g1', '1-0', 'pending', 'one', at(0))
    expect(idb.data.size).toBe(1)
    expect(ls.data.size).toBe(1)
    // localStorage holds a newer record than IndexedDB (a write that only reached it).
    const key = [...idb.data.keys()][0]
    ls.data.set(key, JSON.stringify({ ...JSON.parse(idb.data.get(key)!), result: '0-1', updatedAt: Date.now() + 10_000 }))
    const again = createOutbox('u1', { store: storeOf(idb, ls), lock: sharedLock() })
    await again.ready
    expect(again.all()[0].result).toBe('0-1')
    await again.flush(async () => undefined)
    expect(idb.data.size + ls.data.size).toBe(0)
  })

  it('does not bring back a change that one place could not forget', async () => {
    const idb = fakeBackend('IndexedDB')
    const ls = fakeBackend('localStorage')
    const box = createOutbox('u1', { store: storeOf(idb, ls), lock: sharedLock() })
    await box.putResult('e1', 'g1', '1-0', 'pending', 'one', at(0))
    ls.failRemove = true
    await box.flush(async () => undefined)
    expect(box.storageFailed()).toBe(true)
    await box.refresh()
    expect(box.count()).toBe(0)
  })

  it('never waits for ever on an IndexedDB that hangs: it gives up and the other places carry on', async () => {
    const hung = { open: () => ({}) } as unknown as IDBFactory
    const ls = fakeBackend('localStorage')
    const started = Date.now()
    const box = createOutbox('u1', { store: storeOf(indexedDbBackend(hung, 30), ls, memoryBackend()), lock: sharedLock() })
    await box.ready
    expect(await box.putResult('e1', 'g1', '1-0', 'pending', 'one', at(0))).toBe(true)
    expect(Date.now() - started).toBeLessThan(2000)
    expect(ls.data.size).toBe(1)
  })
})

describe('one user\'s changes and another\'s', () => {
  it('keeps them apart on one device, and never clears what belongs to another user or event', async () => {
    const backend = fakeBackend()
    const mine = createOutbox('u1', { store: storeOf(backend), lock: sharedLock() })
    const theirs = createOutbox('u2', { store: storeOf(backend), lock: sharedLock() })
    await mine.putResult('e1', 'g1', '1-0', 'pending', 'mine', at(0))
    await mine.putResult('e2', 'g5', '1-0', 'pending', 'other event', at(1))
    await theirs.putResult('e1', 'g1', '0-1', 'pending', 'theirs', at(2))
    await mine.refresh(); await theirs.refresh()
    expect(mine.all().map((e) => e.label)).toEqual(['mine', 'other event'])
    expect(theirs.all().map((e) => e.label)).toEqual(['theirs'])
    // The second user signs in: only theirs go; mine stay on the device, untouched.
    const sent: string[] = []
    await theirs.flush(async (e) => { sent.push(e.label) })
    expect(sent).toEqual(['theirs'])
    // Flushing one event leaves the other event's change alone.
    await mine.flush(async (e) => { sent.push(e.label) }, 'e1')
    expect(sent).toEqual(['theirs', 'mine'])
    expect([...backend.data.keys()]).toEqual(['outbox:u1:e2:result:g5'])
  })
})

describe('laying waiting changes over the server copy', () => {
  it('shows a waiting result and check-in on top of what the server holds, and says which are waiting', async () => {
    const box = createOutbox('u1', { store: storeOf(fakeBackend()), lock: sharedLock() })
    await box.putResult('e1', 'g1', '1-0', '*', 'one', at(0))
    await box.putRegistration('e1', 'r1', { checkedIn: true }, 'Ann', at(1))
    const server = {
      games: [{ id: 'g1', result: '*' }, { id: 'g2', result: '*' }],
      roster: [{ registration_id: 'r1', checked_in_at: null, withdrawn_at: null, bye_rounds: [] }, { registration_id: 'r2', checked_in_at: null, withdrawn_at: null, bye_rounds: [] }],
    }
    const shown = overlayOutbox(server, box.all('e1'))
    expect(shown.games.map((g) => g.result)).toEqual(['1-0', '*'])
    expect(shown.roster.map((p) => Boolean(p.checked_in_at))).toEqual([true, false])
    expect(waitingGameIds(box.all('e1'))).toEqual(['g1'])
    expect(overlayOutbox(server, [])).toBe(server)
  })
})

describe('the band\'s words', () => {
  const base = { pending: 0, attention: 0, phase: 'idle' as const, retrySeconds: 0, signIn: null, savedAt: '2026-10-24T18:41:00Z', offlineCopyAt: null, unsaved: 0, otherBusy: false }
  it('says All saved only when nothing waits, nothing needs attention and nothing is in flight', () => {
    expect(deviceStatusText(base)).toMatch(/^All saved at /)
    expect(deviceStatusText({ ...base, otherBusy: true })).toBe('Saving…')
    expect(deviceStatusText({ ...base, phase: 'sending' })).toBe('Saving…')
    expect(deviceStatusText({ ...base, attention: 1 })).toBe('1 needs your attention')
  })
  it('says Uploading only while a request is out, and the wait when it is waiting to retry', () => {
    expect(deviceStatusText({ ...base, pending: 2, phase: 'sending' })).toBe('Uploading 2 changes…')
    expect(deviceStatusText({ ...base, pending: 1, phase: 'waiting', retrySeconds: 30 })).toBe('Saved on this device · waiting to retry in 30 s · 1 change waiting')
    expect(deviceStatusText({ ...base, pending: 1 })).toBe('Saved on this device, will upload · 1 change waiting')
  })
  it('warns when no lasting storage took a change, and when sign-in or access is the trouble', () => {
    expect(deviceStatusText({ ...base, pending: 1, unsaved: 1 })).toBe('Not saved to this device: keep this tab open')
    expect(deviceStatusText({ ...base, pending: 1, signIn: 'signin' })).toBe('Sign in again to upload; your results are safe on this device')
    expect(deviceStatusText({ ...base, pending: 1, signIn: 'access' })).toBe('You may need to sign in again (or your access changed); your results are safe on this device')
  })
})

describe('the offline copy', () => {
  const make = () => storeOf(fakeBackend('IndexedDB'))
  it('belongs to the user who loaded it', async () => {
    const store = make()
    await saveOfflineCopy('u1', 'e1', { games: [] }, undefined, at(0), store)
    expect((await loadOfflineCopy('u1', 'e1', store))?.savedAt).toBe(at(0).toISOString())
    expect(await loadOfflineCopy('u2', 'e1', store)).toBeNull()
  })
  it('is not kept above its size cap', async () => {
    const store = make()
    await saveOfflineCopy('u1', 'e1', { blob: 'x'.repeat(OFFLINE_COPY_MAX_CHARS) }, undefined, at(0), store)
    expect(await loadOfflineCopy('u1', 'e1', store)).toBeNull()
  })
})

// A change keeps its records' shape across versions of this file.
it('writes records the next version can read', async () => {
  const backend = fakeBackend()
  const box = createOutbox('u1', { store: storeOf(backend), lock: sharedLock() })
  await box.putResult('e1', 'g1', '1-0', 'pending', 'one', at(0))
  const record = JSON.parse([...backend.data.values()][0]) as OutboxEntry
  expect(Object.keys(record).sort()).toEqual(['attempts', 'createdAt', 'eventId', 'expected', 'key', 'kind', 'label', 'result', 'state', 'targetId', 'updatedAt', 'userId'])
})
