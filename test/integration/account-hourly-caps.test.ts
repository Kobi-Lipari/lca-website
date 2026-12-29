// test/integration/account-hourly-caps.test.ts — the hourly cap on one account's membership checkouts. Stripe is the harness's stand-in; every person here is made up.
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPost as membershipCheckout, MEMBERSHIP_CHECKOUTS_AN_HOUR } from '../../functions/api/membership/checkout'
import { seedMember } from './factories'
import { invoke, resetHarness, stripeSessions } from './harness'

beforeEach(resetHarness)

describe('membership checkouts', () => {
  it('stop at the hour\'s count for one account, and not for another', async () => {
    const me = await seedMember()
    const start = (as: string) => invoke(membershipCheckout, { method: 'POST', as, body: { tier: 'adult' } })
    for (let i = 0; i < MEMBERSHIP_CHECKOUTS_AN_HOUR; i++) {
      expect((await start(me)).status).toBe(200)
      // Payment ids carry the millisecond they were made in.
      await new Promise((resolve) => setTimeout(resolve, 2))
    }
    expect((await start(me)).status).toBe(429)
    expect(stripeSessions).toHaveLength(MEMBERSHIP_CHECKOUTS_AN_HOUR)
    expect((await start(await seedMember())).status).toBe(200)
  })
})
