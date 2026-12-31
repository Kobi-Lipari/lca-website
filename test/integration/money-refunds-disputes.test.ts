// test/integration/money-refunds-disputes.test.ts
//
// A refund made in the Stripe dashboard, and a cardholder's dispute (a chargeback), as the webhook now reads them
// (functions/utils/payments/moneyReturned.ts). Before, the site acknowledged these events and did nothing: a refunded
// or charged-back entry stayed "paid" and nobody was told.
// - A full refund marks the entry refunded and tells the organizers, once, however often Stripe repeats the event.
// - A part refund and an opened dispute change nothing and tell the organizers.
// - A dispute lost marks the entry refunded.
// - A refunded membership the site has no record of the terms of is left alone, and the organizers are told; one it has a
//   record of is taken back (membership-refund-take-back.test.ts).
// - A charge the site has no row for is acknowledged and sends nothing.
// Every name and address is made up; Stripe and the mail service are the harness stand-ins.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { emailOutbox, invoke, resetHarness, signStripePayload } from './harness'
import { seedAdmin, seedMember, seedRegistration, seedTournament } from './factories'
import { onRequestPost as webhookPost } from '../../functions/api/stripe/webhook'
import { onRequestGet as moneyGet } from '../../functions/api/admin/money'
import type { MoneyResponse } from '../../domain/contracts/money'

beforeEach(resetHarness)

let n = 0
async function send(type: string, object: Record<string, unknown>, id = `evt_${type}_${++n}`) {
  const rawBody = JSON.stringify({ id, type, data: { object } })
  return invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) } })
}

/** An entry paid by card at $30, with the charge's payment intent on its payment row. */
async function cardEntry(fullName: string) {
  const tournamentId = await seedTournament({ name: 'Sample Open', sections: [{ name: 'Open', entryFee: 30 }] })
  const player = await seedMember({ fullName })
  const reg = await seedRegistration({ tournamentId, memberId: player, section: 'Open', paymentStatus: 'paid' })
  const intent = `pi_${reg}`
  await env.DB.prepare(
    "INSERT INTO payments (id, member_id, amount, type, reference_id, status, stripe_payment_intent) VALUES (?, ?, 30, 'tournament', ?, 'completed', ?)",
  ).bind(`pay-${reg}`, player, reg, intent).run()
  return { reg, intent }
}
const entryStatus = async (reg: string) =>
  (await env.DB.prepare('SELECT payment_status, withdrawn_at FROM registrations WHERE id = ?').bind(reg).first<{ payment_status: string; withdrawn_at: string | null }>())!
const toOrganizers = () => emailOutbox.filter((m) => m.to === 'contact@louisianachess.org')

describe('a refund made in the Stripe dashboard', () => {
  it('in full: the entry is marked refunded and the organizers are told, once', async () => {
    const { reg, intent } = await cardEntry('Player One')
    const charge = { id: 'ch_1', payment_intent: intent, amount: 3000, amount_refunded: 3000, refunded: true }
    expect((await send('charge.refunded', charge, 'evt_refund_1')).status).toBe(200)
    expect(await entryStatus(reg)).toEqual({ payment_status: 'refunded', withdrawn_at: null })
    expect(toOrganizers()).toHaveLength(1)
    expect(toOrganizers()[0].subject).toBe('Refunded in Stripe: $30')
    expect(toOrganizers()[0].text).toContain('Player One: entry in Sample Open, $30')
    expect(toOrganizers()[0].text).toContain('The entry is now marked refunded on the site.')

    // Stripe delivers the same event again: nothing more is sent or written.
    expect((await send('charge.refunded', charge, 'evt_refund_1')).status).toBe(200)
    expect(toOrganizers()).toHaveLength(1)
  })

  it('in part: nothing changes, and the organizers are told the amount', async () => {
    const { reg, intent } = await cardEntry('Player Two')
    expect((await send('charge.refunded', { id: 'ch_2', payment_intent: intent, amount: 3000, amount_refunded: 1000, refunded: false })).status).toBe(200)
    expect((await entryStatus(reg)).payment_status).toBe('paid')
    expect(toOrganizers()).toHaveLength(1)
    expect(toOrganizers()[0].subject).toBe('Part refund in Stripe: $10')
  })

  it('of a membership paid before terms were kept: it is left as it is, and the organizers are told why', async () => {
    const member = await seedMember({ fullName: 'Member Three', membershipStatus: 'active' })
    await env.DB.prepare(
      "INSERT INTO payments (id, member_id, amount, type, reference_id, status, stripe_payment_intent) VALUES ('pay-m3', ?, 15, 'membership', 'adult', 'completed', 'pi_m3')",
    ).bind(member).run()
    expect((await send('charge.refunded', { id: 'ch_3', payment_intent: 'pi_m3', amount: 1500, amount_refunded: 1500, refunded: true })).status).toBe(200)
    expect((await env.DB.prepare('SELECT membership_status FROM members WHERE id = ?').bind(member).first<{ membership_status: string }>())!.membership_status).toBe('active')
    expect(toOrganizers()).toHaveLength(1)
    expect(toOrganizers()[0].text).toContain('Member Three: LCA adult membership, $15')
    expect(toOrganizers()[0].text).toContain('Member Three: the membership was not changed, because the site has no record of what this payment added')
  })

  it('of a charge the site has no row for: acknowledged, nothing sent', async () => {
    expect((await send('charge.refunded', { id: 'ch_4', payment_intent: 'pi_not_ours', amount: 500, amount_refunded: 500, refunded: true })).status).toBe(200)
    expect(emailOutbox).toHaveLength(0)
  })
})

