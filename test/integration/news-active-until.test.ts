// test/integration/news-active-until.test.ts
//
// The last day an on-site news post shows on the public lists (migration
// 0110, domain/news/activeWindow.ts), through the real handlers:
//   - an LCA post past its last day is absent from GET /api/posts, while one
//     still in its window shows; a post made before 0110 (no active_until)
//     counts from its own date, so an old one has expired; the post's own
//     page still opens
//   - the admin create writes the default (the post's date plus 30 days) when
//     the post is published, keeps a chosen day, and refuses a day that is
//     not a date; the admin list and one post carry active_until and expired
//   - a club's post: POST writes the default from the news date or keeps a
//     chosen day, PATCH changes the day, the admin GET marks an expired post,
//     and the public reads (the club's answer, the club page's answer and the
//     News feed's club list) leave an expired post out
// Every name here is made up. Days are counted from today in Louisiana, so
// the cases hold whatever day they run.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addNewsDays } from '../../domain/news/activeWindow'
import { onRequestGet as adminList, onRequestPost as adminCreate } from '../../functions/api/admin/posts'
import { onRequestGet as adminGetOne, onRequestPatch as adminPatch } from '../../functions/api/admin/posts/[id]'
import { onRequestGet as clubNewsList, onRequestPost as clubNewsPost } from '../../functions/api/admin/clubs/[id]/news'
import { onRequestPatch as clubNewsPatch } from '../../functions/api/admin/clubs/[id]/news/[newsId]'
import { onRequestGet as publicClub } from '../../functions/api/clubs/[id]'
import { onRequestGet as publicList } from '../../functions/api/posts'
import { onRequestGet as publicGet } from '../../functions/api/posts/[slug]'
import { clubNamedBy, clubPageAnswer } from '../../functions/utils/clubs/pageAnswer'
import { louisianaToday } from '../../functions/utils/news/dates'
import { readClubNews } from '../../functions/utils/news/feed'
import { seedAdmin, seedClub, seedMember } from './factories'
import { invoke, resetHarness } from './harness'
import { clearPosts, seedPost } from './helpers/news'

// These read the posts as they show with the orgNews switch on; test/integration/org-news-off.test.ts reads them with it off.
vi.mock('../../functions/utils/news/orgNews', () => ({ ORG_NEWS_ON: true }))

type AdminPost = { id: string; slug: string; status: string; published_at: string | null; active_until: string | null; expired: boolean }
type ClubNews = { id: string; title: string; news_date: string; active_until: string | null; expired?: boolean }

const today = () => louisianaToday()
const daysFromToday = (n: number) => addNewsDays(today(), n)

async function publicSlugs(): Promise<string[]> {
  const res = await invoke(publicList, { path: '/api/posts?limit=50' })
  expect(res.status).toBe(200)
  return (await res.json<{ posts: { slug: string }[] }>()).posts.map((p) => p.slug)
}

async function setUntil(id: string, day: string | null): Promise<void> {
  await env.DB.prepare('UPDATE lca_posts SET active_until = ? WHERE id = ?').bind(day, id).run()
}

beforeEach(async () => {
  resetHarness()
  await clearPosts()
})

describe('LCA posts on the public list', () => {
  it('leaves out a post past its last day and shows one still in its window', async () => {
    const gone = await seedPost({ slug: 'example-gone', published: daysFromToday(-10) })
    await setUntil(gone, daysFromToday(-1))
    const live = await seedPost({ slug: 'example-live', published: daysFromToday(-10) })
    await setUntil(live, daysFromToday(5))
    expect(await publicSlugs()).toEqual(['example-live'])
  })

  it('shows a post on its last day', async () => {
    const id = await seedPost({ slug: 'example-last-day', published: daysFromToday(-40) })
    await setUntil(id, today())
    expect(await publicSlugs()).toEqual(['example-last-day'])
  })

  it('counts a post with no saved day from its own date: an old one has expired, a recent one shows', async () => {
    await seedPost({ slug: 'example-old', published: daysFromToday(-31) })
    await seedPost({ slug: 'example-recent', published: daysFromToday(-30) })
    expect(await publicSlugs()).toEqual(['example-recent'])
  })

  it('keeps an expired post\'s own page open, so a shared link still works', async () => {
    await seedPost({ slug: 'example-shared', published: daysFromToday(-200) })
    expect(await publicSlugs()).toEqual([])
    expect((await invoke(publicGet, { params: { slug: 'example-shared' } })).status).toBe(200)
  })
})

