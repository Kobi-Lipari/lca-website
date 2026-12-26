// test/integration/cancelled-takes-nothing.test.ts
//
// A cancelled event takes no money and no new place: every route that starts or hands back a card payment, offers or
// reinstates a spot, moves a section or adds a walk-in refuses in words; cancelling closes the open payment pages; a
// payment that still arrives is recorded and the organizers are told, with no "you're registered"; and restoring the
// event lets an unpaid entry be paid again. Stripe is the harness stand-in; every person and event here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestDelete as restore, onRequestPost as cancel } from '../../functions/api/admin/tournaments/[id]/cancel'
import { onRequestPost as offer } from '../../functions/api/admin/tournaments/[id]/waitlist'
import { onRequestPost as walkIn } from '../../functions/api/admin/tournaments/[id]/walk-ins'
import { onRequestGet as clubGet } from '../../functions/api/admin/clubs/[id]'
import { onRequestPost as register } from '../../functions/api/registrations'
import { onRequestPost as batch } from '../../functions/api/registrations/batch'
import { onRequestPost as householdPost } from '../../functions/api/registrations/household'
import { onRequestGet as orderGet } from '../../functions/api/registrations/household/[orderId]'
import { onRequestPatch as patchEntry } from '../../functions/api/registrations/[id]'
import { onRequestPost as payNow } from '../../functions/api/registrations/[id]/pay'
import { onRequestPost as webhook } from '../../functions/api/stripe/webhook'
import { CANCELLED_REFUSALS } from '../../domain/events/cancelled'
import { seedAdmin, seedClub, seedMember, seedTournament } from './factories'
import { emailOutbox, flushWaitUntil, invoke, resetHarness, signStripePayload, stripeBehavior, stripeExpireCalls, stripeSessions } from './harness'

vi.mock('../../functions/utils/registration/checkout', () => ({ HOUSEHOLD_CHECKOUT_ON: true }))

beforeEach(resetHarness)

const SECTIONS = [{ name: 'Open', entryFee: 30 }, { name: 'Under 1200', entryFee: 20 }]
let n = 0

async function setUp() {
  const admin = await seedAdmin()
  const club = await seedClub({ name: `Example Club ${++n}` })
  const name = `Example Called Off Open ${n}`
  const event = await seedTournament({ name, date: '2030-03-09', clubId: club, sections: SECTIONS })
  const player = await seedMember({ fullName: 'Player Example' })
  const made = await invoke(register, { method: 'POST', as: player, body: { tournamentId: event, section: 'Open' } })
  expect(made.status).toBe(201)
  const entry = (await made.response.json() as { registration: { id: string } }).registration.id
  return { admin, club, event, name, player, entry, session: stripeSessions.at(-1)! }
}

const doCancel = async (admin: string, event: string, name: string) => {
  expect((await invoke(cancel, { method: 'POST', as: admin, params: { id: event }, body: { confirmName: name } })).status).toBe(200)
  await flushWaitUntil()
}

const words = async (answer: Awaited<ReturnType<typeof invoke>>) => {
  expect(answer.status).toBe(409)
  return (await answer.response.json() as { error: string }).error
}

async function paid(session: { id: string; metadata: Record<string, string> }, cents: number) {
  const rawBody = JSON.stringify({
    id: `evt_${session.id}`, type: 'checkout.session.completed',
    data: { object: { id: session.id, payment_intent: `pi_${session.id}`, payment_status: 'paid', amount_total: cents, metadata: session.metadata } },
  })
  const answer = await invoke(webhook, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) } })
  expect(answer.status).toBe(200)
  await flushWaitUntil()
}

const subjects = () => emailOutbox.map((m) => m.subject)

