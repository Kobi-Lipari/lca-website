// test/integration/news-mirror-refresh.test.ts
// The Facebook mirror's caller (functions/utils/news/refresh.ts): it reads the Page's newest posts and hands them to the
// sync, copies a new post's photo to the site's bucket, runs at most once in a while in a place, does nothing with no
// token, and leaves the rows as they are when Facebook cannot be read. GET /api/news starts it after it has answered. The
// Graph API is never called: the fetch is a stand-in that answers made-up posts. Every post here is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from 'cloudflare:test'
import { copyablePicture, MIRROR_EVERY_SECONDS, MIRROR_LIMIT, pictureId, refreshMirror } from '../../functions/utils/news/refresh'
import { resetHarness } from './harness'
import { clearPosts, seedPost } from './helpers/news'

beforeEach(async () => {
  resetHarness()
  await clearPosts()
})

const WITH_TOKEN = { DB: env.DB, CLUB_LOGOS: env.CLUB_LOGOS, FACEBOOK_PAGE_TOKEN: 'made-up-token', FACEBOOK_PAGE_ID: '12345' }
const NOW = Date.parse('2026-12-20T18:00:00Z')

function graph(posts: unknown[], ok = true) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    // Built as the runtime would build it, so a setting it refuses fails here as it would live.
    new Request(input, init)
    const url = String(input)
    if (url.startsWith('https://graph.facebook.com/')) return new Response(JSON.stringify(ok ? { data: posts } : { error: { message: 'expired' } }), { status: ok ? 200 : 400, headers: { 'Content-Type': 'application/json' } })
    if (url.startsWith('https://scontent.example.fbcdn.net/')) return new Response(new Uint8Array([1, 2, 3, 4]), { status: 200, headers: { 'Content-Type': 'image/jpeg' } })
    return new Response('no', { status: 404 })
  })
}
const cacheOf = () => {
  const seen = new Set<string>()
  return { match: async (k: RequestInfo | URL) => (seen.has(String(k)) ? new Response('1') : undefined), put: async (k: RequestInfo | URL) => { seen.add(String(k)) } } as unknown as Pick<Cache, 'match' | 'put'>
}
const p = (id: string, over: Record<string, unknown> = {}) => ({ id, message: `Post ${id} says hello. And a few more words.`, created_time: '2026-12-18T15:00:00+0000', permalink_url: `https://www.facebook.com/example/posts/${id}`, ...over })
const rows = async () => (await env.DB.prepare(`SELECT slug, title, image_url, hidden_at FROM lca_posts WHERE source = 'facebook' ORDER BY slug`).all<{ slug: string; title: string; image_url: string | null; hidden_at: string | null }>()).results ?? []

