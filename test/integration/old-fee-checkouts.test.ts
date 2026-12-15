// test/integration/old-fee-checkouts.test.ts
//
// A checkout paid at an amount that no longer matches its payment row: the
// row was repriced by a section change, or settled at nothing by a move to a
// free section, before the old checkout was closed; or the entry was already
// paid. Each is settled as it really happened and never silently
// (functions/utils/payments/settleTournament.ts). The entry's own row only
// ever settles at its own fee; a charge, or the part of one, that does not
// settle it is recorded as a charge of its own (reference_id
// "extra:<entry id>"), and the organizers are told what to refund:
// - the same amount settles as always;
// - more than the fee: the row is paid at its fee, and the rest is a charge
//   of its own;
// - less than the fee: the row is left unpaid at the full fee, and the whole
//   charge is a charge of its own;
// - an entry already settled, at nothing or by another payment: the whole
//   charge is a charge of its own;
// - a family checkout matches each row with its own line.
// A retried delivery changes and sends nothing. A row that moves while it is
// being settled, or lines that cannot be read, answer Stripe with an error so
// it delivers again, with nothing written.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  emailOutbox, flushWaitUntil, invoke, resetHarness, signStripePayload, stripeBehavior, stripeLineItemReads, stripeSessions,
} from './harness'
import { seedAdmin, seedMember, seedTournament, seedTournamentDirector } from './factories'
import { FAMILY_LINES_MISMATCH_LOG } from '../../functions/utils/payments/settleTournament'

import { onRequestPost as registrationsPost } from '../../functions/api/registrations'
import { onRequestPost as batchPost } from '../../functions/api/registrations/batch'
import { onRequestPatch as registrationPatch } from '../../functions/api/registrations/[id]'
import { onRequestPost as payPost } from '../../functions/api/registrations/[id]/pay'
import { NOT_RECORDED_YET, onRequestPost as webhookPost } from '../../functions/api/stripe/webhook'

/** Each case's payment intents are its own, as Stripe's are unique: the database is shared by the cases in this file. */
let run = 0
const pi = (name: string) => `${name}_${run}`

beforeEach(() => {
  run++
  resetHarness()
})
afterEach(async () => {
  await flushWaitUntil()
  vi.restoreAllMocks()
})

const SECTIONS = [
  { name: 'Open', entryFee: 30 },
  { name: 'Reserve', entryFee: 20 },
  { name: 'Free', entryFee: 0 },
]

type Session = { id: string; metadata: Record<string, string> }

/** Stripe telling the site a checkout was paid, charging amountCents; the answer it got. */
async function deliver(session: Session, paymentIntent: string, amountCents: number, db?: D1Database) {
  const rawBody = JSON.stringify({
    type: 'checkout.session.completed',
    data: { object: { payment_status: 'paid', id: session.id, payment_intent: paymentIntent, amount_total: amountCents, metadata: session.metadata } },
  })
  return invoke(webhookPost, {
    method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) }, env: db ? { DB: db } : undefined,
  })
}

async function paid(session: Session, paymentIntent: string, amountCents: number) {
  const res = await deliver(session, paymentIntent, amountCents)
  expect(res.status).toBe(200)
}

/** A player enters a section alone; the checkout they were sent to. */
async function enter(section: string, fullName = 'Player One') {
  const tournamentId = await seedTournament({ name: 'Sample Fall Open', sections: SECTIONS })
  const player = await seedMember({ fullName })
  const res = await invoke(registrationsPost, { method: 'POST', as: player, body: { tournamentId, section } })
  expect(res.status).toBe(201)
  const { registration } = await res.json<{ registration: { id: string } }>()
  return { tournamentId, player, entry: registration.id, session: stripeSessions.at(-1)! }
}

const move = async (as: string, id: string, section: string) => {
  const res = await invoke(registrationPatch, { method: 'PATCH', as, params: { id }, body: { section } })
  expect(res.status).toBe(200)
  await flushWaitUntil()
}

/** The entry's own payment row. */
const paymentOf = (entry: string) => env.DB.prepare(
  'SELECT amount, status, stripe_payment_intent FROM payments WHERE reference_id = ?',
).bind(entry).first<{ amount: number; status: string; stripe_payment_intent: string | null }>()

