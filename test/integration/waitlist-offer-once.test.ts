// test/integration/waitlist-offer-once.test.ts
//
// A spot offered from the waitlist (POST /api/admin/tournaments/[id]/waitlist)
// is offered once. Two presses at once, by one director or two, used to send
// the player two "A spot opened" emails and write two activity rows. Every
// event, person and address is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPost as waitlistPost } from '../../functions/api/admin/tournaments/[id]/waitlist'
import { onRequestPost as register } from '../../functions/api/registrations'
import { seedAdmin, seedMember, seedRegistration, seedTournament, seedTournamentDirector } from './factories'
import { emailOutbox, invoke, resetHarness } from './harness'

beforeEach(() => resetHarness())

/** A full event with one player waiting, and the waiting entry's id. */
async function fullEvent(entryFee: number) {
  const tournamentId = await seedTournament({ name: 'Sample Full Swiss', maxPlayers: 1, sections: [{ name: 'Open', entryFee }] })
  const seated = await seedMember({ fullName: 'Player One' })
  const waiting = await seedMember({ fullName: 'Player Two', email: 'player.two@example.org' })
  // The one place is taken by an entry that counts: an unpaid online entry would not.
  await seedRegistration({ tournamentId, memberId: seated, section: 'Open', paymentStatus: 'paid' })
  const joined = await invoke(register, { method: 'POST', as: waiting, body: { tournamentId, section: 'Open', waitlist: true } })
  expect(joined.status).toBe(201)
  const { registration } = await joined.json<{ registration: { id: string } }>()
  return { tournamentId, waiting, registrationId: registration.id }
}

const offer = (as: string, tournamentId: string, registrationId: string) =>
  invoke(waitlistPost, { method: 'POST', as, params: { id: tournamentId }, body: { registrationId } })

const offersLogged = async (registrationId: string) =>
  (await env.DB.prepare(`SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'waitlist_offer' AND detail LIKE ?`)
    .bind(`%${registrationId}%`).first<{ n: number }>())?.n

describe('a spot offered from the waitlist twice at once', () => {
  it('sends the player one email for a paid section, and the second press is answered as a later one is', async () => {
    const admin = await seedAdmin()
    const director = await seedMember({ fullName: 'Director One' })
    const { tournamentId, registrationId } = await fullEvent(30)
    await seedTournamentDirector(tournamentId, director)
    emailOutbox.length = 0

    const answers = await Promise.all([offer(admin, tournamentId, registrationId), offer(director, tournamentId, registrationId)])
    expect(answers.map((a) => a.status).sort()).toEqual([200, 404])
    expect(emailOutbox.map((e) => [e.to, e.subject])).toEqual([['player.two@example.org', 'A spot opened: Sample Full Swiss']])
    expect(await offersLogged(registrationId)).toBe(1)
    const payments = await env.DB.prepare(`SELECT amount, status FROM payments WHERE reference_id = ?`).bind(registrationId).all()
    expect(payments.results).toEqual([{ amount: 30, status: 'pending' }])

    // A press after the offer is refused as before, and sends nothing more.
    expect((await offer(admin, tournamentId, registrationId)).status).toBe(404)
    expect(emailOutbox).toHaveLength(1)
  })

  it('sends one confirmation for a free section', async () => {
    const admin = await seedAdmin()
    const { tournamentId, registrationId } = await fullEvent(0)
    emailOutbox.length = 0

    const answers = await Promise.all([offer(admin, tournamentId, registrationId), offer(admin, tournamentId, registrationId)])
    expect(answers.map((a) => a.status).sort()).toEqual([200, 404])
    expect(emailOutbox.map((e) => e.to)).toEqual(['player.two@example.org'])
    const entry = await env.DB.prepare('SELECT payment_status, waitlisted_at FROM registrations WHERE id = ?').bind(registrationId).first()
    expect(entry).toEqual({ payment_status: 'paid', waitlisted_at: null })
  })
})
