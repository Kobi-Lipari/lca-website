// test/integration/money-scholastic-parent.test.ts
//
// The Scholastic tier ($5) is the students' price; Adult is $15. The tier is the buyer's own choice and the server
// charged whatever tier was sent, so a parent could buy Scholastic for themselves, as often as they liked, and then
// switch to Family with every cheap year carried over to themselves and their children.
// - A member who has children on their account is refused Scholastic for themselves, and nothing is started.
// - They may still buy Adult, Senior or Family, and Scholastic for their child.
// - A member with no children is asked nothing more than before.
// Every name and address is made up; Stripe is the harness stand-in.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { invoke, resetHarness, stripeBehavior, stripeSessions } from './harness'
import { seedMember } from './factories'
import { SCHOLASTIC_NOT_FOR_PARENT, onRequestPost as checkoutPost } from '../../functions/api/membership/checkout'

// Each payment page opened here is still open and unpaid: one that was paid is recorded and nothing more is sold.
beforeEach(() => {
  resetHarness()
  stripeBehavior.sessionPaymentStatus = 'unpaid'
  stripeBehavior.sessionStatus = 'open'
})

let n = 0
async function parentWithChild() {
  const parent = await seedMember({ membershipStatus: 'none', fullName: 'Parent One' })
  const child = `child-${++n}-${Date.now().toString(36)}`
  await env.DB.prepare(
    `INSERT INTO members (id, email, full_name, membership_status, role, guardian_id) VALUES (?, ?, 'Kid One', 'none', 'member', ?)`,
  ).bind(child, `${child}@child.invalid`, parent).run()
  return { parent, child }
}
const buy = (as: string, body: Record<string, unknown>) => invoke(checkoutPost, { method: 'POST', as, body })
const payments = async (memberId: string) =>
  (await env.DB.prepare('SELECT COUNT(*) AS n FROM payments WHERE member_id = ?').bind(memberId).first<{ n: number }>())!.n

describe('a parent choosing a membership for themselves', () => {
  it('is refused Scholastic, and no checkout or payment is started', async () => {
    const { parent } = await parentWithChild()
    const res = await buy(parent, { tier: 'scholastic' })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: SCHOLASTIC_NOT_FOR_PARENT })
    expect(stripeSessions).toHaveLength(0)
    expect(await payments(parent)).toBe(0)
  })

  it('may buy Adult, Senior or Family at that tier’s price', async () => {
    const { parent } = await parentWithChild()
    for (const [tier, cents] of [['adult', 1500], ['senior', 1000], ['family', 2500]] as const) {
      const res = await buy(parent, { tier, confirmed: true })
      expect(res.status).toBe(200)
      expect(stripeSessions.at(-1)!.amountCents).toBe(cents)
    }
  })

  it('may buy Scholastic for their child', async () => {
    const { parent, child } = await parentWithChild()
    const res = await buy(parent, { tier: 'scholastic', childId: child, confirmed: true })
    expect(res.status).toBe(200)
    expect(stripeSessions.at(-1)!.amountCents).toBe(500)
    expect(stripeSessions.at(-1)!.metadata.member_id).toBe(child)
  })
})

describe('a member with no children on their account', () => {
  it('buys Scholastic as before', async () => {
    const student = await seedMember({ membershipStatus: 'none' })
    const res = await buy(student, { tier: 'scholastic', confirmed: true })
    expect(res.status).toBe(200)
    expect(stripeSessions.at(-1)!.amountCents).toBe(500)
  })
})
