// test/integration/follows.test.ts
// Follows and the guardian rule of WS07: a follow is added and removed through the endpoints, and a guardian needs no
// follow for a registered child, since the child's entry already reaches them (the follower's own line is never added
// on top of it). The three tables are made here, their migration being pending. Every person is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestDelete as followsDelete, onRequestGet as followsGet, onRequestPost as followsPost } from '../../functions/api/me/follows'
import { enqueueRoundAlerts } from '../../functions/utils/live/roundAlerts'
import { onRequestDelete as memberDelete } from '../../functions/api/admin/members/[id]'
import { onRequestPost as unsubscribePost } from '../../functions/api/round-alerts/unsubscribe/[token]'
import { UNSUBSCRIBE_PURPOSE } from '../../functions/utils/live/alerts'
import { MAX_FOLLOWS } from '../../functions/utils/live/alertsDb'
import { signToken } from '../../functions/utils/tokens'
import { seedAdmin, seedClub, seedMember, seedRegistration, seedTournament } from './factories'
import { invoke, resetHarness } from './harness'
import { clearAlertTables } from './helpers/alertTables'

const flags = vi.hoisted(() => ({ follower: true }))
vi.mock('../../functions/utils/live/alerts', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/live/alerts')>()
  return {
    ...real,
    get ROUND_ALERTS_ON() {
      return true
    },
    get FOLLOWER_ALERTS_ON() {
      return flags.follower
    },
  }
})

const KEY = { SIGNING_SECRET: 'example-made-up-signing-key-for-follows-test' }

beforeEach(async () => {
  resetHarness()
  await clearAlertTables()
})

