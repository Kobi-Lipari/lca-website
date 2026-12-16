// test/integration/live-now.test.ts
// GET /api/live/now (WS07): the listed LCA events being played, the earlier
// round first, 204 when none; never a hidden draft.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet as nowGet } from '../../functions/api/live/now'
import { zonedParts } from '../../domain/format/date'
import type { LiveNowResponse } from '../../domain/contracts/live'
import { resetHarness, invoke } from './harness'
import { publishRound, seedGame, seedPlayedEvent } from './liveFactories'

beforeEach(async () => {
  resetHarness()
  vi.stubGlobal('caches', undefined)
  await env.DB.batch([
    env.DB.prepare('DELETE FROM round_publications'),
    env.DB.prepare('DELETE FROM tournament_games'),
    env.DB.prepare(`UPDATE tournaments SET live_state = 'idle', current_round = NULL`),
  ])
})
afterEach(() => { vi.unstubAllGlobals() })

const day = (n: number) => {
  const p = zonedParts(Date.now() + n * 86_400_000)!
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}
const now = () => invoke(nowGet, { path: '/api/live/now' })

async function playing(name: string, opts: { visible?: boolean; publishedAt?: string; result?: string } = {}) {
  const s = await seedPlayedEvent({ name, date: day(0), live: true, isVisible: opts.visible })
  await seedGame(s, { round: 1, board: 1, white: s.players[0], black: s.players[1], result: opts.result })
  await publishRound(s, 1, opts.publishedAt)
  return s
}

describe('GET /api/live/now', () => {
  it('answers 204 with no body when nothing is being played', async () => {
    const answer = await now()
    expect(answer.status).toBe(204)
    expect(await answer.response.text()).toBe('')
  })

  it('names an event being played, with its round and link', async () => {
    const s = await playing('Sample Open')
    const body = await (await now()).json<LiveNowResponse>()
    expect(body.events).toEqual([{
      tournamentId: s.tournamentId, name: 'Sample Open', href: `/tournaments/${s.tournamentId}/pairings`,
      round: 1, roundsTotal: 3, publishedAt: '2026-10-24 14:00:00',
    }])
  })

  it('never names a hidden draft', async () => {
    await playing('Hidden Open', { visible: false })
    expect((await now()).status).toBe(204)
  })

  it('names two events in play, the earlier round first', async () => {
    await playing('Second Open', { publishedAt: '2026-10-24 16:00:00' })
    await playing('First Open', { publishedAt: '2026-10-24 12:00:00' })
    const body = await (await now()).json<LiveNowResponse>()
    expect(body.events.map((e) => e.name)).toEqual(['First Open', 'Second Open'])
  })

  it('is off once the round is complete and the next round is not today', async () => {
    await playing('Done Open', { result: '1-0' })
    expect((await now()).status).toBe(204)
  })

  it('stays on between rounds when the next round starts today', async () => {
    const s = await playing('Between Open', { result: '1-0' })
    await env.DB.prepare(
      `INSERT OR REPLACE INTO tournament_schedule_rounds (schedule_id, round, date, time)
       SELECT id, 2, ?, '14:00' FROM tournament_schedules WHERE tournament_id = ? AND is_primary = 1 AND archived_at IS NULL`,
    ).bind(day(0), s.tournamentId).run()
    expect((await now()).status).toBe(200)
  })

  it('leaves an idle event and a finished event out', async () => {
    const s = await playing('Over Open')
    await env.DB.prepare(`UPDATE tournaments SET live_state = 'finished' WHERE id = ?`).bind(s.tournamentId).run()
    expect((await now()).status).toBe(204)
  })
})
