// test/integration/section-change.test.ts
//
// A player, or a parent for their child, moves an entry that is not paid yet
// to another section without asking the director (changeSection), through the
// real PATCH /api/registrations/:id on the D1 database built from the
// migrations. SECTION_CHANGE_ON is read through a getter on the mocked
// module. Stripe is the harness's: no real payment page is made, closed or
// read. Every person and event is made up.
//
// With the switch set:
// - A grade box ticked with the move lets a child into a grade section, and
//   the entry keeps the range that was ticked; a range that does not fit the
//   section, no range, and a range that is not one are refused as before.
// - A fee on a family payment page that is still open may change once that
//   page is closed and known to be unpaid: the page is closed first, the fee
//   is repriced, every unpaid entry on the page is taken off it, and the
//   answer says so. A notice for the closed page arriving later marks no
//   entry paid.
// - If the page turns out to be paid, or cannot be shown closed, nothing is
//   changed and the refusal says which.
// - A move to a free section settles the entry and closes the page.
// - A move at the same fee closes nothing.
// - Everything a move was already refused for is still refused: an entry
//   that is paid, a stranger, a closed registration, a player already
//   paired, a withdrawn entry, a section that is not one, a rating that does
//   not fit.
// - A director's move is as it was: the fee is left and the page stays open.
//
// With the switch unset the endpoint is as it was: a ticked grade box is not
// read, and the family payment page holds the fee.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FAMILY_PAGE_CLOSED, JUST_PAID, onRequestPatch as registrationPatch, PAGE_NOT_CLOSED } from '../../functions/api/registrations/[id]'
import { onRequestPost as batchPost } from '../../functions/api/registrations/batch'
import { onRequestPost as payPost } from '../../functions/api/registrations/[id]/pay'
import { onRequestPost as webhookPost } from '../../functions/api/stripe/webhook'
import { updateRegistrationResponseSchema } from '../../domain/contracts'
import { seedAdmin, seedMember, seedRegistration, seedTournament, seedTournamentDirector } from './factories'
import { expectContract, flushWaitUntil, invoke, resetHarness, signStripePayload, stripeBehavior, stripeExpireCalls, stripeSessionReads, stripeSessions } from './harness'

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

const SECTIONS = [
  { name: 'Open', entryFee: 30 },
  { name: 'Reserve', entryFee: 15 },
  { name: 'Side', entryFee: 30 },
  { name: 'Free', entryFee: 0 },
  { name: 'K-5', entryFee: 10, gradeMin: 0, gradeMax: 5 },
  { name: 'U1200', entryFee: 15, ratingMax: 1199 },
]

type EntryState = { section: string; grade: string | null; amount: number | null; payment_status: string; pay_status: string | null; session: string | null }
const entryState = (reg: string) => env.DB.prepare(
  `SELECT r.section, r.grade, r.payment_status, p.amount, p.status AS pay_status, p.stripe_session_id AS session
     FROM registrations r LEFT JOIN payments p ON p.reference_id = r.id AND p.type = 'tournament'
    WHERE r.id = ?`,
).bind(reg).first<EntryState>()

async function addChild(parent: string, uscfRating: number | null = null) {
  const kid = await seedMember({ uscfRating })
  await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(parent, kid).run()
  return kid
}

/** A single unpaid entry in Open at $30, with no payment page on record. */
async function pendingEntry(tournamentId: string, memberId: string, grade: string | null = null) {
  const reg = await seedRegistration({ tournamentId, memberId, section: 'Open', paymentStatus: 'pending' })
  await env.DB.prepare('UPDATE registrations SET grade = ? WHERE id = ?').bind(grade, reg).run()
  await env.DB.prepare(`INSERT INTO payments (id, member_id, amount, type, reference_id, status) VALUES (?, ?, 30, 'tournament', ?, 'pending')`)
    .bind(`pay-${reg}`, memberId, reg).run()
  return reg
}

/** A parent enters two children in Open, $30 each, on one payment page of $60, and leaves it unpaid. */
async function familyCheckout() {
  const tournamentId = await seedTournament({ sections: SECTIONS })
  const parent = await seedMember()
  const a = await addChild(parent)
  const b = await addChild(parent)
  const res = await invoke(batchPost, { method: 'POST', as: parent, body: { tournamentId, entries: [{ memberId: a, section: 'Open' }, { memberId: b, section: 'Open' }] } })
  expect(res.status).toBe(201)
  const { registrations } = await res.json<{ registrations: Array<{ id: string; memberId: string }> }>()
  const session = stripeSessions.at(-1)!
  return { tournamentId, parent, a, b, regA: registrations.find((r) => r.memberId === a)!.id, regB: registrations.find((r) => r.memberId === b)!.id, session }
}

