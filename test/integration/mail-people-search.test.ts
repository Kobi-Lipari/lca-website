// test/integration/mail-people-search.test.ts
//
// GET /api/admin/mail/people-search, the letter pickers' member search (functions/api/admin/mail/people-search.ts),
// through the real handler: who is let in (an LCA admin with a second factor, the President seat's holder, the Media
// manager seat's holder while MAIL_LISTS_ON is set) and who is refused (signed out, an admin without a second factor,
// a plain member, an LCA Observer, the seat with the switch unset); the search by name alone; the pages, their order,
// the default and the cap; and that no answer ever holds an address or an @, whatever is searched. Every name and
// address here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet as search, PEOPLE_SEARCH_MAX, PEOPLE_SEARCH_PAGE } from '../../functions/api/admin/mail/people-search'
import { MEDIA_MANAGER_SEAT } from '../../functions/utils/admin/mediaManager'
import { seedMember, seedPresident, seedSeat } from './factories'
import { invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ listsOn: true }))
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_LISTS_ON() {
      return flags.listsOn
    },
  }
})

interface Answer {
  people: Array<Record<string, unknown>>
  more: boolean
}

let seq = 0
/** A name no other test's member holds, so each search here finds only its own. */
const unique = (stem: string) => `${stem} ${++seq}${Date.now().toString(36)}`

const ask = (as: string | undefined, query: string, aal: 'aal1' | 'aal2' = 'aal2') => invoke(search, { as, aal, path: `/api/admin/mail/people-search${query}` })

async function read(as: string, query: string): Promise<{ text: string; body: Answer }> {
  const answer = await ask(as, query)
  expect(answer.status, query).toBe(200)
  const text = await answer.response.clone().text()
  return { text, body: JSON.parse(text) as Answer }
}

async function mediaManager(): Promise<string> {
  const id = await seedMember({ fullName: 'Player Six' })
  const seat = await env.DB.prepare('SELECT id FROM board_members WHERE slug = ?').bind(MEDIA_MANAGER_SEAT).first<{ id: string }>()
  if (!seat) await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [id])
  else {
    await env.DB.prepare(`INSERT INTO board_seat_assignments (id, seat_id, member_id, started_at) VALUES (?, ?, ?, datetime('now'))`)
      .bind(`term-${crypto.randomUUID()}`, seat.id, id).run()
  }
  return id
}

beforeEach(() => {
  resetHarness()
  flags.listsOn = true
})

describe('who may search', () => {
  it('lets in an LCA admin with a second factor, the President seat\'s holder and the Media manager seat\'s holder', async () => {
    const name = unique('Quinby Sample')
    const found = await seedMember({ fullName: name })
    const admin = await seedMember({ role: 'lca_admin' })
    const president = await seedMember()
    await seedPresident(president)
    const media = await mediaManager()
    for (const as of [admin, president, media]) {
      const { body } = await read(as, `?q=${encodeURIComponent(name)}`)
      expect(body.people, as).toEqual([{ id: found, name }])
    }
  })

  it('refuses anyone signed out, an admin without a second factor, a plain member, an LCA Observer, and the seat while MAIL_LISTS_ON is unset', async () => {
    const name = unique('Quinby Sample')
    await seedMember({ fullName: name })
    const query = `?q=${encodeURIComponent(name)}`
    expect((await ask(undefined, query)).status).toBe(401)
    expect((await ask(await seedMember({ role: 'lca_admin' }), query, 'aal1')).status).toBe(403)
    for (const role of ['member', 'lca_observer', 'club_rep', 'tournament_director', 'lca_officer']) {
      const refused = await ask(await seedMember({ role }), query)
      expect(refused.status, role).toBe(403)
      expect(Object.keys(await refused.json()), role).toEqual(['error'])
    }
    const media = await mediaManager()
    flags.listsOn = false
    expect((await ask(media, query)).status).toBe(403)
  })
})

