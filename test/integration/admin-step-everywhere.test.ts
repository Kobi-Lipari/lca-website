// test/integration/admin-step-everywhere.test.ts — an LCA admin's role counts only on a session with the second step,
// on the event reads and the two changes that asked the role directly. Every person and event here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { invoke, resetHarness } from './harness'
import { seedAdmin, seedMember, seedRegistration, seedTournament } from './factories'
import { onRequestGet as listEvents } from '../../functions/api/tournaments'
import { onRequestGet as readEvent } from '../../functions/api/tournaments/[id]'
import { onRequestGet as readLive } from '../../functions/api/tournaments/[id]/live'
import { onRequestGet as readScanned } from '../../functions/api/tournaments/[id]/scanned-games'
import { onRequestGet as eventMode } from '../../functions/api/me/event-mode'
import { onRequestPost as approval } from '../../functions/api/admin/tournaments/[id]/approval'
import { onRequestDelete as closeRequest } from '../../functions/api/admin/mail/announce-requests'

beforeEach(resetHarness)

const hiddenDraft = () => seedTournament({ isVisible: false, name: 'Hidden Draft Open', date: '2027-03-06' })

describe('an LCA admin signed in with the password alone', () => {
  it('is not shown hidden drafts in the list of events', async () => {
    const admin = await seedAdmin()
    const draft = await hiddenDraft()
    const res = await invoke(listEvents, { as: admin, aal: 'aal1' })
    expect(res.status).toBe(200)
    const body = await res.json<{ tournaments: Array<{ id: string }>; completed?: Array<{ id: string }> }>()
    expect([...body.tournaments, ...(body.completed ?? [])].map((t) => t.id)).not.toContain(draft)
    // With the second step the draft is there, as before.
    const full = await (await invoke(listEvents, { as: admin, aal: 'aal2' })).json<{ tournaments: Array<{ id: string }> }>()
    expect(full.tournaments.map((t) => t.id)).toContain(draft)
  })

  it('cannot open a hidden draft, its live page or its scanned games', async () => {
    const admin = await seedAdmin()
    const draft = await hiddenDraft()
    await seedRegistration({ tournamentId: draft, memberId: await seedMember({ fullName: 'Entrant Hidden' }) })
    for (const handler of [readEvent, readLive, readScanned]) {
      expect((await invoke(handler, { as: admin, aal: 'aal1', params: { id: draft } })).status).toBe(404)
    }
    expect((await invoke(readEvent, { as: admin, aal: 'aal2', params: { id: draft } })).status).toBe(200)
  })

  it('is not answered every event on the event-day card', async () => {
    const admin = await seedAdmin()
    const today = new Date().toISOString().slice(0, 10)
    await seedTournament({ isVisible: false, date: today, status: 'active' })
    expect((await invoke(eventMode, { as: admin, aal: 'aal1' })).status).toBe(204)
  })

  it('cannot send an event for review', async () => {
    const admin = await seedAdmin()
    const draft = await hiddenDraft()
    await env.DB.prepare('UPDATE tournaments SET needs_lca_approval = 1 WHERE id = ?').bind(draft).run()
    const res = await invoke(approval, { method: 'POST', as: admin, aal: 'aal1', params: { id: draft }, body: { action: 'submit' } })
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ mfaRequired: true })
    const row = await env.DB.prepare('SELECT approval_requested_at FROM tournaments WHERE id = ?').bind(draft).first<{ approval_requested_at: string | null }>()
    expect(row?.approval_requested_at).toBeNull()
  })

  it('cannot withdraw an organizer\'s request for an announcement', async () => {
    const admin = await seedAdmin()
    const organizer = await seedMember()
    const event = await seedTournament()
    await env.DB.prepare(
      `INSERT INTO announce_requests (id, event_kind, event_id, requested_by, subject, body_html, status) VALUES ('ar-step-1', 'tournament', ?, ?, 'S', '<p>B</p>', 'asked')`,
    ).bind(event, organizer).run()
    const res = await invoke(closeRequest, { method: 'DELETE', as: admin, aal: 'aal1', body: { id: 'ar-step-1' } })
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ mfaRequired: true })
    const row = await env.DB.prepare(`SELECT status FROM announce_requests WHERE id = 'ar-step-1'`).first<{ status: string }>()
    expect(row?.status).toBe('asked')
  })
})