const move = (as: string, reg: string, body: Record<string, unknown>) =>
  invoke(registrationPatch, { method: 'PATCH', as, params: { id: reg }, body })

async function payCheckout(session: { id: string; metadata: Record<string, string> }, amountCents?: number) {
  const rawBody = JSON.stringify({
    type: 'checkout.session.completed',
    data: { object: { payment_status: 'paid', ...(amountCents === undefined ? {} : { amount_total: amountCents }), id: session.id, payment_intent: `pi_family_example_${session.id}`, metadata: session.metadata } },
  })
  return invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) } })
}

describe('a grade box ticked with the move', () => {
  async function setUp(grade: string | null = null) {
    const tournamentId = await seedTournament({ sections: SECTIONS })
    const parent = await seedMember()
    const kid = await addChild(parent)
    return { parent, kid, reg: await pendingEntry(tournamentId, kid, grade) }
  }

  it('lets a parent move their child into a grade section, and keeps the range that was ticked', async () => {
    const { parent, reg } = await setUp()
    const res = await move(parent, reg, { section: 'K-5', gradeRange: '0-5' })
    expect(res.status).toBe(200)
    const body = await expectContract(res, updateRegistrationResponseSchema)
    expect(body.feeNote).toBe('The entry fee is now $10.')
    expect(await entryState(reg)).toMatchObject({ section: 'K-5', grade: '0-5', amount: 10, payment_status: 'pending' })
  })

  it('lets a player do the same for their own entry', async () => {
    const tournamentId = await seedTournament({ sections: SECTIONS })
    const player = await seedMember()
    const reg = await pendingEntry(tournamentId, player)
    expect((await move(player, reg, { section: 'K-5', gradeRange: '0-5' })).status).toBe(200)
    expect(await entryState(reg)).toMatchObject({ section: 'K-5', grade: '0-5', amount: 10 })
  })

  it('takes a narrower range than the section asks, as an entry does', async () => {
    const { parent, reg } = await setUp()
    expect((await move(parent, reg, { section: 'K-5', gradeRange: '0-3' })).status).toBe(200)
    expect(await entryState(reg)).toMatchObject({ section: 'K-5', grade: '0-3' })
  })

  it.each([
    ['a range the section does not hold', '6-8'],
    ['a range wider than the section', '0-8'],
    ['no range at all', undefined],
    ['an empty range', null],
    ['words that are no range', 'fifth'],
  ])('refuses %s, sends the parent to the director, and changes nothing', async (_name, gradeRange) => {
    const { parent, reg } = await setUp()
    const before = await entryState(reg)
    const res = await move(parent, reg, { section: 'K-5', gradeRange })
    expect(res.status).toBe(400)
    expect((await res.json<{ error: string }>()).error).toMatch(/Ask the tournament director to move the player\.$/)
    expect(await entryState(reg)).toEqual(before)
  })

  it('refuses a range that is not text before anything is read of the entry', async () => {
    const { parent, reg } = await setUp()
    const before = await entryState(reg)
    expect((await move(parent, reg, { section: 'K-5', gradeRange: 5 })).status).toBe(400)
    expect(await entryState(reg)).toEqual(before)
  })

  it('leaves the range confirmed at entry alone when the move needs none', async () => {
    const { parent, reg } = await setUp('0-8')
    expect((await move(parent, reg, { section: 'Reserve' })).status).toBe(200)
    expect(await entryState(reg)).toMatchObject({ section: 'Reserve', grade: '0-8', amount: 15 })
  })

  it('still refuses a section the rating on file does not fit, whatever box was ticked', async () => {
    const tournamentId = await seedTournament({ sections: SECTIONS })
    const parent = await seedMember()
    const kid = await addChild(parent, 1500)
    const reg = await pendingEntry(tournamentId, kid)
    const before = await entryState(reg)
    const res = await move(parent, reg, { section: 'U1200', gradeRange: '0-5' })
    expect(res.status).toBe(400)
    expect(await entryState(reg)).toEqual(before)
  })

  it('a ticked box does not let a stranger move the entry', async () => {
    const { reg } = await setUp()
    const before = await entryState(reg)
    expect((await move(await seedMember(), reg, { section: 'K-5', gradeRange: '0-5' })).status).toBe(403)
    expect(await entryState(reg)).toEqual(before)
  })
})

