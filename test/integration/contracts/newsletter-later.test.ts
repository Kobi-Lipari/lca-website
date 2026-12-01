// test/integration/contracts/newsletter-later.test.ts
//
// The contracts of sending the newsletter later (ws16-sending-next.md, Part
// 1), in domain/contracts/newsletter.ts:
// - POST /api/admin/mail/newsletter/issue/schedule, a time given or changed:
//   its request, its 200, the save's 409 body for a stale version or a
//   newsletter sending, and the shared error bodies for the rest;
// - DELETE .../issue/schedule, "Do not send it": the same;
// - GET .../issue's `later`, and the save's 409 with reason 'closed'.
// MAIL_LATER_ON and the module's other constants are read through getters on
// the mocked switches module, set before every case. Every name and word here
// is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, errorBodySchema, fieldErrorBodySchema, newsletterIssueRefusedSchema } from '../../../domain/contracts'
import { NEWSLETTER_LIST_ID } from '../../../domain/mail/lists'
import { onRequestGet as issueGet, onRequestPut as issuePut } from '../../../functions/api/admin/mail/newsletter/issue'
import { onRequestDelete as scheduleDelete, onRequestPost as schedulePost } from '../../../functions/api/admin/mail/newsletter/issue/schedule'
import { seedMember } from '../factories'
import { expectContract, invoke, resetHarness } from '../harness'

const flags = vi.hoisted(() => ({ laterOn: true }))
vi.mock('../../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_LATER_ON() {
      return flags.laterOn
    },
  }
})

const set = contracts['admin/mail/newsletter/issue/schedule'].POST
const stop = contracts['admin/mail/newsletter/issue/schedule'].DELETE
const read = contracts['admin/mail/newsletter/issue'].GET

const LETTER = '<h2>Sample heading one</h2><p>Example words for a sample letter.</p>'
const SAVE = { id: null, version: 0, monthLabel: 'January 2027', subject: 'Sample subject one', preheader: '', bodyHtml: LETTER }
const DAY = `${new Date().getUTCFullYear() + 1}-01-05`

beforeEach(async () => {
  resetHarness()
  flags.laterOn = true
  for (const table of ['newsletter_issues', 'email_campaign_recipients', 'email_campaigns']) await env.DB.prepare(`DELETE FROM ${table}`).run()
})