describe('a dispute (chargeback)', () => {
  it('opened: the organizers are told to answer it, and nothing changes', async () => {
    const { reg, intent } = await cardEntry('Player Five')
    expect((await send('charge.dispute.created', { id: 'dp_5', payment_intent: intent, amount: 3000, reason: 'fraudulent', status: 'needs_response' })).status).toBe(200)
    expect((await entryStatus(reg)).payment_status).toBe('paid')
    expect(toOrganizers()).toHaveLength(1)
    expect(toOrganizers()[0].subject).toBe('Card payment disputed (chargeback): $30')
    expect(toOrganizers()[0].text).toContain('reason given: fraudulent')
  })

  it('lost: the entry is marked refunded and the organizers are told', async () => {
    const { reg, intent } = await cardEntry('Player Six')
    expect((await send('charge.dispute.closed', { id: 'dp_6', payment_intent: intent, amount: 3000, status: 'lost' })).status).toBe(200)
    expect((await entryStatus(reg)).payment_status).toBe('refunded')
    expect(toOrganizers()[0].subject).toBe('Dispute lost: $30 went back to the cardholder')
  })

  it('won: nothing changes', async () => {
    const { reg, intent } = await cardEntry('Player Seven')
    expect((await send('charge.dispute.closed', { id: 'dp_7', payment_intent: intent, amount: 3000, status: 'won' })).status).toBe(200)
    expect((await entryStatus(reg)).payment_status).toBe('paid')
    expect(toOrganizers()[0].subject).toBe('Dispute closed (won): $30')
  })
})

/** Two entries paid by one $60 charge, as a family checkout records them. */
async function familyEntries() {
  const first = await cardEntry('Child One')
  const second = await cardEntry('Child Two')
  await env.DB.prepare('UPDATE payments SET stripe_payment_intent = ? WHERE reference_id = ?').bind(first.intent, second.reg).run()
  return { regs: [first.reg, second.reg], intent: first.intent }
}

describe('a dispute lost over part of a charge', () => {
  it('marks nothing, since which entry it was is not known, and tells the organizers', async () => {
    const { regs, intent } = await familyEntries()
    expect((await send('charge.dispute.closed', { id: 'dp_8', payment_intent: intent, amount: 3000, status: 'lost' })).status).toBe(200)
    for (const reg of regs) expect((await entryStatus(reg)).payment_status).toBe('paid')
    expect(toOrganizers()).toHaveLength(1)
    expect(toOrganizers()[0].subject).toBe('Dispute lost: $30 went back to the cardholder')
    expect(toOrganizers()[0].text).toContain('That is part of the $60 this payment was for, so nothing was marked refunded on the site.')
    expect(toOrganizers()[0].text).not.toContain('now marked refunded')
  })

  it('over the whole charge marks every entry on it', async () => {
    const { regs, intent } = await familyEntries()
    await send('charge.dispute.closed', { id: 'dp_9', payment_intent: intent, amount: 6000, status: 'lost' })
    for (const reg of regs) expect((await entryStatus(reg)).payment_status).toBe('refunded')
  })
})

describe('a refund the site could not record the first time', () => {
  it('is recorded when Stripe sends the event again', async () => {
    const { reg, intent } = await cardEntry('Player Ten')
    const charge = { id: 'ch_10', payment_intent: intent, amount: 3000, amount_refunded: 3000, refunded: true }
    await env.DB.prepare("CREATE TRIGGER refuse_entry_write BEFORE UPDATE ON registrations BEGIN SELECT RAISE(ABORT, 'database busy'); END").run()
    try {
      await expect(send('charge.refunded', charge, 'evt_refund_10')).rejects.toThrow()
    } finally {
      await env.DB.prepare('DROP TRIGGER refuse_entry_write').run()
    }
    expect((await send('charge.refunded', charge, 'evt_refund_10')).status).toBe(200)
    expect((await entryStatus(reg)).payment_status).toBe('refunded')
    expect(toOrganizers()).toHaveLength(1)
    expect(toOrganizers()[0].text).toContain('The entry is now marked refunded on the site.')
  })
})

