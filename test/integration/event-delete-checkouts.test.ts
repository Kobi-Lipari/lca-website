// test/integration/event-delete-checkouts.test.ts
//
// An LCA admin deleting a whole event closes the open Stripe checkouts of its
// entries, so no old page can take a payment for an entry that is gone: each
// single entry's checkout (Pay now's, once it has replaced the first), and a
// family checkout, which is made for the entries of one event. A paid
// checkout is left alone. The close runs after the deletes and never fails
// the delete. A checkout an entry of another event still needs is kept,
// though the site never makes one. A payment that lands all the same is
// recorded, and the organizers are told ("Paid for a removed entry").
//
// A known limit: a Pay now checkout pressed on a family entry is not
// recorded on any payment row (the row keeps its family checkout), so the
// delete cannot close it. A payment on it is still recorded, with the same
// note to the organizers.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  emailOutbox, flushWaitUntil, invoke, resetHarness, signStripePayload, stripeBehavior, stripeExpireCalls, stripeSessions,
} from './harness'
import { seedAdmin, seedMember, seedTournament } from './factories'
import { CHECKOUT_EXPIRE_FAILED_LOG } from '../../functions/utils/stripe'
import { CHECKOUT_CLOSE_SKIPPED_LOG, UNNEEDED_CHECKOUTS_SQL } from '../../functions/utils/payments/staleCheckouts'

import { onRequestPost as registrationsPost } from '../../functions/api/registrations'
import { onRequestPost as batchPost } from '../../functions/api/registrations/batch'
import { onRequestPost as payPost } from '../../functions/api/registrations/[id]/pay'
import { onRequestDelete as deleteTournament } from '../../functions/api/admin/tournaments/[id]'
import { onRequestPost as webhookPost } from '../../functions/api/stripe/webhook'

// CREATION_ROLES_ON, read through a getter on the mocked module, as test/integration/tournament-delete-edges.test.ts reads it.
const flags = vi.hoisted(() => ({ rolesOn: false }))
vi.mock('../../functions/utils/events/creation', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/events/creation')>()
  return {
    ...real,
    get CREATION_ROLES_ON() {
      return flags.rolesOn
    },
  }
})

beforeEach(resetHarness)
afterEach(() => {
  flags.rolesOn = false
  vi.restoreAllMocks()
})

const SECTIONS = [{ name: 'Open', entryFee: 30 }]

type Session = { id: string; metadata: Record<string, string> }

/** Stripe telling the site a checkout was paid, with a payment intent of its own. */
async function paid(session: Session, amountCents = 3000) {
  const rawBody = JSON.stringify({
    type: 'checkout.session.completed',
    data: { object: { payment_status: 'paid', id: session.id, payment_intent: `pi_example_${session.id}`, amount_total: amountCents, metadata: session.metadata } },
  })
  const res = await invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) } })
  expect(res.status).toBe(200)
}

/** A player enters the event alone; the checkout they were sent to. */
async function single(tournamentId: string) {
  const player = await seedMember()
  const res = await invoke(registrationsPost, { method: 'POST', as: player, body: { tournamentId, section: 'Open' } })
  expect(res.status).toBe(201)
  const { registration } = await res.json<{ registration: { id: string } }>()
  return { player, entry: registration.id, session: stripeSessions.at(-1)! }
}

/** A parent enters two children in one family checkout. */
async function family(tournamentId: string) {
  const parent = await seedMember()
  const kids = [await seedMember(), await seedMember()]
  for (const kid of kids) await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(parent, kid).run()
  const res = await invoke(batchPost, {
    method: 'POST', as: parent, body: { tournamentId, entries: kids.map((memberId) => ({ memberId, section: 'Open' })) },
  })
  expect(res.status).toBe(201)
  return stripeSessions.at(-1)!
}

/** The delete, then everything it left to run after the response. */
async function remove(as: string, tournamentId: string, db?: D1Database) {
  const res = await invoke(deleteTournament, { method: 'DELETE', as, params: { id: tournamentId }, env: db ? { DB: db } : undefined })
  await flushWaitUntil()
  return res
}

const eventGone = async (id: string) =>
  (await env.DB.prepare('SELECT 1 FROM tournaments WHERE id = ?').bind(id).first()) === null

