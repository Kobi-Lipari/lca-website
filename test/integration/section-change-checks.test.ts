// test/integration/section-change-checks.test.ts
// Moving an entry to another section (PATCH /api/registrations/[id]).
// A player, or a parent for their child, meets the new section's rules as a
// new entry does; a director or an LCA admin can still place anyone by hand.
// Once registration has closed, a player or parent can no longer move the
// entry, as a new entry is refused then; a director or an LCA admin still can.
// And an entry whose fee sits on a family checkout that can still be paid
// keeps that fee until the checkout is paid or can no longer be.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from 'cloudflare:test'
import { emailOutbox, flushWaitUntil, invoke, resetHarness, signStripePayload, stripeSessions } from './harness'
import { seedAdmin, seedMember, seedRegistration, seedTournament, seedTournamentDirector } from './factories'

import { madeByFamilyCheckout, onRequestPatch as registrationPatch } from '../../functions/api/registrations/[id]'
import { onRequestPost as registrationsPost } from '../../functions/api/registrations'
import { onRequestPost as payPost } from '../../functions/api/registrations/[id]/pay'
import { onRequestPost as batchPost } from '../../functions/api/registrations/batch'
import { onRequestPost as walkInsPost } from '../../functions/api/admin/tournaments/[id]/walk-ins'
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

const RATED_SECTIONS = [{ name: 'Open', entryFee: 30 }, { name: 'U1200', entryFee: 15 }, { name: 'K-5', entryFee: 10 }]

type EntryState = { section: string; section_id: string | null; grade: string | null; amount: number | null; payment_status: string }

const entryState = (reg: string) => env.DB.prepare(
  `SELECT r.section, r.section_id, r.grade, r.payment_status, p.amount
     FROM registrations r LEFT JOIN payments p ON p.reference_id = r.id AND p.type = 'tournament'
    WHERE r.id = ?`,
).bind(reg).first<EntryState>()

/** An entry in Open with its pending payment of $30, and the grade range confirmed at entry when given. */
async function pendingEntry(tournamentId: string, memberId: string, grade: string | null = null) {
  const reg = await seedRegistration({ tournamentId, memberId, section: 'Open', paymentStatus: 'pending' })
  await env.DB.prepare('UPDATE registrations SET grade = ? WHERE id = ?').bind(grade, reg).run()
  await env.DB.prepare(`INSERT INTO payments (id, member_id, amount, type, reference_id, status) VALUES (?, ?, 30, 'tournament', ?, 'pending')`)
    .bind(`pay-${reg}`, memberId, reg).run()
  return reg
}

async function addChild(parent: string, uscfRating: number | null) {
  const kid = await seedMember({ uscfRating })
  await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(parent, kid).run()
  return kid
}

const move = (as: string, reg: string, section: string) =>
  invoke(registrationPatch, { method: 'PATCH', as, params: { id: reg }, body: { section } })

describe('a player moving their own entry meets the new section rules', () => {
  it('refuses a section above the rating on file, in plain words, and changes nothing', async () => {
    const tournamentId = await seedTournament({ sections: RATED_SECTIONS })
    const player = await seedMember({ uscfRating: 1500 })
    const reg = await pendingEntry(tournamentId, player)
    const before = await entryState(reg)

    const res = await move(player, reg, 'U1200')
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'U1200 is for players rated under 1200; the rating on file is 1500.' })
    expect(await entryState(reg)).toEqual(before)
    expect(before).toMatchObject({ section: 'Open', amount: 30 })
  })

  it('refuses a grade section when no grade range was confirmed for the entry', async () => {
    const tournamentId = await seedTournament({ sections: RATED_SECTIONS })
    const player = await seedMember()
    const reg = await pendingEntry(tournamentId, player)
    const before = await entryState(reg)

    const res = await move(player, reg, 'K-5')
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'K-5 is for players in 5th grade or below. Ask the tournament director to move the player.' })
    expect(await entryState(reg)).toEqual(before)
  })

  it('moves an eligible player and reprices the pending payment', async () => {
    const tournamentId = await seedTournament({ sections: RATED_SECTIONS })
    const player = await seedMember({ uscfRating: 1000 })
    const reg = await pendingEntry(tournamentId, player)

    const res = await move(player, reg, 'U1200')
    expect(res.status).toBe(200)
    expect(await entryState(reg)).toMatchObject({ section: 'U1200', amount: 15 })
  })

  it('reads the grade range confirmed at entry for a grade section', async () => {
    const tournamentId = await seedTournament({ sections: RATED_SECTIONS })
    const player = await seedMember()
    const reg = await pendingEntry(tournamentId, player, '0-4')

    const res = await move(player, reg, 'K-5')
    expect(res.status).toBe(200)
    expect(await entryState(reg)).toMatchObject({ section: 'K-5', grade: '0-4', amount: 10 })
  })
})

