// test/integration/money-hidden-draft.test.ts
//
// A hidden draft (tournaments.is_visible = 0) is on no public page, and its own page answers 404 to everyone but its
// managers. The three routes that enter players never read that column, so a draft whose registration was set open
// took entries, held seats and started real card checkouts from anyone who knew its id, for an event nobody had
// published. Each route now answers a hidden draft as an event that does not exist, and writes and charges nothing.
// Every name and address is made up; Stripe is the harness stand-in.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke, resetHarness, stripeSessions } from './harness'
import { seedMember, seedTournament } from './factories'
import { onRequestPost as registerPost } from '../../functions/api/registrations'
import { onRequestPost as batchPost } from '../../functions/api/registrations/batch'
import { onRequestPost as householdPost } from '../../functions/api/registrations/household'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../functions/utils/registration/checkout', () => ({
  get HOUSEHOLD_CHECKOUT_ON() {
    return flags.on
  },
}))

beforeEach(resetHarness)
afterEach(() => { flags.on = true })

const SECTIONS = [{ name: 'Open', entryFee: 30 }]
const wrote = async (tournamentId: string) => ({
  entries: (await env.DB.prepare('SELECT COUNT(*) AS n FROM registrations WHERE tournament_id = ?').bind(tournamentId).first<{ n: number }>())!.n,
  checkouts: stripeSessions.length,
})

describe('a hidden draft whose registration is set open', () => {
  it('takes no single entry and starts no checkout', async () => {
    const tournamentId = await seedTournament({ isVisible: false, sections: SECTIONS })
    const player = await seedMember()
    const res = await invoke(registerPost, { method: 'POST', as: player, body: { tournamentId, section: 'Open' } })
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Tournament not found' })
    expect(await wrote(tournamentId)).toEqual({ entries: 0, checkouts: 0 })
  })

  it('takes no family entry and starts no checkout', async () => {
    const tournamentId = await seedTournament({ isVisible: false, sections: SECTIONS })
    const player = await seedMember()
    const res = await invoke(batchPost, { method: 'POST', as: player, body: { tournamentId, entries: [{ section: 'Open' }] } })
    expect(res.status).toBe(404)
    expect(await wrote(tournamentId)).toEqual({ entries: 0, checkouts: 0 })
  })

  it('takes no household order and starts no checkout', async () => {
    const tournamentId = await seedTournament({ isVisible: false, sections: SECTIONS })
    const player = await seedMember()
    const res = await invoke(householdPost, {
      method: 'POST', as: player, body: { tournamentId, idempotencyKey: 'hidden-draft-key-1', players: [{ section: 'Open' }] },
    })
    expect(res.status).toBe(404)
    expect(await wrote(tournamentId)).toEqual({ entries: 0, checkouts: 0 })
  })
})

describe('the same event once it is published', () => {
  it('takes the entry and starts its checkout as before', async () => {
    const tournamentId = await seedTournament({ isVisible: true, sections: SECTIONS })
    const player = await seedMember()
    const res = await invoke(registerPost, { method: 'POST', as: player, body: { tournamentId, section: 'Open' } })
    expect(res.status).toBe(201)
    expect(await wrote(tournamentId)).toEqual({ entries: 1, checkouts: 1 })
  })
})
