// test/integration/stale-checkouts.test.ts
//
// A Stripe checkout page an entry no longer needs is closed, so it cannot
// take a payment: when the entry is withdrawn (by the player, a parent or a
// director), when a section change reprices its unpaid fee, and when a
// request made a checkout and then lost the seat, so nothing was written; when
// a manager records the entry as paid; and when Pay now replaces an entry's
// own checkout with a new one.
//
// What is left open: a family checkout one child's withdrawal would cancel
// for the other children (closed once no other entry on it needs it), a
// family checkout whose fee is held while it can still be paid, and any
// checkout already paid. A family checkout paid after a child withdrew is
// recorded, and the organizers are told so they can refund it.
//
// The close runs after the write, so it never fails the person's request:
// Stripe refusing or failing it is logged and nothing else.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  emailOutbox, flushWaitUntil, invoke, resetHarness, signStripePayload, stripeBehavior, stripeExpireCalls, stripeSessions,
} from './harness'
import { seedAdmin, seedMember, seedRegistration, seedTournament, seedTournamentDirector } from './factories'
import { CHECKOUT_EXPIRE_FAILED_LOG } from '../../functions/utils/stripe'

import { onRequestPost as registrationsPost } from '../../functions/api/registrations'
import { onRequestPost as batchPost } from '../../functions/api/registrations/batch'
import { onRequestPatch as registrationPatch } from '../../functions/api/registrations/[id]'
import { ENTRY_GONE, onRequestPost as payPost } from '../../functions/api/registrations/[id]/pay'
import { onRequestPost as webhookPost } from '../../functions/api/stripe/webhook'

// changeSection's server half, as the app ships it (set), except where a block holds it unset: a parent's move then
// keeps the fee on an open family checkout. Set, the page is closed first instead (section-change.test.ts).
const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../functions/utils/registration/sectionChange', () => ({
  get SECTION_CHANGE_ON() {
    return flags.on
  },
}))

beforeEach(() => {
  resetHarness()
  flags.on = true
})
afterEach(() => { vi.restoreAllMocks() })

const SECTIONS = [
  { name: 'Open', entryFee: 30 },
  { name: 'Reserve', entryFee: 20 },
  { name: 'Under 1000', entryFee: 30 },
  { name: 'Free', entryFee: 0 },
]

/** A player enters the Open section alone; the checkout they were sent to. */
async function singleEntry(tournamentId?: string) {
  const event = tournamentId ?? await seedTournament({ sections: SECTIONS })
  const player = await seedMember()
  const res = await invoke(registrationsPost, { method: 'POST', as: player, body: { tournamentId: event, section: 'Open' } })
  expect(res.status).toBe(201)
  const { registration } = await res.json<{ registration: { id: string } }>()
  const session = stripeSessions.at(-1)!
  expect(session.metadata).toMatchObject({ type: 'tournament', registration_id: registration.id })
  return { tournamentId: event, player, entry: registration.id, session }
}

/** A parent enters children in one family checkout, at $30 each. */
async function familyEntry(children = 2) {
  const tournamentId = await seedTournament({ sections: SECTIONS })
  const parent = await seedMember()
  const kids: string[] = []
  for (let i = 0; i < children; i++) kids.push(await seedMember({ fullName: ['Player One', 'Player Two'][i] }))
  for (const kid of kids) await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(parent, kid).run()
  const res = await invoke(batchPost, {
    method: 'POST', as: parent,
    body: { tournamentId, entries: kids.map((memberId) => ({ memberId, section: 'Open' })) },
  })
  expect(res.status).toBe(201)
  const { registrations } = await res.json<{ registrations: Array<{ id: string; memberId: string }> }>()
  const session = stripeSessions.at(-1)!
  expect(session.metadata.type).toBe('tournament_batch')
  return { tournamentId, parent, kids, entries: kids.map((k) => registrations.find((r) => r.memberId === k)!.id), session }
}

const patch = (as: string, id: string, body: Record<string, unknown>) =>
  invoke(registrationPatch, { method: 'PATCH', as, params: { id }, body })

