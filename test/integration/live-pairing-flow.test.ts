// test/integration/live-pairing-flow.test.ts
// The live pages' answer (WS07) over a whole event paired through the real endpoints.
import { beforeEach, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { invoke, resetHarness } from './harness'
import { seedAdmin, seedMember, seedRegistration, seedTournament } from './factories'

import { onRequestPost as generatePost } from '../../functions/api/admin/tournaments/[id]/generate-pairings'
import { onRequestPatch as resultPatch } from '../../functions/api/admin/tournaments/[id]/games/[gameId]'
import { onRequestGet as manageGet } from '../../functions/api/admin/tournaments/[id]/manage'

beforeEach(resetHarness)

async function pendingGames(tournamentId: string, round: number) {
  const { results } = await env.DB.prepare(
    `SELECT id, white_member_id, black_member_id, result FROM tournament_games
      WHERE tournament_id = ? AND round = ? ORDER BY board`,
  ).bind(tournamentId, round).all<{ id: string; white_member_id: string; black_member_id: string | null; result: string }>()
  return results ?? []
}

import { onRequestGet as liveGet } from '../../functions/api/tournaments/[id]/live'
import type { LiveResponse } from '../../domain/contracts/live'

describe('the live answer over a whole event', () => {
  async function pairedEvent() {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ rounds: 3, sections: [{ name: 'Open', entryFee: 0 }] })
    for (let i = 0; i < 8; i++) {
      const id = await seedMember({ uscfRating: 2000 - i * 70 })
      await seedRegistration({ tournamentId, memberId: id, section: 'Open' })
    }
    const sectionId = (await env.DB.prepare('SELECT id FROM tournament_sections WHERE tournament_id = ? AND archived_at IS NULL').bind(tournamentId).first<{ id: string }>())!.id
    // Rounds 1 and 2 are played and entered; round 3 is paired and not entered.
    for (const round of [1, 2, 3]) {
      const res = await invoke(generatePost, { method: 'POST', as: admin, params: { id: tournamentId }, body: { round, section: 'Open' } })
      expect(res.status).toBe(201)
      if (round === 3) break
      for (const [i, g] of (await pendingGames(tournamentId, round)).entries()) {
        const result = i % 3 === 2 ? '1/2-1/2' : '1-0'
        expect((await invoke(resultPatch, { method: 'PATCH', as: admin, params: { id: tournamentId, gameId: g.id }, body: { result } })).status).toBe(200)
      }
    }
    // Generation and entry write section_id, which the live answer reads rounds through.
    const unlinked = await env.DB.prepare('SELECT COUNT(*) AS n FROM tournament_games WHERE tournament_id = ? AND section_id IS NULL').bind(tournamentId).first<{ n: number }>()
    expect(unlinked?.n).toBe(0)
    return { admin, tournamentId, sectionId }
  }

  const read = async (tournamentId: string) =>
    (await invoke(liveGet, { path: `/api/tournaments/${tournamentId}/live`, params: { id: tournamentId } })).json<LiveResponse>()

  it('shows exactly the published rounds and the results entered, and ranks as the manage endpoint does', async () => {
    const { admin, tournamentId, sectionId } = await pairedEvent()
    for (const round of [1, 2]) {
      await env.DB.prepare(`INSERT INTO round_publications (tournament_id, round, section_id, published_at) VALUES (?, ?, ?, datetime('now'))`).bind(tournamentId, round, sectionId).run()
    }
    const live = await read(tournamentId)
    expect([...new Set(live.games.map((g) => g.round))]).toEqual([1, 2])
    expect(live.games.every((g) => g.result !== 'pending' || !g.blackId)).toBe(true)

    const manage = await invoke(manageGet, { as: admin, params: { id: tournamentId } })
    const { standings } = await manage.json<{ standings: Array<{ member_id: string; place: number; score: number }> }>()
    // Round 3 is paired but unpublished and has no results, so both answers rank on rounds 1 and 2.
    expect(live.standings.map((s) => [s.member_id, s.place, s.score])).toEqual(standings.map((s) => [s.member_id, s.place, s.score]))
  })

  it('shows round 3 once it is published, with its results still pending', async () => {
    const { tournamentId, sectionId } = await pairedEvent()
    for (const round of [1, 2, 3]) {
      await env.DB.prepare(`INSERT INTO round_publications (tournament_id, round, section_id, published_at) VALUES (?, ?, ?, datetime('now'))`).bind(tournamentId, round, sectionId).run()
    }
    const live = await read(tournamentId)
    const third = live.games.filter((g) => g.round === 3)
    expect(third.length).toBeGreaterThan(0)
    expect(third.every((g) => g.result === 'pending' || !g.blackId)).toBe(true)
    expect(live.progress.round).toBe(3)
    expect(live.progress.confirmed).toBe(0)
  })
})
