// test/integration/household-checkout-money.test.ts
// The second review's money edges for the household checkout: a payment that arrives after an order was cancelled or
// let lapse is held for review, never dropped; cancel waits for Stripe to close the page; the membership confirm route
// cannot settle an order's membership alone; the claim comes before any membership is activated, and a claim that
// misses or an activation that throws leaves the order in review; the pages Stripe returns to read the order; an admin
// settles or releases an order held in review; a lagging migration never breaks Pay now, the queue or confirm; and the
// total the page shows is the total Stripe charges. Stripe is the harness stand-in.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emailOutbox, expectContract, invoke, resetHarness, signStripePayload, stripeBehavior, stripeSessions } from './harness'
import { seedAdmin, seedMember, seedTournament } from './factories'
import { contracts } from '../../domain/contracts'
import { loadQueue } from '../../functions/utils/admin/queue'

import { onRequestGet as householdInfo, onRequestPost as householdPost } from '../../functions/api/registrations/household'
import { onRequestGet as householdGet, onRequestDelete as householdDelete } from '../../functions/api/registrations/household/[orderId]'
import { onRequestPost as payPost } from '../../functions/api/registrations/[id]/pay'
import { onRequestPost as webhookPost } from '../../functions/api/stripe/webhook'
import { onRequestPost as confirmPost } from '../../functions/api/membership/confirm'
import { onRequestGet as heldGet } from '../../functions/api/admin/household-orders'
import { onRequestPost as settlePost } from '../../functions/api/admin/household-orders/[id]/settle'
import { onRequestPost as releasePost } from '../../functions/api/admin/household-orders/[id]/release'

const flags = vi.hoisted(() => ({ on: true, throwActivation: false }))
vi.mock('../../functions/utils/registration/checkout', () => ({
  get HOUSEHOLD_CHECKOUT_ON() {
    return flags.on
  },
}))
vi.mock('../../functions/utils/membership/membershipActivation', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/membership/membershipActivation')>()
  return {
    ...real,
    activateMembershipPayment: (...args: Parameters<typeof real.activateMembershipPayment>) =>
      flags.throwActivation ? Promise.reject(new Error('boom')) : real.activateMembershipPayment(...args),
  }
})

beforeEach(resetHarness)
afterEach(() => { flags.on = true; flags.throwActivation = false })

const SECTIONS = [{ name: 'Open', entryFee: 30 }, { name: 'Free', entryFee: 0 }]
let n = 0
const key = () => `key-${++n}-${Date.now().toString(36)}`

async function household(kids: number, payerStatus = 'none') {
  const payer = await seedMember({ membershipStatus: payerStatus })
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
  return { res, body: await res.json<Answer>(), session: stripeSessions.at(-1)! }
}
async function hook(type: string, session: { id: string; metadata: Record<string, string> }, cents: number | null = 0, eventId = `evt_${type}_${session.id}_${++n}`) {
  const object: Record<string, unknown> = { id: session.id, payment_intent: `pi_${session.id}`, payment_status: 'paid', metadata: session.metadata }
  if (cents !== null) object.amount_total = cents
  const rawBody = JSON.stringify({ id: eventId, type, data: { object } })
  return invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) } })
}
const paid = (session: { id: string; metadata: Record<string, string> }, cents: number | null) => hook('checkout.session.completed', session, cents)
const one = async <T>(sql: string, ...binds: unknown[]) => env.DB.prepare(sql).bind(...binds).first<T>()
const all = async <T>(sql: string, ...binds: unknown[]) => (await env.DB.prepare(sql).bind(...binds).all<T>()).results
const member = (id: string) => one<{ membership_status: string; membership_type: string | null }>('SELECT membership_status, membership_type FROM members WHERE id = ?', id)
const state = async (orderId: string) => (await one<{ status: string; review_reason: string | null }>('SELECT status, review_reason FROM registration_orders WHERE id = ?', orderId))!
const regCount = async (t: string) => (await one<{ n: number }>('SELECT COUNT(*) AS n FROM registrations WHERE tournament_id = ?', t))!.n