describe('a fee on a family payment page that is still open', () => {
  it('closes the page first, then changes the fee and takes every unpaid entry off the page', async () => {
    const { parent, regA, regB, session } = await familyCheckout()
    const res = await move(parent, regA, { section: 'Reserve' })
    expect(res.status).toBe(200)
    const body = await expectContract(res, updateRegistrationResponseSchema)
    expect(body.feeNote).toBe(`The entry fee is now $15. ${FAMILY_PAGE_CLOSED}`)
    expect(stripeExpireCalls).toContain(session.id)
    expect(await entryState(regA)).toMatchObject({ section: 'Reserve', amount: 15, payment_status: 'pending', pay_status: 'pending', session: null })
    // The other child's entry is as it was, but for the page it was on.
    expect(await entryState(regB)).toMatchObject({ section: 'Open', amount: 30, payment_status: 'pending', pay_status: 'pending', session: null })
  })

  it('then lets each entry be paid on a page of its own, at its own fee', async () => {
    const { parent, regA, regB } = await familyCheckout()
    await move(parent, regA, { section: 'Reserve' })
    for (const [reg, cents] of [[regA, 1500], [regB, 3000]] as const) {
      const pay = await invoke(payPost, { method: 'POST', as: parent, params: { id: reg } })
      expect(pay.status).toBe(200)
      expect(stripeSessions.at(-1)!.amountCents).toBe(cents)
    }
  })

  it('marks no entry paid if a notice for the closed page arrives afterwards: no row points at it any more', async () => {
    const { parent, regA, regB, session } = await familyCheckout()
    await move(parent, regA, { section: 'Reserve' })
    const res = await payCheckout(session)
    expect(res.status).toBe(200)
    await flushWaitUntil()
    // Stripe takes no payment on a closed page, so this notice cannot be real; even so, nothing is settled by it.
    expect(await entryState(regA)).toMatchObject({ section: 'Reserve', amount: 15, payment_status: 'pending', pay_status: 'pending' })
    expect(await entryState(regB)).toMatchObject({ section: 'Open', amount: 30, payment_status: 'pending', pay_status: 'pending' })
  })

  it('changes nothing when the page turns out to be paid, and says a payment went through', async () => {
    const { parent, regA, regB, session } = await familyCheckout()
    const before = [await entryState(regA), await entryState(regB)]
    stripeBehavior.expireAnswer = 'not_open'
    stripeBehavior.sessionPaymentStatus = 'paid'
    stripeBehavior.sessionStatus = 'complete'
    const res = await move(parent, regA, { section: 'Reserve' })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: JUST_PAID })
    expect(stripeSessionReads).toContain(session.id)
    expect([await entryState(regA), await entryState(regB)]).toEqual(before)
    expect(before[0]).toMatchObject({ section: 'Open', amount: 30, session: session.id })
  })

  it('goes ahead when the page had already lapsed with nothing paid', async () => {
    const { parent, regA } = await familyCheckout()
    stripeBehavior.expireAnswer = 'not_open'
    stripeBehavior.sessionPaymentStatus = 'unpaid'
    stripeBehavior.sessionStatus = 'expired'
    expect((await move(parent, regA, { section: 'Reserve' })).status).toBe(200)
    expect(await entryState(regA)).toMatchObject({ section: 'Reserve', amount: 15, session: null })
  })

  it.each([
    ['Stripe answers with an error', () => { stripeBehavior.expireAnswer = 'error' }],
    ['Stripe does not answer', () => { stripeBehavior.expireAnswer = 'throw' }],
    ['the page is not open but still reads as open and unpaid', () => { stripeBehavior.expireAnswer = 'not_open'; stripeBehavior.sessionPaymentStatus = 'unpaid'; stripeBehavior.sessionStatus = 'open' }],
  ])('changes nothing when %s, and says to try again or ask the director', async (_name, arrange) => {
    const { parent, regA, regB } = await familyCheckout()
    const before = [await entryState(regA), await entryState(regB)]
    arrange()
    const res = await move(parent, regA, { section: 'Reserve' })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: PAGE_NOT_CLOSED })
    expect([await entryState(regA), await entryState(regB)]).toEqual(before)
  })

  it('settles the entry when the new section is free, and closes the page', async () => {
    const { parent, regA, regB, session } = await familyCheckout()
    const res = await move(parent, regA, { section: 'Free' })
    expect(res.status).toBe(200)
    expect((await res.json<{ feeNote: string }>()).feeNote).toBe(`Nothing is due for this section, so the entry is confirmed. ${FAMILY_PAGE_CLOSED}`)
    expect(stripeExpireCalls).toContain(session.id)
    expect(await entryState(regA)).toMatchObject({ section: 'Free', amount: 0, payment_status: 'paid', pay_status: 'completed' })
    expect(await entryState(regB)).toMatchObject({ section: 'Open', amount: 30, payment_status: 'pending', session: null })
  })

  it('closes nothing for a move at the same fee', async () => {
    const { parent, regA, regB, session } = await familyCheckout()
    const res = await move(parent, regA, { section: 'Side' })
    expect(res.status).toBe(200)
    expect((await res.json<{ feeNote: string | null }>()).feeNote).toBeNull()
    await flushWaitUntil()
    expect(stripeExpireCalls).toEqual([])
    expect(await entryState(regA)).toMatchObject({ section: 'Side', amount: 30, session: session.id })
    expect(await entryState(regB)).toMatchObject({ section: 'Open', session: session.id })
  })

  it('a director\'s move is as it was: the fee is left, the page stays open, and nothing is closed', async () => {
    const { tournamentId, regA, session } = await familyCheckout()
    const td = await seedMember()
    await seedTournamentDirector(tournamentId, td)
    const res = await move(td, regA, { section: 'Reserve' })
    expect(res.status).toBe(200)
    expect((await res.json<{ feeNote: string }>()).feeNote).toBe('Fee left at $30 because a family checkout for this entry can still be paid. Settle any difference by hand.')
    await flushWaitUntil()
    expect(stripeExpireCalls).toEqual([])
    expect(await entryState(regA)).toMatchObject({ section: 'Reserve', amount: 30, session: session.id })
  })

  it('does not let a stranger close a family\'s payment page', async () => {
    const { regA, session } = await familyCheckout()
    const before = await entryState(regA)
    expect((await move(await seedMember(), regA, { section: 'Reserve' })).status).toBe(403)
    await flushWaitUntil()
    expect(stripeExpireCalls).toEqual([])
    expect(await entryState(regA)).toEqual(before)
    expect(before?.session).toBe(session.id)
  })
})

