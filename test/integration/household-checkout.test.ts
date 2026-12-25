// test/integration/household-checkout.test.ts
// The household checkout: one payment for a household's entries and memberships. Prices come from the database
// (a price in the request is ignored), the total is integer cents, one idempotency key makes one order, the order
// settles once whichever of the webhook and the status route arrives first, and a charge that is not the order's
// total settles nothing. Stripe is the harness stand-in.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emailOutbox, expectContract, flushWaitUntil, invoke, resetHarness, signStripePayload, stripeSessions, stripeBehavior } from './harness'
import { seedAdmin, seedMember, seedTournament } from './factories'
import { householdCheckoutResponseSchema, householdOrderResponseSchema } from '../../domain/contracts/registration'

import { onRequestPost as householdPost } from '../../functions/api/registrations/household'
import { onRequestGet as householdGet } from '../../functions/api/registrations/household/[orderId]'
import { onRequestPost as webhookPost } from '../../functions/api/stripe/webhook'
import { onRequestPost as checkPost } from '../../functions/api/admin/payments-attention/check'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../functions/utils/registration/checkout', () => ({
  get HOUSEHOLD_CHECKOUT_ON() {
    return flags.on
  },
}))

beforeEach(resetHarness)
afterEach(() => { flags.on = true })

const SECTIONS = [{ name: 'Open', entryFee: 30 }, { name: 'Free', entryFee: 0 }]
let n = 0

async function household(kids: number, opts: { payerStatus?: string } = {}) {
  const payer = await seedMember({ membershipStatus: opts.payerStatus ?? 'none' })
  const children: string[] = []
  for (let i = 0; i < kids; i++) {
    const id = `child-${++n}-${Date.now().toString(36)}`
    await env.DB.prepare(
      `INSERT INTO members (id, email, full_name, membership_status, role, guardian_id, created_at)
       VALUES (?, ?, ?, 'none', 'member', ?, ?)`,
    ).bind(id, `${id}@child.invalid`, `Kid ${i + 1}`, payer, `2025-01-0${i + 1} 10:00:00`).run()
    children.push(id)
  }
  return { payer, children }
}

const key = () => `key-${++n}-${Date.now().toString(36)}`

async function paidEvent(session: { id: string; metadata: Record<string, string> }, cents: number, eventId = `evt_${session.id}`) {
  const rawBody = JSON.stringify({
    id: eventId,
    type: 'checkout.session.completed',
    data: { object: { id: session.id, payment_intent: `pi_${session.id}`, payment_status: 'paid', amount_total: cents, metadata: session.metadata } },
  })
  return invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) } })
}

const one = async <T>(sql: string, ...binds: unknown[]) => env.DB.prepare(sql).bind(...binds).first<T>()