/** The PATCH, then everything it left to run after the response. */
async function patched(as: string, id: string, body: Record<string, unknown>) {
  const res = await patch(as, id, body)
  await flushWaitUntil()
  return res
}

/** Stripe telling the site a checkout was paid. */
/** One checkout is paid by one payment intent of its own, as Stripe's are: a charge already recorded is not settled again. */
async function paid(session: { id: string; metadata: Record<string, string> }, paymentIntent = `pi_example_${session.id}`) {
  const rawBody = JSON.stringify({
    type: 'checkout.session.completed',
    data: { object: { payment_status: 'paid', id: session.id, payment_intent: paymentIntent, metadata: session.metadata } },
  })
  const res = await invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) } })
  expect(res.status).toBe(200)
}

const paymentOf = (entry: string) => env.DB.prepare(
  'SELECT amount, status, stripe_session_id FROM payments WHERE reference_id = ?',
).bind(entry).first<{ amount: number; status: string; stripe_session_id: string | null }>()

const withdrawnAt = async (entry: string) =>
  (await env.DB.prepare('SELECT withdrawn_at FROM registrations WHERE id = ?').bind(entry).first<{ withdrawn_at: string | null }>())?.withdrawn_at

describe('a withdrawal closes the entry\'s unpaid checkout', () => {
  it('when the player withdraws themselves', async () => {
    const { player, entry, session } = await singleEntry()

    const res = await patched(player, entry, { withdrawn: true })

    expect(res.status).toBe(200)
    expect(stripeExpireCalls).toEqual([session.id])
  })

  it('when a director withdraws the player', async () => {
    const { tournamentId, entry, session } = await singleEntry()
    const td = await seedMember()
    await seedTournamentDirector(tournamentId, td)

    expect((await patched(td, entry, { withdrawn: true })).status).toBe(200)
    expect(stripeExpireCalls).toEqual([session.id])
  })

  it('when a parent withdraws the only child on a family checkout, which then pays for nothing', async () => {
    const { parent, entries, session } = await familyEntry(1)

    expect((await patched(parent, entries[0], { withdrawn: true })).status).toBe(200)
    expect(stripeExpireCalls).toEqual([session.id])
  })

  it('only that entry\'s checkout: another player\'s stays open', async () => {
    const one = await singleEntry()
    const two = await singleEntry(one.tournamentId)

    expect((await patched(one.player, one.entry, { withdrawn: true })).status).toBe(200)
    expect(stripeExpireCalls).toEqual([one.session.id])
    expect(stripeExpireCalls).not.toContain(two.session.id)
  })

  it('closes nothing for a reinstatement, or for someone who may not withdraw the entry', async () => {
    const admin = await seedAdmin()
    const { entry } = await singleEntry()
    const stranger = await seedMember()

    expect((await patched(stranger, entry, { withdrawn: true })).status).toBe(403)
    expect(await withdrawnAt(entry)).toBeNull()
    expect(stripeExpireCalls).toEqual([])

    expect((await patched(admin, entry, { withdrawn: true })).status).toBe(200)
    stripeExpireCalls.length = 0
    expect((await patched(admin, entry, { withdrawn: false })).status).toBe(200)
    expect(stripeExpireCalls).toEqual([])
  })
})

describe('a paid checkout is never closed', () => {
  it('withdrawing an entry whose checkout was paid closes nothing', async () => {
    const admin = await seedAdmin()
    const { entry, session } = await singleEntry()
    await paid(session)
    expect(await paymentOf(entry)).toMatchObject({ status: 'completed', stripe_session_id: session.id })

    expect((await patched(admin, entry, { withdrawn: true })).status).toBe(200)
    expect(stripeExpireCalls).toEqual([])
  })

  it('moving a paid entry to a section with another fee closes nothing', async () => {
    const admin = await seedAdmin()
    const { entry, session } = await singleEntry()
    await paid(session)

    const res = await patched(admin, entry, { section: 'Reserve' })
    expect(res.status).toBe(200)
    expect((await res.json<{ feeNote: string | null }>()).feeNote).toMatch(/after the entry was settled/)
    expect(stripeExpireCalls).toEqual([])
  })
})

