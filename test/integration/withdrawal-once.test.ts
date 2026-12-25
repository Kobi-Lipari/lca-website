// test/integration/withdrawal-once.test.ts
//
// A withdrawal (PATCH /api/registrations/[id] { withdrawn: true }) is made
// once. Two presses at once used to both go through: the organizers got two
// "Withdrawal" notes for one paid entry, and the activity log two rows. The
// same holds for a reinstatement. Every event, person and address is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPatch as editEntry } from '../../functions/api/registrations/[id]'
import { seedAdmin, seedMember, seedRegistration, seedTournament } from './factories'
import { emailOutbox, flushWaitUntil, invoke, resetHarness } from './harness'

beforeEach(() => resetHarness())

const press = (as: string, registrationId: string, withdrawn: boolean) =>
  invoke(editEntry, { method: 'PATCH', as, params: { id: registrationId }, body: { withdrawn } })

const logged = async (registrationId: string, action: string) =>
  (await env.DB.prepare(`SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = ? AND detail LIKE ?`)
    .bind(action, `%${registrationId}%`).first<{ n: number }>())?.n

/** An entry paid by card: its payment row is completed and carries a payment intent. */
async function paidEntry() {
  const tournamentId = await seedTournament({ name: 'Sample Autumn Swiss', sections: [{ name: 'Open', entryFee: 35 }] })
  const player = await seedMember({ fullName: 'Player One' })
  const registrationId = await seedRegistration({ tournamentId, memberId: player })
  await env.DB.prepare(
    `INSERT INTO payments (id, member_id, amount, type, reference_id, status, stripe_session_id, stripe_payment_intent)
     VALUES (?, ?, 35, 'tournament', ?, 'completed', 'cs_sample_1', 'pi_sample_1')`,
  ).bind(`pay-${registrationId}`, player, registrationId).run()
  return { player, registrationId }
}

describe('a withdrawal pressed twice at once', () => {
  it('by the player: one goes through, and the organizers get one note about the card payment', async () => {
    const { player, registrationId } = await paidEntry()

    const answers = await Promise.all([press(player, registrationId, true), press(player, registrationId, true)])
    await flushWaitUntil()
    expect(answers.map((a) => a.status).sort()).toEqual([200, 400])
    const refused = answers.find((a) => a.status === 400)!
    expect(await refused.json()).toEqual({ error: 'This player is already withdrawn' })
    expect(emailOutbox.map((e) => [e.to, e.subject])).toEqual([
      ['contact@louisianachess.org', 'Withdrawal: Player One (Sample Autumn Swiss), paid $35'],
    ])
    expect(await logged(registrationId, 'registration_withdraw')).toBe(1)
    const entry = await env.DB.prepare('SELECT withdrawn_at FROM registrations WHERE id = ?').bind(registrationId).first<{ withdrawn_at: string | null }>()
    expect(entry?.withdrawn_at).not.toBeNull()
  })

  it('by two organizers: one activity row, and the same for the reinstatement after it', async () => {
    const { registrationId } = await paidEntry()
    const [one, two] = [await seedAdmin(), await seedAdmin()]

    const out = await Promise.all([press(one, registrationId, true), press(two, registrationId, true)])
    expect(out.map((a) => a.status).sort()).toEqual([200, 400])
    expect(await logged(registrationId, 'registration_withdraw')).toBe(1)

    const back = await Promise.all([press(one, registrationId, false), press(two, registrationId, false)])
    expect(back.map((a) => a.status).sort()).toEqual([200, 400])
    expect(await back.find((a) => a.status === 400)!.json()).toEqual({ error: 'This player is not withdrawn' })
    expect(await logged(registrationId, 'registration_reinstate')).toBe(1)
    const entry = await env.DB.prepare('SELECT withdrawn_at FROM registrations WHERE id = ?').bind(registrationId).first<{ withdrawn_at: string | null }>()
    expect(entry?.withdrawn_at).toBeNull()
  })
})
