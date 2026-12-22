// test/integration/news-api.test.ts
// GET /api/news (WS10): Latest with its one pin, its filters and its cursor,
// Recent tournaments (at most three finished LCA events, newest first, each with
// the link to the event's own results page) and From the clubs. Every title,
// club and name here is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from 'cloudflare:test'
import { onRequestGet } from '../../functions/api/news'
import { seedClub } from './factories'
import { flushWaitUntil, invoke, resetHarness } from './harness'
import { MIRROR_MARKER } from '../../functions/utils/news/refresh'
import { clearEvents, clearPosts, seedFinishedEvent, seedPost } from './helpers/news'

// These read the posts as they show with the orgNews switch on; test/integration/org-news-off.test.ts reads the feed with it off.
vi.mock('../../functions/utils/news/orgNews', () => ({ ORG_NEWS_ON: true }))

interface Feed {
  news: Array<{ id: string }>
  latest: {
    pinned: { slug: string; pinned_until: string | null } | null
    items: Array<{ slug: string; title: string; category: string | null; source: string; href: string | null; facebook_url: string | null; published_at: string }>
    categories: Record<string, number>
    sources: Record<string, number>
    years: number[]
    next: string | null
  }
  recent: Array<{ id: string; name: string; winners_line: string; winners: Array<{ section: string; names: string[] }> }>
  clubs: Array<{ club_name: string; title: string }>
}

async function feed(query = ''): Promise<Feed> {
  const res = await invoke(onRequestGet, { path: `/api/news${query}` })
  expect(res.status).toBe(200)
  return res.json<Feed>()
}

beforeEach(async () => {
  resetHarness()
  await clearPosts()
  await clearEvents()
})

