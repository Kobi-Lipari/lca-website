// test/integration/membership-child.test.ts
//
// A parent buys a child's Scholastic membership from the parent's own account. Every refusal, the price and the year
// coming from the server, and no way to pay twice. Stripe is the harness's stand-in; every name is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPost as membershipCheckout } from '../../functions/api/membership/checkout'
import { onRequestPost as confirmPost } from '../../functions/api/membership/confirm'
import { onRequestPost as webhookPost } from '../../functions/api/stripe/webhook'
import { centralDay } from '../../domain/events/discovery'
import { seedMember } from './factories'
import { invoke, resetHarness, signStripePayload, stripeBehavior, stripeExpireCalls, stripeSessions } from './harness'

beforeEach(() => {
  resetHarness()
  // Nothing is paid until a test says so.
  stripeBehavior.sessionPaymentStatus = 'unpaid'
  stripeBehavior.sessionStatus = 'open'
})

const childOf = async (parent: string, name: string, membership: { status?: string; type?: string | null; expiry?: string | null } = {}) => {
  const id = `child-example-${crypto.randomUUID()}`
  await env.DB.prepare(
    "INSERT INTO members (id, email, full_name, guardian_id, membership_status, membership_type, membership_expiry) VALUES (?, 'family@example.org', ?, ?, ?, ?, ?)",
  ).bind(id, name, parent, membership.status ?? 'none', membership.type ?? null, membership.expiry ?? null).run()
  return id
}
const family = async () => {
  const parent = await seedMember({ fullName: 'Parent One', membershipStatus: 'none' })
  return { parent, child: await childOf(parent, 'Child One') }
}
const buy = (as: string | undefined, body: Record<string, unknown>) =>
  invoke(membershipCheckout, { method: 'POST', as, body: { tier: 'scholastic', confirmed: true, ...body } })
const membershipOf = (id: string) =>
  env.DB.prepare('SELECT membership_status AS status, membership_type AS type, membership_expiry AS expiry FROM members WHERE id = ?')
    .bind(id).first<{ status: string; type: string | null; expiry: string | null }>()
const payments = async (memberId: string) =>
  (await env.DB.prepare('SELECT id, amount, status, reference_id, stripe_session_id AS session FROM payments WHERE member_id = ? ORDER BY rowid')
    .bind(memberId).all<{ id: string; amount: number; status: string; reference_id: string; session: string }>()).results
// A year from Louisiana's day, which is the day a membership counts from.
const inAYear = () => {
  const d = new Date(`${centralDay(Date.now())}T00:00:00Z`)
  d.setUTCFullYear(d.getUTCFullYear() + 1)
  return d.toISOString().slice(0, 10)
}
const paidNotice = async () => {
  const session = stripeSessions.at(-1)!
  const rawBody = JSON.stringify({
    type: 'checkout.session.completed',
    data: { object: { id: 'cs_example', payment_status: 'paid', payment_intent: 'pi_example', metadata: session.metadata } },
  })
  return invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) } })
}
/** Payment ids carry the millisecond they were made in. */
const later = () => new Promise((resolve) => setTimeout(resolve, 2))

describe('who may buy, and for whom', () => {
  it('refuses a visitor who is not signed in', async () => {
    const { child } = await family()
    expect((await buy(undefined, { childId: child })).status).toBe(401)
    expect(stripeSessions).toHaveLength(0)
  })

  it('refuses anyone who is not the child of the person signed in, naming nobody', async () => {
    const { parent, child } = await family()
    const stranger = await seedMember({ fullName: 'Parent Two' })
    for (const [as, childId] of [[stranger, child], [parent, stranger], [parent, parent], [parent, 'child-example-none'], [parent, ''], [parent, 7]] as const) {
      const res = await buy(as, { childId })
      expect(res.status).toBe(403)
      expect((await res.json<{ error: string }>()).error).toBe('You can only buy a membership for your own children')
    }
    expect(stripeSessions).toHaveLength(0)
    expect(await payments(child)).toEqual([])
  })

  it('sells a child only a Scholastic membership, and only with the eligibility box ticked', async () => {
    const { parent, child } = await family()
    for (const tier of ['adult', 'senior', 'family']) expect((await buy(parent, { childId: child, tier })).status).toBe(400)
    for (const confirmed of [false, undefined, 'yes']) expect((await buy(parent, { childId: child, confirmed })).status).toBe(400)
    expect(stripeSessions).toHaveLength(0)
  })

  it('refuses a child who already holds a membership of another kind', async () => {
    const { parent } = await family()
    for (const type of ['family', 'adult']) {
      const child = await childOf(parent, `Child ${type}`, { status: 'active', type, expiry: inAYear() })
      expect((await buy(parent, { childId: child })).status).toBe(409)
    }
    expect(stripeSessions).toHaveLength(0)
  })

  it('sells to a child whose family cover has ended, and renews a Scholastic one', async () => {
    const { parent } = await family()
    const lapsed = await childOf(parent, 'Child Two', { status: 'active', type: 'family', expiry: '2020-01-01' })
    const current = await childOf(parent, 'Child Three', { status: 'active', type: 'scholastic', expiry: inAYear() })
    expect((await buy(parent, { childId: lapsed })).status).toBe(200)
    expect((await buy(parent, { childId: current })).status).toBe(200)
  })
})