describe('a parent moving their child’s entry meets the same rules', () => {
  it('refuses a section the child is rated above, and changes nothing', async () => {
    const tournamentId = await seedTournament({ sections: RATED_SECTIONS })
    const parent = await seedMember()
    const kid = await addChild(parent, 1350)
    const reg = await pendingEntry(tournamentId, kid)
    const before = await entryState(reg)

    const res = await move(parent, reg, 'U1200')
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'U1200 is for players rated under 1200; the rating on file is 1350.' })
    expect(await entryState(reg)).toEqual(before)
  })

  it('moves a child who meets the rules', async () => {
    const tournamentId = await seedTournament({ sections: RATED_SECTIONS })
    const parent = await seedMember()
    const kid = await addChild(parent, 900)
    const reg = await pendingEntry(tournamentId, kid)

    const res = await move(parent, reg, 'U1200')
    expect(res.status).toBe(200)
    expect(await entryState(reg)).toMatchObject({ section: 'U1200', amount: 15 })
  })

  it('a stranger cannot move the entry at all', async () => {
    const tournamentId = await seedTournament({ sections: RATED_SECTIONS })
    const parent = await seedMember()
    const kid = await addChild(parent, 900)
    const reg = await pendingEntry(tournamentId, kid)
    const before = await entryState(reg)

    const res = await move(await seedMember(), reg, 'U1200')
    expect(res.status).toBe(403)
    expect(await entryState(reg)).toEqual(before)
  })
})

describe('directors and LCA admins still place a player by hand', () => {
  it('a director of this event moves a player into a section the rules would refuse', async () => {
    const tournamentId = await seedTournament({ sections: RATED_SECTIONS })
    const td = await seedMember()
    await seedTournamentDirector(tournamentId, td)
    const player = await seedMember({ uscfRating: 1500 })
    const reg = await pendingEntry(tournamentId, player)

    const res = await move(td, reg, 'U1200')
    expect(res.status).toBe(200)
    expect(await entryState(reg)).toMatchObject({ section: 'U1200', amount: 15 })
  })

  it('an LCA admin does too, and a director of another event cannot', async () => {
    const tournamentId = await seedTournament({ sections: RATED_SECTIONS })
    const otherTd = await seedMember()
    await seedTournamentDirector(await seedTournament(), otherTd)
    const player = await seedMember()
    const reg = await pendingEntry(tournamentId, player)

    expect((await move(otherTd, reg, 'K-5')).status).toBe(403)
    expect(await entryState(reg)).toMatchObject({ section: 'Open', amount: 30 })

    const res = await move(await seedAdmin(), reg, 'K-5')
    expect(res.status).toBe(200)
    expect(await entryState(reg)).toMatchObject({ section: 'K-5', amount: 10 })
  })

  it('a player who directs this event can place their own entry by hand', async () => {
    const tournamentId = await seedTournament({ sections: RATED_SECTIONS })
    const player = await seedMember({ uscfRating: 1500 })
    await seedTournamentDirector(tournamentId, player)
    const reg = await pendingEntry(tournamentId, player)

    expect((await move(player, reg, 'U1200')).status).toBe(200)
  })
})

