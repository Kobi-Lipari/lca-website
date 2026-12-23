// test/integration/payment-fallback.test.ts
//
// Card payments that the webhook alone used to record, and the second path
// that now records them when a delivery never comes.
//
// - A checkout Stripe reports finished but not yet paid (a bank debit on its
//   way) records nothing, for every kind of checkout; the later "payment
//   succeeded" event records it.
// - The event page, when the payer comes back from Stripe, asks Stripe about
//   that person's own unpaid entries and their children's, and records the
//   ones Stripe says are paid, exactly once, leaving anyone else's alone.
// - The admin's Card payments to check page lists checkouts left unconfirmed,
//   charges that did not settle an entry, and payments on withdrawn entries;
//   "Check with Stripe now" records the paid ones and logs that it did.
// Stripe is the harness's stand-in; every name is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { invoke, resetHarness, signStripePayload, stripeBehavior, stripeSessionReads, stripeSessions } from './harness'
import { seedAdmin, seedMember, seedTournament } from './factories'

import { onRequestPost as donationPost } from '../../functions/api/donations/checkout'
import { onRequestPost as membershipCheckout } from '../../functions/api/membership/checkout'
import { onRequestPost as registrationsPost } from '../../functions/api/registrations'
import { onRequestPost as batchPost } from '../../functions/api/registrations/batch'
import { onRequestPost as webhookPost } from '../../functions/api/stripe/webhook'
import { CHECKS_AN_HOUR, onRequestPost as paymentCheckPost } from '../../functions/api/tournaments/[id]/payment-check'
import { onRequestGet as attentionGet } from '../../functions/api/admin/payments-attention'
import { onRequestPost as attentionCheckPost } from '../../functions/api/admin/payments-attention/check'

beforeEach(resetHarness)

async function deliver(type: string, object: Record<string, unknown>) {
  const rawBody = JSON.stringify({ type, data: { object } })
  return invoke(webhookPost, {
    method: 'POST', rawBody,
    headers: { 'stripe-signature': await signStripePayload(rawBody) },
  })
}

const paymentStatus = async (id: string) =>
  (await env.DB.prepare('SELECT status FROM payments WHERE id = ?').bind(id).first<{ status: string }>())?.status

const entryStatus = async (memberId: string, tournamentId: string) =>
  (await env.DB.prepare('SELECT payment_status FROM registrations WHERE member_id = ? AND tournament_id = ?')
    .bind(memberId, tournamentId).first<{ payment_status: string }>())?.payment_status

/** One member enters a $30 event; the checkout it opened. */
async function singleEntry(memberId?: string) {
  const member = memberId ?? await seedMember({ fullName: 'Player One' })
  const tournamentId = await seedTournament({ name: 'Sample Open', sections: [{ name: 'Open', entryFee: 30 }] })
  const res = await invoke(registrationsPost, { method: 'POST', as: member, body: { tournamentId, section: 'Open' } })
  expect(res.status).toBe(201)
  const session = stripeSessions.at(-1)!
  expect(session.metadata.type).toBe('tournament')
  return { member, tournamentId, session }
}

/** Moves a checkout's start back, as if it were begun that many minutes ago. */
const startedAgo = (sessionId: string, minutes: number) =>
  env.DB.prepare("UPDATE payments SET checkout_at = datetime('now', ?), created_at = datetime('now', ?) WHERE stripe_session_id = ?")
    .bind(`-${minutes} minutes`, `-${minutes} minutes`, sessionId).run()

