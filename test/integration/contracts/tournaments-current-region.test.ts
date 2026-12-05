// test/integration/contracts/tournaments-current-region.test.ts
// GET /api/tournaments?status=current and ?ids= for a regional representative, with REGION_EVENTS_ON set through a
// getter on its own module (the paging plan's fourth part). The representative's list has a fourth value, the clubs
// their seats keep, so the ids come after it. Both answers hold what the whole list gives the representative: the
// drafts of their region's clubs, current and completed, and no other region's, with created_by on the events they
// manage. Every name is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { onRequestGet as tournamentsGet } from '../../../functions/api/tournaments'
import { seedAdmin, seedClub, seedMember, seedTournament } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

vi.mock('../../../functions/utils/clubs/pages', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/clubs/pages')>()
  return {
    ...real,
    get REGION_EVENTS_ON() {
      return true
    },
  }
})

beforeEach(resetHarness)

const contract = contracts['tournaments'].GET
type Row = { id: string; status: string; name: string; date: string; is_visible: number; club_id: string | null; created_by?: string | null }

async function read(as: string, query = ''): Promise<{ tournaments: Row[]; completed?: Row[] }> {
  const res = await invoke(tournamentsGet, { as, path: `/api/tournaments${query}` })
  expect(res.status, query).toBe(200)
  return await expectContract(res, contract.response) as { tournaments: Row[]; completed?: Row[] }
}

async function clubIn(region: string, name: string): Promise<string> {
  const id = await seedClub({ name })
  await env.DB.prepare('UPDATE clubs SET region = ? WHERE id = ?').bind(region, id).run()
  return id
}

describe('a regional representative\'s current list and completed lines', () => {
  it('hold the drafts of the region\'s clubs, current and completed, and no other region\'s, as the whole list does', async () => {
    const rep = await seedMember()
    const seat = 'seat-region-sample'
    await env.DB.prepare(
      `INSERT INTO board_members (id, role, name, sort_order, slug, category, is_active)
       VALUES (?, 'Sample Region Representative', '', 99, ?, 'regional_rep', 1)`,
    ).bind(seat, seat).run()
    await env.DB.prepare('INSERT INTO seat_regions (seat_id, region) VALUES (?, ?)').bind(seat, 'Sample Region').run()
    await env.DB.prepare('INSERT INTO board_seat_assignments (id, seat_id, member_id) VALUES (?, ?, ?)').bind('term-region-sample', seat, rep).run()
    const near = await clubIn('Sample Region', 'Sample Near Club')
    const far = await clubIn('Far Region', 'Sample Far Club')
    const creator = await seedAdmin()
    const nearNow = await seedTournament({ name: 'Near Club Draft', clubId: near, isVisible: false, createdBy: creator, date: '2027-02-06' })
    await seedTournament({ name: 'Far Club Draft', clubId: far, isVisible: false, createdBy: creator, date: '2027-02-06' })
    const nearDone = await seedTournament({ name: 'Near Club Past Draft', clubId: near, isVisible: false, createdBy: creator, date: '2026-05-02', status: 'completed' })
    await seedTournament({ name: 'Far Club Past Draft', clubId: far, isVisible: false, createdBy: creator, date: '2026-05-02', status: 'completed' })
    const listedDone = await seedTournament({ name: 'Sample Past Open', createdBy: creator, date: '2026-04-04', status: 'completed' })

    const whole = (await read(rep)).tournaments
    const current = await read(rep, '?status=current')
    expect(current.tournaments).toEqual(whole.filter((t) => t.status !== 'completed'))
    expect(current.tournaments.map((t) => t.id)).toContain(nearNow)
    expect(current.tournaments.map((t) => t.name)).not.toContain('Far Club Draft')
    // The completed ones, newest first: the region's draft, then the listed event; the far draft nowhere.
    expect(current.completed!.map((l) => l.id)).toEqual([nearDone, listedDone])
    // The representative manages the region's events, so that line names its creator; the listed one's does not.
    expect(current.completed![0].created_by).toBe(creator)
    expect('created_by' in current.completed![1]).toBe(false)
    const byIds = (await read(rep, `?ids=${nearDone},${listedDone}`)).tournaments
    expect(byIds).toEqual(whole.filter((t) => t.status === 'completed').reverse())
    expect(byIds.map((t) => t.id)).toEqual([nearDone, listedDone])
  })
})