describe('once registration has closed, only a director or an LCA admin moves an entry', () => {
  const CLOSED_MOVE = 'Registration is closed for this tournament, so the section cannot be changed online now. Ask the tournament director to move the player.'

  it('refuses a player moving their own entry when the director has closed registration, and changes nothing', async () => {
    const tournamentId = await seedTournament({ sections: RATED_SECTIONS, registrationStatus: 'closed' })
    const player = await seedMember({ uscfRating: 1000 })
    const reg = await pendingEntry(tournamentId, player)
    const before = await entryState(reg)

    const res = await move(player, reg, 'U1200')
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: CLOSED_MOVE })
    expect(await entryState(reg)).toEqual(before)
    expect(before).toMatchObject({ section: 'Open', amount: 30 })
  })

  it('refuses it too once the closing time has passed, before any job has closed it', async () => {
    const tournamentId = await seedTournament({ sections: RATED_SECTIONS, registrationClosesAt: '2020-01-01T00:00' })
    const player = await seedMember({ uscfRating: 1000 })
    const reg = await pendingEntry(tournamentId, player)
    const before = await entryState(reg)

    const res = await move(player, reg, 'U1200')
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: CLOSED_MOVE })
    expect(await entryState(reg)).toEqual(before)
  })

  it('refuses a parent moving their child’s entry, and changes nothing', async () => {
    const tournamentId = await seedTournament({ sections: RATED_SECTIONS, registrationStatus: 'closed' })
    const parent = await seedMember()
    const kid = await addChild(parent, 900)
    const reg = await pendingEntry(tournamentId, kid)
    const before = await entryState(reg)

    const res = await move(parent, reg, 'U1200')
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: CLOSED_MOVE })
    expect(await entryState(reg)).toEqual(before)
  })

  it('lets the player and the parent move while registration is still open', async () => {
    const tournamentId = await seedTournament({ sections: RATED_SECTIONS, registrationClosesAt: '2099-01-01T00:00' })
    const player = await seedMember({ uscfRating: 1000 })
    const own = await pendingEntry(tournamentId, player)
    const parent = await seedMember()
    const kid = await addChild(parent, 900)
    const child = await pendingEntry(tournamentId, kid)

    expect((await move(player, own, 'U1200')).status).toBe(200)
    expect(await entryState(own)).toMatchObject({ section: 'U1200', amount: 15 })
    expect((await move(parent, child, 'U1200')).status).toBe(200)
    expect(await entryState(child)).toMatchObject({ section: 'U1200', amount: 15 })
  })

  it('a director of this event and an LCA admin can still move entries after it closes', async () => {
    const tournamentId = await seedTournament({ sections: RATED_SECTIONS, registrationStatus: 'closed', registrationClosesAt: '2020-01-01T00:00' })
    const td = await seedMember()
    await seedTournamentDirector(tournamentId, td)
    const first = await pendingEntry(tournamentId, await seedMember({ uscfRating: 1000 }))
    const second = await pendingEntry(tournamentId, await seedMember())

    const byDirector = await move(td, first, 'U1200')
    expect(byDirector.status).toBe(200)
    expect(await entryState(first)).toMatchObject({ section: 'U1200', amount: 15 })

    const byAdmin = await move(await seedAdmin(), second, 'K-5')
    expect(byAdmin.status).toBe(200)
    expect(await entryState(second)).toMatchObject({ section: 'K-5', amount: 10 })
  })
})

