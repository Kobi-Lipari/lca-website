// test/integration/payment-fixes.test.ts
//
// Entries, places and payment pages around household orders and section moves:
// - an unpaid family entry still takes no place after a section move closes its payment page;
// - an order that lapses or is cancelled keeps an unpaid entry the director has checked in or paired;
// - a player's move to a section with nothing due is refused once the event has filled;
// - one open payment page for a person's membership at a time, an order's page included;
// - an order of a free entry with a membership takes no place while it is unpaid;
// - cancelling an event closes such an order's payment page;
// - "Check with Stripe now" records paid membership and donation checkouts;
// - buying your own membership records an earlier checkout that was already paid instead of selling another.
// Stripe is the harness's stand-in; every name is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPost as singlePost } from '../../functions/api/registrations'
import { onRequestPost as batchPost } from '../../functions/api/registrations/batch'
import { FULL_TO_MOVE, onRequestPatch as entryPatch } from '../../functions/api/registrations/[id]'
import { onRequestPost as payPost } from '../../functions/api/registrations/[id]/pay'
import { onRequestPost as householdPost } from '../../functions/api/registrations/household'
import { onRequestDelete as orderDelete } from '../../functions/api/registrations/household/[orderId]'
import { onRequestPost as membershipCheckout } from '../../functions/api/membership/checkout'
import { onRequestPost as donationPost } from '../../functions/api/donations/checkout'
import { onRequestPost as webhookPost } from '../../functions/api/stripe/webhook'
import { onRequestPost as cancelPost } from '../../functions/api/admin/tournaments/[id]/cancel'
import { onRequestPost as attentionCheckPost } from '../../functions/api/admin/payments-attention/check'
import { EARLIER_ORDER_PAID } from '../../functions/utils/registration/householdOrders'
import { placesTaken } from '../../functions/utils/registration/seats'
import { clearSiteSettingsCache } from '../../functions/utils/siteSettings'
import { seedAdmin, seedMember, seedTournament } from './factories'
import { flushWaitUntil, invoke, resetHarness, signStripePayload, stripeBehavior, stripeExpireCalls, stripeSessions } from './harness'

beforeEach(async () => {
  resetHarness()
  // A payment page that is open and unpaid, unless a test says otherwise.
  stripeBehavior.sessionPaymentStatus = 'unpaid'
  stripeBehavior.sessionStatus = 'open'
  await env.DB.prepare(`INSERT OR REPLACE INTO site_settings (key, value) VALUES ('setting.joinAndEnter', ?)`)
    .bind(JSON.stringify({ value: 'on', events: [] })).run()
  clearSiteSettingsCache()
})

const one = async <T>(sql: string, ...b: unknown[]) => env.DB.prepare(sql).bind(...b).first<T>()
const count = async (sql: string, ...b: unknown[]) => (await one<{ n: number }>(sql, ...b))!.n
/** A member whose membership has run out, so an event that asks for one sells it with the entry. */
const lapsedMember = () => seedMember({ membershipStatus: 'expired' })
const order = (as: string, tournamentId: string, players: unknown[]) =>
  invoke(householdPost, { method: 'POST', as, body: { tournamentId, idempotencyKey: `key-${crypto.randomUUID()}`, players } })
const notify = async (session: { id: string; metadata: Record<string, string> }, type: string, cents: number, intent = 'pi_example') => {
  const rawBody = JSON.stringify({
    id: `evt_${type}_${session.id}`, type,
    data: { object: { id: session.id, payment_intent: intent, payment_status: type.endsWith('expired') ? 'unpaid' : 'paid', amount_total: cents, metadata: session.metadata } },
  })
  const res = await invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) } })
  await flushWaitUntil()
  return res
}
const PAID_EVENT = { date: '2099-03-01', sections: [{ name: 'Open', entryFee: 30 }] }
const entryOf = (tournamentId: string, memberId: string) =>
  one<{ id: string; payment_status: string }>('SELECT id, payment_status FROM registrations WHERE tournament_id = ? AND member_id = ?', tournamentId, memberId)

