// test/integration/household-checkout-review.test.ts
// The household checkout's money edges: which children a Family membership covers, entries that cannot be paid twice,
// a payment held for review (visible, safe, never read as success), an order that lapses or is cancelled, the switch
// turned off with money already taken, and deleted members and events. Stripe is the harness stand-in.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emailOutbox, invoke, resetHarness, signStripePayload, stripeBehavior, stripeSessions } from './harness'
import { seedMember, seedTournament } from './factories'
import { loadQueue } from '../../functions/utils/admin/queue'
import { REVIEW_WORDS } from '../../functions/utils/registration/householdOrders'
import { EVENT_DELETES } from '../../functions/api/admin/tournaments/[id]'

import { onRequestPost as householdPost } from '../../functions/api/registrations/household'
import { onRequestGet as householdGet, onRequestDelete as householdDelete } from '../../functions/api/registrations/household/[orderId]'
import { onRequestPost as payPost } from '../../functions/api/registrations/[id]/pay'
import { onRequestPost as webhookPost } from '../../functions/api/stripe/webhook'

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
const key = () => `key-${++n}-${Date.now().toString(36)}`

/** A payer with no membership and `kids` children, added in order (Kid 1 first), none with a membership. */
async function household(kids: number) {
  const payer = await seedMember({ membershipStatus: 'none' })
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

type Answer = { orderId: string; totalCents: number; status: string; paymentUrl: string | null; message: string | null }

async function order(payer: string, tournamentId: string, players: Array<{ memberId?: string; section: string }>, extra: Record<string, unknown> = {}) {
  const res = await invoke(householdPost, { method: 'POST', as: payer, body: { tournamentId, idempotencyKey: key(), players, ...extra } })
  return { res, body: await res.json<Answer>() }
}

async function hook(type: string, session: { id: string; metadata: Record<string, string> }, cents = 0, eventId = `evt_${type}_${session.id}`) {
  const rawBody = JSON.stringify({
    id: eventId, type,
    data: { object: { id: session.id, payment_intent: `pi_${session.id}`, payment_status: 'paid', amount_total: cents, metadata: session.metadata } },
  })
  return invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) } })
}
const paid = (session: { id: string; metadata: Record<string, string> }, cents: number, eventId?: string) =>
  hook('checkout.session.completed', session, cents, eventId)

const one = async <T>(sql: string, ...binds: unknown[]) => env.DB.prepare(sql).bind(...binds).first<T>()
const all = async <T>(sql: string, ...binds: unknown[]) => (await env.DB.prepare(sql).bind(...binds).all<T>()).results
const member = (id: string) => one<{ membership_status: string; membership_type: string | null; membership_expiry: string | null }>(
  'SELECT membership_status, membership_type, membership_expiry FROM members WHERE id = ?', id)
const statusOf = async (orderId: string) => (await one<{ status: string; review_reason: string | null }>('SELECT status, review_reason FROM registration_orders WHERE id = ?', orderId))!