describe('POST and DELETE /api/admin/mail/newsletter/issue/schedule', () => {
  it('takes the letter, its version, a day and a time, and who it goes to, in words when they are wrong', () => {
    expect(set.request.safeParse({ issueId: 'a'.repeat(32), version: 2, day: '2027-01-04', time: '09:00' }).success).toBe(true)
    expect(set.request.safeParse({ issueId: 'a'.repeat(32), version: 2, day: '2027-01-04', time: '09:00', alsoEnded: true, extraEmails: ['first.sample@example.org'] }).success).toBe(true)
    const words = (value: unknown) => {
      const result = set.request.safeParse(value)
      return result.success ? null : result.error.issues.map((i) => i.message)
    }
    expect(words({ issueId: 'a'.repeat(32), version: 2, time: '09:00' })).toEqual(['Pick a day.'])
    expect(words({ issueId: 'a'.repeat(32), version: 2, day: '2027-01-04' })).toEqual(['Pick a time.'])
    expect(words({ issueId: 'a'.repeat(32), version: 0, day: '2027-01-04', time: '09:00' })).toEqual(['Give the version of the letter you read.'])
    expect(words({ issueId: 'a'.repeat(32), version: 2, day: '2027-01-04', time: '09:00', extraEmails: 'x' })).toEqual(['Give the extra addresses as a list.'])
    expect(stop.request.safeParse({ issueId: 'a'.repeat(32), version: 3 }).success).toBe(true)
    expect(set.response.safeParse({ version: 3, schedule: { sendAt: '2027-01-04 15:00:00', scheduledBy: 'Player One', scheduledAt: '2026-12-01 12:00:00' } }).success).toBe(true)
    expect(stop.response.safeParse({ version: 4, schedule: null }).success).toBe(true)
    expect(set.response.safeParse({ version: 3, schedule: { sendAt: '2027-01-04T15:00:00Z', scheduledBy: null, scheduledAt: '2026-12-01 12:00:00' } }).success).toBe(false)
  })

  it('answers each method to its contract, a stale version with the 409 body, and every other refusal with the shared bodies', async () => {
    const one = await seedMember({ fullName: 'Player One', role: 'lca_admin' })
    const saved = await (await invoke(issuePut, { as: one, method: 'PUT', body: SAVE })).json<{ id: string; version: number }>()
    const made = await invoke(schedulePost, { as: one, method: 'POST', body: { issueId: saved.id, version: saved.version, day: DAY, time: '09:00' } })
    expect(made.status).toBe(200)
    expect(await expectContract(made, set.response)).toMatchObject({ version: saved.version + 1, schedule: { scheduledBy: 'Player One' } })

    const opened = await invoke(issueGet, { as: one })
    expect((await expectContract(opened, read.response)).later?.schedule?.scheduledBy).toBe('Player One')

    const stale = await invoke(schedulePost, { as: one, method: 'POST', body: { issueId: saved.id, version: saved.version, day: DAY, time: '10:00' } })
    expect(stale.status).toBe(409)
    expect(await expectContract(stale, newsletterIssueRefusedSchema)).toMatchObject({ reason: 'changed' })

    const field = await invoke(schedulePost, { as: one, method: 'POST', body: { issueId: saved.id, version: saved.version + 1, day: 7, time: '09:00' } })
    expect(field.status).toBe(400)
    expect(Object.keys((await expectContract(field, fieldErrorBodySchema)).fields)).toEqual(['day'])
    for (const [body, status, bindings] of [
      [{ issueId: saved.id, version: saved.version + 1, day: '2020-01-06', time: '09:00' }, 400, undefined],
      [{ issueId: 'issue-nowhere', version: 1, day: DAY, time: '09:00' }, 404, undefined],
      [{ issueId: saved.id, version: saved.version + 1, day: DAY, time: '09:00' }, 503, { MAIL_LINK_SECRET: '' }],
    ] as const) {
      const refused = await invoke(schedulePost, { as: one, method: 'POST', body, ...(bindings ? { env: bindings } : {}) })
      expect(refused.status).toBe(status)
      await expectContract(refused, errorBodySchema)
    }

    const stopped = await invoke(scheduleDelete, { as: one, method: 'DELETE', body: { issueId: saved.id, version: saved.version + 1 } })
    expect(stopped.status).toBe(200)
    expect(await expectContract(stopped, stop.response)).toEqual({ version: saved.version + 2, schedule: null })
    const nothing = await invoke(scheduleDelete, { as: one, method: 'DELETE', body: { issueId: saved.id, version: saved.version + 2 } })
    expect(nothing.status).toBe(409)
    await expectContract(nothing, errorBodySchema)
  })

  it('gives where the letter stands in `later`, read from its row: not sent yet from 15 minutes past, a draft from 6 hours past', async () => {
    const one = await seedMember({ fullName: 'Player One', role: 'lca_admin' })
    const saved = await (await invoke(issuePut, { as: one, method: 'PUT', body: SAVE })).json<{ id: string; version: number }>()
    expect((await expectContract(await invoke(issueGet, { as: one }), read.response)).later?.status).toBe('draft')
    expect((await invoke(schedulePost, { as: one, method: 'POST', body: { issueId: saved.id, version: saved.version, day: DAY, time: '09:00' } })).status).toBe(200)
    expect((await expectContract(await invoke(issueGet, { as: one }), read.response)).later?.status).toBe('scheduled')
    for (const [ago, status] of [['-16 minutes', 'not_sent_yet'], ['-361 minutes', 'draft']] as const) {
      await env.DB.prepare(`UPDATE newsletter_issues SET send_at = strftime('%Y-%m-%d %H:%M:00', 'now', ?1) WHERE id = ?2`).bind(ago, saved.id).run()
      const later = (await expectContract(await invoke(issueGet, { as: one }), read.response)).later
      expect(later?.status, ago).toBe(status)
      expect(typeof later?.heldReason, ago).toBe('string')
    }
    expect(read.response.safeParse({ issue: null, state: 'none', lastSavedBy: null, lastSavedAt: null }).success).toBe(true)
  })

  it('answers a save once the letter has closed for changes with the 409 body and its own reason', async () => {
    const one = await seedMember({ fullName: 'Player One', role: 'lca_admin' })
    const saved = await (await invoke(issuePut, { as: one, method: 'PUT', body: SAVE })).json<{ id: string; version: number }>()
    expect((await invoke(schedulePost, { as: one, method: 'POST', body: { issueId: saved.id, version: saved.version, day: DAY, time: '09:00' } })).status).toBe(200)
    await env.DB.prepare(`UPDATE newsletter_issues SET send_at = strftime('%Y-%m-%d %H:%M:00', 'now', '+5 minutes') WHERE id = ?1 AND list_id = ?2`).bind(saved.id, NEWSLETTER_LIST_ID).run()
    const res = await invoke(issuePut, { as: one, method: 'PUT', body: { ...SAVE, id: saved.id, version: saved.version + 1 } })
    expect(res.status).toBe(409)
    expect(await expectContract(res, newsletterIssueRefusedSchema)).toMatchObject({ reason: 'closed', changedBy: 'Player One' })
  })
})