describe('a payment that arrives for an order that was let go', () => {
  it('after the payer cancelled: held for review, never dropped', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body, session } = await order(payer, t, [{ section: 'Open' }])
    stripeBehavior.sessionPaymentStatus = 'unpaid'
    expect((await invoke(householdDelete, { method: 'DELETE', params: { orderId: body.orderId }, as: payer })).status).toBe(200)
    expect((await state(body.orderId)).status).toBe('cancelled')
    expect(await regCount(t)).toBe(0)
    expect((await paid(session, body.totalCents)).status).toBe(200)
    const s = await state(body.orderId)
    expect(s.status).toBe('review')
    expect(s.review_reason).toContain('after the order was cancelled')
    expect((await loadQueue(env.DB, { eventReports: false, automations: [] })).some((q) => q.kind === 'payment_review' && q.id === body.orderId)).toBe(true)
    expect((await member(payer))!.membership_status).toBe('none')
  })

  it('after Stripe let the checkout lapse: held for review', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body, session } = await order(payer, t, [{ section: 'Open' }])
    await hook('checkout.session.expired', session)
    expect((await state(body.orderId)).status).toBe('expired')
    await paid(session, body.totalCents)
    const s = await state(body.orderId)
    expect(s.status).toBe('review')
    expect(s.review_reason).toContain('after the order was expired')
  })

  it('found by the status route, which reads Stripe: held for review, and the payer is told it is being checked', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Open' }])
    stripeBehavior.sessionPaymentStatus = 'unpaid'
    expect((await invoke(householdDelete, { method: 'DELETE', params: { orderId: body.orderId }, as: payer })).status).toBe(200)
    stripeBehavior.sessionPaymentStatus = 'paid'
    const read = await invoke(householdGet, { params: { orderId: body.orderId }, as: payer })
    expect(await read.json()).toMatchObject({ status: 'review', paymentUrl: null })
  })
})

describe('cancel waits for Stripe to close the page', () => {
  it.each(['error', 'throw'] as const)('keeps the order and its seats when Stripe answers %s', async (answer) => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Open' }])
    stripeBehavior.sessionPaymentStatus = 'unpaid'
    stripeBehavior.expireAnswer = answer
    const res = await invoke(householdDelete, { method: 'DELETE', params: { orderId: body.orderId }, as: payer })
    expect(res.status).toBe(424)
    expect((await state(body.orderId)).status).toBe('pending')
    expect(await regCount(t)).toBe(1)
  })

  it('lets the order go when Stripe says the page was already closed and unpaid', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Open' }])
    stripeBehavior.sessionPaymentStatus = 'unpaid'
    stripeBehavior.expireAnswer = 'not_open'
    expect((await invoke(householdDelete, { method: 'DELETE', params: { orderId: body.orderId }, as: payer })).status).toBe(200)
    expect((await state(body.orderId)).status).toBe('cancelled')
  })
})

describe('the membership confirm route and a household order', () => {
  it('does not settle an order\'s membership alone, with or without a payment id', async () => {
    const { payer, children: [, b, c, d] } = await household(4)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Free' }, ...[b, c, d].map((id) => ({ memberId: id, section: 'Free' }))])
    expect(body.totalCents).toBe(2500)
    const familyPayment = (await one<{ id: string }>(`SELECT id FROM payments WHERE type = 'membership' AND member_id = ?`, payer))!.id
    stripeBehavior.sessionPaymentStatus = 'paid'
    const without = await invoke(confirmPost, { method: 'POST', as: payer, body: {} })
    expect((await without.json<{ paymentState: string }>()).paymentState).toBe('none')
    expect((await invoke(confirmPost, { method: 'POST', as: payer, body: { paymentId: familyPayment } })).status).toBe(404)
    expect((await one<{ status: string }>('SELECT status FROM payments WHERE id = ?', familyPayment))!.status).toBe('pending')
    expect((await member(payer))!.membership_status).toBe('none')
    expect((await state(body.orderId)).status).toBe('pending')
  })

  it('covers the children the order names even when the Family membership was activated first', async () => {
    const { payer, children: [a, b, c, d] } = await household(4)
    const t = await seedTournament({ sections: SECTIONS })
    const { body, session } = await order(payer, t, [{ section: 'Free' }, ...[b, c, d].map((id) => ({ memberId: id, section: 'Free' }))])
    const familyPayment = (await one<{ id: string }>(`SELECT id FROM payments WHERE type = 'membership' AND member_id = ?`, payer))!.id
    const { activateMembershipPayment } = await vi.importActual<typeof import('../../functions/utils/membership/membershipActivation')>('../../functions/utils/membership/membershipActivation')
    await activateMembershipPayment(env.DB, { paymentId: familyPayment, memberId: payer })
    await paid(session, body.totalCents)
    for (const id of [b, c, d]) expect(await member(id)).toMatchObject({ membership_status: 'active', membership_type: 'family' })
    expect((await state(body.orderId)).status).toBe('paid')
    void a
  })
})

