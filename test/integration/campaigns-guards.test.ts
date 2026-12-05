// test/integration/campaigns-guards.test.ts
//
// Group email's guards under the mail engine's rules, the ones the
// newsletter and "Email all entrants" already had:
// - (a) no cap on tries: a later answer (a throttle) is about the whole
//   account, so however often the rows are put back, no one is failed for
//   it; the give-up below is the bound on a stuck send;
// - (b) a give-up time: the sweep fails what a Group email campaign made
//   more than a day ago still has to send, and closes it, once;
// - (c) a stop, POST /api/admin/campaigns/{id}/stop, behind requireListMailer,
//   which fails the untried rows with the stop's words and closes the
//   campaign, answering how many were not sent and how many were, logged as
//   'group_email_send_stopped'; refused in words while the rules are off;
// - (d) a second press of Send with the same subject and words, refused
//   while the first is still going out, or for 10 minutes after it finished,
//   each in its own words; a send that failed for everyone may go again.
// MAIL_LISTS_ON, MAIL_SENDER, WORKERS_PLAN and COMPLAINT_STOPS_OTHER_SENDERS
// are read through getters on the mocked functions/utils/mail/switches, set
// before every case, as test/integration/campaigns-once.test.ts sets them.
// Nothing here reaches an outside service: the harness answers Resend,
// Amazon SES and the sign-in service. Every name and address is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NEWSLETTER_LIST_ID } from '../../domain/mail/lists'
import { onRequestPost as campaignsPost } from '../../functions/api/admin/campaigns'
import { onRequestPost as stopPost } from '../../functions/api/admin/campaigns/[id]/stop'
import {
  GAVE_UP_WORDS,
  NOT_SENDING_WORDS,
  processCampaign,
  SAME_GROUP_EMAIL_SENDING_WORDS,
  SAME_GROUP_EMAIL_WORDS,
  STOP_NEEDS_RULES_WORDS,
  STOPPED_WORDS,
  stopGroupCampaign,
  sweepPendingCampaigns,
  WRITTEN_OFF_WORDS,
} from '../../functions/utils/admin/campaigns'
import { LIST_MAILERS_ONLY } from '../../functions/utils/auth'
import { seedAdmin, seedMember } from './factories'
import { emailBehavior, emailOutbox, flushWaitUntil, invoke, resetHarness } from './harness'
import { bindings } from './mailRuns'
import { campaignOf, quickPauses, rowsOf, stageCampaign } from './campaignRuns'

const flags = vi.hoisted(() => ({ listsOn: true, sender: 'resend', plan: 'free', complaintStops: true }))
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_LISTS_ON() {
      return flags.listsOn
    },
    get MAIL_SENDER() {
      return flags.sender
    },
    get WORKERS_PLAN() {
      return flags.plan
    },
    get COMPLAINT_STOPS_OTHER_SENDERS() {
      return flags.complaintStops
    },
  }
})

/** Addresses of the harness's own kind, which every gate lets through. */
const addressesFor = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => `${prefix}-${String(i).padStart(3, '0')}@guards.test.lca`)
const mailedTo = (prefix: string) => emailOutbox.map((e) => e.to).filter((to) => to.startsWith(`${prefix}-`))
const EXPIRED = "datetime('now', '-20 minutes')"
const FRESH = "datetime('now')"

/** Moves a staged campaign's creation back by an SQL modifier, such as '-2 days'. */
const madeAgo = (id: string, modifier: string) =>
  env.DB.prepare(`UPDATE email_campaigns SET created_at = datetime('now', ?) WHERE id = ?`).bind(modifier, id).run()

const SAMPLE = { subject: 'Sample group message', bodyHtml: '<p>Example words for a sample message.</p>' }
const send = (as: string, to: string[], message: { subject: string; bodyHtml: string } = SAMPLE) =>
  invoke(campaignsPost, { as, method: 'POST', body: { ...message, extraEmails: to, onlySelected: true } })
