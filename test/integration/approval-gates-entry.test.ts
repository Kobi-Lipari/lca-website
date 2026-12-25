// test/integration/approval-gates-entry.test.ts — an event waiting for LCA approval takes no entry and cannot have its registration opened.
// Every person, club and event here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { invoke, resetHarness } from './harness'
import { seedAdmin, seedMember, seedTournament } from './factories'
import { onRequestPost as enter } from '../../functions/api/registrations'
import { onRequestPost as enterSeveral } from '../../functions/api/registrations/batch'
import { onRequestPatch as registrationSettings } from '../../functions/api/admin/tournaments/[id]/registration'

beforeEach(resetHarness)

describe('an event still waiting for LCA approval', () => {
  const waiting = async (registrationStatus: 'open' | 'draft') => {
    const id = await seedTournament({ isVisible: false, registrationStatus })
    await env.DB.prepare('UPDATE tournaments SET needs_lca_approval = 1, approved_at = NULL WHERE id = ?').bind(id).run()
    return id
  }

  it('takes no entry, even with its registration marked open', async () => {
    const event = await waiting('open')
    const player = await seedMember()
    const one = await invoke(enter, { method: 'POST', as: player, aal: 'aal1', body: { tournamentId: event, section: 'U1200' } })
    expect(one.status).toBe(400)
    expect(await one.json()).toEqual({ error: 'Registration is not open for this tournament' })
    const several = await invoke(enterSeveral, { method: 'POST', as: player, aal: 'aal1', body: { tournamentId: event, entries: [{ memberId: player, section: 'U1200' }] } })
    expect(several.status).toBe(400)
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM registrations WHERE tournament_id = ?').bind(event).first<{ n: number }>()
    expect(n?.n).toBe(0)
  })

  it('cannot have its registration opened, and opens once approved', async () => {
    const event = await waiting('draft')
    const admin = await seedAdmin()
    const open = () => invoke(registrationSettings, { method: 'PATCH', as: admin, params: { id: event }, body: { registration_status: 'open' } })
    const refused = await open()
    expect(refused.status).toBe(409)
    expect((await env.DB.prepare('SELECT registration_status AS s FROM tournaments WHERE id = ?').bind(event).first<{ s: string }>())?.s).toBe('draft')
    await env.DB.prepare(`UPDATE tournaments SET approved_at = datetime('now') WHERE id = ?`).bind(event).run()
    expect((await open()).status).toBe(200)
  })
})