describe('the claim comes before the memberships', () => {
  it('a claim that misses activates nothing and holds the order', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body, session } = await order(payer, t, [{ section: 'Open' }])
    // An entry is withdrawn between the checks and the claim: the first batch is the claim.
    let spoiled = false
    const proxy = new Proxy(env.DB, {
      get(target, prop) {
        if (prop === 'batch') {
          return async (statements: D1PreparedStatement[]) => {
            if (!spoiled) {
              spoiled = true
              await target.prepare(`UPDATE registrations SET withdrawn_at = datetime('now') WHERE tournament_id = ?`).bind(t).run()
            }
            return target.batch(statements)
          }
        }
        const v = Reflect.get(target, prop) as unknown
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v
      },
    }) as D1Database
    const rawBody = JSON.stringify({ id: `evt_miss_${n++}`, type: 'checkout.session.completed', data: { object: { id: session.id, payment_intent: 'pi_miss', payment_status: 'paid', amount_total: body.totalCents, metadata: session.metadata } } })
    const res = await invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) }, env: { DB: proxy } })
    expect(res.status).toBe(200)
    expect((await state(body.orderId)).status).toBe('review')
    expect((await member(payer))!.membership_status).toBe('none')
    expect(emailOutbox).toHaveLength(0)
  })

  it('an order recorded as paid with its membership still waiting is finished by the same event sent again, once', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body, session } = await order(payer, t, [{ section: 'Open' }])
    const send = () => hook('checkout.session.completed', session, body.totalCents, 'evt_cut_off')
    await send()
    expect((await member(payer))!.membership_status).toBe('active')
    // The run as it stands when it is cut off after the claim: the order paid, the event kept, the membership not in yet.
    await env.DB.prepare(`UPDATE payments SET status = 'pending', stripe_payment_intent = NULL WHERE member_id = ? AND type = 'membership'`).bind(payer).run()
    await env.DB.prepare(`UPDATE members SET membership_status = 'none', membership_expiry = NULL WHERE id = ?`).bind(payer).run()
    expect((await send()).status).toBe(200)
    expect((await member(payer))!.membership_status).toBe('active')
    const expiry = await one<{ e: string }>('SELECT membership_expiry AS e FROM members WHERE id = ?', payer)
    await send()
    expect(await one('SELECT membership_expiry AS e FROM members WHERE id = ?', payer)).toEqual(expiry)
  })

  it('an activation that throws leaves the entries paid, the order in review, and settling again finishes it', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body, session } = await order(payer, t, [{ section: 'Open' }])
    flags.throwActivation = true
    await paid(session, body.totalCents)
    const s = await state(body.orderId)
    expect(s.status).toBe('review')
    expect(s.review_reason).toContain('Activating a membership failed')
    expect((await one<{ payment_status: string }>('SELECT payment_status FROM registrations WHERE tournament_id = ?', t))!.payment_status).toBe('paid')
    expect((await member(payer))!.membership_status).toBe('none')
    // Held, the order sends nothing: the payer was told the payment is being checked.
    expect(emailOutbox).toHaveLength(0)
    flags.throwActivation = false
    const admin = await seedAdmin()
    // Releasing would refund money while the entry stays paid: refused, and not offered.
    const refused = await invoke(releasePost, { method: 'POST', as: admin, params: { id: body.orderId } })
    expect(refused.status).toBe(409)
    expect((await state(body.orderId)).status).toBe('review')
    const listed = await (await invoke(heldGet, { as: admin })).json<{ orders: Array<{ orderId: string; canRelease: boolean; canSettle: boolean }> }>()
    expect(listed.orders.find((o) => o.orderId === body.orderId)).toMatchObject({ canRelease: false })
    expect((await one<{ payment_status: string }>('SELECT payment_status FROM registrations WHERE tournament_id = ?', t))!.payment_status).toBe('paid')
    const res = await invoke(settlePost, { method: 'POST', as: admin, params: { id: body.orderId } })
    expect(res.status).toBe(200)
    expect(emailOutbox.length).toBeGreaterThan(0)
    expect((await state(body.orderId)).status).toBe('paid')
    expect((await member(payer))!.membership_status).toBe('active')
  })
})

