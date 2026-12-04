// test/integration/campaign-send-later.test.ts
//
// A letter to chosen people sent later (Group email, migration 0084),
// through the real handlers, the five-minute worker's own run and the D1
// database every integration test builds from the migrations:
// - (a) POST /api/admin/campaigns with sendAt: the people stored as Send
//   stores them, the send kept waiting, nothing sent, one activity row; each
//   time the rules refuse, refused in words with nothing written; refused
//   while sending later is switched off; and refused to anyone requireMailer
//   refuses.
// - (b) PUT and DELETE /api/admin/campaigns/:id/schedule: the time changed,
//   the letter stopped, each with one activity row written only when the row
//   changed, and both refused once the letter has closed for changes.
// - (c) the five-minute run: a due letter sent and one not yet due left;
//   held, with its reason in words and nothing sent, when the person who
//   gave the time lost their seat or role, their account is gone, sending
//   later was turned off, or it is more than 6 hours late.
// MAIL_LATER_ON is read through a getter on the mocked switches module, set
// before every case; the module's other constants are as shipped. Nothing
// here reaches an outside service: the harness stands in for the mail
// service. Every name, address and word here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CAMPAIGN_HELD_WORDS, toSendAt } from '../../domain/mail/sendLater'
import { LATER_SWITCHED_OFF, onRequestGet as campaignsGet, onRequestPost as campaignsPost } from '../../functions/api/admin/campaigns'
import { onRequestGet as campaignGet } from '../../functions/api/admin/campaigns/[id]'
import {
  CHANGE_NOT_SCHEDULED,
  CHANGE_SWITCHED_OFF,
  STOP_NOT_SCHEDULED,
  closedWords,
  onRequestDelete as stopDelete,
  onRequestPut as changePut,
} from '../../functions/api/admin/campaigns/[id]/schedule'
import { onRequestDelete as memberDelete } from '../../functions/api/admin/members/[id]'
import { CAMPAIGN_LATER_JOB, GONE_ACTOR, sendDueCampaigns, stopCampaign } from '../../functions/utils/admin/campaignLater'
import { STOPPED_WORDS } from '../../functions/utils/admin/campaigns'
import { MEDIA_MANAGER_SEAT } from '../../functions/utils/admin/mediaManager'
import worker from '../../workers/daily-emails/src/index'
import { seedMember, seedPresident, seedSeat } from './factories'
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

type Row = Record<string, unknown>

const FIVE_MINUTES = { cron: '*/5 * * * *' } as ScheduledController
const MINUTE = 60_000
const SUBJECT = 'Sample chosen people letter'
const LETTER = '<p>Example words for the people picked by hand.</p>'

let seq = 0
const address = (name: string) => `${name}-${++seq}@example.org`

/** A time `minutes` from the next whole minute, in send_at's form. */
const inMinutes = (minutes: number) => toSendAt(Math.ceil(Date.now() / MINUTE) * MINUTE + minutes * MINUTE) as string

const campaignRow = async (id: string) => (await env.DB.prepare('SELECT * FROM email_campaigns WHERE id = ?').bind(id).first<Row>())!
const allCampaigns = async () => (await env.DB.prepare('SELECT * FROM email_campaigns ORDER BY rowid').all<Row>()).results
const rowsOf = async (id: string) =>
  (await env.DB.prepare('SELECT email, status, error FROM email_campaign_recipients WHERE campaign_id = ? ORDER BY email').bind(id).all<{ email: string; status: string; error: string | null }>()).results
const auditOf = async (action: string) =>
  (await env.DB.prepare('SELECT actor_id, target_label, detail FROM admin_audit_log WHERE action = ? ORDER BY rowid').bind(action).all<{ actor_id: string; target_label: string; detail: string }>()).results
const allAudit = async () => (await env.DB.prepare('SELECT action FROM admin_audit_log ORDER BY rowid').all<{ action: string }>()).results
const runs = async () => (await env.DB.prepare('SELECT job, outcome, detail FROM automation_runs ORDER BY id').all<Row>()).results
const mailTo = (to: string) => emailOutbox.filter((e) => e.to === to)

/** Two picked members and one typed address; the sender is an LCA admin unless given. */
async function people() {
  const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: address('one') })
  const two = await seedMember({ fullName: 'Player Two', email: address('two') })
  const three = await seedMember({ fullName: 'Player Three', email: address('three') })
  const emails = await Promise.all([two, three].map(async (id) => (await env.DB.prepare('SELECT email FROM members WHERE id = ?').bind(id).first<{ email: string }>())!.email))
  return { admin, picked: [two, three], emails, typed: address('typed') }
}