describe('admin LCA posts', () => {
  it('writes the default, 30 days after the post\'s date, when a post is created published', async () => {
    const admin = await seedAdmin()
    const res = await invoke(adminCreate, {
      method: 'POST', as: admin, body: { title: 'Example open results', summary: 'Example words.', status: 'published', publishedAt: daysFromToday(-3) },
    })
    expect(res.status).toBe(201)
    const post = (await res.json<{ post: AdminPost }>()).post
    expect(post.active_until).toBe(daysFromToday(27))
    expect(post.expired).toBe(false)
    expect(await publicSlugs()).toContain(post.slug)
  })

  it('keeps a draft without a day until it is published, then counts from the day it is published', async () => {
    const admin = await seedAdmin()
    const created = await invoke(adminCreate, { method: 'POST', as: admin, body: { title: 'Example draft', summary: 'Example words.' } })
    const draft = (await created.json<{ post: AdminPost }>()).post
    expect(draft.active_until).toBeNull()
    expect(draft.expired).toBe(false)

    const pub = await invoke(adminPatch, { method: 'PATCH', as: admin, params: { id: draft.id }, body: { status: 'published' } })
    expect(pub.status).toBe(200)
    const published = (await pub.json<{ post: AdminPost }>()).post
    expect(published.active_until).toBe(addNewsDays(published.published_at!, 30))
  })

  it('keeps a chosen day, and an edit back to empty writes the default again', async () => {
    const admin = await seedAdmin()
    const res = await invoke(adminCreate, {
      method: 'POST', as: admin,
      body: { title: 'Example long notice', summary: 'Example words.', status: 'published', publishedAt: daysFromToday(-60), activeUntil: daysFromToday(10) },
    })
    const post = (await res.json<{ post: AdminPost }>()).post
    expect(post.active_until).toBe(daysFromToday(10))
    expect(await publicSlugs()).toContain(post.slug)

    const cleared = await invoke(adminPatch, { method: 'PATCH', as: admin, params: { id: post.id }, body: { activeUntil: '' } })
    const after = (await cleared.json<{ post: AdminPost }>()).post
    expect(after.active_until).toBe(daysFromToday(-30))
    expect(after.expired).toBe(true)
    expect(await publicSlugs()).not.toContain(post.slug)
  })

  it('marks an expired post in the list and in one post\'s read', async () => {
    const admin = await seedAdmin()
    const old = await seedPost({ slug: 'example-old-news', published: daysFromToday(-90) })
    const fresh = await seedPost({ slug: 'example-fresh-news', published: today() })
    await seedPost({ slug: 'example-old-draft', status: 'draft', published: null })
    const list = await invoke(adminList, { as: admin })
    const posts = (await list.json<{ posts: AdminPost[] }>()).posts
    const byId = Object.fromEntries(posts.map((p) => [p.id, p]))
    expect(byId[old]).toMatchObject({ active_until: null, expired: true })
    expect(byId[fresh]).toMatchObject({ active_until: null, expired: false })
    // A draft is never called expired.
    expect(posts.find((p) => p.slug === 'example-old-draft')?.expired).toBe(false)

    const one = await invoke(adminGetOne, { as: admin, params: { id: old } })
    expect((await one.json<{ post: AdminPost }>()).post).toMatchObject({ id: old, expired: true })
  })

  it('refuses a day that is not a date, on a create and on an edit, and writes nothing', async () => {
    const admin = await seedAdmin()
    const bad = await invoke(adminCreate, { method: 'POST', as: admin, body: { title: 'Example bad day', activeUntil: '2027-02-30' } })
    expect(bad.status).toBe(400)
    expect((await bad.json<{ error: string }>()).error).toMatch(/show until/i)
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM lca_posts').first<{ n: number }>())!.n).toBe(0)

    const ok = await invoke(adminCreate, { method: 'POST', as: admin, body: { title: 'Example good post', summary: 'Example words.' } })
    const post = (await ok.json<{ post: AdminPost }>()).post
    const badEdit = await invoke(adminPatch, { method: 'PATCH', as: admin, params: { id: post.id }, body: { activeUntil: 'next week' } })
    expect(badEdit.status).toBe(400)
    const wrongKind = await invoke(adminPatch, { method: 'PATCH', as: admin, params: { id: post.id }, body: { activeUntil: 20270101 } })
    expect(wrongKind.status).toBe(400)
  })
})