/** The charges of their own recorded for an entry. */
const extrasOf = async (entry: string) => (await env.DB.prepare(
  `SELECT id, member_id, amount, type, status, stripe_payment_intent, stripe_session_id FROM payments
    WHERE reference_id = ? ORDER BY id`,
).bind(`extra:${entry}`).all<Record<string, unknown>>()).results

const memberOf = async (entry: string) =>
  (await env.DB.prepare('SELECT member_id FROM registrations WHERE id = ?').bind(entry).first<{ member_id: string }>())!.member_id

/** The charge of its own a payment intent made against an entry's row. */
const extra = async (entry: string, intent: string, amount: number) => ({
  id: `pay-extra-${intent}-pay-${entry}`,
  member_id: await memberOf(entry),
  amount,
  type: 'tournament',
  status: 'completed',
  stripe_payment_intent: intent,
  stripe_session_id: null,
})

const entryStatus = async (entry: string) =>
  (await env.DB.prepare('SELECT payment_status FROM registrations WHERE id = ?').bind(entry).first<{ payment_status: string }>())?.payment_status

const notes = () => emailOutbox.filter((m) => m.to === env.CONTACT_EMAIL)
const toPlayer = (player: string) => emailOutbox.filter((m) => m.to === `${player}@test.lca`)

