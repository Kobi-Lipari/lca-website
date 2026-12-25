// test/integration/news-date-evening.test.ts
// A news post saved with no date of its own takes today's, and today is Louisiana's day. From 6:00 PM (7:00 PM in
// summer) the UTC day is already tomorrow, so results posted on a Saturday evening were dated Sunday. Each case runs
// at 7:00 PM Louisiana time on Saturday, December 12, 2026, which is 1:00 AM UTC on the 13th. Every name is made up.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onRequestPost as adminCreate } from '../../functions/api/admin/posts'
import { onRequestPatch as adminPatch } from '../../functions/api/admin/posts/[id]'
import { onRequestPost as clubNewsPost } from '../../functions/api/admin/clubs/[id]/news'
import { seedAdmin, seedClub, seedMember } from './factories'
import { invoke, resetHarness } from './harness'

beforeEach(async () => {
  await resetHarness()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(Date.UTC(2026, 11, 13, 1, 0))
})
afterEach(() => {
  vi.useRealTimers()
})

describe('a post with no date of its own, saved on a Saturday evening in Louisiana', () => {
  it('an LCA post published then is dated that Saturday, and shows for 30 days from it', async () => {
    const admin = await seedAdmin()
    const created = await invoke(adminCreate, { method: 'POST', as: admin, body: { title: 'Example results', summary: 'Example words.' } })
    const draft = (await created.json<{ post: { id: string } }>()).post
    const pub = await invoke(adminPatch, { method: 'PATCH', as: admin, params: { id: draft.id }, body: { status: 'published' } })
    expect(pub.status).toBe(200)
    const post = (await pub.json<{ post: { published_at: string; active_until: string } }>()).post
    expect(post.published_at.slice(0, 10)).toBe('2026-12-12')
    expect(post.active_until).toBe('2027-01-11')
  })

  it('a club\'s post is dated that Saturday too', async () => {
    const clubId = await seedClub({ name: 'Example Chess Club' })
    const rep = await seedMember({ role: 'club_rep', clubId })
    const res = await invoke(clubNewsPost, { method: 'POST', as: rep, params: { id: clubId }, body: { title: 'Example club night', excerpt: 'Example words.' } })
    expect(res.status).toBe(201)
    const news = (await res.json<{ news: { news_date: string; active_until: string } }>()).news
    expect(news.news_date.slice(0, 10)).toBe('2026-12-12')
    expect(news.active_until).toBe('2027-01-11')
  })
})