describe('which children a Family membership covers', () => {
  it('covers the children the order names, not the first three added: A, B, C, D with B, C, D entered', async () => {
    const { payer, children: [a, b, c, d] } = await household(4)
    const t = await seedTournament({ sections: SECTIONS })
    const { res, body } = await order(payer, t, [{ section: 'Free' }, ...[b, c, d].map((id) => ({ memberId: id, section: 'Free' }))])
    expect(res.status).toBe(201)
    expect(body.totalCents).toBe(2500)
    await paid(stripeSessions[0], 2500)
    expect((await statusOf(body.orderId)).status).toBe('paid')
    for (const id of [b, c, d]) expect(await member(id)).toMatchObject({ membership_status: 'active', membership_type: 'family' })
    expect((await member(a))!.membership_status).toBe('none')
    expect(await member(payer)).toMatchObject({ membership_status: 'active', membership_type: 'family' })
    // The lines name them.
    expect((await all<{ member_id: string }>(`SELECT member_id FROM registration_order_lines WHERE order_id = ? AND kind = 'family_covered' ORDER BY member_id`, body.orderId)).map((r) => r.member_id).sort())
      .toEqual([b, c, d].sort())
  })

  it('with more than three children entered, covers the first three added and charges the rest Scholastic', async () => {
    const { payer, children: [a, b, c, d] } = await household(4)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Free' }, ...[a, b, c, d].map((id) => ({ memberId: id, section: 'Free' }))])
    expect(body.totalCents).toBe(3000)
    await paid(stripeSessions[0], 3000)
    for (const id of [a, b, c]) expect(await member(id)).toMatchObject({ membership_status: 'active', membership_type: 'family' })
    expect(await member(d)).toMatchObject({ membership_status: 'active', membership_type: 'scholastic' })
  })

  it('a later sync does not move coverage back to the first three added', async () => {
    const { payer, children: [a, b, c, d] } = await household(4)
    const t = await seedTournament({ sections: SECTIONS })
    await order(payer, t, [{ section: 'Free' }, ...[b, c, d].map((id) => ({ memberId: id, section: 'Free' }))])
    await paid(stripeSessions[0], 2500)
    const { syncFamilyCoverage } = await import('../../functions/utils/family')
    await syncFamilyCoverage(env.DB, payer)
    expect((await member(a))!.membership_status).toBe('none')
    for (const id of [b, c, d]) expect((await member(id))!.membership_type).toBe('family')
  })

  it('activates a child a held Family membership still has a place for', async () => {
    const { payer, children: [a, b] } = await household(2)
    await env.DB.prepare(`UPDATE members SET membership_status = 'active', membership_type = 'family', membership_expiry = '2099-12-31' WHERE id = ?`).bind(payer).run()
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Free' }, { memberId: a, section: 'Free' }, { memberId: b, section: 'Open' }])
    expect(body.totalCents).toBe(3000)
    await paid(stripeSessions[0], 3000)
    for (const id of [a, b]) expect(await member(id)).toMatchObject({ membership_status: 'active', membership_type: 'family', membership_expiry: '2099-12-31' })
  })
})

describe('an entry is paid once', () => {
  it('leads Pay now on an entry in a waiting order back to that order, never to a second checkout, and the order still settles once', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Open' }])
    const reg = (await one<{ id: string }>('SELECT id FROM registrations WHERE tournament_id = ?', t))!.id
    const res = await invoke(payPost, { method: 'POST', as: payer, params: { id: reg } })
    expect(res.status).toBe(200)
    expect((await res.json<{ paymentUrl: string }>()).paymentUrl).toContain(`/tournaments/${t}/register?order=${body.orderId}`)
    expect(stripeSessions).toHaveLength(1)
    await paid(stripeSessions[0], body.totalCents)
    expect((await statusOf(body.orderId)).status).toBe('paid')
  })

  it('holds the order for review when an entry was already paid another way', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Open' }])
    await env.DB.prepare(`UPDATE registrations SET payment_status = 'paid' WHERE tournament_id = ?`).bind(t).run()
    await paid(stripeSessions[0], body.totalCents)
    const s = await statusOf(body.orderId)
    expect(s.status).toBe('review')
    expect(s.review_reason).toContain('already paid')
    expect((await member(payer))!.membership_status).toBe('none')
  })

  it('keeps free entries pending until the order settles', async () => {
    const { payer, children: [a] } = await household(1)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Open' }, { memberId: a, section: 'Free' }])
    expect((await all<{ payment_status: string }>('SELECT payment_status FROM registrations WHERE tournament_id = ?', t)).map((r) => r.payment_status)).toEqual(['pending', 'pending'])
    expect(emailOutbox).toHaveLength(0)
    await paid(stripeSessions[0], body.totalCents)
    expect((await all<{ payment_status: string }>('SELECT payment_status FROM registrations WHERE tournament_id = ?', t)).map((r) => r.payment_status)).toEqual(['paid', 'paid'])
  })
})

