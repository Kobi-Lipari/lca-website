// test/integration/home.test.ts
// GET /api/home (WS03): the hero ladder and its blocks from real rows. A
// partner-only fixture draws no Register and no count, no field is personal,
// blocks whose source is not built are null, the cache headers follow the mode,
// out-of-state rows never take the hero, a completed event and a hidden draft
// are in no block. Every name is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts } from '../../domain/contracts'
import { onRequestGet as homeGet, onRequestOptions as homeOptions } from '../../functions/api/home'
import { answerHome } from '../../functions/utils/events/home'
import { seedTournament } from './factories'
import { clearPosts, seedPost } from './helpers/news'
import { day, freezeClock, thawClock } from './homeClock'
import { expectContract, invoke, resetHarness } from './harness'

// These read the posts as they show with the orgNews switch on; test/integration/org-news-off.test.ts reads them with it off.
vi.mock('../../functions/utils/news/orgNews', () => ({ ORG_NEWS_ON: true }))

// The runtime's edge cache outlives a test, so every case but the caching one reads the rows: with no cache.
// Nothing listed to start with: the migrations' own events and partner rows are cleared, and each case adds its own.
beforeEach(async () => {
  resetHarness()
  vi.stubGlobal('caches', undefined)
  freezeClock()
  await env.DB.batch([env.DB.prepare('DELETE FROM tournaments'), env.DB.prepare('DELETE FROM clearinghouse')])
})
afterEach(() => { vi.unstubAllGlobals(); thawClock() })

const contract = contracts.home.GET

