// test/integration/money-order-section-move.test.ts
//
// A household order charges the total it was made with and, when that total is paid, settles every entry on it. An
// entry's fee must therefore not move while its order is waiting for payment.
// - A player who entered a free section in an order cannot move that entry to a section with a fee before paying the
//   order: the order would otherwise settle it as paid at a fee nobody paid.
// - A director may still move the entry; the fee is left as it was, and the answer says so.
// - Should a fee differ from the order's line all the same, the payment is held for review instead of settling.
// Every name and address is made up; Stripe is the harness stand-in.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke, resetHarness, signStripePayload, stripeSessions } from './harness'
import { seedAdmin, seedMember, seedTournament } from './factories'
import { onRequestPost as householdPost } from '../../functions/api/registrations/household'
import { onRequestPost as webhookPost } from '../../functions/api/stripe/webhook'
import { ORDER_HOLDS_FEE, onRequestPatch as registrationPatch } from '../../functions/api/registrations/[id]'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../functions/utils/registration/checkout', () => ({
  get HOUSEHOLD_CHECKOUT_ON() {
    return flags.on
  },
}))

beforeEach(resetHarness)
afterEach(() => { flags.on = true })

const SECTIONS = [{ name: 'Open', entryFee: 30 }, { name: 'Premier', entryFee: 80 }, { name: 'Free', entryFee: 0 }]
let n = 0

/** A parent and one child, both current members, with an unpaid order: the parent in Free ($0), the child in Open ($30). */
async function openOrder() {
  const payer = await seedMember({ membershipStatus: 'active', fullName: 'Parent One' })
  const kid = `child-${++n}-${Date.now().toString(36)}`
  await env.DB.prepare(
    `INSERT INTO members (id, email, full_name, membership_status, role, guardian_id) VALUES (?, ?, 'Kid One', 'active', 'member', ?)`,
  ).bind(kid, `${kid}@child.invalid`, payer).run()
  const tournamentId = await seedTournament({ sections: SECTIONS })
  const res = await invoke(householdPost, {
    method: 'POST', as: payer,
    body: { tournamentId, idempotencyKey: `key-${++n}-${Date.now().toString(36)}`, players: [{ section: 'Free' }, { memberId: kid, section: 'Open' }] },
  })
  expect(res.status).toBe(201)
  const order = await res.json<{ orderId: string; totalCents: number }>()
  expect(order.totalCents).toBe(3000)
  const mine = await env.DB.prepare('SELECT id FROM registrations WHERE tournament_id = ? AND member_id = ?').bind(tournamentId, payer).first<{ id: string }>()
  return { payer, kid, tournamentId, order, session: stripeSessions.at(-1)!, parentEntry: mine!.id }
}

async function payOrder(session: { id: string; metadata: Record<string, string> }, cents: number) {
  const rawBody = JSON.stringify({
    id: `evt_${++n}`, type: 'checkout.session.completed',
    data: { object: { id: session.id, payment_intent: `pi_${session.id}`, payment_status: 'paid', amount_total: cents, metadata: session.metadata } },
  })
  return invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) } })
}

const entry = (id: string) => env.DB.prepare(
  'SELECT r.section, r.payment_status, p.amount, p.status FROM registrations r JOIN payments p ON p.reference_id = r.id WHERE r.id = ?',
).bind(id).first<{ section: string; payment_status: string; amount: number; status: string }>()
const orderRow = (id: string) => env.DB.prepare('SELECT status, review_reason FROM registration_orders WHERE id = ?').bind(id).first<{ status: string; review_reason: string | null }>()

describe('an entry in a household order that is waiting for payment', () => {
  it('cannot be moved by the player from a free section to one with a fee', async () => {
    const { payer, order, session, parentEntry } = await openOrder()
    const move = await invoke(registrationPatch, { method: 'PATCH', as: payer, params: { id: parentEntry }, body: { section: 'Premier' } })
    expect(move.status).toBe(409)
    expect(await move.json()).toEqual({ error: ORDER_HOLDS_FEE })
    expect(await entry(parentEntry)).toEqual({ section: 'Free', payment_status: 'pending', amount: 0, status: 'pending' })

    // The order then settles as it was made: $30 for the child's entry, nothing for the parent's free one.
    expect((await payOrder(session, order.totalCents)).status).toBe(200)
    expect((await orderRow(order.orderId))!.status).toBe('paid')
    expect(await entry(parentEntry)).toEqual({ section: 'Free', payment_status: 'paid', amount: 0, status: 'completed' })
  })

  it('may be moved by an LCA admin, and the fee is left as it was', async () => {
    const { order, session, parentEntry } = await openOrder()
    const admin = await seedAdmin()
    const move = await invoke(registrationPatch, { method: 'PATCH', as: admin, params: { id: parentEntry }, body: { section: 'Premier' } })
    expect(move.status).toBe(200)
    expect((await move.json<{ feeNote: string }>()).feeNote).toMatch(/household order/)
    expect(await entry(parentEntry)).toEqual({ section: 'Premier', payment_status: 'pending', amount: 0, status: 'pending' })
    expect((await payOrder(session, order.totalCents)).status).toBe(200)
    expect((await orderRow(order.orderId))!.status).toBe('paid')
  })

  it('is held for review, not settled, when its fee no longer matches the order', async () => {
    const { order, session, parentEntry } = await openOrder()
    // The fee moved by a path the hold does not cover.
    await env.DB.prepare("UPDATE payments SET amount = 80 WHERE reference_id = ?").bind(parentEntry).run()
    expect((await payOrder(session, order.totalCents)).status).toBe(200)
    const after = await orderRow(order.orderId)
    expect(after!.status).toBe('review')
    expect(after!.review_reason).toContain("An entry's fee changed after the order was made.")
    expect((await entry(parentEntry))!.payment_status).toBe('pending')
  })
})