describe('a section move that closes a family payment page', () => {
  it('leaves the unpaid entries taking no place', async () => {
    const t = await seedTournament({ date: '2099-03-01', maxPlayers: 2, sections: [{ name: 'Open', entryFee: 30 }, { name: 'Reserve', entryFee: 20 }] })
    const parent = await seedMember()
    const child = `child-example-${crypto.randomUUID()}`
    await env.DB.prepare("INSERT INTO members (id, email, full_name, guardian_id, membership_status) VALUES (?, 'family@example.org', 'Child One', ?, 'active')").bind(child, parent).run()
    expect((await invoke(batchPost, { method: 'POST', as: parent, body: { tournamentId: t, entries: [{ section: 'Open' }, { memberId: child, section: 'Open' }] } })).status).toBe(201)
    expect(await placesTaken(env.DB, t)).toBe(0)

    const moved = await invoke(entryPatch, { method: 'PATCH', as: parent, params: { id: (await entryOf(t, child))!.id }, body: { section: 'Reserve' } })
    await flushWaitUntil()
    expect(moved.status).toBe(200)
    // The closed page is off both rows, and neither entry is paid.
    expect(await count(`SELECT COUNT(*) AS n FROM payments p JOIN registrations r ON r.id = p.reference_id WHERE r.tournament_id = ? AND p.stripe_session_id IS NOT NULL`, t)).toBe(0)
    expect(await count(`SELECT COUNT(*) AS n FROM registrations WHERE tournament_id = ? AND payment_status = 'paid'`, t)).toBe(0)
    expect(await placesTaken(env.DB, t)).toBe(0)

    // Someone else can still enter, and each family entry can still be paid.
    const other = await seedMember()
    expect((await invoke(singlePost, { method: 'POST', as: other, body: { tournamentId: t, section: 'Open' } })).status).toBe(201)
    expect((await invoke(payPost, { method: 'POST', as: parent, params: { id: (await entryOf(t, child))!.id } })).status).toBe(200)
  })
})

describe('a household order that is given back', () => {
  const checkedInAndPaired = async (t: string, member: string) => {
    const opponent = await seedMember()
    await env.DB.prepare(`UPDATE registrations SET checked_in_at = '2099-03-01 09:00:00' WHERE tournament_id = ? AND member_id = ?`).bind(t, member).run()
    await env.DB.prepare(
      `INSERT INTO tournament_games (id, tournament_id, round, board, section, white_member_id, black_member_id) VALUES (?, ?, 1, 1, 'Open', ?, ?)`,
    ).bind(`g-${crypto.randomUUID()}`, t, member, opponent).run()
  }

  it('keeps a checked-in, paired entry when the payment page lapses, and the entry can then be paid on its own', async () => {
    const member = await lapsedMember()
    const t = await seedTournament(PAID_EVENT)
    expect((await order(member, t, [{ section: 'Open' }])).status).toBe(201)
    await checkedInAndPaired(t, member)

    expect((await notify(stripeSessions.at(-1)!, 'checkout.session.expired', 4500)).status).toBe(200)
    expect((await one<{ status: string }>('SELECT status FROM registration_orders WHERE tournament_id = ?', t))!.status).toBe('expired')
    const entry = await entryOf(t, member)
    expect(entry).toMatchObject({ payment_status: 'pending' })
    // Its fee is still owed; the membership payment that came with the order is not.
    // The order's closed page is off the row, which takes no place until it is paid.
    expect(await one('SELECT status, amount, stripe_session_id FROM payments WHERE reference_id = ?', entry!.id)).toEqual({ status: 'pending', amount: 30, stripe_session_id: null })
    expect(await placesTaken(env.DB, t)).toBe(0)
    expect(await count(`SELECT COUNT(*) AS n FROM payments WHERE member_id = ? AND type = 'membership' AND status = 'failed'`, member)).toBe(1)
    // An admin takes the entry's payment: the order no longer holds it.
    const admin = await seedAdmin()
    const pay = await invoke(payPost, { method: 'POST', as: admin, params: { id: entry!.id } })
    expect(pay.status).toBe(200)
    expect((await pay.json<{ paymentUrl: string }>()).paymentUrl).toContain('checkout.stripe.test')
  })

  it('keeps a checked-in entry when the payer cancels, and still removes one that is not in play', async () => {
    const payer = await lapsedMember()
    const t = await seedTournament(PAID_EVENT)
    const res = await order(payer, t, [{ section: 'Open' }])
    const { orderId } = await res.json<{ orderId: string }>()
    await env.DB.prepare(`UPDATE registrations SET checked_in_at = '2099-03-01 09:00:00' WHERE tournament_id = ?`).bind(t).run()
    expect((await invoke(orderDelete, { method: 'DELETE', as: payer, params: { orderId } })).status).toBe(200)
    expect(await count('SELECT COUNT(*) AS n FROM registrations WHERE tournament_id = ?', t)).toBe(1)

    const other = await lapsedMember()
    const t2 = await seedTournament(PAID_EVENT)
    const second = await (await order(other, t2, [{ section: 'Open' }])).json<{ orderId: string }>()
    expect((await invoke(orderDelete, { method: 'DELETE', as: other, params: { orderId: second.orderId } })).status).toBe(200)
    expect(await count('SELECT COUNT(*) AS n FROM registrations WHERE tournament_id = ?', t2)).toBe(0)
  })
})

