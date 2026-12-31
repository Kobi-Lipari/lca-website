// test/integration/news-readers.test.ts
// Every public reader of lca_posts leaves out a hidden post, and a mirrored
// Facebook post that was never promoted has no page of its own (WS10):
// GET /api/posts, GET /api/posts/:slug, the /news/:slug link-preview route,
// search and the RSS feed. A promoted post has its page and says where it was
// first posted. Every title and address here is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from 'cloudflare:test'
import { onRequestGet as listGet } from '../../functions/api/posts'
import { onRequestGet as oneGet } from '../../functions/api/posts/[slug]'
import { onRequestGet as searchGet } from '../../functions/api/search'
import { onRequestGet as previewGet } from '../../functions/news/[slug]'
import { onRequestGet as rssGet } from '../../functions/news/rss.xml'
import type { Env } from '../../functions/types'
import { invoke, resetHarness } from './harness'
import { clearPosts, seedPost } from './helpers/news'

// These read the posts as they show with the orgNews switch on; test/integration/org-news-off.test.ts reads them with it off.
vi.mock('../../functions/utils/news/orgNews', () => ({ ORG_NEWS_ON: true }))

beforeEach(async () => {
  resetHarness()
  await clearPosts()
})

/** The /news/:slug route with a shell that answers 200, as the app's does on Pages. */
async function preview(slug: string): Promise<Response> {
  const context = {
    request: new Request(`https://lca-website.pages.dev/news/${slug}`),
    env: env as unknown as Env,
    params: { slug },
    data: {},
    waitUntil: () => {},
    passThroughOnException: () => {},
    next: async () => new Response('<html><head><title>LCA</title></head><body><div id="root"></div></body></html>', { status: 200, headers: { 'Content-Type': 'text/html' } }),
  } as unknown as EventContext<Env, string, unknown>
  return previewGet(context)
}

describe('a mirrored post that was never promoted', () => {
  beforeEach(async () => {
    await seedPost({ slug: 'fb-777', source: 'facebook', facebookId: '777', title: 'Posted on Facebook only' })
  })

  it('is not in the post list and has no post of its own', async () => {
    const list = await invoke(listGet, { path: '/api/posts' })
    expect((await list.json<{ posts: unknown[] }>()).posts).toEqual([])
    expect((await invoke(oneGet, { params: { slug: 'fb-777' } })).status).toBe(404)
  })

  it('answers 404 at /news/fb-<id>, still with the app shell', async () => {
    const res = await preview('fb-777')
    expect(res.status).toBe(404)
    expect(await res.text()).toContain('id="root"')
  })

  it('is never in search, and in the feed only as the Facebook post', async () => {
    await seedPost({ slug: 'fb-778', source: 'facebook', facebookId: '778', title: 'Zebrafish tournament on Facebook', published: new Date().toISOString().slice(0, 10) })
    const found = await invoke(searchGet, { path: '/api/search?q=zebrafish' })
    expect(JSON.stringify(await found.json())).not.toContain('fb-778')
    const rss = await (await rssGet({ request: new Request('https://lca-website.pages.dev/news/rss.xml'), env } as never)).text()
    expect(rss).not.toContain('/news/fb-77')
    expect(rss).toContain('<link>https://www.facebook.com/example/posts/778</link>')
  })
})

describe('a promoted post', () => {
  it('has its page, in the list, with the address of its first posting', async () => {
    // Still within its last day to show (migration 0110), so the public list has it.
    await seedPost({ slug: 'a-real-story', source: 'facebook', facebookId: '888', promoted: true, title: 'A real story', activeUntil: '2999-12-31' })
    const list = await invoke(listGet, { path: '/api/posts' })
    expect((await list.json<{ posts: Array<{ slug: string }> }>()).posts.map((p) => p.slug)).toEqual(['a-real-story'])
    const one = await invoke(oneGet, { params: { slug: 'a-real-story' } })
    expect(one.status).toBe(200)
    expect((await one.json<{ post: { facebook_url: string } }>()).post.facebook_url).toBe('https://www.facebook.com/example/posts/888')
    expect((await preview('a-real-story')).status).toBe(200)
  })

  it('an ordinary post has no Facebook address', async () => {
    await seedPost({ slug: 'plain-one' })
    const one = await invoke(oneGet, { params: { slug: 'plain-one' } })
    expect((await one.json<{ post: { facebook_url: string | null } }>()).post.facebook_url).toBeNull()
  })
})

describe('a hidden post', () => {
  it('is absent from the list, its own page, its preview, search and the feed, whether written here or promoted', async () => {
    const today = new Date().toISOString().slice(0, 10)
    await seedPost({ slug: 'quokka-hidden', title: 'Quokka hidden story', hidden: true, published: today })
    await seedPost({ slug: 'quokka-promoted-hidden', title: 'Quokka promoted hidden', source: 'facebook', promoted: true, hidden: true, published: today })
    await seedPost({ slug: 'quokka-shown', title: 'Quokka shown story', published: today })
    const list = await invoke(listGet, { path: '/api/posts' })
    expect((await list.json<{ posts: Array<{ slug: string }> }>()).posts.map((p) => p.slug)).toEqual(['quokka-shown'])
    for (const slug of ['quokka-hidden', 'quokka-promoted-hidden']) {
      expect((await invoke(oneGet, { params: { slug } })).status).toBe(404)
      expect((await preview(slug)).status).toBe(404)
    }
    const found = JSON.stringify(await (await invoke(searchGet, { path: '/api/search?q=quokka' })).json())
    expect(found).toContain('quokka-shown')
    expect(found).not.toContain('quokka-hidden')
    expect(found).not.toContain('quokka-promoted-hidden')
    const rss = await (await rssGet({ request: new Request('https://lca-website.pages.dev/news/rss.xml'), env } as never)).text()
    expect(rss).toContain('quokka-shown')
    expect(rss).not.toContain('quokka-hidden')
    expect(rss).not.toContain('quokka-promoted-hidden')
  })

  it('a draft keeps today\'s answer: the app shell, 200', async () => {
    await seedPost({ slug: 'only-a-draft', status: 'draft' })
    expect((await preview('only-a-draft')).status).toBe(200)
  })
})
