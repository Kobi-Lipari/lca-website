// test/integration/contracts/home.test.ts
// GET /api/home keeps its contract (domain/contracts/home.ts): the real
// handler, once with nothing listed (the Clubs floor), once with an LCA event
// open for entries and a partner event on the same weekend, once with an event
// being played. The contract is strict, so a field the endpoint adds or drops
// fails here until the schema says so. Every name is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, it, vi } from 'vitest'
import { contracts } from '../../../domain/contracts'
import { onRequestGet as homeGet } from '../../../functions/api/home'
import { seedTournament } from '../factories'
import { day, freezeClock, thawClock } from '../homeClock'
import { expectContract, invoke, resetHarness } from '../harness'

// These read the posts as they show with the orgNews switch on; test/integration/org-news-off.test.ts reads them with it off.
vi.mock('../../../functions/utils/news/orgNews', () => ({ ORG_NEWS_ON: true }))

beforeEach(async () => {
  resetHarness()
  vi.stubGlobal('caches', undefined)
  freezeClock()
  await env.DB.batch([env.DB.prepare('DELETE FROM tournaments'), env.DB.prepare('DELETE FROM clearinghouse')])
})
afterEach(() => { vi.unstubAllGlobals(); thawClock() })

const contract = contracts['home'].GET

async function answer() {
  return expectContract(await invoke(homeGet, { path: '/api/home' }), contract.response)
}

describe('GET /api/home', () => {
  it('answers its contract on the Clubs floor', async () => {
    await answer()
  })

  it('answers its contract with a Register hero, a partner event on its weekend and the lists', async () => {
    await seedTournament({ name: 'Sample Fall Open', date: day(6) })
    await env.DB.prepare(`UPDATE tournaments SET end_date = ?, organizer = 'Sample Club', time_control = 'G/60' WHERE name = 'Sample Fall Open'`).bind(day(7)).run()
    await env.DB.prepare(
      `INSERT INTO clearinghouse (id, name, start_date, end_date, organizer, city, state, venue, link, is_lca)
       VALUES ('p1', 'Sample Partner Open', ?, '', 'Sample Club', 'Lafayette', 'LA', '', 'https://example.org/sample', 0)`,
    ).bind(day(7)).run()
    await env.DB.prepare(`INSERT INTO lca_posts (id, slug, title, status, published_at) VALUES ('n1', 'sample-news', 'Sample news', 'published', '2026-10-01 09:00:00')`).run()
    await answer()
  })

  it('answers its contract with an event being played and an announced one behind it', async () => {
    await seedTournament({ name: 'Sample Today Open', date: day(0) })
    await seedTournament({ name: 'Sample Later Open', date: day(45), registrationStatus: 'draft' })
    await answer()
  })

  it('answers its contract in the quiet rung, with the Next LCA line', async () => {
    await seedTournament({ name: 'Sample Far Open', date: day(100) })
    await answer()
  })
})
