// test/integration/membership-cancel-return.test.ts
//
// Where the payment page's Back sends someone who was paying for their own
// membership (POST /api/membership/checkout): back to the Membership page with
// the membership they chose and a mark that the payment was left, so the page
// can keep their choice and say nothing was charged. Before, it was the top of
// the Membership page with nothing said and Adult chosen again.
// Stripe is the harness's stand-in; every name is made up.
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPost as membershipCheckout } from '../../functions/api/membership/checkout'
import { seedMember } from './factories'
import { invoke, resetHarness, stripeSessions } from './harness'

const SITE = 'https://lca-website.pages.dev'

beforeEach(() => resetHarness())

describe('the way back from a membership checkout that was left', () => {
  for (const tier of ['adult', 'scholastic', 'senior', 'family'] as const) {
    it(`carries the ${tier} membership and the mark`, async () => {
      const member = await seedMember({ fullName: 'Player One' })
      const answer = await invoke(membershipCheckout, { method: 'POST', as: member, body: { tier, confirmed: true } })
      expect(answer.status).toBe(200)
      const session = stripeSessions.at(-1)!
      expect(session.cancelUrl).toBe(`${SITE}/membership?payment=cancelled&tier=${tier}`)
      const { paymentId } = await answer.json<{ paymentId: string }>()
      expect(session.successUrl).toBe(`${SITE}/membership/success?paymentId=${paymentId}`)
    })
  }
})
