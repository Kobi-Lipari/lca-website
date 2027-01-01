// test/integration/join-and-enter.test.ts
//
// "Membership with the entry" (joinAndEnter, Admin's Site settings). Off, nothing changes. On, the entry and payment
// routes refuse a player without the membership the event asks for, and the household checkout sells it in the same
// payment. Every date is fixed against an event in 2099; Stripe is the harness's stand-in; every name is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPost as singlePost } from '../../functions/api/registrations'
import { onRequestPost as batchPost } from '../../functions/api/registrations/batch'
import { onRequestPost as payPost } from '../../functions/api/registrations/[id]/pay'
import { onRequestGet as householdInfo, onRequestPost as householdPost } from '../../functions/api/registrations/household'
import { onRequestGet as publicSettings } from '../../functions/api/site-settings'
import { onRequestPost as webhookPost } from '../../functions/api/stripe/webhook'
import { clearSiteSettingsCache } from '../../functions/utils/siteSettings'
import { seedMember, seedRegistration, seedTournament } from './factories'
import { flushWaitUntil, invoke, resetHarness, signStripePayload, stripeBehavior, stripeSessions } from './harness'

const SECTIONS = [{ name: 'Open', entryFee: 30 }, { name: 'Free', entryFee: 0 }]
const LAPSED = '2098-01-01'

const turn = async (value: 'on' | 'off') => {
  await env.DB.prepare(`INSERT OR REPLACE INTO site_settings (key, value) VALUES ('setting.joinAndEnter', ?)`)
    .bind(JSON.stringify({ value, events: [] })).run()
  clearSiteSettingsCache()
}

beforeEach(async () => {
  resetHarness()
  stripeBehavior.sessionPaymentStatus = 'unpaid'
  stripeBehavior.sessionStatus = 'open'
  await env.DB.prepare(`DELETE FROM site_settings WHERE key = 'setting.joinAndEnter'`).run()
  clearSiteSettingsCache()
})

const event = () => seedTournament({ date: '2099-03-01', sections: SECTIONS })
const expired = async (name = 'Adult One') => {
  const id = await seedMember({ fullName: name, membershipStatus: 'expired' })
  await env.DB.prepare('UPDATE members SET membership_expiry = ? WHERE id = ?').bind(LAPSED, id).run()
  return id
}
const childOf = async (parent: string, name: string) => {
  const id = `child-example-${crypto.randomUUID()}`
  await env.DB.prepare(
    "INSERT INTO members (id, email, full_name, guardian_id, membership_status) VALUES (?, 'family@example.org', ?, ?, 'none')",
  ).bind(id, name, parent).run()
  return id
}
const count = async (sql: string, ...binds: unknown[]) => (await env.DB.prepare(sql).bind(...binds).first<{ n: number }>())!.n
const entries = (tournamentId: string) => count('SELECT COUNT(*) AS n FROM registrations WHERE tournament_id = ?', tournamentId)
const statusOf = async (id: string) => (await env.DB.prepare('SELECT membership_status AS s FROM members WHERE id = ?').bind(id).first<{ s: string }>())!.s

const enter = (as: string, tournamentId: string, section = 'Open', extra: Record<string, unknown> = {}) =>
  invoke(singlePost, { method: 'POST', as, body: { tournamentId, section, ...extra } })
const order = (as: string, tournamentId: string, players: unknown[], extra: Record<string, unknown> = {}) =>
  invoke(householdPost, { method: 'POST', as, body: { tournamentId, idempotencyKey: `key-${crypto.randomUUID()}`, players, ...extra } })

const notify = async (type: string, cents: number) => {
  const session = stripeSessions.at(-1)!
  const rawBody = JSON.stringify({
    id: `evt_${type}_${session.id}`,
    type,
    data: { object: { id: session.id, payment_intent: 'pi_example', payment_status: type.endsWith('expired') ? 'unpaid' : 'paid', amount_total: cents, metadata: session.metadata } },
  })
  const res = await invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) } })
  await flushWaitUntil()
  return res
}

describe('with the setting off', () => {
  it('enters an expired member as before, keeps the household checkout shut and says nothing to the pages', async () => {
    const member = await expired()
    const t = await event()
    expect((await enter(member, t)).status).toBe(201)
    expect((await order(member, t, [{ section: 'Open' }])).status).toBe(404)
    expect((await invoke(householdInfo, { as: member })).status).toBe(404)
    expect(await (await invoke(publicSettings, {})).json()).not.toHaveProperty('joinAndEnter')
  })
})

