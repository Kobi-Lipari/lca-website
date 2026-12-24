// test/integration/pairing-nobody-checked-in.test.ts
// Pairing with "Only pair checked-in players" when nobody in the section is checked in: the round is refused in
// words and nothing is written. It used to answer 201 with no boards, mark the event under way and log a paired round.
import { beforeEach, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { invoke, resetHarness } from './harness'
import { seedAdmin, seedMember, seedRegistration, seedTournament } from './factories'

import { onRequestPost as generatePost } from '../../functions/api/admin/tournaments/[id]/generate-pairings'

beforeEach(resetHarness)

async function event() {
  const admin = await seedAdmin()
  const tournamentId = await seedTournament({ rounds: 3, sections: [{ name: 'Open', entryFee: 0 }] })
  const regs: string[] = []
  for (let i = 0; i < 4; i++) {
    const id = await seedMember({ uscfRating: 1800 - i * 100 })
    regs.push(await seedRegistration({ tournamentId, memberId: id, section: 'Open', byeRounds: i === 3 ? [1] : [] }))
  }
  return { admin, tournamentId, regs }
}

const state = async (tournamentId: string) => ({
  games: (await env.DB.prepare('SELECT COUNT(*) AS n FROM tournament_games WHERE tournament_id = ?').bind(tournamentId).first<{ n: number }>())?.n,
  status: (await env.DB.prepare('SELECT status FROM tournaments WHERE id = ?').bind(tournamentId).first<{ status: string }>())?.status,
  logged: (await env.DB.prepare(`SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'round_paired'`).first<{ n: number }>())?.n,
})

describe('pairing only checked-in players', () => {
  it('refuses a section where nobody is checked in, and writes nothing', async () => {
    const { admin, tournamentId } = await event()
    const before = await state(tournamentId)
    const res = await invoke(generatePost, { method: 'POST', as: admin, params: { id: tournamentId }, body: { round: 1, section: 'Open', onlyCheckedIn: true } })
    expect(res.status).toBe(400)
    const { error } = await res.json() as { error: string }
    expect(error).toBe('No one in Open is checked in, so there is nobody to pair. Check players in, or untick "Only pair checked-in players".')
    expect(await state(tournamentId)).toEqual(before)
    expect(before).toEqual({ games: 0, status: 'upcoming', logged: 0 })
  })

  it('still pairs the players who are checked in, and names the ones left out', async () => {
    const { admin, tournamentId, regs } = await event()
    await env.DB.prepare(`UPDATE registrations SET checked_in_at = datetime('now') WHERE id IN (?, ?)`).bind(regs[0], regs[1]).run()
    const res = await invoke(generatePost, { method: 'POST', as: admin, params: { id: tournamentId }, body: { round: 1, section: 'Open', onlyCheckedIn: true } })
    expect(res.status).toBe(201)
    const answer = await res.json() as { count: number; warnings: string[] }
    // One board for the two who are here, and the requested bye's row.
    expect(answer.count).toBe(2)
    expect(answer.warnings.some((w) => w.startsWith("Not paired because they haven't checked in:"))).toBe(true)
    expect((await state(tournamentId)).status).toBe('active')
  })

  it('refuses when the only player in the round has asked for a bye', async () => {
    const { admin, tournamentId } = await event()
    const before = await state(tournamentId)
    const res = await invoke(generatePost, { method: 'POST', as: admin, params: { id: tournamentId }, body: { round: 1, section: 'Open', onlyCheckedIn: true } })
    expect(res.status).toBe(400)
    expect(await state(tournamentId)).toEqual(before)
  })
})