describe('a family checkout shared with another child stays open', () => {
  it('withdrawing one child leaves it open; paid later, both payments are recorded and the organizers are told of the withdrawn one', async () => {
    const { parent, kids, entries, session } = await familyEntry(2)

    expect((await patched(parent, entries[0], { withdrawn: true })).status).toBe(200)
    expect(stripeExpireCalls).toEqual([])

    const before = emailOutbox.length
    await paid(session, 'pi_family')
    await flushWaitUntil()

    // The money came in for both lines, so both rows record it, ready to refund the one withdrawn.
    expect(await paymentOf(entries[0])).toMatchObject({ amount: 30, status: 'completed' })
    expect(await paymentOf(entries[1])).toMatchObject({ amount: 30, status: 'completed' })
    const sent = emailOutbox.slice(before)
    const notes = sent.filter((m) => m.to === env.CONTACT_EMAIL)
    expect(notes).toHaveLength(1)
    expect(notes[0].subject).toMatch(/^Paid after withdrawal: .+, \$30$/)
    expect(notes[0].text).toContain('Decide on a refund in Stripe')
    const name = async (id: string) =>
      (await env.DB.prepare('SELECT full_name FROM members WHERE id = ?').bind(id).first<{ full_name: string }>())!.full_name
    const [withdrawn, stillIn] = [await name(kids[0]), await name(kids[1])]
    expect(notes[0].subject).toContain(withdrawn)
    // Only the child still entered is confirmed.
    const confirmations = sent.filter((m) => m.to !== env.CONTACT_EMAIL)
    expect(confirmations.length).toBeGreaterThan(0)
    expect(confirmations.some((m) => m.html.includes(stillIn))).toBe(true)
    expect(confirmations.some((m) => m.html.includes(withdrawn))).toBe(false)

    // A retried delivery sends nothing again.
    const after = emailOutbox.length
    await paid(session, 'pi_family')
    expect(emailOutbox.length).toBe(after)
  })

  it('is closed once the last child on it who still needs it is withdrawn', async () => {
    const { parent, entries, session } = await familyEntry(2)

    expect((await patched(parent, entries[0], { withdrawn: true })).status).toBe(200)
    expect(stripeExpireCalls).toEqual([])
    expect((await patched(parent, entries[1], { withdrawn: true })).status).toBe(200)
    expect(stripeExpireCalls).toEqual([session.id])
  })

  it('is closed when the other child has already been paid for on a checkout of its own', async () => {
    const { parent, entries, session } = await familyEntry(2)
    const pay = await invoke(payPost, { method: 'POST', as: parent, params: { id: entries[1] } })
    expect(pay.status).toBe(200)
    const single = stripeSessions.at(-1)!
    await paid(single, 'pi_single')
    expect(await paymentOf(entries[1])).toMatchObject({ status: 'completed', stripe_session_id: session.id })

    expect((await patched(parent, entries[0], { withdrawn: true })).status).toBe(200)
    expect(stripeExpireCalls).toEqual([session.id])
  })
})

describe('a section change that reprices the unpaid fee closes the old checkout', () => {
  it('when a director moves the entry to a section with another fee', async () => {
    const admin = await seedAdmin()
    const { player, entry, session } = await singleEntry()

    expect((await patched(admin, entry, { section: 'Reserve' })).status).toBe(200)
    expect(await paymentOf(entry)).toMatchObject({ amount: 20, status: 'pending' })
    expect(stripeExpireCalls).toEqual([session.id])

    // Pay now opens a checkout at the new price.
    const pay = await invoke(payPost, { method: 'POST', as: player, params: { id: entry } })
    expect(pay.status).toBe(200)
    expect(stripeSessions.at(-1)!.amountCents).toBe(2000)
  })

  it('when the player moves their own entry', async () => {
    const { player, entry, session } = await singleEntry()

    expect((await patched(player, entry, { section: 'Reserve' })).status).toBe(200)
    expect(stripeExpireCalls).toEqual([session.id])
  })

  it('when the move leaves nothing due', async () => {
    const admin = await seedAdmin()
    const { entry, session } = await singleEntry()

    expect((await patched(admin, entry, { section: 'Free' })).status).toBe(200)
    expect(await paymentOf(entry)).toMatchObject({ amount: 0, status: 'completed' })
    expect(stripeExpireCalls).toEqual([session.id])
  })

  it('closes nothing when the new section costs the same, since the checkout still matches', async () => {
    const admin = await seedAdmin()
    const { entry } = await singleEntry()

    expect((await patched(admin, entry, { section: 'Under 1000' })).status).toBe(200)
    expect(await paymentOf(entry)).toMatchObject({ amount: 30, status: 'pending' })
    expect(stripeExpireCalls).toEqual([])
  })
})