describe('the pages Stripe returns to', () => {
  it('both carry the order and land on the page that reads it', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Open' }])
    const s = stripeSessions.at(-1)!
    expect(s.successUrl).toContain(`/tournaments/${t}/register?order=${body.orderId}`)
    expect(s.cancelUrl).toContain(`/tournaments/${t}/register?order=${body.orderId}`)
  })
})

describe('the admin settles or releases an order held in review', () => {
  async function held(kids = 1) {
    const { payer, children } = await household(kids)
    const t = await seedTournament({ sections: SECTIONS })
    const { body, session } = await order(payer, t, [{ section: 'Open' }, ...children.map((id) => ({ memberId: id, section: 'Open' }))])
    await paid(session, 100) // not the total: held
    expect((await state(body.orderId)).status).toBe('review')
    return { payer, children, t, body, session, admin: await seedAdmin() }
  }

  it('lists the held order with its reason, payer, lines and Stripe ids as plain text', async () => {
    const { admin, body, session } = await held()
    const res = await invoke(heldGet, { as: admin })
    const list = await expectContract(res, contracts['admin/household-orders'].GET.response)
    const row = list.orders.find((o) => o.orderId === body.orderId)!
    expect(row.reason).toContain('Charged 100 cents')
    expect(row.stripeSessionId).toBe(session.id)
    expect(row.canSettle).toBe(true)
    expect(row.canRelease).toBe(true)
    expect(row.entries.some((e) => e.kind === 'membership')).toBe(true)
    expect((await invoke(heldGet, { as: await seedMember() })).status).toBe(403)
  })

  it('settles it as paid: entries paid, memberships active, children covered, written in the log', async () => {
    const { payer, children: [kid], t, body, admin } = await held()
    const res = await invoke(settlePost, { method: 'POST', as: admin, params: { id: body.orderId } })
    expect(res.status).toBe(200)
    await expectContract(res, contracts['admin/household-orders/[id]/settle'].POST.response)
    expect((await state(body.orderId)).status).toBe('paid')
    expect((await all<{ payment_status: string }>('SELECT payment_status FROM registrations WHERE tournament_id = ?', t)).every((r) => r.payment_status === 'paid')).toBe(true)
    expect((await member(payer))!.membership_status).toBe('active')
    expect((await member(kid))!.membership_status).toBe('active')
    const log = await all<{ detail: string }>(`SELECT detail FROM admin_audit_log WHERE target_label = ? ORDER BY rowid`, `Household order ${body.orderId}`)
    expect(log.map((l) => JSON.parse(l.detail).to)).toEqual(['review', 'paid'])
    // Once settled it is no longer held, and a second press changes nothing.
    expect((await invoke(settlePost, { method: 'POST', as: admin, params: { id: body.orderId } })).status).toBe(409)
  })

  it('will not settle an order whose entry was withdrawn: it stays held, says why, and keeps the reason it had', async () => {
    const { children: [kid], t, body, admin } = await held()
    await env.DB.prepare(`UPDATE registrations SET withdrawn_at = datetime('now') WHERE tournament_id = ? AND member_id = ?`).bind(t, kid).run()
    const res = await invoke(settlePost, { method: 'POST', as: admin, params: { id: body.orderId } })
    expect(res.status).toBe(409)
    expect((await res.json<{ error: string }>()).error).toContain('withdrawn')
    const kept = await state(body.orderId)
    expect(kept.status).toBe('review')
    // The reason the order was first held for is still there, with the new one after it.
    expect(kept.review_reason).toContain('Charged 100 cents')
    expect(kept.review_reason).toContain('withdrawn')
    const list = await (await invoke(heldGet, { as: admin })).json<{ orders: Array<{ orderId: string; canSettle: boolean }> }>()
    expect(list.orders.find((o) => o.orderId === body.orderId)!.canSettle).toBe(false)
  })

  it('releases it: seats free, payments failed, a refund recorded as needed, the payer told', async () => {
    const { payer, t, body, admin } = await held()
    const res = await invoke(releasePost, { method: 'POST', as: admin, params: { id: body.orderId } })
    expect(res.status).toBe(200)
    await expectContract(res, contracts['admin/household-orders/[id]/release'].POST.response)
    expect((await state(body.orderId)).status).toBe('released')
    expect(await regCount(t)).toBe(0)
    expect((await all<{ status: string }>(`SELECT status FROM payments WHERE member_id = ? AND status != 'failed'`, payer))).toEqual([])
    const refund = await one<{ amount_cents: number }>(`SELECT amount_cents FROM registration_order_lines WHERE order_id = ? AND kind = 'refund_needed' AND registration_id IS NULL`, body.orderId)
    expect(refund?.amount_cents).toBe(body.totalCents)
    expect((await member(payer))!.membership_status).toBe('none')
    const read = await invoke(householdGet, { params: { orderId: body.orderId }, as: payer })
    expect(await read.json()).toMatchObject({ status: 'released', message: expect.stringContaining('refunded') })
    const log = await all<{ detail: string }>(`SELECT detail FROM admin_audit_log WHERE target_label = ? ORDER BY rowid`, `Household order ${body.orderId}`)
    expect(log.map((l) => JSON.parse(l.detail).to)).toEqual(['review', 'released'])
    expect((await invoke(releasePost, { method: 'POST', as: admin, params: { id: body.orderId } })).status).toBe(409)
  })

  it('is for admins alone', async () => {
    const { body } = await held()
    const member1 = await seedMember()
    expect((await invoke(settlePost, { method: 'POST', as: member1, params: { id: body.orderId } })).status).toBe(403)
    expect((await invoke(releasePost, { method: 'POST', as: member1, params: { id: body.orderId } })).status).toBe(403)
    expect((await invoke(settlePost, { method: 'POST', params: { id: body.orderId } })).status).toBe(401)
  })
})

