// test/integration/contracts/feed-stale-report.test.ts
//
// POST /api/feed-stale-report, "Let the webmaster know" on a home page
// feed's yellow dot: 404 while FEED_STALE_REPORT_ON is unset; with it set, one
// plain ticket of kind feed_stale for the LCA admins, mailed to CONTACT_EMAIL,
// naming the feed and the day its saved posts are from, with nothing about
// the visitor and no confirmation mail; at most one in any 24 hours for the
// whole site, the visitor thanked either way. Its contract holds for the
// answer and the errors. No outside service is called: mail goes to the
// harness's catch point.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, errorBodySchema } from '../../../domain/contracts'
import { FEED_STALE_KIND, onRequestPost, reportWords } from '../../../functions/api/feed-stale-report'
import { emailOutbox, expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ on: true }))
vi.mock('../../../functions/utils/feedStale', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/feedStale')>()
  return {
    ...real,
    get FEED_STALE_REPORT_ON() {
      return flags.on
    },
  }
})

const contract = contracts['feed-stale-report'].POST
const report = (body: unknown, headers: Record<string, string> = {}) =>
  invoke(onRequestPost as never, { method: 'POST', path: '/api/feed-stale-report', body, headers })

async function tickets() {
  const rows = await env.DB.prepare(
    `SELECT t.id, t.name, t.email, t.subject, t.kind, t.member_id, m.body, m.sender_type
       FROM support_tickets t JOIN support_messages m ON m.ticket_id = t.id
      WHERE t.kind = ? ORDER BY t.created_at`,
  ).bind(FEED_STALE_KIND).all<Record<string, string | null>>()
  return rows.results
}

beforeEach(async () => {
  resetHarness()
  flags.on = true
  await env.DB.prepare(`DELETE FROM support_messages WHERE ticket_id IN (SELECT id FROM support_tickets WHERE kind = ?)`).bind(FEED_STALE_KIND).run()
  await env.DB.prepare(`DELETE FROM support_tickets WHERE kind = ?`).bind(FEED_STALE_KIND).run()
  await env.DB.prepare(`UPDATE facebook_feed_cache SET posts_json = '[]', cached_at = ? WHERE id = 1`).bind('2026-11-28 00:13:46').run()
  await env.DB.prepare(`DELETE FROM instagram_feed_cache`).run()
})

describe('POST /api/feed-stale-report', () => {
  it('answers 404, and stores and sends nothing, while the switch is off', async () => {
    flags.on = false
    const res = await report({ feed: 'facebook' })
    expect(res.status).toBe(404)
    await expectContract(res, errorBodySchema)
    expect(await tickets()).toEqual([])
    expect(emailOutbox).toEqual([])
  })

  it('opens one plain ticket for the admins, naming the feed and its saved day, and mails CONTACT_EMAIL alone', async () => {
    const res = await report({ feed: 'facebook' }, { 'CF-Connecting-IP': '203.0.113.9', 'User-Agent': 'made-up-browser/1.0' })
    expect(res.status).toBe(200)
    expect(await expectContract(res, contract.response)).toEqual({ told: true })

    const rows = await tickets()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ name: 'LCA website', email: env.CONTACT_EMAIL, member_id: null, kind: 'feed_stale', sender_type: 'guest' })
    expect(rows[0].subject).toBe('The Facebook feed on the home page is not updating')
    expect(rows[0].body).toContain("showing saved posts from Friday, November 27. The live feed isn't updating.")
    // Nothing about the visitor: not the address the request came from, not its browser.
    for (const value of Object.values(rows[0])) {
      expect(String(value)).not.toContain('203.0.113.9')
      expect(String(value)).not.toContain('made-up-browser')
    }

    expect(emailOutbox.map((e) => e.to)).toEqual([env.CONTACT_EMAIL])
    expect(emailOutbox[0].text).not.toContain('203.0.113.9')
  })

  it('opens nothing more, and sends nothing, for a second report within 24 hours, from either feed, and thanks the visitor all the same', async () => {
    expect((await report({ feed: 'facebook' })).status).toBe(200)
    emailOutbox.length = 0
    for (const feed of ['facebook', 'instagram']) {
      const res = await report({ feed })
      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({ told: true })
    }
    expect(await tickets()).toHaveLength(1)
    expect(emailOutbox).toEqual([])
  })

  it('opens the next one once 24 hours have passed since the last', async () => {
    expect((await report({ feed: 'facebook' })).status).toBe(200)
    await env.DB.prepare(`UPDATE support_tickets SET created_at = datetime('now', '-1 day', '-1 minute') WHERE kind = ?`).bind(FEED_STALE_KIND).run()
    expect((await report({ feed: 'instagram' })).status).toBe(200)
    const rows = await tickets()
    expect(rows.map((r) => r.subject)).toEqual([
      'The Facebook feed on the home page is not updating',
      'The Instagram feed on the home page is not updating',
    ])
  })

  it('names no day when the feed has no saved time', async () => {
    await report({ feed: 'instagram' })
    expect((await tickets())[0].body).toContain("The Instagram feed on the home page is showing saved posts. The live feed isn't updating.")
  })

  it.each([
    ['no feed', {}],
    ['a feed it does not know', { feed: 'twitter' }],
    ['a field beside the feed', { feed: 'facebook', email: 'someone@example.org' }],
  ])('answers 400 for a body with %s, and stores nothing', async (_name, body) => {
    const res = await report(body)
    expect(res.status).toBe(400)
    expect(await tickets()).toEqual([])
  })

  it('opens one ticket of two reports sent at the same moment', async () => {
    const [a, b] = await Promise.all([report({ feed: 'facebook' }), report({ feed: 'facebook' })])
    expect([a.status, b.status]).toEqual([200, 200])
    expect(await tickets()).toHaveLength(1)
  })
})

describe('reportWords', () => {
  it('writes plain words, with no dashes', () => {
    const words = reportWords('instagram', '2026-11-28 00:13:46')
    expect(words.subject).toBe('The Instagram feed on the home page is not updating')
    expect(words.body).toContain('Friday, November 27')
    expect(`${words.subject} ${words.body}`).not.toMatch(/[–—]/)
  })
})
