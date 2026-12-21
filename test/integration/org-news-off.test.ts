// test/integration/org-news-off.test.ts
//
// The association's own news posts with the orgNews switch off, as the site ships it (ORG_NEWS_ON in
// functions/utils/news/orgNews.ts is read as it is written, false): none of them is in the public post list, has a page
// of its own, a link preview, a place in search, in the RSS feed or in the home page's list of the latest, and its address
// answers 404 as a missing page does. A Facebook post given a page of its own (promoted) is a social post and keeps its
// page. A draft and a hidden post are as they were. Every title here is made up. The same readers with the switch on are
// read by posts.test.ts, news-readers.test.ts, rss.test.ts, search.test.ts and home.test.ts.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestGet as listGet } from '../../functions/api/posts'
import { onRequestGet as oneGet } from '../../functions/api/posts/[slug]'
import { onRequestGet as searchGet } from '../../functions/api/search'
import { onRequestGet as homeGet } from '../../functions/api/home'
import { onRequestGet as newsGet } from '../../functions/api/news'
import { onRequestGet as previewGet } from '../../functions/news/[slug]'
import { onRequestGet as rssGet } from '../../functions/news/rss.xml'
import { ORG_NEWS_ON } from '../../functions/utils/news/orgNews'
import type { Env } from '../../functions/types'
import { invoke, resetHarness } from './harness'
import { clearPosts, seedPost } from './helpers/news'

beforeEach(async () => {
  resetHarness()
  // The runtime's edge cache outlives a test, so the home answer is read from the rows each time.
  vi.stubGlobal('caches', undefined)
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

const today = () => new Date().toISOString().slice(0, 10)
const rss = async () => (await rssGet({ request: new Request('https://lca-website.pages.dev/news/rss.xml'), env } as never)).text()

describe('the switch as shipped', () => {
  it('is off', () => {
    expect(ORG_NEWS_ON).toBe(false)
  })
})

describe('a post written on the site, with orgNews off', () => {
  beforeEach(async () => {
    await seedPost({ slug: 'koala-story', title: 'Koala story from the association', published: today() })
  })

  it('is not in the public list and has no post of its own', async () => {
    const list = await invoke(listGet, { path: '/api/posts' })
    expect((await list.json<{ posts: unknown[] }>()).posts).toEqual([])
    expect((await invoke(oneGet, { params: { slug: 'koala-story' } })).status).toBe(404)
  })

  it('answers 404 at its address, still with the app shell, like any address with no page', async () => {
    const res = await preview('koala-story')
    expect(res.status).toBe(404)
    const html = await res.text()
    expect(html).toContain('id="root"')
    expect(html).not.toContain('Koala story')
  })

  it('is not in search, the RSS feed or the home page\'s latest', async () => {
    const found = JSON.stringify(await (await invoke(searchGet, { path: '/api/search?q=koala' })).json())
    expect(found).not.toContain('koala-story')
    expect(await rss()).not.toContain('koala-story')
    const home = await (await invoke(homeGet, { path: '/api/home' })).json<{ news: unknown[] }>()
    expect(home.news).toEqual([])
  })

  it('is not in the new News page\'s feed either', async () => {
    const answer = await (await invoke(newsGet, { path: '/api/news' })).json<{ latest: { items: Array<{ slug: string }>; pinned: { slug: string } | null } }>()
    expect(answer.latest.items.map((i) => i.slug)).not.toContain('koala-story')
    expect(answer.latest.pinned?.slug ?? null).not.toBe('koala-story')
  })
})

describe('with orgNews off the social posts are left as they are', () => {
  it('a Facebook post given a page of its own keeps its page, its place in the list, search and the feed', async () => {
    await seedPost({ slug: 'wombat-promoted', source: 'facebook', facebookId: '501', promoted: true, title: 'Wombat promoted story', published: today(), activeUntil: '2999-12-31' })
    const list = await invoke(listGet, { path: '/api/posts' })
    expect((await list.json<{ posts: Array<{ slug: string }> }>()).posts.map((p) => p.slug)).toEqual(['wombat-promoted'])
    expect((await invoke(oneGet, { params: { slug: 'wombat-promoted' } })).status).toBe(200)
    expect((await preview('wombat-promoted')).status).toBe(200)
    expect(JSON.stringify(await (await invoke(searchGet, { path: '/api/search?q=wombat' })).json())).toContain('wombat-promoted')
    expect(await rss()).toContain('wombat-promoted')
  })

  it('a mirrored post that was never promoted still has no page', async () => {
    await seedPost({ slug: 'fb-502', source: 'facebook', facebookId: '502' })
    expect((await preview('fb-502')).status).toBe(404)
  })

  it('an address with no post at all answers the app shell, 200, as before', async () => {
    expect((await preview('no-such-post')).status).toBe(200)
  })
})

describe('the home feed\'s news follows the same visibility rule as the News page', () => {
  const news = async () => (await (await invoke(homeGet, { path: '/api/home' })).json<{ news: Array<{ href: string }> }>()).news.map((n) => n.href)

  it('with orgNews off lists only the posts the News page may list: a hidden post, an unpromoted mirrored post and a post written on the site are left out', async () => {
    await seedPost({ slug: 'written-here', title: 'Written here', published: today() })
    await seedPost({ slug: 'fb-601', source: 'facebook', facebookId: '601', published: today() })
    await seedPost({ slug: 'hidden-one', source: 'facebook', facebookId: '602', promoted: true, hidden: true, published: today() })
    await seedPost({ slug: 'shown-one', source: 'facebook', facebookId: '603', promoted: true, published: today() })
    expect(await news()).toEqual(['/news/shown-one'])
  })
})
