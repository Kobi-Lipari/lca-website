// test/integration/instagram-posts.test.ts
//
// GET /api/instagram-posts, the Instagram half of the news feed: it answers
// 404 and asks nothing while INSTAGRAM_ON is unset; with the switch on it
// reads the posts with Instagram's own key and account id, keeps a copy of a
// good answer in instagram_feed_cache, and falls back on that copy, marked
// stale with the time it was kept, when the key is missing or Instagram
// refuses or does not answer. With no key and nothing kept it answers an
// empty list; with a key that fails and nothing kept, 424. Instagram itself
// is never called: every request to graph.facebook.com is answered here with
// made-up posts, and the key and the account id are made up too.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet, toPosts } from '../../functions/api/instagram-posts'
import { invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../functions/utils/instagram', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/instagram')>()
  return {
    ...real,
    get INSTAGRAM_ON() {
      return flags.on
    },
  }
})

const KEY = { INSTAGRAM_ACCESS_TOKEN: 'made-up-instagram-key', INSTAGRAM_ACCOUNT_ID: 'fx-ig-account' }
const NO_KEY = { INSTAGRAM_ACCESS_TOKEN: '', INSTAGRAM_ACCOUNT_ID: '' }

/** Made-up media, in Instagram's own shape: a photo, a video, an album, and two Instagram would send that the site cannot show. */
const MEDIA = [
  { id: 'fx-ig-1', caption: 'Club night at the library', media_type: 'IMAGE', media_url: 'https://example.org/ig/1.jpg', permalink: 'https://example.org/p/1', timestamp: '2026-11-28T18:00:00+0000' },
  { id: 'fx-ig-2', caption: 'Blitz finals', media_type: 'VIDEO', media_url: 'https://example.org/ig/2.mp4', thumbnail_url: 'https://example.org/ig/2.jpg', permalink: 'https://example.org/p/2', timestamp: '2026-11-21T18:00:00+0000' },
  { id: 'fx-ig-3', media_type: 'CAROUSEL_ALBUM', media_url: 'https://example.org/ig/3.jpg', permalink: 'https://example.org/p/3', timestamp: '2026-11-14T18:00:00+0000', children: { data: [{ media_type: 'IMAGE', media_url: 'https://example.org/ig/3a.jpg' }, { media_type: 'VIDEO', media_url: 'https://example.org/ig/3b.mp4', thumbnail_url: 'https://example.org/ig/3b.jpg' }, { media_type: 'IMAGE', media_url: 'http://example.org/ig/3c.jpg' }] } },
  { id: 'fx-ig-4', caption: 'A video with no cover', media_type: 'VIDEO', media_url: 'https://example.org/ig/4.mp4', permalink: 'https://example.org/p/4', timestamp: '2026-11-07T18:00:00+0000' },
  { id: 'fx-ig-5', caption: 'Not over https', media_type: 'IMAGE', media_url: 'http://example.org/ig/5.jpg', permalink: 'https://example.org/p/5', timestamp: '2026-11-01T18:00:00+0000' },
]

type GraphAnswer = { status: number; body: unknown } | 'throw'
const graph = { answer: { status: 200, body: { data: MEDIA } } } as { answer: GraphAnswer }
const asked: URL[] = []

let harnessFetch: typeof fetch
beforeEach(async () => {
  resetHarness()
  flags.on = true
  asked.length = 0
  graph.answer = { status: 200, body: { data: MEDIA } }
  await env.DB.prepare('DELETE FROM instagram_feed_cache').run()
  harnessFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(new Request(input as RequestInfo, init).url)
    if (url.hostname !== 'graph.facebook.com') return harnessFetch(input, init)
    asked.push(url)
    if (graph.answer === 'throw') throw new Error('made-up network failure')
    return Response.json(graph.answer.body, { status: graph.answer.status })
  }) as typeof fetch
})
afterEach(() => {
  globalThis.fetch = harnessFetch
})

const ask = (envOverride: Record<string, string>, query = '') =>
  invoke(onRequestGet as never, { path: `/api/instagram-posts${query}`, env: envOverride })

async function keep(posts: unknown[], cachedAt: string | null) {
  await env.DB.prepare(`INSERT INTO instagram_feed_cache (id, posts_json, cached_at) VALUES (1, ?, ?)`)
    .bind(JSON.stringify(posts), cachedAt).run()
}

const KEPT = [{ id: 'fx-kept-1', caption: 'Kept', createdAt: '2026-11-01T18:00:00+0000', permalinkUrl: 'https://example.org/p/k', imageUrl: 'https://example.org/ig/k.jpg', kind: 'image' }]

