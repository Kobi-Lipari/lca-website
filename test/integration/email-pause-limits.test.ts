// test/integration/email-pause-limits.test.ts
//
// Mail held by the Site settings pause goes once sends are back on: time spent paused counts towards neither limit on a
// send's age, the day of a Group email campaign and the 6 hours of a letter given a time. The same mail with no pause,
// or with a pause too short to matter, is still given up. Every person and word here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import { CAMPAIGN_HELD_WORDS } from '../../domain/mail/sendLater'
import { onRequestGet as campaignsGet } from '../../functions/api/admin/campaigns'
import { onRequestPatch as settingsPatch } from '../../functions/api/admin/site-settings'
import { sendDueCampaigns } from '../../functions/utils/admin/campaignLater'
import { GAVE_UP_WORDS, sweepPendingCampaigns } from '../../functions/utils/admin/campaigns'
import { giveUpModifier } from '../../functions/utils/mail/emailPauses'
import { clearSiteSettingsCache } from '../../functions/utils/siteSettingsRead'
import { campaignOf, quickPauses, rowsOf, sqlTime, stageCampaign } from './campaignRuns'
import { seedAdmin, seedMember } from './factories'
import { emailOutbox, invoke, resetHarness } from './harness'
import { bindings } from './mailRuns'

beforeEach(async () => {
  resetHarness()
  quickPauses()
  clearSiteSettingsCache()
  for (const table of ['email_campaign_recipients', 'email_campaigns', 'email_campaign_schedules', 'admin_audit_log', 'site_settings']) await env.DB.prepare(`DELETE FROM ${table}`).run()
})

/** Turns the pause on or off through the page's own endpoint, then moves that change to `hoursAgo` hours ago. */
async function pause(admin: string, value: 'on' | 'off', hoursAgo: number) {
  const res = await invoke(settingsPatch, { method: 'PATCH', as: admin, body: { name: 'emailPaused', value, reason: 'A sample reason' } })
  expect(res.status).toBe(200)
  const when = await sqlTime(`-${hoursAgo} hours`)
  await env.DB.prepare(`UPDATE admin_audit_log SET created_at = ? WHERE rowid = (SELECT MAX(rowid) FROM admin_audit_log)`).bind(when).run()
  await env.DB.prepare(`UPDATE site_settings SET updated_at = ? WHERE key = 'setting.emailPaused'`).bind(when).run()
  clearSiteSettingsCache()
}

const staged = async (madeHoursAgo: number) =>
  stageCampaign({ createdAt: await sqlTime(`-${madeHoursAgo} hours`), recipients: [{ email: 'one@pause.test.lca' }, { email: 'two@pause.test.lca' }] })

async function letter(admin: string, hoursLate: number) {
  const to = await seedMember({ fullName: 'Player Two' })
  await env.DB.prepare(
    `INSERT INTO email_campaign_schedules (id, subject, body_html, member_ids, extra_emails, total_recipients, send_at, scheduled_by, created_by)
     VALUES ('schedule-pause', 'Sample letter', '<p>Example words.</p>', ?, '[]', 1, ?, ?, ?)`,
  ).bind(JSON.stringify([to]), await sqlTime(`-${hoursLate} hours`), admin, admin).run()
}
const letterStatus = async () => (await env.DB.prepare(`SELECT status, held_reason FROM email_campaign_schedules WHERE id = 'schedule-pause'`).first<{ status: string; held_reason: string | null }>())!
const sentList = async (as: string) => (await (await invoke(campaignsGet, { as })).json<{ campaigns: Array<{ status: string }> }>()).campaigns.map((c) => c.status)

describe('a Group email campaign', () => {
  it('held by the pause for most of a day is sent once sends are back on', async () => {
    const admin = await seedAdmin()
    const id = await staged(30)
    await pause(admin, 'on', 28)
    await sweepPendingCampaigns(bindings)
    expect(await campaignOf(id)).toMatchObject({ status: 'sending', sent_count: 0, failed_count: 0 })
    await pause(admin, 'off', 1)
    await sweepPendingCampaigns(bindings)
    expect(await campaignOf(id)).toMatchObject({ status: 'completed', sent_count: 2, failed_count: 0 })
    expect(emailOutbox.map((e) => e.to).sort()).toEqual(['one@pause.test.lca', 'two@pause.test.lca'])
  })

  it('that had its whole day unpaused is given up all the same', async () => {
    const admin = await seedAdmin()
    const id = await staged(30)
    await pause(admin, 'on', 5)
    await pause(admin, 'off', 1)
    await sweepPendingCampaigns(bindings)
    expect((await rowsOf(id)).map((r) => r.error)).toEqual([GAVE_UP_WORDS, GAVE_UP_WORDS])
    expect(emailOutbox).toEqual([])
  })
})

describe('a letter given a time', () => {
  it('that came due while email was paused still reads as scheduled, and goes once sends are back on', async () => {
    const admin = await seedAdmin()
    await letter(admin, 20)
    await pause(admin, 'on', 21)
    expect(await sentList(admin)).toEqual(['scheduled'])
    await pause(admin, 'off', 1)
    expect(await sentList(admin)).toEqual(['scheduled'])
    expect((await sendDueCampaigns(bindings)).started).toHaveLength(1)
    expect((await letterStatus()).status).toBe('sent')
  })

  it('more than 6 unpaused hours late is held, as before', async () => {
    const admin = await seedAdmin()
    await letter(admin, 9)
    await pause(admin, 'on', 3)
    await pause(admin, 'off', 1)
    expect(await sentList(admin)).toEqual(['held'])
    await sendDueCampaigns(bindings)
    expect(await letterStatus()).toEqual({ status: 'held', held_reason: CAMPAIGN_HELD_WORDS.tooLate })
  })
})

it('the limit is the plain one with no pause on record, and when the log cannot be read', async () => {
  expect(await giveUpModifier(env.DB)).toBe('-6 hours')
  const broken = { prepare: () => { throw new Error('no such table') } } as unknown as D1Database
  expect(await giveUpModifier(broken)).toBe('-6 hours')
})