describe("a player's move to a section with nothing due", () => {
  const FULL = { date: '2099-03-01', maxPlayers: 1, sections: [{ name: 'Open', entryFee: 30 }, { name: 'Free', entryFee: 0 }] }

  it('is refused once the event has filled, and changes nothing', async () => {
    const t = await seedTournament(FULL)
    const late = await seedMember()
    const first = await seedMember()
    expect((await invoke(singlePost, { method: 'POST', as: late, body: { tournamentId: t, section: 'Open' } })).status).toBe(201)
    expect((await invoke(singlePost, { method: 'POST', as: first, body: { tournamentId: t, section: 'Free' } })).status).toBe(201)
    const reg = await entryOf(t, late)

    const moved = await invoke(entryPatch, { method: 'PATCH', as: late, params: { id: reg!.id }, body: { section: 'Free' } })
    expect(moved.status).toBe(409)
    expect(await moved.json()).toMatchObject({ error: FULL_TO_MOVE })
    expect(await one('SELECT section, payment_status FROM registrations WHERE id = ?', reg!.id)).toEqual({ section: 'Open', payment_status: 'pending' })
    expect(await count(`SELECT COUNT(*) AS n FROM registrations WHERE tournament_id = ? AND payment_status = 'paid'`, t)).toBe(1)
  })

  it('goes ahead while there is room, and for the director when there is none', async () => {
    const roomy = await seedTournament({ ...FULL, maxPlayers: 2 })
    const player = await seedMember()
    expect((await invoke(singlePost, { method: 'POST', as: player, body: { tournamentId: roomy, section: 'Open' } })).status).toBe(201)
    const own = await entryOf(roomy, player)
    expect((await invoke(entryPatch, { method: 'PATCH', as: player, params: { id: own!.id }, body: { section: 'Free' } })).status).toBe(200)
    expect((await entryOf(roomy, player))!.payment_status).toBe('paid')

    const t = await seedTournament(FULL)
    const late = await seedMember()
    const first = await seedMember()
    expect((await invoke(singlePost, { method: 'POST', as: late, body: { tournamentId: t, section: 'Open' } })).status).toBe(201)
    expect((await invoke(singlePost, { method: 'POST', as: first, body: { tournamentId: t, section: 'Free' } })).status).toBe(201)
    const admin = await seedAdmin()
    expect((await invoke(entryPatch, { method: 'PATCH', as: admin, params: { id: (await entryOf(t, late))!.id }, body: { section: 'Free' } })).status).toBe(200)
    expect((await entryOf(t, late))!.payment_status).toBe('paid')
  })
})

