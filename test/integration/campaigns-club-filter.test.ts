// test/integration/campaigns-club-filter.test.ts
//
// Group email's audience and the club pages switch (decision 19: players are
// not tied to clubs once the club pages are on). With CLUB_PAGES_ON unset a
// filter's clubIds chooses the members of those clubs, as today, for the
// review's count and for the send. With it set, a request that still names a
// club is refused with BY_CLUB_REFUSED, nothing is stored and nobody is
// mailed: refused rather than read without the club, since a filter that
// drops its club would reach more people than the sender chose. A filter by
// role or membership status, or an empty clubIds, works the same either way.
// The switch is set by each case through a getter on a mock of its module,
// and the mail switches are held to today's path as in
// test/integration/campaigns.test.ts. Every club, person and address is made
// up, under campaign.test.lca, a name the do-not-send gate lets through.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emailOutbox, flushWaitUntil, invoke, resetHarness } from './harness'
import { seedAdmin, seedClub, seedMember } from './factories'

import { onRequestPost as campaignsPost } from '../../functions/api/admin/campaigns'
import { onRequestPost as previewPost } from '../../functions/api/admin/campaigns/preview'
import { BY_CLUB_REFUSED } from '../../functions/utils/admin/campaigns'

const flags = vi.hoisted(() => ({ pagesOn: false }))
vi.mock('../../functions/utils/clubs/pages', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/clubs/pages')>()
  return {
    ...real,
    get CLUB_PAGES_ON() {
      return flags.pagesOn
    },
  }
})
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_LISTS_ON() {
      return false
    },
    get MAIL_SENDER() {
      return 'resend'
    },
  }
})

beforeEach(async () => {
  resetHarness()
  await env.DB.prepare('DELETE FROM email_campaign_recipients').run()
  await env.DB.prepare('DELETE FROM email_campaigns').run()
})
afterEach(() => {
  flags.pagesOn = false
})

let seq = 0
/** A club of its own with `count` members, each under a prefix of its own, and one member of no club under the same prefix. */
async function seedClubOf(count: number) {
  const prefix = `club-filter-${++seq}-${crypto.randomUUID().slice(0, 6)}-`
  const clubId = await seedClub({ name: `Sample Chess Club ${prefix}` })
  for (let i = 0; i < count; i++) await seedMember({ email: `${prefix}${i}@campaign.test.lca`, clubId })
  await seedMember({ email: `${prefix}outside@campaign.test.lca`, clubId: null })
  return { clubId, prefix }
}

const mailedTo = (prefix: string) => emailOutbox.map((e) => e.to).filter((to) => to.startsWith(prefix))
const campaignCount = async () => (await env.DB.prepare('SELECT COUNT(*) AS n FROM email_campaigns').first<{ n: number }>())!.n

describe('with the club pages off', () => {
  it('reads a filter\'s clubs for the review, as today', async () => {
    const adminId = await seedAdmin()
    const { clubId, prefix } = await seedClubOf(2)
    const { status, json } = await invoke(previewPost, { as: adminId, method: 'POST', body: { filter: { clubIds: [clubId] } } })
    expect(status).toBe(200)
    const body = await json<{ count: number; recipients: Array<{ email: string }> }>()
    expect(body.count).toBe(2)
    expect(body.recipients.every((r) => r.email.startsWith(prefix) && !r.email.includes('outside'))).toBe(true)
  })

  it('sends to the members of a filter\'s clubs, as today', async () => {
    const adminId = await seedAdmin()
    const { clubId, prefix } = await seedClubOf(3)
    const { status } = await invoke(campaignsPost, {
      as: adminId, method: 'POST', body: { subject: 'Sample subject', bodyHtml: '<p>Sample words.</p>', filter: { clubIds: [clubId] } },
    })
    expect(status).toBe(201)
    await flushWaitUntil()
    expect(mailedTo(prefix).sort()).toEqual([0, 1, 2].map((i) => `${prefix}${i}@campaign.test.lca`))
  })
})

describe('with the club pages on', () => {
  it('refuses a review that names a club, in plain words', async () => {
    flags.pagesOn = true
    const adminId = await seedAdmin()
    const { clubId } = await seedClubOf(2)
    const { status, json } = await invoke(previewPost, { as: adminId, method: 'POST', body: { filter: { clubIds: [clubId] } } })
    expect(status).toBe(400)
    expect((await json<{ error: string }>()).error).toBe(BY_CLUB_REFUSED)
  })

  it('refuses a send that names a club: nothing stored, nobody mailed', async () => {
    flags.pagesOn = true
    const adminId = await seedAdmin()
    const { clubId, prefix } = await seedClubOf(2)
    const { status, json } = await invoke(campaignsPost, {
      as: adminId, method: 'POST', body: { subject: 'Sample subject', bodyHtml: '<p>Sample words.</p>', filter: { clubIds: [clubId] } },
    })
    expect(status).toBe(400)
    expect((await json<{ error: string }>()).error).toBe(BY_CLUB_REFUSED)
    await flushWaitUntil()
    expect(await campaignCount()).toBe(0)
    expect(mailedTo(prefix)).toEqual([])
  })

  it('takes a filter with an empty clubIds, or by status alone, as with the club pages off', async () => {
    for (const on of [true, false]) {
      flags.pagesOn = on
      const adminId = await seedAdmin()
      await seedClubOf(1)
      const empty = await invoke(previewPost, { as: adminId, method: 'POST', body: { filter: { clubIds: [], membershipStatuses: ['active'] } } })
      const bare = await invoke(previewPost, { as: adminId, method: 'POST', body: { filter: { membershipStatuses: ['active'] } } })
      expect(empty.status, String(on)).toBe(200)
      expect(bare.status, String(on)).toBe(200)
      expect((await empty.json<{ count: number }>()).count).toBe((await bare.json<{ count: number }>()).count)
    }
  })

  it('words its refusal without a dash of either kind', () => {
    expect(BY_CLUB_REFUSED).not.toMatch(/[\u2013\u2014]/)
  })
})