describe('the payment', () => {
  it("takes the price from the server, holds it under the child and sends the parent back to the child's page", async () => {
    const { parent, child } = await family()
    const res = await buy(parent, { childId: child, amount: 0, price: 0 })
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ tier: 'scholastic', amount: 5 })
    expect(stripeSessions[0].lineItems.map((l) => l.amountCents)).toEqual([500])
    expect(stripeSessions[0].metadata).toMatchObject({ type: 'membership', member_id: child, tier: 'scholastic' })
    expect(await payments(child)).toMatchObject([{ amount: 5, status: 'pending', reference_id: 'scholastic' }])
    expect(await payments(parent)).toEqual([])
  })

  it('gives the child one year, once, however often the notice comes, and the parent nothing', async () => {
    const { parent, child } = await family()
    await buy(parent, { childId: child })
    expect((await paidNotice()).status).toBe(200)
    expect((await paidNotice()).status).toBe(200)
    expect(await membershipOf(child)).toEqual({ status: 'active', type: 'scholastic', expiry: inAYear() })
    expect(await membershipOf(parent)).toMatchObject({ status: 'none' })
  })

  it("closes the child's earlier unpaid page, and no other child's", async () => {
    const { parent, child } = await family()
    const sibling = await childOf(parent, 'Child Two')
    await buy(parent, { childId: sibling })
    await later()
    await buy(parent, { childId: child })
    const first = (await payments(child))[0].session
    expect(stripeExpireCalls).toEqual([])
    await later()
    await buy(parent, { childId: child })
    expect(stripeExpireCalls).toEqual([first])
  })

  it('records an earlier page that was paid with no notice yet, and does not ask for the money again', async () => {
    const { parent, child } = await family()
    await buy(parent, { childId: child })
    await later()
    stripeBehavior.sessionPaymentStatus = 'paid'
    stripeBehavior.sessionStatus = 'complete'
    const again = await buy(parent, { childId: child })
    expect(again.status).toBe(409)
    expect((await again.json<{ error: string }>()).error).toContain('Nothing more is due')
    expect(stripeSessions).toHaveLength(1)
    expect(await payments(child)).toMatchObject([{ status: 'completed' }])
    expect(await membershipOf(child)).toMatchObject({ status: 'active', expiry: inAYear() })
    // The notice arriving afterwards adds nothing.
    expect((await paidNotice()).status).toBe(200)
    expect(await membershipOf(child)).toMatchObject({ expiry: inAYear() })
  })
})

describe('asking where the payment stands', () => {
  it("answers the parent, names the child and gives the child the year; nobody else is answered", async () => {
    const { parent, child } = await family()
    const { paymentId } = await (await buy(parent, { childId: child })).json<{ paymentId: string }>()
    const stranger = await seedMember({ fullName: 'Parent Two' })
    expect((await invoke(confirmPost, { method: 'POST', as: stranger, body: { paymentId } })).status).toBe(404)
    stripeBehavior.sessionPaymentStatus = 'paid'
    stripeBehavior.sessionStatus = 'complete'
    const res = await invoke(confirmPost, { method: 'POST', as: parent, body: { paymentId } })
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ paymentState: 'paid', tier: 'scholastic', child: { id: child, fullName: 'Child One' } })
    expect(await membershipOf(child)).toMatchObject({ status: 'active', expiry: inAYear() })
  })
})
