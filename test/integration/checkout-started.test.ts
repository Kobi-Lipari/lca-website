// test/integration/checkout-started.test.ts
//
// payments.checkout_at (migration 0075): every writer that sends a payer to
// a checkout marks the row's time, so the member delete can tell a checkout
// in progress from a pending row that was left. "Pay now" reuses an older
// row, so its created_at says nothing of a checkout begun today.
// - membership, donation, one entry, a family's entries and Pay now each
//   write checkout_at for the rows they send to a checkout;
// - a free entry sends nobody to a checkout and writes none;
// - before 0075 has run, the mark is skipped with one log line naming no
//   payment, and nothing else changes; any other failure logs a plain code
//   instead, and the payment still goes on.
// - Pay now marks the row before Stripe is asked, so a member delete that
//   comes while Stripe answers sees a payment in progress.
// Stripe is the harness's stand-in; every name and address is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestPost as donationPost } from '../../functions/api/donations/checkout'
import { onRequestPost as membershipCheckout } from '../../functions/api/membership/checkout'
import { onRequestPost as registrationsPost } from '../../functions/api/registrations'
import { onRequestPost as batchPost } from '../../functions/api/registrations/batch'
import { onRequestPost as payPost } from '../../functions/api/registrations/[id]/pay'
import { CHECKOUT_MARK_FAILED_LOG, CHECKOUT_UNMARKED_LOG, markCheckoutStarted } from '../../functions/utils/payments/checkoutStarted'
import { laggingDb } from './clubTables'
import { seedMember, seedTournament } from './factories'
import { invoke, resetHarness, stripeSessions } from './harness'

beforeEach(() => {
  resetHarness()
  vi.restoreAllMocks()
})

/** The row's checkout_at, and whether it was written in the last hour. */
const markOf = (id: string) =>
  env.DB.prepare("SELECT checkout_at, checkout_at > datetime('now', '-1 hour') AS recent FROM payments WHERE id = ?")
    .bind(id).first<{ checkout_at: string | null; recent: number | null }>()
const entryPayment = async (registrationId: string) =>
  (await env.DB.prepare('SELECT id FROM payments WHERE reference_id = ?').bind(registrationId).first<{ id: string }>())!.id

describe('the writers that send a payer to a checkout', () => {
  it('membership and donation checkouts mark their row', async () => {
    const member = await seedMember({ fullName: 'Player One' })
    const joined = await invoke(membershipCheckout, { method: 'POST', as: member, body: { tier: 'adult' } })
    expect(joined.status).toBe(200)
    expect(await markOf((await joined.json<{ paymentId: string }>()).paymentId)).toMatchObject({ recent: 1 })
    const gave = await invoke(donationPost, { method: 'POST', as: member, body: { amount: 20 } })
    expect(gave.status).toBe(200)
    expect(await markOf((await gave.json<{ paymentId: string }>()).paymentId)).toMatchObject({ recent: 1 })
  })

  it('one paid entry marks its row; a free entry marks none', async () => {
    const member = await seedMember({ fullName: 'Player Two' })
    const paid = await seedTournament({ name: 'Sample Paid Open', sections: [{ name: 'Open', entryFee: 30 }] })
    expect((await invoke(registrationsPost, { method: 'POST', as: member, body: { tournamentId: paid, section: 'Open' } })).status).toBe(201)
    expect(await markOf(await entryPayment(stripeSessions[0].metadata.registration_id))).toMatchObject({ recent: 1 })

    const other = await seedMember({ fullName: 'Player Three' })
    const free = await seedTournament({ name: 'Sample Free Open', sections: [{ name: 'Open', entryFee: 0 }] })
    expect((await invoke(registrationsPost, { method: 'POST', as: other, body: { tournamentId: free, section: 'Open' } })).status).toBe(201)
    const row = await env.DB.prepare('SELECT p.checkout_at FROM payments p JOIN registrations r ON r.id = p.reference_id WHERE r.member_id = ?').bind(other).first<{ checkout_at: string | null }>()
    expect(row).toEqual({ checkout_at: null })
  })

  it('a family\'s entries mark every paid row', async () => {
    const parent = await seedMember({ fullName: 'Player Four' })
    const kids: string[] = []
    for (const name of ['Player Five', 'Player Six']) {
      const id = `child-example-${name.split(' ')[1].toLowerCase()}`
      await env.DB.prepare("INSERT INTO members (id, email, full_name, guardian_id) VALUES (?, 'family@example.org', ?, ?)").bind(id, name, parent).run()
      kids.push(id)
    }
    const event = await seedTournament({ name: 'Sample Family Open', isRated: false, sections: [{ name: 'Open', entryFee: 15 }] })
    const res = await invoke(batchPost, { method: 'POST', as: parent, body: { tournamentId: event, entries: kids.map((memberId) => ({ memberId, section: 'Open' })) } })
    expect(res.status).toBe(201)
    const rows = (await env.DB.prepare("SELECT p.checkout_at > datetime('now', '-1 hour') AS recent FROM payments p JOIN registrations r ON r.id = p.reference_id WHERE r.tournament_id = ?").bind(event).all<{ recent: number }>()).results
    expect(rows).toEqual([{ recent: 1 }, { recent: 1 }])
  })

  it('Pay now marks the row it reuses, made days before', async () => {
    const member = await seedMember({ fullName: 'Player Seven' })
    const event = await seedTournament({ name: 'Sample Later Open', sections: [{ name: 'Open', entryFee: 45 }] })
    await invoke(registrationsPost, { method: 'POST', as: member, body: { tournamentId: event, section: 'Open' } })
    const registrationId = stripeSessions[0].metadata.registration_id
    const paymentId = await entryPayment(registrationId)
    await env.DB.prepare("UPDATE payments SET created_at = datetime('now', '-10 days'), checkout_at = datetime('now', '-10 days') WHERE id = ?").bind(paymentId).run()
    expect(await markOf(paymentId)).toMatchObject({ recent: 0 })
    expect((await invoke(payPost, { method: 'POST', as: member, params: { id: registrationId } })).status).toBe(200)
    expect(await markOf(paymentId)).toMatchObject({ recent: 1 })
  })
})

describe('before migration 0075 has run', () => {
  it('skips the mark with one log line naming no payment, and changes nothing else', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const member = await seedMember({ fullName: 'Player Eight' })
    await env.DB.prepare("INSERT INTO payments (id, member_id, amount, type, reference_id, status) VALUES ('pay-lagging', ?, 25, 'membership', 'adult', 'pending')").bind(member).run()
    await markCheckoutStarted(laggingDb({ name: 'checkout_at', kind: 'column' }), ['pay-lagging'])
    expect(warn.mock.calls).toEqual([[CHECKOUT_UNMARKED_LOG]])
    expect(await markOf('pay-lagging')).toEqual({ checkout_at: null, recent: null })
    expect(await env.DB.prepare("SELECT status FROM payments WHERE id = 'pay-lagging'").first()).toEqual({ status: 'pending' })
  })

  it('logs a plain code, naming no payment, for any other failure, and never throws', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const broken = { prepare: () => { throw new Error('D1_ERROR: database is locked: SQLITE_BUSY') } } as unknown as D1Database
    await expect(markCheckoutStarted(broken, ['pay-example'])).resolves.toBeUndefined()
    expect(error.mock.calls).toEqual([[CHECKOUT_MARK_FAILED_LOG]])
    expect(warn).not.toHaveBeenCalled()
  })
})