describe('a single entry\'s checkout', () => {
  it('paid at the fee on the row settles as always, with no note and no charge of its own', async () => {
    const { player, entry, session } = await enter('Open')

    await paid(session, pi('pi_example_same'), 3000)

    expect(await paymentOf(entry)).toEqual({ amount: 30, status: 'completed', stripe_payment_intent: pi('pi_example_same') })
    expect(await entryStatus(entry)).toBe('paid')
    expect(await extrasOf(entry)).toEqual([])
    expect(notes()).toEqual([])
    expect(toPlayer(player)).toHaveLength(1)
  })

  it('paid at more than the fee: the row is paid at its fee, the rest is a charge of its own, and the organizers are told', async () => {
    const admin = await seedAdmin()
    const { player, entry, session } = await enter('Open')
    await move(admin, entry, 'Reserve')
    expect(await paymentOf(entry)).toMatchObject({ amount: 20, status: 'pending' })

    await paid(session, pi('pi_example_more'), 3000)

    expect(await paymentOf(entry)).toEqual({ amount: 20, status: 'completed', stripe_payment_intent: pi('pi_example_more') })
    expect(await extrasOf(entry)).toEqual([await extra(entry, pi('pi_example_more'), 10)])
    expect(await entryStatus(entry)).toBe('paid')
    expect(toPlayer(player)).toHaveLength(1)
    expect(notes()).toHaveLength(1)
    const [note] = notes()
    expect(note.subject).toBe('Charged more than the fee: Player One (Sample Fall Open), $10 to refund')
    expect(note.text).toBe(
      'Player One (Sample Fall Open) was charged $30 by card, and the entry\'s fee is now $20. The entry is paid at $20. '
      + 'The other $10 is recorded as a charge of its own. Refund the $10 in the Stripe dashboard.',
    )
  })

  it('paid at less than the fee: the entry stays unpaid at the full fee, which Pay now asks for, and the charge is recorded on its own', async () => {
    const admin = await seedAdmin()
    const { player, entry, session } = await enter('Reserve')
    await move(admin, entry, 'Open')
    expect(await paymentOf(entry)).toMatchObject({ amount: 30, status: 'pending' })

    await paid(session, pi('pi_example_less'), 2000)

    expect(await paymentOf(entry)).toEqual({ amount: 30, status: 'pending', stripe_payment_intent: null })
    expect(await extrasOf(entry)).toEqual([await extra(entry, pi('pi_example_less'), 20)])
    expect(await entryStatus(entry)).toBe('pending')
    expect(toPlayer(player)).toEqual([])
    expect(notes()).toHaveLength(1)
    expect(notes()[0].subject).toBe('Charged less than the fee: Player One (Sample Fall Open), $20 to refund or apply')
    expect(notes()[0].text).toBe(
      'Player One (Sample Fall Open) was charged $20 by card, but the entry\'s fee is now $30, so the entry is still unpaid and Pay now asks for the full $30. '
      + 'The $20 is recorded as a charge of its own. Refund it in the Stripe dashboard, or apply it to the fee by hand.',
    )

    // Pay now asks for the full fee, and paying it settles the entry.
    const pay = await invoke(payPost, { method: 'POST', as: player, params: { id: entry } })
    expect(pay.status).toBe(200)
    const full = stripeSessions.at(-1)!
    expect(full.amountCents).toBe(3000)
    await paid(full, pi('pi_example_full'), 3000)
    expect(await paymentOf(entry)).toEqual({ amount: 30, status: 'completed', stripe_payment_intent: pi('pi_example_full') })
    expect(await entryStatus(entry)).toBe('paid')
    expect(notes()).toHaveLength(1)
  })

  it('paid after the entry was settled at nothing: the charge is recorded on its own and the organizers are told', async () => {
    const admin = await seedAdmin()
    const { entry, session } = await enter('Open')
    await move(admin, entry, 'Free')
    expect(await paymentOf(entry)).toEqual({ amount: 0, status: 'completed', stripe_payment_intent: null })

    await paid(session, pi('pi_example_free'), 3000)

    expect(await paymentOf(entry)).toEqual({ amount: 0, status: 'completed', stripe_payment_intent: null })
    expect(await extrasOf(entry)).toEqual([await extra(entry, pi('pi_example_free'), 30)])
    expect(await entryStatus(entry)).toBe('paid')
    expect(notes()).toHaveLength(1)
    expect(notes()[0].subject).toBe('Charged for an entry with nothing due: Player One (Sample Fall Open), $30 to refund')
  })

  it('a withdrawn entry is settled at its fee with the withdrawal note, and the rest is a charge of its own', async () => {
    const admin = await seedAdmin()
    const { entry, session } = await enter('Open')
    await move(admin, entry, 'Reserve')
    const res = await invoke(registrationPatch, { method: 'PATCH', as: admin, params: { id: entry }, body: { withdrawn: true } })
    expect(res.status).toBe(200)

    await paid(session, pi('pi_example_gone'), 3000)

    expect(await paymentOf(entry)).toEqual({ amount: 20, status: 'completed', stripe_payment_intent: pi('pi_example_gone') })
    expect(await extrasOf(entry)).toEqual([await extra(entry, pi('pi_example_gone'), 10)])
    expect(notes().map((m) => m.subject)).toEqual([
      'Paid after withdrawal: Player One (Sample Fall Open), $20',
      'Charged more than the fee: Player One (Sample Fall Open), $10 to refund',
    ])
  })

  it('escapes the names in the note', async () => {
    const admin = await seedAdmin()
    const { entry, session } = await enter('Open', 'Player <Two> & Co')
    await move(admin, entry, 'Reserve')

    await paid(session, pi('pi_example_escape'), 3000)

    expect(notes()[0].html).toContain('Player &lt;Two&gt; &amp; Co')
    expect(notes()[0].html).not.toContain('<Two>')
  })

  it.each([
    ['more than the fee', 'Open', 'Reserve', 3000],
    ['less than the fee', 'Reserve', 'Open', 2000],
    ['an entry settled at nothing', 'Open', 'Free', 3000],
  ])('a retried delivery for %s changes and sends nothing', async (_label, from, to, amountCents) => {
    const admin = await seedAdmin()
    const { entry, session } = await enter(from)
    await move(admin, entry, to)

    await paid(session, pi('pi_example_retry'), amountCents)
    const row = await paymentOf(entry)
    const extras = await extrasOf(entry)
    const sent = emailOutbox.length

    await paid(session, pi('pi_example_retry'), amountCents)
    await paid(session, pi('pi_example_retry'), amountCents)

    expect(await paymentOf(entry)).toEqual(row)
    expect(await extrasOf(entry)).toEqual(extras)
    expect(extras).toHaveLength(1)
    expect(emailOutbox.length).toBe(sent)
    expect(notes()).toHaveLength(1)
  })

  it('a second charge for an entry already paid is recorded on its own and noted once', async () => {
    const { entry, session } = await enter('Open')
    await paid(session, pi('pi_example_first'), 3000)
    const sent = emailOutbox.length

    await paid(session, pi('pi_example_second'), 3000)
    await paid(session, pi('pi_example_second'), 3000)

    expect(await paymentOf(entry)).toEqual({ amount: 30, status: 'completed', stripe_payment_intent: pi('pi_example_first') })
    expect(await extrasOf(entry)).toEqual([await extra(entry, pi('pi_example_second'), 30)])
    expect(emailOutbox.slice(sent).map((m) => m.subject)).toEqual([
      'Charged again for a paid entry: Player One (Sample Fall Open), $30 to refund',
    ])
  })

  it('a charge already recorded is never settled again, even once the row has been repriced to match it', async () => {
    const admin = await seedAdmin()
    const { player, entry, session } = await enter('Reserve')
    await move(admin, entry, 'Open')
    await paid(session, pi('pi_example_once'), 2000)
    expect(await extrasOf(entry)).toEqual([await extra(entry, pi('pi_example_once'), 20)])
    // The fee is moved back to what was charged.
    await move(admin, entry, 'Reserve')
    expect(await paymentOf(entry)).toEqual({ amount: 20, status: 'pending', stripe_payment_intent: null })
    const sent = emailOutbox.length

    await paid(session, pi('pi_example_once'), 2000)

    expect(await paymentOf(entry)).toEqual({ amount: 20, status: 'pending', stripe_payment_intent: null })
    expect(await entryStatus(entry)).toBe('pending')
    expect(await extrasOf(entry)).toEqual([await extra(entry, pi('pi_example_once'), 20)])
    expect(emailOutbox.length).toBe(sent)
    expect(toPlayer(player)).toEqual([])
  })

  it('paid after a director recorded cash for the entry: the charge is recorded on its own, the organizers are told, and no second confirmation goes', async () => {
    const { tournamentId, player, entry, session } = await enter('Open')
    const td = await seedMember()
    await seedTournamentDirector(tournamentId, td)
    const cash = await invoke(registrationPatch, { method: 'PATCH', as: td, params: { id: entry }, body: { paymentStatus: 'paid' } })
    expect(cash.status).toBe(200)
    await flushWaitUntil()
    expect(await paymentOf(entry)).toEqual({ amount: 30, status: 'pending', stripe_payment_intent: null })
    const confirmations = toPlayer(player).length

    await paid(session, pi('pi_example_door'), 3000)

    expect(await paymentOf(entry)).toEqual({ amount: 30, status: 'pending', stripe_payment_intent: null })
    expect(await entryStatus(entry)).toBe('paid')
    expect(await extrasOf(entry)).toEqual([await extra(entry, pi('pi_example_door'), 30)])
    expect(toPlayer(player).length).toBe(confirmations)
    expect(notes().map((m) => m.subject)).toEqual(['Charged for an entry already marked paid: Player One (Sample Fall Open), $30 to refund'])

    const sent = emailOutbox.length
    await paid(session, pi('pi_example_door'), 3000)
    expect(emailOutbox.length).toBe(sent)
  })

  it('a row that moves while it is being settled answers Stripe with an error, writes nothing, and the next delivery settles it as it is then', async () => {
    const admin = await seedAdmin()
    const { entry, session } = await enter('Open')
    await move(admin, entry, 'Reserve')
    // A section change lands between the webhook's read and its write.
    let moveOnce = true
    const racing = new Proxy(env.DB, {
      get(target, key, receiver) {
        if (key === 'batch') {
          return async (statements: D1PreparedStatement[]) => {
            if (moveOnce) {
              moveOnce = false
              await target.prepare('UPDATE payments SET amount = 25 WHERE reference_id = ?').bind(entry).run()
            }
            return target.batch(statements)
          }
        }
        const value = Reflect.get(target, key, receiver)
        return typeof value === 'function' ? value.bind(target) : value
      },
    })

    const res = await deliver(session, pi('pi_example_race'), 3000, racing)

    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: NOT_RECORDED_YET })
    expect(await paymentOf(entry)).toEqual({ amount: 25, status: 'pending', stripe_payment_intent: null })
    expect(await extrasOf(entry)).toEqual([])
    expect(await entryStatus(entry)).toBe('pending')
    expect(notes()).toEqual([])

    await paid(session, pi('pi_example_race'), 3000)
    expect(await paymentOf(entry)).toEqual({ amount: 25, status: 'completed', stripe_payment_intent: pi('pi_example_race') })
    expect(await extrasOf(entry)).toEqual([await extra(entry, pi('pi_example_race'), 5)])
    expect(notes()).toHaveLength(1)
  })
})

