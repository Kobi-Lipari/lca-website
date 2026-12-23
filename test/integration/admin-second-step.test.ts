// An LCA admin's role counts only on a session with the second step, at every door it opens and not only on the admin
// routes; and what a board member notes on a ticket is never part of the sender's own view of it.
import { beforeEach, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { onRequestGet as clubGet } from '../../functions/api/admin/clubs/[id]'
import { onRequestGet as manageGet } from '../../functions/api/admin/tournaments/[id]/manage'
import { onRequestPost as createTournament } from '../../functions/api/admin/tournaments'
import { onRequestGet as myTicket } from '../../functions/api/support/[id]'
import { onRequestGet as myTickets } from '../../functions/api/support'
import { invoke, resetHarness } from './harness'
import { seedAdmin, seedMember } from './factories'

beforeEach(() => resetHarness())

describe('the second step for an LCA admin', () => {
  it('is asked on a club, on an event and on making one', async () => {
    const admin = await seedAdmin()
    for (const [handler, params, method] of [[clubGet, { id: 'bunkie-chess-club' }, 'GET'], [manageGet, { id: 'none' }, 'GET'], [createTournament, {}, 'POST']] as const) {
      const res = await invoke(handler, { as: admin, aal: 'aal1', params, method, ...(method === 'POST' ? { body: {} } : {}) })
      expect(res.status).toBe(403)
      expect(await res.json()).toMatchObject({ mfaRequired: true })
    }
    expect((await invoke(clubGet, { as: admin, aal: 'aal2', params: { id: 'bunkie-chess-club' } })).status).toBe(200)
  })
})

describe('internal notes on a ticket', () => {
  it('are not in the sender\'s ticket, last message or count', async () => {
    const member = await seedMember()
    await env.DB.prepare(`INSERT INTO support_tickets (id, member_id, email, name, subject, status) VALUES ('t-note', ?, 'a@example.org', 'Example', 'Example', 'open')`).bind(member).run()
    await env.DB.prepare(`INSERT INTO support_messages (id, ticket_id, sender_type, body, is_note, created_at) VALUES ('m1', 't-note', 'member', 'Hello', 0, '2026-12-01 10:00:00'), ('m2', 't-note', 'admin', 'Private note', 1, '2026-12-02 10:00:00')`).run()
    const one = await (await invoke(myTicket, { as: member, aal: 'aal1', params: { id: 't-note' } })).json<{ messages: { body: string }[] }>()
    expect(one.messages.map((m) => m.body)).toEqual(['Hello'])
    const list = await (await invoke(myTickets, { as: member, aal: 'aal1' })).json<{ tickets: { id: string; last_message: string; message_count: number }[] }>()
    expect(list.tickets.find((t) => t.id === 't-note')).toMatchObject({ last_message: 'Hello', message_count: 1 })
  })
})
