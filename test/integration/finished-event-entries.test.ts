// test/integration/finished-event-entries.test.ts
//
// A finished event takes no more entries. Nothing closes the registration
// switch when an event is finished, so a page left open from before, or a
// saved link, could still enter a player and start a checkout for an event
// that was over. Every event and person is made up.
import { beforeEach, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { invoke, resetHarness, stripeSessions } from './harness'
import { seedMember, seedTournament } from './factories'

import { onRequestPost as registrationsPost } from '../../functions/api/registrations'
import { onRequestPost as batchPost } from '../../functions/api/registrations/batch'

beforeEach(resetHarness)

const entries = async (tournamentId: string) =>
  (await env.DB.prepare('SELECT COUNT(*) AS n FROM registrations WHERE tournament_id = ?').bind(tournamentId).first<{ n: number }>())!.n

describe('entries for a finished event', () => {
  it('refuses a single entry and starts no checkout, though the registration switch still says open', async () => {
    const tournamentId = await seedTournament({ status: 'completed', registrationStatus: 'open', sections: [{ name: 'Open', entryFee: 30 }] })
    const player = await seedMember({ uscfRating: 1500 })

    const res = await invoke(registrationsPost, { method: 'POST', as: player, body: { tournamentId, section: 'Open' } })
    expect(res.status).toBe(400)
    expect((await res.json<{ error: string }>()).error).toBe('This tournament has finished, so entries are closed')
    expect(stripeSessions).toHaveLength(0)
    expect(await entries(tournamentId)).toBe(0)
  })

  it('refuses a family entry the same way', async () => {
    const tournamentId = await seedTournament({ status: 'completed', registrationStatus: 'open', sections: [{ name: 'Open', entryFee: 30 }] })
    const player = await seedMember({ uscfRating: 1500 })

    const res = await invoke(batchPost, { method: 'POST', as: player, body: { tournamentId, entries: [{ section: 'Open' }] } })
    expect(res.status).toBe(400)
    expect((await res.json<{ error: string }>()).error).toBe('This tournament has finished, so entries are closed')
    expect(stripeSessions).toHaveLength(0)
    expect(await entries(tournamentId)).toBe(0)
  })

  it('still takes an entry while the event is being played', async () => {
    const tournamentId = await seedTournament({ status: 'active', registrationStatus: 'open', sections: [{ name: 'Open', entryFee: 0 }] })
    const player = await seedMember({ uscfRating: 1500 })
    const res = await invoke(registrationsPost, { method: 'POST', as: player, body: { tournamentId, section: 'Open' } })
    expect(res.status).toBe(201)
  })
})