describe('household checkout', () => {
  it('is off: the route answers 404 and the webhook ignores a household order', async () => {
    flags.on = false
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const res = await invoke(householdPost, { method: 'POST', as: payer, body: { tournamentId: t, idempotencyKey: key(), players: [{ section: 'Open' }] } })
    expect(res.status).toBe(404)
    expect(stripeSessions).toHaveLength(0)
    const hook = await paidEvent({ id: 'cs_x', metadata: { type: 'household_order', order_id: 'ord-none' } }, 100)
    expect(hook.status).toBe(200)
  })

  it('charges a guardian and three children one Family membership and four entries, from database prices', async () => {
    const { payer, children } = await household(3)
    const t = await seedTournament({ sections: SECTIONS })
    const res = await invoke(householdPost, {
      method: 'POST', as: payer,
      body: {
        tournamentId: t, idempotencyKey: key(),
        // A price in the request is never read.
        players: [{ section: 'Open', price: 1 }, ...children.map((id) => ({ memberId: id, section: 'Open', amountCents: 1 }))],
      },
    })
    expect(res.status).toBe(201)
    await expectContract(res, householdCheckoutResponseSchema)
    const body = await res.json<{ orderId: string; totalCents: number; paymentUrl: string }>()
    expect(body.totalCents).toBe(4 * 3000 + 2500)
    expect(stripeSessions).toHaveLength(1)
    const session = stripeSessions[0]
    expect(session.lineItems.reduce((s, l) => s + l.amountCents, 0)).toBe(body.totalCents)
    expect(session.metadata.type).toBe('household_order')
    expect((await one<{ n: number }>(`SELECT COUNT(*) AS n FROM registrations WHERE tournament_id = ? AND payment_status = 'pending'`, t))!.n).toBe(4)

    // The order settles on the webhook, and a second delivery changes nothing.
    expect((await paidEvent(session, body.totalCents)).status).toBe(200)
    await flushWaitUntil()
    expect((await one<{ status: string }>('SELECT status FROM registration_orders WHERE id = ?', body.orderId))!.status).toBe('paid')
    expect((await one<{ n: number }>(`SELECT COUNT(*) AS n FROM registrations WHERE tournament_id = ? AND payment_status = 'paid'`, t))!.n).toBe(4)
    const guardian = await one<{ membership_status: string; membership_type: string }>('SELECT membership_status, membership_type FROM members WHERE id = ?', payer)
    expect(guardian).toEqual({ membership_status: 'active', membership_type: 'family' })
    for (const id of children) {
      expect((await one<{ membership_status: string }>('SELECT membership_status FROM members WHERE id = ?', id))!.membership_status).toBe('active')
    }
    const mailAfterFirst = emailOutbox.length
    expect(mailAfterFirst).toBeGreaterThan(0)
    expect((await paidEvent(session, body.totalCents)).status).toBe(200)
    expect(emailOutbox).toHaveLength(mailAfterFirst)
    expect((await one<{ n: number }>('SELECT COUNT(*) AS n FROM stripe_events WHERE id = ?', `evt_${session.id}`))!.n).toBe(1)
  })

  it('puts a 4th child on a Scholastic membership beside Family', async () => {
    const { payer, children } = await household(4)
    const t = await seedTournament({ sections: SECTIONS })
    const res = await invoke(householdPost, {
      method: 'POST', as: payer,
      body: { tournamentId: t, idempotencyKey: key(), players: [{ section: 'Free' }, ...children.map((id) => ({ memberId: id, section: 'Free' }))] },
    })
    expect(res.status).toBe(201)
    expect((await res.json<{ totalCents: number }>()).totalCents).toBe(2500 + 500)
  })

  it('answers the same order for the same idempotency key', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const request = { method: 'POST', as: payer, body: { tournamentId: t, idempotencyKey: 'same-key-12345', players: [{ section: 'Open' }] } }
    const a = await invoke(householdPost, request)
    const b = await invoke(householdPost, request)
    expect(a.status).toBe(201)
    expect(b.status).toBe(200)
    expect((await b.json<{ orderId: string }>()).orderId).toBe((await a.json<{ orderId: string }>()).orderId)
    expect(stripeSessions).toHaveLength(1)
    expect((await one<{ n: number }>('SELECT COUNT(*) AS n FROM registration_orders WHERE payer_member_id = ?', payer))!.n).toBe(1)
  })

  it('holds an order for review when the charge is not its total', async () => {
    const { payer } = await household(0, { payerStatus: 'active' })
    const t = await seedTournament({ sections: SECTIONS })
    const res = await invoke(householdPost, { method: 'POST', as: payer, body: { tournamentId: t, idempotencyKey: key(), players: [{ section: 'Open' }] } })
    const { orderId } = await res.json<{ orderId: string }>()
    await paidEvent(stripeSessions[0], 100)
    expect((await one<{ status: string }>('SELECT status FROM registration_orders WHERE id = ?', orderId))!.status).toBe('review')
    expect((await one<{ payment_status: string }>('SELECT payment_status FROM registrations WHERE tournament_id = ?', t))!.payment_status).toBe('pending')
  })

  it('settles a free order at once, with no Stripe session', async () => {
    const { payer } = await household(0, { payerStatus: 'active' })
    const t = await seedTournament({ sections: SECTIONS })
    const res = await invoke(householdPost, { method: 'POST', as: payer, body: { tournamentId: t, idempotencyKey: key(), players: [{ section: 'Free' }] } })
    expect(res.status).toBe(201)
    expect(await res.json()).toMatchObject({ totalCents: 0, status: 'paid', paymentUrl: null })
    expect(stripeSessions).toHaveLength(0)
  })

  it('settles from the status route when the webhook never came, and only for the payer', async () => {
    const { payer } = await household(0, { payerStatus: 'active' })
    const t = await seedTournament({ sections: SECTIONS })
    const res = await invoke(householdPost, { method: 'POST', as: payer, body: { tournamentId: t, idempotencyKey: key(), players: [{ section: 'Open' }] } })
    const { orderId } = await res.json<{ orderId: string }>()
    stripeBehavior.sessionPaymentStatus = 'paid'
    const stranger = await seedMember()
    expect((await invoke(householdGet, { params: { orderId }, as: stranger })).status).toBe(404)
    const read = await invoke(householdGet, { params: { orderId }, as: payer })
    expect(await expectContract(read, householdOrderResponseSchema)).toMatchObject({ status: 'paid', totalCents: 3000 })
  })

  it('refuses what is not a household entry', async () => {
    const { payer } = await household(0)
    const other = await seedMember()
    const t = await seedTournament({ sections: SECTIONS })
    const bad = async (body: Record<string, unknown>) => (await invoke(householdPost, { method: 'POST', as: payer, body: { tournamentId: t, idempotencyKey: key(), ...body } })).status
    expect(await bad({ players: [] })).toBe(400)
    expect(await bad({ players: [{ section: 'Nope' }] })).toBe(400)
    expect(await bad({ players: [{ memberId: other, section: 'Open' }] })).toBe(403)
    expect(await bad({ idempotencyKey: 'x', players: [{ section: 'Open' }] })).toBe(400)
    expect((await invoke(householdPost, { method: 'POST', body: { tournamentId: t } })).status).toBe(401)
    expect(stripeSessions).toHaveLength(0)
  })
})

