// test/integration/contracts/events-partner.test.ts
// GET /api/events/partner/:slug keeps its contract (domain/contracts/events.ts): the real handler, listings written
// here. Every name is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { onRequestGet as partnerGet } from '../../../functions/api/events/partner/[slug]'
import { seedTournament } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

beforeEach(async () => {
  await resetHarness()
  await env.DB.batch([env.DB.prepare('DELETE FROM clearinghouse'), env.DB.prepare('DELETE FROM tournaments')])
})

const contract = contracts['events/partner/[slug]'].GET
const ask = (slug: string) => invoke(partnerGet, { path: `/api/events/partner/${slug}`, params: { slug } })

async function seed(id: string, over: Record<string, string | number | null> = {}): Promise<void> {
  const row = { name: 'Gulfport Open', start_date: '2099-12-05', end_date: null, organizer: 'Example Partner Club', city: 'Gulfport', state: 'MS', venue: null, rating_system: null, eligibility: null, contact: null, link: 'partner.example.org', is_lca: 0, ...over }
  await env.DB.prepare(
    `INSERT INTO clearinghouse (id, slug, name, start_date, end_date, organizer, city, state, venue, rating_system, eligibility, contact, link, is_lca)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, id, row.name, row.start_date, row.end_date, row.organizer, row.city, row.state, row.venue, row.rating_system, row.eligibility, row.contact, row.link, row.is_lca).run()
}

describe('GET /api/events/partner/[slug] contract', () => {
  it('holds, with blank fields null and the other events in the same city listed', async () => {
    await seed('gulfport-open-2099-12-05')
    await seed('gulfport-blitz-2099-12-20', { name: 'Gulfport Blitz', start_date: '2099-12-20' })
    await seed('mobile-open-2099-12-06', { name: 'Mobile Open', city: 'Mobile', state: 'AL' })
    const result = await ask('gulfport-open-2099-12-05')
    expect(result.status).toBe(200)
    const body = await expectContract(result, contract.response)
    expect(body.listing).toMatchObject({ slug: 'gulfport-open-2099-12-05', venue: null, contact: null, link: 'partner.example.org' })
    expect(body.also_near.map((e) => e.id)).toEqual(['gulfport-blitz-2099-12-20'])
  })

  it('lists the events nearest this one\'s own date first, not nearest today', async () => {
    await seed('gulfport-open-2099-12-05')
    for (const day of ['2099-03-01', '2099-03-08', '2099-03-15', '2099-03-22', '2099-11-28', '2099-12-12']) await seed(`other-${day}`, { name: `Other ${day}`, start_date: day })
    const body = await expectContract(await ask('gulfport-open-2099-12-05'), contract.response)
    expect(body.also_near.map((e) => e.id)).toEqual(['other-2099-11-28', 'other-2099-12-12', 'other-2099-03-22', 'other-2099-03-15'])
  })

  it('answers 404 for an unknown slug and for a listing that is an LCA event itself', async () => {
    await seed('our-own-2099-12-05', { is_lca: 1 })
    expect((await ask('nothing-here')).status).toBe(404)
    expect((await ask('our-own-2099-12-05')).status).toBe(404)
  })

  it('finds a listing by its id when the sync has not written a slug yet', async () => {
    await env.DB.prepare("INSERT INTO clearinghouse (id, name, start_date, is_lca) VALUES ('old-2099-11-01', 'Old Row', '2099-11-01', 0)").run()
    const body = await expectContract(await ask('old-2099-11-01'), contract.response)
    expect(body.listing.slug).toBe('old-2099-11-01')
  })

  it('never lists a hidden draft among the events near', async () => {
    await seed('gulfport-open-2099-12-05')
    await seedTournament({ id: 'hidden', isVisible: false, date: '2099-12-06' })
    const body = await expectContract(await ask('gulfport-open-2099-12-05'), contract.response)
    expect(body.also_near).toEqual([])
  })
})