describe('a payment held for review', () => {
  it('records a withdrawn entry as a refund needed, confirms nothing and activates nothing', async () => {
    const { payer, children: [a] } = await household(1)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Open' }, { memberId: a, section: 'Open' }])
    await env.DB.prepare(`UPDATE registrations SET withdrawn_at = datetime('now') WHERE tournament_id = ? AND member_id = ?`).bind(t, a).run()
    await paid(stripeSessions[0], body.totalCents)
    const s = await statusOf(body.orderId)
    expect(s.status).toBe('review')
    expect(s.review_reason).toContain('withdrawn')
    const refund = await one<{ amount_cents: number; member_id: string }>(`SELECT amount_cents, member_id FROM registration_order_lines WHERE order_id = ? AND kind = 'refund_needed'`, body.orderId)
    expect(refund).toEqual({ amount_cents: 3000, member_id: a })
    expect((await all<{ payment_status: string }>('SELECT payment_status FROM registrations WHERE tournament_id = ?', t)).every((r) => r.payment_status === 'pending')).toBe(true)
    expect((await member(payer))!.membership_status).toBe('none')
    expect(emailOutbox).toHaveLength(0)
  })

  it('reads the amount Stripe charged on the status route too, and holds a mismatch', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Open' }])
    stripeBehavior.sessionPaymentStatus = 'paid'
    stripeBehavior.amountTotal = 100
    const read = await invoke(householdGet, { params: { orderId: body.orderId }, as: payer })
    expect(await read.json()).toMatchObject({ status: 'review', message: REVIEW_WORDS, paymentUrl: null })
    expect((await statusOf(body.orderId)).status).toBe('review')
  })

  it('is on the activity log and the admin queue, and is never read as success', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Open' }])
    await paid(stripeSessions[0], 100)
    const log = await one<{ action: string; target_label: string; detail: string }>(`SELECT action, target_label, detail FROM admin_audit_log WHERE target_label = ?`, `Household order ${body.orderId}`)
    expect(log?.action).toBe('payment_change')
    expect(JSON.parse(log!.detail)).toMatchObject({ from: 'pending', to: 'review', order: body.orderId })
    const queue = await loadQueue(env.DB, { eventReports: false, automations: [] })
    const row = queue.find((q) => q.kind === 'payment_review' && q.id === body.orderId)
    expect(row?.detail).toContain('Charged 100 cents')
    // The payer's page, and a repeat of the same request, say it is being checked.
    const read = await invoke(householdGet, { params: { orderId: body.orderId }, as: payer })
    expect(await read.json()).toMatchObject({ status: 'review', message: REVIEW_WORDS })
    // Held entries cannot be paid again, and a second delivery changes nothing.
    const reg = (await one<{ id: string }>('SELECT id FROM registrations WHERE tournament_id = ?', t))!.id
    expect((await invoke(payPost, { method: 'POST', as: payer, params: { id: reg } })).status).toBe(409)
    await paid(stripeSessions[0], 5500, 'evt_second')
    expect((await statusOf(body.orderId)).status).toBe('review')
    expect((await member(payer))!.membership_status).toBe('none')
  })
})

describe('an order that is not paid', () => {
  it('gives its entries and seats back when Stripe says the checkout expired', async () => {
    const payer = await seedMember({ membershipStatus: 'active' })
    const other = await seedMember({ membershipStatus: 'active' })
    const t = await seedTournament({ sections: SECTIONS, maxPlayers: 1 })
    const { body } = await order(payer, t, [{ section: 'Open' }])
    expect((await order(other, t, [{ section: 'Open' }])).res.status).toBe(400) // full
    expect((await hook('checkout.session.expired', stripeSessions[0])).status).toBe(200)
    expect((await statusOf(body.orderId)).status).toBe('expired')
    expect((await one<{ n: number }>('SELECT COUNT(*) AS n FROM registrations WHERE tournament_id = ?', t))!.n).toBe(0)
    expect((await all<{ status: string }>(`SELECT status FROM payments WHERE type = 'tournament' AND member_id = ?`, payer)).every((p) => p.status === 'failed')).toBe(true)
    expect((await order(other, t, [{ section: 'Open' }])).res.status).toBe(201)
    // A second delivery changes nothing.
    expect((await hook('checkout.session.expired', stripeSessions[0], 0, 'evt_again')).status).toBe(200)
  })

  it('releases the membership payments of an expired order', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Open' }])
    await hook('checkout.session.expired', stripeSessions[0])
    expect((await all<{ status: string }>(`SELECT status FROM payments WHERE type = 'membership' AND member_id = ?`, payer)).map((p) => p.status)).toEqual(['failed'])
    expect((await member(payer))!.membership_status).toBe('none')
    expect((await statusOf(body.orderId)).status).toBe('expired')
  })

  it('lets the payer cancel a waiting order, and not a paid one', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Open' }])
    stripeBehavior.sessionPaymentStatus = 'unpaid'
    const stranger = await seedMember()
    expect((await invoke(householdDelete, { method: 'DELETE', params: { orderId: body.orderId }, as: stranger })).status).toBe(404)
    const res = await invoke(householdDelete, { method: 'DELETE', params: { orderId: body.orderId }, as: payer })
    expect(res.status).toBe(200)
    expect((await statusOf(body.orderId)).status).toBe('cancelled')
    expect((await one<{ n: number }>('SELECT COUNT(*) AS n FROM registrations WHERE tournament_id = ?', t))!.n).toBe(0)
    const again = await invoke(householdDelete, { method: 'DELETE', params: { orderId: body.orderId }, as: payer })
    expect(again.status).toBe(409)
  })

  it('settles instead of cancelling an order Stripe already took payment for', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Open' }])
    stripeBehavior.sessionPaymentStatus = 'paid'
    const res = await invoke(householdDelete, { method: 'DELETE', params: { orderId: body.orderId }, as: payer })
    expect(res.status).toBe(409)
    expect((await statusOf(body.orderId)).status).toBe('paid')
  })
})

