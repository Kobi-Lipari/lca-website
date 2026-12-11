// test/integration/contracts/admin-series.test.ts
// GET and PUT /api/admin/series keep their contracts (domain/contracts/series.ts) through the real handler, guard and
// database, with the server's switch held on by a getter on the mocked module. Admin only, audited, validated. Made-up data.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { onRequestGet as adminGet, onRequestPut as adminPut } from '../../../functions/api/admin/series'
import { onRequestGet as standingsGet } from '../../../functions/api/series/[id]/standings'
import { seedAdmin, seedMember, seedTournament } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const adminSeriesResponseSchema = contracts['admin/series'].GET.response
const adminSeriesSaveResponseSchema = contracts['admin/series'].PUT.response

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../../functions/utils/series/switch', () => ({
  get SERIES_ON() { return flags.on },
}))

const scoring = { placePoints: [10, 8, 6], participation: 1, bestOf: null, tieRule: 'share' }
const audit = () => env.DB.prepare(`SELECT actor_id, action, target_label, detail FROM admin_audit_log WHERE action = 'series_list_set' ORDER BY rowid`).all<{ actor_id: string; detail: string }>()
const put = (as: string | undefined, body: unknown, aal: 'aal1' | 'aal2' = 'aal2') => invoke(adminPut, { method: 'PUT', as, aal, body })

beforeEach(async () => {
  resetHarness()
  flags.on = true
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM site_settings WHERE key = 'gp_series'`),
    env.DB.prepare(`DELETE FROM admin_audit_log WHERE action = 'series_list_set'`),
  ])
})

describe('GET /api/admin/series', () => {
  it('answers its contract with the list and the events to pick from', async () => {
    const admin = await seedAdmin()
    const t = await seedTournament({ name: 'Sample Pick Open', date: '2026-10-10' })
    const res = await invoke(adminGet, { as: admin })
    const body = await expectContract(res, adminSeriesResponseSchema)
    expect(body.series).toEqual([])
    expect(body.tournaments.some((x: { id: string }) => x.id === t)).toBe(true)
  })
  it('is for admins only, with a second factor, and 404 while the switch is off', async () => {
    const member = await seedMember({})
    expect((await invoke(adminGet, {})).status).toBe(401)
    expect((await invoke(adminGet, { as: member })).status).toBe(403)
    const admin = await seedAdmin()
    expect((await invoke(adminGet, { as: admin, aal: 'aal1' })).status).toBe(403)
    flags.on = false
    expect((await invoke(adminGet, { as: admin })).status).toBe(404)
  })
})

describe('PUT /api/admin/series', () => {
  it('saves the list, answers its contract, keeps the ids, audits the counts and feeds the standings read', async () => {
    const admin = await seedAdmin()
    const a = await seedTournament({ name: 'Sample Fall Open', date: '2026-10-10' })
    const b = await seedTournament({ name: 'Sample Winter Open', date: '2026-12-05' })
    const request = { series: [{ name: ' Sample Grand Prix ', season: '2026-27', scoring, events: [a, b] }] }
    expect(contracts['admin/series'].PUT.request.safeParse(request).success).toBe(true)
    const res = await put(admin, request)
    expect(res.status).toBe(200)
    const body = await expectContract(res, adminSeriesSaveResponseSchema)
    expect(body.series).toEqual([{ id: 1, name: 'Sample Grand Prix', season: '2026-27', scoring, events: [a, b] }])

    const again = await expectContract(await invoke(adminGet, { as: admin }), adminSeriesResponseSchema)
    expect(again.series[0].events).toEqual([a, b])

    const rows = (await audit()).results
    expect(rows).toHaveLength(1)
    expect(rows[0].actor_id).toBe(admin)
    expect(JSON.parse(rows[0].detail)).toEqual({ series: 1, events: 2 })
    expect(rows[0].detail).not.toContain('Sample Grand Prix')

    const standings = await invoke(standingsGet, { path: '/api/series/1/standings', params: { id: '1' } })
    expect(standings.status).toBe(200)
  })

  it('removes the row on an empty list', async () => {
    const admin = await seedAdmin()
    await put(admin, { series: [{ name: 'S', season: '2026-27', scoring, events: [] }] })
    expect((await put(admin, { series: [] })).status).toBe(200)
    expect(await env.DB.prepare(`SELECT 1 AS x FROM site_settings WHERE key = 'gp_series'`).first()).toBeNull()
  })

  it('refuses a bad list in words, an event that does not exist, and saves nothing', async () => {
    const admin = await seedAdmin()
    const bad = await put(admin, { series: [{ name: '', season: '2026-27', scoring, events: [] }] })
    expect(bad.status).toBe(400)
    expect(((await bad.json()) as { error: string }).error).toBe('Series 1 needs a name.')
    const ghost = await put(admin, { series: [{ name: 'S', season: '2026-27', scoring, events: ['no-such-event'] }] })
    expect(ghost.status).toBe(400)
    expect(((await ghost.json()) as { error: string }).error).toMatch(/could not be found/)
    expect((await put(admin, 'nonsense')).status).toBe(400)
    expect(await env.DB.prepare(`SELECT 1 AS x FROM site_settings WHERE key = 'gp_series'`).first()).toBeNull()
    expect((await audit()).results).toHaveLength(0)
  })

  it('is for admins only, with a second factor, and 404 while the switch is off', async () => {
    const member = await seedMember({})
    const admin = await seedAdmin()
    const ok = { series: [] }
    expect((await put(undefined, ok)).status).toBe(401)
    expect((await put(member, ok)).status).toBe(403)
    expect((await put(admin, ok, 'aal1')).status).toBe(403)
    flags.on = false
    expect((await put(admin, ok)).status).toBe(404)
  })
})
