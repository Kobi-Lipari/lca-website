// test/integration/contracts/admin-members.test.ts
// GET /api/admin/members keeps its contract (domain/contracts/members.ts), in both its forms: today's whole list,
// unchanged, and a page asked for with filter, q, limit and offset (the paging plan's first part). A page's members,
// counts and order are the ones the Members tab works out from the whole list in the browser today
// (src/areas/admin/components/MembersTable.tsx), its search finds a member past row 500, and a reader who is not an
// admin is sent the same six columns as before. Every name and address is made up.
import { beforeAll, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { contracts } from '../../../domain/contracts'
import { PAST_MEMBER_NAME } from '../../../domain/members/pastMember'
import { onRequestGet as membersGet } from '../../../functions/api/admin/members'
import { seedAdmin, seedDirector, seedMember } from '../factories'
import { expectContract, invoke } from '../harness'

type Row = { id: string; full_name: string; email: string; uscf_id: string | null; membership_status: string } & Record<string, unknown>
type Page = { members: Row[]; total: number; all: number; unclaimed: number; nextOffset: number | null }

const contract = contracts['admin/members'].GET

let admin: string
let director: string

beforeAll(async () => {
  admin = await seedAdmin()
  director = await seedDirector()
  // 520 made-up players, a third active, a few with no name yet; the last one far down the list by name.
  const insert = env.DB.prepare(
    `INSERT INTO members (id, email, full_name, uscf_id, membership_status, role) VALUES (?1, ?2, ?3, ?4, ?5, 'member')`,
  )
  const rows = Array.from({ length: 520 }, (_, i) => {
    const n = String(i + 1).padStart(3, '0')
    const name = i % 50 === 7 ? PAST_MEMBER_NAME : `Player ${n}`
    return insert.bind(`paged-${n}`, `player-${n}@example.org`, name, i % 9 === 0 ? `9${n}0000`.slice(0, 8) : null, i % 3 === 0 ? 'active' : 'expired')
  })
  rows.push(insert.bind('paged-last', 'zz-last-player@example.org', 'Zz Last Player', null, 'expired'))
  // A made-up name with accented capitals, which the tab's search finds whatever case is typed.
  rows.push(insert.bind('paged-accent', 'player-accent@example.org', 'Émile Thériot', null, 'active'))
  await env.DB.batch(rows)
  // A walk-in guest is never in the list.
  await seedMember({ role: 'guest', fullName: 'Player Guest', email: 'player-guest@example.org' })
})

async function whole(as: string): Promise<Row[]> {
  const res = await invoke(membersGet, { as, path: '/api/admin/members' })
  expect(res.status).toBe(200)
  return (await expectContract(res, contract.response) as { members: Row[] }).members
}

async function page(as: string, query: string): Promise<Page> {
  const res = await invoke(membersGet, { as, path: `/api/admin/members?${query}` })
  expect(res.status, query).toBe(200)
  return await expectContract(res, contract.response) as Page
}

/** Every page of a query, read by its nextOffset. */
async function everyPage(as: string, query: string, limit: number): Promise<{ rows: Row[]; first: Page }> {
  const first = await page(as, `${query}&limit=${limit}`)
  const rows = [...first.members]
  let next = first.nextOffset
  while (next !== null) {
    const more = await page(as, `${query}&limit=${limit}&offset=${next}`)
    rows.push(...more.members)
    next = more.nextOffset
  }
  return { rows, first }
}

/** The Members tab's own rules today, applied to the whole list (MembersTable.tsx). */
function browserRows(list: Row[], filter: 'active' | 'all' | 'unclaimed', search: string): Row[] {
  const query = search.trim().toLowerCase()
  if (query) {
    return list.filter((m) => m.full_name.toLowerCase().includes(query) || m.email.toLowerCase().includes(query) || (m.uscf_id ?? '').toLowerCase().includes(query))
  }
  if (filter === 'active') return list.filter((m) => m.membership_status === 'active')
  if (filter === 'unclaimed') return list.filter((m) => m.full_name === PAST_MEMBER_NAME)
  return list
}

describe('GET /api/admin/members keeps its contract', () => {
  it('answers today\'s whole list unchanged when no page is asked for', async () => {
    const list = await whole(admin)
    expect(Object.keys(await (await invoke(membersGet, { as: admin, path: '/api/admin/members' })).json())).toEqual(['members'])
    expect(list.length).toBeGreaterThan(520)
    expect(list.some((m) => m.full_name === 'Player Guest')).toBe(false)
  })

  it('takes the query the paging plan names, and refuses one it cannot answer', async () => {
    for (const ok of [{}, { filter: 'active' }, { q: 'player' }, { limit: '100', offset: '0' }]) expect(contract.query!.safeParse(ok).success, JSON.stringify(ok)).toBe(true)
    for (const bad of [{ filter: 'everyone' }, { limit: '0' }, { limit: '201' }, { offset: '-1' }, { q: 'x'.repeat(101) }]) {
      expect(contract.query!.safeParse(bad).success, JSON.stringify(bad)).toBe(false)
      const query = new URLSearchParams(bad as Record<string, string>).toString()
      const res = await invoke(membersGet, { as: admin, path: `/api/admin/members?${query}` })
      expect(res.status, query).toBe(400)
      expect(await res.json()).toEqual({ error: 'The list was asked for in a way it cannot answer.' })
    }
  })
})

describe('a page holds what the Members tab works out today', () => {
  it('gives each filter its members in order, its counts, and pages that never overlap', async () => {
    const list = await whole(admin)
    const unclaimed = list.filter((m) => m.full_name === PAST_MEMBER_NAME).length
    for (const filter of ['all', 'active', 'unclaimed'] as const) {
      const { rows, first } = await everyPage(admin, `filter=${filter}`, 97)
      const expected = browserRows(list, filter, '')
      expect(rows.map((m) => m.id), filter).toEqual([...expected].sort((a, b) => a.full_name < b.full_name ? -1 : a.full_name > b.full_name ? 1 : a.id < b.id ? -1 : 1).map((m) => m.id))
      expect(new Set(rows.map((m) => m.id)).size, filter).toBe(rows.length)
      expect(first.total, filter).toBe(expected.length)
      expect(first.all, filter).toBe(list.length)
      expect(first.unclaimed, filter).toBe(unclaimed)
    }
  })

  it('searches the name, the email and the US Chess ID across every member, past row 500, whatever the filter', async () => {
    const list = await whole(admin)
    for (const search of ['zz last', 'ZZ-LAST-PLAYER@EXAMPLE', '9010000', 'player 4', '%', '_', 'émile', 'THÉRIOT', '  zz last  ', '   ']) {
      const asked = `filter=active&q=${encodeURIComponent(search)}`
      const { rows, first } = await everyPage(admin, asked, 50)
      const expected = browserRows(list, 'active', search)
      expect(new Set(rows.map((m) => m.id)), search).toEqual(new Set(expected.map((m) => m.id)))
      expect(first.total, search).toBe(expected.length)
    }
    const last = await page(admin, 'q=zz%20last')
    expect(last.members.map((m) => m.id)).toEqual(['paged-last'])
    expect(last.nextOffset).toBeNull()
  })

  it('searches the name and email alone for a picker, and finds members by their address with the case set aside', async () => {
    const list = await whole(admin)
    // A US Chess ID is matched by the Members tab's search, not by a picker's.
    const byId = await page(admin, 'q=9010000')
    expect(byId.total).toBeGreaterThan(0)
    expect((await page(admin, 'q=9010000&match=name-email')).total).toBe(0)
    const picked = await page(admin, 'q=%C3%A9mile&match=name-email')
    expect(picked.members.map((m) => m.id)).toEqual(['paged-accent'])
    // By address: exact, the case set aside, unknown ones left out, in order by name.
    const found = await page(admin, `emails=${encodeURIComponent('ZZ-LAST-PLAYER@example.org, player-002@example.org,nobody@example.org')}`)
    expect(found.members.map((m) => m.id)).toEqual(['paged-002', 'paged-last'])
    expect(found.total).toBe(2)
    expect(found.all).toBe(list.length)
    // At most 90 addresses at a time, the mail gate's size.
    const many = Array.from({ length: 91 }, (_, i) => `player-${i}@example.org`).join(',')
    expect((await invoke(membersGet, { as: admin, path: `/api/admin/members?emails=${many}` })).status).toBe(400)
  })

  it('sends a reader who is not an admin the same six columns as before, and an admin the whole row', async () => {
    const six = ['email', 'full_name', 'id', 'membership_expiry', 'membership_status', 'uscf_id']
    const forDirector = await page(director, 'filter=all&limit=5')
    expect(forDirector.members).toHaveLength(5)
    for (const m of forDirector.members) expect(Object.keys(m).sort()).toEqual(six)
    const forAdmin = await page(admin, 'filter=all&limit=5')
    for (const m of forAdmin.members) expect(Object.keys(m)).toEqual(expect.arrayContaining([...six, 'role', 'club_id', 'club_name']))
    const member = await seedMember()
    expect((await invoke(membersGet, { as: member, path: '/api/admin/members?filter=all' })).status).toBe(403)
  })

  it('answers a picker\'s search of six with six whole rows at most, and the count of every match', async () => {
    const list = await whole(admin)
    const six = await page(admin, 'q=player&limit=6')
    expect(six.members).toHaveLength(6)
    for (const m of six.members) expect(Object.keys(m)).toEqual(expect.arrayContaining(['role', 'club_id', 'club_name']))
    expect(six.total).toBe(browserRows(list, 'all', 'player').length)
    expect(six.nextOffset).toBe(6)
    expect(six.members.map((m) => m.id)).toEqual(browserRows(list, 'all', 'player').sort((a, b) => a.full_name < b.full_name ? -1 : a.full_name > b.full_name ? 1 : a.id < b.id ? -1 : 1).slice(0, 6).map((m) => m.id))
  })

})