describe('with the setting on', () => {
  beforeEach(() => turn('on'))

  it('tells the pages', async () => {
    expect(await (await invoke(publicSettings, {})).json()).toMatchObject({ joinAndEnter: true })
  })

  it('refuses an expired or missing membership before anything is written or charged, free sections too', async () => {
    const t = await event()
    for (const member of [await expired(), await seedMember({ membershipStatus: 'none' })]) {
      for (const section of ['Open', 'Free']) {
        const res = await enter(member, t, section)
        expect(res.status).toBe(409)
        expect(await res.json()).toMatchObject({ code: 'entry_membership_required' })
      }
    }
    expect(await entries(t)).toBe(0)
    expect(stripeSessions).toHaveLength(0)
  })

  it('enters a current member, and anyone in a club event that asks for no membership', async () => {
    const t = await event()
    expect((await enter(await seedMember(), t)).status).toBe(201)
    await env.DB.prepare(`INSERT INTO clubs (id, name, city) VALUES ('club-example', 'Example Club', 'Example')`).run()
    const clubEvent = await seedTournament({ date: '2099-03-01', sections: SECTIONS, clubId: 'club-example' })
    await env.DB.prepare('UPDATE tournaments SET requires_lca_membership = 0 WHERE id = ?').bind(clubEvent).run()
    expect((await enter(await expired(), clubEvent)).status).toBe(201)
  })

  it('refuses a parent entering children in one checkout, naming the child', async () => {
    const parent = await seedMember()
    const child = await childOf(parent, 'Child One')
    const t = await event()
    const res = await invoke(batchPost, { method: 'POST', as: parent, body: { tournamentId: t, entries: [{ section: 'Open' }, { memberId: child, section: 'Open' }] } })
    expect(res.status).toBe(409)
    expect((await res.json<{ error: string }>()).error).toMatch(/^Child One needs a current LCA membership/)
    expect(await entries(t)).toBe(0)
  })

  it('leaves the waitlist open, and holds Pay now for the player until there is a membership', async () => {
    const member = await expired()
    const full = await seedTournament({ date: '2099-03-01', sections: SECTIONS, maxPlayers: 0 })
    expect((await enter(member, full, 'Open', { waitlist: true })).status).toBe(201)
    const t = await event()
    const registration = await seedRegistration({ tournamentId: t, memberId: member, section: 'Open', paymentStatus: 'pending' })
    await env.DB.prepare(`INSERT INTO payments (id, member_id, amount, type, reference_id, status) VALUES (?, ?, 30, 'tournament', ?, 'pending')`)
      .bind(`pay-${registration}`, member, registration).run()
    const res = await invoke(payPost, { method: 'POST', as: member, params: { id: registration } })
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ code: 'entry_membership_required' })
    expect(stripeSessions).toHaveLength(0)
  })

  it('charges the membership and the entry as two lines of one payment, and settles them once', async () => {
    const member = await expired()
    const t = await event()
    const res = await order(member, t, [{ section: 'Open' }])
    expect(res.status).toBe(201)
    expect(stripeSessions).toHaveLength(1)
    expect(stripeSessions[0].lineItems.map((l) => l.amountCents)).toEqual([3000, 1500])
    expect(await statusOf(member)).toBe('expired')
    const expiry = () => env.DB.prepare('SELECT membership_expiry AS e FROM members WHERE id = ?').bind(member).first<{ e: string }>()
    expect((await notify('checkout.session.completed', 4500)).status).toBe(200)
    const once = await expiry()
    expect((await notify('checkout.session.completed', 4500)).status).toBe(200)
    expect(await expiry()).toEqual(once)
    expect(await statusOf(member)).toBe('active')
    expect(await count(`SELECT COUNT(*) AS n FROM registrations WHERE tournament_id = ? AND payment_status = 'paid'`, t)).toBe(1)
    expect(await count(`SELECT COUNT(*) AS n FROM payments WHERE member_id = ? AND status = 'completed'`, member)).toBe(2)
  })

  it('leaves nothing behind when the payment page lapses', async () => {
    const member = await expired()
    const t = await event()
    await order(member, t, [{ section: 'Open' }])
    expect((await notify('checkout.session.expired', 4500)).status).toBe(200)
    expect(await entries(t)).toBe(0)
    expect(await statusOf(member)).toBe('expired')
    expect(await count(`SELECT COUNT(*) AS n FROM payments WHERE member_id = ? AND status <> 'failed'`, member)).toBe(0)
  })

  it('sells a student without children their own Scholastic membership, and refuses that to a parent', async () => {
    const t = await event()
    const student = await seedMember({ membershipStatus: 'none' })
    expect((await order(student, t, [{ section: 'Open', student: true }])).status).toBe(201)
    expect(stripeSessions[0].lineItems.map((l) => l.amountCents)).toEqual([3000, 500])
    expect(await count(`SELECT COUNT(*) AS n FROM payments WHERE member_id = ? AND price_confirmed LIKE '%That is me.'`, student)).toBe(1)
    const parent = await seedMember({ membershipStatus: 'none' })
    await childOf(parent, 'Child One')
    expect((await order(parent, t, [{ section: 'Open', student: true }])).status).toBe(400)
  })

  it('asks a parent for the tick before a child is sold Scholastic, then charges entry and membership', async () => {
    const parent = await seedMember()
    const child = await childOf(parent, 'Child One')
    const t = await event()
    const players = [{ memberId: child, section: 'Open' }]
    expect((await order(parent, t, players)).status).toBe(400)
    expect(stripeSessions).toHaveLength(0)
    expect((await order(parent, t, players, { childrenConfirmed: true })).status).toBe(201)
    expect(stripeSessions[0].lineItems.map((l) => l.amountCents)).toEqual([3000, 500])
    expect(await count(`SELECT COUNT(*) AS n FROM payments WHERE member_id = ? AND price_confirmed LIKE '%That is my child.'`, child)).toBe(1)
    await notify('checkout.session.completed', 3500)
    expect(await statusOf(child)).toBe('active')
  })
})
