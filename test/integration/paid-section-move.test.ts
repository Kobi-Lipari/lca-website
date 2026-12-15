// test/integration/paid-section-move.test.ts
//
// Moving an entry that is already settled (PATCH /api/registrations/[id]).
// The fee is not repriced once paid, so a move to a section with another fee
// would leave the entry short, or leave money to give back, with no page that
// takes or returns the difference.
// - A player, or a parent for their child, is refused such a move, dearer or
//   cheaper, and nothing changes.
// - A move at the same fee still goes ahead.
// - A director or an LCA admin may make the move, which is the approval: the
//   answer says what is left to collect or refund, the organizers are emailed,
//   and the move is written in the activity log with both amounts.
// Every name and address is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { emailOutbox, flushWaitUntil, invoke, resetHarness } from './harness'
import { seedAdmin, seedMember, seedRegistration, seedTournament, seedTournamentDirector } from './factories'
import { onRequestPatch as registrationPatch } from '../../functions/api/registrations/[id]'

beforeEach(resetHarness)

const SECTIONS = [
  { name: 'Open', entryFee: 30 },
  { name: 'Premier', entryFee: 50 },
  { name: 'Reserve', entryFee: 15 },
  { name: 'Side', entryFee: 30 },
]

/** An entry paid by card at $30 in Open. */
async function paidEntry(fullName = 'Player One') {
  const tournamentId = await seedTournament({ name: 'Sample Open', sections: SECTIONS })
  const player = await seedMember({ fullName })
  const reg = await seedRegistration({ tournamentId, memberId: player, section: 'Open', paymentStatus: 'paid' })
  await env.DB.prepare(
    "INSERT INTO payments (id, member_id, amount, type, reference_id, status, stripe_payment_intent) VALUES (?, ?, 30, 'tournament', ?, 'completed', ?)",
  ).bind(`pay-${reg}`, player, reg, `pi_${reg}`).run()
  return { tournamentId, player, reg }
}

const move = (as: string, reg: string, section: string) =>
  invoke(registrationPatch, { method: 'PATCH', as, params: { id: reg }, body: { section } })

const state = (reg: string) => env.DB.prepare(
  "SELECT r.section, r.payment_status, p.amount, p.status FROM registrations r LEFT JOIN payments p ON p.reference_id = r.id WHERE r.id = ?",
).bind(reg).first()

const auditRows = (reg: string) => env.DB.prepare(
  "SELECT actor_id, detail FROM admin_audit_log WHERE action = 'payment_change' AND json_extract(detail, '$.registration_id') = ?",
).bind(reg).all<{ actor_id: string; detail: string }>()

describe('a player moving an entry already paid', () => {
  it('is refused a dearer section, and nothing changes', async () => {
    const { player, reg } = await paidEntry()
    const res = await move(player, reg, 'Premier')
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({
      error: "This entry is already paid at $30, and that section's fee is $50. Ask the tournament director to move the player and collect the difference.",
    })
    expect(await state(reg)).toEqual({ section: 'Open', payment_status: 'paid', amount: 30, status: 'completed' })
    expect((await auditRows(reg)).results).toEqual([])
  })

  it('is refused a cheaper section too', async () => {
    const { player, reg } = await paidEntry()
    const res = await move(player, reg, 'Reserve')
    expect(res.status).toBe(409)
    expect((await res.json<{ error: string }>()).error).toMatch(/settle the difference\.$/)
    expect(await state(reg)).toMatchObject({ section: 'Open' })
  })

  it('is refused for an entry marked paid by hand, with no card payment', async () => {
    const tournamentId = await seedTournament({ sections: SECTIONS })
    const player = await seedMember()
    const reg = await seedRegistration({ tournamentId, memberId: player, section: 'Open', paymentStatus: 'paid' })
    expect((await move(player, reg, 'Premier')).status).toBe(409)
  })

  it('may still move to a section at the same fee', async () => {
    const { player, reg } = await paidEntry()
    const res = await move(player, reg, 'Side')
    expect(res.status).toBe(200)
    expect((await res.json<{ feeNote: string | null }>()).feeNote).toBeNull()
    expect(await state(reg)).toEqual({ section: 'Side', payment_status: 'paid', amount: 30, status: 'completed' })
  })
})

describe('a director or an LCA admin moving an entry already paid', () => {
  it('moves it to a dearer section, says what to collect, tells the organizers and logs it', async () => {
    const { tournamentId, reg } = await paidEntry('Player Two')
    const td = await seedMember()
    await seedTournamentDirector(tournamentId, td)
    await flushWaitUntil()
    const mailBefore = emailOutbox.length

    const res = await move(td, reg, 'Premier')
    expect(res.status).toBe(200)
    expect((await res.json<{ feeNote: string | null }>()).feeNote).toBe(
      'Entry fee changed from $30 to $50 after the entry was settled. The player owes $20; collect it and record it by hand. The organizers were told.',
    )
    // The paid amount stays what was paid.
    expect(await state(reg)).toEqual({ section: 'Premier', payment_status: 'paid', amount: 30, status: 'completed' })

    await flushWaitUntil()
    const mail = emailOutbox.slice(mailBefore)
    expect(mail).toHaveLength(1)
    expect(mail[0].to).toContain('contact@louisianachess.org')
    expect(mail[0].subject).toBe('Section moved after payment: Player Two (Sample Open), $20 to collect')

    const log = (await auditRows(reg)).results
    expect(log).toHaveLength(1)
    expect(log[0].actor_id).toBe(td)
    expect(JSON.parse(log[0].detail)).toMatchObject({ kind: 'section_fee', from: 'Open, $30', to: 'Premier, $50', entry_payment: 'paid' })
  })

  it('moves it to a cheaper section and says the difference is to be refunded or kept', async () => {
    const { reg } = await paidEntry('Player Three')
    await flushWaitUntil()
    const mailBefore = emailOutbox.length
    const res = await move(await seedAdmin(), reg, 'Reserve')
    expect(res.status).toBe(200)
    expect((await res.json<{ feeNote: string | null }>()).feeNote).toBe(
      'Entry fee changed from $30 to $15 after the entry was settled. $15 is to be refunded in the Stripe dashboard or kept by agreement. The organizers were told.',
    )
    await flushWaitUntil()
    expect(emailOutbox.slice(mailBefore).map((m) => m.subject)).toEqual(['Section moved after payment: Player Three (Sample Open), $15 to refund'])
  })
})

describe('an unpaid entry', () => {
  it('a player\'s move still reprices it, and the change is logged', async () => {
    const tournamentId = await seedTournament({ sections: SECTIONS })
    const player = await seedMember()
    const reg = await seedRegistration({ tournamentId, memberId: player, section: 'Open', paymentStatus: 'pending' })
    await env.DB.prepare(
      "INSERT INTO payments (id, member_id, amount, type, reference_id, status) VALUES (?, ?, 30, 'tournament', ?, 'pending')",
    ).bind(`pay-${reg}`, player, reg).run()

    const res = await move(player, reg, 'Premier')
    expect(res.status).toBe(200)
    expect(await state(reg)).toEqual({ section: 'Premier', payment_status: 'pending', amount: 50, status: 'pending' })
    const log = (await auditRows(reg)).results
    expect(log.map((r) => JSON.parse(r.detail))).toEqual([expect.objectContaining({ from: 'Open, $30', to: 'Premier, $50', entry_payment: 'pending' })])
  })
})
