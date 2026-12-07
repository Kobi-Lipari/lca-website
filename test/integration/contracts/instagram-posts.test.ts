// test/integration/contracts/instagram-posts.test.ts
//
// GET /api/instagram-posts keeps its contract (domain/contracts/instagram.ts):
// its query as the registry gives it, a fresh answer and a stale one checked
// through expectContract, which fails a field the schema does not name as
// well as one it lacks, and its 404 and 502 in the shape every error takes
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

const KEY = { FACEBOOK_PAGE_TOKEN: 'made-up-page-key', FACEBOOK_PAGE_ID: 'fx-page-1' }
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
      id: 'fx-page-1',
      instagram_business_account: {
        id: 'fx-ig-account',
        media: { data: [
          { id: 'fx-ig-1', caption: 'Club night', media_type: 'IMAGE', media_url: 'https://example.org/ig/1.jpg', permalink: 'https://example.org/p/1', timestamp: '2026-11-28T18:00:00+0000' },
          { id: 'fx-ig-2', media_type: 'VIDEO', thumbnail_url: 'https://example.org/ig/2.jpg', permalink: 'https://example.org/p/2', timestamp: '2026-11-21T18:00:00+0000' },
        ] },
      },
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
    expect(body.posts).toHaveLength(2)
    expect('stale' in body).toBe(false)
  })

  it('holds for the kept copy, marked stale with the time it was kept', async () => {
    expect((await ask()).status).toBe(200)
    graph.refuse = true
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

  it('answers 502 in the shared error shape with nothing to show', async () => {
    graph.refuse = true
    const res = await ask()
    expect(res.status).toBe(502)
    await expectContract(res, errorBodySchema)
  })
})