describe('a Pay now page opened while the entry was on a family page', () => {
  // The entry's row keeps the family checkout's id then, so the Pay now checkout is on record nowhere and the move
  // cannot close it. Paid afterwards at the old price, it settles the entry at its own fee and no higher, and the
  // rest is written down as an extra charge for the organizers to refund.
  it('records what was paid over the new fee as a charge of its own, never as the fee', async () => {
    const { parent, regA, session } = await familyCheckout()
    expect((await invoke(payPost, { method: 'POST', as: parent, params: { id: regA } })).status).toBe(200)
    const payNow = stripeSessions.at(-1)!
    expect(payNow.id).not.toBe(session.id)

    expect((await move(parent, regA, { section: 'Reserve' })).status).toBe(200)
    expect((await payCheckout(payNow, 3000)).status).toBe(200)

    expect(await entryState(regA)).toMatchObject({ section: 'Reserve', amount: 15, payment_status: 'paid', pay_status: 'completed' })
    const extra = await env.DB.prepare('SELECT amount, status FROM payments WHERE reference_id = ?').bind(`extra:${regA}`).all()
    expect(extra.results).toEqual([{ amount: 15, status: 'completed' }])
  })
})

describe('what a move is still refused for', () => {
  it('an entry that is paid, to a section with another fee', async () => {
    const tournamentId = await seedTournament({ sections: SECTIONS })
    const player = await seedMember()
    const reg = await seedRegistration({ tournamentId, memberId: player, section: 'Open', paymentStatus: 'paid' })
    await env.DB.prepare(`INSERT INTO payments (id, member_id, amount, type, reference_id, status) VALUES (?, ?, 30, 'tournament', ?, 'completed')`).bind(`pay-${reg}`, player, reg).run()
    const res = await move(player, reg, { section: 'Reserve' })
    expect(res.status).toBe(409)
    expect((await res.json<{ error: string }>()).error).toMatch(/^This entry is already paid at \$30/)
    expect(await entryState(reg)).toMatchObject({ section: 'Open', amount: 30, payment_status: 'paid' })
  })

  it('a closed registration', async () => {
    const tournamentId = await seedTournament({ sections: SECTIONS, registrationStatus: 'closed' })
    const player = await seedMember()
    const reg = await pendingEntry(tournamentId, player)
    const res = await move(player, reg, { section: 'K-5', gradeRange: '0-5' })
    expect(res.status).toBe(400)
    expect((await res.json<{ error: string }>()).error).toMatch(/^Registration is closed for this tournament/)
    expect(await entryState(reg)).toMatchObject({ section: 'Open', amount: 30 })
  })

  it('a player who has been paired', async () => {
    const tournamentId = await seedTournament({ sections: SECTIONS })
    const player = await seedMember()
    const reg = await pendingEntry(tournamentId, player)
    await env.DB.prepare(`INSERT INTO tournament_games (id, tournament_id, round, board, section, white_member_id, black_member_id) VALUES ('g-made-up-1', ?, 1, 1, 'Open', ?, NULL)`).bind(tournamentId, player).run()
    const res = await move(player, reg, { section: 'Reserve' })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'This player has already been paired and cannot change sections' })
    expect(await entryState(reg)).toMatchObject({ section: 'Open', amount: 30 })
  })

  it('a withdrawn entry, and a section that is not one', async () => {
    const tournamentId = await seedTournament({ sections: SECTIONS })
    const player = await seedMember()
    const reg = await pendingEntry(tournamentId, player)
    expect((await move(player, reg, { section: 'No such section' })).status).toBe(400)
    await env.DB.prepare(`UPDATE registrations SET withdrawn_at = datetime('now') WHERE id = ?`).bind(reg).run()
    expect((await move(player, reg, { section: 'Reserve' })).status).toBe(400)
    expect(await entryState(reg)).toMatchObject({ section: 'Open', amount: 30 })
  })

  it('an LCA admin acting as themselves on someone else\'s entry is a manager\'s move, not a player\'s: no page is closed', async () => {
    const { regA, session } = await familyCheckout()
    const res = await move(await seedAdmin(), regA, { section: 'Reserve' })
    expect(res.status).toBe(200)
    await flushWaitUntil()
    expect(stripeExpireCalls).toEqual([])
    expect(await entryState(regA)).toMatchObject({ section: 'Reserve', amount: 30, session: session.id })
  })
})

