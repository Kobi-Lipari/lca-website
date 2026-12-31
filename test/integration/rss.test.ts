// test/integration/rss.test.ts
// /news/rss.xml (WS10): the posts News lists, newest first, as RSS 2.0 that a
// reader can parse. A mirrored Facebook post with no page links to Facebook. A
// hidden post and a draft are never in it. Every title here is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from 'cloudflare:test'
import { onRequestGet } from '../../functions/news/rss.xml'
import { buildRss, rfc822, xmlText } from '../../functions/utils/news/rss'
import { resetHarness } from './harness'
import { clearPosts, seedPost } from './helpers/news'

// These read the posts as they show with the orgNews switch on; test/integration/org-news-off.test.ts reads them with it off.
vi.mock('../../functions/utils/news/orgNews', () => ({ ORG_NEWS_ON: true }))

beforeEach(async () => {
  resetHarness()
  await clearPosts()
})

const get = () => onRequestGet({ request: new Request('https://www.louisianachess.org/news/rss.xml'), env } as never) as Promise<Response>

describe('the feed', () => {
  it('is RSS 2.0 with the right type, newest first, each story with its link, date and words', async () => {
    await seedPost({ slug: 'older-story', title: 'Older story', published: '2026-09-01', summary: 'Older words.' })
    await seedPost({ slug: 'newer-story', title: 'Newer & better <story>', published: '2026-10-01', summary: 'Newer "words".' })
    const res = await get()
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toContain('application/rss+xml')
    const xml = await res.text()
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true)
    expect(xml).toContain('<rss version="2.0"')
    expect(xml.indexOf('newer-story')).toBeLessThan(xml.indexOf('older-story'))
    expect(xml).toContain('<title>Newer &amp; better &lt;story&gt;</title>')
    expect(xml).toContain('<description>Newer &quot;words&quot;.</description>')
    expect(xml).toContain('<link>https://lca-website.pages.dev/news/newer-story</link>'.replace('https://lca-website.pages.dev', 'https://www.louisianachess.org'))
    expect(xml).toContain('<pubDate>Thu, 01 Oct 2026 12:00:00 GMT</pubDate>')
    // Every tag is closed: a strict parser would take it.
    expect((xml.match(/<item>/g) ?? []).length).toBe((xml.match(/<\/item>/g) ?? []).length)
  })

  it('carries promoted posts, links an unpromoted mirrored post to Facebook, and leaves out drafts and hidden posts', async () => {
    await seedPost({ slug: 'a-story', title: 'A story' })
    await seedPost({ slug: 'a-promoted', source: 'facebook', promoted: true, title: 'A promoted one' })
    await seedPost({ slug: 'a-draft', status: 'draft' })
    await seedPost({ slug: 'a-hidden', hidden: true })
    await seedPost({ slug: 'fb-900', source: 'facebook', facebookId: '900' })
    const xml = await (await get()).text()
    expect(xml).toContain('/news/a-story<')
    expect(xml).toContain('/news/a-promoted<')
    expect(xml).toContain('<link>https://www.facebook.com/example/posts/900</link>')
    // The mirrored post has no page here, so no address here is given for it.
    for (const gone of ['a-draft', 'a-hidden', '/news/fb-900']) expect(xml).not.toContain(gone)
  })

  it('is still a feed when there are no stories', async () => {
    const xml = await (await get()).text()
    expect(xml).toContain('<channel>')
    expect(xml).not.toContain('<item>')
    expect(xml).not.toContain('lastBuildDate')
  })
})

describe('the helpers', () => {
  it('escape what XML cannot carry and drop control characters', () => {
    expect(xmlText(`a & b < c > "d" 'e'\u0007`)).toBe('a &amp; b &lt; c &gt; &quot;d&quot; &apos;e&apos;')
  })
  it('write a date as RFC 822 noon GMT, and nothing for one that is not a date', () => {
    expect(rfc822('2026-12-01')).toBe('Tue, 01 Dec 2026 12:00:00 GMT')
    expect(rfc822('soon')).toBe('')
  })
  it('build a feed from items alone', () => {
    expect(buildRss('https://example.org', [{ slug: 'x y', title: 'T', summary: '', published_at: null, created_at: '2026-01-02 03:04:05' }]))
      .toContain('<link>https://example.org/news/x%20y</link>')
  })
})
