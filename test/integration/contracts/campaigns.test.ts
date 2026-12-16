// test/integration/contracts/campaigns.test.ts
//
// The contracts of Group email's letter to chosen people
// (domain/contracts/campaigns.ts), through the real handlers:
// - GET /api/admin/campaigns, with a send made at once and a letter waiting
//   for its time;
// - POST /api/admin/campaigns, sent now and with sendAt;
// - PUT and DELETE /api/admin/campaigns/:id/schedule;
// and every refusal in the shared error bodies. MAIL_LATER_ON is read
// through a getter on the mocked switches module, set before every case.
// Every name, address and word here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contracts, errorBodySchema, fieldErrorBodySchema } from '../../../domain/contracts'
import { toSendAt } from '../../../domain/mail/sendLater'
import { onRequestGet as campaignsGet, onRequestPost as campaignsPost } from '../../../functions/api/admin/campaigns'
import { onRequestDelete as stopDelete, onRequestPut as changePut } from '../../../functions/api/admin/campaigns/[id]/schedule'
import { seedMember } from '../factories'
import { expectContract, flushWaitUntil, invoke, resetHarness } from '../harness'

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

const list = contracts['admin/campaigns'].GET
const create = contracts['admin/campaigns'].POST
const change = contracts['admin/campaigns/[id]/schedule'].PUT
const stop = contracts['admin/campaigns/[id]/schedule'].DELETE

const MINUTE = 60_000
const inMinutes = (minutes: number) => toSendAt(Math.ceil(Date.now() / MINUTE) * MINUTE + minutes * MINUTE) as string
const BODY = { subject: 'Sample chosen people letter', bodyHtml: '<p>Example words.</p>', onlySelected: true }

beforeEach(async () => {
  resetHarness()
  flags.laterOn = true
  for (const table of ['email_campaign_recipients', 'email_campaigns', 'email_campaign_schedules']) await env.DB.prepare(`DELETE FROM ${table}`).run()
})

describe('GET and POST /api/admin/campaigns', () => {
  it('takes a time as send_at\'s text, and refuses one that is not text in the field\'s words', () => {
    expect(create.request.safeParse({ ...BODY, includeMemberIds: ['mem-1'], extraEmails: ['first.sample@example.org'] }).success).toBe(true)
    expect(create.request.safeParse({ ...BODY, sendAt: '2027-01-05 15:00:00' }).success).toBe(true)
    const refused = create.request.safeParse({ ...BODY, sendAt: 7 })
    expect(refused.success ? null : refused.error.issues.map((i) => i.message)).toEqual(['Pick a day and a time.'])
    expect(create.response.safeParse({ campaignId: 'campaign-a', totalRecipients: 2, status: 'sending' }).success).toBe(true)
    expect(create.response.safeParse({ scheduleId: 'schedule-a', totalRecipients: 2, status: 'scheduled', sendAt: '2027-01-05 15:00:00' }).success).toBe(true)
    expect(create.response.safeParse({ scheduleId: 'schedule-a', totalRecipients: 2, status: 'scheduled' }).success).toBe(false)
    expect(create.response.safeParse({ campaignId: 'campaign-a', totalRecipients: 2, status: 'scheduled', sendAt: '2027-01-05 15:00:00' }).success).toBe(false)
    expect(create.response.safeParse({ campaignId: 'campaign-a', totalRecipients: 2, status: 'sending', sendAt: '2027-01-05 15:00:00' }).success).toBe(false)
  })

  it('answers each to its contract, sent now, kept for its time and held, and every refusal with the error body', async () => {
    const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: 'player.one@example.org' })
    const picked = await seedMember({ fullName: 'Player Two', email: 'player.two@example.org' })

    const now = await invoke(campaignsPost, { as: admin, method: 'POST', body: { ...BODY, includeMemberIds: [picked] } })
    expect(now.status).toBe(201)
    expect(await expectContract(now, create.response)).toMatchObject({ status: 'sending', totalRecipients: 1 })
    await flushWaitUntil()

    const sendAt = inMinutes(60)
    // Other words than the letter just sent, which a time may not repeat.
    const laterBody = { ...BODY, bodyHtml: '<p>Example words for later.</p>' }
    const later = await invoke(campaignsPost, { as: admin, method: 'POST', body: { ...laterBody, includeMemberIds: [picked], extraEmails: ['typed.sample@example.org'], sendAt } })
    expect(later.status).toBe(201)
    const kept = await expectContract(later, create.response)
    expect(kept).toEqual({ scheduleId: expect.any(String), totalRecipients: 2, status: 'scheduled', sendAt })

    const read = await expectContract(await invoke(campaignsGet, { as: admin }), list.response)
    expect(read.campaigns.map((c) => c.status).sort()).toEqual(['completed', 'scheduled'])
    expect(read.campaigns.find((c) => c.status === 'scheduled')).toMatchObject({ kind: 'schedule', send_at: sendAt, scheduled_by_name: 'Player One', held_reason: null })
    expect(read.campaigns.find((c) => c.status === 'completed')).toMatchObject({ kind: 'campaign', send_at: null, scheduled_by_name: null, held_reason: null })
    // A letter the worker held keeps the same shape, with its reason and when it was held.
    await env.DB.prepare(`UPDATE email_campaign_schedules SET status = 'held', held_reason = 'Not sent: a sample reason.', ended_at = datetime('now')`).run()
    const held = await expectContract(await invoke(campaignsGet, { as: admin }), list.response)
    expect(held.campaigns.find((c) => c.kind === 'schedule')).toMatchObject({ status: 'held', held_reason: 'Not sent: a sample reason.' })

    for (const [body, status] of [
      [{ ...BODY, includeMemberIds: [picked], sendAt: inMinutes(2) }, 400],
      [{ ...BODY, includeMemberIds: [picked], sendAt: 'tomorrow' }, 400],
      [{ ...BODY, onlySelected: false, includeMemberIds: [picked] }, 400],
      [{ ...BODY, includeMemberIds: [picked], sendAt: inMinutes(60) }, 409],
    ] as const) {
      const refused = await invoke(campaignsPost, { as: admin, method: 'POST', body })
      expect(refused.status).toBe(status)
      await expectContract(refused, errorBodySchema)
    }
    const field = await invoke(campaignsPost, { as: admin, method: 'POST', body: { ...BODY, includeMemberIds: [picked], sendAt: 7 } })
    expect(field.status).toBe(400)
    expect(Object.keys((await expectContract(field, fieldErrorBodySchema)).fields)).toEqual(['sendAt'])
    flags.laterOn = false
    const off = await invoke(campaignsPost, { as: admin, method: 'POST', body: { ...BODY, includeMemberIds: [picked], sendAt: inMinutes(60) } })
    expect(off.status).toBe(400)
    await expectContract(off, errorBodySchema)
    await expectContract(await invoke(campaignsPost, { method: 'POST', body: BODY }), errorBodySchema)
  })
})