describe('deleting an event closes its entries\' open checkouts', () => {
  it('a single entry\'s, Pay now\'s and a family\'s, and leaves a paid one and another event\'s alone', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ sections: SECTIONS })
    const other = await seedTournament({ sections: SECTIONS })
    const plain = await single(tournamentId)
    const pressed = await single(tournamentId)
    const pay = await invoke(payPost, { method: 'POST', as: pressed.player, params: { id: pressed.entry } })
    expect(pay.status).toBe(200)
    const payNow = stripeSessions.at(-1)!
    const familyCheckout = await family(tournamentId)
    const settled = await single(tournamentId)
    await paid(settled.session)
    const elsewhere = await single(other)
    await flushWaitUntil()
    stripeExpireCalls.length = 0

    const res = await remove(admin, tournamentId)

    expect(res.status).toBe(200)
    expect(await eventGone(tournamentId)).toBe(true)
    expect([...stripeExpireCalls].sort()).toEqual([plain.session.id, payNow.id, familyCheckout.id].sort())
    expect(stripeExpireCalls).not.toContain(settled.session.id)
    expect(stripeExpireCalls).not.toContain(elsewhere.session.id)
    // The paid row stays as it was.
    expect(await env.DB.prepare('SELECT status, amount FROM payments WHERE reference_id = ?').bind(settled.entry).first())
      .toEqual({ status: 'completed', amount: 30 })
  })

  it('closes nothing for an event with no open checkout, or for someone who may not delete it', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ sections: SECTIONS })
    await single(tournamentId)
    stripeExpireCalls.length = 0

    expect((await remove(await seedMember(), tournamentId)).status).toBe(403)
    expect(stripeExpireCalls).toEqual([])
    expect(await eventGone(tournamentId)).toBe(false)

    const empty = await seedTournament({ sections: SECTIONS })
    expect((await remove(admin, empty)).status).toBe(200)
    expect(stripeExpireCalls).toEqual([])
  })

  it('a close that fails is logged, and the delete stands', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ sections: SECTIONS })
    const { session } = await single(tournamentId)
    stripeBehavior.expireAnswer = 'error'
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const res = await remove(admin, tournamentId)

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true })
    expect(await eventGone(tournamentId)).toBe(true)
    expect(stripeExpireCalls).toEqual([session.id])
    expect(warn.mock.calls.filter((c) => c[0] === CHECKOUT_EXPIRE_FAILED_LOG)).toHaveLength(1)
  })

  it('a read after the deletes that fails is logged, closes nothing, and neither fails the delete nor keeps it from being logged', async () => {
    flags.rolesOn = true
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ sections: SECTIONS })
    await single(tournamentId)
    stripeExpireCalls.length = 0
    const unneeded = UNNEEDED_CHECKOUTS_SQL.replace(/\s+/g, ' ')
    const failing = new Proxy(env.DB, {
      get(target, key, receiver) {
        if (key === 'prepare') {
          return (sql: string) => {
            if (sql.replace(/\s+/g, ' ') === unneeded) throw new Error('example read failure')
            return target.prepare(sql)
          }
        }
        const value = Reflect.get(target, key, receiver)
        return typeof value === 'function' ? value.bind(target) : value
      },
    })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const res = await remove(admin, tournamentId, failing)

    expect(res.status).toBe(200)
    expect(await eventGone(tournamentId)).toBe(true)
    expect(stripeExpireCalls).toEqual([])
    expect(warn.mock.calls.filter((c) => c[0] === CHECKOUT_CLOSE_SKIPPED_LOG)).toHaveLength(1)
    const logged = await env.DB.prepare(
      "SELECT actor_id FROM admin_audit_log WHERE action = 'tournament_delete' AND json_extract(detail, '$.tournament_id') = ?",
    ).bind(tournamentId).all()
    expect(logged.results).toEqual([{ actor_id: admin }])
  })

  it('closes many checkouts, a few at a time', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ sections: SECTIONS })
    const made: string[] = []
    for (let i = 0; i < 12; i++) made.push((await single(tournamentId)).session.id)
    stripeExpireCalls.length = 0

    expect((await remove(admin, tournamentId)).status).toBe(200)
    expect([...stripeExpireCalls].sort()).toEqual([...made].sort())
  })

  it('a checkout an entry of another event still needs is kept, and closed once that event goes too', async () => {
    // The site makes a family checkout for one event's entries only; this one is written by hand to show the rule.
    const admin = await seedAdmin()
    const [first, second] = [await seedTournament({ sections: SECTIONS }), await seedTournament({ sections: SECTIONS })]
    for (const [i, event] of [first, second].entries()) {
      const member = await seedMember()
      const entry = `reg-shared-example-${i}-${event}`
      await env.DB.prepare("INSERT INTO registrations (id, tournament_id, member_id, section, payment_status) VALUES (?, ?, ?, 'Open', 'pending')")
        .bind(entry, event, member).run()
      await env.DB.prepare("INSERT INTO payments (id, member_id, amount, type, reference_id, status, stripe_session_id) VALUES (?, ?, 30, 'tournament', ?, 'pending', 'cs_example_shared')")
        .bind(`pay-${entry}`, member, entry).run()
    }

    expect((await remove(admin, first)).status).toBe(200)
    expect(stripeExpireCalls).toEqual([])

    expect((await remove(admin, second)).status).toBe(200)
    expect(stripeExpireCalls).toEqual(['cs_example_shared'])
  })

  it('a payment that lands after the delete is recorded, and the organizers are told', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ sections: SECTIONS })
    const { entry, session } = await single(tournamentId)
    expect((await remove(admin, tournamentId)).status).toBe(200)
    const before = emailOutbox.length

    await paid(session)

    expect(await env.DB.prepare('SELECT status, amount, stripe_payment_intent FROM payments WHERE reference_id = ?').bind(entry).first())
      .toEqual({ status: 'completed', amount: 30, stripe_payment_intent: `pi_example_${session.id}` })
    const notes = emailOutbox.slice(before).filter((m) => m.to === env.CONTACT_EMAIL)
    expect(notes.map((m) => m.subject)).toEqual(['Paid for a removed entry: $30'])
    expect(notes[0].text).toContain('Decide on a refund in Stripe')

    // A retried delivery sends nothing again.
    const sent = emailOutbox.length
    await paid(session)
    expect(emailOutbox.length).toBe(sent)
  })
})
