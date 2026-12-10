// test/integration/me-follows.test.ts
//
// GET, POST and DELETE /api/me/follows (WS07). Every person, club and event here is made up.
//
// What it holds: signed out is refused on all three; a player, a club and an event are followed and left, the list
// kept oldest first; a repeated POST or DELETE changes nothing; a follow is private to the follower (another member's
// list, another member's DELETE, and a body that names someone else all leave it alone); the refusals (bad kind, bad
// US Chess ID, unknown club, unknown or hidden event the same 404, the cap, the rate limit); a database before the
// migration; and a follower's rows going with the follower.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestDelete, onRequestGet, onRequestPost, FOLLOW_WRITES_AN_HOUR, MAX_FOLLOWS } from '../../functions/api/me/follows'
import { seedClub, seedMember, seedTournament } from './factories'
import { invoke, resetHarness } from './harness'

const KEY = { SIGNING_SECRET: 'example-made-up-signing-key-for-follows-tests' }
type List = { follows: Array<{ kind: string; key: string; createdAt: string }> }

const get = (as?: string) => invoke(onRequestGet, { path: '/api/me/follows', as })
const post = (as: string | undefined, body: unknown, env?: Record<string, unknown>) =>
  invoke(onRequestPost, { method: 'POST', path: '/api/me/follows', as, body, env: { ...KEY, ...env } })
const del = (as: string | undefined, body: unknown) =>
  invoke(onRequestDelete, { method: 'DELETE', path: '/api/me/follows', as, body, env: KEY })
const keys = async (res: { json: <T>() => Promise<T> }) => (await res.json<List>()).follows.map((f) => `${f.kind}:${f.key}`)

beforeEach(async () => {
  resetHarness()
  await env.DB.prepare('DELETE FROM follows').run()
  await env.DB.prepare('DELETE FROM rate_limits').run()
})

describe('signed out', () => {
  it('is refused on all three, and writes nothing', async () => {
    expect((await get()).status).toBe(401)
    expect((await post(undefined, { kind: 'player', key: '30000001' })).status).toBe(401)
    expect((await del(undefined, { kind: 'player', key: '30000001' })).status).toBe(401)
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM follows').first<{ n: number }>())?.n).toBe(0)
  })
})

