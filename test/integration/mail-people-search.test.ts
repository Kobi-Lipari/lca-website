// test/integration/mail-people-search.test.ts
//
// GET /api/admin/mail/people-search, the letter pickers' member search (functions/api/admin/mail/people-search.ts),
// through the real handler: who is let in (an LCA admin with a second factor, the President seat's holder, the Media
// manager seat's holder while MAIL_LISTS_ON is set) and who is refused (signed out, an admin without a second factor,
// a plain member, an LCA Observer, the seat with the switch unset); the search by name alone; the same-name hint, the
// start of each address up to where it differs from the others of that name, never the @ or past it, or plain words
// for members of one name who share one address, with names grouped as SQLite compares them, and read across every
// findable member so twins on different pages both get one; the pages, their order, the default, the cap and an offset past it; and that
// no answer ever holds an address, or an @ anywhere, whatever is searched: a name with an @, a name that
// is the member's own email before its @, and the placeholder name of a past member are never found.
// Every name and address here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SAME_EMAIL_HINT } from '../../domain/mail/sameNameHints'
import { PAST_MEMBER_NAME } from '../../domain/members/pastMember'
import { onRequestGet as search, PEOPLE_SEARCH_MAX, PEOPLE_SEARCH_MAX_OFFSET, PEOPLE_SEARCH_PAGE } from '../../functions/api/admin/mail/people-search'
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

it('never finds a child\'s profile, which a guardian holds, nor counts one among the members of a name', async () => {
  const admin = await seedMember({ role: 'lca_admin' })
  const name = unique('Zelda Sample')
  const adult = await seedMember({ fullName: name })
  const child = await seedMember({ fullName: name })
  await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(admin, child).run()
  expect((await read(admin, `?q=${encodeURIComponent(name)}`)).body.people).toEqual([{ id: adult, name }])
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

  it('answers an empty page for an offset past the furthest a page may start, never the same page again', async () => {
    const stem = unique('Vespera')
    await seedMember({ fullName: `${stem} One` })
    const admin = await seedMember({ role: 'lca_admin' })
    const q = `?q=${encodeURIComponent(stem)}`
    expect((await read(admin, `${q}&offset=${PEOPLE_SEARCH_MAX_OFFSET + 1}`)).body).toEqual({ people: [], more: false })
    expect((await read(admin, `${q}&offset=999999999`)).body).toEqual({ people: [], more: false })
    expect((await read(admin, q)).body.people).toHaveLength(1)
  })
})