describe('a checkout finished but not yet paid', () => {
  it('records no entry until the payment succeeds', async () => {
    const { member, tournamentId, session } = await singleEntry()
    const object = { id: session.id, payment_intent: 'pi_debit', metadata: session.metadata }

    expect((await deliver('checkout.session.completed', { ...object, payment_status: 'unpaid' })).status).toBe(200)
    expect(await entryStatus(member, tournamentId)).toBe('pending')
    expect(await paymentStatus(session.metadata.payment_id)).toBe('pending')

    expect((await deliver('checkout.session.async_payment_succeeded', { ...object, payment_status: 'paid' })).status).toBe(200)
    expect(await entryStatus(member, tournamentId)).toBe('paid')
    expect(await paymentStatus(session.metadata.payment_id)).toBe('completed')
  })

  it('records no donation and no membership until the payment succeeds', async () => {
    const member = await seedMember({ fullName: 'Player Two', membershipStatus: 'expired' })
    const gave = await invoke(donationPost, { method: 'POST', as: member, body: { amount: 20 } })
    expect(gave.status).toBe(200)
    const donation = stripeSessions.at(-1)!
    const joined = await invoke(membershipCheckout, { method: 'POST', as: member, body: { tier: 'adult' } })
    expect(joined.status).toBe(200)
    const membership = stripeSessions.at(-1)!

    for (const s of [donation, membership]) {
      const res = await deliver('checkout.session.completed', { id: s.id, payment_intent: `pi_${s.id}`, payment_status: 'unpaid', metadata: s.metadata })
      expect(res.status).toBe(200)
      expect(await paymentStatus(s.metadata.payment_id)).toBe('pending')
    }
    for (const s of [donation, membership]) {
      const res = await deliver('checkout.session.async_payment_succeeded', { id: s.id, payment_intent: `pi_${s.id}`, payment_status: 'paid', metadata: s.metadata })
      expect(res.status).toBe(200)
      expect(await paymentStatus(s.metadata.payment_id)).toBe('completed')
    }
  })

  it('records nothing for a completed event that does not say paid', async () => {
    const { member, tournamentId, session } = await singleEntry()
    const res = await deliver('checkout.session.completed', { id: session.id, payment_intent: 'pi_none', metadata: session.metadata })
    expect(res.status).toBe(200)
    expect(await entryStatus(member, tournamentId)).toBe('pending')
  })
})

