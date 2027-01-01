// test/integration/facebook-sync.test.ts
// The Facebook mirror's database half (WS10): a post is inserted, an edit
// updates its text, a post is taken off only when the fetch covered its time
// and it did not come back, a post older than the window stays, a post an
// admin hid stays hidden, a second run changes nothing, and with the switch
// unset nothing is written. A post with no words and a picture is headed "Photo post". The Graph API is never called: the posts are given
// to the sync as already fetched, and the photo copy is a stand-in. Every post
// here is made up.
import { beforeEach, describe, expect, it } from 'vitest'
import { env } from 'cloudflare:test'
import { mirroredTitle, syncFacebookPosts, type MirroredPost } from '../../functions/utils/news/sync'
import { NEWS_MIRROR_ON } from '../../functions/utils/news/mirror'
import { resetHarness } from './harness'
import { clearPosts, seedPost } from './helpers/news'

beforeEach(async () => {
  resetHarness()
  await clearPosts()
})

const WINDOW = { since: '2026-09-01T00:00:00Z', until: '2026-10-31T23:59:59Z' }
const copies: string[] = []
const copyPhoto = async (url: string, id: string) => { copies.push(url); return `/api/news-photos/${id}.jpg` }

const post = (id: string, over: Partial<MirroredPost> = {}): MirroredPost => ({
  id, message: `Post ${id} says hello. And more words.`, createdTime: '2026-10-05T15:30:00Z',
  permalinkUrl: `https://www.facebook.com/example/posts/${id}`, fullPicture: null, ...over,
})
const run = (posts: MirroredPost[], window = WINDOW, on = true) => syncFacebookPosts({ db: env.DB, posts, window, copyPhoto, on })
const rows = async () => (await env.DB.prepare(
  `SELECT slug, title, summary, image_url, status, source, published_at, facebook_url, hidden_at, hidden_by FROM lca_posts WHERE source = 'facebook' ORDER BY slug`,
).all<Record<string, string | null>>()).results ?? []