describe('club posts', () => {
  async function clubWithRep() {
    const clubId = await seedClub({ name: 'Example Chess Club' })
    const rep = await seedMember({ role: 'club_rep', clubId })
    return { clubId, rep }
  }

  async function post(clubId: string, rep: string, body: Record<string, unknown>) {
    return invoke(clubNewsPost, { method: 'POST', as: rep, params: { id: clubId }, body })
  }

  it('writes the default, the news date plus 30 days, or keeps a chosen day', async () => {
    const { clubId, rep } = await clubWithRep()
    const plain = await post(clubId, rep, { title: 'Example club night', newsDate: daysFromToday(-2), excerpt: 'Example words.' })
    expect(plain.status).toBe(201)
    expect((await plain.json<{ news: ClubNews }>()).news.active_until).toBe(daysFromToday(28))

    const chosen = await post(clubId, rep, { title: 'Example season', newsDate: daysFromToday(-2), excerpt: 'Example words.', activeUntil: daysFromToday(90) })
    expect((await chosen.json<{ news: ClubNews }>()).news.active_until).toBe(daysFromToday(90))

    const empty = await post(clubId, rep, { title: 'Example empty', newsDate: daysFromToday(-1), excerpt: 'Example words.', activeUntil: '' })
    expect((await empty.json<{ news: ClubNews }>()).news.active_until).toBe(daysFromToday(29))
  })

  it('refuses a day that is not a date and writes nothing', async () => {
    const { clubId, rep } = await clubWithRep()
    const res = await post(clubId, rep, { title: 'Example', newsDate: today(), excerpt: 'Example words.', activeUntil: '12/31/2027' })
    expect(res.status).toBe(400)
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM club_news WHERE club_id = ?').bind(clubId).first<{ n: number }>())!.n).toBe(0)
  })

  it('PATCH changes the day, and empty sets the default again; the admin list marks an expired post', async () => {
    const { clubId, rep } = await clubWithRep()
    const created = await post(clubId, rep, { title: 'Example open house', newsDate: daysFromToday(-50), excerpt: 'Example words.', activeUntil: daysFromToday(3) })
    const news = (await created.json<{ news: ClubNews }>()).news

    const moved = await invoke(clubNewsPatch, { method: 'PATCH', as: rep, params: { id: clubId, newsId: news.id }, body: { activeUntil: daysFromToday(20) } })
    expect(moved.status).toBe(200)
    expect((await moved.json<{ news: ClubNews }>()).news).toMatchObject({ id: news.id, active_until: daysFromToday(20), expired: false })

    const reset = await invoke(clubNewsPatch, { method: 'PATCH', as: rep, params: { id: clubId, newsId: news.id }, body: { activeUntil: null } })
    expect((await reset.json<{ news: ClubNews }>()).news).toMatchObject({ active_until: daysFromToday(-20), expired: true })

    const list = await invoke(clubNewsList, { as: rep, params: { id: clubId } })
    expect((await list.json<{ news: ClubNews[] }>()).news).toEqual([
      expect.objectContaining({ id: news.id, active_until: daysFromToday(-20), expired: true }),
    ])
  })

  it('PATCH refuses a bad day, a missing day, a stranger and a post of another club', async () => {
    const { clubId, rep } = await clubWithRep()
    const other = await clubWithRep()
    const created = await post(clubId, rep, { title: 'Example', newsDate: today(), excerpt: 'Example words.' })
    const news = (await created.json<{ news: ClubNews }>()).news
    const patch = (as: string, id: string, body: unknown) => invoke(clubNewsPatch, { method: 'PATCH', as, params: { id, newsId: news.id }, body })

    expect((await patch(rep, clubId, { activeUntil: '2027-13-01' })).status).toBe(400)
    expect((await patch(rep, clubId, {})).status).toBe(400)
    expect((await patch(other.rep, clubId, { activeUntil: daysFromToday(5) })).status).toBe(403)
    expect((await patch(other.rep, other.clubId, { activeUntil: daysFromToday(5) })).status).toBe(404)
    const row = await env.DB.prepare('SELECT active_until FROM club_news WHERE id = ?').bind(news.id).first<{ active_until: string }>()
    expect(row!.active_until).toBe(daysFromToday(30))
  })

  it('the public reads leave an expired post out, and an old post with no saved day counts as expired', async () => {
    const { clubId, rep } = await clubWithRep()
    await post(clubId, rep, { title: 'Example live news', newsDate: today(), excerpt: 'Example words.' })
    await post(clubId, rep, { title: 'Example ended news', newsDate: daysFromToday(-5), excerpt: 'Example words.', activeUntil: daysFromToday(-1) })
    await env.DB.prepare(
      `INSERT INTO club_news (id, club_id, title, news_date, excerpt) VALUES ('example-old-news', ?, 'Example old news', ?, 'Example words.')`,
    ).bind(clubId, daysFromToday(-31)).run()

    const club = await invoke(publicClub, { params: { id: clubId } })
    expect((await club.json<{ news: { title: string }[] }>()).news.map((n) => n.title)).toEqual(['Example live news'])

    const page = await clubPageAnswer(env.DB, (await clubNamedBy(env.DB, clubId))!)
    expect(page.news.map((n) => n.title)).toEqual(['Example live news'])

    const feed = await readClubNews(env.DB, 50)
    expect(feed.filter((n) => n.club_id === clubId).map((n) => n.title)).toEqual(['Example live news'])
  })
})