describe('a family checkout', () => {
  /** A parent enters two children in one family checkout, at $30 each. */
  async function family() {
    const tournamentId = await seedTournament({ name: 'Sample Fall Open', sections: SECTIONS })
    const parent = await seedMember({ fullName: 'Parent One' })
    const kids = [await seedMember({ fullName: 'Player One' }), await seedMember({ fullName: 'Player Two' })]
    for (const kid of kids) await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(parent, kid).run()
    const res = await invoke(batchPost, {
      method: 'POST', as: parent,
      body: { tournamentId, entries: kids.map((memberId) => ({ memberId, section: 'Open' })) },
    })
    expect(res.status).toBe(201)
    const { registrations } = await res.json<{ registrations: Array<{ id: string; memberId: string }> }>()
    const session = stripeSessions.at(-1)!
    expect(session.lineItems.map((l) => l.amountCents)).toEqual([3000, 3000])
    return { parent, entries: kids.map((k) => registrations.find((r) => r.memberId === k)!.id), session }
  }

  /** Past the hold a family checkout puts on a fee, as a director's move after three days finds it. */
  const pastTheHold = (sessionId: string) =>
    env.DB.prepare(`UPDATE payments SET created_at = datetime('now', '-4 days') WHERE stripe_session_id = ?`).bind(sessionId).run()

  it('paid at what its entries are due settles them as always, without reading its lines', async () => {
    const { entries, session } = await family()

    await paid(session, pi('pi_example_family'), 6000)

    for (const entry of entries) {
      expect(await paymentOf(entry)).toEqual({ amount: 30, status: 'completed', stripe_payment_intent: pi('pi_example_family') })
      expect(await entryStatus(entry)).toBe('paid')
      expect(await extrasOf(entry)).toEqual([])
    }
    expect(stripeLineItemReads).toEqual([])
    expect(notes()).toEqual([])
  })

  it('a child repriced after the hold is matched with its own line: paid at its fee, the rest recorded on its own and noted', async () => {
    const admin = await seedAdmin()
    const { entries, session } = await family()
    await pastTheHold(session.id)
    await move(admin, entries[0], 'Reserve')
    expect(await paymentOf(entries[0])).toMatchObject({ amount: 20, status: 'pending' })

    await paid(session, pi('pi_example_family'), 6000)

    expect(stripeLineItemReads).toEqual([session.id])
    expect(await paymentOf(entries[0])).toEqual({ amount: 20, status: 'completed', stripe_payment_intent: pi('pi_example_family') })
    expect(await paymentOf(entries[1])).toEqual({ amount: 30, status: 'completed', stripe_payment_intent: pi('pi_example_family') })
    expect(await extrasOf(entries[0])).toEqual([await extra(entries[0], pi('pi_example_family'), 10)])
    expect(await extrasOf(entries[1])).toEqual([])
    expect(notes().map((m) => m.subject)).toEqual(['Charged more than the fee: Player One (Sample Fall Open), $10 to refund'])

    // A retry changes and sends nothing.
    const sent = emailOutbox.length
    await paid(session, pi('pi_example_family'), 6000)
    expect(emailOutbox.length).toBe(sent)
  })

  it('a child already paid on a checkout of its own: its line is recorded on its own and noted; the other is settled', async () => {
    const { parent, entries, session } = await family()
    const pay = await invoke(payPost, { method: 'POST', as: parent, params: { id: entries[0] } })
    expect(pay.status).toBe(200)
    await paid(stripeSessions.at(-1)!, pi('pi_example_single'), 3000)
    expect(await paymentOf(entries[0])).toMatchObject({ status: 'completed', stripe_payment_intent: pi('pi_example_single') })

    await paid(session, pi('pi_example_family'), 6000)

    expect(await paymentOf(entries[0])).toEqual({ amount: 30, status: 'completed', stripe_payment_intent: pi('pi_example_single') })
    expect(await paymentOf(entries[1])).toEqual({ amount: 30, status: 'completed', stripe_payment_intent: pi('pi_example_family') })
    expect(await extrasOf(entries[0])).toEqual([await extra(entries[0], pi('pi_example_family'), 30)])
    expect(notes().map((m) => m.subject)).toEqual(['Charged again for a paid entry: Player One (Sample Fall Open), $30 to refund'])

    const sent = emailOutbox.length
    await paid(session, pi('pi_example_family'), 6000)
    expect(emailOutbox.length).toBe(sent)
  })

  it('the other order: a Pay now checkout paid after the family checkout is recorded on its own and noted once', async () => {
    const { parent, entries, session } = await family()
    const pay = await invoke(payPost, { method: 'POST', as: parent, params: { id: entries[0] } })
    expect(pay.status).toBe(200)
    const single = stripeSessions.at(-1)!
    await paid(session, pi('pi_example_family'), 6000)
    const sent = emailOutbox.length

    await paid(single, pi('pi_example_single'), 3000)
    await paid(single, pi('pi_example_single'), 3000)

    expect(await paymentOf(entries[0])).toEqual({ amount: 30, status: 'completed', stripe_payment_intent: pi('pi_example_family') })
    expect(await extrasOf(entries[0])).toEqual([await extra(entries[0], pi('pi_example_single'), 30)])
    expect(emailOutbox.slice(sent).map((m) => m.subject)).toEqual([
      'Charged again for a paid entry: Player One (Sample Fall Open), $30 to refund',
    ])
  })

  it('when its lines cannot be read, Stripe is answered with an error and nothing is written; the next delivery settles it', async () => {
    const admin = await seedAdmin()
    const { entries, session } = await family()
    await pastTheHold(session.id)
    await move(admin, entries[0], 'Reserve')
    stripeBehavior.lineItemsReadable = false

    const res = await deliver(session, pi('pi_example_family'), 6000)

    expect(res.status).toBe(503)
    for (const entry of entries) {
      expect(await entryStatus(entry)).toBe('pending')
      expect(await extrasOf(entry)).toEqual([])
    }
    expect(notes()).toEqual([])

    stripeBehavior.lineItemsReadable = true
    await paid(session, pi('pi_example_family'), 6000)
    for (const entry of entries) expect(await entryStatus(entry)).toBe('paid')
    expect(await extrasOf(entries[0])).toEqual([await extra(entries[0], pi('pi_example_family'), 10)])
    expect(notes()).toHaveLength(1)
  })

  it('when its lines do not match its entries and nothing on it is unpaid, the whole charge is one charge of its own, told once', async () => {
    const { parent, entries, session } = await family()
    for (const [i, entry] of entries.entries()) {
      const pay = await invoke(payPost, { method: 'POST', as: parent, params: { id: entry } })
      expect(pay.status).toBe(200)
      await paid(stripeSessions.at(-1)!, pi(`pi_example_own_${i}`), 3000)
    }
    stripeSessions.find((s) => s.id === session.id)!.lineItems.push({ name: 'Sample line', amountCents: 0 })

    await paid(session, pi('pi_example_family'), 6000)

    expect(await extrasOf(entries[0])).toEqual([await extra(entries[0], pi('pi_example_family'), 60)])
    expect(await extrasOf(entries[1])).toEqual([])
    expect(notes().map((m) => m.subject)).toEqual(['Family checkout charged $60, entries due $0'])
    expect(notes()[0].text).toContain('every entry on it had already been settled')

    const sent = emailOutbox.length
    await paid(session, pi('pi_example_family'), 6000)
    expect(emailOutbox.length).toBe(sent)
  })

  it('when its lines do not match its entries one to one, the entries are settled and the organizers are told the totals once', async () => {
    const admin = await seedAdmin()
    const { entries, session } = await family()
    await pastTheHold(session.id)
    await move(admin, entries[0], 'Reserve')
    // A third line no entry stands for.
    stripeSessions.find((s) => s.id === session.id)!.lineItems.push({ name: 'Sample line', amountCents: 0 })

    await paid(session, pi('pi_example_family'), 6000)

    for (const entry of entries) expect(await entryStatus(entry)).toBe('paid')
    expect(notes().map((m) => m.subject)).toEqual(['Family checkout charged $60, entries due $50'])

    const sent = emailOutbox.length
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await paid(session, pi('pi_example_family'), 6000)
    expect(emailOutbox.length).toBe(sent)
    expect(warn.mock.calls.filter((c) => c[0] === FAMILY_LINES_MISMATCH_LOG)).toEqual([])
  })
})
