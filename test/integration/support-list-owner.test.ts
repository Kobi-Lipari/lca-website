// test/integration/support-list-owner.test.ts — My support tickets lists my own tickets and guest tickets from my address, nobody else's.
// Every person, club and event here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { invoke, resetHarness } from './harness'
import { seedMember } from './factories'
import { onRequestGet as myTickets } from '../../functions/api/support'

beforeEach(resetHarness)

describe('My support tickets', () => {
  it('lists a guest ticket from my address, and never another account\'s ticket that names my address', async () => {
    const mine = await seedMember({ email: 'reader@test.lca' })
    const other = await seedMember()
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO support_tickets (id, member_id, name, email, subject) VALUES ('t-other', ?, 'Other', 'reader@test.lca', 'Private to the other account')`).bind(other),
      env.DB.prepare(`INSERT INTO support_tickets (id, member_id, name, email, subject) VALUES ('t-guest', NULL, 'Reader', 'Reader@test.lca', 'Sent before signing in')`),
    ])
    const res = await invoke(myTickets, { as: mine, aal: 'aal1' })
    expect(res.status).toBe(200)
    const ids = (await res.json<{ tickets: Array<{ id: string }> }>()).tickets.map((t) => t.id)
    expect(ids).toEqual(['t-guest'])
  })
})