/** The holder of the Media manager seat, a member's role; the seat is made the first time and a term added after. */
async function mediaManager(): Promise<string> {
  const id = await seedMember({ fullName: 'Player Six' })
  const seat = await env.DB.prepare('SELECT id FROM board_members WHERE slug = ?').bind(MEDIA_MANAGER_SEAT).first<{ id: string }>()
  if (!seat) await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [id])
  else {
    await env.DB.prepare(`INSERT INTO board_seat_assignments (id, seat_id, member_id, started_at) VALUES (?, ?, ?, datetime('now'))`)
      .bind(`term-${crypto.randomUUID()}`, seat.id, id).run()
  }
  return id
}

/** A letter given a time through POST, answered 201. */
async function scheduled(as: string, picked: string[], typed: string[], sendAt = inMinutes(60)) {
  const res = await invoke(campaignsPost, {
    as,
    method: 'POST',
    body: { subject: SUBJECT, bodyHtml: LETTER, onlySelected: true, includeMemberIds: picked, extraEmails: typed, sendAt },
  })
  expect(res.status).toBe(201)
  const body = await res.json<{ campaignId: string; totalRecipients: number; status: string; sendAt: string }>()
  return { id: body.campaignId, sendAt, body }
}

/** Moves a letter's time with SQL, as the clock would: `modifier` from now, such as '-1 minutes'. */
const moveTime = (id: string, modifier: string) =>
  env.DB.prepare(`UPDATE email_campaigns SET send_at = strftime('%Y-%m-%d %H:%M:00', 'now', ?2) WHERE id = ?1`).bind(id, modifier).run()

/** A letter ended without a send: 'failed', closed, the reason kept, every row failed with it, and nothing sent. */
async function expectEnded(id: string, reason: string, emails: string[]) {
  const row = await campaignRow(id)
  expect(row.status).toBe('failed')
  expect(row.completed_at).not.toBeNull()
  expect(row.held_reason).toBe(reason)
  expect(row.sent_count).toBe(0)
  const rows = await rowsOf(id)
  expect(row.failed_count).toBe(rows.length)
  for (const r of rows) expect(r).toMatchObject({ status: 'failed', error: reason })
  for (const to of emails) expect(mailTo(to), to).toEqual([])
}

beforeEach(async () => {
  resetHarness()
  flags.laterOn = true
  for (const table of ['email_campaign_recipients', 'email_campaigns', 'admin_audit_log', 'automation_runs']) await env.DB.prepare(`DELETE FROM ${table}`).run()
  await env.DB.prepare(`DELETE FROM board_seat_assignments`).run()
})

