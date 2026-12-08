// test/integration/campaign-typed-members.test.ts
//
// A letter to chosen people where a typed address is a member's own (pickedRecipients in
// functions/utils/admin/campaigns.ts): the member's row is written with their id, matched case blind, so it is linked
// as a pick is, and a member both picked and typed is on the list once. Held for Send now (POST /api/admin/campaigns)
// and for a letter given a time, resolved by the scheduled-jobs worker when it goes. An address that is no member's
// stays a typed address with no id. A household's address, the parent's and a child's profile alike, typed alone, is
// one row, the parent's. The page's people picker finds members by name alone, so it cannot make this
// match itself. Nothing reaches an outside service: the harness stands in for the mail service. Every name and address
// here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toSendAt } from '../../domain/mail/sendLater'
import { onRequestPost as campaignsPost } from '../../functions/api/admin/campaigns'
import worker from '../../workers/daily-emails/src/index'
import { seedMember } from './factories'
import { emailOutbox, flushWaitUntil, invoke, resetHarness } from './harness'
import { bindings } from './mailRuns'

const flags = vi.hoisted(() => ({ laterOn: true }))
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_LATER_ON() {
      return flags.laterOn
    },
  }
})

const FIVE_MINUTES = { cron: '*/5 * * * *' } as ScheduledController
const MINUTE = 60_000
const SUBJECT = 'Sample letter with typed members'
const LETTER = '<p>Example words for the people picked and typed.</p>'

let seq = 0
const address = (name: string) => `${name}-${++seq}@example.org`
const inMinutes = (minutes: number) => toSendAt(Math.ceil(Date.now() / MINUTE) * MINUTE + minutes * MINUTE) as string

/** The rows of a send, by address. */
const rowsOf = async (campaignId: string) =>
  (await env.DB.prepare('SELECT email, member_id FROM email_campaign_recipients WHERE campaign_id = ? ORDER BY email').bind(campaignId).all<{ email: string; member_id: string | null }>()).results

/** An LCA admin who sends; a member picked by name; a member whose address is typed, in other letters; and an outsider. */
async function people() {
  const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: address('one') })
  const pickedEmail = address('picked')
  const picked = await seedMember({ fullName: 'Player Two', email: pickedEmail })
  const typedEmail = address('typed')
  const typedMember = await seedMember({ fullName: 'Player Three', email: typedEmail })
  const outsider = address('outsider')
  // Typed as a person might type them: the member's address in capitals, the picked member's address too, and one
  // address that belongs to no member.
  const typed = [typedEmail.toUpperCase(), pickedEmail, outsider]
  return { admin, picked, pickedEmail, typedMember, typedEmail, outsider, typed }
}

function expectLinked(rows: Array<{ email: string; member_id: string | null }>, p: Awaited<ReturnType<typeof people>>) {
  expect(rows).toEqual(
    [
      { email: p.pickedEmail, member_id: p.picked },
      { email: p.typedEmail, member_id: p.typedMember },
      { email: p.outsider, member_id: null },
    ].sort((a, b) => a.email.localeCompare(b.email)),
  )
}

beforeEach(() => {
  resetHarness()
  flags.laterOn = true
})

describe('a typed address that is a member\'s own', () => {
  it('is that member\'s row on Send now, linked by id, and a picked member typed again is on the list once', async () => {
    const p = await people()
    const res = await invoke(campaignsPost, {
      as: p.admin,
      method: 'POST',
      body: { subject: SUBJECT, bodyHtml: LETTER, onlySelected: true, includeMemberIds: [p.picked], extraEmails: p.typed },
    })
    expect(res.status).toBe(201)
    const body = await res.json<{ campaignId: string; totalRecipients: number }>()
    expect(body.totalRecipients).toBe(3)
    await flushWaitUntil()
    expectLinked(await rowsOf(body.campaignId), p)
    // Each gets it once.
    for (const to of [p.pickedEmail, p.typedEmail, p.outsider]) expect(emailOutbox.filter((e) => e.to === to && e.subject === SUBJECT), to).toHaveLength(1)
  })

  it('is that member\'s row when a letter given a time goes', async () => {
    const p = await people()
    const res = await invoke(campaignsPost, {
      as: p.admin,
      method: 'POST',
      body: { subject: SUBJECT, bodyHtml: LETTER, onlySelected: true, includeMemberIds: [p.picked], extraEmails: p.typed, sendAt: inMinutes(60) },
    })
    expect(res.status).toBe(201)
    const { scheduleId, totalRecipients } = await res.json<{ scheduleId: string; totalRecipients: number }>()
    expect(totalRecipients).toBe(3)
    await env.DB.prepare(`UPDATE email_campaign_schedules SET send_at = strftime('%Y-%m-%d %H:%M:00', 'now', '-1 minutes') WHERE id = ?`).bind(scheduleId).run()
    await worker.scheduled(FIVE_MINUTES, bindings)
    await flushWaitUntil()
    const schedule = await env.DB.prepare('SELECT campaign_id FROM email_campaign_schedules WHERE id = ?').bind(scheduleId).first<{ campaign_id: string | null }>()
    expect(schedule?.campaign_id).toBeTruthy()
    expectLinked(await rowsOf(schedule!.campaign_id!), p)
  })

  it('is the parent\'s row when a parent and child share it and only it is typed, though the child\'s id comes first', async () => {
    const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: address('one') })
    const household = address('household')
    // The child's id sorts before the parent's, so the read's own order would meet the child first.
    const child = await seedMember({ id: `aa-child-${seq}`, fullName: 'Player Four', email: household })
    const parent = await seedMember({ id: `zz-parent-${seq}`, fullName: 'Player Five', email: household })
    await env.DB.prepare('UPDATE members SET guardian_id = ? WHERE id = ?').bind(parent, child).run()
    const res = await invoke(campaignsPost, {
      as: admin,
      method: 'POST',
      body: { subject: SUBJECT, bodyHtml: LETTER, onlySelected: true, includeMemberIds: [], extraEmails: [household.toUpperCase()] },
    })
    expect(res.status).toBe(201)
    const body = await res.json<{ campaignId: string; totalRecipients: number }>()
    expect(body.totalRecipients).toBe(1)
    await flushWaitUntil()
    expect(await rowsOf(body.campaignId)).toEqual([{ email: household, member_id: parent }])
    expect(emailOutbox.filter((e) => e.to === household && e.subject === SUBJECT)).toHaveLength(1)
  })
})
