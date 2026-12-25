// test/integration/member-payments.test.ts
//
// My LCA's Payments list and its receipts (memberPayments): GET
// /api/me/payments and GET /api/me/payments/:id, through the real handlers on
// the D1 database built from the migrations. The switch is read through a
// getter on the mocked module. Every person, event and amount is made up, and
// nothing here reaches an outside service.
//
// - With MEMBER_PAYMENTS_ON unset both answer 404 before they read anything.
// - Signed out, both answer 401 and read no payment.
// - The list holds the member's own completed payments and their children's,
//   newest first: an entry (with its event and section), a membership, a
//   donation and an extra charge, each for the right person, in whole cents.
// - An entry the organizers marked paid by hand is listed as recorded, and
//   one marked refunded carries the mark.
// - Never listed: a payment still waiting, a failed one, a free entry, a
//   cash entry still unpaid, and anything on an account that is not the
//   member's or a child's: a stranger's, the member's own parent's, a
//   brother's or sister's, and a child's own view of the parent's payments.
// - The receipt answers a listed payment with the account's name; anyone
//   else's payment, a payment that is not listed, an id that does not exist,
//   an overlong id and an id with marks in it are all the same 404.
// - Both answers are private and not stored, and carry nothing of Stripe's.
// - A payment whose member row is gone is not listed and has no receipt.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { errorBodySchema, memberPaymentReceiptResponseSchema, memberPaymentsResponseSchema } from '../../domain/contracts'
import { onRequestGet as listGet, onRequestOptions as listOptions } from '../../functions/api/me/payments'
import { onRequestGet as oneGet, onRequestOptions as oneOptions, RECEIPT_NOT_FOUND } from '../../functions/api/me/payments/[id]'
import { seedMember, seedRegistration, seedTournament } from './factories'
import { expectContract, fetchCount, invoke, resetHarness, stripeLineItemReads, stripeSessionReads, stripeSessions } from './harness'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../functions/utils/payments/memberPayments', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/payments/memberPayments')>()
  return {
    ...real,
    get MEMBER_PAYMENTS_ON() {
      return flags.on
    },
  }
})

const throwingDb = {
  prepare() { throw new Error('read the database') },
  batch() { throw new Error('read the database') },
  exec() { throw new Error('read the database') },
} as unknown as D1Database