describe('one open payment page for a membership', () => {
  it('a second order for another event closes the first and gives it back', async () => {
    const member = await lapsedMember()
    const t1 = await seedTournament(PAID_EVENT)
    const t2 = await seedTournament({ ...PAID_EVENT, date: '2099-04-01' })
    expect((await order(member, t1, [{ section: 'Open' }])).status).toBe(201)
    const s1 = stripeSessions.at(-1)!
    expect((await order(member, t2, [{ section: 'Open' }])).status).toBe(201)
    const s2 = stripeSessions.at(-1)!
    expect(stripeExpireCalls).toContain(s1.id)
    expect((await one<{ status: string }>('SELECT status FROM registration_orders WHERE tournament_id = ?', t1))!.status).toBe('expired')
    expect(await entryOf(t1, member)).toBeNull()

    await notify(s2, 'checkout.session.completed', 4500, 'pi_two')
    expect(await count(`SELECT COUNT(*) AS n FROM payments WHERE member_id = ? AND type = 'membership' AND status = 'completed'`, member)).toBe(1)
    expect((await entryOf(t2, member))!.payment_status).toBe('paid')
  })

  it('a membership bought on its own closes an order that sells the same one', async () => {
    const member = await lapsedMember()
    const t = await seedTournament(PAID_EVENT)
    expect((await order(member, t, [{ section: 'Open' }])).status).toBe(201)
    const orderPage = stripeSessions.at(-1)!
    expect((await invoke(membershipCheckout, { method: 'POST', as: member, body: { tier: 'adult' } })).status).toBe(200)
    expect(stripeExpireCalls).toContain(orderPage.id)
    expect((await one<{ status: string }>('SELECT status FROM registration_orders WHERE tournament_id = ?', t))!.status).toBe('expired')
    expect(await count(`SELECT COUNT(*) AS n FROM payments WHERE member_id = ? AND type = 'membership' AND status = 'pending'`, member)).toBe(1)
  })

  it('an earlier order that turns out to be paid is recorded, and nothing more is sold', async () => {
    const member = await lapsedMember()
    const t = await seedTournament(PAID_EVENT)
    expect((await order(member, t, [{ section: 'Open' }])).status).toBe(201)
    const sold = stripeSessions.length
    stripeBehavior.sessionPaymentStatus = 'paid'
    stripeBehavior.sessionStatus = 'complete'
    const res = await invoke(membershipCheckout, { method: 'POST', as: member, body: { tier: 'adult' } })
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ error: EARLIER_ORDER_PAID })
    expect(stripeSessions.length).toBe(sold)
    expect((await one<{ status: string }>('SELECT status FROM registration_orders WHERE tournament_id = ?', t))!.status).toBe('paid')
    expect((await one<{ s: string }>('SELECT membership_status AS s FROM members WHERE id = ?', member))!.s).toBe('active')
  })
})

describe('an order of a free entry with a membership', () => {
  const FREE_EVENT = { date: '2099-03-01', maxPlayers: 1, sections: [{ name: 'Free', entryFee: 0 }] }

  it('takes no place while unpaid, and is confirmed when it is paid', async () => {
    const member = await lapsedMember()
    const t = await seedTournament(FREE_EVENT)
    expect((await order(member, t, [{ section: 'Free' }])).status).toBe(201)
    const page = stripeSessions.at(-1)!
    expect(await placesTaken(env.DB, t)).toBe(0)

    await notify(page, 'checkout.session.completed', 1500)
    expect((await entryOf(t, member))!.payment_status).toBe('paid')
    expect(await placesTaken(env.DB, t)).toBe(1)
  })

  it('does not keep the last place from someone who enters meanwhile', async () => {
    const member = await lapsedMember()
    const t = await seedTournament(FREE_EVENT)
    expect((await order(member, t, [{ section: 'Free' }])).status).toBe(201)
    const other = await seedMember()
    expect((await invoke(singlePost, { method: 'POST', as: other, body: { tournamentId: t, section: 'Free' } })).status).toBe(201)
    expect((await entryOf(t, other))!.payment_status).toBe('paid')
  })

  it("has its payment page closed when the event is cancelled", async () => {
    const member = await lapsedMember()
    const t = await seedTournament({ ...FREE_EVENT, name: 'Example Free Open' })
    expect((await order(member, t, [{ section: 'Free' }])).status).toBe(201)
    const page = stripeSessions.at(-1)!
    // The page is found from the order itself, whatever its entry rows carry.
    await env.DB.prepare(`UPDATE payments SET stripe_session_id = NULL WHERE type = 'tournament' AND stripe_session_id = ?`).bind(page.id).run()
    const admin = await seedAdmin()
    expect((await invoke(cancelPost, { method: 'POST', as: admin, params: { id: t }, body: { confirmName: 'Example Free Open' } })).status).toBe(200)
    await flushWaitUntil()
    expect(stripeExpireCalls).toEqual([page.id])
  })
})

