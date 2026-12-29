// POST /api/workspace/region: the holder of an active regional seat adds
// a club in a region of their own seats and nowhere else, through the real
// handlers on a D1 database built from every migration. Every club, region and
// person here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet as regionGet, onRequestPost as addPost, REGION_CLOSED, REGION_FOR_SEATS } from '../../functions/api/workspace/region'
import { LOOKS_LISTED, NOT_YOUR_REGION } from '../../functions/utils/clubs/regionAdd'
import { onRequestPost as adminCreate } from '../../functions/api/admin/clubs'
import { canManageClub } from '../../functions/utils/admin/permissions'
import { CLUB_ADDED_HEADING } from '../../functions/utils/clubs/emails'
import { regionAddClubResponseSchema } from '../../domain/contracts/clubs'
import type { MemberRow } from '../../functions/types'
import { aalFor } from './admin-step'
import { seedAdmin, seedClub, seedMember } from './factories'
import { emailOutbox, flushWaitUntil, invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ keepersOn: true }))
vi.mock('../../functions/utils/clubs/pages', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/clubs/pages')>()
  return { ...real, get CLUB_KEEPERS_ON() { return flags.keepersOn } }
})

beforeEach(() => {
  resetHarness()
  flags.keepersOn = true
})

const newRegion = () => `Example Region ${crypto.randomUUID().slice(0, 8)}`
const tag = () => crypto.randomUUID().slice(0, 8)

async function seat(memberId: string, regions: string[], opts: { ended?: boolean; inactive?: boolean; category?: string } = {}) {
  const id = `seat-${tag()}`
  await env.DB.prepare(`INSERT INTO board_members (id, role, name, sort_order, slug, category, is_active) VALUES (?, 'Example Representative', '', 99, ?, ?, ?)`)
    .bind(id, id, opts.category ?? 'regional_rep', opts.inactive ? 0 : 1).run()
  for (const region of regions) await env.DB.prepare('INSERT INTO seat_regions (seat_id, region) VALUES (?, ?)').bind(id, region).run()
  await env.DB.prepare('INSERT INTO board_seat_assignments (seat_id, member_id, ended_at) VALUES (?, ?, ?)')
    .bind(id, memberId, opts.ended ? '2026-01-01 00:00:00' : null).run()
}

async function holderOf(region: string, role = 'member', opts: Parameters<typeof seat>[2] = {}) {
  const id = await seedMember({ role, fullName: 'Player One' })
  await seat(id, [region], opts)
  return id
}

const body = (region: string, extra: Record<string, unknown> = {}) => ({ name: `Example ${tag()} Chess Club`, city: `Town ${tag()}`, region, ...extra })
const add = async (as: string | undefined, sent: unknown) => invoke(addPost, { method: 'POST', as, aal: await aalFor(as), body: sent })
const count = async (table = 'clubs') => Number((await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())!.n)
const clubRow = (id: string) => env.DB.prepare('SELECT * FROM clubs WHERE id = ?').bind(id).first<Record<string, unknown>>()