describe('a fee held for a family checkout keeps that checkout open', () => {
  beforeEach(() => {
    flags.on = false
  })

  it('a director\'s move leaves the fee and the checkout as they were; the parent\'s is refused and closes nothing', async () => {
    const admin = await seedAdmin()
    const { parent, entries, session } = await familyEntry(2)

    const refused = await patched(parent, entries[0], { section: 'Reserve' })
    expect(refused.status).toBe(409)
    expect(stripeExpireCalls).toEqual([])

    const moved = await patched(admin, entries[0], { section: 'Reserve' })
    expect(moved.status).toBe(200)
    expect((await moved.json<{ feeNote: string | null }>()).feeNote).toMatch(/^Fee left at \$30 because a family checkout/)
    expect(await paymentOf(entries[0])).toMatchObject({ amount: 30, status: 'pending', stripe_session_id: session.id })
    expect(stripeExpireCalls).toEqual([])
  })
})

describe('Pay now leaves an entry one open checkout of its own', () => {
  /** Pay now, then everything it left to run after the response; the checkout it made. */
  async function payNow(as: string, entry: string) {
    const res = await invoke(payPost, { method: 'POST', as, params: { id: entry } })
    await flushWaitUntil()
    expect(res.status).toBe(200)
    return stripeSessions.at(-1)!
  }

  it('a single entry\'s row moves to the new checkout, and the one it replaces is closed', async () => {
    const { player, entry, session } = await singleEntry()

    const fresh = await payNow(player, entry)

    expect(fresh.id).not.toBe(session.id)
    expect(await paymentOf(entry)).toMatchObject({ status: 'pending', stripe_session_id: fresh.id })
    expect(stripeExpireCalls).toEqual([session.id])
    // Paying the new checkout still settles the entry.
    await paid(fresh, 'pi_single_fresh')
    expect(await paymentOf(entry)).toMatchObject({ status: 'completed', stripe_session_id: fresh.id })
  })

  it('a family entry\'s row keeps its family checkout, and nothing is closed', async () => {
    const { parent, entries, session } = await familyEntry(2)

    const fresh = await payNow(parent, entries[0])

    expect(fresh.id).not.toBe(session.id)
    expect(await paymentOf(entries[0])).toMatchObject({ status: 'pending', stripe_session_id: session.id })
    expect(stripeExpireCalls).toEqual([])
  })

  it('a family checkout of one entry is kept too', async () => {
    const { parent, entries, session } = await familyEntry(1)

    await payNow(parent, entries[0])

    expect(await paymentOf(entries[0])).toMatchObject({ stripe_session_id: session.id })
    expect(stripeExpireCalls).toEqual([])
  })

  it('a withdrawal after Pay now closes the Pay now checkout', async () => {
    const { player, entry } = await singleEntry()
    const fresh = await payNow(player, entry)
    stripeExpireCalls.length = 0

    expect((await patched(player, entry, { withdrawn: true })).status).toBe(200)
    expect(stripeExpireCalls).toEqual([fresh.id])
  })

  it('a reprice after Pay now closes the Pay now checkout', async () => {
    const admin = await seedAdmin()
    const { player, entry } = await singleEntry()
    const fresh = await payNow(player, entry)
    stripeExpireCalls.length = 0

    expect((await patched(admin, entry, { section: 'Reserve' })).status).toBe(200)
    expect(stripeExpireCalls).toEqual([fresh.id])
  })
})

