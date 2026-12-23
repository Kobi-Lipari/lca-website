// test/integration/contracts/household-admin.test.ts
// The admin's review of held household orders and the checkout page's info read keep their contracts
// (domain/contracts/registration.ts): GET /api/admin/household-orders, POST .../[id]/settle and .../[id]/release, and
// GET /api/registrations/household. The money behavior is in test/integration/household-checkout-money.test.ts.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { onRequestGet as householdInfo, onRequestPost as householdPost } from '../../../functions/api/registrations/household'
import { onRequestGet as heldGet } from '../../../functions/api/admin/household-orders'
import { onRequestPost as settlePost } from '../../../functions/api/admin/household-orders/[id]/settle'
import { onRequestPost as releasePost } from '../../../functions/api/admin/household-orders/[id]/release'
import { onRequestPost as webhookPost } from '../../../functions/api/stripe/webhook'
import { seedAdmin, seedMember, seedTournament } from '../factories'
import { expectContract, invoke, resetHarness, signStripePayload, stripeSessions } from '../harness'

vi.mock('../../../functions/utils/registration/checkout', () => ({ HOUSEHOLD_CHECKOUT_ON: true }))
beforeEach(resetHarness)

const list = contracts['admin/household-orders'].GET
const settle = contracts['admin/household-orders/[id]/settle'].POST
const release = contracts['admin/household-orders/[id]/release'].POST
const info = contracts['registrations/household'].GET

async function heldOrder(key: string) {
  const payer = await seedMember({ membershipStatus: 'active' })
  const t = await seedTournament({ sections: [{ name: 'Open', entryFee: 30 }] })
  const made = await invoke(householdPost, { method: 'POST', as: payer, body: { tournamentId: t, idempotencyKey: key, players: [{ section: 'Open' }] } })
  const { orderId } = await made.json<{ orderId: string }>()
  const session = stripeSessions.at(-1)!
  const rawBody = JSON.stringify({ id: `evt_${key}`, type: 'checkout.session.completed', data: { object: { id: session.id, payment_intent: 'pi_x', payment_status: 'paid', amount_total: 100, metadata: session.metadata } } })
  await invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) } })
  return orderId
}

describe('the review of held household orders', () => {
  it('lists, settles and releases as the contracts say', async () => {
    const admin = await seedAdmin()
    const a = await heldOrder('contract-held-1')
    const b = await heldOrder('contract-held-2')
    const body = await expectContract(await invoke(heldGet, { as: admin }), list.response)
    expect(body.orders.map((o) => o.orderId)).toEqual(expect.arrayContaining([a, b]))
    expect(await expectContract(await invoke(settlePost, { method: 'POST', as: admin, params: { id: a } }), settle.response)).toEqual({ orderId: a, status: 'paid' })
    expect(await expectContract(await invoke(releasePost, { method: 'POST', as: admin, params: { id: b } }), release.response)).toEqual({ orderId: b, status: 'released' })
  })

  it('answers the checkout page\'s info read', async () => {
    const payer = await seedMember()
    expect(await expectContract(await invoke(householdInfo, { as: payer }), info.response)).toEqual({ membershipRequiredForAll: false, openOrderId: null })
    expect((await env.DB.prepare('SELECT 1 AS x').first())).toBeTruthy()
  })
})
