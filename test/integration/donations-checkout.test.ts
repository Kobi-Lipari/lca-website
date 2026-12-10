// test/integration/donations-checkout.test.ts
//
// POST /api/donations/checkout and where Stripe sends the donor back to
// (WS12). With no returnTo, or any value but 'give', the addresses are
// today's: /donate/success once paid, the home page on a cancel. Only the
// Give page sends returnTo 'give', and then they are /give/thanks and /give
// with the amount kept. The amount rules are today's either way. Stripe is
// the harness's stand-in; no outside service is called.
import { beforeEach, describe, expect, it } from 'vitest'
import { invoke, resetHarness, stripeSessions } from './harness'
import { onRequestPost as donationPost } from '../../functions/api/donations/checkout'

beforeEach(resetHarness)

const SITE = 'https://lca-website.pages.dev'

describe('where a donor comes back to', () => {
  it.each([undefined, 'donate', 'elsewhere', ''])('keeps today\'s addresses for returnTo %j', async (returnTo) => {
    const res = await invoke(donationPost, { method: 'POST', body: { amount: 25, ...(returnTo === undefined ? {} : { returnTo }) } })
    expect(res.status).toBe(200)
    const { paymentId } = await res.json<{ paymentId: string }>()
    const [session] = stripeSessions
    expect(session.successUrl).toBe(`${SITE}/donate/success?paymentId=${paymentId}`)
    expect(session.cancelUrl).toBe(`${SITE}/`)
  })

  it('sends a donor from the Give page to /give/thanks once paid, and back to /give with the amount on a cancel', async () => {
    const res = await invoke(donationPost, { method: 'POST', body: { amount: 37, returnTo: 'give' } })
    expect(res.status).toBe(200)
    const { paymentId } = await res.json<{ paymentId: string }>()
    const [session] = stripeSessions
    expect(session.successUrl).toBe(`${SITE}/give/thanks?paymentId=${paymentId}`)
    expect(session.cancelUrl).toBe(`${SITE}/give?cancelled=1&amount=37`)
  })

  it('refuses an amount under $1 or over $10,000 the same way whatever the return', async () => {
    for (const returnTo of [undefined, 'give']) {
      for (const amount of [0, 0.5, -3, 10001]) {
        const res = await invoke(donationPost, { method: 'POST', body: { amount, ...(returnTo ? { returnTo } : {}) } })
        expect(res.status).toBe(400)
      }
    }
    expect(stripeSessions).toHaveLength(0)
  })
})
