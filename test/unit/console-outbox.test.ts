// The director console's outbox (src/areas/workspace/consoleOutbox.ts): every
// change waits on the device until the server has it; each game and player
// keeps its newest change; a dropped connection, a server error or an expired
// sign-in keeps the change, and only a definite 4xx drops it, by name.
import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/http'
import { backoffMs, classifyFailure, createOutbox, overlayOutbox, OUTBOX_KEY } from '@/areas/workspace/consoleOutbox'
import { memoryStore, textStore, indexedDbStore } from '@/areas/workspace/deviceStore'

const at = (m: number) => new Date(Date.UTC(2026, 9, 24, 19, m))

describe('classifying a failed send', () => {
  it('keeps the change for a dropped connection, a 5xx, a timeout and too many requests', () => {
    for (const err of [new TypeError('Failed to fetch'), new ApiError('x', 500), new ApiError('x', 503), new ApiError('x', 408), new ApiError('x', 429)]) {
      expect(classifyFailure(err)).toBe('retry')
    }
  })
  it('asks for a new sign-in on 401 and refuses on any other 4xx', () => {
    expect(classifyFailure(new ApiError('x', 401))).toBe('signin')
    for (const status of [400, 403, 404, 409, 422]) expect(classifyFailure(new ApiError('x', status))).toBe('refused')
  })
  it('backs off 2, 4, 8 seconds and stops at 30', () => {
    expect([1, 2, 3, 4, 5, 9].map(backoffMs)).toEqual([2000, 4000, 8000, 16000, 30000, 30000])
  })
})

