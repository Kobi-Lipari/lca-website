// test/integration/membership-renewed-expiry.test.ts
//
// The year a membership payment adds is worked out in the UPDATE itself (RENEWED_EXPIRY_SQL): it is renewalExpiry's rule,
// and two payments for one member recorded at the same moment each add their year.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { activateMembershipPayment, renewalExpiry } from '../../functions/utils/membership/membershipActivation'
import { resetHarness } from './harness'
import { seedMember } from './factories'

beforeEach(resetHarness)

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
let n = 0
async function payFor(memberId: string): Promise<string> {
  const id = `pay-renewed-${++n}-${Date.now().toString(36)}`
  await env.DB.prepare(`INSERT INTO payments (id, member_id, amount, type, reference_id, status) VALUES (?, ?, 20, 'membership', 'adult', 'pending')`).bind(id, memberId).run()
  return id
}
const expiryOf = async (id: string) => (await env.DB.prepare('SELECT membership_expiry AS e FROM members WHERE id = ?').bind(id).first<{ e: string | null }>())!.e
const setExpiry = (id: string, value: string | null) => env.DB.prepare('UPDATE members SET membership_expiry = ? WHERE id = ?').bind(value, id).run()

describe('the year a membership payment adds', () => {
  it.each([null, '', 'not-a-date', day(-400), day(0), day(1), day(200), '2028-02-29', '2031-12-31'])('is renewalExpiry\'s for an expiry of %j', async (held) => {
    const member = await seedMember()
    await setExpiry(member, held)
    expect(await activateMembershipPayment(env.DB, { paymentId: await payFor(member), memberId: member })).toBe('activated')
    expect(await expiryOf(member)).toBe(renewalExpiry(held))
  })

  it('is added once for each of two payments recorded together, and once for one recorded twice', async () => {
    const member = await seedMember()
    const held = day(100)
    await setExpiry(member, held)
    const [first, second] = [await payFor(member), await payFor(member)]
    await Promise.all([first, second].map((paymentId) => activateMembershipPayment(env.DB, { paymentId, memberId: member })))
    const twice = renewalExpiry(renewalExpiry(held))
    expect(await expiryOf(member)).toBe(twice)
    expect(await activateMembershipPayment(env.DB, { paymentId: first, memberId: member })).toBe('already-completed')
    expect(await expiryOf(member)).toBe(twice)
  })
})