describe('a lagging migration never breaks what runs with the switch off', () => {
  /** A database that has no household tables yet: any statement that names them fails as SQLite fails. */
  function lagging(): D1Database {
    return new Proxy(env.DB, {
      get(target, prop) {
        if (prop === 'prepare') {
          return (sql: string) => {
            if (/registration_order/.test(sql)) {
              const fail = async () => { throw new Error('D1_ERROR: no such table: registration_orders') }
              const stub: Record<string, unknown> = { first: fail, all: fail, run: fail, raw: fail }
              stub.bind = () => stub
              return stub as unknown as D1PreparedStatement
            }
            return target.prepare(sql)
          }
        }
        const v = Reflect.get(target, prop) as unknown
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v
      },
    }) as D1Database
  }

  it('Pay now still starts a checkout', async () => {
    const payer = await seedMember({ membershipStatus: 'active' })
    const t = await seedTournament({ sections: SECTIONS })
    const reg = `reg-lag-${n++}`
    await env.DB.prepare(`INSERT INTO registrations (id, tournament_id, member_id, section, payment_status) VALUES (?, ?, ?, 'Open', 'pending')`).bind(reg, t, payer).run()
    await env.DB.prepare(`INSERT INTO payments (id, member_id, amount, type, reference_id, status) VALUES (?, ?, 30, 'tournament', ?, 'pending')`).bind(`pay-${reg}`, payer, reg).run()
    flags.on = false
    const res = await invoke(payPost, { method: 'POST', as: payer, params: { id: reg }, env: { DB: lagging() } })
    expect(res.status).toBe(200)
  })

  it('the queue is as it was, without the held-orders source', async () => {
    const queue = await loadQueue(lagging(), { eventReports: false, automations: [] })
    expect(queue.every((q) => q.kind !== 'payment_review')).toBe(true)
  })

  it('membership confirm answers as it always did', async () => {
    const payer = await seedMember()
    const res = await invoke(confirmPost, { method: 'POST', as: payer, body: {}, env: { DB: lagging() } })
    expect(res.status).toBe(200)
  })
})