describe('a payment a manager records closes the entry\'s checkout', () => {
  it('when a director records the entry as paid at the door', async () => {
    const { tournamentId, entry, session } = await singleEntry()
    const td = await seedMember()
    await seedTournamentDirector(tournamentId, td)

    expect((await patched(td, entry, { paymentStatus: 'paid' })).status).toBe(200)
    expect(stripeExpireCalls).toEqual([session.id])
  })

  it('a family checkout another child still needs stays open', async () => {
    const admin = await seedAdmin()
    const { entries } = await familyEntry(2)

    expect((await patched(admin, entries[0], { paymentStatus: 'paid' })).status).toBe(200)
    expect(stripeExpireCalls).toEqual([])
  })
})

describe('two children of one family withdrawn by two requests', () => {
  it('one after the other: the family checkout is closed by the second', async () => {
    const { parent, entries, session } = await familyEntry(2)

    expect((await patched(parent, entries[0], { withdrawn: true })).status).toBe(200)
    expect((await patched(parent, entries[1], { withdrawn: true })).status).toBe(200)
    expect(stripeExpireCalls).toEqual([session.id])
  })

  it('at the same moment: the family checkout is still closed', async () => {
    const { parent, entries, session } = await familyEntry(2)

    const results = await Promise.all(entries.map((id) => patch(parent, id, { withdrawn: true })))
    await flushWaitUntil()

    expect(results.map((r) => r.status)).toEqual([200, 200])
    expect(stripeExpireCalls.length).toBeGreaterThan(0)
    expect(new Set(stripeExpireCalls)).toEqual(new Set([session.id]))
  })
})

describe('a request that loses the seat after making its checkout closes that checkout', () => {
  /** The checkouts no payment row carries: made, then never handed out. */
  const unwritten = async () => {
    const out: string[] = []
    for (const s of stripeSessions) {
      const row = await env.DB.prepare('SELECT 1 FROM payments WHERE stripe_session_id = ?').bind(s.id).first()
      if (!row) out.push(s.id)
    }
    return out
  }

  /**
   * Runs `request`, and while Stripe is making its checkout the event's places are taken by entries that count: an
   * unpaid online entry takes none, so this is how a paid request can lose its place between the count and the write.
   */
  const whileStripeAnswers = async <T>(tournamentId: string, places: number, request: () => Promise<T>): Promise<T> => {
    const underneath = globalThis.fetch
    let once = true
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const asked = new Request(input as RequestInfo, init)
      if (once && new URL(asked.url).pathname === '/v1/checkout/sessions' && asked.method === 'POST') {
        once = false
        for (let i = 0; i < places; i++) await seedRegistration({ tournamentId, memberId: await seedMember(), section: 'Open', paymentStatus: 'paid' })
      }
      return underneath(input, init)
    }) as typeof fetch
    try {
      return await request()
    } finally {
      globalThis.fetch = underneath
    }
  }

  it('one player against another for the last seat', async () => {
    const tournamentId = await seedTournament({ maxPlayers: 1, sections: SECTIONS })
    const a = await seedMember()

    const result = await whileStripeAnswers(tournamentId, 1, () =>
      invoke(registrationsPost, { method: 'POST', as: a, body: { tournamentId, section: 'Open' } }))
    await flushWaitUntil()

    expect(result.status).toBe(400)
    expect(stripeSessions).toHaveLength(1)
    const lost = await unwritten()
    expect(lost).toHaveLength(1)
    expect(stripeExpireCalls).toEqual(lost)
  })

  it('one family against another for the last two seats', async () => {
    const tournamentId = await seedTournament({ maxPlayers: 2, sections: SECTIONS })
    const parent = await seedMember()
    const kids = [await seedMember(), await seedMember()]
    await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id IN (?, ?)').bind(parent, ...kids).run()

    const result = await whileStripeAnswers(tournamentId, 2, () => invoke(batchPost, {
      method: 'POST', as: parent,
      body: { tournamentId, entries: kids.map((memberId) => ({ memberId, section: 'Open' })) },
    }))
    await flushWaitUntil()

    expect(result.status).toBe(400)
    expect(await result.json()).toEqual({ error: 'This tournament is full' })
    const lost = await unwritten()
    expect(lost).toHaveLength(1)
    expect(stripeExpireCalls).toEqual(lost)
  })

  it('a request that wins its seat closes nothing', async () => {
    await singleEntry()
    await flushWaitUntil()
    expect(stripeExpireCalls).toEqual([])
  })

  it('Pay now on an entry removed while Stripe made the checkout', async () => {
    const { player, entry, session } = await singleEntry()
    const underneath = globalThis.fetch
    let removeOnce = true
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input as RequestInfo, init)
      if (removeOnce && new URL(request.url).pathname === '/v1/checkout/sessions' && request.method === 'POST') {
        removeOnce = false
        await env.DB.prepare('DELETE FROM registrations WHERE id = ?').bind(entry).run()
      }
      return underneath(input, init)
    }) as typeof fetch
    try {
      const pay = await invoke(payPost, { method: 'POST', as: player, params: { id: entry } })
      await flushWaitUntil()
      expect(pay.status).toBe(409)
      expect((await pay.json<{ error: string }>()).error).toBe(ENTRY_GONE)
    } finally {
      globalThis.fetch = underneath
    }
    const made = stripeSessions.at(-1)!
    expect(made.id).not.toBe(session.id)
    expect(stripeExpireCalls).toEqual([made.id])
  })
})