describe('(a) POST /api/admin/campaigns with sendAt', () => {
  it('stores the people as Send does, keeps the letter for its time, sends nothing, and writes one activity row', async () => {
    const { admin, picked, emails, typed } = await people()
    // The typed address of a picked member is skipped, as Send skips it.
    const { id, sendAt, body } = await scheduled(admin, picked, [typed, emails[0].toUpperCase()])
    expect(body).toEqual({ campaignId: id, totalRecipients: 3, status: 'scheduled', sendAt })

    const row = await campaignRow(id)
    expect(row).toMatchObject({ status: 'failed', completed_at: null, send_at: sendAt, scheduled_by: admin, held_reason: null, total_recipients: 3, sent_count: 0, failed_count: 0 })
    expect(typeof row.scheduled_at).toBe('string')
    expect((await rowsOf(id)).map((r) => [r.email, r.status])).toEqual([...emails, typed].sort().map((e) => [e, 'pending']))

    await flushWaitUntil()
    await worker.scheduled(FIVE_MINUTES, bindings)
    for (const to of [...emails, typed]) expect(mailTo(to), to).toEqual([])
    expect((await campaignRow(id)).status).toBe('failed')
    expect((await rowsOf(id)).every((r) => r.status === 'pending')).toBe(true)

    const logged = await auditOf('group_email_scheduled')
    expect(logged).toHaveLength(1)
    expect(logged[0]).toMatchObject({ actor_id: admin, target_label: SUBJECT })
    expect(JSON.parse(logged[0].detail)).toMatchObject({ campaign_id: id, recipients: 3, sendAt })
    expect(await auditOf('group_email_sent')).toEqual([])

    // Sent lists it as scheduled, with its time and who gave it by name; by id it is 'scheduled' too.
    const list = await (await invoke(campaignsGet, { as: admin })).json<{ campaigns: Row[] }>()
    expect(list.campaigns).toEqual([expect.objectContaining({ id, status: 'scheduled', send_at: sendAt, scheduled_by_name: 'Player One', held_reason: null, completed_at: null })])
    const one = await (await invoke(campaignGet, { as: admin, params: { id } })).json<{ campaign: Row }>()
    expect(one.campaign.status).toBe('scheduled')
  })

  it('a send made at once is as before, with no time', async () => {
    const { admin, picked } = await people()
    const res = await invoke(campaignsPost, { as: admin, method: 'POST', body: { subject: SUBJECT, bodyHtml: LETTER, onlySelected: true, includeMemberIds: picked } })
    expect(res.status).toBe(201)
    expect(await res.json()).toMatchObject({ status: 'sending' })
    await flushWaitUntil()
    const [row] = await allCampaigns()
    expect(row).toMatchObject({ send_at: null, scheduled_by: null, scheduled_at: null, held_reason: null })
    expect(await auditOf('group_email_scheduled')).toEqual([])
  })

  it('refuses each time the rules refuse, in words, and writes nothing', async () => {
    const { admin, picked } = await people()
    const passed = toSendAt(Math.floor(Date.now() / MINUTE) * MINUTE - 60 * MINUTE) as string
    const cases: Array<[unknown, RegExp]> = [
      [passed, /has already passed\. Pick a later time\.$/],
      [inMinutes(5), /is too soon\. Pick a time more than 10 minutes from now\.$/],
      [inMinutes(400 * 24 * 60), /is more than a year away\. Pick a time within a year\.$/],
      [inMinutes(60).replace(/:00$/, ':30'), /^Pick a time on the minute, with no seconds\.$/],
      ['2027-01-05T15:00:00Z', /^The time could not be read\. Pick a day and a time\.$/],
    ]
    for (const [sendAt, words] of cases) {
      const res = await invoke(campaignsPost, { as: admin, method: 'POST', body: { subject: SUBJECT, bodyHtml: LETTER, onlySelected: true, includeMemberIds: picked, sendAt } })
      expect(res.status, String(sendAt)).toBe(400)
      expect((await res.json<{ error: string }>()).error, String(sendAt)).toMatch(words)
    }
    // A time that is not text is read by the contract's own schema, and answered with the fields body.
    for (const sendAt of [1796000000000, null, { day: '2027-01-05' }]) {
      const res = await invoke(campaignsPost, { as: admin, method: 'POST', body: { subject: SUBJECT, bodyHtml: LETTER, onlySelected: true, includeMemberIds: picked, sendAt } })
      expect(res.status, String(sendAt)).toBe(400)
      expect(await res.json(), String(sendAt)).toEqual({ error: 'Some fields are missing or not valid.', fields: { sendAt: 'Pick a day and a time.' } })
    }
    expect(await allCampaigns()).toEqual([])
    expect(await allAudit()).toEqual([])
  })

  it('refuses a time while sending later is switched off, and writes nothing', async () => {
    flags.laterOn = false
    const { admin, picked } = await people()
    const res = await invoke(campaignsPost, { as: admin, method: 'POST', body: { subject: SUBJECT, bodyHtml: LETTER, onlySelected: true, includeMemberIds: picked, sendAt: inMinutes(60) } })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: LATER_SWITCHED_OFF })
    expect(await allCampaigns()).toEqual([])
    expect(await allAudit()).toEqual([])
  })

  it('role safety: signed out, a plain member, an observer, the Media manager seat and an admin without a second factor are refused, and nothing is written', async () => {
    const { picked } = await people()
    const member = await seedMember({ fullName: 'Player Four' })
    const observer = await seedMember({ fullName: 'Player Five', role: 'lca_observer' })
    const media = await mediaManager()
    const admin = await seedMember({ fullName: 'Player Seven', role: 'lca_admin' })
    const body = { subject: SUBJECT, bodyHtml: LETTER, onlySelected: true, includeMemberIds: picked, sendAt: inMinutes(60) }
    expect((await invoke(campaignsPost, { method: 'POST', body })).status).toBe(401)
    for (const as of [member, observer, media]) {
      const res = await invoke(campaignsPost, { as, method: 'POST', body })
      expect(res.status, as).toBe(403)
      expect(typeof (await res.json<{ error: string }>()).error).toBe('string')
    }
    expect((await invoke(campaignsPost, { as: admin, aal: 'aal1', method: 'POST', body })).status).toBe(403)
    expect(await allCampaigns()).toEqual([])
    expect(await allAudit()).toEqual([])
  })

  it('a request cut off before its last batch leaves a send that is never sent and never reads as scheduled', async () => {
    const { admin, picked, emails, typed } = await people()
    // The recipient rows' batch goes through; the last batch, which makes the send wait for its time, never runs.
    let batches = 0
    const cut = new Proxy(env.DB, {
      get(target, prop) {
        if (prop === 'batch') {
          return async (statements: D1PreparedStatement[]) => {
            if (++batches === 2) throw new Error('Sample cut off')
            return target.batch(statements)
          }
        }
        const value = Reflect.get(target, prop)
        return typeof value === 'function' ? value.bind(target) : value
      },
    })
    const body = { subject: SUBJECT, bodyHtml: LETTER, onlySelected: true, includeMemberIds: picked, extraEmails: [typed], sendAt: inMinutes(60) }
    await expect(invoke(campaignsPost, { as: admin, method: 'POST', body, env: { DB: cut } })).rejects.toThrow('Sample cut off')
    const [row] = await allCampaigns()
    expect(row).toMatchObject({ status: 'failed', send_at: expect.any(String) })
    expect(row.completed_at).not.toBeNull()
    expect(await rowsOf(String(row.id))).toHaveLength(3)
    expect(await auditOf('group_email_scheduled')).toEqual([])

    const list = await (await invoke(campaignsGet, { as: admin })).json<{ campaigns: Row[] }>()
    expect(list.campaigns.map((c) => c.status)).toEqual(['failed'])
    await moveTime(String(row.id), '-1 minutes')
    await worker.scheduled(FIVE_MINUTES, bindings)
    await flushWaitUntil()
    for (const to of [...emails, typed]) expect(mailTo(to), to).toEqual([])
    expect(await runs()).toEqual([])
    expect((await campaignRow(String(row.id))).status).toBe('failed')
  })

  it('reads as scheduled until 6 hours past its time, then as not sent with the too late words, worker or no worker', async () => {
    const { admin, picked } = await people()
    const { id } = await scheduled(admin, picked, [])
    const read = async () => ((await (await invoke(campaignsGet, { as: admin })).json<{ campaigns: Row[] }>()).campaigns[0])
    await moveTime(id, '-359 minutes')
    expect(await read()).toMatchObject({ status: 'scheduled', held_reason: null })
    await moveTime(id, '-361 minutes')
    expect(await read()).toMatchObject({ status: 'failed', held_reason: CAMPAIGN_HELD_WORDS.tooLate })
    expect((await (await invoke(campaignGet, { as: admin, params: { id } })).json<{ campaign: Row }>()).campaign.status).toBe('failed')
  })

  it('the President seat\'s holder may schedule one, as they may send one', async () => {
    const { picked } = await people()
    const president = await seedMember({ fullName: 'Player Eight', role: 'lca_observer' })
    await seedPresident(president)
    const { id } = await scheduled(president, picked, [])
    expect((await campaignRow(id)).scheduled_by).toBe(president)
  })
})