describe('the switch turned off with money already taken', () => {
  it('still settles the order, and refuses to make a new one', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Open' }])
    flags.on = false
    expect((await invoke(householdPost, { method: 'POST', as: payer, body: { tournamentId: t, idempotencyKey: key(), players: [{ section: 'Open' }] } })).status).toBe(404)
    expect((await paid(stripeSessions[0], body.totalCents)).status).toBe(200)
    expect((await statusOf(body.orderId)).status).toBe('paid')
    expect((await member(payer))!.membership_status).toBe('active')
  })
})

describe('deleted members and events', () => {
  async function names(orderId: string) {
    const o = await one<{ payer_member_id: string; plan_json: string }>('SELECT payer_member_id, plan_json FROM registration_orders WHERE id = ?', orderId)
    const lines = await all<{ member_id: string | null; label: string }>('SELECT member_id, label FROM registration_order_lines WHERE order_id = ?', orderId)
    return JSON.stringify({ o, lines })
  }

  it('takes a deleted child out of the order: no name, no member id', async () => {
    const { payer, children: [a, b] } = await household(2)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Open' }, { memberId: a, section: 'Open' }, { memberId: b, section: 'Open' }])
    await env.DB.prepare('DELETE FROM registrations WHERE member_id = ?').bind(a).run()
    await env.DB.prepare('UPDATE payments SET member_id = NULL WHERE member_id = ?').bind(a).run()
    await env.DB.prepare('DELETE FROM members WHERE id = ?').bind(a).run()
    const text = await names(body.orderId)
    expect(text).not.toContain(a)
    expect(text).not.toContain('Kid 1')
    expect(text).toContain('Kid 2')
    // Paid later, the order is held, not paid.
    await paid(stripeSessions[0], body.totalCents)
    expect((await statusOf(body.orderId)).status).toBe('review')
  })

  it('takes a deleted payer out of the order', async () => {
    const { payer, children: [a] } = await household(1)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Open' }, { memberId: a, section: 'Open' }])
    await env.DB.prepare('DELETE FROM registrations WHERE tournament_id = ?').bind(t).run()
    await env.DB.prepare('UPDATE payments SET member_id = NULL WHERE member_id IN (?, ?)').bind(a, payer).run()
    await env.DB.prepare('DELETE FROM members WHERE id IN (?, ?)').bind(a, payer).run()
    const text = await names(body.orderId)
    for (const gone of [a, payer, 'Kid 1']) expect(text).not.toContain(gone)
    await paid(stripeSessions[0], body.totalCents)
    expect((await statusOf(body.orderId)).status).toBe('review')
  })

  it('takes a deleted event out of the order and holds a payment that arrives after', async () => {
    const { payer, children: [a] } = await household(1)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Open' }, { memberId: a, section: 'Open' }])
    for (const statement of EVENT_DELETES) await env.DB.prepare(statement).bind(t).run()
    const text = await names(body.orderId)
    expect(text).not.toContain(a)
    expect(text).not.toContain('Kid 1')
    await paid(stripeSessions[0], body.totalCents)
    const s = await statusOf(body.orderId)
    expect(s.status).toBe('review')
    expect(s.review_reason).toContain('event was removed')
  })
})

describe('the same key twice at once', () => {
  it('answers one order for both', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const request = { method: 'POST', as: payer, body: { tournamentId: t, idempotencyKey: 'concurrent-key-1', players: [{ section: 'Open' }] } }
    const [x, y] = await Promise.all([invoke(householdPost, request), invoke(householdPost, request)])
    expect([x.status, y.status].every((s) => s === 200 || s === 201)).toBe(true)
    expect((await x.json<Answer>()).orderId).toBe((await y.json<Answer>()).orderId)
    expect((await one<{ n: number }>('SELECT COUNT(*) AS n FROM registration_orders WHERE payer_member_id = ?', payer))!.n).toBe(1)
  })
})
