// test/integration/contracts/events.test.ts
// GET /api/events keeps its contract (domain/contracts/events.ts): the real
// handler, LCA rows from the factories and partner rows written here, so the
// merge, the listing rule, the filters and the sort are all read from the
// answer. Every name is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { onRequestGet as eventsGet } from '../../../functions/api/events'
import { seedClub, seedTournament } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

beforeEach(async () => {
  await resetHarness()
  await env.DB.batch([env.DB.prepare('DELETE FROM clearinghouse'), env.DB.prepare('DELETE FROM tournaments')])
})

const contract = contracts['events'].GET

async function seedPartner(opts: { id: string; name: string; start: string; end?: string | null; city?: string | null; state?: string | null; link?: string | null; isLca?: number; ratingSystem?: string | null }): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO clearinghouse (id, slug, name, start_date, end_date, organizer, city, state, venue, rating_system, link, is_lca)
     VALUES (?, ?, ?, ?, ?, 'Gulf Chess Club', ?, ?, 'Hall B', ?, ?, ?)`,
  ).bind(opts.id, opts.id, opts.name, opts.start, opts.end ?? null, opts.city ?? 'Mobile', opts.state ?? 'AL', opts.ratingSystem ?? 'US Chess', opts.link ?? 'chess.example.org/entry', opts.isLca ?? 0).run()
}

const ask = (query = '') => invoke(eventsGet, { path: `/api/events${query}` })

describe('GET /api/events contract', () => {
  it('holds, merging LCA events and partner listings by date, counts and prices on LCA rows only', async () => {
    const clubId = await seedClub({ name: 'Kenner Chess Club' })
    const lca = await seedTournament({ clubId, date: '2099-03-06', maxPlayers: 40, entryFee: 30, sections: [{ name: 'Open', entryFee: 30 }, { name: 'U1200', entryFee: 20 }] })
    await seedPartner({ id: 'bayou-open-2099-02-20', name: 'Bayou Open', start: '2099-02-20' })

    const result = await ask()
    expect(result.status).toBe(200)
    expect(result.response.headers.get('Cache-Control')).toBe('public, max-age=60')
    const body = await expectContract(result, contract.response)

    expect(body.events.map((e) => [e.source, e.id])).toEqual([['partner', 'bayou-open-2099-02-20'], ['lca', lca]])
    const lcaRow = body.events[1]
    expect(lcaRow).toMatchObject({
      source: 'lca', slug: lca, city: 'Kenner', state: 'LA', organizer: 'Kenner Chess Club',
      registered_count: 0, capacity: 40, price_now: 20, price_next: null, next_price_change: null, status: 'open', type: 'classical',
    })
    const partner = body.events[0]
    expect(partner).toMatchObject({ source: 'partner', slug: 'bayou-open-2099-02-20', external_url: 'https://chess.example.org/entry', status: 'listed', state: 'AL' })
    expect(Object.keys(partner)).not.toContain('registered_count')
    expect(Object.keys(partner)).not.toContain('price_now')
  })

  it('never lists a hidden draft, and leaves out a listing that is an LCA event itself', async () => {
    await seedTournament({ id: 'hidden-draft', date: '2099-03-06', isVisible: false, registrationStatus: 'draft' })
    const shown = await seedTournament({ date: '2099-03-07' })
    await seedPartner({ id: 'our-own-2099-03-08', name: 'Our Own', start: '2099-03-08', isLca: 1 })
    const body = await expectContract(await ask(), contract.response)
    expect(body.events.map((e) => e.id)).toEqual([shown])
  })

  it('gives a bare link https://, and no link at all for one that cannot be opened', async () => {
    await seedPartner({ id: 'a-2099-04-01', name: 'A', start: '2099-04-01', link: 'javascript:alert(1)' })
    await seedPartner({ id: 'b-2099-04-02', name: 'B', start: '2099-04-02', link: 'not a link' })
    await seedPartner({ id: 'c-2099-04-03', name: 'C', start: '2099-04-03', link: '' })
    const body = await expectContract(await ask(), contract.response)
    expect(body.events.map((e) => e.external_url)).toEqual([null, null, null])
  })

  it('holds the region to Louisiana and its neighbors by default, and narrows by Region and state', async () => {
    const clubId = await seedClub({ name: 'Metairie Chess Club' })
    await env.DB.prepare("UPDATE clubs SET region = 'New Orleans Metro' WHERE id = ?").bind(clubId).run()
    await seedTournament({ id: 'la-event', date: '2099-05-01', clubId })
    await seedPartner({ id: 'la-partner-2099-05-04', name: 'Houma Open', start: '2099-05-04', city: 'Houma', state: 'LA' })
    await seedPartner({ id: 'ms-2099-05-02', name: 'Gulfport Open', start: '2099-05-02', city: 'Gulfport', state: 'MS' })
    await seedPartner({ id: 'fl-2099-05-03', name: 'Tampa Open', start: '2099-05-03', city: 'Tampa', state: 'FL' })
    const ids = async (q: string) => (await expectContract(await ask(q), contract.response)).events.map((e) => e.id)
    expect(await ids('')).toEqual(['la-event', 'ms-2099-05-02', 'la-partner-2099-05-04'])
    expect(await ids('?region=mississippi')).toEqual(['ms-2099-05-02'])
    expect(await ids('?region=louisiana')).toEqual(['la-event', 'la-partner-2099-05-04'])
    // A club's region is known; a partner listing's city is not looked up, so a region choice leaves it out.
    expect(await ids('?region=new-orleans-metro')).toEqual(['la-event'])
    expect(await ids('?region=north-louisiana')).toEqual([])
    expect(await ids('?state=FL&region=nearby')).toEqual([])
    // A choice the page does not offer is the default, never an error.
    expect(await ids('?region=elsewhere&when=sometime&sort=sideways')).toEqual(['la-event', 'ms-2099-05-02', 'la-partner-2099-05-04'])
  })

  it('filters by type, by dates and by sort', async () => {
    await seedPartner({ id: 'zz-2099-06-10', name: 'Zydeco Blitz', start: '2099-06-10', city: 'Mobile', state: 'AL' })
    await seedPartner({ id: 'aa-2099-06-20', name: 'Spring Scholastic Championship', start: '2099-06-20', end: '2099-06-21', city: 'Mobile', state: 'AL' })
    await seedPartner({ id: 'mm-2099-07-04', name: 'Fireworks Open', start: '2099-07-04', city: 'Mobile', state: 'AL' })
    const ids = async (q: string) => (await expectContract(await ask(q), contract.response)).events.map((e) => e.id)
    expect(await ids('?type=blitz')).toEqual(['zz-2099-06-10'])
    expect(await ids('?type=scholastic')).toEqual(['aa-2099-06-20'])
    // A two-day event is in the range when any of its days is.
    expect(await ids('?when=dates&from=2099-06-21&to=2099-06-30')).toEqual(['aa-2099-06-20'])
    expect(await ids('?from=2099-06-11&to=2099-06-19')).toEqual([])
    // Fireworks Open, Spring Scholastic Championship, Zydeco Blitz.
    expect(await ids('?sort=name')).toEqual(['mm-2099-07-04', 'aa-2099-06-20', 'zz-2099-06-10'])
  })

  it('does not list a past event on the upcoming list, and lists it when the range reaches back', async () => {
    await seedPartner({ id: 'old-2020-01-01', name: 'Old Open', start: '2020-01-01' })
    const upcoming = await expectContract(await ask(), contract.response)
    expect(upcoming.events).toEqual([])
    const past = await expectContract(await ask('?from=1900-01-01&to=2020-12-31'), contract.response)
    expect(past.events.map((e) => [e.id, e.status])).toEqual([['old-2020-01-01', 'completed']])
  })
})