const stop = (as: string, id: string, aal?: 'aal1' | 'aal2') => invoke(stopPost, { as, method: 'POST', params: { id }, ...(aal ? { aal } : {}) })

beforeEach(async () => {
  resetHarness()
  flags.listsOn = true
  flags.sender = 'resend'
  flags.plan = 'free'
  flags.complaintStops = true
  quickPauses()
  for (const table of ['email_campaign_recipients', 'email_campaigns', 'admin_audit_log']) await env.DB.prepare(`DELETE FROM ${table}`).run()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('(a) a throttle fails no one, however often it puts the rows back', () => {
  it('keeps every row pending through six throttled sweeps, and sends each once when the service takes them again', async () => {
    const rows = addressesFor('throttled', 4)
    const id = await stageCampaign({ recipients: rows.map((email) => ({ email })) })
    emailBehavior.succeed = false
    emailBehavior.status = 429
    for (let run = 0; run < 6; run++) expect(await sweepPendingCampaigns(bindings), String(run)).toEqual({ campaignsTouched: 0, sent: 0, failed: 0 })
    expect((await rowsOf(id)).map((r) => r.status)).toEqual(['pending', 'pending', 'pending', 'pending'])
    expect(await campaignOf(id)).toMatchObject({ status: 'sending', failed_count: 0 })
    emailBehavior.succeed = true
    expect(await sweepPendingCampaigns(bindings)).toEqual({ campaignsTouched: 1, sent: 4, failed: 0 })
    expect(mailedTo('throttled')).toEqual(rows)
    expect(await campaignOf(id)).toMatchObject({ status: 'completed', sent_count: 4, failed_count: 0 })
  })
})

describe('(b) the sweep gives up a Group email campaign a day after it was made', () => {
  it('fails what it still had to send, in plain words and counted, closes it, and a second sweep changes nothing', async () => {
    const rows = addressesFor('given-up', 4)
    const id = await stageCampaign({
      recipients: [{ email: rows[0] }, { email: rows[1] }, { email: rows[2] }, { email: rows[3], claimedAt: FRESH, sendingAt: FRESH, attempts: 1 }],
    })
    await madeAgo(id, '-25 hours')
    expect(await sweepPendingCampaigns(bindings)).toEqual({ campaignsTouched: 1, sent: 0, failed: 3 })
    expect(mailedTo('given-up')).toEqual([])
    const after = await rowsOf(id)
    expect(after.slice(0, 3).map((r) => [r.status, r.error])).toEqual(Array(3).fill(['failed', GAVE_UP_WORDS]))
    // The row its run has marked is left to that run.
    expect(after[3]).toMatchObject({ status: 'pending', error: null })
    expect(await campaignOf(id)).toMatchObject({ status: 'failed', sent_count: 0, failed_count: 3 })
    expect(GAVE_UP_WORDS).toBe('Not sent: it could not be sent within a day.')

    expect(await sweepPendingCampaigns(bindings)).toEqual({ campaignsTouched: 0, sent: 0, failed: 0 })
    expect(await campaignOf(id)).toMatchObject({ status: 'failed', sent_count: 0, failed_count: 3 })
  })

  it('closes one that sent some as completed, and the marked row is written off once its claim has expired', async () => {
    const rows = addressesFor('given-up-some', 3)
    const id = await stageCampaign({ recipients: [{ email: rows[0] }, { email: rows[1], claimedAt: EXPIRED, sendingAt: EXPIRED, attempts: 1 }, { email: rows[2] }] })
    await env.DB.batch([
      env.DB.prepare(`UPDATE email_campaign_recipients SET status = 'sent' WHERE id = ?`).bind(`${id}-0000`),
      env.DB.prepare('UPDATE email_campaigns SET sent_count = 1 WHERE id = ?').bind(id),
    ])
    await madeAgo(id, '-2 days')
    expect(await sweepPendingCampaigns(bindings)).toEqual({ campaignsTouched: 2, sent: 0, failed: 2 })
    expect((await rowsOf(id)).map((r) => [r.status, r.error])).toEqual([['sent', null], ['failed', WRITTEN_OFF_WORDS], ['failed', GAVE_UP_WORDS]])
    expect(await campaignOf(id)).toMatchObject({ status: 'completed', sent_count: 1, failed_count: 2 })
  })

  it('sends one made less than a day ago as before, and never gives up a list campaign', async () => {
    const plain = addressesFor('day-young', 2)
    const young = await stageCampaign({ recipients: plain.map((email) => ({ email })) })
    await madeAgo(young, '-23 hours')
    const list = await stageCampaign({ listId: NEWSLETTER_LIST_ID, filterJson: '{}', recipients: [{ email: addressesFor('old-list', 1)[0] }] })
    await madeAgo(list, '-3 days')
    flags.plan = 'paid'
    const swept = await sweepPendingCampaigns(bindings)
    expect(swept.sent).toBe(2)
    expect(await campaignOf(young)).toMatchObject({ status: 'completed', sent_count: 2, failed_count: 0 })
    expect(await campaignOf(list)).toMatchObject({ status: 'sending', failed_count: 0 })
    expect((await rowsOf(list))[0].status).toBe('pending')
    expect((await rowsOf(list))[0].error).not.toBe(GAVE_UP_WORDS)
  })
})

describe('(c) POST /api/admin/campaigns/{id}/stop', () => {
  it('fails the untried rows with the stop\'s words, leaves a marked row to its run, closes the campaign, answers both counts and logs it', async () => {
    const admin = await seedAdmin()
    const rows = addressesFor('stopped', 5)
    const id = await stageCampaign({
      subject: 'Sample stopped message',
      recipients: [{ email: rows[0] }, { email: rows[1], claimedAt: FRESH, sendingAt: FRESH, attempts: 1 }, { email: rows[2] }, { email: rows[3] }, { email: rows[4] }],
    })
    await env.DB.batch([
      env.DB.prepare(`UPDATE email_campaign_recipients SET status = 'sent' WHERE id = ?`).bind(`${id}-0000`),
      env.DB.prepare('UPDATE email_campaigns SET sent_count = 1 WHERE id = ?').bind(id),
    ])

    const res = await stop(admin, id)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ stopped: 3, sent: 1 })
    const after = await rowsOf(id)
    expect(after.map((r) => r.status)).toEqual(['sent', 'pending', 'failed', 'failed', 'failed'])
    expect(after.slice(2).every((r) => r.error === STOPPED_WORDS)).toBe(true)
    expect(await campaignOf(id)).toMatchObject({ status: 'completed', sent_count: 1, failed_count: 3 })

    const logged = await env.DB.prepare(`SELECT actor_id, action, target_label, detail FROM admin_audit_log WHERE action = 'group_email_send_stopped'`).all<{ actor_id: string; action: string; target_label: string; detail: string }>()
    expect(logged.results).toHaveLength(1)
    expect(logged.results[0]).toMatchObject({ actor_id: admin, target_label: 'Sample stopped message' })
    expect(JSON.parse(logged.results[0].detail)).toEqual({ campaign_id: id, stopped: 3, sent: 1 })
    // The newsletter's own stop keeps its action; a Group email's is logged apart.
    expect(await env.DB.prepare(`SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'group_email_stopped'`).first<{ n: number }>()).toEqual({ n: 0 })

    // Stopped already: nothing is sending.
    const again = await stop(admin, id)
    expect(again.status).toBe(409)
    expect(await again.json()).toEqual({ error: NOT_SENDING_WORDS })
    expect(NOT_SENDING_WORDS).toBe('This email is not sending now, so there is nothing to stop.')
  })

  it('closes a campaign nothing went out from as failed, and answers 409 for one that is already completed', async () => {
    const admin = await seedAdmin()
    const id = await stageCampaign({ recipients: addressesFor('stopped-none', 2).map((email) => ({ email })) })
    expect(await (await stop(admin, id)).json()).toEqual({ stopped: 2, sent: 0 })
    expect(await campaignOf(id)).toMatchObject({ status: 'failed', sent_count: 0, failed_count: 2 })

    const done = await stageCampaign({ recipients: [] })
    await env.DB.prepare(`UPDATE email_campaigns SET status = 'completed' WHERE id = ?`).bind(done).run()
    const res = await stop(admin, done)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: NOT_SENDING_WORDS })
  })

  it('answers 404 for a newsletter\'s send and for an id with no campaign, touching neither', async () => {
    const admin = await seedAdmin()
    const list = await stageCampaign({ listId: NEWSLETTER_LIST_ID, filterJson: '{}', recipients: [{ email: addressesFor('list-stop', 1)[0] }] })
    for (const id of [list, 'campaign-no-such-one']) {
      const res = await stop(admin, id)
      expect(res.status, id).toBe(404)
      expect(await res.json(), id).toEqual({ error: 'Campaign not found' })
    }
    expect(await campaignOf(list)).toMatchObject({ status: 'sending', failed_count: 0 })
    expect((await rowsOf(list))[0].status).toBe('pending')
  })

  it('is guarded as Group email\'s send is, by requireListMailer since decision 110: signed out, a plain member and an admin without a second factor are refused, and nothing changes', async () => {
    const id = await stageCampaign({ recipients: addressesFor('guarded', 2).map((email) => ({ email })) })
    const plain = await seedMember({ email: 'player-one@guards.test.lca', fullName: 'Player One' })
    const admin = await seedAdmin()
    expect((await invoke(stopPost, { method: 'POST', params: { id } })).status).toBe(401)
    const member = await stop(plain, id)
    expect(member.status).toBe(403)
    expect(await member.json()).toEqual({ error: LIST_MAILERS_ONLY })
    const noSecondFactor = await stop(admin, id, 'aal1')
    expect(noSecondFactor.status).toBe(403)
    expect(await noSecondFactor.json()).toMatchObject({ mfaRequired: true })
    expect(await campaignOf(id)).toMatchObject({ status: 'sending', failed_count: 0 })
    expect((await rowsOf(id)).map((r) => r.status)).toEqual(['pending', 'pending'])
    expect((await env.DB.prepare(`SELECT COUNT(*) AS n FROM admin_audit_log`).first<{ n: number }>())!.n).toBe(0)
  })

  it('answers 409 in words while the mail engine\'s rules are off, and changes nothing', async () => {
    flags.listsOn = false
    flags.sender = 'resend'
    const admin = await seedAdmin()
    const id = await stageCampaign({ recipients: addressesFor('rules-off', 2).map((email) => ({ email })) })
    const res = await stop(admin, id)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: STOP_NEEDS_RULES_WORDS })
    expect(STOP_NEEDS_RULES_WORDS).toBe('Group email cannot be stopped on this site while the new mail rules are off.')
    expect(await campaignOf(id)).toMatchObject({ status: 'sending', failed_count: 0 })
    expect((await rowsOf(id)).map((r) => r.status)).toEqual(['pending', 'pending'])
    expect((await env.DB.prepare(`SELECT COUNT(*) AS n FROM admin_audit_log`).first<{ n: number }>())!.n).toBe(0)
  })

  it('a stop while a row is with the service: that row is recorded by its run, and the rows after it are never sent', async () => {
    const rows = addressesFor('stop-midway', 4)
    const id = await stageCampaign({ recipients: rows.map((email) => ({ email })) })
    const underneath = globalThis.fetch
    let calls = 0
    let stopped: unknown = null
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (new URL(input instanceof Request ? input.url : String(input)).hostname === 'api.resend.com' && ++calls === 1) {
        stopped = await stopGroupCampaign(env.DB, id)
      }
      return underneath(input, init)
    }) as typeof fetch
    try {
      expect(await processCampaign(bindings, id)).toEqual({ sent: 1, failed: 0, remaining: 0, done: true })
    } finally {
      globalThis.fetch = underneath
    }
    expect(stopped).toEqual({ stopped: 3, sent: 0 })
    expect(mailedTo('stop-midway')).toEqual([rows[0]])
    expect((await rowsOf(id)).map((r) => r.status)).toEqual(['sent', 'failed', 'failed', 'failed'])
    // Closed as failed by the stop, when nothing had gone yet; the run's late send is counted beside it.
    expect(await campaignOf(id)).toMatchObject({ status: 'failed', sent_count: 1, failed_count: 3 })
    expect(await sweepPendingCampaigns(bindings)).toEqual({ campaignsTouched: 0, sent: 0, failed: 0 })
  })

  it('fails with the stop\'s words a row its run puts back after the stop, so the campaign keeps no pending row', async () => {
    const rows = addressesFor('stop-put-back', 3)
    const id = await stageCampaign({ recipients: rows.map((email) => ({ email })) })
    emailBehavior.succeed = false
    emailBehavior.status = 429
    const underneath = globalThis.fetch
    let calls = 0
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (new URL(input instanceof Request ? input.url : String(input)).hostname === 'api.resend.com' && ++calls === 1) {
        await stopGroupCampaign(env.DB, id)
      }
      return underneath(input, init)
    }) as typeof fetch
    try {
      expect(await processCampaign(bindings, id)).toEqual({ sent: 0, failed: 0, remaining: 0, done: true })
    } finally {
      globalThis.fetch = underneath
    }
    const after = await rowsOf(id)
    expect(after.map((r) => [r.status, r.error])).toEqual(Array(3).fill(['failed', STOPPED_WORDS]))
    expect(await campaignOf(id)).toMatchObject({ status: 'failed', sent_count: 0, failed_count: 3 })
  })

  it('writes off a stopped campaign\'s marked row once its run has died, counted once', async () => {
    const admin = await seedAdmin()
    const rows = addressesFor('stop-died', 2)
    const id = await stageCampaign({ recipients: [{ email: rows[0], claimedAt: EXPIRED, sendingAt: EXPIRED, attempts: 1 }, { email: rows[1] }] })
    expect(await (await stop(admin, id)).json()).toEqual({ stopped: 1, sent: 0 })
    expect((await rowsOf(id))[0].status).toBe('pending')

    expect(await sweepPendingCampaigns(bindings)).toEqual({ campaignsTouched: 1, sent: 0, failed: 1 })
    expect((await rowsOf(id)).map((r) => [r.status, r.error])).toEqual([['failed', WRITTEN_OFF_WORDS], ['failed', STOPPED_WORDS]])
    expect(await campaignOf(id)).toMatchObject({ status: 'failed', failed_count: 2 })
    expect(await sweepPendingCampaigns(bindings)).toEqual({ campaignsTouched: 0, sent: 0, failed: 0 })
    expect(mailedTo('stop-died')).toEqual([])
  })
})