describe('with the switch unset', () => {
  beforeEach(() => {
    flags.on = false
  })

  it('does not read a ticked grade box: a grade section still sends the parent to the director', async () => {
    const tournamentId = await seedTournament({ sections: SECTIONS })
    const parent = await seedMember()
    const kid = await addChild(parent)
    const reg = await pendingEntry(tournamentId, kid)
    const res = await move(parent, reg, { section: 'K-5', gradeRange: '0-5' })
    expect(res.status).toBe(400)
    expect(await entryState(reg)).toMatchObject({ section: 'Open', grade: null, amount: 30 })
  })

  it('holds the fee on a family payment page, closes nothing, and says when the hold ends', async () => {
    const { parent, regA, session } = await familyCheckout()
    const res = await move(parent, regA, { section: 'Reserve' })
    expect(res.status).toBe(409)
    expect((await res.json<{ error: string }>()).error).toMatch(/^This entry's \$30 fee is part of a family checkout that can still be paid/)
    await flushWaitUntil()
    expect(stripeExpireCalls).toEqual([])
    expect(await entryState(regA)).toMatchObject({ section: 'Open', amount: 30, session: session.id })
  })

  it('says nothing new about the fee after a plain move', async () => {
    const tournamentId = await seedTournament({ sections: SECTIONS })
    const player = await seedMember()
    const reg = await pendingEntry(tournamentId, player)
    const res = await move(player, reg, { section: 'Reserve' })
    expect(res.status).toBe(200)
    expect((await res.json<{ feeNote: string | null }>()).feeNote).toBeNull()
  })
})
