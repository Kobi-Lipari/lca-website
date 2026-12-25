// test/integration/announce-family-address.test.ts
//
// "Email all entrants" (POST /api/admin/tournaments/[id]/announce) sends each
// address one email. A child's entry carries the parent's address, so a
// parent who entered three children, and themselves, used to get four copies
// of the same message. A child's entry also goes to the parent's address as
// it is now, as the entry's confirmation does. Every event, person and
// address is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPost as announcePost } from '../../functions/api/admin/tournaments/[id]/announce'
import { onRequestPost as addChild } from '../../functions/api/me/children'
import { seedAdmin, seedMember, seedRegistration, seedTournament } from './factories'
import { emailOutbox, invoke, resetHarness } from './harness'
import { noWaits } from './mailRuns'

beforeEach(async () => {
  resetHarness()
  noWaits()
  for (const table of ['entrant_send_rows', 'entrant_sends']) await env.DB.prepare(`DELETE FROM ${table}`).run()
})

const press = (as: string, tournamentId: string) =>
  invoke(announcePost, { method: 'POST', as, params: { id: tournamentId }, body: { subject: 'Parking', body: 'Use the north lot.' } })

/** Adds a child to the parent's account as the family page does, and answers the child's id. */
async function child(parent: string, fullName: string): Promise<string> {
  const added = await invoke(addChild, { method: 'POST', as: parent, body: { fullName } })
  expect(added.status).toBe(201)
  const { children } = await added.json<{ children: Array<{ id: string; full_name: string }> }>()
  return children.find((c) => c.full_name === fullName)!.id
}

describe('"Email all entrants" and a family at one address', () => {
  it('sends a parent with three children entered, and themselves, one email', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ name: 'Sample Family Swiss' })
    const parent = await seedMember({ fullName: 'Parent One', email: 'parent.one@example.org' })
    await seedRegistration({ tournamentId, memberId: parent })
    for (const name of ['Child One', 'Child Two', 'Child Three']) {
      await seedRegistration({ tournamentId, memberId: await child(parent, name), section: 'U1200' })
    }
    await seedRegistration({ tournamentId, memberId: await seedMember({ fullName: 'Player Two', email: 'player.two@example.org' }) })

    const res = await press(admin, tournamentId)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ sent: 2, failed: 0, left: 0, total: 2, words: 'Sent to 2.' })
    expect(emailOutbox.map((e) => e.to).sort()).toEqual(['parent.one@example.org', 'player.two@example.org'])
  })

  it('sends a parent whose own entry is withdrawn one email for the children still entered', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ name: 'Sample Family Swiss' })
    const parent = await seedMember({ fullName: 'Parent One', email: 'parent.one@example.org' })
    const own = await seedRegistration({ tournamentId, memberId: parent })
    await env.DB.prepare(`UPDATE registrations SET withdrawn_at = '2026-09-01T12:00:00Z' WHERE id = ?`).bind(own).run()
    for (const name of ['Child One', 'Child Two']) {
      await seedRegistration({ tournamentId, memberId: await child(parent, name), section: 'U1200' })
    }

    expect(await (await press(admin, tournamentId)).json()).toMatchObject({ sent: 1, total: 1 })
    expect(emailOutbox.map((e) => e.to)).toEqual(['parent.one@example.org'])
  })

  it("sends a child's entry to the parent's address as it is now", async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ name: 'Sample Family Swiss' })
    const parent = await seedMember({ fullName: 'Parent One', email: 'old.address@example.org' })
    await seedRegistration({ tournamentId, memberId: await child(parent, 'Child One'), section: 'U1200' })
    // The parent's address changes after the child was added; the child's row keeps the old one.
    await env.DB.prepare('UPDATE members SET email = ? WHERE id = ?').bind('new.address@example.org', parent).run()

    expect(await (await press(admin, tournamentId)).json()).toMatchObject({ sent: 1, total: 1 })
    expect(emailOutbox.map((e) => e.to)).toEqual(['new.address@example.org'])
  })

  it('sends one email to an address two accounts hold in different letter case', async () => {
    const admin = await seedAdmin()
    const tournamentId = await seedTournament({ name: 'Sample Family Swiss' })
    await seedRegistration({ tournamentId, memberId: await seedMember({ fullName: 'Player One', email: 'Shared.Box@example.org' }) })
    await seedRegistration({ tournamentId, memberId: await seedMember({ fullName: 'Player Two', email: 'shared.box@example.org' }) })

    expect(await (await press(admin, tournamentId)).json()).toMatchObject({ sent: 1, total: 1 })
    expect(emailOutbox).toHaveLength(1)
  })
})
