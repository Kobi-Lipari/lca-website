// test/integration/facebook-posts-kept.test.ts
//
// GET /api/facebook-posts takes no sign-in and no count, and once asked Facebook, with the page's key, on every
// request: enough requests use up what Facebook allows the page, and the feed goes old for everyone. It also kept
// only as many posts as that one request asked for, so ?limit=1 left a kept copy of one post for every visitor to
// fall back on. Now a copy a few minutes old is answered without asking Facebook, and the copy kept is always the
// most, whatever number was asked. Facebook is stood in for here; nothing leaves the test.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { onRequestGet } from '../../functions/api/facebook-posts'
import { invoke, resetHarness } from './harness'

const KEYS = { FACEBOOK_PAGE_TOKEN: 'made-up-page-key', FACEBOOK_PAGE_ID: '1000' }
const graphPosts = Array.from({ length: 8 }, (_, i) => ({
  id: `1000_${i}`, message: `Sample post ${i}`, created_time: '2026-12-01T12:00:00+0000', permalink_url: `https://www.facebook.com/1000/posts/${i}`,
}))

let asked = 0
let answer: unknown[] = graphPosts
let harnessFetch: typeof fetch
beforeEach(async () => {
  resetHarness()
  asked = 0
  answer = graphPosts
  await env.DB.prepare(`INSERT INTO facebook_feed_cache (id, posts_json, cached_at) VALUES (1, '[]', NULL) ON CONFLICT(id) DO UPDATE SET posts_json = '[]', cached_at = NULL`).run()
  harnessFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (!url.startsWith('https://graph.facebook.com/')) return harnessFetch(input, init)
    asked += 1
    return new Response(JSON.stringify({ data: answer }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }) as typeof fetch
})
afterEach(() => { globalThis.fetch = harnessFetch })

const get = (limit?: number) => invoke(onRequestGet, { path: `/api/facebook-posts${limit === undefined ? '' : `?limit=${limit}`}`, env: KEYS as never })
const keptCount = async () => (JSON.parse((await env.DB.prepare('SELECT posts_json FROM facebook_feed_cache WHERE id = 1').first<{ posts_json: string }>())!.posts_json) as unknown[]).length

describe('GET /api/facebook-posts', () => {
  it('asks Facebook once, then answers many requests from the kept copy', async () => {
    const first = await (await get()).json<{ posts: unknown[] }>()
    expect(first.posts).toHaveLength(6)
    expect(asked).toBe(1)
    for (let i = 0; i < 25; i++) expect((await get(3 + (i % 3))).status).toBe(200)
    expect(asked).toBe(1)
  })

  it('keeps every post whatever number one request asks for, and answers that request its own number', async () => {
    const one = await (await get(1)).json<{ posts: unknown[] }>()
    expect(one.posts).toHaveLength(1)
    expect(await keptCount()).toBe(graphPosts.length)
    // The next visitor, answered from the kept copy, still gets a full row.
    expect((await (await get()).json<{ posts: unknown[] }>()).posts).toHaveLength(6)
  })

  it('asks Facebook again once the kept copy is older than a few minutes', async () => {
    await get()
    await env.DB.prepare(`UPDATE facebook_feed_cache SET cached_at = datetime('now', '-11 minutes') WHERE id = 1`).run()
    await get()
    expect(asked).toBe(2)
  })

  it('leaves the kept copy alone when Facebook answers with no posts, and answers from it', async () => {
    await get()
    await env.DB.prepare(`UPDATE facebook_feed_cache SET cached_at = datetime('now', '-11 minutes') WHERE id = 1`).run()
    answer = []
    const res = await get()
    expect(res.status).toBe(200)
    const body = await res.json<{ posts: unknown[]; stale?: boolean }>()
    expect(body.posts).toHaveLength(graphPosts.length)
    expect(body.stale).toBe(true)
    expect(await keptCount()).toBe(graphPosts.length)
  })

  it('answers an empty list when there is no kept copy either, and still keeps nothing', async () => {
    answer = []
    const res = await get()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ posts: [] })
    expect((await env.DB.prepare('SELECT cached_at FROM facebook_feed_cache WHERE id = 1').first<{ cached_at: string | null }>())!.cached_at).toBeNull()
  })
})
