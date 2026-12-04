// test/integration/contracts/entrant-sends.test.ts
// GET /api/admin/tournaments/[id]/announce, the event's last send to its
// entrants, keeps its contract (domain/contracts/mail.ts), through the real
// handler: null before any send, a send's counts and words after one, and
// each refusal as an error body. Every event, person and address is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, entrantSendLastResponseSchema, errorBodySchema } from '../../../domain/contracts'
import { onRequestGet as lastGet, onRequestPost as announcePost } from '../../../functions/api/admin/tournaments/[id]/announce'
import { seedAdmin, seedMember, seedRegistration, seedTournament } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const lastContract = contracts['admin/tournaments/[id]/announce'].GET

beforeEach(async () => {
  resetHarness()
  await env.DB.prepare('DELETE FROM entrant_sends').run()
  // Every wait is taken out, so the paced sends do not wait for real.
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((callback: () => void) => {
    queueMicrotask(callback)
    return 0
  }) as unknown as typeof setTimeout)
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('GET /api/admin/tournaments/[id]/announce keeps its contract', () => {
  it('answers null before any send, and the last send\'s counts and words after one', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ name: 'Example Winter Swiss' })
    await seedRegistration({ tournamentId, memberId: await seedMember({ email: 'entrant-one@example.org' }) })
    const none = await invoke(lastGet, { method: 'GET', as: admin, params: { id: tournamentId } })
    expect(none.status).toBe(200)
    expect(await expectContract(none, lastContract.response)).toEqual({ last: null })

    expect((await invoke(announcePost, { method: 'POST', as: admin, params: { id: tournamentId }, body: { subject: 'Parking', body: 'Use the north lot.' } })).status).toBe(200)
    const after = await invoke(lastGet, { method: 'GET', as: admin, params: { id: tournamentId } })
    expect(await expectContract(after, lastContract.response)).toMatchObject({
      last: { subject: 'Parking', sending: false, sent: 1, failed: 0, left: 0, total: 1, words: 'Sent to 1.' },
    })
  })

  it('answers a refusal as an error body', async () => {
    const tournamentId = await seedTournament({ name: 'Example Spring Swiss' })
    const stranger = await seedMember({ email: 'not-a-director@example.org' })
    const refused = await invoke(lastGet, { method: 'GET', as: stranger, params: { id: tournamentId } })
    expect(refused.status).toBe(403)
    await expectContract(refused, errorBodySchema)
    const signedOut = await invoke(lastGet, { method: 'GET', params: { id: tournamentId } })
    expect(signedOut.status).toBe(401)
    await expectContract(signedOut, errorBodySchema)
  })

  it('the contract is strict: an address beside the counts is refused', () => {
    const last = { subject: 'Parking', sending: false, startedAt: '2026-12-03 19:00:00', sent: 1, failed: 0, left: 0, total: 1, words: 'Sent to 1.' }
    expect(entrantSendLastResponseSchema.safeParse({ last }).success).toBe(true)
    expect(entrantSendLastResponseSchema.safeParse({ last: { ...last, to: 'entrant-one@example.org' } }).success).toBe(false)
    expect(entrantSendLastResponseSchema.safeParse({ last: null }).success).toBe(true)
  })
})
