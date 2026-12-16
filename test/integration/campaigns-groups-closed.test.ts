// test/integration/campaigns-groups-closed.test.ts
//
// Group email offers no member groups (decision 107). A POST to
// /api/admin/campaigns without onlySelected once let an LCA admin or the
// President seat's holder send account mail, with no unsubscribe, to every
// member a filter matched. It is refused with PICKED_PEOPLE_ONLY, whatever
// the filter says, before anything is stored, logged or sent; a role that
// may not send group email at all is refused as before, before the body is
// read. A send to members picked by hand works past 100 of them: the members
// are read in chunks, under the 100 values D1 binds to one statement. Each
// role in MEMBER_ROLES, with and without the President seat, is tried. The
// mail switches are held to today's path, as in
// test/integration/campaigns.test.ts. Every person and address is made up,
// under campaign.test.lca, a name the do-not-send gate lets through.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { emailOutbox, flushWaitUntil, invoke, resetHarness } from './harness'
import { seedMember, seedPresident } from './factories'

import { onRequestPost as campaignsPost } from '../../functions/api/admin/campaigns'
import { PICKED_PEOPLE_ONLY, sweepPendingCampaigns } from '../../functions/utils/admin/campaigns'
import { MEMBER_ROLES } from '../../src/areas/admin/roles'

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

let seq = 0
const prefixOf = () => `groups-closed-${++seq}-${crypto.randomUUID().slice(0, 6)}-`
async function seedPeople(count: number, prefix: string): Promise<string[]> {
  const ids: string[] = []
  for (let i = 0; i < count; i++) ids.push(await seedMember({ email: `${prefix}${i}@campaign.test.lca`, fullName: `Sample Player ${i}` }))
  return ids
}
const mailedTo = (prefix: string) => emailOutbox.map((e) => e.to).filter((to) => to.startsWith(prefix))
const campaignCount = async () => (await env.DB.prepare('SELECT COUNT(*) AS n FROM email_campaigns').first<{ n: number }>())!.n
const loggedBy = async (who: string) =>
  (await env.DB.prepare(`SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'group_email_sent' AND actor_id = ?`).bind(who).first<{ n: number }>())!.n

/** The bodies the old door took: every member, a filter by role, club or status, an empty filter, a trimmed group. */
const FILTER_SENDS = [
  { filter: { all: true } },
  { filter: { roles: ['member'] } },
  { filter: { membershipStatuses: ['active'] } },
  { filter: {} },
  {},
  { filter: { all: true }, onlySelected: false },
  { filter: { all: true }, excludeMemberIds: ['no-such-member'] },
]

describe('the send to every member a filter matches is closed', () => {
  it('refuses an LCA admin each filter send, in plain words, with nothing stored, logged or mailed', async () => {
    const admin = await seedMember({ role: 'lca_admin' })
    const prefix = prefixOf()
    const [someone] = await seedPeople(1, prefix)
    for (const body of FILTER_SENDS) {
      const res = await invoke(campaignsPost, { as: admin, method: 'POST', body: { subject: 'Sample subject', bodyHtml: '<p>Sample words.</p>', ...body } })
      expect(res.status, JSON.stringify(body)).toBe(400)
      expect(await res.json(), JSON.stringify(body)).toEqual({ error: PICKED_PEOPLE_ONLY })
    }
    // A hand-picked member and a typed address with no onlySelected are refused the same way: the flag is the send's kind.
    const named = await invoke(campaignsPost, {
      as: admin, method: 'POST',
      body: { subject: 'Sample subject', bodyHtml: '<p>Sample words.</p>', includeMemberIds: [someone], extraEmails: [`${prefix}typed@campaign.test.lca`] },
    })
    expect(named.status).toBe(400)
    await flushWaitUntil()
    expect(await campaignCount()).toBe(0)
    expect(await loggedBy(admin)).toBe(0)
    expect(mailedTo(prefix)).toEqual([])
  })

  it('words its refusal plainly, with no dash of either kind', () => {
    expect(PICKED_PEOPLE_ONLY).toBe('Group email sends only to people you add by name or by email address. To reach every member, send the LCA newsletter.')
    expect(PICKED_PEOPLE_ONLY).not.toMatch(/[\u2013\u2014]/)
  })

  for (const role of MEMBER_ROLES) {
    for (const president of [false, true]) {
      it(`answers ${role}${president ? ' holding the President seat' : ''}: the filter send refused, nobody mailed${role === 'lca_admin' || president ? ', and a hand-picked send sent' : ''}`, async () => {
        const who = await seedMember({ role })
        if (president) await seedPresident(who)
        const prefix = prefixOf()
        const [picked] = await seedPeople(1, prefix)
        const mayMail = role === 'lca_admin' || president
        const filtered = await invoke(campaignsPost, { as: who, method: 'POST', body: { subject: 'Sample subject', bodyHtml: '<p>Sample words.</p>', filter: { all: true } } })
        expect(filtered.status).toBe(mayMail ? 400 : 403)
        if (mayMail) expect(await filtered.json()).toEqual({ error: PICKED_PEOPLE_ONLY })
        const handPicked = await invoke(campaignsPost, {
          as: who, method: 'POST', body: { subject: 'Sample subject', bodyHtml: '<p>Sample words.</p>', onlySelected: true, includeMemberIds: [picked] },
        })
        expect(handPicked.status).toBe(mayMail ? 201 : 403)
        await flushWaitUntil()
        expect(mailedTo(prefix)).toEqual(mayMail ? [`${prefix}0@campaign.test.lca`] : [])
        expect(await loggedBy(who)).toBe(mayMail ? 1 : 0)
      })
    }
  }
})

describe('a send to members picked by hand, past 100', () => {
  it('stores and mails each of 101 members picked, once, with a typed address beside them', async () => {
    const admin = await seedMember({ role: 'lca_admin' })
    const prefix = prefixOf()
    const ids = await seedPeople(101, prefix)
    const typed = `${prefix}typed@campaign.test.lca`
    const res = await invoke(campaignsPost, {
      as: admin, method: 'POST',
      // A repeated id counts once.
      body: { subject: 'Sample subject', bodyHtml: '<p>Sample words.</p>', onlySelected: true, includeMemberIds: [...ids, ids[0]], extraEmails: [typed] },
    })
    expect(res.status).toBe(201)
    const { campaignId, totalRecipients } = await res.json<{ campaignId: string; totalRecipients: number }>()
    expect(totalRecipients).toBe(102)
    const stored = await env.DB.prepare('SELECT member_id, email FROM email_campaign_recipients WHERE campaign_id = ?').bind(campaignId).all<{ member_id: string | null; email: string }>()
    expect(stored.results).toHaveLength(102)
    expect(new Set(stored.results.filter((r) => r.member_id !== null).map((r) => r.member_id))).toEqual(new Set(ids))
    expect(stored.results.filter((r) => r.member_id === null).map((r) => r.email)).toEqual([typed])
    await flushWaitUntil()
    // What the first pass did not reach, the sweep finishes, as the cron does.
    for (let round = 0; round < 5 && mailedTo(prefix).length < 102; round++) await sweepPendingCampaigns(env)
    const mailed = mailedTo(prefix)
    expect(mailed).toHaveLength(102)
    expect(new Set(mailed).size).toBe(102)
  }, 120_000)
})