describe('"Check with Stripe now" for memberships and donations', () => {
  // Only the checkouts each test makes are waiting: the ones the tests above left are put aside.
  beforeEach(async () => {
    await env.DB.prepare(`UPDATE payments SET status = 'failed' WHERE status = 'pending'`).run()
  })

  it('records a paid membership and a paid donation, once', async () => {
    const admin = await seedAdmin()
    const member = await lapsedMember()
    expect((await invoke(membershipCheckout, { method: 'POST', as: member, body: { tier: 'adult' } })).status).toBe(200)
    const gift = await (await invoke(donationPost, { method: 'POST', body: { amount: 25 } })).json<{ paymentId: string }>()
    stripeBehavior.sessionPaymentStatus = 'paid'
    stripeBehavior.sessionStatus = 'complete'

    const res = await invoke(attentionCheckPost, { method: 'POST', as: admin })
    expect(await res.json()).toEqual({ checked: 2, settled: 2, unpaid: 0, failed: 0 })
    expect((await one<{ s: string }>('SELECT membership_status AS s FROM members WHERE id = ?', member))!.s).toBe('active')
    expect((await one<{ status: string }>('SELECT status FROM payments WHERE id = ?', gift.paymentId))!.status).toBe('completed')
    const expiry = (await one<{ e: string }>('SELECT membership_expiry AS e FROM members WHERE id = ?', member))!.e

    // Pressed again: nothing is left to ask about, and the membership is not extended again.
    expect(await (await invoke(attentionCheckPost, { method: 'POST', as: admin })).json()).toEqual({ checked: 0, settled: 0, unpaid: 0, failed: 0 })
    expect((await one<{ e: string }>('SELECT membership_expiry AS e FROM members WHERE id = ?', member))!.e).toBe(expiry)
  })

  it('leaves an unpaid membership and donation as they are', async () => {
    const admin = await seedAdmin()
    const member = await lapsedMember()
    expect((await invoke(membershipCheckout, { method: 'POST', as: member, body: { tier: 'adult' } })).status).toBe(200)
    expect((await invoke(donationPost, { method: 'POST', body: { amount: 25 } })).status).toBe(200)
    expect(await (await invoke(attentionCheckPost, { method: 'POST', as: admin })).json()).toEqual({ checked: 2, settled: 0, unpaid: 2, failed: 0 })
    expect(await count(`SELECT COUNT(*) AS n FROM payments WHERE status = 'pending' AND type IN ('membership', 'donation')`)).toBe(2)
    expect((await one<{ s: string }>('SELECT membership_status AS s FROM members WHERE id = ?', member))!.s).toBe('expired')
  })
})

describe('buying your own membership', () => {
  it('records an earlier checkout that was already paid, and sells nothing more', async () => {
    const member = await lapsedMember()
    expect((await invoke(membershipCheckout, { method: 'POST', as: member, body: { tier: 'adult' } })).status).toBe(200)
    const sold = stripeSessions.length
    // The first page was paid, and the notice of it has not arrived.
    stripeBehavior.sessionPaymentStatus = 'paid'
    stripeBehavior.sessionStatus = 'complete'
    const again = await invoke(membershipCheckout, { method: 'POST', as: member, body: { tier: 'adult' } })
    expect(again.status).toBe(409)
    expect(stripeSessions.length).toBe(sold)
    expect((await one<{ s: string }>('SELECT membership_status AS s FROM members WHERE id = ?', member))!.s).toBe('active')
    expect(await count(`SELECT COUNT(*) AS n FROM payments WHERE member_id = ? AND type = 'membership'`, member)).toBe(1)
  })

  it('still starts a new checkout when the earlier one was not paid', async () => {
    const member = await lapsedMember()
    expect((await invoke(membershipCheckout, { method: 'POST', as: member, body: { tier: 'adult' } })).status).toBe(200)
    expect((await invoke(membershipCheckout, { method: 'POST', as: member, body: { tier: 'adult' } })).status).toBe(200)
    expect(stripeSessions.length).toBe(2)
  })
})
