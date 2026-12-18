// test/integration/contracts/news.test.ts
// The News rebuild's endpoints keep their contracts (domain/contracts/news.ts),
// through the real handlers: GET /api/news with every part filled, GET
// /api/results, Admin's News list, and Promote, Hide and Put back; a refusal
// keeps the error body's. Every title and name here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { onRequestGet as adminNewsGet } from '../../../functions/api/admin/news'
import { onRequestPost as hidePost } from '../../../functions/api/admin/news/[id]/hide'
import { onRequestPost as promotePost } from '../../../functions/api/admin/news/[id]/promote'
import { onRequestPost as unhidePost } from '../../../functions/api/admin/news/[id]/unhide'
import { onRequestGet as newsGet } from '../../../functions/api/news'
import { onRequestGet as resultsGet } from '../../../functions/api/results'
import { seedAdmin, seedClub } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'
import { clearEvents, clearPosts, seedFinishedEvent, seedPost } from '../helpers/news'

// These read the posts as they show with the orgNews switch on; test/integration/org-news-off.test.ts reads them with it off.
vi.mock('../../../functions/utils/news/orgNews', () => ({ ORG_NEWS_ON: true }))

beforeEach(async () => {
  resetHarness()
  await clearPosts()
  await clearEvents()
})

describe('GET /api/news and GET /api/results', () => {
  it('answer as their contracts say, with every part filled', async () => {
    const club = await seedClub({ name: 'Sample Chess Club' })
    await env.DB.prepare(`INSERT INTO club_news (id, club_id, title, news_date, excerpt, active_until) VALUES ('cn-1', ?, 'Open house', '2026-10-05', 'Come play.', '2999-12-31')`).bind(club).run()
    await seedFinishedEvent({ id: 'ct-1', name: 'Sample Open', date: '2026-09-05' })
    await seedPost({ slug: 'pinned-one', pinned: 1, pinnedUntil: '2999-01-01', category: 'board' })
    await seedPost({ slug: 'fb-1', source: 'facebook', facebookId: '1', category: 'results' })
    await seedPost({ slug: 'plain-one', category: 'clubs' })
    const feed = await invoke(newsGet, { path: '/api/news' })
    expect(feed.status).toBe(200)
    const body = await expectContract(feed, contracts['news'].GET.response)
    expect(body.latest.pinned?.slug).toBe('pinned-one')
    expect(body.recent).toHaveLength(1)
    expect(body.clubs).toHaveLength(1)
    expect(contracts['news'].GET.query.safeParse({ source: 'facebook', category: 'results', year: '2026', cursor: 'abc' }).success).toBe(true)

    const results = await invoke(resultsGet, { path: '/api/results' })
    const answer = await expectContract(results, contracts['results'].GET.response)
    expect(answer.events[0].id).toBe('ct-1')
    expect(contracts['results'].GET.query.safeParse({ year: '2026', type: 'championship' }).success).toBe(true)
  })

  it('answer with nothing in them', async () => {
    await expectContract(await invoke(newsGet, { path: '/api/news' }), contracts['news'].GET.response)
    await expectContract(await invoke(resultsGet, { path: '/api/results' }), contracts['results'].GET.response)
  })
})

describe('Admin › News', () => {
  it('lists, promotes, hides and puts back as the contracts say', async () => {
    const admin = await seedAdmin()
    const promoted = await seedPost({ slug: 'fb-2', source: 'facebook', facebookId: '2' })
    const hidden = await seedPost({ slug: 'fb-3', source: 'facebook', facebookId: '3' })
    await seedPost({ slug: 'mine', category: 'board', pinned: 1, pinnedUntil: '2999-01-01' })

    await expectContract(await invoke(adminNewsGet, { as: admin }), contracts['admin/news'].GET.response)

    const body = { title: 'A headline', category: 'results' }
    expect(contracts['admin/news/[id]/promote'].POST.request.safeParse(body).success).toBe(true)
    expect(contracts['admin/news/[id]/promote'].POST.request.safeParse({ title: '', category: 'results' }).success).toBe(false)
    const made = await expectContract(await invoke(promotePost, { method: 'POST', as: admin, params: { id: promoted }, body }), contracts['admin/news/[id]/promote'].POST.response)
    expect(made.post.state).toBe('story')

    const hid = await expectContract(await invoke(hidePost, { method: 'POST', as: admin, params: { id: hidden } }), contracts['admin/news/[id]/hide'].POST.response)
    expect(hid.post.state).toBe('hidden')
    const back = await expectContract(await invoke(unhidePost, { method: 'POST', as: admin, params: { id: hidden } }), contracts['admin/news/[id]/unhide'].POST.response)
    expect(back.post.state).toBe('facebook')
  })

  it('keeps the error body\'s shape on a refusal', async () => {
    const admin = await seedAdmin()
    for (const refused of [
      await invoke(adminNewsGet),
      await invoke(hidePost, { method: 'POST', as: admin, params: { id: 'nope' } }),
      await invoke(promotePost, { method: 'POST', as: admin, params: { id: 'nope' }, body: { title: 'x', category: 'results' } }),
    ]) {
      expect(refused.status).toBeGreaterThanOrEqual(400)
      await expectContract(refused, errorBodySchema)
    }
  })
})
