// test/integration/follows.test.ts
// Follows and the guardian rule of WS07: a follow is added and removed through the endpoints, and a guardian needs no
// follow for a registered child, since the child's entry already reaches them (the follower's own line is never added
// on top of it). The three tables are made here, their migration being pending. Every person is made up.
import { env } from 'cloudflare:test'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestDelete as followsDelete, onRequestGet as followsGet, onRequestPost as followsPost } from '../../functions/api/me/follows'
import { enqueueRoundAlerts } from '../../functions/utils/live/roundAlerts'
import { seedMember, seedRegistration, seedTournament } from './factories'
import { invoke, resetHarness } from './harness'
import { clearAlertTables, createAlertTables, dropAlertTables } from './helpers/alertTables'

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

beforeAll(createAlertTables)
afterAll(dropAlertTables)
beforeEach(async () => {
  resetHarness()
  await clearAlertTables()
})

describe('follows', () => {
  it('follow and unfollow a player, listed in the order made', async () => {
    const me = await seedMember()
    await invoke(followsPost, { method: 'POST', as: me, body: { kind: 'player', key: '30000001' } })
    await invoke(followsPost, { method: 'POST', as: me, body: { kind: 'player', key: '30000002' } })
    let list = (await (await invoke(followsGet, { as: me })).json<{ follows: Array<{ key: string }> }>()).follows
    expect(list.map((f) => f.key)).toEqual(['30000001', '30000002'])
    await invoke(followsDelete, { method: 'DELETE', as: me, body: { kind: 'player', key: '30000001' } })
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
})
