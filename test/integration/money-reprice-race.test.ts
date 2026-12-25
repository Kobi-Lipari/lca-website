// test/integration/money-reprice-race.test.ts
//
// A player changes the section of an unpaid entry while its card payment lands (PATCH /api/registrations/[id] beside
// the Stripe webhook). The move is planned from rows read as unpaid. If the payment is recorded between that read and
// the move's write, the write must change nothing: before, it wrote the dearer fee over the completed payment row and
// moved the entry, leaving an entry in the $80 section "paid $80" on a $30 charge.
// The payment is made to land exactly there by a database stand-in that runs the webhook just before the move's batch.
// Every name and address is made up; Stripe is the harness stand-in.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { invoke, resetHarness, signStripePayload, stripeSessions } from './harness'
import { seedMember, seedTournament } from './factories'
import { onRequestPost as registerPost } from '../../functions/api/registrations'
import { onRequestPost as webhookPost } from '../../functions/api/stripe/webhook'
import { PAYMENT_MOVED, onRequestPatch as registrationPatch } from '../../functions/api/registrations/[id]'

beforeEach(resetHarness)

const SECTIONS = [{ name: 'Open', entryFee: 30 }, { name: 'Premier', entryFee: 80 }]

/** The database, with `before` run once just ahead of the first batch: the moment between a handler's reads and its write. */
function withWorkBeforeBatch(before: () => Promise<unknown>): D1Database {
  let done = false
  return new Proxy(env.DB, {
    get(target, prop) {
      if (prop === 'batch') {
        return async (statements: D1PreparedStatement[]) => {
          if (!done) {
            done = true
            await before()
          }
          return target.batch(statements)
        }
      }
      const value = Reflect.get(target, prop)
      return typeof value === 'function' ? value.bind(target) : value
    },
  })
}

describe('a card payment that lands while the entry is being moved to a dearer section', () => {
  it('is recorded as charged, and the move changes nothing', async () => {
    const tournamentId = await seedTournament({ sections: SECTIONS })
    const player = await seedMember({ fullName: 'Player One' })
    const made = await invoke(registerPost, { method: 'POST', as: player, body: { tournamentId, section: 'Open' } })
    expect(made.status).toBe(201)
    const { registration } = await made.json<{ registration: { id: string } }>()
    const session = stripeSessions.at(-1)!
    expect(session.amountCents).toBe(3000)

    const payNow = async () => {
      const rawBody = JSON.stringify({
        id: 'evt_race', type: 'checkout.session.completed',
        data: { object: { id: session.id, payment_intent: 'pi_race', payment_status: 'paid', amount_total: 3000, metadata: session.metadata } },
      })
      const res = await invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) } })
      expect(res.status).toBe(200)
    }

    const move = await invoke(registrationPatch, {
      method: 'PATCH', as: player, params: { id: registration.id }, body: { section: 'Premier' },
      env: { DB: withWorkBeforeBatch(payNow) },
    })
    expect(move.status).toBe(409)
    expect(await move.json()).toEqual({ error: PAYMENT_MOVED })

    // Paid $30 for Open, and still in Open at $30: nothing says $80 was paid.
    expect(await env.DB.prepare(
      'SELECT r.section, r.payment_status, p.amount, p.status, p.stripe_payment_intent AS intent FROM registrations r JOIN payments p ON p.reference_id = r.id WHERE r.id = ?',
    ).bind(registration.id).first()).toEqual({ section: 'Open', payment_status: 'paid', amount: 30, status: 'completed', intent: 'pi_race' })
  })

  it('still moves and reprices an entry nobody paid for meanwhile', async () => {
    const tournamentId = await seedTournament({ sections: SECTIONS })
    const player = await seedMember({ fullName: 'Player Two' })
    const made = await invoke(registerPost, { method: 'POST', as: player, body: { tournamentId, section: 'Open' } })
    const { registration } = await made.json<{ registration: { id: string } }>()
    const move = await invoke(registrationPatch, { method: 'PATCH', as: player, params: { id: registration.id }, body: { section: 'Premier' } })
    expect(move.status).toBe(200)
    expect(await env.DB.prepare(
      'SELECT r.section, r.payment_status, p.amount, p.status FROM registrations r JOIN payments p ON p.reference_id = r.id WHERE r.id = ?',
    ).bind(registration.id).first()).toEqual({ section: 'Premier', payment_status: 'pending', amount: 80, status: 'pending' })
  })
})
