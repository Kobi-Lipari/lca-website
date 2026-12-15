// test/integration/checkout-and-section-change.test.ts
// Two payment rules, through the real endpoints:
//
// "Pay now" on an entry that is already on a checkout (a family checkout)
// leaves the payment row tied to that checkout, so finishing either the
// family checkout or the single one confirms the entry. A row with no
// checkout on record (a waitlist offer) gets the one "Pay now" opens.
//
// Moving an unpaid entry to another section reprices it as an entry into the
// new section made when the entry was made, so the early price and the late
// fee it was entered under stay, a section's own tier prices included. A
// move into a free section leaves nothing due. A walk-in, charged the bare
// fee at the door, owes the new section's bare fee.
import { beforeEach, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { emailOutbox, invoke, resetHarness, signStripePayload, stripeSessions } from './harness'
import { seedAdmin, seedMember, seedRegistration, seedTournament } from './factories'

import { onRequestPost as childrenPost } from '../../functions/api/me/children'
import { onRequestPost as registrationsPost } from '../../functions/api/registrations'
import { onRequestPost as batchPost } from '../../functions/api/registrations/batch'
import { onRequestPatch as registrationPatch } from '../../functions/api/registrations/[id]'
import { onRequestPost as payPost } from '../../functions/api/registrations/[id]/pay'
import { onRequestPost as waitlistPost } from '../../functions/api/admin/tournaments/[id]/waitlist'
import { onRequestPost as walkInPost } from '../../functions/api/admin/tournaments/[id]/walk-ins'
import { onRequestPost as webhookPost } from '../../functions/api/stripe/webhook'

beforeEach(resetHarness)

async function addChild(parent: string, fullName: string): Promise<string> {
  const res = await invoke(childrenPost, { method: 'POST', as: parent, body: { fullName } })
  expect(res.status).toBe(201)
  const { children } = await res.json<{ children: Array<{ id: string; full_name: string }> }>()
  return children.find((c) => c.full_name === fullName)!.id
}

/** Stripe telling the site a checkout was paid. */
/** One checkout is paid by one payment intent of its own, as Stripe's are: a charge already recorded is not settled again. */
async function completeCheckout(sessionId: string, metadata: Record<string, string>, paymentIntent = `pi_example_${sessionId}`) {
  const rawBody = JSON.stringify({
    type: 'checkout.session.completed',
    data: { object: { payment_status: 'paid', id: sessionId, payment_intent: paymentIntent, metadata } },
  })
  const res = await invoke(webhookPost, {
    method: 'POST', rawBody,
    headers: { 'stripe-signature': await signStripePayload(rawBody) },
  })
  expect(res.status).toBe(200)
}

async function entryOf(memberId: string): Promise<string> {
  const row = await env.DB.prepare('SELECT id FROM registrations WHERE member_id = ?')
    .bind(memberId).first<{ id: string }>()
  return row!.id
}

async function statuses(tournamentId: string): Promise<Record<string, string>> {
  const { results } = await env.DB.prepare(
    'SELECT member_id, payment_status FROM registrations WHERE tournament_id = ?',
  ).bind(tournamentId).all<{ member_id: string; payment_status: string }>()
  return Object.fromEntries(results.map((r) => [r.member_id, r.payment_status]))
}

const paymentRow = (registrationId: string) => env.DB.prepare(
  'SELECT amount, status, stripe_session_id, stripe_payment_intent FROM payments WHERE reference_id = ?',
).bind(registrationId).first<{ amount: number; status: string; stripe_session_id: string | null; stripe_payment_intent: string | null }>()

/** A parent enters two children in one family checkout, at $20 each. */
async function familyCheckout() {
  const parent = await seedMember()
  const one = await addChild(parent, 'Player One')
  const two = await addChild(parent, 'Player Two')
  const tournamentId = await seedTournament({ sections: [{ name: 'Open', entryFee: 20 }] })
  const res = await invoke(batchPost, {
    method: 'POST', as: parent,
    body: { tournamentId, entries: [{ memberId: one, section: 'Open' }, { memberId: two, section: 'Open' }] },
  })
  expect(res.status).toBe(201)
  const family = stripeSessions.at(-1)!
  expect(family.metadata.type).toBe('tournament_batch')
  expect(family.lineItems.map((l) => l.amountCents)).toEqual([2000, 2000])
  return { parent, one, two, tournamentId, family }
}

describe('"Pay now" on an entry from a family checkout', () => {
  it('finishing the family checkout still confirms an entry that "Pay now" was started on', async () => {
    const { parent, one, two, tournamentId, family } = await familyCheckout()

    // The parent leaves the family checkout, presses "Pay now" on one
    // child's entry, leaves that checkout too...
    const entry = await entryOf(one)
    const pay = await invoke(payPost, { method: 'POST', as: parent, params: { id: entry } })
    expect(pay.status).toBe(200)
    expect(stripeSessions.at(-1)!.id).not.toBe(family.id)
    // The row stays tied to the family checkout.
    expect((await paymentRow(entry))?.stripe_session_id).toBe(family.id)

    // ...and then pays the family checkout, which charges for both children.
    await completeCheckout(family.id, family.metadata, 'pi_family')

    expect(await statuses(tournamentId)).toEqual({ [one]: 'paid', [two]: 'paid' })
    expect(await paymentRow(entry)).toMatchObject({ status: 'completed', stripe_payment_intent: 'pi_family' })
  })

  it('the "Pay now" checkout confirms its own entry alone, and the family checkout still confirms the other', async () => {
    const { parent, one, two, tournamentId, family } = await familyCheckout()

    const entry = await entryOf(one)
    const pay = await invoke(payPost, { method: 'POST', as: parent, params: { id: entry } })
    expect(pay.status).toBe(200)
    const single = stripeSessions.at(-1)!
    expect(single.amountCents).toBe(2000)
    expect(single.metadata).toMatchObject({ type: 'tournament', registration_id: entry })

    await completeCheckout(single.id, single.metadata, 'pi_single')
    expect(await statuses(tournamentId)).toEqual({ [one]: 'paid', [two]: 'pending' })
    expect(await paymentRow(entry)).toMatchObject({ status: 'completed', stripe_payment_intent: 'pi_single' })

    // The family checkout, paid afterwards, settles the entry still unpaid
    // and leaves the one already paid as it was.
    await completeCheckout(family.id, family.metadata, 'pi_family_later')
    expect(await statuses(tournamentId)).toEqual({ [one]: 'paid', [two]: 'paid' })
    expect(await paymentRow(entry)).toMatchObject({ status: 'completed', stripe_payment_intent: 'pi_single' })
    expect(await paymentRow(await entryOf(two))).toMatchObject({ status: 'completed', stripe_payment_intent: 'pi_family_later' })
  })

  it('refuses "Pay now" to someone who is neither the player, their parent nor a manager', async () => {
    const { one, family } = await familyCheckout()
    const stranger = await seedMember()
    const entry = await entryOf(one)
    const checkouts = stripeSessions.length

    const res = await invoke(payPost, { method: 'POST', as: stranger, params: { id: entry } })
    expect(res.status).toBe(403)
    expect(stripeSessions.length).toBe(checkouts)
    expect((await paymentRow(entry))?.stripe_session_id).toBe(family.id)
  })
})

describe('"Pay now" on an entry with no checkout on record', () => {
  it('records the checkout on an offered waitlist spot, and confirms the entry when it is paid', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ maxPlayers: 1, sections: [{ name: 'Open', entryFee: 20 }] })
    await seedRegistration({ tournamentId, memberId: await seedMember() })
    const waiting = await seedMember()
    const joined = await invoke(registrationsPost, {
      method: 'POST', as: waiting, body: { tournamentId, section: 'Open', waitlist: true },
    })
    expect(joined.status).toBe(201)
    const entry = await entryOf(waiting)
    const offered = await invoke(waitlistPost, {
      method: 'POST', as: admin, params: { id: tournamentId }, body: { registrationId: entry },
    })
    expect(offered.status).toBe(200)

    // The offer makes a pending payment no checkout has been opened for.
    expect(await paymentRow(entry)).toEqual({ amount: 20, status: 'pending', stripe_session_id: null, stripe_payment_intent: null })

    const pay = await invoke(payPost, { method: 'POST', as: waiting, params: { id: entry } })
    expect(pay.status).toBe(200)
    const session = stripeSessions.at(-1)!
    expect(session.amountCents).toBe(2000)
    expect((await paymentRow(entry))?.stripe_session_id).toBe(session.id)

    await completeCheckout(session.id, session.metadata, 'pi_card')
    expect(await paymentRow(entry)).toEqual({
      amount: 20, status: 'completed', stripe_session_id: session.id, stripe_payment_intent: 'pi_card',
    })
    expect(await statuses(tournamentId)).toMatchObject({ [waiting]: 'paid' })
  })
})

