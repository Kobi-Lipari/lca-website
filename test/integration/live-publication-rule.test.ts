// test/integration/live-publication-rule.test.ts
// The publication rule of the live pages (WS07): a round of an event under way is public only once a
// director has published it, an event that is over shows every round, and re-pairing a round takes its
// publication away. The rule reaches the live answer always, and the two other public routes
// (GET /api/tournaments/:id and GET /api/me/tournament-games) while NEW_LIVE_ON is set, which these
// cases set through a getter on the mocked module, as the tree holds it off.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LiveResponse } from '../../domain/contracts/live'
import { onRequestGet as eventGet } from '../../functions/api/tournaments/[id]'
import { onRequestGet as liveGet } from '../../functions/api/tournaments/[id]/live'
import { onRequestGet as myGames } from '../../functions/api/me/tournament-games'
import { onRequestDelete as deleteRound } from '../../functions/api/admin/tournaments/[id]/rounds/[round]'
import { onRequestPost as postGames } from '../../functions/api/admin/tournaments/[id]/games'
import { seedAdmin } from './factories'
import { invoke, resetHarness } from './harness'
import { publishRound, seedGame, seedPlayedEvent } from './liveFactories'

const flags = vi.hoisted(() => ({ on: false }))
vi.mock('../../functions/utils/live/published', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/live/published')>()
  return { ...real, get NEW_LIVE_ON() { return flags.on } }
})

beforeEach(async () => {
  resetHarness()
  vi.stubGlobal('caches', undefined)
  await env.DB.batch([
    env.DB.prepare('DELETE FROM round_publications'),
    env.DB.prepare('DELETE FROM tournament_games'),
  ])
})
afterEach(() => { flags.on = false; vi.unstubAllGlobals() })

/** An event under way with round 1 published and round 2 drafted. */
async function underWay() {
  const s = await seedPlayedEvent({ live: true })
  await seedGame(s, { round: 1, board: 1, white: s.players[0], black: s.players[1], result: '1-0' })
  await seedGame(s, { round: 1, board: 2, white: s.players[2], black: s.players[3], result: '1/2-1/2' })
  await seedGame(s, { round: 2, board: 1, white: s.players[1], black: s.players[2] })
  await publishRound(s, 1)
  return s
}

const eventRounds = async (id: string, as?: string) =>
  [...new Set((await (await invoke(eventGet, { params: { id }, as })).json<{ pairings: Array<{ round: number }> }>()).pairings.map((g) => g.round))]

describe('GET /api/tournaments/:id', () => {
  it('answers every round while the live pages are off, as it always did', async () => {
    const s = await underWay()
    expect(await eventRounds(s.tournamentId)).toEqual([1, 2])
  })

  it('holds back a round no director has published, and the standings built from it, while they are on', async () => {
    flags.on = true
    const s = await underWay()
    expect(await eventRounds(s.tournamentId)).toEqual([1])
    const answer = await (await invoke(eventGet, { params: { id: s.tournamentId } })).json<{ standings: Array<{ score: number }> }>()
    expect(answer.standings.reduce((n, r) => n + r.score, 0)).toBe(2)
  })

  it('answers a manager every round', async () => {
    flags.on = true
    const s = await underWay()
    expect(await eventRounds(s.tournamentId, await seedAdmin())).toEqual([1, 2])
  })

  it('answers every round of an event that is over', async () => {
    flags.on = true
    const s = await underWay()
    await env.DB.prepare(`UPDATE tournaments SET status = 'completed' WHERE id = ?`).bind(s.tournamentId).run()
    expect(await eventRounds(s.tournamentId)).toEqual([1, 2])
  })
})

describe('GET /api/me/tournament-games', () => {
  const rounds = async (member: string) =>
    (await (await invoke(myGames, { as: member, path: '/api/me/tournament-games' })).json<{ games: Array<{ round: number }> }>()).games.map((g) => g.round).sort()

  it('lists a drafted round only while the live pages are off', async () => {
    const s = await underWay()
    expect(await rounds(s.players[1])).toEqual([1, 2])
    flags.on = true
    expect(await rounds(s.players[1])).toEqual([1])
  })
})

describe('GET /api/tournaments/:id/live', () => {
  const read = async (id: string) => (await invoke(liveGet, { path: `/api/tournaments/${id}/live`, params: { id } })).json<LiveResponse>()

  it('shows every round of a completed event even when only some are published', async () => {
    const s = await underWay()
    await env.DB.prepare(`UPDATE tournaments SET status = 'completed' WHERE id = ?`).bind(s.tournamentId).run()
    const live = await read(s.tournamentId)
    expect([...new Set(live.games.map((g) => g.round))]).toEqual([1, 2])
  })

  it('ranks nobody before the first round is published, and only players in a visible game after', async () => {
    const s = await seedPlayedEvent({ live: true })
    await seedGame(s, { round: 1, board: 1, white: s.players[0], black: s.players[1] })
    expect((await read(s.tournamentId)).standings).toEqual([])
    await publishRound(s, 1)
    const live = await read(s.tournamentId)
    expect(live.standings.map((r) => r.member_id).sort()).toEqual([s.players[0], s.players[1]].sort())
  })
})

describe('re-pairing a round', () => {
  const published = async (id: string) =>
    (await env.DB.prepare('SELECT COUNT(*) AS n FROM round_publications WHERE tournament_id = ?').bind(id).first<{ n: number }>())?.n

  it('takes the publication away when the round is deleted', async () => {
    const s = await underWay()
    await publishRound(s, 2)
    expect(await published(s.tournamentId)).toBe(2)
    const res = await invoke(deleteRound, { method: 'DELETE', as: await seedAdmin(), params: { id: s.tournamentId, round: '2' }, path: '/api/x?section=Open' })
    expect(res.status).toBe(200)
    expect(await published(s.tournamentId)).toBe(1)
  })

  it('takes the publication away when a board of a published round is replaced', async () => {
    const s = await underWay()
    const res = await invoke(postGames, {
      method: 'POST', as: await seedAdmin(), params: { id: s.tournamentId },
      body: { round: 1, section: 'Open', confirmReplace: true, pairings: [{ board: 1, whiteMemberId: s.players[1], blackMemberId: s.players[0] }, { board: 2, whiteMemberId: s.players[3], blackMemberId: s.players[2] }] },
    })
    expect(res.status).toBe(201)
    expect(await published(s.tournamentId)).toBe(0)
  })
})