describe('the same-name hint', () => {
  /** The people the search answers for these words, as { name, hint } by id. */
  async function hintsFor(as: string, words: string, query = '') {
    const { body } = await read(as, `?q=${encodeURIComponent(words)}&limit=50${query}`)
    return Object.fromEntries(body.people.map((p) => [String(p.id), p.hint]))
  }

  it('tells two of one name apart at the first character where their addresses differ, and gives a unique name none', async () => {
    const stem = unique('Zennor')
    const d = `example${seq}`
    const one = await seedMember({ fullName: `${stem} Pat Lee`, email: `pat.lee@${d}.com` })
    const two = await seedMember({ fullName: `${stem} Pat Lee`, email: `pat.l2@${d}.org` })
    const alone = await seedMember({ fullName: `${stem} Sole`, email: `sole@${d}.org` })
    const admin = await seedMember({ role: 'lca_admin' })
    const { body } = await read(admin, `?q=${encodeURIComponent(stem)}`)
    expect(body.people.find((p) => p.id === alone)).toEqual({ id: alone, name: `${stem} Sole` })
    expect(await hintsFor(admin, stem)).toEqual({ [one]: 'pat.le•••', [two]: 'pat.l2•••', [alone]: undefined })
  })

  it('gives each of three the shortest start no other shares', async () => {
    const stem = unique('Zennor')
    const d = `example${seq}`
    const a = await seedMember({ fullName: `${stem} Sam`, email: `sam.one@${d}.org` })
    const b = await seedMember({ fullName: `${stem} Sam`, email: `sam.two@${d}.org` })
    const c = await seedMember({ fullName: `${stem} Sam`, email: `sam.tess@${d}.com` })
    const admin = await seedMember({ role: 'lca_admin' })
    expect(await hintsFor(admin, stem)).toEqual({ [a]: 'sam.o•••', [b]: 'sam.tw•••', [c]: 'sam.te•••' })
  })

  it('reads a long shared start to its end, stops before the @ when the difference lies only after it, and compares names case blind', async () => {
    const stem = unique('Zennor')
    const d = `example${seq}`
    const long1 = await seedMember({ fullName: `${stem} Long`, email: `chesslover.team.lafayette1@${d}.org` })
    const long2 = await seedMember({ fullName: `${stem} long`, email: `chesslover.team.lafayette2@${d}.org` })
    const at1 = await seedMember({ fullName: `${stem} Jo`, email: `jo@${d}.org` })
    const at2 = await seedMember({ fullName: `${stem} Jo`, email: `jo@${d}.com` })
    const admin = await seedMember({ role: 'lca_admin' })
    expect(await hintsFor(admin, stem)).toEqual({
      [long1]: 'chesslover.team.lafayette1•••',
      [long2]: 'chesslover.team.lafayette2•••',
      [at1]: 'jo•••',
      [at2]: 'jo•••',
    })
  })

  it('stops before the @ where one address is the start of another, so never shows the whole shorter one', async () => {
    const stem = unique('Zennor')
    const d = `example${seq}`
    const short = await seedMember({ fullName: `${stem} Ann`, email: `ann@${d}.org` })
    const long = await seedMember({ fullName: `${stem} Ann`, email: `ann@${d}.org.sample` })
    const admin = await seedMember({ role: 'lca_admin' })
    expect(await hintsFor(admin, stem)).toEqual({ [short]: 'ann•••', [long]: 'ann•••' })
  })

  it('gives members of one name who share one address words with no part of it, and the others of that name their start', async () => {
    const stem = unique('Zennor')
    const d = `example${seq}`
    // One household's address on two members, once in capitals with spaces round it, and a third of the name elsewhere.
    const one = await seedMember({ fullName: `${stem} Kim`, email: `kim.house@${d}.org` })
    const two = await seedMember({ fullName: `${stem} Kim`, email: `  KIM.House@${d}.org ` })
    const other = await seedMember({ fullName: `${stem} Kim`, email: `kim.other@${d}.org` })
    // Two of another name whose addresses differ only at the end of the part before the @.
    const end1 = await seedMember({ fullName: `${stem} Lee`, email: `lee.player1@${d}.org` })
    const end2 = await seedMember({ fullName: `${stem} Lee`, email: `lee.player2@${d}.org` })
    const admin = await seedMember({ role: 'lca_admin' })
    const { text } = await read(admin, `?q=${encodeURIComponent(stem)}`)
    expect(text).not.toContain('kim.house')
    expect(text).not.toContain(`${d}.org`)
    expect(await hintsFor(admin, stem)).toEqual({
      [one]: SAME_EMAIL_HINT,
      [two]: SAME_EMAIL_HINT,
      [other]: 'kim.o•••',
      [end1]: 'lee.player1•••',
      [end2]: 'lee.player2•••',
    })
  })

  it('groups an accented name as SQLite compares it, so two of one accented name get their hints', async () => {
    const stem = unique('Zennor')
    const d = `example${seq}`
    const e1 = await seedMember({ fullName: `${stem} Émile Broussard`, email: `emile.b@${d}.org` })
    const e2 = await seedMember({ fullName: `${stem} Émile Broussard`, email: `emile.k@${d}.org` })
    const admin = await seedMember({ role: 'lca_admin' })
    expect(await hintsFor(admin, stem)).toEqual({ [e1]: 'emile.b•••', [e2]: 'emile.k•••' })
  })

  it('gives twins their hints when they stand on different pages, the same on every page', async () => {
    const stem = unique('Zennor')
    const d = `example${seq}`
    await seedMember({ fullName: `${stem} Aaron`, email: `aaron@${d}.org` })
    const t1 = await seedMember({ fullName: `${stem} Twin`, email: `twin.north@${d}.org` })
    const t2 = await seedMember({ fullName: `${stem} Twin`, email: `twin.south@${d}.org` })
    const admin = await seedMember({ role: 'lca_admin' })
    const q = `?q=${encodeURIComponent(stem)}&limit=2`
    const first = (await read(admin, q)).body
    const second = (await read(admin, `${q}&offset=2`)).body
    const twins = [...first.people, ...second.people].filter((p) => String(p.name).endsWith('Twin'))
    expect(twins.map((p) => p.id).sort()).toEqual([t1, t2].sort())
    expect(first.people.map((p) => String(p.name))).toEqual([`${stem} Aaron`, `${stem} Twin`])
    expect(second.people).toHaveLength(1)
    expect(Object.fromEntries(twins.map((p) => [String(p.id), p.hint]))).toEqual({ [t1]: 'twin.n•••', [t2]: 'twin.s•••' })
    // A search that finds one twin alone on its page still gives it its hint.
    const alone = (await read(admin, `?q=${encodeURIComponent(`${stem} Twin`)}&limit=1`)).body
    expect(alone.people).toHaveLength(1)
    expect(alone.people[0].hint).toBe(alone.people[0].id === t1 ? 'twin.n•••' : 'twin.s•••')
  })
})