describe('(d) a second press of Send', () => {
  const campaignsBy = async (memberId: string) =>
    (await env.DB.prepare('SELECT id, subject, status FROM email_campaigns WHERE created_by = ? ORDER BY rowid').bind(memberId).all<{ id: string; subject: string; status: string }>()).results ?? []

  it('is refused for 10 minutes after the same message went out, writing nothing, in plain words', async () => {
    const admin = await seedAdmin()
    const to = addressesFor('pressed', 2)
    const first = await send(admin, to)
    expect(first.status).toBe(201)
    const { campaignId } = await first.json<{ campaignId: string }>()
    expect(campaignId).toMatch(/^campaign-[0-9a-z]+-[0-9a-f]{8}$/)
    await flushWaitUntil()
    expect(await campaignOf(campaignId)).toMatchObject({ status: 'completed', sent_count: 2 })

    const second = await send(admin, to)
    expect(second.status).toBe(409)
    expect(await second.json()).toEqual({ error: SAME_GROUP_EMAIL_WORDS })
    expect(SAME_GROUP_EMAIL_WORDS).toBe('This email was just sent. Wait 10 minutes to send it again, or change it.')
    expect(await campaignsBy(admin)).toHaveLength(1)
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM email_campaign_recipients').first<{ n: number }>()).toEqual({ n: 2 })
    expect(mailedTo('pressed')).toEqual(to)
    // Only the first send is in the activity log.
    expect(await env.DB.prepare(`SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'group_email_sent'`).first<{ n: number }>()).toEqual({ n: 1 })

    // Ten minutes on, the same message may go again.
    await madeAgo(campaignId, '-11 minutes')
    expect((await send(admin, to)).status).toBe(201)
    await flushWaitUntil()
    expect(await campaignsBy(admin)).toHaveLength(2)
  })

  it('is refused while the same message is still going out, however long ago it was made, in words that say so', async () => {
    const admin = await seedAdmin()
    const id = await stageCampaign({ subject: SAMPLE.subject, recipients: addressesFor('still-sending', 1).map((email) => ({ email })) })
    await env.DB.prepare(`UPDATE email_campaigns SET created_by = ?, created_at = datetime('now', '-3 hours') WHERE id = ?`).bind(admin, id).run()
    const res = await send(admin, addressesFor('still-sending-again', 1))
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: SAME_GROUP_EMAIL_SENDING_WORDS })
    expect(SAME_GROUP_EMAIL_SENDING_WORDS).toBe('This email is still going out. Wait for it to finish, or change it.')
    expect(await campaignsBy(admin)).toHaveLength(1)
  })

  it('lets the same message go again at once when the earlier send failed for everyone', async () => {
    const admin = await seedAdmin()
    const to = addressesFor('failed-before', 2)
    emailBehavior.succeed = false
    emailBehavior.status = 422
    const first = await send(admin, to)
    expect(first.status).toBe(201)
    const { campaignId } = await first.json<{ campaignId: string }>()
    await flushWaitUntil()
    expect(await campaignOf(campaignId)).toMatchObject({ status: 'failed', sent_count: 0, failed_count: 2 })
    emailBehavior.succeed = true
    const again = await send(admin, to)
    expect(again.status).toBe(201)
    await flushWaitUntil()
    expect(mailedTo('failed-before')).toEqual(to)
    expect(await campaignsBy(admin)).toHaveLength(2)
  })

  it('lets a changed message go, and lets another person send the same one', async () => {
    const admin = await seedAdmin()
    const other = await seedAdmin()
    const to = addressesFor('allowed', 1)
    expect((await send(admin, to)).status).toBe(201)
    expect((await send(admin, to, { ...SAMPLE, subject: 'Sample group message, corrected' })).status).toBe(201)
    expect((await send(admin, to, { ...SAMPLE, bodyHtml: '<p>Example words, corrected.</p>' })).status).toBe(201)
    expect((await send(other, to)).status).toBe(201)
    await flushWaitUntil()
    expect(await campaignsBy(admin)).toHaveLength(3)
    expect(await campaignsBy(other)).toHaveLength(1)
  })

  it('makes two sends started in the same moment with different subjects as two campaigns, each with its own id and rows', async () => {
    const admin = await seedAdmin()
    const to = addressesFor('together', 2)
    const answers = await Promise.all([
      send(admin, to, { ...SAMPLE, subject: 'Sample message one' }),
      send(admin, to, { ...SAMPLE, subject: 'Sample message two' }),
    ])
    expect(answers.map((a) => a.status)).toEqual([201, 201])
    const ids = await Promise.all(answers.map(async (a) => (await a.json<{ campaignId: string }>()).campaignId))
    expect(new Set(ids).size).toBe(2)
    await flushWaitUntil()
    for (const id of ids) expect(await rowsOf(id), id).toHaveLength(2)
  })

  it('makes one campaign when the same message is sent twice at once', async () => {
    const admin = await seedAdmin()
    const answers = await Promise.all([send(admin, addressesFor('twice', 1)), send(admin, addressesFor('twice', 1))])
    expect(answers.map((a) => a.status).sort()).toEqual([201, 409])
    await flushWaitUntil()
    expect(await campaignsBy(admin)).toHaveLength(1)
  })
})