describe('Stripe not closing a checkout never fails the request', () => {
  it('a server error is logged in one plain line, and the withdrawal stands', async () => {
    const { player, entry, session } = await singleEntry()
    stripeBehavior.expireAnswer = 'error'
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const res = await patched(player, entry, { withdrawn: true })

    expect(res.status).toBe(200)
    expect(await withdrawnAt(entry)).not.toBeNull()
    expect(stripeExpireCalls).toEqual([session.id])
    const lines = warn.mock.calls.filter((c) => c[0] === CHECKOUT_EXPIRE_FAILED_LOG)
    expect(lines).toHaveLength(1)
    expect(lines[0][1]).toEqual({ sessionId: session.id, status: 500, code: null })
    // The line carries no key.
    expect(JSON.stringify(warn.mock.calls)).not.toContain(String(env.STRIPE_SECRET_KEY))
  })

  it('a request to Stripe that throws is logged the same way, and the withdrawal stands', async () => {
    const { player, entry, session } = await singleEntry()
    stripeBehavior.expireAnswer = 'throw'
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const res = await patched(player, entry, { withdrawn: true })

    expect(res.status).toBe(200)
    expect(await withdrawnAt(entry)).not.toBeNull()
    expect(stripeExpireCalls).toEqual([session.id])
    const lines = warn.mock.calls.filter((c) => c[0] === CHECKOUT_EXPIRE_FAILED_LOG)
    expect(lines).toHaveLength(1)
    expect(lines[0][1]).toMatchObject({ sessionId: session.id, status: null })
  })

  it('Stripe being unreachable is the same: the move stands', async () => {
    const admin = await seedAdmin()
    const { entry } = await singleEntry()
    stripeBehavior.succeed = false
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    const res = await patched(admin, entry, { section: 'Reserve' })

    expect(res.status).toBe(200)
    expect(await paymentOf(entry)).toMatchObject({ amount: 20, status: 'pending' })
    expect(stripeExpireCalls).toHaveLength(1)
  })

  it('a checkout Stripe says is no longer open is fine, and nothing is logged', async () => {
    const { player, entry, session } = await singleEntry()
    stripeBehavior.expireAnswer = 'not_open'
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    expect((await patched(player, entry, { withdrawn: true })).status).toBe(200)
    expect(stripeExpireCalls).toEqual([session.id])
    expect(warn.mock.calls.filter((c) => c[0] === CHECKOUT_EXPIRE_FAILED_LOG)).toEqual([])
  })
})