describe('no address is ever answered', () => {
  it('holds no address, no @ at all, and no field but id, name and hint, whatever is searched', async () => {
    const stem = unique('Wrenfield')
    const d = `example${seq}`
    const secret = `wrenhidden${seq}`
    const local = `wrenlocal${seq}`
    const seeded: string[] = []
    const member = async (fullName: string, email: string) => {
      seeded.push(email)
      return seedMember({ fullName, email })
    }
    await member(`${stem} Player`, `${secret}@${d}.org`)
    await member('Player Nine', `${stem.replace(/\s+/g, '').toLowerCase()}@${d}.org`)
    // Twins whose addresses differ only after the @: their hints stop before it.
    await member(`${stem} Twin`, `twin@${d}.org`)
    await member(`${stem} Twin`, `twin@${d}.com`)
    // Names that are, or give away, an address: never found.
    const atName = await member(`${stem} ${secret}@${d}.org`, `${secret}.at@${d}.org`)
    const localName = await member(local.toUpperCase(), `${local}@${d}.org`)
    const placeholder = await member(PAST_MEMBER_NAME, `${secret}.past@${d}.org`)
    const admin = await seedMember({ role: 'lca_admin' })
    const president = await seedMember()
    await seedPresident(president)
    const media = await mediaManager()
    const hidden = [atName, localName, placeholder]
    const searches = [stem, `${stem} Player`, `${stem} Twin`, secret, `${secret}@${d}.org`, `@${d}.org`, `${d}.org`, '@', d, 'org', '.org', 'Player', local, local.toUpperCase(), 'Past member', PAST_MEMBER_NAME, 'name to be added', 'Twin']
    let hinted = 0
    for (const as of [admin, president, media]) {
      for (const words of searches) {
        const { text, body } = await read(as, `?q=${encodeURIComponent(words)}&limit=50`)
        for (const address of seeded) expect(text, words).not.toContain(address)
        expect(text.toLowerCase(), words).not.toContain('email')
        for (const person of body.people) {
          expect(['id', 'name', 'hint'], words).toEqual(expect.arrayContaining(Object.keys(person)))
          expect(Object.keys(person), words).toEqual(expect.arrayContaining(['id', 'name']))
          expect(String(person.name), words).not.toContain('@')
          if ('hint' in person) {
            hinted++
            expect(String(person.hint), words).toMatch(/•••$/)
          }
          expect(hidden, words).not.toContain(person.id)
          expect(person.name, words).not.toBe(PAST_MEMBER_NAME)
        }
        // No @ anywhere, a hint's included.
        expect(text, words).not.toContain('@')
      }
    }
    expect(hinted).toBeGreaterThan(0)
    // An address, or a part of one that is in no name, finds no one: the email is never searched.
    for (const words of [secret, `${secret}@${d}.org`, `${d}.org`]) {
      expect((await read(admin, `?q=${encodeURIComponent(words)}`)).body.people, words).toEqual([])
    }
    expect((await read(admin, `?q=${encodeURIComponent(`${stem} P`)}`)).body.people.map((p) => p.name)).toEqual([`${stem} Player`])
  })
})
