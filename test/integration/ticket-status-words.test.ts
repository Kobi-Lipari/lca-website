// test/integration/ticket-status-words.test.ts — a support ticket's status is one of the three the table takes, refused in words.
// Every person, club and event here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { invoke, resetHarness } from './harness'
import { seedMember } from './factories'
import { onRequestPatch as ticketStatus } from '../../functions/api/admin/support/[id]'

beforeEach(resetHarness)

describe('a support ticket\'s status', () => {
  it('is one of the three the table takes, refused in words', async () => {
    const observer = await seedMember({ role: 'lca_observer' })
    await env.DB.prepare(`INSERT INTO support_tickets (id, name, email, subject) VALUES ('t-status', 'A', 'a@test.lca', 'S')`).run()
    const set = (status: unknown) => invoke(ticketStatus, { method: 'PATCH', as: observer, aal: 'aal1', params: { id: 't-status' }, body: { status } })
    expect((await set('gone-from-every-list')).status).toBe(400)
    expect((await set({ x: 1 })).status).toBe(400)
    expect((await env.DB.prepare(`SELECT status FROM support_tickets WHERE id = 't-status'`).first<{ status: string }>())?.status).toBe('open')
    expect((await set('resolved')).status).toBe(200)
  })
})