describe('an entry on a family checkout keeps its fee while that checkout can be paid', () => {
  beforeEach(() => {
    flags.on = false
  })

  const FAMILY_SECTIONS = [{ name: 'Open', entryFee: 30 }, { name: 'Reserve', entryFee: 15 }, { name: 'Side', entryFee: 30 }, { name: 'Free', entryFee: 0 }]

  /** A parent enters two children in Open, $30 each, in one checkout of $60. */
  async function familyCheckout() {
    const tournamentId = await seedTournament({ sections: FAMILY_SECTIONS })
    const parent = await seedMember()
    const a = await addChild(parent, null)
    const b = await addChild(parent, null)
    const res = await invoke(batchPost, {
      method: 'POST', as: parent,
      body: { tournamentId, entries: [{ memberId: a, section: 'Open' }, { memberId: b, section: 'Open' }] },
    })
    expect(res.status).toBe(201)
    const { registrations } = await res.json<{ registrations: Array<{ id: string; memberId: string }> }>()
    const session = stripeSessions.at(-1)!
    expect(session.lineItems.map((l) => l.amountCents)).toEqual([3000, 3000])
    const regA = registrations.find((r) => r.memberId === a)!.id
    const regB = registrations.find((r) => r.memberId === b)!.id
    return { tournamentId, parent, regA, regB, session }
  }

  async function payCheckout(session: { id: string; metadata: Record<string, string> }) {
    const rawBody = JSON.stringify({
      type: 'checkout.session.completed',
      data: { object: { payment_status: 'paid', id: session.id, payment_intent: `pi_family_example_${session.id}`, metadata: session.metadata } },
    })
    const res = await invoke(webhookPost, { method: 'POST', rawBody, headers: { 'stripe-signature': await signStripePayload(rawBody) } })
    expect(res.status).toBe(200)
  }

  const sessionOf = async (reg: string) =>
    (await env.DB.prepare(`SELECT stripe_session_id FROM payments WHERE reference_id = ?`).bind(reg).first<{ stripe_session_id: string | null }>())?.stripe_session_id

  it('refuses the parent a move that would change the fee, and changes nothing', async () => {
    const { parent, regA, session } = await familyCheckout()
    const before = await entryState(regA)

    const res = await move(parent, regA, 'Reserve')
    expect(res.status).toBe(409)
    expect((await res.json<{ error: string }>()).error).toMatch(
      /^This entry's \$30 fee is part of a family checkout that can still be paid, so the fee cannot change yet\. Pay that checkout first, or the section can change after [A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d{2} [AP]M\.$/,
    )
    expect(await entryState(regA)).toEqual(before)
    expect(before).toMatchObject({ section: 'Open', amount: 30, payment_status: 'pending' })
    expect(await sessionOf(regA)).toBe(session.id)
  })

  it('lets a director or an LCA admin move the entry, leaving the fee as it was and saying so', async () => {
    const { tournamentId, regA, regB, session } = await familyCheckout()
    const td = await seedMember()
    await seedTournamentDirector(tournamentId, td)

    for (const [who, reg] of [[td, regA], [await seedAdmin(), regB]] as const) {
      const res = await move(who, reg, 'Reserve')
      expect(res.status).toBe(200)
      expect((await res.json<{ feeNote: string | null }>()).feeNote)
        .toBe('Fee left at $30 because a family checkout for this entry can still be paid. Settle any difference by hand.')
      expect(await entryState(reg)).toMatchObject({ section: 'Reserve', amount: 30, payment_status: 'pending' })
      expect(await sessionOf(reg)).toBe(session.id)
    }

    // Paying the family checkout then settles both entries at the $30 each that it charged.
    await payCheckout(session)
    expect(await entryState(regA)).toMatchObject({ section: 'Reserve', amount: 30, payment_status: 'paid' })
    expect(await entryState(regB)).toMatchObject({ section: 'Reserve', amount: 30, payment_status: 'paid' })
  })

  it('a director moving such an entry into a free section leaves it unpaid and sends no confirmation', async () => {
    const { tournamentId, regA, session } = await familyCheckout()
    const td = await seedMember()
    await seedTournamentDirector(tournamentId, td)
    await flushWaitUntil()
    const mailBefore = emailOutbox.length

    const res = await move(td, regA, 'Free')
    expect(res.status).toBe(200)
    expect((await res.json<{ feeNote: string | null }>()).feeNote)
      .toBe('Fee left at $30 because a family checkout for this entry can still be paid. Settle any difference by hand.')
    await flushWaitUntil()
    expect(emailOutbox.length).toBe(mailBefore)
    expect(await entryState(regA)).toMatchObject({ section: 'Free', amount: 30, payment_status: 'pending' })
    const row = await env.DB.prepare(`SELECT status FROM payments WHERE reference_id = ?`).bind(regA).first<{ status: string }>()
    expect(row?.status).toBe('pending')
    expect(await sessionOf(regA)).toBe(session.id)
  })

  describe('on a fixed clock', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-12-05T02:00:00Z'))
    })
    afterEach(() => {
      vi.useRealTimers()
    })

    it('tells the parent when the hold ends, in Louisiana time', async () => {
      const { parent, regA, session } = await familyCheckout()
      // The checkout began at 7:00 PM on Fri, Dec 4 in Louisiana; the hold lasts three days.
      await env.DB.prepare(`UPDATE payments SET created_at = '2026-12-05 01:00:00', checkout_at = '2026-12-05 01:00:02' WHERE stripe_session_id = ?`)
        .bind(session.id).run()

      const res = await move(parent, regA, 'Reserve')
      expect(res.status).toBe(409)
      expect(await res.json()).toEqual({
        error: "This entry's $30 fee is part of a family checkout that can still be paid, so the fee cannot change yet. Pay that checkout first, or the section can change after Mon, Dec 7, 7:00 PM.",
      })
    })
  })

  it('paying the family checkout then settles each entry at the fee that was charged', async () => {
    const { parent, regA, regB, session } = await familyCheckout()
    expect((await move(parent, regA, 'Reserve')).status).toBe(409)

    await payCheckout(session)

    const charged = session.lineItems.reduce((sum, l) => sum + l.amountCents, 0) / 100
    const a = await entryState(regA)
    const b = await entryState(regB)
    expect(a).toMatchObject({ section: 'Open', payment_status: 'paid', amount: 30 })
    expect(b).toMatchObject({ section: 'Open', payment_status: 'paid', amount: 30 })
    // What the site records as paid is exactly what the checkout charged.
    expect(a!.amount! + b!.amount!).toBe(charged)

    // Once paid, the parent may not move it to a section with another fee:
    // the difference would be left with no one to settle it.
    const later = await move(parent, regA, 'Reserve')
    expect(later.status).toBe(409)
    expect(await later.json()).toEqual({
      error: "This entry is already paid at $30, and that section's fee is $15. Ask the tournament director to move the player and settle the difference.",
    })
    expect(await entryState(regA)).toMatchObject({ section: 'Open', payment_status: 'paid', amount: 30 })

    // An LCA admin moves it, and is told what is left to settle.
    const moved = await move(await seedAdmin(), regA, 'Reserve')
    expect(moved.status).toBe(200)
    expect((await moved.json<{ feeNote: string | null }>()).feeNote)
      .toBe('Entry fee changed from $30 to $15 after the entry was settled. $15 is to be refunded in the Stripe dashboard or kept by agreement. The organizers were told.')
    expect(await entryState(regA)).toMatchObject({ section: 'Reserve', payment_status: 'paid', amount: 30 })
  })

  it('a move at the same fee is not held back', async () => {
    const { parent, regA, session } = await familyCheckout()
    const res = await move(parent, regA, 'Side')
    expect(res.status).toBe(200)
    expect(await entryState(regA)).toMatchObject({ section: 'Side', amount: 30, payment_status: 'pending' })
    expect(await sessionOf(regA)).toBe(session.id)
  })

  it('holds the fee on a family checkout of one paid entry too, and paying it settles that fee', async () => {
    const tournamentId = await seedTournament({ sections: FAMILY_SECTIONS })
    const parent = await seedMember()
    const kid = await addChild(parent, null)
    const res = await invoke(batchPost, {
      method: 'POST', as: parent, body: { tournamentId, entries: [{ memberId: kid, section: 'Open' }] },
    })
    expect(res.status).toBe(201)
    const [{ id: reg }] = (await res.json<{ registrations: Array<{ id: string }> }>()).registrations
    const session = stripeSessions.at(-1)!
    expect(session.metadata.type).toBe('tournament_batch')
    const shared = await env.DB.prepare('SELECT COUNT(*) AS n FROM payments WHERE stripe_session_id = ?').bind(session.id).first<{ n: number }>()
    expect(shared?.n).toBe(1)

    const refused = await move(parent, reg, 'Reserve')
    expect(refused.status).toBe(409)
    expect((await refused.json<{ error: string }>()).error).toMatch(/^This entry's \$30 fee is part of a family checkout/)
    expect(await entryState(reg)).toMatchObject({ section: 'Open', amount: 30, payment_status: 'pending' })

    await payCheckout(session)
    expect(await entryState(reg)).toMatchObject({ section: 'Open', amount: 30, payment_status: 'paid' })
  })

  it('a one-entry family checkout still holds the fee after Pay now; a director moves it with the fee left', async () => {
    const tournamentId = await seedTournament({ sections: FAMILY_SECTIONS })
    const parent = await seedMember()
    const kid = await addChild(parent, null)
    const res = await invoke(batchPost, {
      method: 'POST', as: parent, body: { tournamentId, entries: [{ memberId: kid, section: 'Open' }] },
    })
    const [{ id: reg }] = (await res.json<{ registrations: Array<{ id: string }> }>()).registrations
    // The family checkout began an hour ago.
    await env.DB.prepare(`UPDATE payments SET created_at = datetime('now', '-1 hour'), checkout_at = datetime('now', '-1 hour') WHERE reference_id = ?`)
      .bind(reg).run()

    const pay = await invoke(payPost, { method: 'POST', as: parent, params: { id: reg } })
    expect(pay.status).toBe(200)

    const refused = await move(parent, reg, 'Reserve')
    expect(refused.status).toBe(409)
    expect((await refused.json<{ error: string }>()).error).toMatch(/^This entry's \$30 fee is part of a family checkout/)
    expect(await entryState(reg)).toMatchObject({ section: 'Open', amount: 30, payment_status: 'pending' })

    const td = await seedMember()
    await seedTournamentDirector(tournamentId, td)
    const moved = await move(td, reg, 'Reserve')
    expect(moved.status).toBe(200)
    expect((await moved.json<{ feeNote: string | null }>()).feeNote)
      .toBe('Fee left at $30 because a family checkout for this entry can still be paid. Settle any difference by hand.')
    expect(await entryState(reg)).toMatchObject({ section: 'Reserve', amount: 30, payment_status: 'pending' })
  })

  it('tells a family checkout entry from a single entry and a walk-in by the id each writer gives', async () => {
    const tournamentId = await seedTournament({ sections: FAMILY_SECTIONS })
    const parent = await seedMember()
    const kid = await addChild(parent, null)
    const family = await invoke(batchPost, {
      method: 'POST', as: parent, body: { tournamentId, entries: [{ memberId: kid, section: 'Open' }] },
    })
    const [{ id: familyId }] = (await family.json<{ registrations: Array<{ id: string }> }>()).registrations

    const single = await invoke(registrationsPost, { method: 'POST', as: await seedMember(), body: { tournamentId, section: 'Open' } })
    expect(single.status).toBe(201)
    const singleId = (await single.json<{ registration: { id: string } }>()).registration.id

    const walkIn = await invoke(walkInsPost, {
      method: 'POST', as: await seedAdmin(), params: { id: tournamentId },
      body: { fullName: 'Sample Walk In', section: 'Open', markPaid: false },
    })
    expect(walkIn.status).toBe(201)
    const walkInId = (await walkIn.json<{ registration: { id: string } }>()).registration.id

    expect(madeByFamilyCheckout(familyId, tournamentId)).toBe(true)
    expect(madeByFamilyCheckout(singleId, tournamentId)).toBe(false)
    expect(madeByFamilyCheckout(walkInId, tournamentId)).toBe(false)

    // The whole last part must be one digit from 0 to 8 and 4 hex characters.
    // An id with a 6-character random part after the time is not a family entry,
    // even when it starts with a digit, and neither is one for another event.
    expect(madeByFamilyCheckout('reg-tour-9-mabc12-0a1b2c', 'tour-9')).toBe(false)
    expect(madeByFamilyCheckout('reg-tour-9-mabc12-3f9e1d', 'tour-9')).toBe(false)
    expect(madeByFamilyCheckout('reg-tour-9-mabc12-0a1b2', 'tour-9')).toBe(true)
    expect(madeByFamilyCheckout('reg-tour-9-mabc12-9a1b2', 'tour-9')).toBe(false)
    expect(madeByFamilyCheckout('reg-tour-9-mabc12-0a1b2', 'tour-1')).toBe(false)
  })

  it('a family checkout started more than three days ago no longer holds the fee', async () => {
    const { parent, regA, session } = await familyCheckout()
    await env.DB.prepare(`UPDATE payments SET created_at = datetime('now', '-4 days') WHERE stripe_session_id = ?`).bind(session.id).run()

    const res = await move(parent, regA, 'Reserve')
    expect(res.status).toBe(200)
    expect(await entryState(regA)).toMatchObject({ section: 'Reserve', amount: 15, payment_status: 'pending' })
  })
})