describe('(b) PUT and DELETE /api/admin/campaigns/:id/schedule', () => {
  it('changes the time, makes the changer the one who scheduled it, and writes one row; the same time again writes none', async () => {
    const { admin, picked, typed } = await people()
    const other = await seedMember({ fullName: 'Player Nine', role: 'lca_admin' })
    const { id, sendAt } = await scheduled(admin, picked, [typed])
    const later = inMinutes(120)

    const res = await invoke(changePut, { as: other, method: 'PUT', params: { id }, body: { sendAt: later } })
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ campaignId: id, status: 'scheduled', changed: true, schedule: { sendAt: later, scheduledBy: 'Player Nine' } })
    expect(await campaignRow(id)).toMatchObject({ send_at: later, scheduled_by: other, status: 'failed', completed_at: null })
    const logged = await auditOf('group_email_time_changed')
    expect(logged).toHaveLength(1)
    expect(logged[0]).toMatchObject({ actor_id: other, target_label: SUBJECT })
    expect(JSON.parse(logged[0].detail)).toMatchObject({ campaign_id: id, sendAt: later, from: sendAt })

    const again = await invoke(changePut, { as: other, method: 'PUT', params: { id }, body: { sendAt: later } })
    expect(again.status).toBe(200)
    expect(await again.json()).toMatchObject({ changed: false, schedule: { sendAt: later } })
    expect(await auditOf('group_email_time_changed')).toHaveLength(1)
  })

  it('refuses a new time the rules refuse, and any while sending later is switched off, changing nothing', async () => {
    const { admin, picked } = await people()
    const { id, sendAt } = await scheduled(admin, picked, [])
    const soon = await invoke(changePut, { as: admin, method: 'PUT', params: { id }, body: { sendAt: inMinutes(3) } })
    expect(soon.status).toBe(400)
    expect((await soon.json<{ error: string }>()).error).toMatch(/is too soon/)
    flags.laterOn = false
    const off = await invoke(changePut, { as: admin, method: 'PUT', params: { id }, body: { sendAt: inMinutes(90) } })
    expect(off.status).toBe(400)
    expect(await off.json()).toEqual({ error: CHANGE_SWITCHED_OFF })
    expect((await campaignRow(id)).send_at).toBe(sendAt)
    expect(await auditOf('group_email_time_changed')).toEqual([])
  })

  it('"Stop it" ends the letter before its time, nothing sent, with one row; a second stop is refused and writes none', async () => {
    const { admin, picked, emails, typed } = await people()
    const { id } = await scheduled(admin, picked, [typed])
    const res = await invoke(stopDelete, { as: admin, method: 'DELETE', params: { id } })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ campaignId: id, status: 'failed', heldReason: STOPPED_WORDS, notSent: 3 })
    await expectEnded(id, STOPPED_WORDS, [...emails, typed])
    const logged = await auditOf('group_email_unscheduled')
    expect(logged).toHaveLength(1)
    expect(logged[0]).toMatchObject({ actor_id: admin, target_label: SUBJECT })

    const again = await invoke(stopDelete, { as: admin, method: 'DELETE', params: { id } })
    expect(again.status).toBe(409)
    expect(await again.json()).toEqual({ error: STOP_NOT_SCHEDULED })
    const change = await invoke(changePut, { as: admin, method: 'PUT', params: { id }, body: { sendAt: inMinutes(90) } })
    expect(change.status).toBe(409)
    expect(await change.json()).toEqual({ error: CHANGE_NOT_SCHEDULED })
    expect(await auditOf('group_email_unscheduled')).toHaveLength(1)
    expect(await auditOf('group_email_time_changed')).toEqual([])

    // The stopped letter stays in Sent, as a send that did not go, with its reason.
    const list = await (await invoke(campaignsGet, { as: admin })).json<{ campaigns: Row[] }>()
    expect(list.campaigns).toEqual([expect.objectContaining({ id, status: 'failed', held_reason: STOPPED_WORDS })])

    await worker.scheduled(FIVE_MINUTES, bindings)
    for (const to of [...emails, typed]) expect(mailTo(to), to).toEqual([])
  })

  it('a stop takes a time changed between its read and its write, and its row names the time it stopped', async () => {
    const { admin, picked, emails } = await people()
    const { id } = await scheduled(admin, picked, [])
    const moved = inMinutes(180)
    const result = await stopCampaign(env.DB, {
      id,
      actor: { id: admin, email: emails[0] },
      // Another person's change lands after the stop's read.
      afterRead: async () => {
        await env.DB.prepare('UPDATE email_campaigns SET send_at = ?2 WHERE id = ?1').bind(id, moved).run()
      },
    })
    expect(result).toEqual({ stopped: { notSent: 2 } })
    await expectEnded(id, STOPPED_WORDS, emails)
    const logged = await auditOf('group_email_unscheduled')
    expect(logged).toHaveLength(1)
    expect(JSON.parse(logged[0].detail)).toEqual({ campaign_id: id, sendAt: moved })
  })

  it('a stop whose letter closed or was sent between its read and its write changes nothing and writes no row', async () => {
    const { admin, picked, emails } = await people()
    const closing = await scheduled(admin, picked, [])
    const closed = await stopCampaign(env.DB, {
      id: closing.id,
      actor: { id: admin, email: emails[0] },
      afterRead: async () => { await moveTime(closing.id, '+5 minutes') },
    })
    expect(closed).toEqual({ closed: String((await campaignRow(closing.id)).send_at) })
    const starting = await scheduled(admin, picked, [])
    const started = await stopCampaign(env.DB, {
      id: starting.id,
      actor: { id: admin, email: emails[0] },
      afterRead: async () => { await env.DB.prepare(`UPDATE email_campaigns SET status = 'sending' WHERE id = ?`).bind(starting.id).run() },
    })
    expect(started).toEqual({ notScheduled: true })
    expect(await auditOf('group_email_unscheduled')).toEqual([])
    expect((await campaignRow(closing.id)).completed_at).toBeNull()
  })

  it('a stop works while sending later is switched off, so a letter can always be stopped', async () => {
    const { admin, picked, emails } = await people()
    const { id } = await scheduled(admin, picked, [])
    flags.laterOn = false
    expect((await invoke(stopDelete, { as: admin, method: 'DELETE', params: { id } })).status).toBe(200)
    await expectEnded(id, STOPPED_WORDS, emails)
  })

  it('refuses a change and a stop once the letter has closed for changes, 10 minutes before its time, writing nothing', async () => {
    const { admin, picked } = await people()
    const { id } = await scheduled(admin, picked, [])
    await moveTime(id, '+5 minutes')
    const before = await campaignRow(id)
    const sendAt = String(before.send_at)

    const stop = await invoke(stopDelete, { as: admin, method: 'DELETE', params: { id } })
    expect(stop.status).toBe(409)
    expect(await stop.json()).toEqual({ error: closedWords(sendAt, 'stop') })
    expect(closedWords(sendAt, 'stop')).toMatch(/^It is set for [A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2}, \d{4} at \d{1,2}:\d\d [AP]M and closed for changes at \d{1,2}:\d\d [AP]M, so it was not stopped\.$/)
    const change = await invoke(changePut, { as: admin, method: 'PUT', params: { id }, body: { sendAt: inMinutes(90) } })
    expect(change.status).toBe(409)
    expect(await change.json()).toEqual({ error: closedWords(sendAt, 'change') })

    expect(await campaignRow(id)).toEqual(before)
    expect(await auditOf('group_email_unscheduled')).toEqual([])
    expect(await auditOf('group_email_time_changed')).toEqual([])
  })

  it('answers 404 for no such send, and 409 for a send made at once', async () => {
    const { admin, picked } = await people()
    expect((await invoke(stopDelete, { as: admin, method: 'DELETE', params: { id: 'campaign-nowhere' } })).status).toBe(404)
    expect((await invoke(changePut, { as: admin, method: 'PUT', params: { id: 'campaign-nowhere' }, body: { sendAt: inMinutes(90) } })).status).toBe(404)
    await invoke(campaignsPost, { as: admin, method: 'POST', body: { subject: SUBJECT, bodyHtml: LETTER, onlySelected: true, includeMemberIds: picked } })
    await flushWaitUntil()
    const [now] = await allCampaigns()
    const res = await invoke(stopDelete, { as: admin, method: 'DELETE', params: { id: String(now.id) } })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: STOP_NOT_SCHEDULED })
  })

  it('role safety: signed out, a plain member, an observer and the Media manager seat are refused both methods, and nothing changes', async () => {
    const { admin, picked } = await people()
    const { id } = await scheduled(admin, picked, [])
    const member = await seedMember({ fullName: 'Player Four' })
    const observer = await seedMember({ fullName: 'Player Five', role: 'lca_observer' })
    const media = await mediaManager()
    const before = await campaignRow(id)
    const audit = await allAudit()

    expect((await invoke(changePut, { method: 'PUT', params: { id }, body: { sendAt: inMinutes(90) } })).status).toBe(401)
    expect((await invoke(stopDelete, { method: 'DELETE', params: { id } })).status).toBe(401)
    for (const as of [member, observer, media]) {
      const put = await invoke(changePut, { as, method: 'PUT', params: { id }, body: { sendAt: inMinutes(90) } })
      expect(put.status, as).toBe(403)
      expect(typeof (await put.json<{ error: string }>()).error).toBe('string')
      const del = await invoke(stopDelete, { as, method: 'DELETE', params: { id } })
      expect(del.status, as).toBe(403)
      expect(typeof (await del.json<{ error: string }>()).error).toBe('string')
    }
    expect((await invoke(stopDelete, { as: admin, aal: 'aal1', method: 'DELETE', params: { id } })).status).toBe(403)
    expect(await campaignRow(id)).toEqual(before)
    expect(await allAudit()).toEqual(audit)
  })
})

