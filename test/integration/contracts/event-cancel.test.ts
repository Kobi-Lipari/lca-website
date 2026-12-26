// test/integration/contracts/event-cancel.test.ts
//
// The three methods of /api/admin/tournaments/[id]/cancel under their contracts
// (domain/contracts/registry.ts), with CANCEL_EVENT_ON set for the cases: the read, the cancel and the restore each
// answer exactly what their schema names, a refusal answers the plain error body, and a request the page would send
// passes the request schema. The rules themselves are held by test/integration/event-cancel.test.ts. Every person
// and event here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { onRequestDelete as cancelDelete, onRequestGet as cancelGet, onRequestPost as cancelPost } from '../../../functions/api/admin/tournaments/[id]/cancel'
import { seedAdmin, seedMember, seedRegistration, seedTournament } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

vi.mock('../../../functions/utils/events/cancelSwitch', () => ({ CANCEL_EVENT_ON: true }))

beforeEach(resetHarness)

async function seedEvent() {
  const admin = await seedAdmin()
  const id = await seedTournament({ name: 'Example Fall Open', sections: [{ name: 'Open', entryFee: 30 }] })
  const player = await seedMember({ fullName: 'Ada Example', email: 'ada@example.org' })
  const entry = await seedRegistration({ tournamentId: id, memberId: player, paymentStatus: 'paid' })
  await env.DB.prepare(
    `INSERT INTO payments (id, member_id, amount, type, reference_id, status, stripe_session_id) VALUES (?, ?, 30, 'tournament', ?, 'completed', 'cs_test_made_up')`,
  ).bind(`pay-${entry}`, player, entry).run()
  return { admin, id, entry }
}

describe('the cancel endpoint under its contracts', () => {
  it('GET answers the state of an event that is on', async () => {
    const w = await seedEvent()
    const body = await expectContract(await invoke(cancelGet, { method: 'GET', as: w.admin, params: { id: w.id } }), contracts['admin/tournaments/[id]/cancel'].GET.response)
    expect(body).toEqual({
      cancelledAt: null,
      refunds: { lines: [{ registrationId: w.entry, name: 'Ada Example', section: 'Open', amount: 30, method: 'card', withdrawn: false }], totals: { card: 30, door: 0 } },
      emailCount: 1,
      noEmail: [],
    })
  })

  it('POST takes the page\'s request and answers the state with the email\'s counts; GET then answers the same state', async () => {
    const w = await seedEvent()
    const request = { confirmName: 'Example Fall Open', note: 'The hall is closed.' }
    expect(contracts['admin/tournaments/[id]/cancel'].POST.request.safeParse(request).success).toBe(true)
    expect(contracts['admin/tournaments/[id]/cancel'].POST.request.safeParse({ confirmName: 'Example Fall Open' }).success).toBe(true)
    const res = await invoke(cancelPost, { method: 'POST', as: w.admin, params: { id: w.id }, body: request })
    expect(res.status).toBe(200)
    const body = await expectContract(res, contracts['admin/tournaments/[id]/cancel'].POST.response)
    expect(body.cancelledAt).not.toBeNull()
    expect(body.email).toMatchObject({ total: 1, sent: 1, failed: 0, left: 0 })
    expect(body.emailProblem).toBeNull()
    const read = await expectContract(await invoke(cancelGet, { method: 'GET', as: w.admin, params: { id: w.id } }), contracts['admin/tournaments/[id]/cancel'].GET.response)
    expect(read.cancelledAt).toBe(body.cancelledAt)
  })

  it('DELETE answers the state of the restored event', async () => {
    const w = await seedEvent()
    await invoke(cancelPost, { method: 'POST', as: w.admin, params: { id: w.id }, body: { confirmName: 'Example Fall Open' } })
    const res = await invoke(cancelDelete, { method: 'DELETE', as: w.admin, params: { id: w.id } })
    expect(res.status).toBe(200)
    expect((await expectContract(res, contracts['admin/tournaments/[id]/cancel'].DELETE.response)).cancelledAt).toBeNull()
  })

  it('a refusal answers the plain error body', async () => {
    const w = await seedEvent()
    const wrong = await invoke(cancelPost, { method: 'POST', as: w.admin, params: { id: w.id }, body: { confirmName: 'Another Event' } })
    expect(wrong.status).toBe(400)
    await expectContract(wrong, errorBodySchema)
    const notCancelled = await invoke(cancelDelete, { method: 'DELETE', as: w.admin, params: { id: w.id } })
    expect(notCancelled.status).toBe(409)
    await expectContract(notCancelled, errorBodySchema)
  })
})