async function partner(id: string, startIn: number, o: { state?: string; syncedAt?: string } = {}): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO clearinghouse (id, name, start_date, end_date, organizer, city, state, venue, link, is_lca, synced_at)
     VALUES (?1, ?2, ?3, '', 'Sample Club', 'Lafayette', ?4, '', 'https://example.org/sample', 0, COALESCE(?5, datetime('now')))`,
  ).bind(id, `Sample Partner ${id}`, day(startIn), o.state ?? 'LA', o.syncedAt ?? null).run()
}

async function read() {
  const res = await invoke(homeGet, { path: '/api/home' })
  expect(res.status).toBe(200)
  const body = await expectContract(res, contract.response)
  return { body, headers: res.response.headers }
}

describe('GET /api/home', () => {
  it('answers the Clubs floor with every block empty when nothing is listed', async () => {
    const { body } = await read()
    expect(body.hero.mode).toBe('clubs')
    expect(body).toMatchObject({ week: null, recap: null, featured_festival: null, upcoming: [] })
  })

  it('answers OPTIONS', async () => {
    const res = await invoke(homeOptions, { method: 'OPTIONS', path: '/api/home' })
    expect(res.status).toBe(204)
  })

  it('draws no Register and no count for a partner-only fixture, and links the organizer\'s site', async () => {
    await partner('p1', 3)
    const { body } = await read()
    expect(body.hero).toMatchObject({ mode: 'nearby', events: [{ tag: 'partner', external: true, href: 'https://example.org/sample' }] })
    const text = JSON.stringify(body)
    expect(text).not.toMatch(/register/i)
    expect(text).not.toMatch(/"registered"|"maxPlayers"|"priceFrom"/)
  })

  it('takes an LCA event with entries open as the Register rung, with its price and dates', async () => {
    await seedTournament({ name: 'Sample Spring Open', date: day(20), entryFee: 30, maxPlayers: 40, sections: [{ name: 'Open', entryFee: 30 }, { name: 'Reserve', entryFee: 20 }] })
    const { body } = await read()
    expect(body.hero).toMatchObject({
      mode: 'register', registration: 'open', priceFrom: 20, registered: 0, maxPlayers: 40,
      event: { name: 'Sample Spring Open', tag: 'lca', sections: ['Open', 'Reserve'], date: day(20) },
    })
  })

  it('carries no personal field, in the hero or anywhere else', async () => {
    await seedTournament({ date: day(5) })
    const { body } = await read()
    const keys = new Set<string>()
    const walk = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(walk)
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { keys.add(k); walk(x) }
    }
    walk(body)
    for (const personal of ['entered', 'isEntered', 'board', 'color', 'finished', 'place', 'memberId', 'email', 'you']) expect(keys.has(personal), personal).toBe(false)
    expect(JSON.stringify(body)).not.toMatch(/You're entered|You finished/)
  })

  it('leaves out of state rows, a completed event and a hidden draft', async () => {
    await partner('tx', 2, { state: 'TX' })
    await seedTournament({ name: 'Sample Hidden Draft', date: day(4), isVisible: false })
    await seedTournament({ name: 'Sample Finished Open', date: day(-1), status: 'completed' })
    const { body } = await read()
    expect(body.hero.mode).toBe('clubs')
    expect(JSON.stringify(body)).not.toMatch(/Hidden Draft|Finished Open|"tx"/)
  })

  it('drops every partner row when the newest sync is more than 3 days old, and keeps the LCA rows', async () => {
    await partner('old', 2, { syncedAt: '2020-01-01 00:00:00' })
    expect((await read()).body.hero.mode).toBe('clubs')
    await seedTournament({ name: 'Sample Fall Open', date: day(4) })
    const { body } = await read()
    expect(body.hero).toMatchObject({ mode: 'lastCall', event: { name: 'Sample Fall Open' } })
    expect(JSON.stringify(body)).not.toContain('Partner old')
  })

  it('keeps a hidden draft out of every rung, the upcoming list and the Next LCA line', async () => {
    await seedTournament({ name: 'Sample Hidden Draft', date: day(100), isVisible: false })
    await seedTournament({ name: 'Sample Listed Open', date: day(120) })
    const { body } = await read()
    expect(body.hero.mode).toBe('quiet')
    expect(JSON.stringify(body)).not.toContain('Hidden Draft')
    expect(body.upcoming.map((e) => e.name)).toEqual(['Sample Listed Open'])
    expect(body.hero).toMatchObject({ nextLca: { status: 'open', event: { name: 'Sample Listed Open' } } })
  })

  it('names the Louisiana partner events a hero event\'s weekend shares, as the organizer\'s link', async () => {
    await seedTournament({ name: 'Sample Fall Open', date: day(6) })
    await partner('p2', 6)
    const { body } = await read()
    expect(body.hero).toMatchObject({ mode: 'lastCall', alsoThisWeekend: { tag: 'partner', id: 'p2' } })
  })

  it('keeps the answer a minute at the edge, and fifteen seconds while an LCA event is being played', async () => {
    await seedTournament({ date: day(10) })
    expect((await read()).headers.get('Cache-Control')).toBe('public, max-age=0, s-maxage=60')
    await env.DB.prepare('UPDATE tournaments SET date = ?').bind(day(0)).run()
    const { body, headers } = await read()
    expect(body.hero.mode).toBe('eventDay')
    expect(headers.get('Cache-Control')).toBe('public, max-age=0, s-maxage=15')
  })

  it('lists the three latest published posts with their weekday, never a draft', async () => {
    await env.DB.prepare('DELETE FROM lca_posts').run()
    const add = (id: string, status: string, at: string) => env.DB.prepare(`INSERT INTO lca_posts (id, slug, title, status, published_at) VALUES (?1, ?1, ?2, ?3, ?4)`).bind(id, `Sample ${id}`, status, at).run()
    await add('a', 'published', '2026-10-01 09:00:00')
    await add('b', 'published', '2026-10-02 09:00:00')
    await add('c', 'published', '2026-10-03 09:00:00')
    await add('d', 'published', '2026-10-04 09:00:00')
    await add('e', 'draft', '2026-10-05 09:00:00')
    const { body } = await read()
    expect(body.news.map((n) => n.id)).toEqual(['d', 'c', 'b'])
    expect(body.news[0]).toMatchObject({ date: 'Sun, Oct 4, 2026', href: '/news/d' })
  })

  it('lists the same posts the News page may list: a hidden post and an unpromoted mirrored post are left out', async () => {
    await clearPosts()
    await seedPost({ slug: 'written-here', title: 'Written here', published: '2026-10-04' })
    await seedPost({ slug: 'fb-701', source: 'facebook', facebookId: '701', title: 'Not given a page', published: '2026-10-05' })
    await seedPost({ slug: 'hidden-one', hidden: true, title: 'Hidden one', published: '2026-10-06' })
    await seedPost({ slug: 'shown-one', source: 'facebook', facebookId: '702', promoted: true, title: 'Shown one', published: '2026-10-03' })
    const { body } = await read()
    expect(body.news.map((n) => n.href)).toEqual(['/news/written-here', '/news/shown-one'])
  })

  it('sends the newest state and scholastic titles, and null once the newest is more than 13 months old', async () => {
    await env.DB.prepare('DELETE FROM state_champions').run()
    const year = Number(day(0).slice(0, 4))
    const add = (id: string, y: number, kind: string, name: string) => env.DB.prepare(`INSERT INTO state_champions (id, year, title, champion, kind) VALUES (?1, ?2, ?3, ?4, ?5)`).bind(id, y, `${kind} Title`, name, kind).run()
    await add('s1', year - 1, 'state', 'Sample Player One')
    await add('s2', year, 'state', 'Sample Player Two')
    await add('c1', year, 'scholastic', 'Sample Player Three')
    expect((await read()).body.champions).toEqual([
      { year, title: 'state Title', name: 'Sample Player Two' },
      { year, title: 'scholastic Title', name: 'Sample Player Three' },
    ])
    await env.DB.prepare('UPDATE state_champions SET year = year - 3').run()
    expect((await read()).body.champions).toBeNull()
    await env.DB.prepare('DELETE FROM state_champions').run()
    expect((await read()).body.champions).toBeNull()
  })

  it('keeps its answer at the edge under one key, and serves the kept answer again without reading the rows', async () => {
    const kept = new Map<string, Response>()
    const cache = {
      match: async (key: string) => kept.get(key)?.clone(),
      put: async (key: string, response: Response) => { kept.set(key, response) },
    }
    const context = () => ({ request: new Request('https://lca-website.pages.dev/api/home'), env, waitUntil: (work: Promise<unknown>) => { void work } }) as never
    const first = await answerHome(context(), cache)
    expect(((await first.json()) as { hero: { mode: string } }).hero.mode).toBe('clubs')
    await seedTournament({ date: day(4) })
    expect([...kept.keys()]).toEqual(['https://lca-website.pages.dev/api/home'])
    const again = await answerHome(context(), cache)
    expect(((await again.json()) as { hero: { mode: string } }).hero.mode).toBe('clubs')
    expect(((await (await answerHome(context(), null)).json()) as { hero: { mode: string } }).hero.mode).toBe('lastCall')
  })
})