describe('follows', () => {
  it('follow and unfollow a player, listed in the order made', async () => {
    // A person's own player and their child's are the only players they may follow.
    const me = await seedMember({ uscfId: '30000001' })
    const kid = await seedMember({ uscfId: '30000002' })
    await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(me, kid).run()
    await invoke(followsPost, { method: 'POST', as: me, body: { kind: 'player', key: '30000001' }, env: KEY })
    await invoke(followsPost, { method: 'POST', as: me, body: { kind: 'player', key: '30000002' }, env: KEY })
    let list = (await (await invoke(followsGet, { as: me })).json<{ follows: Array<{ key: string }> }>()).follows
    expect(list.map((f) => f.key)).toEqual(['30000001', '30000002'])
    await invoke(followsDelete, { method: 'DELETE', as: me, body: { kind: 'player', key: '30000001' }, env: KEY })
    list = (await (await invoke(followsGet, { as: me })).json<{ follows: Array<{ key: string }> }>()).follows
    expect(list.map((f) => f.key)).toEqual(['30000002'])
  })

  it('reaches a guardian for each registered child with no follow rows, and never twice when they also follow the child', async () => {
    const t = await seedTournament({ name: 'Sample Open' })
    const parent = await seedMember({ email: 'pat@sample.test.lca' })
    const kids: string[] = []
    for (const [name, uscf] of [['Maya', '30000011'], ['Leo', '30000012']]) {
      const id = await seedMember({ fullName: `${name} Sample`, email: 'pat@sample.test.lca', uscfId: uscf })
      await env.DB.prepare('UPDATE members SET guardian_id = ?, first_name = ? WHERE id = ?').bind(parent, name, id).run()
      await seedRegistration({ tournamentId: t, memberId: id })
      kids.push(id)
    }
    await env.DB.prepare("INSERT INTO follows (member_id, target_kind, target_key) VALUES (?, 'player', '30000011')").bind(parent).run()
    await enqueueRoundAlerts(env.DB, { tournamentId: t, round: 1, notify: true })
    const rows = (await env.DB.prepare('SELECT email, payload_json FROM notifications').all<{ email: string; payload_json: string }>()).results
    expect(rows).toHaveLength(1)
    const lines = JSON.parse(rows[0].payload_json).lines as Array<{ name: string; reason: string }>
    expect(lines.map((l) => `${l.name}:${l.reason}`)).toEqual(['Maya:guardian', 'Leo:guardian'])
  })

  it('deleting a member who follows something and has alerts succeeds and takes those rows', async () => {
    const t = await seedTournament({ name: 'Sample Open' })
    const me = await seedMember({ email: 'sam@sample.test.lca' })
    const reg = await seedRegistration({ tournamentId: t, memberId: me })
    await invoke(followsPost, { method: 'POST', as: me, body: { kind: 'player', key: '30000001' }, env: KEY })
    await env.DB.prepare("INSERT INTO round_alert_optouts (registration_id, member_id) VALUES (?, ?)").bind(reg, me).run()
    await env.DB.prepare("INSERT INTO notifications (kind, member_id, email, dedupe_key, payload_json) VALUES ('round', ?, 'sam@sample.test.lca', 'round:t:1:m', '{}')").bind(me).run()
    const admin = await seedAdmin()
    const res = await invoke(memberDelete, { method: 'DELETE', as: admin, params: { id: me } })
    expect(res.status).toBe(200)
    for (const table of ['follows', 'round_alert_optouts', 'notifications']) {
      expect((await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE member_id = ?`).bind(me).first<{ n: number }>())?.n, table).toBe(0)
    }
  })

  it('refuses past the hour\'s limit in words, for a follow and an unfollow together, counting each member apart', async () => {
    const me = await seedMember({ uscfId: '30000001' })
    const other = await seedMember({ uscfId: '30000002' })
    for (let i = 0; i < 120; i++) {
      const status = (await invoke(i % 2 ? followsDelete : followsPost, { method: i % 2 ? 'DELETE' : 'POST', as: me, body: { kind: 'player', key: '30000001' }, env: KEY })).status
      expect(status).toBe(200)
    }
    const refused = await invoke(followsPost, { method: 'POST', as: me, body: { kind: 'player', key: '30000002' }, env: KEY })
    expect(refused.status).toBe(429)
    expect((await refused.json<{ error: string }>()).error).toBe('You are changing follows too fast. Try again later.')
    expect((await invoke(followsDelete, { method: 'DELETE', as: me, body: { kind: 'player', key: '30000001' }, env: KEY })).status).toBe(429)
    expect((await invoke(followsPost, { method: 'POST', as: other, body: { kind: 'player', key: '30000002' }, env: KEY })).status).toBe(200)
  })

  const ask = (as: string, kind: string, key: string, method: 'POST' | 'DELETE' = 'POST') =>
    invoke(method === 'POST' ? followsPost : followsDelete, { method, as, body: { kind, key }, env: KEY })
  const keysOf = async (member: string) => (await env.DB.prepare('SELECT target_kind AS k, target_key AS t FROM follows WHERE member_id = ? ORDER BY target_kind, target_key').bind(member).all<{ k: string; t: string }>()).results.map((r) => `${r.k}:${r.t}`)

  it('lets a person follow only themselves and their own children as players, and anyone follow clubs and events', async () => {
    const me = await seedMember({ uscfId: '30000001' })
    const kid = await seedMember({ uscfId: '30000002' })
    await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(me, kid).run()
    const stranger = await seedMember({ uscfId: '30000003' })
    const t = await seedTournament()
    const club = await seedClub()
    expect((await ask(me, 'player', '30000001')).status).toBe(200)
    expect((await ask(me, 'player', '30000002')).status).toBe(200)
    // Another family's player, and an ID nobody holds, are refused in words, and nothing is written.
    const refused = await ask(me, 'player', '30000003')
    expect(refused.status).toBe(403)
    expect((await refused.json<{ error: string }>()).error).toBe('You can follow yourself and your own children. Clubs and events can be followed by anyone.')
    expect((await ask(me, 'player', '39999999')).status).toBe(403)
    // A child cannot follow their parent's other children, and a stranger cannot follow this household.
    expect((await ask(kid, 'player', '30000001')).status).toBe(403)
    expect((await ask(stranger, 'player', '30000001')).status).toBe(403)
    expect((await ask(stranger, 'club', club)).status).toBe(200)
    expect((await ask(stranger, 'event', t)).status).toBe(200)
    expect(await keysOf(me)).toEqual(['player:30000001', 'player:30000002'])
  })

  it('answers a hidden event as not found, and counts the change against the limit before it looks anything up', async () => {
    const me = await seedMember()
    const hidden = await seedTournament()
    await env.DB.prepare('UPDATE tournaments SET is_visible = 0 WHERE id = ?').bind(hidden).run()
    expect((await ask(me, 'event', hidden)).status).toBe(404)
    expect((await ask(me, 'event', 'no-such-event')).status).toBe(404)
    // Past the hour's count, a made-up id costs the same as a real one: 429, not 404.
    for (let i = 0; i < 118; i++) await ask(me, 'event', 'no-such-event')
    const over = await ask(me, 'event', 'no-such-event')
    expect(over.status).toBe(429)
    expect((await over.json<{ error: string }>()).error).toBe('You are changing follows too fast. Try again later.')
  })

  it('takes the last place in the cap in the insert itself, so two at once cannot both have it', async () => {
    const me = await seedMember()
    const values = Array.from({ length: MAX_FOLLOWS - 1 }, (_, i) => `('${me}', 'player', 'p${i}')`).join(', ')
    await env.DB.prepare(`INSERT INTO follows (member_id, target_kind, target_key) VALUES ${values}`).run()
    const a = await seedClub({ name: 'Cap A' })
    const b = await seedClub({ name: 'Cap B' })
    const both = await Promise.all([ask(me, 'club', a), ask(me, 'club', b)])
    expect(both.map((r) => r.status).sort()).toEqual([200, 409])
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM follows WHERE member_id = ?').bind(me).first()).toEqual({ n: MAX_FOLLOWS })
  })

  it('stops following only the event with the unsubscribe link, leaving every other follow, a player in it among them', async () => {
    const t = await seedTournament({ name: 'Sample Open' })
    const me = await seedMember({ uscfId: '30000001' })
    const other = await seedTournament({ name: 'Other Open' })
    await seedRegistration({ tournamentId: t, memberId: me })
    await ask(me, 'event', t)
    await ask(me, 'event', other)
    await ask(me, 'player', '30000001')
    const token = await signToken(KEY.SIGNING_SECRET, UNSUBSCRIBE_PURPOSE, { m: me, t }, 3600)
    const res = await invoke(unsubscribePost, { method: 'POST', params: { token }, headers: { Accept: 'application/json' }, env: KEY as never })
    expect(res.status).toBe(200)
    expect(await keysOf(me)).toEqual([`event:${other}`, 'player:30000001'])
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM round_alert_optouts WHERE member_id = ?').bind(me).first()).toEqual({ n: 1 })
    // A second press changes nothing.
    expect((await invoke(unsubscribePost, { method: 'POST', params: { token }, headers: { Accept: 'application/json' }, env: KEY as never })).status).toBe(200)
    expect(await keysOf(me)).toEqual([`event:${other}`, 'player:30000001'])
  })
})