describe('the outbox', () => {
  it('keeps only the newest result for a game, and sends oldest game first', async () => {
    const box = createOutbox(memoryStore())
    await box.putResult('e1', 'g1', '1-0', 'Board 1', at(0))
    await box.putResult('e1', 'g2', '0-1', 'Board 2', at(1))
    await box.putResult('e1', 'g1', '1/2-1/2', 'Board 1', at(2))
    expect(box.all().map((e) => [e.targetId, e.result])).toEqual([['g1', '1/2-1/2'], ['g2', '0-1']])
    const sent: string[] = []
    const out = await box.flush(async (e) => { sent.push(`${e.targetId}:${e.result}`) })
    expect(out).toMatchObject({ status: 'done', sent: 2 })
    expect(sent).toEqual(['g1:1/2-1/2', 'g2:0-1'])
    expect(box.count()).toBe(0)
  })

  it('merges changes to one player and keeps them apart from other events', async () => {
    const box = createOutbox(memoryStore())
    await box.putRegistration('e1', 'r1', { checkedIn: true }, 'Ann', at(0))
    await box.putRegistration('e1', 'r1', { withdrawn: true }, 'Ann', at(1))
    await box.putResult('e2', 'g9', '1-0', 'Other', at(2))
    expect(box.all('e1')[0].change).toEqual({ checkedIn: true, withdrawn: true })
    expect(box.count('e1')).toBe(1)
    expect(box.count('e2')).toBe(1)
    expect(box.count()).toBe(2)
  })

  it('stops at a dropped connection and keeps that change and the rest, in order', async () => {
    const box = createOutbox(memoryStore())
    await box.putResult('e1', 'g1', '1-0', 'one', at(0))
    await box.putResult('e1', 'g2', '0-1', 'two', at(1))
    await box.putResult('e1', 'g3', '1-0', 'three', at(2))
    const tried: string[] = []
    const out = await box.flush(async (e) => {
      tried.push(e.targetId)
      if (e.targetId === 'g2') throw new TypeError('Failed to fetch')
    })
    expect(out).toMatchObject({ status: 'offline', sent: 1 })
    expect(tried).toEqual(['g1', 'g2'])
    expect(box.all().map((e) => e.targetId)).toEqual(['g2', 'g3'])
    expect(box.all()[0].attempts).toBe(1)
  })

  it('keeps everything on a 5xx and on a 401, and says which', async () => {
    const box = createOutbox(memoryStore())
    await box.putResult('e1', 'g1', '1-0', 'one', at(0))
    expect(await box.flush(async () => { throw new ApiError('boom', 502) })).toMatchObject({ status: 'server', sent: 0 })
    expect(await box.flush(async () => { throw new ApiError('expired', 401) })).toMatchObject({ status: 'signin', sent: 0 })
    expect(box.count()).toBe(1)
  })

  it('drops a refused change, names it, and carries on with the rest', async () => {
    const box = createOutbox(memoryStore())
    await box.putResult('e1', 'g1', 'bogus', 'Board 1, round 2\'s result', at(0))
    await box.putResult('e1', 'g2', '1-0', 'Board 2', at(1))
    const out = await box.flush(async (e) => { if (e.targetId === 'g1') throw new ApiError('That is not a result', 400) })
    expect(out).toMatchObject({ status: 'done', sent: 1 })
    expect(out.refused).toEqual([{ label: 'Board 1, round 2\'s result', message: 'That is not a result', status: 400 }])
    expect(box.count()).toBe(0)
  })

  it('keeps a newer result entered while an older one was sending', async () => {
    const box = createOutbox(memoryStore())
    await box.putResult('e1', 'g1', '1-0', 'one', at(0))
    await box.flush(async () => { await box.putResult('e1', 'g1', '0-1', 'one', at(5)) })
    expect(box.all().map((e) => e.result)).toEqual(['0-1'])
  })

  it('survives a restart: a second outbox on the same store finds the changes', async () => {
    const store = memoryStore()
    const first = createOutbox(store)
    await first.putResult('e1', 'g1', '1-0', 'one', at(0))
    await first.putRegistration('e1', 'r1', { checkedIn: true }, 'Ann', at(1))
    const second = createOutbox(store)
    await second.ready
    expect(second.all().map((e) => e.key)).toEqual(['result:e1:g1', 'registration:e1:r1'])
    await second.flush(async () => undefined)
    const third = createOutbox(store)
    await third.ready
    expect(third.count()).toBe(0)
  })

  it('survives a restart through localStorage and ignores unreadable contents', async () => {
    const data = new Map<string, string>([[OUTBOX_KEY, 'not json']])
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) }
    const first = createOutbox(textStore(storage))
    await first.ready
    expect(first.count()).toBe(0)
    await first.putResult('e1', 'g1', '1-0', 'one', at(0))
    const again = createOutbox(textStore(storage))
    await again.ready
    expect(again.count()).toBe(1)
  })

  it('falls back to localStorage when IndexedDB is missing, and never throws on refused storage', async () => {
    const refused = { getItem: () => { throw new Error('no') }, setItem: () => { throw new Error('no') }, removeItem: () => { throw new Error('no') } }
    const box = createOutbox(indexedDbStore(null, textStore(refused)))
    await box.putResult('e1', 'g1', '1-0', 'one', at(0))
    expect(box.count()).toBe(1)
  })

  it('tells listeners when its contents change', async () => {
    const box = createOutbox(memoryStore())
    let n = 0
    const stop = box.subscribe(() => { n += 1 })
    await box.putResult('e1', 'g1', '1-0', 'one', at(0))
    await box.flush(async () => undefined)
    stop()
    await box.putResult('e1', 'g2', '1-0', 'two', at(1))
    expect(n).toBeGreaterThanOrEqual(2)
    const seen = n
    await box.putResult('e1', 'g3', '1-0', 'three', at(2))
    expect(n).toBe(seen)
  })
})

describe('laying waiting changes over the server copy', () => {
  it('shows a waiting result and check-in on top of what the server holds', async () => {
    const box = createOutbox(memoryStore())
    await box.putResult('e1', 'g1', '1-0', 'one', at(0))
    await box.putRegistration('e1', 'r1', { checkedIn: true }, 'Ann', at(1))
    const server = {
      games: [{ id: 'g1', result: '*' }, { id: 'g2', result: '*' }],
      roster: [{ registration_id: 'r1', checked_in_at: null, withdrawn_at: null, bye_rounds: [] }, { registration_id: 'r2', checked_in_at: null, withdrawn_at: null, bye_rounds: [] }],
    }
    const shown = overlayOutbox(server, box.all('e1'))
    expect(shown.games.map((g) => g.result)).toEqual(['1-0', '*'])
    expect(shown.roster.map((p) => Boolean(p.checked_in_at))).toEqual([true, false])
    expect(overlayOutbox(server, [])).toBe(server)
  })
})
