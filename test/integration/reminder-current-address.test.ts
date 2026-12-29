// test/integration/reminder-current-address.test.ts
//
// A reminder a member asked for goes to the address their account holds now. The reminder's row keeps a copy of the
// address taken when they asked, and both senders once mailed that copy: after a member changed their address, "Hi
// <first name>, registration is open" and "one week to go" kept going to the old one, which may be someone else's by
// then. Covered here: the daily run's week-before reminder and the notice sent when registration opens. Every name
// and address is made up; nothing leaves the harness.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { notifyRegistrationOpen } from '../../functions/utils/registration/registrationOpenNotify'
import { seedMember, seedRegistration, seedTournament } from './factories'
import { emailOutbox, resetHarness } from './harness'
import { bindings, dayFromToday, runDaily } from './mailRuns'

beforeEach(async () => {
  resetHarness()
  await env.DB.prepare('DELETE FROM tournament_reminders').run()
})

async function askedThenMoved(tournamentId: string, tag: string) {
  const oldAddress = `old-${tag}@moved.test.lca`
  const newAddress = `new-${tag}@moved.test.lca`
  const member = await seedMember({ fullName: 'Mona Moved', email: oldAddress })
  await env.DB.prepare('INSERT INTO tournament_reminders (id, member_id, tournament_id, email) VALUES (?, ?, ?, ?)').bind(`rem-${tag}`, member, tournamentId, oldAddress).run()
  await env.DB.prepare('UPDATE members SET email = ? WHERE id = ?').bind(newAddress, member).run()
  return { oldAddress, newAddress }
}

describe('a reminder goes to the address the account holds now', () => {
  it('the notice sent when registration opens', async () => {
    const tournamentId = await seedTournament({ name: 'Sample Open', date: dayFromToday(30) })
    const { oldAddress, newAddress } = await askedThenMoved(tournamentId, 'open')
    await notifyRegistrationOpen(bindings as never, tournamentId, 'Sample Open')
    expect(emailOutbox.filter((m) => m.to === oldAddress)).toHaveLength(0)
    expect(emailOutbox.filter((m) => m.to === newAddress)).toHaveLength(1)
  })

  it('the daily run\'s reminder a week before', async () => {
    const tournamentId = await seedTournament({ name: 'Sample Week Open', date: dayFromToday(7) })
    const { oldAddress, newAddress } = await askedThenMoved(tournamentId, 'week')
    await env.DB.prepare("UPDATE tournament_reminders SET sent_registration_open = 1, registration_opened_notified_at = datetime('now')").run()
    await runDaily()
    expect(emailOutbox.filter((m) => m.to === oldAddress)).toHaveLength(0)
    expect(emailOutbox.filter((m) => m.to === newAddress).map((m) => m.subject).join(' ')).toContain('Sample Week Open')
  })

  it('the reminder for a child\'s entry writes to the parent by name and says which child', async () => {
    const tournamentId = await seedTournament({ name: 'Sample Scholastic', date: dayFromToday(3) })
    await env.DB.prepare('UPDATE tournaments SET reminder_1_enabled = 1, reminder_1_days_before = 3, reminder_2_enabled = 0 WHERE id = ?').bind(tournamentId).run()
    const parent = await seedMember({ fullName: 'Pat Parent', email: 'parent-now@moved.test.lca' })
    const child = await seedMember({ fullName: 'Kit Kid', email: 'parent-then@moved.test.lca' })
    await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(parent, child).run()
    await seedRegistration({ tournamentId, memberId: child, paymentStatus: 'paid' })
    await runDaily()
    const sent = emailOutbox.filter((m) => m.subject.includes('Sample Scholastic'))
    expect(sent.map((m) => m.to)).toEqual(['parent-now@moved.test.lca'])
    expect(sent[0].html).toContain('Pat')
    expect(sent[0].text).toContain('Hi Pat,')
    expect(sent[0].text).toContain('Player: Kit Kid (Open)')
  })
})