describe('moving an unpaid entry to another section', () => {
  const register = async (as: string, tournamentId: string, section: string) => {
    const res = await invoke(registrationsPost, { method: 'POST', as, body: { tournamentId, section } })
    expect(res.status).toBe(201)
    return res.json<{ registration: { id: string }; payment: { amount: number } }>()
  }
  const move = (as: string, id: string, section: string) =>
    invoke(registrationPatch, { method: 'PATCH', as, params: { id }, body: { section } })
  /** Sets when the entry was made and when its payment was priced, both as SQLite stores them (UTC, no zone). */
  const backdate = async (id: string, utc: string) => {
    await env.DB.prepare('UPDATE registrations SET registered_at = ? WHERE id = ?').bind(utc, id).run()
    await env.DB.prepare('UPDATE payments SET created_at = ? WHERE reference_id = ?').bind(utc, id).run()
  }

  it('keeps the tier of the waitlist offer, not of the day the player joined the waitlist', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({
      maxPlayers: 1, sections: [{ name: 'Open', entryFee: 30 }, { name: 'Reserve', entryFee: 20 }],
    })
    await env.DB.prepare(
      `UPDATE tournaments SET early_deadline = '2099-01-01', early_discount = 5, late_after = '2099-06-01T00:00', late_fee = 10 WHERE id = ?`,
    ).bind(tournamentId).run()
    await seedRegistration({ tournamentId, memberId: await seedMember() })
    const waiting = await seedMember()
    const joined = await invoke(registrationsPost, {
      method: 'POST', as: waiting, body: { tournamentId, section: 'Reserve', waitlist: true },
    })
    expect(joined.status).toBe(201)
    const entry = await entryOf(waiting)
    // Joined on Sun, Dec 1, 2019, inside the early window, which ended Wed, Jan 1, 2020.
    await env.DB.prepare(`UPDATE registrations SET registered_at = '2019-12-01 12:00:00' WHERE id = ?`).bind(entry).run()

    // The spot is offered after the late date, so the offer is priced late: 20 plus 10.
    await env.DB.prepare(`UPDATE tournaments SET early_deadline = '2020-01-01', late_after = '2020-06-01T00:00' WHERE id = ?`)
      .bind(tournamentId).run()
    const offered = await invoke(waitlistPost, {
      method: 'POST', as: admin, params: { id: tournamentId }, body: { registrationId: entry },
    })
    expect(offered.status).toBe(200)
    expect(await paymentRow(entry)).toMatchObject({ amount: 30, status: 'pending' })

    expect((await move(admin, entry, 'Open')).status).toBe(200)

    // Open's late price, 30 plus 10, not its early price from the day the player joined.
    expect((await paymentRow(entry))?.amount).toBe(40)
  })

  it('keeps the early discount for an entry made in the early window, after that window has closed', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ sections: [{ name: 'Open', entryFee: 30 }, { name: 'Reserve', entryFee: 20 }] })
    await env.DB.prepare(`UPDATE tournaments SET early_deadline = '2099-01-01', early_discount = 5 WHERE id = ?`)
      .bind(tournamentId).run()
    const player = await seedMember()
    const { registration, payment } = await register(player, tournamentId, 'Reserve')
    expect(payment.amount).toBe(15)

    // The early window has since closed: it ended Mon, Jun 1, 2020, and the
    // entry was made and priced on Fri, May 1, 2020 at 3:00 PM UTC.
    await env.DB.prepare(`UPDATE tournaments SET early_deadline = '2020-06-01' WHERE id = ?`).bind(tournamentId).run()
    await backdate(registration.id, '2020-05-01 15:00:00')

    expect((await move(admin, registration.id, 'Open')).status).toBe(200)

    // Entering Open at that moment would have cost 30 less the 5 discount.
    expect((await paymentRow(registration.id))?.amount).toBe(25)
    const pay = await invoke(payPost, { method: 'POST', as: player, params: { id: registration.id } })
    expect(pay.status).toBe(200)
    expect(stripeSessions.at(-1)?.amountCents).toBe(2500)
  })

  it('takes the new section\'s own early price', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ sections: [{ name: 'Open', entryFee: 30 }, { name: 'Reserve', entryFee: 20 }] })
    await env.DB.prepare(`UPDATE tournaments SET early_deadline = '2099-01-01', early_discount = 5 WHERE id = ?`)
      .bind(tournamentId).run()
    // Open sets its own early price, $22, in place of the tournament's $5 off.
    await env.DB.prepare(`UPDATE tournament_sections SET fee_early = 22 WHERE tournament_id = ? AND name = 'Open'`)
      .bind(tournamentId).run()
    const player = await seedMember()
    const { registration, payment } = await register(player, tournamentId, 'Reserve')
    expect(payment.amount).toBe(15)

    expect((await move(admin, registration.id, 'Open')).status).toBe(200)

    // Open's early price, not 15 moved up by the $10 between the regular fees.
    expect((await paymentRow(registration.id))?.amount).toBe(22)
  })

  it('reads the time the entry was priced as UTC against a late date set in Central time', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ sections: [{ name: 'Open', entryFee: 25 }, { name: 'Reserve', entryFee: 20 }] })
    // Late entry starts Sun, Mar 1, 2026 at 6:00 PM Central, which is midnight UTC.
    await env.DB.prepare(`UPDATE tournaments SET late_after = '2026-03-01T18:00', late_fee = 10 WHERE id = ?`)
      .bind(tournamentId).run()
    const player = await seedMember()
    const { registration } = await register(player, tournamentId, 'Open')
    // Made and priced at 11:30 PM UTC, which is 5:30 PM Central: before the late date.
    await backdate(registration.id, '2026-03-01 23:30:00')

    expect((await move(admin, registration.id, 'Reserve')).status).toBe(200)

    expect((await paymentRow(registration.id))?.amount).toBe(20)
  })

  it('keeps the late fee', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ sections: [{ name: 'Open', entryFee: 25 }, { name: 'Reserve', entryFee: 20 }] })
    await env.DB.prepare(`UPDATE tournaments SET late_after = '2020-01-01T00:00', late_fee = 10 WHERE id = ?`)
      .bind(tournamentId).run()
    const player = await seedMember()
    const { registration, payment } = await register(player, tournamentId, 'Open')
    expect(payment.amount).toBe(35)

    expect((await move(admin, registration.id, 'Reserve')).status).toBe(200)

    // Entering Reserve late would have cost 20 plus the 10 late fee.
    expect((await paymentRow(registration.id))?.amount).toBe(30)
  })

  it('charges an unpaid walk-in the new section\'s bare fee, with no late fee', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ sections: [{ name: 'Open', entryFee: 25 }, { name: 'Reserve', entryFee: 20 }] })
    await env.DB.prepare(`UPDATE tournaments SET late_after = '2020-01-01T00:00', late_fee = 10 WHERE id = ?`)
      .bind(tournamentId).run()
    const res = await invoke(walkInPost, {
      method: 'POST', as: admin, params: { id: tournamentId },
      body: { fullName: 'Player One', section: 'Reserve', markPaid: false },
    })
    expect(res.status).toBe(201)
    const { registration } = await res.json<{ registration: { id: string } }>()
    // The door charges the bare fee, after the late date too.
    expect(await paymentRow(registration.id)).toMatchObject({ amount: 20, status: 'pending' })

    expect((await move(admin, registration.id, 'Open')).status).toBe(200)

    expect((await paymentRow(registration.id))?.amount).toBe(25)
  })

  it('leaves nothing due when a late entry moves into a free section', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ sections: [{ name: 'Open', entryFee: 25 }, { name: 'Free', entryFee: 0 }] })
    await env.DB.prepare(`UPDATE tournaments SET late_after = '2020-01-01T00:00', late_fee = 10 WHERE id = ?`)
      .bind(tournamentId).run()
    const player = await seedMember()
    const { registration, payment } = await register(player, tournamentId, 'Open')
    expect(payment.amount).toBe(35)

    const mailBefore = emailOutbox.length
    const moved = await move(admin, registration.id, 'Free')
    expect(moved.status).toBe(200)

    // A free section costs nothing whenever it is entered, so the late fee
    // priced into the Open entry does not follow the player there. With
    // nothing due, the entry is settled as a free entry is: the payment
    // completed, the entry paid, and the confirmation sent.
    expect(await paymentRow(registration.id)).toMatchObject({ amount: 0, status: 'completed' })
    expect(await statuses(tournamentId)).toEqual({ [player]: 'paid' })
    expect(await moved.json()).toMatchObject({ registration: { payment_status: 'paid' }, feeNote: null })
    const confirmations = emailOutbox.slice(mailBefore).filter((m) => m.to.includes(player))
    expect(confirmations).toHaveLength(1)
    const checkouts = stripeSessions.length
    const pay = await invoke(payPost, { method: 'POST', as: player, params: { id: registration.id } })
    expect(pay.status).toBe(400)
    expect(stripeSessions.length).toBe(checkouts)

    // Someone entering the free section directly, also after the late date, pays the same: nothing.
    const direct = await invoke(registrationsPost, { method: 'POST', as: await seedMember(), body: { tournamentId, section: 'Free' } })
    expect(direct.status).toBe(201)
    expect(await direct.json()).toMatchObject({ payment: { amount: 0, status: 'completed' } })
  })
})