describe('Latest', () => {
  it('lists published posts newest first, and leaves drafts and club posts out', async () => {
    await seedPost({ slug: 'older', published: '2026-09-01' })
    await seedPost({ slug: 'newer', published: '2026-10-01' })
    await seedPost({ slug: 'draft-one', status: 'draft' })
    const club = await seedClub({ name: 'Sample Chess Club' })
    await env.DB.prepare(`INSERT INTO club_news (id, club_id, title, news_date, excerpt, active_until) VALUES ('cn1', ?, 'Club night moves', '2026-10-05', 'Now on Tuesdays.', '2999-12-31')`).bind(club).run()
    const { latest, clubs } = await feed()
    expect(latest.items.map((i) => i.slug)).toEqual(['newer', 'older'])
    expect(clubs.map((c) => c.title)).toEqual(['Club night moves'])
    expect(latest.items.some((i) => i.slug === 'club-night-moves')).toBe(false)
  })

  it('shows the one pin above the list until its last day, then drops it by itself', async () => {
    await seedPost({ slug: 'pinned-live', pinned: 1, pinnedUntil: '2999-01-01', published: '2026-08-01' })
    await seedPost({ slug: 'pinned-over', pinned: 1, pinnedUntil: '2020-01-01', published: '2026-08-02' })
    await seedPost({ slug: 'plain', published: '2026-10-01' })
    const { latest } = await feed()
    expect(latest.pinned?.slug).toBe('pinned-live')
    expect(latest.pinned?.pinned_until).toBe('2999-01-01')
    // The pin is not repeated in the list; the post whose pin ran out is an ordinary row.
    expect(latest.items.map((i) => i.slug)).toEqual(['plain', 'pinned-over'])
  })

  it('keeps a pin through its last day', async () => {
    const { louisianaToday } = await import('../../functions/utils/news/dates')
    await seedPost({ slug: 'last-day', pinned: 1, pinnedUntil: louisianaToday() })
    expect((await feed()).latest.pinned?.slug).toBe('last-day')
  })

  it('filters by category and by source, with counts that follow the other filter', async () => {
    await seedPost({ slug: 'a', category: 'results', source: 'lca' })
    await seedPost({ slug: 'b', category: 'results', source: 'facebook' })
    await seedPost({ slug: 'c', category: 'board', source: 'lca' })
    const all = await feed()
    expect(all.latest.categories).toEqual({ results: 2, announcements: 0, clubs: 0, scholastic: 0, board: 1 })
    expect(all.latest.sources).toEqual({ all: 3, facebook: 1, lca: 2 })
    const results = await feed('?category=results')
    expect(results.latest.items).toHaveLength(2)
    expect(results.latest.sources).toEqual({ all: 2, facebook: 1, lca: 1 })
    const fbOnly = await feed('?source=facebook')
    expect(fbOnly.latest.items).toHaveLength(1)
    expect(fbOnly.latest.items[0].source).toBe('facebook')
    expect(fbOnly.latest.categories.results).toBe(1)
    const both = await feed('?source=lca&category=results')
    expect(both.latest.items.map((i) => i.slug)).toEqual(['a'])
    expect((await feed('?category=nonsense')).latest.items).toHaveLength(3)
  })

  it('filters by year and lists the years', async () => {
    await seedPost({ slug: 'y25', published: '2025-05-05' })
    await seedPost({ slug: 'y26', published: '2026-05-05' })
    const feedAll = await feed()
    expect(feedAll.latest.years).toEqual([2026, 2025])
    expect((await feed('?year=2025')).latest.items.map((i) => i.slug)).toEqual(['y25'])
  })

  it('loads 10 at a time with a cursor, with no row twice or missing', async () => {
    for (let i = 1; i <= 23; i += 1) await seedPost({ slug: `p${String(i).padStart(2, '0')}`, published: `2026-09-${String((i % 28) + 1).padStart(2, '0')}` })
    const seen: string[] = []
    let cursor: string | null = null
    let pages = 0
    do {
      const page: Feed = await feed(cursor ? `?cursor=${cursor}` : '')
      expect(page.latest.items.length).toBeLessThanOrEqual(10)
      seen.push(...page.latest.items.map((i) => i.slug))
      cursor = page.latest.next
      pages += 1
    } while (cursor && pages < 5)
    expect(pages).toBe(3)
    expect(new Set(seen).size).toBe(23)
    expect(seen).toHaveLength(23)
  })

  it('shows a mirrored post with its own text and a link out until it is promoted', async () => {
    await seedPost({ slug: 'fb-111', source: 'facebook', facebookId: '111', title: 'Open tonight!', summary: 'Doors at 6.' })
    await seedPost({ slug: 'a-story', source: 'facebook', facebookId: '222', promoted: true, title: 'A story' })
    const { latest } = await feed()
    const unpromoted = latest.items.find((i) => i.slug === 'fb-111')!
    expect(unpromoted.href).toBeNull()
    expect(unpromoted.facebook_url).toBe('https://www.facebook.com/example/posts/111')
    expect(latest.items.find((i) => i.slug === 'a-story')!.href).toBe('/news/a-story')
  })

  it('never reads a hidden post', async () => {
    await seedPost({ slug: 'seen' })
    await seedPost({ slug: 'hidden-one', hidden: true })
    await seedPost({ slug: 'hidden-fb', source: 'facebook', hidden: true })
    const { latest } = await feed()
    expect(latest.items.map((i) => i.slug)).toEqual(['seen'])
    expect(latest.sources.all).toBe(1)
  })
})