describe('following and leaving', () => {
  it('follows a player, a club and an event, listed oldest first, answered private and not stored', async () => {
    const me = await seedMember()
    const club = await seedClub({ id: 'follow-club' })
    const event = await seedTournament({ id: 'follow-event' })
    expect(await keys(await get(me))).toEqual([])
    await post(me, { kind: 'player', key: '30000001' })
    await post(me, { kind: 'club', key: club })
    const last = await post(me, { kind: 'event', key: event })
    expect(last.status).toBe(200)
    expect(last.response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(await keys(last)).toEqual(['player:30000001', `club:${club}`, `event:${event}`])
    expect(await keys(await get(me))).toEqual(['player:30000001', `club:${club}`, `event:${event}`])
  })

  it('is idempotent: following twice holds one row, leaving what is not followed answers the list as it is', async () => {
    const me = await seedMember()
    await post(me, { kind: 'player', key: '30000001' })
    expect(await keys(await post(me, { kind: 'player', key: '30000001' }))).toEqual(['player:30000001'])
    expect(await keys(await del(me, { kind: 'player', key: '30000009' }))).toEqual(['player:30000001'])
    expect(await keys(await del(me, { kind: 'player', key: '30000001' }))).toEqual([])
    expect(await keys(await del(me, { kind: 'player', key: '30000001' }))).toEqual([])
  })

  it('trims the key, and a key spelled with spaces is the same follow', async () => {
    const me = await seedMember()
    await post(me, { kind: 'player', key: ' 30000001 ' })
    expect(await keys(await post(me, { kind: 'player', key: '30000001' }))).toEqual(['player:30000001'])
  })
})

describe('a follow is private to the follower', () => {
  it('shows each person only their own list, and another person\'s DELETE leaves it', async () => {
    const [a, b] = [await seedMember(), await seedMember()]
    await post(a, { kind: 'player', key: '30000001' })
    expect(await keys(await get(b))).toEqual([])
    expect(await keys(await del(b, { kind: 'player', key: '30000001' }))).toEqual([])
    expect(await keys(await get(a))).toEqual(['player:30000001'])
  })

  it('takes the follower from the login, never from the body', async () => {
    const [a, b] = [await seedMember(), await seedMember()]
    const res = await post(a, { kind: 'player', key: '30000002', memberId: b, member_id: b })
    expect(await keys(res)).toEqual(['player:30000002'])
    expect(await keys(await get(b))).toEqual([])
    const rows = (await env.DB.prepare('SELECT member_id FROM follows').all<{ member_id: string }>()).results
    expect(rows).toEqual([{ member_id: a }])
  })
})

describe('refusals', () => {
  it('refuses a bad body and a bad player ID with words, and writes nothing', async () => {
    const me = await seedMember()
    for (const body of [{}, { kind: 'team', key: 'x' }, { kind: 'player' }, { kind: 'player', key: '' }, { kind: 'player', key: 'x'.repeat(81) }, { kind: 'player', key: 'not-an-id' }, { kind: 'player', key: '1234567' }]) {
      const res = await post(me, body)
      expect(res.status, JSON.stringify(body)).toBe(400)
      expect(typeof (await res.json<{ error: string }>()).error).toBe('string')
    }
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM follows').first<{ n: number }>())?.n).toBe(0)
  })

  it('answers an unknown club, an unknown event and a hidden draft the same 404', async () => {
    const me = await seedMember()
    const draft = await seedTournament({ id: 'follow-draft' })
    await env.DB.prepare('UPDATE tournaments SET is_visible = 0 WHERE id = ?').bind(draft).run()
    expect((await post(me, { kind: 'club', key: 'no-such-club' })).status).toBe(404)
    const unknown = await post(me, { kind: 'event', key: 'no-such-event' })
    const hidden = await post(me, { kind: 'event', key: draft })
    expect(unknown.status).toBe(404)
    expect(hidden.status).toBe(404)
    expect(await hidden.json()).toEqual(await unknown.json())
  })

  it('holds a person to MAX_FOLLOWS and says so in words, still answering a follow already held', async () => {
    const me = await seedMember()
    const rows = Array.from({ length: MAX_FOLLOWS }, (_, i) => env.DB.prepare("INSERT INTO follows (member_id, target_kind, target_key) VALUES (?, 'player', ?)").bind(me, String(10000000 + i)))
    await env.DB.batch(rows)
    const over = await post(me, { kind: 'player', key: '20000000' })
    expect(over.status).toBe(409)
    expect((await over.json<{ error: string }>()).error).toContain(String(MAX_FOLLOWS))
    expect((await post(me, { kind: 'player', key: '10000000' })).status).toBe(200)
    expect((await del(me, { kind: 'player', key: '10000000' })).status).toBe(200)
    expect((await post(me, { kind: 'player', key: '20000000' })).status).toBe(200)
  })
})

describe('the rate limit', () => {
  it('counts a person\'s writes and refuses with a 429 after FOLLOW_WRITES_AN_HOUR, leaving reads alone', async () => {
    const me = await seedMember()
    const other = await seedMember()
    for (let i = 0; i < FOLLOW_WRITES_AN_HOUR; i++) {
      expect((await post(me, { kind: 'player', key: String(30000000 + (i % 3)) })).status).toBe(200)
    }
    const refused = await post(me, { kind: 'player', key: '30000009' })
    expect(refused.status).toBe(429)
    expect((await del(me, { kind: 'player', key: '30000000' })).status).toBe(429)
    expect((await get(me)).status).toBe(200)
    expect((await post(other, { kind: 'player', key: '30000009' })).status).toBe(200)
  })

  it('says it cannot save, with a 503, when the limiter has no signing key', async () => {
    const me = await seedMember()
    const res = await post(me, { kind: 'player', key: '30000001' }, { SIGNING_SECRET: '' })
    expect(res.status).toBe(503)
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM follows').first<{ n: number }>())?.n).toBe(0)
  })
})

describe('a database before migration 0101', () => {
  // A database whose `follows` table is not there yet: any statement that names it fails the way D1 does.
  const lagging = new Proxy(env.DB, {
    get(target, prop) {
      if (prop === 'prepare') {
        return (sql: string) => {
          if (/\bfollows\b/.test(sql)) throw new Error('D1_ERROR: no such table: follows: SQLITE_ERROR')
          return target.prepare(sql)
        }
      }
      const value = Reflect.get(target, prop, target)
      return typeof value === 'function' ? value.bind(target) : value
    },
  })

  it('answers an empty list to a read and a 503 to a write', async () => {
    const me = await seedMember()
    const read = await invoke(onRequestGet, { path: '/api/me/follows', as: me, env: { DB: lagging } })
    expect(read.status).toBe(200)
    expect(await read.json()).toEqual({ follows: [] })
    expect((await post(me, { kind: 'player', key: '30000001' }, { DB: lagging })).status).toBe(503)
  })
})

describe('a follower\'s rows go with the follower', () => {
  it('deleting a member deletes their follows and no one else\'s', async () => {
    const [a, b] = [await seedMember(), await seedMember()]
    await post(a, { kind: 'player', key: '30000001' })
    await post(b, { kind: 'player', key: '30000001' })
    await env.DB.prepare('DELETE FROM members WHERE id = ?').bind(a).run()
    const rows = (await env.DB.prepare('SELECT member_id FROM follows').all<{ member_id: string }>()).results
    expect(rows).toEqual([{ member_id: b }])
  })
})