describe('GET /api/instagram-posts', () => {
  it('answers 404 and asks nothing while the switch is off, even with a key and a kept copy', async () => {
    flags.on = false
    await keep(KEPT, '2026-11-27 12:00:00')
    const res = await ask(KEY)
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Not found' })
    expect(asked).toHaveLength(0)
  })

  it('reads the posts with Instagram\'s own key, keeps only those with a picture over https, and keeps a copy', async () => {
    const res = await ask(KEY)
    expect(res.status).toBe(200)
    expect(res.response.headers.get('Cache-Control')).toBe('public, max-age=1800')
    const body = await res.json<{ posts: Array<Record<string, string>> }>()
    expect(body).not.toHaveProperty('stale')
    expect(body.posts.map((p) => [p.id, p.kind, p.imageUrl])).toEqual([
      ['fx-ig-1', 'image', 'https://example.org/ig/1.jpg'],
      ['fx-ig-2', 'video', 'https://example.org/ig/2.jpg'],
      ['fx-ig-3', 'album', 'https://example.org/ig/3a.jpg'],
    ])
    expect(body.posts[2].caption).toBe('')
    // The album keeps its pictures over https for the gallery card: a photo and a video's cover.
    expect(body.posts[2].images).toEqual(['https://example.org/ig/3a.jpg', 'https://example.org/ig/3b.jpg'])
    expect(body.posts[0]).not.toHaveProperty('images')

    expect(asked).toHaveLength(1)
    const [url] = asked
    expect(url.pathname).toBe('/v19.0/fx-ig-account/media')
    expect(url.searchParams.get('fields')).toBe('id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{media_type,media_url,thumbnail_url}')
    expect(url.searchParams.get('limit')).toBe('20')
    expect(url.searchParams.get('access_token')).toBe('made-up-instagram-key')

    const row = await env.DB.prepare('SELECT posts_json, cached_at FROM instagram_feed_cache WHERE id = 1').first<{ posts_json: string; cached_at: string }>()
    expect(JSON.parse(row!.posts_json)).toEqual(body.posts)
    expect(row!.cached_at).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
  })

  it('replaces the kept copy on each good read, keeping one row', async () => {
    await keep(KEPT, '2026-11-01 00:00:00')
    expect((await ask(KEY)).status).toBe(200)
    const rows = await env.DB.prepare('SELECT id, posts_json FROM instagram_feed_cache').all<{ id: number; posts_json: string }>()
    expect(rows.results).toHaveLength(1)
    expect(JSON.parse(rows.results[0].posts_json).map((p: { id: string }) => p.id)).toEqual(['fx-ig-1', 'fx-ig-2', 'fx-ig-3'])
  })

  const many = Array.from({ length: 15 }, (_, i) => ({ id: `fx-many-${i}`, media_type: 'IMAGE', media_url: `https://example.org/ig/m${i}.jpg`, permalink: `https://example.org/p/m${i}`, timestamp: '2026-11-01T18:00:00+0000' }))

  it.each([
    ['nothing asked for', '', 6],
    ['three', '?limit=3', 3],
    ['more than twelve', '?limit=50', 12],
    ['zero', '?limit=0', 6],
    ['not a number', '?limit=many', 6],
  ])('answers with the number of posts asked for, kept between 1 and 12, and keeps twelve whatever was asked: %s', async (_name, query, sent) => {
    graph.answer = { status: 200, body: { data: many } }
    const res = await ask(KEY, query)
    expect((await res.json<{ posts: unknown[] }>()).posts).toHaveLength(sent)
    expect(asked[0].searchParams.get('limit')).toBe('20')
    const row = await env.DB.prepare('SELECT posts_json FROM instagram_feed_cache WHERE id = 1').first<{ posts_json: string }>()
    expect(JSON.parse(row!.posts_json)).toHaveLength(12)
  })

  it('answers from the kept copy with the number asked for', async () => {
    await keep(Array.from({ length: 12 }, (_, i) => ({ ...KEPT[0], id: `fx-kept-${i}` })), '2026-11-28 00:13:46')
    const res = await ask(NO_KEY, '?limit=3')
    expect((await res.json<{ posts: unknown[] }>()).posts).toHaveLength(3)
  })

  it('does not replace a good kept copy with an answer that has nothing to show, and serves the kept copy instead', async () => {
    await keep(KEPT, '2026-11-28 00:13:46')
    graph.answer = { status: 200, body: { data: [MEDIA[3], MEDIA[4]] } }
    const res = await ask(KEY)
    expect(await res.json()).toEqual({ posts: KEPT, stale: true, cachedAt: '2026-11-28 00:13:46' })
    const row = await env.DB.prepare('SELECT posts_json FROM instagram_feed_cache WHERE id = 1').first<{ posts_json: string }>()
    expect(JSON.parse(row!.posts_json)).toEqual(KEPT)
  })

  it.each([
    ['Instagram refuses the key', { status: 400, body: { error: { message: 'made-up refusal', code: 190 } } }],
    ['the account id is wrong and Instagram answers no list', { status: 200, body: { id: 'fx-ig-account' } }],
    ['Instagram answers 500', { status: 500, body: {} }],
  ] as const)('falls back on the kept copy, marked stale with the time it was kept, when %s', async (_name, answer) => {
    graph.answer = answer
    await keep(KEPT, '2026-11-28 00:13:46')
    const res = await ask(KEY)
    expect(res.status).toBe(200)
    expect(res.response.headers.get('Cache-Control')).toBe('public, max-age=60')
    expect(await res.json()).toEqual({ posts: KEPT, stale: true, cachedAt: '2026-11-28 00:13:46' })
  })

  it('falls back on the kept copy when Instagram does not answer at all', async () => {
    graph.answer = 'throw'
    await keep(KEPT, '2026-11-28 00:13:46')
    const res = await ask(KEY)
    expect(await res.json()).toMatchObject({ stale: true, cachedAt: '2026-11-28 00:13:46' })
  })

  it('serves the kept copy with no key, and asks nothing', async () => {
    await keep(KEPT, '2026-11-28 00:13:46')
    const res = await ask(NO_KEY)
    expect(await res.json()).toMatchObject({ posts: KEPT, stale: true })
    expect(asked).toHaveLength(0)
  })

  it('answers an empty list, not an error, with no key and nothing kept, and asks nothing', async () => {
    const res = await ask(NO_KEY)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ posts: [] })
    expect(asked).toHaveLength(0)
  })

  it('does not use the Facebook page\'s key', async () => {
    const res = await ask({ ...NO_KEY, FACEBOOK_PAGE_TOKEN: 'made-up-page-key', FACEBOOK_PAGE_ID: 'fx-page-1' })
    expect(await res.json()).toEqual({ posts: [] })
    expect(asked).toHaveLength(0)
  })

  it.each([
    ['a refusal and nothing kept', null],
    ['a refusal and an empty copy', []],
  ] as const)('answers 424 with %s', async (_name, kept) => {
    graph.answer = { status: 400, body: { error: { message: 'made-up refusal', code: 190 } } }
    if (kept) await keep(kept as unknown[], '2026-11-28 00:13:46')
    const res = await ask(KEY)
    expect(res.status).toBe(424)
    expect(await res.json()).toEqual({ error: 'Could not load Instagram posts' })
  })
})