describe('what is shown is what Stripe charges', () => {
  it('the checkout page can read whether a membership is asked for every event', async () => {
    const payer = await seedMember()
    const read = async () => (await expectContract(await invoke(householdInfo, { as: payer }), contracts['registrations/household'].GET.response)).membershipRequiredForAll
    expect(await read()).toBe(false)
    await env.DB.prepare(`INSERT OR REPLACE INTO site_settings (key, value) VALUES ('membership_required_for_all', 'true')`).run()
    expect(await read()).toBe(true)
    await env.DB.prepare(`DELETE FROM site_settings WHERE key = 'membership_required_for_all'`).run()
    flags.on = false
    expect((await invoke(householdInfo, { as: payer })).status).toBe(404)
  })

  it('a completed payment that does not say what was charged is held for review, not skipped', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body, session } = await order(payer, t, [{ section: 'Open' }])
    await paid(session, null)
    const s = await state(body.orderId)
    expect(s.status).toBe('review')
    expect(s.review_reason).toContain('did not say what was charged')
  })

  it('the status route holds a Stripe answer with no amount too', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body } = await order(payer, t, [{ section: 'Open' }])
    stripeBehavior.sessionPaymentStatus = 'paid'
    const realFetch = globalThis.fetch
    // Stripe's answer without amount_total: the harness answers the sum of the lines unless told otherwise.
    stripeBehavior.amountTotal = null
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const res = await realFetch(input, init)
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url
      if (/\/v1\/checkout\/sessions\/cs_/.test(url) && (!init?.method || init.method === 'GET')) {
        const data = await res.json<Record<string, unknown>>()
        delete data.amount_total
        return Response.json(data)
      }
      return res
    })
    const read = await invoke(householdGet, { params: { orderId: body.orderId }, as: payer })
    vi.restoreAllMocks()
    expect(await read.json()).toMatchObject({ status: 'review' })
  })
})

describe('two orders for the last free Family place', () => {
  it('lets the first take it and holds the second', async () => {
    const { payer, children: [k1, k2, n1, n2] } = await household(4)
    await env.DB.prepare(`UPDATE members SET membership_status = 'active', membership_type = 'family', membership_expiry = '2099-12-31' WHERE id IN (?, ?, ?)`).bind(payer, k1, k2).run()
    const t = await seedTournament({ sections: SECTIONS })
    // Each order is for a paid entry, so both stay waiting for payment while the same last place looks free to both.
    const first = await order(payer, t, [{ memberId: n1, section: 'Open' }])
    const second = await order(payer, t, [{ memberId: n2, section: 'Open' }])
    expect(first.body.totalCents).toBe(3000)
    expect(second.body.totalCents).toBe(3000)
    await paid(first.session, 3000)
    await paid(second.session, 3000)
    expect((await state(first.body.orderId)).status).toBe('paid')
    // The second order, made while a place still looked free, finds it taken when it is settled.
    expect((await state(second.body.orderId)).status).toBe('review')
    expect((await member(n1))!.membership_type).toBe('family')
    expect((await member(n2))!.membership_status).toBe('none')
  })
})

describe('a payment is never dropped, and a replayed delivery is not skipped', () => {
  it('a claim that misses on an order cancelled in between holds it for review, and records the event', async () => {
    const { payer } = await household(0)
    const t = await seedTournament({ sections: SECTIONS })
    const { body, session } = await order(payer, t, [{ section: 'Open' }])
    let spoiled = false
    const proxy = new Proxy(env.DB, {
      get(target, prop) {
        if (prop === 'batch') {
          return async (statements: D1PreparedStatement[]) => {
            if (!spoiled) {
              spoiled = true
              await target.prepare(`UPDATE registration_orders SET status = 'cancelled' WHERE id = ?`).bind(body.orderId).run()
            }
            return target.batch(statements)
          }
        }
        const v = Reflect.get(target, prop) as unknown
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v
      },
    }) as D1Database
    const eventId = `evt_cancel_miss_${n++}`
    const rawBody = JSON.stringify({ id: eventId, type: 'checkout.session.completed', data: { object: { id: session.id, payment_intent: 'pi_c', payment_status: 'paid', amount_total: body.totalCents, metadata: session.metadata } } })
    expect((await invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) }, env: { DB: proxy } })).status).toBe(200)
    const s = await state(body.orderId)
    expect(s.status).toBe('review')
    expect(s.review_reason).toContain('cancelled')
    expect((await one<{ n: number }>('SELECT COUNT(*) AS n FROM stripe_events WHERE id = ?', eventId))!.n).toBe(1)
  })

  it('records no event for a delivery that moved nothing, so a replay is still read', async () => {
    const { payer } = await household(0, 'active')
    const t = await seedTournament({ sections: SECTIONS })
    const { body, session } = await order(payer, t, [{ section: 'Open' }])
    await paid(session, body.totalCents)
    expect((await state(body.orderId)).status).toBe('paid')
    const eventId = `evt_after_paid_${n++}`
    const rawBody = JSON.stringify({ id: eventId, type: 'checkout.session.completed', data: { object: { id: session.id, payment_intent: 'pi_again', payment_status: 'paid', amount_total: body.totalCents, metadata: session.metadata } } })
    await invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) } })
    expect((await one<{ n: number }>('SELECT COUNT(*) AS n FROM stripe_events WHERE id = ?', eventId))!.n).toBe(0)
  })
})

