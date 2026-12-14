// Two small guards, through the real handlers on the test database.
//
// Pay now refuses an entry that has been withdrawn: the player is not
// playing, so nothing is due until a director reinstates the entry.
//
// "Log in as" never reaches an address an LCA admin holds, whatever the case
// of its letters: addresses are looked up without regard to case at sign-in.

import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { onRequestPost as impersonatePost } from '../../functions/api/admin/impersonate/[memberId]'
import { onRequestPost as registrationsPost } from '../../functions/api/registrations'
import { WITHDRAWN, onRequestPost as payPost } from '../../functions/api/registrations/[id]/pay'
import { seedAdmin, seedMember, seedTournament } from './factories'
import { invoke, resetHarness, stripeSessions } from './harness'

beforeEach(() => {
  resetHarness()
})

describe('Pay now on a withdrawn entry', () => {
  async function pendingEntry() {
    const member = await seedMember({ fullName: 'Player Eight' })
    const event = await seedTournament({ name: 'Sample Withdrawn Open', sections: [{ name: 'Open', entryFee: 40 }] })
    await invoke(registrationsPost, { method: 'POST', as: member, body: { tournamentId: event, section: 'Open' } })
    const registrationId = stripeSessions[0].metadata.registration_id
    return { member, registrationId }
  }

  it('is refused with 409, and no checkout is made', async () => {
    const { member, registrationId } = await pendingEntry()
    await env.DB.prepare('UPDATE registrations SET withdrawn_at = ? WHERE id = ?').bind(new Date().toISOString(), registrationId).run()
    const before = stripeSessions.length
    const res = await invoke(payPost, { method: 'POST', as: member, params: { id: registrationId } })
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ error: WITHDRAWN })
    expect(stripeSessions.length).toBe(before)
  })

  it('still goes to a checkout for the same entry when it is not withdrawn', async () => {
    const { member, registrationId } = await pendingEntry()
    const before = stripeSessions.length
    const res = await invoke(payPost, { method: 'POST', as: member, params: { id: registrationId } })
    expect(res.status).toBe(200)
    expect(stripeSessions.length).toBe(before + 1)
  })
})

describe('"Log in as" and an admin\'s address', () => {
  it('refuses a member whose address is an LCA admin\'s in other letter case', async () => {
    const admin = await seedAdmin()
    await seedMember({ role: 'lca_admin', email: 'Sample.Admin@test.lca' })
    const target = await seedMember({ email: 'sample.admin@test.lca' })
    const res = await invoke(impersonatePost, { method: 'POST', as: admin, params: { memberId: target } })
    expect(res.status).toBe(403)
  })
})