describe('(c) the five-minute run', () => {
  it('sends a due letter in the scheduler\'s name and leaves one not yet due', async () => {
    const { admin, picked, emails, typed } = await people()
    const due = await scheduled(admin, [picked[0]], [typed])
    const notYet = await scheduled(admin, [picked[1]], [])
    await moveTime(due.id, '-1 minutes')

    await worker.scheduled(FIVE_MINUTES, bindings)
    await flushWaitUntil()

    for (const to of [emails[0], typed]) expect(mailTo(to).map((e) => e.subject), to).toEqual([SUBJECT])
    expect(mailTo(emails[1])).toEqual([])
    expect(await campaignRow(due.id)).toMatchObject({ status: 'completed', sent_count: 2, failed_count: 0, held_reason: null })
    expect((await campaignRow(notYet.id))).toMatchObject({ status: 'failed', completed_at: null, held_reason: null })
    expect((await rowsOf(notYet.id)).every((r) => r.status === 'pending')).toBe(true)

    const sent = await auditOf('group_email_sent')
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ actor_id: admin, target_label: SUBJECT })
    expect(JSON.parse(sent[0].detail)).toMatchObject({ campaign_id: due.id, recipients: 2, by: 'schedule' })
    expect(await runs()).toEqual([expect.objectContaining({ job: CAMPAIGN_LATER_JOB, outcome: 'ok' })])

    // The next run sends nothing again.
    await worker.scheduled(FIVE_MINUTES, bindings)
    expect(mailTo(emails[0])).toHaveLength(1)
    expect(await runs()).toHaveLength(1)
  })

  it('writes no run record when nothing is due', async () => {
    const { admin, picked } = await people()
    await scheduled(admin, picked, [])
    await worker.scheduled(FIVE_MINUTES, bindings)
    expect(await runs()).toEqual([])
  })

  it('holds a letter whose scheduler no longer holds the President seat, with the reason in words and one row in their name', async () => {
    const { picked, emails, typed } = await people()
    const president = await seedMember({ fullName: 'Player Eight', role: 'lca_observer' })
    await seedPresident(president)
    const { id } = await scheduled(president, picked, [typed])
    await env.DB.prepare(`UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE member_id = ?`).bind(president).run()
    await moveTime(id, '-1 minutes')

    await worker.scheduled(FIVE_MINUTES, bindings)
    await flushWaitUntil()
    await expectEnded(id, CAMPAIGN_HELD_WORDS.schedulerMayNotSend, [...emails, typed])
    const held = await auditOf('group_email_held')
    expect(held).toHaveLength(1)
    expect(held[0].actor_id).toBe(president)
    expect(JSON.parse(held[0].detail)).toMatchObject({ campaign_id: id, cause: 'schedulerMayNotSend', reason: CAMPAIGN_HELD_WORDS.schedulerMayNotSend })
    expect(await auditOf('group_email_sent')).toEqual([])
    expect(await runs()).toEqual([expect.objectContaining({ job: CAMPAIGN_LATER_JOB, outcome: 'partial' })])

    const list = await (await invoke(campaignsGet, { as: (await people()).admin })).json<{ campaigns: Row[] }>()
    expect(list.campaigns).toEqual([expect.objectContaining({ id, status: 'failed', held_reason: CAMPAIGN_HELD_WORDS.schedulerMayNotSend, scheduled_by_name: 'Player Eight' })])
  })

  it('holds a letter whose scheduler is no longer an LCA admin', async () => {
    const { admin, picked, emails } = await people()
    const { id } = await scheduled(admin, picked, [])
    await env.DB.prepare(`UPDATE members SET role = 'member' WHERE id = ?`).bind(admin).run()
    await moveTime(id, '-1 minutes')
    await worker.scheduled(FIVE_MINUTES, bindings)
    await expectEnded(id, CAMPAIGN_HELD_WORDS.schedulerMayNotSend, emails)
  })

  it('holds a letter whose scheduler\'s account an LCA admin deleted, with a row in no one\'s name', async () => {
    const { admin, picked, emails } = await people()
    const other = await seedMember({ fullName: 'Player Nine', role: 'lca_admin' })
    const { id } = await scheduled(admin, picked, [])
    // The real member delete: its batch empties created_by, and the delete's ON DELETE SET NULL empties scheduled_by.
    const deleted = await invoke(memberDelete, { as: other, method: 'DELETE', params: { id: admin } })
    expect(deleted.status).toBe(200)
    expect(await env.DB.prepare('SELECT id FROM members WHERE id = ?').bind(admin).first()).toBeNull()
    expect(await campaignRow(id)).toMatchObject({ scheduled_by: null, created_by: null })
    await moveTime(id, '-1 minutes')
    await worker.scheduled(FIVE_MINUTES, bindings)
    await expectEnded(id, CAMPAIGN_HELD_WORDS.schedulerGone, emails)
    const held = await env.DB.prepare(`SELECT actor_id, actor_email, actor_label, target_label, detail FROM admin_audit_log WHERE action = 'group_email_held'`).all<Row>()
    expect(held.results).toEqual([{ actor_id: null, actor_email: null, actor_label: GONE_ACTOR, target_label: SUBJECT, detail: expect.any(String) }])
    expect(JSON.parse(String(held.results[0].detail))).toMatchObject({ campaign_id: id, cause: 'schedulerGone' })
  })

  it('holds a letter with typed addresses once the person who typed them may no longer send, though its scheduler may', async () => {
    const { admin, picked, emails, typed } = await people()
    const mover = await seedMember({ fullName: 'Player Nine', role: 'lca_admin' })
    const { id } = await scheduled(admin, picked, [typed])
    // Another LCA admin gives it a new time and becomes its scheduler; the typed addresses stay the first admin's.
    expect((await invoke(changePut, { as: mover, method: 'PUT', params: { id }, body: { sendAt: inMinutes(120) } })).status).toBe(200)
    await env.DB.prepare(`UPDATE members SET role = 'member' WHERE id = ?`).bind(admin).run()
    await moveTime(id, '-1 minutes')
    await worker.scheduled(FIVE_MINUTES, bindings)
    await expectEnded(id, CAMPAIGN_HELD_WORDS.typerMayNotSend, [...emails, typed])
    const held = await auditOf('group_email_held')
    expect(held).toHaveLength(1)
    expect(held[0].actor_id).toBe(mover)
  })

  it('holds a letter with typed addresses whose typer\'s account is gone, and sends one without typed addresses', async () => {
    const { admin, picked, emails, typed } = await people()
    const mover = await seedMember({ fullName: 'Player Nine', role: 'lca_admin' })
    const withTyped = await scheduled(admin, [picked[0]], [typed])
    const withoutTyped = await scheduled(admin, [picked[1]], [])
    for (const { id } of [withTyped, withoutTyped]) {
      expect((await invoke(changePut, { as: mover, method: 'PUT', params: { id }, body: { sendAt: inMinutes(120) } })).status).toBe(200)
      // What the member delete leaves of the maker.
      await env.DB.prepare('UPDATE email_campaigns SET created_by = NULL WHERE id = ?').bind(id).run()
      await moveTime(id, '-1 minutes')
    }
    await worker.scheduled(FIVE_MINUTES, bindings)
    await flushWaitUntil()
    await expectEnded(withTyped.id, CAMPAIGN_HELD_WORDS.typerGone, [emails[0], typed])
    expect((await campaignRow(withoutTyped.id)).status).toBe('completed')
    expect(mailTo(emails[1]).map((e) => e.subject)).toEqual([SUBJECT])
  })

  it('sends to a member\'s address as it is when the letter goes, not as it was when it was given its time', async () => {
    const { admin, picked, emails, typed } = await people()
    const { id } = await scheduled(admin, picked, [typed])
    const fresh = address('fresh')
    await env.DB.prepare('UPDATE members SET email = ? WHERE id = ?').bind(fresh, picked[0]).run()
    // A member whose new address is already on the list keeps their row as it was, so nobody gets it twice.
    await env.DB.prepare('UPDATE members SET email = ? WHERE id = ?').bind(typed, picked[1]).run()
    await moveTime(id, '-1 minutes')
    await worker.scheduled(FIVE_MINUTES, bindings)
    await flushWaitUntil()
    expect(mailTo(fresh).map((e) => e.subject)).toEqual([SUBJECT])
    expect(mailTo(emails[0])).toEqual([])
    expect(mailTo(typed)).toHaveLength(1)
    expect((await rowsOf(id)).map((r) => r.email).sort()).toEqual([fresh, emails[1], typed].sort())
  })

  it('holds a due letter once sending later is switched off', async () => {
    const { admin, picked, emails } = await people()
    const { id } = await scheduled(admin, picked, [])
    flags.laterOn = false
    await moveTime(id, '-1 minutes')
    await worker.scheduled(FIVE_MINUTES, bindings)
    await expectEnded(id, CAMPAIGN_HELD_WORDS.laterOff, emails)
  })

  it('holds a letter more than 6 hours past its time', async () => {
    const { admin, picked, emails } = await people()
    const { id } = await scheduled(admin, picked, [])
    await moveTime(id, '-361 minutes')
    const report = await sendDueCampaigns(bindings)
    expect(report).toMatchObject({ outcome: 'partial', started: [], held: [{ id, cause: 'tooLate' }] })
    await expectEnded(id, CAMPAIGN_HELD_WORDS.tooLate, emails)
  })

  it('a start or a hold that lost to a stop made after the read does nothing', async () => {
    const { admin, picked, emails } = await people()
    const president = await seedMember({ fullName: 'Player Eight', role: 'lca_observer' })
    await seedPresident(president)
    const toStart = await scheduled(admin, picked, [])
    const toHold = await scheduled(president, picked, [])
    // The president's term ends, so the phase would hold this one.
    await env.DB.prepare(`UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE member_id = ?`).bind(president).run()
    for (const { id } of [toStart, toHold]) await moveTime(id, '-1 minutes')
    // The rows are read; then each is stopped, as the stop's own batch ends one (a due letter is past the close, so the
    // endpoint would refuse it, and the write is made here); then the phase tries to start one and hold the other.
    const report = await sendDueCampaigns(bindings, {
      afterRead: async () => {
        await env.DB.prepare(
          `UPDATE email_campaigns SET status = 'failed', completed_at = datetime('now'), held_reason = ?1 WHERE id IN (?2, ?3)`,
        ).bind(STOPPED_WORDS, toStart.id, toHold.id).run()
      },
    })
    expect(report).toMatchObject({ started: [], held: [] })
    await flushWaitUntil()
    for (const to of emails) expect(mailTo(to)).toEqual([])
    expect(await auditOf('group_email_sent')).toEqual([])
    expect(await auditOf('group_email_held')).toEqual([])
    for (const { id } of [toStart, toHold]) expect((await campaignRow(id)).held_reason).toBe(STOPPED_WORDS)
  })
})
