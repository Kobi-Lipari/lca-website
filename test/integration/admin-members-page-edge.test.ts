// test/integration/admin-members-page-edge.test.ts
// Admin's Members tab reads numbered pages of 50 (src/areas/admin/useMembersPages.ts) from GET /api/admin/members, page
// N at offset (N - 1) * 50. At the edge between two pages the answer holds: members who share a name across the edge
// are put in order by id, the same way on every read, so no member is shown twice or skipped; every page carries the
// same total; the last page holds what is left, with no next page; and a page past the last holds no one, with the
// total, so the tab can go to the last page. By the filter and by the search alike. Every name and address is made up.
import { beforeAll, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { contracts } from '../../domain/contracts'
import { onRequestGet as membersGet } from '../../functions/api/admin/members'
import { seedAdmin } from './factories'
import { expectContract, invoke } from './harness'

type Row = { id: string; full_name: string }
type Page = { members: Row[]; total: number; all: number; unclaimed: number; nextOffset: number | null }

const contract = contracts['admin/members'].GET
const SIZE = 50
const COUNT = 120

let admin: string

beforeAll(async () => {
  admin = await seedAdmin()
  // 120 made-up players: 45 before, 15 who share one name across the edge of pages 1 and 2 (rows 46 to 60), and 60
  // after. Their ids are put in a different order from the one they were added in, so the order by id is the server's.
  const insert = env.DB.prepare(
    `INSERT INTO members (id, email, full_name, membership_status, role) VALUES (?1, ?2, ?3, 'active', 'member')`,
  )
  await env.DB.batch(Array.from({ length: COUNT }, (_, i) => {
    const n = String(i).padStart(3, '0')
    const id = `edge-${String((i * 37) % COUNT).padStart(3, '0')}`
    const name = i < 45 ? `Edge Player A${n}` : i < 60 ? 'Edge Player Tie' : `Edge Player Z${n}`
    return insert.bind(id, `edge-player-${n}@example.org`, name)
  }))
})

async function read(query: string): Promise<Page> {
  const res = await invoke(membersGet, { as: admin, path: `/api/admin/members?${query}` })
  expect(res.status, query).toBe(200)
  return await expectContract(res, contract.response) as Page
}

/** Page `n` as the tab asks it. */
const pageOf = (ask: string, n: number) => read(`${ask}&limit=${SIZE}&offset=${(n - 1) * SIZE}`)

const byNameThenId = (a: Row, b: Row) => (a.full_name < b.full_name ? -1 : a.full_name > b.full_name ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

describe('a numbered page of the members, at its edge', () => {
  for (const ask of ['q=edge%20player', 'filter=all']) {
    it(`gives every member once across the pages, in order by name then id, with ties at the edge in id order (${ask})`, async () => {
      const first = await pageOf(ask, 1)
      const count = Math.ceil(first.total / SIZE)
      const pages = [first]
      for (let n = 2; n <= count; n++) pages.push(await pageOf(ask, n))
      const rows = pages.flatMap((p) => p.members)

      // Every page carries the same total, and every row is read once, in the server's order.
      for (const p of pages) expect(p.total, ask).toBe(first.total)
      expect(rows).toHaveLength(first.total)
      expect(new Set(rows.map((m) => m.id)).size).toBe(rows.length)
      expect(rows.map((m) => m.id)).toEqual([...rows].sort(byNameThenId).map((m) => m.id))
      pages.slice(0, -1).forEach((p, i) => {
        expect(p.members, `page ${i + 1}`).toHaveLength(SIZE)
        expect(p.nextOffset, `page ${i + 1}`).toBe((i + 1) * SIZE)
      })
      expect(pages[pages.length - 1].nextOffset).toBeNull()

      // The tied rows are where the search's own rows straddle the edge of pages 1 and 2.
      const ties = rows.filter((m) => m.full_name === 'Edge Player Tie')
      expect(ties).toHaveLength(15)
      expect(ties.map((m) => m.id)).toEqual([...ties].map((m) => m.id).sort())
    })
  }

  it('puts the shared name across the edge of page 1 and page 2 by the search, the same way on every read', async () => {
    const one = await pageOf('q=edge%20player', 1)
    const two = await pageOf('q=edge%20player', 2)
    expect(one.total).toBe(COUNT)
    expect(one.members.slice(45).every((m) => m.full_name === 'Edge Player Tie')).toBe(true)
    expect(two.members.slice(0, 10).every((m) => m.full_name === 'Edge Player Tie')).toBe(true)
    expect(two.members[10].full_name).not.toBe('Edge Player Tie')
    // Read again: the same rows at the same places.
    expect((await pageOf('q=edge%20player', 1)).members.map((m) => m.id)).toEqual(one.members.map((m) => m.id))
    expect((await pageOf('q=edge%20player', 2)).members.map((m) => m.id)).toEqual(two.members.map((m) => m.id))
    expect(one.members[one.members.length - 1].id < two.members[0].id).toBe(true)
  })

  it('holds what is left on the last page, and no one past it, with the total, so the tab can go to the last page', async () => {
    const last = await pageOf('q=edge%20player', 3)
    expect(last.members).toHaveLength(COUNT - 2 * SIZE)
    expect(last.members[last.members.length - 1].full_name).toBe(`Edge Player Z${COUNT - 1}`)
    expect(last.nextOffset).toBeNull()
    const past = await pageOf('q=edge%20player', 4)
    expect(past.members).toEqual([])
    expect(past.total).toBe(COUNT)
    expect(past.nextOffset).toBeNull()
  })
})
