// test/integration/contracts/instagram-posts.test.ts
//
// GET /api/instagram-posts keeps its contract (domain/contracts/instagram.ts):
// its query as the registry gives it, a fresh answer and a stale one checked
// through expectContract, which fails a field the schema does not name as
// well as one it lacks, and its 404 and 424 in the shape every error takes
// (errorBodySchema). Instagram is never called: graph.facebook.com is
// answered here with made-up posts, and the key and page id are made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { onRequestGet } from '../../../functions/api/instagram-posts'
import { expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../../functions/utils/instagram', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/instagram')>()
  return {
    ...real,
    get INSTAGRAM_ON() {
      return flags.on
    },
  }
})

const KEY = { INSTAGRAM_ACCESS_TOKEN: 'made-up-instagram-key', INSTAGRAM_ACCOUNT_ID: 'fx-ig-account' }
const graph = { refuse: false }

let harnessFetch: typeof fetch
beforeEach(async () => {
  resetHarness()
  flags.on = true
  graph.refuse = false
  await env.DB.prepare('DELETE FROM instagram_feed_cache').run()
  harnessFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(new Request(input as RequestInfo, init).url)
    if (url.hostname !== 'graph.facebook.com') return harnessFetch(input, init)
    if (graph.refuse) return Response.json({ error: { message: 'made-up refusal', code: 190 } }, { status: 400 })
    return Response.json({
      data: [
        { id: 'fx-ig-1', caption: 'Club night', media_type: 'IMAGE', media_url: 'https://example.org/ig/1.jpg', permalink: 'https://example.org/p/1', timestamp: '2026-11-28T18:00:00+0000' },
        { id: 'fx-ig-2', media_type: 'VIDEO', thumbnail_url: 'https://example.org/ig/2.jpg', permalink: 'https://example.org/p/2', timestamp: '2026-11-21T18:00:00+0000' },
        { id: 'fx-ig-3', media_type: 'CAROUSEL_ALBUM', permalink: 'https://example.org/p/3', timestamp: '2026-11-14T18:00:00+0000', children: { data: [
          { media_type: 'IMAGE', media_url: 'https://example.org/ig/3a.jpg' },
          { media_type: 'IMAGE', media_url: 'https://example.org/ig/3b.jpg' },
        ] } },
      ],
    })
  }) as typeof fetch
})
afterEach(() => {
  globalThis.fetch = harnessFetch
})

const ask = (envOverride: Record<string, string> = KEY) => invoke(onRequestGet as never, { path: '/api/instagram-posts?limit=6', env: envOverride })

describe('GET /api/instagram-posts contract', () => {
  const contract = contracts['instagram-posts'].GET

  it('reads its query as the registry gives it', () => {
    expect(contract.query?.safeParse({}).success).toBe(true)
    expect(contract.query?.safeParse({ limit: '6' }).success).toBe(true)
    expect(contract.query?.safeParse({ limit: 6 }).success).toBe(false)
  })

  it('holds for a fresh answer', async () => {
    const res = await ask()
    expect(res.status).toBe(200)
    const body = await expectContract(res, contract.response)
    expect(body.posts).toHaveLength(3)
    expect(body.posts[2].images).toEqual(['https://example.org/ig/3a.jpg', 'https://example.org/ig/3b.jpg'])
    expect('stale' in body).toBe(false)
  })

  it('holds for the kept copy, marked stale with the time it was kept', async () => {
    expect((await ask()).status).toBe(200)
    graph.refuse = true
    // A copy a few minutes old is answered as it is, without asking Instagram; an older one, with Instagram
    // refusing, is the kept copy marked stale.
    await env.DB.prepare(`UPDATE instagram_feed_cache SET cached_at = datetime('now', '-11 minutes') WHERE id = 1`).run()
    const res = await ask()
    const body = await expectContract(res, contract.response)
    expect('stale' in body && body.stale).toBe(true)
    expect('cachedAt' in body && body.cachedAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
  })

  it('refuses a stale answer with no posts, a field it does not name, and a post with no picture', () => {
    expect(contract.response.safeParse({ posts: [], stale: true, cachedAt: '2026-11-28 00:13:46' }).success).toBe(false)
    expect(contract.response.safeParse({ posts: [], extra: 1 }).success).toBe(false)
    expect(contract.response.safeParse({ posts: [{ id: 'a', caption: '', createdAt: '', permalinkUrl: 'https://example.org/p', kind: 'image' }] }).success).toBe(false)
  })

  it('answers 404 in the shared error shape while the switch is off', async () => {
    flags.on = false
    const res = await ask()
    expect(res.status).toBe(404)
    await expectContract(res, errorBodySchema)
  })

  it('answers 424 in the shared error shape when Instagram refuses with nothing kept', async () => {
    graph.refuse = true
    const res = await ask()
    expect(res.status).toBe(424)
    await expectContract(res, errorBodySchema)
  })

  it('holds for the empty list with no key set', async () => {
    const res = await ask({ INSTAGRAM_ACCESS_TOKEN: '', INSTAGRAM_ACCOUNT_ID: '' })
    expect(res.status).toBe(200)
    await expectContract(res, contract.response)
  })

  it('refuses an album list of one picture or more than four', () => {
    const post = { id: 'a', caption: '', createdAt: '', permalinkUrl: 'https://example.org/p', imageUrl: 'https://example.org/a.jpg', kind: 'album' }
    expect(contract.response.safeParse({ posts: [{ ...post, images: ['https://example.org/a.jpg'] }] }).success).toBe(false)
    expect(contract.response.safeParse({ posts: [{ ...post, images: Array.from({ length: 5 }, (_, i) => `https://example.org/${i}.jpg`) }] }).success).toBe(false)
    expect(contract.response.safeParse({ posts: [{ ...post, images: ['https://example.org/a.jpg', 'https://example.org/b.jpg'] }] }).success).toBe(true)
  })
})