/** A refund event, as Stripe sends one for each refund. */
const refund = (type: string, id: string, intent: string, amount: number, status = 'succeeded') =>
  send(type, { id, payment_intent: intent, charge: `ch_${intent}`, amount, status, created: 1_790_000_000 })

async function moneyPage() {
  const admin = await seedAdmin()
  const res = await invoke(moneyGet, { as: admin, aal: 'aal2', path: '/api/admin/money?month=all' })
  const csv = await invoke(moneyGet, { as: admin, aal: 'aal2', path: '/api/admin/money?month=all&format=csv' })
  return { body: (await res.response.json()) as MoneyResponse, csv: await csv.response.text() }
}

async function payment(id: string, type: string, amount: number, intent: string, status = 'completed') {
  await env.DB.prepare('INSERT INTO payments (id, amount, type, reference_id, status, stripe_payment_intent) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, amount, type, type === 'membership' ? 'adult' : type, status, intent).run()
}

describe('refunds on the Money page', () => {
  beforeEach(async () => {
    for (const table of ['stripe_refunds', 'registration_order_lines', 'registration_orders', 'payments']) await env.DB.prepare(`DELETE FROM ${table}`).run()
  })

  it('adds up part refunds of one payment, once each, however often and in whatever order they arrive', async () => {
    await payment('pay-gift', 'donation', 50, 'pi_gift')
    await refund('refund.updated', 're_1', 'pi_gift', 1000)
    await refund('refund.created', 're_1', 'pi_gift', 1000, 'pending')
    await refund('refund.created', 're_2', 'pi_gift', 550)
    await refund('refund.created', 're_2', 'pi_gift', 550)

    const { body, csv } = await moneyPage()
    expect(body.payments[0]).toMatchObject({ status: 'paid', refundedCents: 1550, note: 'Refunded in Stripe: $15.50.' })
    expect(body.totals).toMatchObject({ receivedCents: 5000, refundedCents: 1550, netCents: 3450 })
    expect(csv).toContain('50.00,15.50,34.50')
    expect((await env.DB.prepare("SELECT status FROM stripe_refunds WHERE id = 're_1'").first<{ status: string }>())!.status).toBe('succeeded')
  })

  it('shows a membership refunded in full as refunded, and takes back a refund that failed', async () => {
    await payment('pay-dues', 'membership', 30, 'pi_dues')
    await refund('refund.created', 're_3', 'pi_dues', 3000)
    expect((await moneyPage()).body.payments[0]).toMatchObject({ status: 'refunded', refundedCents: 3000 })

    await refund('refund.failed', 're_3', 'pi_dues', 3000, 'failed')
    await refund('refund.updated', 're_3', 'pi_dues', 3000)
    expect((await moneyPage()).body.payments[0]).toMatchObject({ status: 'paid', refundedCents: 0 })
  })

  it('keeps a refund that arrives before the payment is recorded', async () => {
    await refund('refund.created', 're_4', 'pi_late', 500)
    await payment('pay-late', 'donation', 5, 'pi_late')
    expect((await moneyPage()).body.totals).toMatchObject({ refundedCents: 500, netCents: 0 })
  })

  it('counts a marked entry once, not again for its Stripe refund', async () => {
    const { reg, intent } = await cardEntry('Player Eleven')
    await send('charge.refunded', { id: 'ch_11', payment_intent: intent, amount: 3000, amount_refunded: 3000, refunded: true })
    await refund('refund.created', 're_5', intent, 3000)
    expect((await entryStatus(reg)).payment_status).toBe('refunded')
    expect((await moneyPage()).body.totals).toMatchObject({ receivedCents: 3000, refundedCents: 3000, netCents: 0 })
  })

  it('puts a part refund of a shared payment on one record and says it is not known which', async () => {
    const { regs, intent } = await familyEntries()
    await refund('refund.created', 're_6', intent, 3000)
    const { body } = await moneyPage()
    expect(body.totals).toMatchObject({ receivedCents: 6000, refundedCents: 3000, netCents: 3000 })
    expect(body.payments.every((p) => p.note?.includes('covered 2 records'))).toBe(true)
    for (const reg of regs) expect((await entryStatus(reg)).payment_status).toBe('paid')
  })

  it('takes nothing from the totals for a payment they do not count', async () => {
    await payment('pay-held', 'membership', 35, 'pi_held', 'pending')
    await refund('refund.created', 're_7', 'pi_held', 3500)
    const { body, csv } = await moneyPage()
    expect(body.totals).toMatchObject({ receivedCents: 0, refundedCents: 0, netCents: 0 })
    expect(csv).toContain('Refunded in Stripe on this card payment: $35.')
  })
})