describe('toPosts', () => {
  it('names each kind, takes a video\'s cover picture, trims the caption and leaves out what cannot be shown', () => {
    expect(toPosts([
      { id: 'a', caption: '  Hello  ', media_type: 'IMAGE', media_url: 'https://example.org/a.jpg', permalink: 'https://example.org/p/a', timestamp: 't' },
      { id: 'b', media_type: 'VIDEO', media_url: 'https://example.org/b.mp4', permalink: 'https://example.org/p/b' },
      { id: 'c', media_type: 'IMAGE', media_url: 'https://example.org/c.jpg' },
      { id: 'd', media_type: 'IMAGE', media_url: 'javascript:alert(1)', permalink: 'https://example.org/p/d' },
      { id: 'e', media_type: 'IMAGE', media_url: 'https://example.org/e.jpg', permalink: 'not a url' },
    ])).toEqual([{ id: 'a', caption: 'Hello', createdAt: 't', permalinkUrl: 'https://example.org/p/a', imageUrl: 'https://example.org/a.jpg', kind: 'image' }])
  })

  it('shows an album by its first item\'s picture, a video\'s cover when that item is a video, and never the album\'s own video file', () => {
    const album = (children: unknown) => ({ id: 'al', media_type: 'CAROUSEL_ALBUM', media_url: 'https://example.org/al.mp4', permalink: 'https://example.org/p/al', children })
    expect(toPosts([album({ data: [{ media_type: 'IMAGE', media_url: 'https://example.org/one.jpg' }] })])[0].imageUrl).toBe('https://example.org/one.jpg')
    expect(toPosts([album({ data: [{ media_type: 'VIDEO', media_url: 'https://example.org/one.mp4', thumbnail_url: 'https://example.org/one-cover.jpg' }] })])[0].imageUrl).toBe('https://example.org/one-cover.jpg')
    expect(toPosts([album(undefined)])).toEqual([])
  })
})