describe('Recent tournaments', () => {
  it('shows at most three finished LCA events, newest first, each linking to its own results page', async () => {
    for (const [i, date] of ['2026-05-01', '2026-06-01', '2026-07-01', '2026-08-01'].entries()) {
      await seedFinishedEvent({ id: `done-${i}`, name: `Sample Open ${i}`, date })
    }
    const { recent } = await feed()
    expect(recent.map((e) => e.id)).toEqual(['done-3', 'done-2', 'done-1'])
    expect(recent[0].winners).toEqual([{ section: 'Open', names: ['Avery Sample'] }])
    expect(recent[0].winners_line).toBe('Open: Avery Sample')
  })

  it('leaves out a hidden draft, an event not finished and one with no games', async () => {
    await seedFinishedEvent({ id: 'hidden-draft', name: 'Draft', date: '2026-09-01', isVisible: false })
    await seedFinishedEvent({ id: 'not-done', name: 'Not done', date: '2026-09-02', status: 'active' })
    await seedFinishedEvent({ id: 'no-games', name: 'No games', date: '2026-09-03', withGames: false })
    await seedFinishedEvent({ id: 'shown', name: 'Shown', date: '2026-09-04' })
    expect((await feed()).recent.map((e) => e.id)).toEqual(['shown'])
  })

  it('is absent from later pages of Latest', async () => {
    await seedFinishedEvent({ id: 'e1', name: 'E1', date: '2026-09-04' })
    for (let i = 1; i <= 12; i += 1) await seedPost({ slug: `x${i}`, published: '2026-09-01' })
    const first = await feed()
    expect(first.recent).toHaveLength(1)
    const second = await feed(`?cursor=${first.latest.next}`)
    expect(second.recent).toEqual([])
    expect(second.clubs).toEqual([])
  })
})

describe('From the clubs', () => {
  it('lists the newest club posts with each club\'s name and colour, and keeps the old list under `news`', async () => {
    const club = await seedClub({ name: 'Sample Chess Club' })
    await env.DB.prepare(`UPDATE clubs SET color = '#1f4e79' WHERE id = ?`).bind(club).run()
    await env.DB.prepare(`INSERT INTO club_news (id, club_id, title, news_date, excerpt, active_until) VALUES ('cn1', ?, 'Open house', '2026-10-05', 'Come play.', '2999-12-31')`).bind(club).run()
    const answer = await feed()
    expect(answer.clubs).toEqual([{ id: 'cn1', club_id: club, club_name: 'Sample Chess Club', club_color: '#1f4e79', title: 'Open house', news_date: '2026-10-05', excerpt: 'Come play.' }])
    expect(answer.news).toHaveLength(1)
  })
})

describe('the Facebook mirror\'s refresh', () => {
  const TOKENS = { FACEBOOK_PAGE_TOKEN: 'made-up-token', FACEBOOK_PAGE_ID: '12345' } as never
  const graph = () => vi.fn(async (input: RequestInfo | URL) => String(input).startsWith('https://graph.facebook.com/')
    ? new Response(JSON.stringify({ data: [{ id: '77', message: 'Made up. Open tonight at six.', created_time: '2026-12-18T15:00:00+0000', permalink_url: 'https://www.facebook.com/example/posts/77' }] }), { status: 200 })
    : new Response('no', { status: 404 }))
  beforeEach(async () => { await caches.default.delete(MIRROR_MARKER) })

  it('starts after the answer is sent, so the answer is what the rows were before it, and the next answer has the post', async () => {
    const get = graph()
    vi.stubGlobal('fetch', get)
    try {
      const first = await invoke(onRequestGet, { path: '/api/news', env: TOKENS })
      expect(((await first.json<Feed>()).latest.items)).toEqual([])
      await flushWaitUntil()
      expect(get).toHaveBeenCalledTimes(1)
      const second = await feed()
      expect(second.latest.items.map((i) => [i.slug, i.source, i.href, i.facebook_url])).toEqual([['fb-77', 'facebook', null, 'https://www.facebook.com/example/posts/77']])
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('asks Facebook once in a while, not on every visit, and not at all with no token', async () => {
    const get = graph()
    vi.stubGlobal('fetch', get)
    try {
      await invoke(onRequestGet, { path: '/api/news', env: TOKENS })
      await invoke(onRequestGet, { path: '/api/news', env: TOKENS })
      await flushWaitUntil()
      expect(get).toHaveBeenCalledTimes(1)
      await caches.default.delete(MIRROR_MARKER)
      get.mockClear()
      await invoke(onRequestGet, { path: '/api/news', env: { FACEBOOK_PAGE_TOKEN: '', FACEBOOK_PAGE_ID: '' } as never })
      await flushWaitUntil()
      expect(get).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('answers all the same when Facebook cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))
    try {
      const res = await invoke(onRequestGet, { path: '/api/news', env: TOKENS })
      expect(res.status).toBe(200)
      await flushWaitUntil()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