describe('POST /api/workspace/region', () => {
  it('adds a club in the holder\'s own region: listed, checked, with its place and time, logged, and the admins emailed', async () => {
    const region = newRegion()
    const admin = await seedAdmin()
    const holder = await holderOf(region)
    const sent = body(region, { name: `Example ${tag()} Knights`, where: 'Example Library, 1 Example Street', when: 'Tuesdays at 7:00 PM', point: { lat: 30.4515, lng: -91.1871 } })
    const res = await add(holder, sent)
    expect(res.status).toBe(201)
    const { club } = regionAddClubResponseSchema.parse(await res.json())
    expect(await clubRow(club.id)).toMatchObject({
      name: sent.name, city: sent.city, region, slug: club.id, location: 'Example Library, 1 Example Street', latitude: 30.4515, longitude: -91.1871,
      how_we_meet_text: 'Tuesdays at 7:00 PM', meeting_schedule: 'Tuesdays at 7:00 PM', told_by: holder, confirmed_by: holder,
    })
    const place = await env.DB.prepare('SELECT name, latitude, sort FROM club_places WHERE club_id = ?').bind(club.id).first()
    expect(place).toEqual({ name: 'Example Library, 1 Example Street', latitude: 30.4515, sort: 0 })

    const log = await env.DB.prepare('SELECT actor_id, action, target_label, detail FROM admin_audit_log WHERE actor_id = ?').bind(holder).first<{ detail: string }>()
    expect(log).toMatchObject({ actor_id: holder, action: 'club_create', target_label: sent.name })
    expect(JSON.parse(log!.detail)).toEqual({ id: club.id, city: sent.city, region, from: 'my_region' })

    await flushWaitUntil()
    const address = (await env.DB.prepare('SELECT email FROM members WHERE id = ?').bind(admin).first<{ email: string }>())!.email
    const mine = emailOutbox.filter((m) => JSON.stringify(m.to).includes(address))
    expect(mine).toHaveLength(1)
    expect(mine[0].subject).toBe(CLUB_ADDED_HEADING)

    // The club is on the person's list, and theirs to edit as any club of the region is, and no club elsewhere is.
    const answer = await (await invoke(regionGet, { as: holder, aal: 'aal1' })).json<{ clubs: Array<{ id: string; needsCheck: boolean }> }>()
    expect(answer.clubs).toMatchObject([{ id: club.id, needsCheck: false }])
    const member = (await env.DB.prepare('SELECT * FROM members WHERE id = ?').bind(holder).first<MemberRow>())!
    expect(await canManageClub(env.DB, member, club.id)).toBe(true)
    const elsewhere = await seedClub({ name: 'Example Far Club', city: 'Far Town' })
    expect(await canManageClub(env.DB, member, elsewhere)).toBe(false)
    // The admin create stays closed to them.
    expect((await invoke(adminCreate, { method: 'POST', as: holder, aal: 'aal1', body: body(region) })).status).toBe(403)
  })

  it('works with the where and when left for later, and in either region of two seats', async () => {
    const [one, two] = [newRegion(), newRegion()]
    const holder = await holderOf(one, 'club_rep')
    await seat(holder, [two])
    const res = await add(holder, body(two))
    expect(res.status).toBe(201)
    const { club } = await res.json<{ club: { id: string } }>()
    expect(await clubRow(club.id)).toMatchObject({ region: two, location: null, how_we_meet_text: null })
    expect(await env.DB.prepare('SELECT 1 FROM club_places WHERE club_id = ?').bind(club.id).first()).toBeNull()
  })

  it('refuses another region, a region of no kind, and every person without a current seat, writing nothing', async () => {
    const region = newRegion()
    const holder = await holderOf(region)
    const before = [await count(), await count('admin_audit_log')]
    for (const other of [newRegion(), '']) {
      const res = await add(holder, body(other))
      expect(res.status, other).toBe(403)
      expect(await res.json()).toEqual({ error: NOT_YOUR_REGION })
    }
    const clubId = await seedClub({ name: `Example ${tag()} Club`, city: 'Example City' })
    before[0] += 1
    const refused: Array<[string, string]> = [
      ['no seat', await seedMember()],
      ['club rep', await seedMember({ role: 'club_rep', clubId })],
      ['observer', await seedMember({ role: 'lca_observer' })],
      ['admin with no seat', await seedAdmin()],
      ['ended seat', await holderOf(region, 'member', { ended: true })],
      ['inactive seat', await holderOf(region, 'member', { inactive: true })],
      ['another kind of seat', await holderOf(region, 'member', { category: 'officer' })],
      ['guest with a seat', await holderOf(region, 'guest')],
    ]
    for (const [who, id] of refused) {
      const res = await add(id, body(region))
      expect(res.status, who).toBe(403)
      expect(await res.json(), who).toEqual({ error: REGION_FOR_SEATS })
    }
    expect((await add(undefined, body(region))).status).toBe(401)
    expect([await count(), await count('admin_audit_log')]).toEqual(before)
    await flushWaitUntil()
    expect(emailOutbox).toHaveLength(0)
  })

  it('refuses while clubKeepers is off, and holds the admin create\'s own rules for the name and town', async () => {
    const region = newRegion()
    const holder = await holderOf(region)
    for (const sent of [body(region, { name: '  ' }), body(region, { city: '' }), body(region, { name: 'x'.repeat(101) }), body(region, { city: 'x'.repeat(81) }), body(region, { when: 'x'.repeat(501) })]) {
      expect((await add(holder, sent)).status).toBe(400)
    }
    flags.keepersOn = false
    const res = await add(holder, body(region))
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: REGION_CLOSED })
  })

  it('warns of the same name or town, adds only when told to, and gives the second a page address of its own', async () => {
    const region = newRegion()
    const holder = await holderOf(region)
    const first = body(region, { name: `Example ${tag()} Chess Club` })
    const made = (await (await add(holder, first)).json<{ club: { id: string } }>()).club.id
    const before = await count()
    const sameName = first.name.replace(' Chess Club', ' Club').toUpperCase()
    for (const sent of [body(region, { name: sameName }), body(region, { city: ` ${first.city.toUpperCase()} ` })]) {
      const res = await add(holder, sent)
      expect(res.status).toBe(409)
      expect(await res.json()).toEqual({ error: LOOKS_LISTED, similar: [{ id: made, name: first.name, city: first.city, region }] })
    }
    expect(await count()).toBe(before)
    const again = await add(holder, { ...first, addAnyway: true })
    expect(again.status).toBe(201)
    expect((await again.json<{ club: { id: string } }>()).club.id).toBe(`${made}-2`)
  })
})