describe('PUT and DELETE /api/admin/campaigns/:id/schedule', () => {
  it('answers a change, an unchanged time and a stop to their contracts, and every refusal with the shared bodies', async () => {
    const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: 'player.one@example.org' })
    const picked = await seedMember({ fullName: 'Player Two', email: 'player.two@example.org' })
    const made = await invoke(campaignsPost, { as: admin, method: 'POST', body: { ...BODY, includeMemberIds: [picked], sendAt: inMinutes(60) } })
    const { scheduleId: id } = await made.json<{ scheduleId: string }>()

    expect(change.request.safeParse({ sendAt: '2027-01-05 15:00:00' }).success).toBe(true)
    const newTime = inMinutes(90)
    const moved = await invoke(changePut, { as: admin, method: 'PUT', params: { id }, body: { sendAt: newTime } })
    expect(moved.status).toBe(200)
    expect(await expectContract(moved, change.response)).toMatchObject({ scheduleId: id, status: 'scheduled', changed: true, schedule: { sendAt: newTime, scheduledBy: 'Player One' } })
    const same = await invoke(changePut, { as: admin, method: 'PUT', params: { id }, body: { sendAt: newTime } })
    expect(await expectContract(same, change.response)).toMatchObject({ changed: false })

    const field = await invoke(changePut, { as: admin, method: 'PUT', params: { id }, body: { sendAt: 7 } })
    expect(field.status).toBe(400)
    expect(Object.keys((await expectContract(field, fieldErrorBodySchema)).fields)).toEqual(['sendAt'])
    for (const [params, body, status] of [
      [{ id }, { sendAt: inMinutes(1) }, 400],
      [{ id: 'schedule-nowhere' }, { sendAt: inMinutes(90) }, 404],
    ] as const) {
      const refused = await invoke(changePut, { as: admin, method: 'PUT', params, body })
      expect(refused.status).toBe(status)
      await expectContract(refused, errorBodySchema)
    }

    const stopped = await invoke(stopDelete, { as: admin, method: 'DELETE', params: { id } })
    expect(stopped.status).toBe(200)
    expect(await expectContract(stopped, stop.response)).toMatchObject({ scheduleId: id, status: 'stopped', notSent: 1 })
    for (const response of [
      await invoke(stopDelete, { as: admin, method: 'DELETE', params: { id } }),
      await invoke(changePut, { as: admin, method: 'PUT', params: { id }, body: { sendAt: inMinutes(90) } }),
      await invoke(stopDelete, { method: 'DELETE', params: { id } }),
    ]) {
      expect(response.status).toBeGreaterThanOrEqual(400)
      await expectContract(response, errorBodySchema)
    }
  })
})