describe('the event page asking Stripe when the payer comes back', () => {
  it('records a paid single entry once, with the charge from Stripe', async () => {
    const { member, tournamentId, session } = await singleEntry()

    const first = await invoke(paymentCheckPost, { method: 'POST', as: member, params: { id: tournamentId } })
    expect(first.status).toBe(200)
    expect(await first.json()).toEqual({ checked: 1, settled: 1 })
    expect(first.response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(await entryStatus(member, tournamentId)).toBe('paid')
    const row = await env.DB.prepare('SELECT status, stripe_payment_intent FROM payments WHERE id = ?')
      .bind(session.metadata.payment_id).first()
    expect(row).toEqual({ status: 'completed', stripe_payment_intent: `pi_from_retrieve_${session.id}` })

    // A second return, and the webhook arriving late, record nothing more.
    const again = await invoke(paymentCheckPost, { method: 'POST', as: member, params: { id: tournamentId } })
    expect(await again.json()).toEqual({ checked: 0, settled: 0 })
    const late = await deliver('checkout.session.completed', {
      id: session.id, payment_intent: `pi_from_retrieve_${session.id}`, payment_status: 'paid', metadata: session.metadata,
    })
    expect(late.status).toBe(200)
    // No second charge was written for this entry, nor an extra one.
    const entry = session.metadata.registration_id
    const { n } = (await env.DB.prepare("SELECT COUNT(*) AS n FROM payments WHERE reference_id IN (?, 'extra:' || ?)")
      .bind(entry, entry).first<{ n: number }>())!
    expect(n).toBe(1)
  })

  it('records every entry of a paid family checkout', async () => {
    const parent = await seedMember({ fullName: 'Parent One' })
    const kids: string[] = []
    for (const name of ['Player Three', 'Player Four']) {
      const id = `child-example-${name.split(' ')[1].toLowerCase()}`
      await env.DB.prepare("INSERT INTO members (id, email, full_name, guardian_id) VALUES (?, 'family@example.org', ?, ?)").bind(id, name, parent).run()
      kids.push(id)
    }
    const tournamentId = await seedTournament({ sections: [{ name: 'Open', entryFee: 20 }] })
    const res = await invoke(batchPost, {
      method: 'POST', as: parent,
      body: { tournamentId, entries: kids.map((memberId) => ({ memberId, section: 'Open' })) },
    })
    expect(res.status).toBe(201)
    expect(stripeSessions.at(-1)!.metadata.type).toBe('tournament_batch')

    const back = await invoke(paymentCheckPost, { method: 'POST', as: parent, params: { id: tournamentId } })
    expect(await back.json()).toEqual({ checked: 1, settled: 1 })
    for (const kid of kids) expect(await entryStatus(kid, tournamentId)).toBe('paid')
  })

  it('leaves an entry Stripe says is not paid as it is', async () => {
    const { member, tournamentId } = await singleEntry()
    stripeBehavior.sessionPaymentStatus = 'unpaid'
    stripeBehavior.sessionStatus = 'open'
    const back = await invoke(paymentCheckPost, { method: 'POST', as: member, params: { id: tournamentId } })
    expect(await back.json()).toEqual({ checked: 1, settled: 0 })
    expect(await entryStatus(member, tournamentId)).toBe('pending')
  })

  it('never asks about someone else\'s entry, and needs a sign-in', async () => {
    const { member, tournamentId } = await singleEntry()
    const stranger = await seedMember({ fullName: 'Player Five' })

    const theirs = await invoke(paymentCheckPost, { method: 'POST', as: stranger, params: { id: tournamentId } })
    expect(await theirs.json()).toEqual({ checked: 0, settled: 0 })
    expect(stripeSessionReads).toEqual([])
    expect(await entryStatus(member, tournamentId)).toBe('pending')

    const anonymous = await invoke(paymentCheckPost, { method: 'POST', params: { id: tournamentId } })
    expect(anonymous.status).toBe(401)
  })

  it('counts a checkout Stripe cannot be asked about as not recorded, and records it on the next look', async () => {
    const { member, tournamentId } = await singleEntry()
    stripeBehavior.succeed = false
    const down = await invoke(paymentCheckPost, { method: 'POST', as: member, params: { id: tournamentId } })
    expect(down.status).toBe(200)
    expect(await down.json()).toEqual({ checked: 1, settled: 0 })
    expect(await entryStatus(member, tournamentId)).toBe('pending')

    stripeBehavior.succeed = true
    const up = await invoke(paymentCheckPost, { method: 'POST', as: member, params: { id: tournamentId } })
    expect(await up.json()).toEqual({ checked: 1, settled: 1 })
  })
})

describe('the admin list of card payments to check', () => {
  // The admin's check looks at every pending checkout on the site, and the
  // cases above leave theirs in the database, so each case here starts with none.
  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM payments WHERE type = 'tournament' AND status = 'pending'").run()
  })

  type Attention = { unconfirmed: Array<{ paymentId: string; playerName: string | null; eventName: string | null; amountCents: number }>; extraCharges: Array<{ paymentId: string; registrationId: string | null }>; paidAfterWithdrawal: Array<{ paymentId: string }> }

  it('lists a checkout left unconfirmed only after half an hour', async () => {
    const admin = await seedAdmin()
    const { session } = await singleEntry()

    const fresh = await (await invoke(attentionGet, { as: admin })).json<Attention>()
    expect(fresh.unconfirmed).toEqual([])

    await startedAgo(session.id, 45)
    const later = await invoke(attentionGet, { as: admin })
    expect(later.status).toBe(200)
    expect(later.response.headers.get('Cache-Control')).toBe('private, no-store')
    const body = await later.json<Attention>()
    expect(body.unconfirmed).toEqual([
      expect.objectContaining({ paymentId: session.metadata.payment_id, playerName: 'Player One', eventName: 'Sample Open', amountCents: 3000 }),
    ])
  })

  it('lists a charge that did not settle an entry, and a payment on a withdrawn entry', async () => {
    const admin = await seedAdmin()
    const { member, tournamentId, session } = await singleEntry()
    await deliver('checkout.session.completed', { id: session.id, payment_intent: 'pi_one', payment_status: 'paid', metadata: session.metadata })
    expect(await entryStatus(member, tournamentId)).toBe('paid')
    const registrationId = session.metadata.registration_id
    await env.DB.prepare(
      "INSERT INTO payments (id, member_id, type, reference_id, amount, status, stripe_payment_intent) VALUES ('pay-extra-1', ?, 'tournament', ?, 30, 'completed', 'pi_two')",
    ).bind(member, `extra:${registrationId}`).run()
    await env.DB.prepare("UPDATE registrations SET withdrawn_at = datetime('now') WHERE id = ?").bind(registrationId).run()

    const body = await (await invoke(attentionGet, { as: admin })).json<Attention>()
    expect(body.extraCharges).toEqual([expect.objectContaining({ paymentId: 'pay-extra-1', registrationId })])
    expect(body.paidAfterWithdrawal).toEqual([expect.objectContaining({ paymentId: session.metadata.payment_id })])

    // Marked refunded, it no longer needs anyone's eye.
    await env.DB.prepare("UPDATE registrations SET payment_status = 'refunded' WHERE id = ?").bind(registrationId).run()
    expect((await (await invoke(attentionGet, { as: admin })).json<Attention>()).paidAfterWithdrawal).toEqual([])
  })

  it('is refused to a member who is not an admin, and its check too', async () => {
    const member = await seedMember()
    expect((await invoke(attentionGet, { as: member })).status).toBe(403)
    expect((await invoke(attentionCheckPost, { method: 'POST', as: member })).status).toBe(403)
  })

  it('"Check with Stripe now" records the paid checkouts, logs it, and leaves the list empty', async () => {
    const admin = await seedAdmin()
    const a = await singleEntry()
    const b = await singleEntry(await seedMember({ fullName: 'Player Six' }))
    await startedAgo(a.session.id, 45)
    await startedAgo(b.session.id, 45)

    const res = await invoke(attentionCheckPost, { method: 'POST', as: admin })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ checked: 2, settled: 2, unpaid: 0, failed: 0 })
    expect(await entryStatus(a.member, a.tournamentId)).toBe('paid')
    expect(await entryStatus(b.member, b.tournamentId)).toBe('paid')
    const log = await env.DB.prepare("SELECT actor_id, target_label FROM admin_audit_log WHERE action = 'payment_change'").all()
    expect(log.results).toEqual([{ actor_id: admin, target_label: 'Card payments checked with Stripe' }])
    expect((await (await invoke(attentionGet, { as: admin })).json<Attention>()).unconfirmed).toEqual([])

    // Pressed again, nothing is left to ask about and nothing more is logged.
    expect(await (await invoke(attentionCheckPost, { method: 'POST', as: admin })).json()).toEqual({ checked: 0, settled: 0, unpaid: 0, failed: 0 })
    const { n } = (await env.DB.prepare("SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'payment_change'").first<{ n: number }>())!
    expect(n).toBe(1)
  })

  it('does not ask about a checkout older than a week', async () => {
    const admin = await seedAdmin()
    const { session } = await singleEntry()
    await startedAgo(session.id, 8 * 24 * 60)
    expect(await (await invoke(attentionCheckPost, { method: 'POST', as: admin })).json()).toEqual({ checked: 0, settled: 0, unpaid: 0, failed: 0 })
    expect(stripeSessionReads).toEqual([])
  })
})

describe('how often one member\'s returns are looked up', () => {
  it('asks Stripe nothing past the hour\'s count, and the webhook still records the payment', async () => {
    const { member, tournamentId, session } = await singleEntry()
    const check = () => invoke(paymentCheckPost, {
      method: 'POST', as: member, params: { id: tournamentId }, env: { SIGNING_SECRET: 'harness-made-up-signing-key-for-the-limiter-0042' },
    })
    stripeBehavior.sessionPaymentStatus = 'unpaid'
    for (let i = 0; i < CHECKS_AN_HOUR; i += 1) await check()
    const reads = stripeSessionReads.length
    const last = await check()
    expect(last.status).toBe(200)
    expect(await last.json()).toEqual({ checked: 0, settled: 0 })
    expect(stripeSessionReads.length).toBe(reads)
    await deliver('checkout.session.completed', { id: session.id, payment_intent: 'pi_late', payment_status: 'paid', amount_total: 3000, metadata: session.metadata })
    expect(await entryStatus(member, tournamentId)).toBe('paid')
  })
})