describe('a payment that is not paid yet', () => {
  it('does not settle on a completed checkout that Stripe says is unpaid, and settles when the delayed payment succeeds', async () => {
    const { payer } = await household(0, 'active')
    const t = await seedTournament({ sections: SECTIONS })
    const { body, session } = await order(payer, t, [{ section: 'Open' }])
    const send = async (type: string, extra: Record<string, unknown>) => {
      const rawBody = JSON.stringify({ id: `evt_${type}_${n++}`, type, data: { object: { id: session.id, payment_intent: 'pi_d', amount_total: body.totalCents, metadata: session.metadata, ...extra } } })
      return invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) } })
    }
    expect((await send('checkout.session.completed', { payment_status: 'unpaid' })).status).toBe(200)
    expect((await state(body.orderId)).status).toBe('pending')
    expect((await send('checkout.session.async_payment_succeeded', { payment_status: 'paid' })).status).toBe(200)
    expect((await state(body.orderId)).status).toBe('paid')
  })

  it('gives the order back when the delayed payment fails', async () => {
    const { payer } = await household(0, 'active')
    const t = await seedTournament({ sections: SECTIONS })
    const { body, session } = await order(payer, t, [{ section: 'Open' }])
    await hook('checkout.session.async_payment_failed', session)
    expect((await state(body.orderId)).status).toBe('expired')
    expect(await regCount(t)).toBe(0)
  })
})

describe('what the confirm route does with a failure', () => {
  it('answers a lagging migration as it always did and lets any other failure through', async () => {
    const payer = await seedMember()
    const failing = (message: string) => new Proxy(env.DB, {
      get(target, prop) {
        if (prop === 'prepare') {
          return (sql: string) => {
            if (/registration_order/.test(sql)) {
              const stub: Record<string, unknown> = { first: async () => { throw new Error(message) } }
              stub.bind = () => stub
              return stub as unknown as D1PreparedStatement
            }
            return target.prepare(sql)
          }
        }
        const v = Reflect.get(target, prop) as unknown
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v
      },
    }) as D1Database
    expect((await invoke(confirmPost, { method: 'POST', as: payer, body: {}, env: { DB: failing('D1_ERROR: no such table: registration_orders') } })).status).toBe(200)
    await expect(invoke(confirmPost, { method: 'POST', as: payer, body: {}, env: { DB: failing('D1_ERROR: disk on fire') } })).rejects.toThrow('disk on fire')
  })
})

describe('a free order that cannot be recorded', () => {
  it('is given back, not left waiting for a payment that will never come', async () => {
    const { payer } = await household(0, 'active')
    const t = await seedTournament({ sections: SECTIONS })
    // The first batch is the order being made; the next two are the settle trying and trying again.
    let batches = 0
    const proxy = new Proxy(env.DB, {
      get(target, prop) {
        if (prop === 'batch') {
          return async (statements: D1PreparedStatement[]) => {
            batches += 1
            if (batches === 2 || batches === 3) throw new Error('D1_ERROR: busy')
            return target.batch(statements)
          }
        }
        const v = Reflect.get(target, prop) as unknown
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v
      },
    }) as D1Database
    const res = await invoke(householdPost, { method: 'POST', as: payer, body: { tournamentId: t, idempotencyKey: key(), players: [{ section: 'Free' }] }, env: { DB: proxy } })
    expect(res.status).toBe(500)
    expect(await regCount(t)).toBe(0)
    expect((await one<{ status: string }>('SELECT status FROM registration_orders WHERE payer_member_id = ?', payer))!.status).toBe('cancelled')
  })
})

describe('the indexes the lookups use', () => {
  it('are there', async () => {
    const names = (await all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_registration_order%'`)).map((r) => r.name)
    expect(names).toEqual(expect.arrayContaining([
      'idx_registration_orders_tournament', 'idx_registration_orders_status',
      'idx_registration_order_lines_member', 'idx_registration_order_lines_registration',
    ]))
  })
})