describe('the sync', () => {
  it('ships on, and writes with no override', async () => {
    expect(NEWS_MIRROR_ON).toBe(true)
    expect(await syncFacebookPosts({ db: env.DB, posts: [post('1')], window: WINDOW, copyPhoto })).toEqual({ inserted: 1, updated: 0, removed: 0, restored: 0 })
    expect((await rows()).map((r) => r.slug)).toEqual(['fb-1'])
  })

  it('writes nothing with the switch unset, even given posts', async () => {
    expect(await run([post('1')], WINDOW, false)).toEqual({ inserted: 0, updated: 0, removed: 0, restored: 0 })
    expect(await rows()).toEqual([])
  })

  it('inserts a new post: published, slug fb-<id>, its first sentence as the headline, its date in Louisiana', async () => {
    const summary = await run([post('100', { createdTime: '2026-10-06T02:30:00Z', fullPicture: 'https://photos.example/100.jpg' })])
    expect(summary.inserted).toBe(1)
    expect(await rows()).toEqual([{
      slug: 'fb-100', title: 'Post 100 says hello.', summary: 'Post 100 says hello. And more words.', image_url: '/api/news-photos/100.jpg',
      status: 'published', source: 'facebook', published_at: '2026-10-05', facebook_url: 'https://www.facebook.com/example/posts/100', hidden_at: null, hidden_by: null,
    }])
    expect(copies).toContain('https://photos.example/100.jpg')
  })

  it('updates edited text and changes nothing on a second run with the same posts', async () => {
    await run([post('200')])
    expect((await run([post('200', { message: 'Edited post. Now with new words.' })])).updated).toBe(1)
    expect((await rows())[0]).toMatchObject({ title: 'Edited post.', summary: 'Edited post. Now with new words.' })
    const before = (await env.DB.prepare(`SELECT * FROM lca_posts WHERE source = 'facebook'`).all()).results
    expect(await run([post('200', { message: 'Edited post. Now with new words.' })])).toEqual({ inserted: 0, updated: 0, removed: 0, restored: 0 })
    expect((await env.DB.prepare(`SELECT * FROM lca_posts WHERE source = 'facebook'`).all()).results).toEqual(before)
  })

  it('takes a post off only when the fetch covered its time and it did not come back', async () => {
    await run([post('300', { createdTime: '2026-10-05T15:30:00Z' }), post('301', { createdTime: '2026-08-01T15:30:00Z' })], { since: '2026-07-01T00:00:00Z', until: '2026-10-31T00:00:00Z' })
    // No posts at all is no answer about any of them.
    expect((await run([], WINDOW)).removed).toBe(0)
    // Nor is a post newer than both, whatever the window asked for.
    expect((await run([post('303', { createdTime: '2026-10-20T15:30:00Z' })], WINDOW)).removed).toBe(0)
    // The next fetch covers September to October only and returns one from before 300, not 300: 300 is gone, 301 is older than the window and stays.
    const summary = await run([post('302', { createdTime: '2026-09-02T15:30:00Z' }), post('303', { createdTime: '2026-10-20T15:30:00Z' })], WINDOW)
    expect(summary.removed).toBe(1)
    const byId = Object.fromEntries((await rows()).map((r) => [r.slug, r.hidden_at]))
    expect(byId['fb-300']).not.toBeNull()
    expect(byId['fb-301']).toBeNull()
  })

  it('puts back a post that returns after the site took it off, but never one an admin hid', async () => {
    await run([post('400'), post('401')])
    // An older post came back and these two did not.
    expect((await run([post('399', { createdTime: '2026-09-01T12:00:00Z' })])).removed).toBe(2)
    const admin = 'admin-member'
    await env.DB.prepare(`INSERT INTO members (id, email, full_name, role) VALUES (?, 'a@test.lca', 'Admin One', 'lca_admin')`).bind(admin).run()
    await env.DB.prepare(`UPDATE lca_posts SET hidden_at = datetime('now'), hidden_by = ? WHERE slug = 'fb-401'`).bind(admin).run()
    const summary = await run([post('400'), post('401')])
    expect(summary.restored).toBe(1)
    const byId = Object.fromEntries((await rows()).map((r) => [r.slug, r.hidden_at]))
    expect(byId['fb-400']).toBeNull()
    expect(byId['fb-401']).not.toBeNull()
  })

  it('leaves a hidden post hidden through edits, and a promoted post\'s headline alone', async () => {
    await run([post('500'), post('501')])
    await env.DB.prepare(`UPDATE lca_posts SET title = 'An admin headline', promoted_at = datetime('now') WHERE slug = 'fb-501'`).run()
    await run([post('500', { message: 'Changed words. Again.' }), post('501', { message: 'Changed words. Again.' })])
    const rowsNow = await rows()
    expect(rowsNow.find((r) => r.slug === 'fb-501')).toMatchObject({ title: 'An admin headline', summary: 'Changed words. Again.' })
  })

  it('does not touch a post written on the site', async () => {
    await seedPost({ slug: 'written-here', title: 'Mine' })
    await run([post('600')])
    await run([])
    const mine = await env.DB.prepare(`SELECT title, hidden_at FROM lca_posts WHERE slug = 'written-here'`).first()
    expect(mine).toEqual({ title: 'Mine', hidden_at: null })
  })

  it('writes the text as escaped paragraphs, never markup from Facebook', async () => {
    await run([post('700', { message: 'Hello <script>alert(1)</script> & friends.\n\nSecond paragraph.' })])
    const row = await env.DB.prepare(`SELECT body_html FROM lca_posts WHERE slug = 'fb-700'`).first<{ body_html: string }>()
    expect(row?.body_html).toBe('<p>Hello &lt;script&gt;alert(1)&lt;/script&gt; &amp; friends.</p><p>Second paragraph.</p>')
  })
})

describe('the headline', () => {
  it('is the first sentence, cut to a headline\'s length, or a plain line for a post with no words', () => {
    expect(mirroredTitle('First sentence. Second sentence.')).toBe('First sentence.')
    expect(mirroredTitle('No full stop at all here')).toBe('No full stop at all here')
    expect(mirroredTitle('x'.repeat(300)).length).toBeLessThanOrEqual(120)
    expect(mirroredTitle('   ')).toBe('Post from our Facebook page')
    expect(mirroredTitle('   ', true)).toBe('Photo post')
    expect(mirroredTitle('Words here.', true)).toBe('Words here.')
  })
})
