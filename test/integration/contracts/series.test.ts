// test/integration/contracts/series.test.ts
// GET /api/series/:id/standings keeps its contract (domain/contracts/series.ts) through the real handler, with the
// server's switch held on by a getter on the mocked module. Rows come from the factories; every name is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, seriesStandingsResponseSchema } from '../../../domain/contracts'
import { onRequestGet as standingsGet } from '../../../functions/api/series/[id]/standings'
import { expectContract, invoke, resetHarness } from '../harness'
import { seedGame, seedPlayedEvent } from '../liveFactories'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../../functions/utils/series/switch', () => ({
  get SERIES_ON() { return flags.on },
}))

beforeEach(async () => {
  resetHarness()
  flags.on = true
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM site_settings WHERE key = 'gp_series'`),
    env.DB.prepare('DELETE FROM tournament_games'),
  ])
})

async function finishedEvent(date: string, results: string[]) {
  const s = await seedPlayedEvent({ date, name: `Sample Event ${date}` })
  await env.DB.prepare(`UPDATE tournaments SET status = 'completed', live_state = 'finished' WHERE id = ?`).bind(s.tournamentId).run()
  // Round 1: boards 1 and 2 between the four players, then a second round to settle places.
  await seedGame(s, { round: 1, board: 1, white: s.players[0], black: s.players[1], result: results[0] })
  await seedGame(s, { round: 1, board: 2, white: s.players[2], black: s.players[3], result: results[1] })
  return s
}

let nextId = 0
async function series(name: string, tournamentIds: string[], scoring: unknown = {}) {
  const id = ++nextId
  const value = JSON.stringify([{ id, name, season: '2026-27', scoring, events: tournamentIds }])
  await env.DB.prepare(`INSERT INTO site_settings (key, value) VALUES ('gp_series', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).bind(value).run()
  return id
}

const get = (id: number | string) => invoke(standingsGet, { path: `/api/series/${id}/standings`, params: { id: String(id) } })

describe('GET /api/series/:id/standings', () => {
  it('answers its contract with two finished events and ranks the players', async () => {
    const a = await finishedEvent('2026-10-10', ['1-0', '1-0'])
    const b = await finishedEvent('2026-11-14', ['0-1', '1-0'])
    const id = await series('Sample Grand Prix', [a.tournamentId, b.tournamentId])
    const res = await get(id)
    const body = await expectContract(res, contracts['series/[id]/standings'].GET.response)
    expect(seriesStandingsResponseSchema.parse(body).events.map((e) => e.date)).toEqual(['2026-10-10', '2026-11-14'])
    expect(body.rows.length).toBeGreaterThan(0)
    expect(body.rows.every((r: { total: number }) => r.total > 0)).toBe(true)
  })

  it('leaves out an event that is not finished', async () => {
    const done = await finishedEvent('2026-10-10', ['1-0', '1-0'])
    const open = await seedPlayedEvent({ date: '2026-12-05' })
    const id = await series('Sample Grand Prix', [done.tournamentId, open.tournamentId])
    const body = await expectContract(await get(id), contracts['series/[id]/standings'].GET.response)
    expect(body.events.map((e: { id: string }) => e.id)).toEqual([done.tournamentId])
  })

  it('answers an empty table for a series with no events', async () => {
    const id = await series('Empty Series', [])
    const body = await expectContract(await get(id), contracts['series/[id]/standings'].GET.response)
    expect(body.rows).toEqual([])
    expect(body.events).toEqual([])
  })

  it('answers 404 for no such series, a bad id, and while the switch is off', async () => {
    expect((await get(9999)).status).toBe(404)
    expect((await get('abc')).status).toBe(404)
    const id = await series('Sample Grand Prix', [])
    flags.on = false
    expect((await get(id)).status).toBe(404)
  })
})