describe('refreshMirror', () => {
  it('writes the Page\'s posts, a photo post headed "Photo post" with its picture kept in the site\'s bucket', async () => {
    const get = graph([p('1'), p('2', { message: '', full_picture: 'https://scontent.example.fbcdn.net/2.jpg' })])
    const summary = await refreshMirror(WITH_TOKEN, { fetch: get as unknown as typeof fetch, cache: cacheOf(), now: NOW })
    expect(summary).toEqual({ inserted: 2, updated: 0, removed: 0, restored: 0 })
    const found = await rows()
    expect(found.map((r) => [r.slug, r.title])).toEqual([['fb-1', 'Post 1 says hello.'], ['fb-2', 'Photo post']])
    expect(found[1].image_url).toBe(`/api/post-images/fb-2?v=${NOW}`)
    const stored = await env.CLUB_LOGOS.get('posts/fb-2.jpg')
    expect(stored).not.toBeNull()
    expect(stored!.httpMetadata?.contentType).toBe('image/jpeg')
    // The token goes to Facebook in the address it always has, and nowhere else.
    expect(get.mock.calls.filter(([u]) => String(u).includes('made-up-token')).map(([u]) => new URL(String(u)).hostname)).toEqual(['graph.facebook.com'])
  })

  it('asks for the newest MIRROR_LIMIT posts of the Page', async () => {
    const get = graph([])
    await refreshMirror(WITH_TOKEN, { fetch: get as unknown as typeof fetch, cache: cacheOf(), now: NOW })
    const url = new URL(String(get.mock.calls[0][0]))
    expect(url.pathname).toBe('/v27.0/12345/posts')
    expect(url.searchParams.get('limit')).toBe(String(MIRROR_LIMIT))
  })

  it('runs once in a while in a place: a second call inside the wait does nothing, and the marker is put down before the run', async () => {
    const cache = cacheOf()
    const get = graph([p('1')])
    expect((await refreshMirror(WITH_TOKEN, { fetch: get as unknown as typeof fetch, cache, now: NOW }))?.inserted).toBe(1)
    expect(await refreshMirror(WITH_TOKEN, { fetch: get as unknown as typeof fetch, cache, now: NOW + 1000 })).toBeNull()
    expect(get.mock.calls.filter(([u]) => String(u).startsWith('https://graph.facebook.com/'))).toHaveLength(1)
    expect(MIRROR_EVERY_SECONDS).toBe(900)
  })

  it('does nothing with no token or no Page, and asks Facebook for nothing', async () => {
    const get = graph([p('1')])
    expect(await refreshMirror({ ...WITH_TOKEN, FACEBOOK_PAGE_TOKEN: '' }, { fetch: get as unknown as typeof fetch, cache: cacheOf(), now: NOW })).toBeNull()
    expect(await refreshMirror({ ...WITH_TOKEN, FACEBOOK_PAGE_ID: undefined }, { fetch: get as unknown as typeof fetch, cache: cacheOf(), now: NOW })).toBeNull()
    expect(get).not.toHaveBeenCalled()
    expect(await rows()).toEqual([])
  })

  it('leaves the rows as they are when Facebook gives an error, or cannot be reached', async () => {
    await seedPost({ id: 'fb-9', slug: 'fb-9', title: 'Kept', source: 'facebook', facebookId: '9', facebookCreatedAt: '2026-12-01T00:00:00Z', published: '2026-12-01' })
    expect(await refreshMirror(WITH_TOKEN, { fetch: graph([], false) as unknown as typeof fetch, cache: cacheOf(), now: NOW })).toBeNull()
    const down = vi.fn(async () => { throw new Error('offline') })
    expect(await refreshMirror(WITH_TOKEN, { fetch: down as unknown as typeof fetch, cache: cacheOf(), now: NOW })).toBeNull()
    expect((await rows()).map((r) => [r.slug, r.hidden_at])).toEqual([['fb-9', null]])
  })

  it('takes a post off the site only when an older one came back and it did not, whether the answer is short or full', async () => {
    await seedPost({ id: 'fb-5', slug: 'fb-5', title: 'Gone', source: 'facebook', facebookId: '5', facebookCreatedAt: '2026-12-10T00:00:00Z', published: '2026-12-10' })
    // A short answer says nothing of a stored post older than its oldest: that one stays.
    const short = await refreshMirror(WITH_TOKEN, { fetch: graph([p('6')]) as unknown as typeof fetch, cache: cacheOf(), now: NOW })
    expect(short).toMatchObject({ inserted: 1, removed: 0 })
    // One with an older post than the stored one, and not the stored one, says it is gone.
    const summary = await refreshMirror(WITH_TOKEN, { fetch: graph([p('6'), p('4', { created_time: '2026-12-02T10:00:00+0000' })]) as unknown as typeof fetch, cache: cacheOf(), now: NOW })
    expect(summary).toMatchObject({ inserted: 1, removed: 1 })
    expect((await rows()).find((r) => r.slug === 'fb-5')?.hidden_at).not.toBeNull()
    // A full answer covers only back to its oldest post, so an older stored post stays.
    await seedPost({ id: 'fb-old', slug: 'fb-old', title: 'Old', source: 'facebook', facebookId: 'old', facebookCreatedAt: '2026-01-01T00:00:00Z', published: '2026-01-01' })
    const full = Array.from({ length: MIRROR_LIMIT }, (_, i) => p(`f${i}`, { created_time: `2026-12-${String(19 - Math.floor(i / 2)).padStart(2, '0')}T10:00:00+0000` }))
    const again = await refreshMirror(WITH_TOKEN, { fetch: graph(full) as unknown as typeof fetch, cache: cacheOf(), now: NOW })
    expect(again?.inserted).toBe(MIRROR_LIMIT)
    const old = (await rows()).find((r) => r.slug === 'fb-old')
    expect(old?.hidden_at).toBeNull()
  })

  it('changes nothing on an answer with no posts', async () => {
    await seedPost({ id: 'fb-8', slug: 'fb-8', title: 'Kept', source: 'facebook', facebookId: '8', facebookCreatedAt: '2026-12-15T00:00:00Z', published: '2026-12-15' })
    expect(await refreshMirror(WITH_TOKEN, { fetch: graph([]) as unknown as typeof fetch, cache: cacheOf(), now: NOW })).toBeNull()
    expect((await rows()).map((r) => [r.slug, r.hidden_at])).toEqual([['fb-8', null]])
  })

  it('copies a picture only from Facebook\'s own hosts over https, and no more than a few megabytes', async () => {
    expect(copyablePicture('https://scontent-xyz1-1.xx.fbcdn.net/v/t39/a.jpg')).toBe(true)
    expect(copyablePicture('https://www.facebook.com/photo.jpg')).toBe(true)
    expect(copyablePicture('http://scontent.example.fbcdn.net/a.jpg')).toBe(false)
    expect(copyablePicture('https://example.org/a.jpg')).toBe(false)
    expect(copyablePicture('https://fbcdn.net.example.org/a.jpg')).toBe(false)
    expect(copyablePicture('not an address')).toBe(false)
    const get = vi.fn(async (input: RequestInfo | URL) => String(input).startsWith('https://graph.facebook.com/')
      ? new Response(JSON.stringify({ data: [p('3', { full_picture: 'https://scontent.example.fbcdn.net/3.jpg' })] }), { status: 200 })
      : new Response(new Uint8Array(5 * 1024 * 1024), { status: 200, headers: { 'Content-Type': 'image/jpeg' } }))
    await refreshMirror(WITH_TOKEN, { fetch: get as unknown as typeof fetch, cache: cacheOf(), now: NOW })
    expect((await rows())[0].image_url).toBeNull()
    expect(await env.CLUB_LOGOS.get('posts/fb-3.jpg')).toBeNull()
  })

  it('keys a picture by letters, digits and hyphens, as the picture route reads it', () => {
    expect(pictureId('123_456')).toBe('fb-123-456')
    expect(pictureId('9876543210')).toBe('fb-9876543210')
  })
})
