// test/integration/membership-one-checkout.test.ts
//
// Starting a membership payment again closes the member's earlier unpaid page, so two tabs cannot both be paid.
// Stripe is the harness's stand-in; every name is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPost as membershipCheckout } from '../../functions/api/membership/checkout'
import { seedMember } from './factories'
import { invoke, resetHarness, stripeBehavior, stripeExpireCalls } from './harness'

// Each payment page opened here is still open and unpaid: one that was paid is recorded and nothing more is sold.
beforeEach(() => {
  resetHarness()
  stripeBehavior.sessionPaymentStatus = 'unpaid'
  stripeBehavior.sessionStatus = 'open'
})

const start = async (member: string) => {
  const res = await invoke(membershipCheckout, { method: 'POST', as: member, body: { tier: 'adult' } })
  expect(res.status).toBe(200)
  const { paymentId } = await res.json<{ paymentId: string }>()
  const row = await env.DB.prepare('SELECT stripe_session_id AS session FROM payments WHERE id = ?').bind(paymentId).first<{ session: string }>()
  // Payment ids carry the millisecond they were made in.
  await new Promise((resolve) => setTimeout(resolve, 2))
  return row!.session
}

describe('a second membership checkout', () => {
  it("closes the member's earlier one, and nobody else's", async () => {
    const other = await seedMember({ fullName: 'Player Two' })
    await start(other)
    const member = await seedMember({ fullName: 'Player One' })
    const first = await start(member)
    expect(stripeExpireCalls).toEqual([])
    await start(member)
    expect(stripeExpireCalls).toEqual([first])
  })

  it('leaves alone a checkout that also pays for something else, and a payment already recorded', async () => {
    const member = await seedMember({ fullName: 'Player Three' })
    const shared = await start(member)
    await env.DB.prepare("INSERT INTO payments (id, member_id, amount, type, reference_id, status, stripe_session_id) VALUES ('pay-other', ?, 5, 'tournament', 'r-example', 'pending', ?)")
      .bind(member, shared).run()
    stripeExpireCalls.length = 0
    const paid = await start(member)
    await env.DB.prepare("UPDATE payments SET status = 'completed' WHERE stripe_session_id = ?").bind(paid).run()
    await start(member)
    expect(stripeExpireCalls).toEqual([])
  })

  it('still starts when the earlier page cannot be closed', async () => {
    const member = await seedMember({ fullName: 'Player Four' })
    await start(member)
    stripeBehavior.expireAnswer = 'throw'
    await start(member)
    expect(stripeExpireCalls).toHaveLength(1)
  })
})
