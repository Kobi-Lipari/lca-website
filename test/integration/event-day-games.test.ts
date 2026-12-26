// test/integration/event-day-games.test.ts
// Hand pairing on the day: nobody is silently unpaired, and a late player can
// take a half-point or zero-point bye. Every name is made up.
import { beforeEach, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { invoke, resetHarness } from './harness'
import { seedAdmin, seedMember, seedRegistration, seedTournament } from './factories'

import { onRequestPost as gamesPost } from '../../functions/api/admin/tournaments/[id]/games'
import { onRequestPatch as resultPatch } from '../../functions/api/admin/tournaments/[id]/games/[gameId]'
import { onRequestGet as reportGet } from '../../functions/api/admin/tournaments/[id]/rating-report'
import { onRequestPatch as entryPatch } from '../../functions/api/registrations/[id]'

beforeEach(resetHarness)

async function setup() {
  const admin = await seedAdmin()
  const tournamentId = await seedTournament({ rounds: 3, isRated: true, sections: [{ name: 'Open', entryFee: 0 }] })
  const ids: string[] = []
  for (const [i, fullName] of ['Ada Example', 'Ben Sample', 'Cleo Example', 'Dee Sample', 'Eli Late'].entries()) {
    const id = await seedMember({ fullName, uscfId: `1000000${i}` })
    ids.push(id)
    await seedRegistration({ tournamentId, memberId: id, section: 'Open' })
  }
  const post = (pairing: Record<string, unknown>, more: Record<string, unknown> = {}) =>
    invoke(gamesPost, { method: 'POST', as: admin, params: { id: tournamentId }, body: { round: 1, section: 'Open', pairings: [pairing], ...more } })
  await post({ board: 1, whiteMemberId: ids[0], blackMemberId: ids[1] })
  const row = (board: number) => env.DB.prepare('SELECT id, white_member_id, result FROM tournament_games WHERE tournament_id = ? AND board = ?')
    .bind(tournamentId, board).first<{ id: string; white_member_id: string; result: string }>()
  return { admin, tournamentId, ids, post, row }
}

describe('replacing a board with no result', () => {
  it('asks first, naming who would be left unpaired', async () => {
    const { ids, post, row } = await setup()
    const res = await post({ board: 1, whiteMemberId: ids[2], blackMemberId: ids[3] })
    expect(res.status).toBe(409)
    const { error } = await res.json<{ error: string }>()
    expect(error).toContain('Ada Example and Ben Sample unpaired')
    expect((await row(1))?.white_member_id).toBe(ids[0])
    expect((await post({ board: 1, whiteMemberId: ids[2], blackMemberId: ids[3] }, { confirmReplace: true })).status).toBe(201)
  })
})

describe('a bye for a late player', () => {
  it.each([['half', 'bye-half'], ['zero', '0-0 F']])('writes a %s-point bye', async (bye, result) => {
    const { ids, post, row } = await setup()
    expect((await post({ board: 2, whiteMemberId: ids[4], blackMemberId: null, bye })).status).toBe(201)
    expect((await row(2))?.result).toBe(result)
  })

  it('can be changed between half and zero, and a zero-point bye is unplayed, not a forfeit, on the report', async () => {
    const { admin, tournamentId, ids, post, row } = await setup()
    // The report leaves out a section with no played game.
    await invoke(resultPatch, { method: 'PATCH', as: admin, params: { id: tournamentId, gameId: (await row(1))!.id }, body: { result: '1-0' } })
    await post({ board: 2, whiteMemberId: ids[4], blackMemberId: null, bye: 'half' })
    expect((await post({ board: 2, whiteMemberId: ids[4], blackMemberId: null, bye: 'zero' })).status).toBe(201)
    expect((await row(2))?.result).toBe('0-0 F')
    // Back to half a point by the result entry, which takes byes alone on such a board.
    const back = await invoke(resultPatch, { method: 'PATCH', as: admin, params: { id: tournamentId, gameId: (await row(2))!.id }, body: { result: 'bye-half' } })
    expect(back.status).toBe(200)
    expect((await post({ board: 2, whiteMemberId: ids[4], blackMemberId: null, bye: 'zero' })).status).toBe(201)
    const report = await invoke(reportGet, { as: admin, params: { id: tournamentId } })
    expect(report.status).toBe(200)
    const { sections } = await report.json<{ sections: Array<{ players: Array<{ name: string; rounds: Array<{ code: string }> }> }> }>()
    expect(sections[0].players.find((p) => p.name === 'Eli Late')?.rounds[0].code).toBe('U')
  })
})

describe('asking for a bye in a round already paired', () => {
  it('sends a director to where the bye can be given', async () => {
    const { admin, tournamentId, ids } = await setup()
    const entry = await env.DB.prepare('SELECT id FROM registrations WHERE tournament_id = ? AND member_id = ?').bind(tournamentId, ids[4]).first<{ id: string }>()
    const res = await invoke(entryPatch, { method: 'PATCH', as: admin, params: { id: entry!.id }, body: { byeRounds: [1] } })
    expect(res.status).toBe(400)
    expect((await res.json<{ error: string }>()).error).toContain('give an unpaired player a half-point or zero-point bye')
  })
})