let seq = 0
interface PaymentSeed {
  memberId: string | null
  amount: number
  type?: 'tournament' | 'membership' | 'donation'
  referenceId?: string
  status?: 'pending' | 'completed' | 'failed'
  createdAt?: string
  checkoutAt?: string | null
  session?: string | null
  intent?: string | null
}
async function seedPayment(p: PaymentSeed): Promise<string> {
  const id = `pay-made-up-${++seq}`
  await env.DB.prepare(
    `INSERT INTO payments (id, member_id, amount, type, reference_id, status, created_at, stripe_session_id, stripe_payment_intent, checkout_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    id, p.memberId, p.amount, p.type ?? 'tournament', p.referenceId ?? 'donation', p.status ?? 'completed',
    p.createdAt ?? '2026-11-02 15:00:00', p.session === undefined ? `cs_test_made_up_${seq}` : p.session,
    p.intent === undefined ? `pi_made_up_${seq}` : p.intent, p.checkoutAt ?? null,
  ).run()
  return id
}

async function seedChild(guardianId: string, fullName: string): Promise<string> {
  const id = await seedMember({ fullName })
  await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(guardianId, id).run()
  return id
}

const list = (as?: string, over: Record<string, unknown> = {}) => invoke(listGet, { method: 'GET', as, path: '/api/me/payments', env: over })
const one = (as: string | undefined, id: string, over: Record<string, unknown> = {}) =>
  invoke(oneGet, { method: 'GET', as, params: { id }, path: `/api/me/payments/${encodeURIComponent(id)}`, env: over })
const listed = async (as: string) => {
  const res = await list(as)
  expect(res.status).toBe(200)
  return (await expectContract(res, memberPaymentsResponseSchema)).payments
}
const notFound = async (as: string, id: string) => {
  const res = await one(as, id)
  expect(res.status).toBe(404)
  expect(await expectContract(res, errorBodySchema)).toEqual({ error: RECEIPT_NOT_FOUND })
}

beforeEach(() => {
  resetHarness()
  flags.on = true
})

describe('with the switch off', () => {
  it('answers 404 before any read, signed in or not, on both', async () => {
    flags.on = false
    const member = await seedMember()
    for (const as of [member, undefined]) {
      const a = await list(as, { DB: throwingDb })
      expect(a.status).toBe(404)
      expect(await a.json()).toEqual({ error: 'Not found' })
      const b = await one(as, 'pay-made-up-1', { DB: throwingDb })
      expect(b.status).toBe(404)
      expect(await b.json()).toEqual({ error: 'Not found' })
    }
    expect(fetchCount).toBe(0)
  })
})

describe('signed out', () => {
  it('answers 401 on both and reads no payment', async () => {
    const member = await seedMember()
    const id = await seedPayment({ memberId: member, amount: 20, type: 'donation' })
    for (const res of [await list(undefined, { DB: throwingDb }), await one(undefined, id, { DB: throwingDb })]) {
      expect(res.status).toBe(401)
      expect(res.response.headers.get('Cache-Control')).toBe('private, no-store')
    }
  })

  it('answers 401 for a token the sign-in service refuses', async () => {
    const res = await invoke(listGet, { method: 'GET', path: '/api/me/payments', headers: { Authorization: 'Bearer invalid-token' } })
    expect(res.status).toBe(401)
  })
})

describe('the list', () => {
  it('holds the member\'s payments and their children\'s, newest first, each in words', async () => {
    const parent = await seedMember({ fullName: 'Parent One' })
    const child = await seedChild(parent, 'Child One')
    const event = await seedTournament({ name: 'Example Fall Scholastic', sections: [{ name: 'K-5', entryFee: 20 }, { name: 'Open', entryFee: 30 }] })
    const childEntry = await seedRegistration({ tournamentId: event, memberId: child, section: 'K-5' })
    const ownEntry = await seedRegistration({ tournamentId: event, memberId: parent, section: 'Open' })
    const a = await seedPayment({ memberId: child, amount: 20, referenceId: childEntry, createdAt: '2026-11-01 14:00:00', checkoutAt: '2026-11-03 16:30:00' })
    const b = await seedPayment({ memberId: parent, amount: 30, referenceId: ownEntry, createdAt: '2026-11-02 15:00:00' })
    const c = await seedPayment({ memberId: parent, amount: 25, type: 'membership', referenceId: 'family', createdAt: '2026-10-01 09:00:00' })
    const d = await seedPayment({ memberId: child, amount: 5, type: 'membership', referenceId: 'scholastic', createdAt: '2026-09-15 09:00:00' })
    const e = await seedPayment({ memberId: parent, amount: 12.5, type: 'donation', referenceId: 'donation', createdAt: '2026-08-20 09:00:00' })

    const payments = await listed(parent)
    expect(payments).toEqual([
      { id: a, kind: 'entry', what: 'Entry: Example Fall Scholastic, K-5', forName: 'Child One', forSelf: false, amountCents: 2000, paidAt: '2026-11-03 16:30:00', method: 'card', refunded: false, eventId: event },
      { id: b, kind: 'entry', what: 'Entry: Example Fall Scholastic, Open', forName: 'Parent One', forSelf: true, amountCents: 3000, paidAt: '2026-11-02 15:00:00', method: 'card', refunded: false, eventId: event },
      { id: c, kind: 'membership', what: 'Family membership', forName: 'Parent One', forSelf: true, amountCents: 2500, paidAt: '2026-10-01 09:00:00', method: 'card', refunded: false, eventId: null },
      { id: d, kind: 'membership', what: 'Scholastic membership', forName: 'Child One', forSelf: false, amountCents: 500, paidAt: '2026-09-15 09:00:00', method: 'card', refunded: false, eventId: null },
      { id: e, kind: 'donation', what: 'Donation', forName: 'Parent One', forSelf: true, amountCents: 1250, paidAt: '2026-08-20 09:00:00', method: 'card', refunded: false, eventId: null },
    ])
  })

  it('is empty, not an error, for a member who has paid nothing', async () => {
    const member = await seedMember()
    const res = await list(member)
    expect(res.status).toBe(200)
    expect(await expectContract(res, memberPaymentsResponseSchema)).toEqual({ payments: [], more: false })
  })

  it('is private and not stored, and carries nothing of Stripe\'s', async () => {
    const member = await seedMember()
    await seedPayment({ memberId: member, amount: 20, type: 'donation', session: 'cs_test_made_up_secret', intent: 'pi_made_up_secret' })
    const res = await list(member)
    expect(res.response.headers.get('Cache-Control')).toBe('private, no-store')
    const text = JSON.stringify(await res.json())
    expect(text).not.toContain('cs_test_made_up_secret')
    expect(text).not.toContain('pi_made_up_secret')
    expect(text).not.toContain('@')
    // One outside call, the sign-in check; Stripe is asked nothing.
    expect(fetchCount).toBe(1)
    expect([stripeSessionReads, stripeLineItemReads, stripeSessions]).toEqual([[], [], []])
  })

  it('lists an entry the organizers marked paid by hand as recorded, and marks one they marked refunded', async () => {
    const member = await seedMember({ fullName: 'Player Two' })
    const event = await seedTournament({ name: 'Example Winter Open', sections: [{ name: 'Open', entryFee: 30 }] })
    const cash = await seedRegistration({ tournamentId: event, memberId: member, paymentStatus: 'paid' })
    const cashRow = await seedPayment({ memberId: member, amount: 30, referenceId: cash, status: 'pending', session: null, intent: null })
    const other = await seedTournament({ name: 'Example Spring Open', sections: [{ name: 'Open', entryFee: 40 }] })
    const refunded = await seedRegistration({ tournamentId: other, memberId: member, paymentStatus: 'refunded' })
    const refundedRow = await seedPayment({ memberId: member, amount: 40, referenceId: refunded, createdAt: '2026-10-01 10:00:00' })
    const payments = await listed(member)
    expect(payments.map((p) => [p.id, p.method, p.refunded, p.amountCents])).toEqual([
      [cashRow, 'recorded', false, 3000],
      [refundedRow, 'card', true, 4000],
    ])
  })

  it('lists a charge that did not settle an entry as an extra charge, never marked refunded by the entry', async () => {
    const member = await seedMember({ fullName: 'Player Two' })
    const event = await seedTournament({ name: 'Example Winter Open', sections: [{ name: 'Open', entryFee: 30 }] })
    const entry = await seedRegistration({ tournamentId: event, memberId: member, paymentStatus: 'refunded' })
    const extra = await seedPayment({ memberId: member, amount: 30, referenceId: `extra:${entry}`, session: null })
    const payments = await listed(member)
    expect(payments).toEqual([
      { id: extra, kind: 'extra', what: 'Extra charge: Example Winter Open', forName: 'Player Two', forSelf: true, amountCents: 3000, paidAt: '2026-11-02 15:00:00', method: 'card', refunded: false, eventId: event },
    ])
  })

  it('keeps an entry whose event is no longer on the site, with plain words', async () => {
    const member = await seedMember({ fullName: 'Player Two' })
    const id = await seedPayment({ memberId: member, amount: 30, referenceId: 'reg-made-up-gone' })
    expect(await listed(member)).toEqual([
      { id, kind: 'entry', what: 'Entry: Tournament', forName: 'Player Two', forSelf: true, amountCents: 3000, paidAt: '2026-11-02 15:00:00', method: 'card', refunded: false, eventId: null },
    ])
  })

  it.each([
    ['a payment still waiting', { status: 'pending' as const }],
    ['a failed payment', { status: 'failed' as const }],
    ['a free entry', { amount: 0 }],
  ])('never lists %s', async (_name, over) => {
    const member = await seedMember()
    const event = await seedTournament({ sections: [{ name: 'Open', entryFee: 30 }] })
    const entry = await seedRegistration({ tournamentId: event, memberId: member, paymentStatus: 'pending' })
    const id = await seedPayment({ memberId: member, amount: 30, referenceId: entry, ...over })
    expect(await listed(member)).toEqual([])
    await notFound(member, id)
  })

  it('never lists a waiting membership or donation, even beside an entry marked paid', async () => {
    const member = await seedMember()
    const event = await seedTournament({ sections: [{ name: 'Open', entryFee: 30 }] })
    await seedRegistration({ tournamentId: event, memberId: member, paymentStatus: 'paid' })
    await seedPayment({ memberId: member, amount: 15, type: 'membership', referenceId: 'adult', status: 'pending' })
    await seedPayment({ memberId: member, amount: 10, type: 'donation', status: 'pending' })
    expect(await listed(member)).toEqual([])
  })

  it('never lists a waiting extra charge for an entry marked paid', async () => {
    const member = await seedMember()
    const event = await seedTournament({ sections: [{ name: 'Open', entryFee: 30 }] })
    const entry = await seedRegistration({ tournamentId: event, memberId: member, paymentStatus: 'paid' })
    await seedPayment({ memberId: member, amount: 30, referenceId: `extra:${entry}`, status: 'pending' })
    expect(await listed(member)).toEqual([])
  })
})

describe('whose payments a person may read', () => {
  it('shows a stranger nothing of a member\'s payments, in the list or by id', async () => {
    const member = await seedMember({ fullName: 'Player Two' })
    const stranger = await seedMember({ fullName: 'Player Nine' })
    const id = await seedPayment({ memberId: member, amount: 20, type: 'donation' })
    expect(await listed(stranger)).toEqual([])
    await notFound(stranger, id)
    // The owner still reads it.
    expect((await listed(member)).map((p) => p.id)).toEqual([id])
  })

  it('shows a child their own payments and not the parent\'s or a brother\'s or sister\'s', async () => {
    const parent = await seedMember({ fullName: 'Parent One' })
    const child = await seedChild(parent, 'Child One')
    const sibling = await seedChild(parent, 'Child Two')
    const parents = await seedPayment({ memberId: parent, amount: 25, type: 'membership', referenceId: 'family' })
    const own = await seedPayment({ memberId: child, amount: 5, type: 'membership', referenceId: 'scholastic' })
    const siblings = await seedPayment({ memberId: sibling, amount: 5, type: 'membership', referenceId: 'scholastic' })
    expect((await listed(child)).map((p) => [p.id, p.forSelf])).toEqual([[own, true]])
    await notFound(child, parents)
    await notFound(child, siblings)
    // The parent reads all three.
    expect((await listed(parent)).map((p) => p.id).sort()).toEqual([parents, own, siblings].sort())
  })

  it('shows a parent nothing of a child who is someone else\'s', async () => {
    const parent = await seedMember()
    const otherParent = await seedMember()
    const theirChild = await seedChild(otherParent, 'Child Three')
    const id = await seedPayment({ memberId: theirChild, amount: 5, type: 'membership', referenceId: 'scholastic' })
    expect(await listed(parent)).toEqual([])
    await notFound(parent, id)
  })

  it('shows an LCA admin only their own payments here', async () => {
    const admin = await seedMember({ role: 'lca_admin' })
    const member = await seedMember()
    const id = await seedPayment({ memberId: member, amount: 20, type: 'donation' })
    expect(await listed(admin)).toEqual([])
    await notFound(admin, id)
  })

  it('lists no payment whose member is gone, and gives it no receipt', async () => {
    const member = await seedMember()
    const id = await seedPayment({ memberId: null, amount: 20, type: 'donation' })
    await env.DB.prepare('UPDATE payments SET payer_name = ? WHERE id = ?').bind('Player Gone', id).run()
    expect(await listed(member)).toEqual([])
    await notFound(member, id)
  })
})

describe('the receipt', () => {
  it('answers a listed payment with the name on the account reading it', async () => {
    const parent = await seedMember({ fullName: 'Parent One' })
    const child = await seedChild(parent, 'Child One')
    const event = await seedTournament({ name: 'Example Fall Scholastic', sections: [{ name: 'K-5', entryFee: 20 }] })
    const entry = await seedRegistration({ tournamentId: event, memberId: child, section: 'K-5' })
    const id = await seedPayment({ memberId: child, amount: 20, referenceId: entry })
    const res = await one(parent, id)
    expect(res.status).toBe(200)
    expect(res.response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(await expectContract(res, memberPaymentReceiptResponseSchema)).toEqual({
      payment: { id, kind: 'entry', what: 'Entry: Example Fall Scholastic, K-5', forName: 'Child One', forSelf: false, amountCents: 2000, paidAt: '2026-11-02 15:00:00', method: 'card', refunded: false, eventId: event },
      accountName: 'Parent One',
    })
    // The child, reading their own, is named as the account.
    const own = await expectContract(await one(child, id), memberPaymentReceiptResponseSchema)
    expect([own.accountName, own.payment.forSelf]).toEqual(['Child One', true])
  })

  it.each([
    ['an id that does not exist', 'pay-made-up-none'],
    ['an id longer than any payment\'s', 'p'.repeat(201)],
    ['an id with a wildcard in it', '%'],
    ['an id with a quote in it', "x' OR '1'='1"],
  ])('answers the same 404 for %s', async (_name, id) => {
    const member = await seedMember()
    await seedPayment({ memberId: member, amount: 20, type: 'donation' })
    await notFound(member, id)
  })
})

describe('the two endpoints', () => {
  it('answer OPTIONS with no body', async () => {
    for (const handler of [listOptions, oneOptions]) {
      const res = await invoke(handler, { method: 'OPTIONS', path: '/api/me/payments' })
      expect(res.status).toBeLessThan(300)
    }
  })
})
