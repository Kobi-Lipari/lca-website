// test/integration/paid-places.test.ts — which entries take a capped event's places: an unpaid online entry does not.
// Stripe and the mail service are the harness's stand-ins; every person here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPost as enter } from '../../functions/api/registrations'
import { onRequestPost as enterGroup } from '../../functions/api/registrations/batch'
import { onRequestPost as payNow, FULL_TO_PAY } from '../../functions/api/registrations/[id]/pay'
import { onRequestPost as walkIn } from '../../functions/api/admin/tournaments/[id]/walk-ins'
import { onRequestPost as offer } from '../../functions/api/admin/tournaments/[id]/waitlist'
import { onRequestGet as eventGet } from '../../functions/api/tournaments/[id]'
import { onRequestGet as feedGet } from '../../functions/api/clearinghouse'
import { settleSingleCheckout } from '../../functions/utils/payments/settleTournament'
import { placesTaken } from '../../functions/utils/registration/seats'
import { seedAdmin, seedMember, seedTournament } from './factories'
import { emailOutbox, flushWaitUntil, invoke, resetHarness } from './harness'

beforeEach(resetHarness)

const event = async (maxPlayers: number, entryFee = 25) => {
  const id = await seedTournament({ maxPlayers, entryFee })
  const section = (await env.DB.prepare('SELECT name FROM tournament_sections WHERE tournament_id = ? LIMIT 1').bind(id).first<{ name: string }>())!.name
  return { id, section }
}
type Event = Awaited<ReturnType<typeof event>>

const sign = async (t: Event, extra: Record<string, unknown> = {}) => {
  const member = await seedMember({ uscfId: String(10_000_000 + Math.floor(Math.random() * 89_999_999)) })
  const res = await invoke(enter, { method: 'POST', as: member, body: { tournamentId: t.id, section: t.section, ...extra } })
  const body = await res.response.clone().json<{ registration?: { id: string; waitlisted?: boolean }; payment?: { id: string } }>()
  return { member, res, id: body.registration?.id ?? '', paymentId: body.payment?.id ?? '' }
}
/** Stripe's notice that this entry's fee was paid; each entry's charge is its own. */
const pay = (entry: { id: string; paymentId: string }) =>
  settleSingleCheckout(env, 'https://example.org', { paymentId: entry.paymentId, registrationId: entry.id, paymentIntent: `pi_${entry.id}`, chargedCents: 2500 })
const overNotes = () => emailOutbox.filter((m) => m.subject.startsWith('Over the player limit'))

describe('a capped event', () => {
  it('takes further entries while the ones before are unpaid, and none once paid entries fill it', async () => {
    const t = await event(1)
    const first = await sign(t)
    const second = await sign(t)
    expect([first.res.status, second.res.status]).toEqual([201, 201])
    expect(await placesTaken(env.DB, t.id)).toBe(0)
    await pay(first)
    expect(await placesTaken(env.DB, t.id)).toBe(1)
    expect((await sign(t)).res.status).toBe(400)
    expect((await sign(t, { waitlist: true })).res.status).toBe(201)
  })

  it('starts no payment page for an unpaid entry once it has filled', async () => {
    const t = await event(1)
    const first = await sign(t)
    const second = await sign(t)
    await pay(first)
    const res = await invoke(payNow, { method: 'POST', as: second.member, params: { id: second.id } })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: FULL_TO_PAY })
  })

  it('tells the organizers when a payment takes it over the limit, once', async () => {
    const t = await event(1)
    const first = await sign(t)
    const second = await sign(t)
    await pay(first)
    expect(overNotes()).toHaveLength(0)
    await pay(second)
    await pay(second)
    await flushWaitUntil()
    expect(overNotes().map((m) => m.subject)).toEqual([expect.stringContaining('2 of 1')])
    expect((await env.DB.prepare('SELECT payment_status FROM registrations WHERE id = ?').bind(second.id).first<{ payment_status: string }>())?.payment_status).toBe('paid')
  })

  it('counts a walk-in the director added, paid or not', async () => {
    const t = await event(2)
    const admin = await seedAdmin()
    const add = (fullName: string, markPaid: boolean) =>
      invoke(walkIn, { method: 'POST', as: admin, params: { id: t.id }, body: { fullName, section: t.section, uscfId: fullName.endsWith('A') ? '11111111' : '22222222', markPaid } })
    expect((await add('Walk A', false)).status).toBe(201)
    expect((await add('Walk B', true)).status).toBe(201)
    expect(await placesTaken(env.DB, t.id)).toBe(2)
    expect((await sign(t)).res.status).toBe(400)
  })

  it('counts a place offered from the waitlist before it is paid for', async () => {
    const t = await event(1)
    const admin = await seedAdmin()
    const first = await sign(t)
    await pay(first)
    const waiting = await sign(t, { waitlist: true })
    await env.DB.prepare('UPDATE registrations SET withdrawn_at = datetime(\'now\') WHERE id = ?').bind(first.id).run()
    expect((await invoke(offer, { method: 'POST', as: admin, params: { id: t.id }, body: { registrationId: waiting.id } })).status).toBe(200)
    expect(await placesTaken(env.DB, t.id)).toBe(1)
    expect((await sign(t)).res.status).toBe(400)
    // Still counted once a payment page has been opened for it, and that page can be opened.
    expect((await invoke(payNow, { method: 'POST', as: waiting.member, params: { id: waiting.id } })).status).toBe(200)
    expect(await placesTaken(env.DB, t.id)).toBe(1)
  })

  it('counts free entries, one at a time and as a group', async () => {
    const t = await event(1, 0)
    expect((await sign(t)).res.status).toBe(201)
    expect(await placesTaken(env.DB, t.id)).toBe(1)
    const late = await seedMember({ uscfId: '33333333' })
    expect((await invoke(enterGroup, { method: 'POST', as: late, body: { tournamentId: t.id, entries: [{ section: t.section }] } })).status).toBe(400)
  })

  it('says how full it is by the places taken, with every entry still on the list', async () => {
    const t = await event(3)
    const first = await sign(t)
    await sign(t)
    await pay(first)
    const detail = await (await invoke(eventGet, { params: { id: t.id } })).json<{ seats_taken: number; roster: unknown[] }>()
    expect(detail.seats_taken).toBe(1)
    expect(detail.roster).toHaveLength(2)
    const feed = await (await invoke(feedGet, {})).json<{ tournaments: Array<{ id: string; registered_count: number }> }>()
    expect(feed.tournaments.find((e) => e.id === t.id)?.registered_count).toBe(1)
  })
})
