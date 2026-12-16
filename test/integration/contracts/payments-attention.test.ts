// test/integration/contracts/payments-attention.test.ts
// The three endpoints of the second path for card payments keep their
// contracts (domain/contracts/registration.ts): the real handlers, rows from
// the factories, Stripe the harness's stand-in.
// - GET /api/admin/payments-attention: the three lists the Card payments to
//   check page reads (adminGetPaymentsAttention in src/areas/registration/api.ts).
// - POST /api/admin/payments-attention/check: what "Check with Stripe now" gets back.
// - POST /api/tournaments/[id]/payment-check: what the event page gets back
//   when a payer returns from Stripe (checkTournamentPayment).
// Refusals keep the plain { error } body.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { onRequestGet as attentionGet } from '../../../functions/api/admin/payments-attention'
import { onRequestPost as attentionCheckPost } from '../../../functions/api/admin/payments-attention/check'
import { onRequestPost as paymentCheckPost } from '../../../functions/api/tournaments/[id]/payment-check'
import { onRequestPost as registrationsPost } from '../../../functions/api/registrations'
import { seedAdmin, seedMember, seedTournament } from '../factories'
import { expectContract, invoke, resetHarness, stripeSessions } from '../harness'

beforeEach(resetHarness)

const list = contracts['admin/payments-attention'].GET
const check = contracts['admin/payments-attention/check'].POST
const own = contracts['tournaments/[id]/payment-check'].POST

/** One unpaid $30 entry whose checkout began an hour ago. */
async function leftCheckout() {
  const member = await seedMember({ fullName: 'Player One' })
  const tournamentId = await seedTournament({ name: 'Sample Open', sections: [{ name: 'Open', entryFee: 30 }] })
  expect((await invoke(registrationsPost, { method: 'POST', as: member, body: { tournamentId, section: 'Open' } })).status).toBe(201)
  const session = stripeSessions.at(-1)!
  await env.DB.prepare("UPDATE payments SET checkout_at = datetime('now', '-60 minutes') WHERE stripe_session_id = ?").bind(session.id).run()
  return { member, tournamentId, session }
}

describe('GET admin/payments-attention', () => {
  it('answers the three lists, each row with every field', async () => {
    const admin = await seedAdmin()
    const { session } = await leftCheckout()
    const result = await invoke(attentionGet, { as: admin })
    expect(result.status).toBe(200)
    const body = await expectContract(result, list.response)
    const row = body.unconfirmed.find((r) => r.paymentId === session.metadata.payment_id)
    expect(row).toMatchObject({
      registrationId: session.metadata.registration_id,
      playerName: 'Player One',
      eventName: 'Sample Open',
      amountCents: 3000,
      stripeSessionId: session.id,
      stripePaymentIntent: null,
    })
  })

  it('refuses a member with the plain error body', async () => {
    const result = await invoke(attentionGet, { as: await seedMember() })
    expect(result.status).toBe(403)
    await expectContract(result, errorBodySchema)
  })
})

describe('POST admin/payments-attention/check', () => {
  it('answers the counts of one look', async () => {
    const admin = await seedAdmin()
    await leftCheckout()
    const result = await invoke(attentionCheckPost, { method: 'POST', as: admin })
    expect(result.status).toBe(200)
    const body = await expectContract(result, check.response)
    expect(body.settled).toBeGreaterThanOrEqual(1)
  })

  it('refuses a member with the plain error body, and an admin without a second factor too', async () => {
    const member = await invoke(attentionCheckPost, { method: 'POST', as: await seedMember() })
    expect(member.status).toBe(403)
    await expectContract(member, errorBodySchema)
    // The second-factor refusal adds the flag the admin screens read to send the person to set one up.
    const noFactor = await invoke(attentionCheckPost, { method: 'POST', as: await seedAdmin(), aal: 'aal1' })
    expect(noFactor.status).toBe(403)
    expect(await noFactor.json()).toMatchObject({ mfaRequired: true })
  })
})

describe('POST tournaments/[id]/payment-check', () => {
  it('answers how many of the caller\'s checkouts were looked at and recorded', async () => {
    const { member, tournamentId } = await leftCheckout()
    const result = await invoke(paymentCheckPost, { method: 'POST', as: member, params: { id: tournamentId } })
    expect(result.status).toBe(200)
    expect(await expectContract(result, own.response)).toEqual({ checked: 1, settled: 1 })
  })

  it('refuses a visitor who is not signed in with the plain error body', async () => {
    const result = await invoke(paymentCheckPost, { method: 'POST', params: { id: 'tour-none' } })
    expect(result.status).toBe(401)
    await expectContract(result, errorBodySchema)
  })
})