describe('a cancelled event', () => {
  it('closes the open payment page when it is cancelled', async () => {
    const { admin, event, name, session } = await setUp()
    await doCancel(admin, event, name)
    expect(stripeExpireCalls).toContain(session.id)
  })

  it('starts no card payment and takes no entry, even with registration marked open', async () => {
    const { admin, event, name, player, entry } = await setUp()
    await doCancel(admin, event, name)
    // As a row written past the settings page would stand.
    await env.DB.prepare(`UPDATE tournaments SET registration_status = 'open' WHERE id = ?`).bind(event).run()
    const made = stripeSessions.length
    expect(await words(await invoke(payNow, { method: 'POST', as: player, params: { id: entry } }))).toBe(CANCELLED_REFUSALS.pay)
    const other = await seedMember({ fullName: 'Other Example' })
    expect(await words(await invoke(register, { method: 'POST', as: other, body: { tournamentId: event, section: 'Open' } }))).toBe(CANCELLED_REFUSALS.enter)
    expect(await words(await invoke(batch, { method: 'POST', as: other, body: { tournamentId: event, entries: [{ section: 'Open' }] } }))).toBe(CANCELLED_REFUSALS.enter)
    expect(await words(await invoke(householdPost, { method: 'POST', as: other, body: { tournamentId: event, idempotencyKey: `key-cancelled-${n}`, players: [{ section: 'Open' }] } }))).toBe(CANCELLED_REFUSALS.enter)
    expect(stripeSessions).toHaveLength(made)
  })

  it('takes no offer, reinstatement, section move or walk-in', async () => {
    const { admin, event, name, player, entry } = await setUp()
    const waiting = await seedMember({ fullName: 'Waiting Example' })
    await env.DB.prepare(`INSERT INTO registrations (id, tournament_id, member_id, section, payment_status, waitlisted_at) VALUES (?, ?, ?, 'Open', 'pending', datetime('now'))`)
      .bind(`wait-${n}`, event, waiting).run()
    await doCancel(admin, event, name)
    expect(await words(await invoke(offer, { method: 'POST', as: admin, params: { id: event }, body: { registrationId: `wait-${n}` } }))).toBe(CANCELLED_REFUSALS.manage)
    expect(await words(await invoke(walkIn, { method: 'POST', as: admin, params: { id: event }, body: { fullName: 'Door Example', section: 'Open' } }))).toBe(CANCELLED_REFUSALS.manage)
    expect(await words(await invoke(patchEntry, { method: 'PATCH', as: player, params: { id: entry }, body: { section: 'Under 1200' } }))).toBe(CANCELLED_REFUSALS.change)
    // Withdrawing is still taken; coming back is not.
    expect((await invoke(patchEntry, { method: 'PATCH', as: admin, params: { id: entry }, body: { withdrawn: true } })).status).toBe(200)
    expect(await words(await invoke(patchEntry, { method: 'PATCH', as: admin, params: { id: entry }, body: { withdrawn: false } }))).toBe(CANCELLED_REFUSALS.manage)
  })

  it('records a payment that still arrives, tells the organizers and confirms nothing', async () => {
    const { admin, event, name, entry, session } = await setUp()
    await doCancel(admin, event, name)
    emailOutbox.length = 0
    await paid(session, 3000)
    expect(await env.DB.prepare('SELECT payment_status FROM registrations WHERE id = ?').bind(entry).first()).toEqual({ payment_status: 'paid' })
    expect(await env.DB.prepare(`SELECT status FROM payments WHERE reference_id = ?`).bind(entry).first()).toEqual({ status: 'completed' })
    expect(subjects()).toEqual([expect.stringContaining('Paid for a cancelled event')])
  })

  it('does the same for a household order, and offers no page to pay it on', async () => {
    const { admin, event, name } = await setUp()
    const payer = await seedMember({ fullName: 'Payer Example', membershipStatus: 'active' })
    const made = await invoke(householdPost, { method: 'POST', as: payer, body: { tournamentId: event, idempotencyKey: `key-household-${n}`, players: [{ section: 'Open' }] } })
    expect(made.status).toBe(201)
    const order = (await made.response.json() as { orderId: string }).orderId
    const session = stripeSessions.at(-1)!
    await doCancel(admin, event, name)
    expect(stripeExpireCalls).toContain(session.id)
    stripeBehavior.sessionStatus = 'open'
    stripeBehavior.sessionPaymentStatus = 'unpaid'
    const read = await invoke(orderGet, { as: payer, params: { orderId: order } })
    expect(await read.response.json()).toMatchObject({ paymentUrl: null, message: CANCELLED_REFUSALS.pay })
    emailOutbox.length = 0
    await paid(session, 3000)
    expect(await env.DB.prepare('SELECT status FROM registration_orders WHERE id = ?').bind(order).first()).toEqual({ status: 'paid' })
    expect(subjects()).toEqual([expect.stringContaining('Paid for a cancelled event')])
  })

  it('reads as cancelled in its club keeper\'s list, and can be paid again once restored', async () => {
    const { admin, club, event, name, player, entry } = await setUp()
    await doCancel(admin, event, name)
    const list = async () => (await (await invoke(clubGet, { as: admin, params: { id: club } })).response.json() as { tournaments: Array<Record<string, unknown>> }).tournaments
    expect((await list())[0]).toMatchObject({ id: event, cancelled_at: expect.any(String) })
    expect((await invoke(restore, { method: 'DELETE', as: admin, params: { id: event } })).status).toBe(200)
    expect(Object.hasOwn((await list())[0], 'cancelled_at')).toBe(false)
    expect((await invoke(payNow, { method: 'POST', as: player, params: { id: entry } })).status).toBe(200)
  })
})