describe('the search', () => {
  it('finds members by any part of the name, case blind, and leaves out guests', async () => {
    const stem = unique('Ravelin')
    const one = await seedMember({ fullName: `${stem} Alpha` })
    const two = await seedMember({ fullName: `Player ${stem} Beta` })
    await seedMember({ fullName: `${stem} Walk-in`, role: 'guest' })
    const admin = await seedMember({ role: 'lca_admin' })
    const { body } = await read(admin, `?q=${encodeURIComponent(stem.toLowerCase())}`)
    expect(body.people.map((p) => p.id).sort()).toEqual([one, two].sort())
    expect(body.more).toBe(false)
  })

  it('answers no one for fewer than two characters, with the words trimmed', async () => {
    const admin = await seedMember({ role: 'lca_admin' })
    for (const query of ['', '?q=', '?q=a', '?q=%20a%20']) {
      const { body } = await read(admin, query)
      expect(body, query).toEqual({ people: [], more: false })
    }
  })

  it('matches % and _ as themselves', async () => {
    const stem = unique('Tamsin')
    const literal = await seedMember({ fullName: `${stem} 100% Sure` })
    await seedMember({ fullName: `${stem} 1000 Sure` })
    const admin = await seedMember({ role: 'lca_admin' })
    expect((await read(admin, `?q=${encodeURIComponent(`${stem} 100%`)}`)).body.people.map((p) => p.id)).toEqual([literal])
    expect((await read(admin, `?q=${encodeURIComponent(`${stem} 10_`)}`)).body.people).toEqual([])
  })
})

describe('the pages', () => {
  it('pages by name, then id, with more while rows stand after the page', async () => {
    const stem = unique('Ulmara')
    for (const letter of ['E', 'B', 'D', 'A', 'C']) await seedMember({ fullName: `${stem} ${letter}` })
    const admin = await seedMember({ role: 'lca_admin' })
    const q = `?q=${encodeURIComponent(stem)}`
    const first = (await read(admin, `${q}&limit=2`)).body
    const second = (await read(admin, `${q}&limit=2&offset=2`)).body
    const third = (await read(admin, `${q}&limit=2&offset=4`)).body
    expect([first, second, third].map((page) => [page.people.map((p) => String(p.name).slice(-1)), page.more])).toEqual([
      [['A', 'B'], true],
      [['C', 'D'], true],
      [['E'], false],
    ])
  })

  it('gives six by default, at most fifty however many are asked, and takes a limit or offset that is not a whole number as the default', async () => {
    const stem = unique('Vespera')
    for (let i = 0; i < PEOPLE_SEARCH_MAX + 3; i++) await seedMember({ fullName: `${stem} ${String(i).padStart(3, '0')}` })
    const admin = await seedMember({ role: 'lca_admin' })
    const q = `?q=${encodeURIComponent(stem)}`
    expect(PEOPLE_SEARCH_PAGE).toBe(6)
    expect((await read(admin, q)).body.people).toHaveLength(6)
    const capped = (await read(admin, `${q}&limit=500`)).body
    expect(capped.people).toHaveLength(PEOPLE_SEARCH_MAX)
    expect(capped.more).toBe(true)
    for (const odd of ['&limit=-3', '&limit=two', '&limit=2.5', '&offset=-1&limit=abc']) {
      const page = (await read(admin, `${q}${odd}`)).body
      expect(page.people, odd).toHaveLength(6)
      expect(String(page.people[0].name), odd).toBe(`${stem} 000`)
    }
    expect((await read(admin, `${q}&limit=0`)).body.people).toHaveLength(1)
  })
})

describe('no address is ever answered', () => {
  it('holds no @ and no field but id and name, whatever is searched, an address or a part of one among them', async () => {
    const stem = unique('Wrenfield')
    const secret = `wrenhidden${seq}`
    await seedMember({ fullName: `${stem} Player`, email: `${secret}@example.org` })
    await seedMember({ fullName: 'Player Nine', email: `${stem.replace(/\s+/g, '').toLowerCase()}@example.org` })
    const admin = await seedMember({ role: 'lca_admin' })
    const media = await mediaManager()
    const searches = [stem, `${stem} Player`, secret, `${secret}@example.org`, '@example.org', 'example.org', '@', 'example', 'org', '.org', 'Player']
    for (const as of [admin, media]) {
      for (const words of searches) {
        const { text, body } = await read(as, `?q=${encodeURIComponent(words)}&limit=50`)
        expect(text, words).not.toContain('@')
        expect(text.toLowerCase(), words).not.toContain('email')
        for (const person of body.people) expect(Object.keys(person).sort(), words).toEqual(['id', 'name'])
      }
    }
    // An address, or a part of one that is in no name, finds no one: the email is never searched.
    for (const words of [secret, `${secret}@example.org`, 'example.org']) {
      expect((await read(admin, `?q=${encodeURIComponent(words)}`)).body.people, words).toEqual([])
    }
    expect((await read(admin, `?q=${encodeURIComponent(stem)}`)).body.people.map((p) => p.name)).toEqual([`${stem} Player`])
  })
})