describe('a household order paid on Stripe whose notice never came', () => {
  async function unheard() {
    // Only this case's rows are waiting when Stripe is asked.
    await env.DB.prepare("UPDATE payments SET status = 'failed' WHERE status = 'pending'").run()
    const admin = await seedAdmin()
    const { payer, children } = await household(1)
    const t = await seedTournament({ sections: SECTIONS })
    const res = await invoke(householdPost, {
      method: 'POST', as: payer,
      body: { tournamentId: t, idempotencyKey: key(), players: [{ section: 'Open' }, { memberId: children[0], section: 'Open' }] },
    })
    const { orderId } = await res.json<{ orderId: string }>()
    stripeBehavior.sessionPaymentStatus = 'paid'
    return { admin, payer, orderId }
  }
  const statusOfOrder = async (id: string) => (await one<{ status: string }>('SELECT status FROM registration_orders WHERE id = ?', id))!.status

  it('is recorded by Check with Stripe now', async () => {
    const { admin, orderId } = await unheard()
    const checked = await invoke(checkPost, { method: 'POST', as: admin })
    expect(await checked.json()).toEqual({ checked: 1, settled: 1, unpaid: 0, failed: 0 })
    expect(await statusOfOrder(orderId)).toBe('paid')
  })

  it('is not counted as recorded when the charge is not the order\'s total: the order is held', async () => {
    const { admin, orderId } = await unheard()
    stripeBehavior.amountTotal = 100
    const checked = await invoke(checkPost, { method: 'POST', as: admin })
    expect(await checked.json()).toEqual({ checked: 1, settled: 0, unpaid: 0, failed: 1 })
    expect(await statusOfOrder(orderId)).toBe('review')
  })
})
