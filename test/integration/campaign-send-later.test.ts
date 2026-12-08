// test/integration/campaign-send-later.test.ts
//
// A letter to chosen people sent later (Group email, migration 0090),
// through the real handlers, the five-minute worker's own run and the D1
// database every integration test builds from the migrations:
// - (a) POST /api/admin/campaigns with sendAt: one row of
//   email_campaign_schedules and one activity row, no send, no recipient row
//   and nothing sent; each time the rules refuse, refused in words with
//   nothing written; refused while sending later is switched off; refused to
//   anyone requireMailer refuses; and Sent's reading of a waiting letter,
//   past 6 hours too.
// - (b) PUT and DELETE /api/admin/campaigns/:id/schedule: the time changed,
//   the letter stopped, each with one activity row written only when the row
//   changed, both refused once the letter has closed for changes, and a stop
//   that races another write.
// - (c) the five-minute run: a due letter sent, its people resolved then, and
//   one not yet due left; one send only, when two runs race; held, with its
//   reason in words, nothing sent and its scheduler told, when the scheduler
//   lost their seat or role or their account, when the person who typed its
//   addresses did, when sending later was turned off, when it is more than
//   6 hours late, or when nobody is left; a start or a hold that lost to
//   a write made after the read; and a started letter stopped by Group
//   email's own stop, as any send is.
// MAIL_LATER_ON is read through a getter on the mocked switches module, set
// before every case; the module's other constants are as shipped. Nothing
// here reaches an outside service: the harness stands in for the mail
// service. Every name, address and word here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CAMPAIGN_HELD_WORDS, toSendAt } from '../../domain/mail/sendLater'
import { LATER_SWITCHED_OFF, onRequestGet as campaignsGet, onRequestPost as campaignsPost } from '../../functions/api/admin/campaigns'
import {
  CHANGE_LOST,
  CHANGE_NOT_SCHEDULED,
  CHANGE_SWITCHED_OFF,
  NOT_FOUND,
  STOP_LOST,
  STOP_NOT_SCHEDULED,
  closedWords,
  onRequestDelete as stopDelete,
  onRequestPut as changePut,
} from '../../functions/api/admin/campaigns/[id]/schedule'
import { onRequestPost as groupStop } from '../../functions/api/admin/campaigns/[id]/stop'
import { onRequestDelete as memberDelete } from '../../functions/api/admin/members/[id]'
import { CAMPAIGN_LATER_JOB, GONE_ACTOR, START_TRIES, sendDueCampaigns, stopCampaign } from '../../functions/utils/admin/campaignLater'
import {
  SAME_GROUP_EMAIL_SENDING_WORDS,
  SAME_GROUP_EMAIL_WORDS,
  STOPPED_WORDS,
  sweepPendingCampaigns,
} from '../../functions/utils/admin/campaigns'
import { SEAT_TYPED_REFUSED } from '../../functions/utils/admin/chosenPeople'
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
const HELD_SUBJECT = 'Your scheduled email was not sent'
/** The same email to each LCA admin and the president, for a hold about who may send. */
const MAILER_HELD_SUBJECT = 'A scheduled group email was not sent'

let seq = 0
const address = (name: string) => `${name}-${++seq}@example.org`

/** A time `minutes` from the next whole minute, in send_at's form. */
const inMinutes = (minutes: number) => toSendAt(Math.ceil(Date.now() / MINUTE) * MINUTE + minutes * MINUTE) as string

const scheduleRow = async (id: string) => (await env.DB.prepare('SELECT * FROM email_campaign_schedules WHERE id = ?').bind(id).first<Row>())!
const campaignRow = async (id: string) => (await env.DB.prepare('SELECT * FROM email_campaigns WHERE id = ?').bind(id).first<Row>())!
const allCampaigns = async () => (await env.DB.prepare('SELECT * FROM email_campaigns ORDER BY rowid').all<Row>()).results
const allSchedules = async () => (await env.DB.prepare('SELECT * FROM email_campaign_schedules ORDER BY rowid').all<Row>()).results
const rowsOf = async (campaignId: string) =>
  (await env.DB.prepare('SELECT email, member_id, status FROM email_campaign_recipients WHERE campaign_id = ? ORDER BY email').bind(campaignId).all<{ email: string; member_id: string | null; status: string }>()).results
const auditOf = async (action: string) =>
  (await env.DB.prepare('SELECT actor_id, target_label, detail FROM admin_audit_log WHERE action = ? ORDER BY rowid').bind(action).all<{ actor_id: string; target_label: string; detail: string }>()).results
const allAudit = async () => (await env.DB.prepare('SELECT action FROM admin_audit_log ORDER BY rowid').all<{ action: string }>()).results
const runs = async () => (await env.DB.prepare('SELECT job, outcome, sent_count, detail FROM automation_runs ORDER BY id').all<Row>()).results
const mailTo = (to: string) => emailOutbox.filter((e) => e.to === to)
const heldMail = () => emailOutbox.filter((e) => e.subject === HELD_SUBJECT || e.subject === MAILER_HELD_SUBJECT)
const sentList = async (as: string) => (await (await invoke(campaignsGet, { as })).json<{ campaigns: Row[] }>()).campaigns
const emailOf = async (id: string) => (await env.DB.prepare('SELECT email FROM members WHERE id = ?').bind(id).first<{ email: string }>())!.email

/** An LCA admin who sends, two picked members and one typed address. */
async function people() {
  const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: address('one') })
  const two = await seedMember({ fullName: 'Player Two', email: address('two') })
  const three = await seedMember({ fullName: 'Player Three', email: address('three') })
  return { admin, adminEmail: await emailOf(admin), picked: [two, three], emails: [await emailOf(two), await emailOf(three)], typed: address('typed') }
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

let letters = 0
/** A letter's words of its own, so two letters a case gives a time are never the same email twice (send now's rule). */
const ownLetter = () => `${LETTER}<p>Sample letter ${++letters}.</p>`

/** A letter given a time through POST, answered 201, with words of its own unless given. */
async function scheduled(as: string, picked: string[], typed: string[], sendAt = inMinutes(60), bodyHtml = ownLetter()) {
  const res = await invoke(campaignsPost, {
    as,
    method: 'POST',
    body: { subject: SUBJECT, bodyHtml, onlySelected: true, includeMemberIds: picked, extraEmails: typed, sendAt },
  })
  expect(res.status).toBe(201)
  const body = await res.json<{ scheduleId: string; totalRecipients: number; status: string; sendAt: string }>()
  return { id: body.scheduleId, sendAt, body, bodyHtml }
}

/** Moves a letter's time with SQL, as the clock would: `modifier` from now, such as '-1 minutes'. */
const moveTime = (id: string, modifier: string) =>
  env.DB.prepare(`UPDATE email_campaign_schedules SET send_at = strftime('%Y-%m-%d %H:%M:00', 'now', ?2) WHERE id = ?1`).bind(id, modifier).run()

/** A letter that did not go: its status, its reason and when it ended, no send for it, and nothing sent to its people. */
async function expectEnded(id: string, status: 'held' | 'stopped', reason: string, emails: string[]) {
  const row = await scheduleRow(id)
  expect(row).toMatchObject({ status, held_reason: reason, campaign_id: null })
  expect(row.ended_at).not.toBeNull()
  for (const to of emails) expect(mailTo(to).filter((e) => e.subject === SUBJECT), to).toEqual([])
}

/**
 * The run's emails telling of a hold, each address once: the scheduler's own, when given, and one to each of `mailers`,
 * each with the letter's subject and the reason in its words.
 */
function expectTold(scheduler: string | null, mailers: string[], reason: string) {
  const told = heldMail()
  expect(told.map((e) => e.to).sort()).toEqual([...(scheduler ? [scheduler] : []), ...mailers].sort())
  expect(told.filter((e) => e.subject === HELD_SUBJECT).map((e) => e.to)).toEqual(scheduler ? [scheduler] : [])
  for (const email of told) {
    expect(email.text ?? '').toContain(reason)
    expect(email.text ?? '').toContain(SUBJECT)
  }
}

/** A database whose batch() runs `before` first, so a write lands between a handler's read and its batch. */
function raceDb(before: () => Promise<unknown>): D1Database {
  return new Proxy(env.DB, {
    get(target, prop) {
      if (prop === 'batch') return async (statements: D1PreparedStatement[]) => { await before(); return target.batch(statements) }
      const value = Reflect.get(target, prop)
      return typeof value === 'function' ? value.bind(target) : value
    },
  })
}

beforeEach(async () => {
  resetHarness()
  flags.laterOn = true
  for (const table of ['email_campaign_recipients', 'email_campaigns', 'email_campaign_schedules', 'admin_audit_log', 'automation_runs']) {
    await env.DB.prepare(`DELETE FROM ${table}`).run()
  }
  await env.DB.prepare(`DELETE FROM board_seat_assignments`).run()
  // Earlier cases' admins are made plain members, so the people told of a hold are this case's own.
  await env.DB.prepare(`UPDATE members SET role = 'member' WHERE role = 'lca_admin'`).run()
})

describe('(a) POST /api/admin/campaigns with sendAt', () => {
  it('writes the letter\'s row and one activity row, no send and no recipient row, and sends nothing', async () => {
    const { admin, picked, emails, typed } = await people()
    // The typed address of a picked member is counted once, as Send counts it.
    const { id, sendAt, body, bodyHtml } = await scheduled(admin, picked, [typed, emails[0].toUpperCase()])
    expect(body).toEqual({ scheduleId: id, totalRecipients: 3, status: 'scheduled', sendAt })
    expect(id).toMatch(/^schedule-[0-9a-z]+-[0-9a-f]{8}$/)

    const row = await scheduleRow(id)
    expect(row).toMatchObject({
      subject: SUBJECT, body_html: bodyHtml, status: 'waiting', send_at: sendAt, scheduled_by: admin, created_by: admin,
      held_reason: null, ended_at: null, campaign_id: null, total_recipients: 3,
    })
    expect(JSON.parse(String(row.member_ids))).toEqual(picked)
    expect(JSON.parse(String(row.extra_emails))).toEqual([typed, emails[0]])
    expect(await allCampaigns()).toEqual([])

    await flushWaitUntil()
    await worker.scheduled(FIVE_MINUTES, bindings)
    for (const to of [...emails, typed]) expect(mailTo(to), to).toEqual([])
    expect((await scheduleRow(id)).status).toBe('waiting')
    expect(await allCampaigns()).toEqual([])

    const logged = await auditOf('group_email_scheduled')
    expect(logged).toHaveLength(1)
    expect(logged[0]).toMatchObject({ actor_id: admin, target_label: SUBJECT })
    expect(JSON.parse(logged[0].detail)).toMatchObject({ schedule_id: id, recipients: 3, sendAt })
    expect(await auditOf('group_email_sent')).toEqual([])

    // Sent lists it as scheduled, with its time and who gave it by name.
    expect(await sentList(admin)).toEqual([expect.objectContaining({
      kind: 'schedule', id, status: 'scheduled', send_at: sendAt, scheduled_by_name: 'Player One', held_reason: null, completed_at: null,
      total_recipients: 3, sent_count: 0, failed_count: 0,
    })])
  })

  it('a send made at once is as before, with no time and no letter row', async () => {
    const { admin, picked } = await people()
    const res = await invoke(campaignsPost, { as: admin, method: 'POST', body: { subject: SUBJECT, bodyHtml: LETTER, onlySelected: true, includeMemberIds: picked } })
    expect(res.status).toBe(201)
    expect(await res.json()).toMatchObject({ status: 'sending' })
    await flushWaitUntil()
    expect(await allCampaigns()).toHaveLength(1)
    expect(await allSchedules()).toEqual([])
    expect((await sentList(admin))[0]).toMatchObject({ kind: 'campaign', send_at: null, scheduled_by_name: null, held_reason: null })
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
    // A letter to nobody is refused as Send refuses one.
    const nobody = await invoke(campaignsPost, { as: admin, method: 'POST', body: { subject: SUBJECT, bodyHtml: LETTER, onlySelected: true, includeMemberIds: ['mem-nowhere'], sendAt: inMinutes(60) } })
    expect(nobody.status).toBe(400)
    expect(await allSchedules()).toEqual([])
    expect(await allCampaigns()).toEqual([])
    expect(await allAudit()).toEqual([])
  })

  it('refuses a time while sending later is switched off, and writes nothing', async () => {
    flags.laterOn = false
    const { admin, picked } = await people()
    const res = await invoke(campaignsPost, { as: admin, method: 'POST', body: { subject: SUBJECT, bodyHtml: LETTER, onlySelected: true, includeMemberIds: picked, sendAt: inMinutes(60) } })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: LATER_SWITCHED_OFF })
    expect(await allSchedules()).toEqual([])
    expect(await allAudit()).toEqual([])
  })

  it('role safety: signed out, a plain member, an observer and an admin without a second factor are refused, and nothing is written', async () => {
    // The Media manager seat is one of the newsletter's senders since decision 110 (requireListMailer), so it is not here.
    const { picked } = await people()
    const member = await seedMember({ fullName: 'Player Four' })
    const observer = await seedMember({ fullName: 'Player Five', role: 'lca_observer' })
    const admin = await seedMember({ fullName: 'Player Seven', role: 'lca_admin' })
    const body = { subject: SUBJECT, bodyHtml: LETTER, onlySelected: true, includeMemberIds: picked, sendAt: inMinutes(60) }
    expect((await invoke(campaignsPost, { method: 'POST', body })).status).toBe(401)
    expect((await invoke(campaignsGet, {})).status).toBe(401)
    for (const as of [member, observer]) {
      const res = await invoke(campaignsPost, { as, method: 'POST', body })
      expect(res.status, as).toBe(403)
      expect(typeof (await res.json<{ error: string }>()).error).toBe('string')
      expect((await invoke(campaignsGet, { as })).status, as).toBe(403)
    }
    expect((await invoke(campaignsPost, { as: admin, aal: 'aal1', method: 'POST', body })).status).toBe(403)
    expect(await allSchedules()).toEqual([])
    expect(await allAudit()).toEqual([])
  })

  it('reads as scheduled until 6 hours past its time, then as held with the too late words, worker or no worker', async () => {
    const { admin, picked } = await people()
    const { id } = await scheduled(admin, picked, [])
    await moveTime(id, '-359 minutes')
    expect((await sentList(admin))[0]).toMatchObject({ id, status: 'scheduled', held_reason: null })
    await moveTime(id, '-361 minutes')
    expect((await sentList(admin))[0]).toMatchObject({ id, status: 'held', held_reason: CAMPAIGN_HELD_WORDS.tooLate })
    expect((await scheduleRow(id)).status).toBe('waiting')
  })

  it('lists every waiting letter first, earliest time first, and a held letter by when it was held, past 50 newer sends', async () => {
    const { admin, picked } = await people()
    // A letter given a far time two days ago, one given a nearer time, and one held a moment ago that was written long ago.
    const far = await scheduled(admin, picked, [], inMinutes(30 * 24 * 60))
    const near = await scheduled(admin, picked, [], inMinutes(120))
    const held = await scheduled(admin, picked, [], inMinutes(90))
    await env.DB.prepare(`UPDATE email_campaign_schedules SET created_at = datetime('now', '-2 days')`).run()
    await env.DB.prepare(`UPDATE email_campaign_schedules SET status = 'held', held_reason = ?2, ended_at = datetime('now') WHERE id = ?1`)
      .bind(held.id, CAMPAIGN_HELD_WORDS.laterOff).run()
    // Fifty-five sends made since, each newer than the letters were written.
    for (let i = 0; i < 55; i++) {
      await env.DB.prepare(
        `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, sent_count, status, created_at, completed_at)
         VALUES (?1, 'Sample older send', '<p>Example words.</p>', '{}', 1, 1, 'completed', datetime('now', ?2), datetime('now', ?2))`,
      ).bind(`campaign-sample-${i}`, `-${i + 1} minutes`).run()
    }
    const list = await sentList(admin)
    expect(list.slice(0, 2).map((c) => [c.id, c.status])).toEqual([[near.id, 'scheduled'], [far.id, 'scheduled']])
    expect(list[2]).toMatchObject({ kind: 'schedule', id: held.id, status: 'held', held_reason: CAMPAIGN_HELD_WORDS.laterOff })
    expect(list).toHaveLength(2 + 50)
    expect(list.slice(3).every((c) => c.kind === 'campaign')).toBe(true)
  })

  it('refuses a letter that repeats one just sent or one still waiting, in send now\'s words and status, and allows a different one', async () => {
    const { admin, picked } = await people()
    const post = (bodyHtml: string, sendAt?: string) =>
      invoke(campaignsPost, { as: admin, method: 'POST', body: { subject: SUBJECT, bodyHtml, onlySelected: true, includeMemberIds: picked, ...(sendAt ? { sendAt } : {}) } })
    // The same email sent now a moment ago, and finished.
    const sentWords = ownLetter()
    expect((await post(sentWords)).status).toBe(201)
    await flushWaitUntil()
    expect((await allCampaigns())[0]).toMatchObject({ status: 'completed' })
    const again = await post(sentWords, inMinutes(60))
    expect(again.status).toBe(409)
    expect(await again.json()).toEqual({ error: SAME_GROUP_EMAIL_WORDS })

    // The same letter given a time twice: the one waiting counts as the earlier send, at any time.
    const waitingWords = ownLetter()
    expect((await post(waitingWords, inMinutes(60))).status).toBe(201)
    const twice = await post(waitingWords, inMinutes(90))
    expect(twice.status).toBe(409)
    expect(await twice.json()).toEqual({ error: SAME_GROUP_EMAIL_WORDS })

    // A different email goes through, and another person may give the same letter a time.
    expect((await post(ownLetter(), inMinutes(60))).status).toBe(201)
    const other = await seedMember({ fullName: 'Player Nine', role: 'lca_admin' })
    const theirs = await invoke(campaignsPost, { as: other, method: 'POST', body: { subject: SUBJECT, bodyHtml: waitingWords, onlySelected: true, includeMemberIds: picked, sendAt: inMinutes(60) } })
    expect(theirs.status).toBe(201)
    expect(await allSchedules()).toHaveLength(3)
    expect(await auditOf('group_email_scheduled')).toHaveLength(3)
  })

  it('a double press of Schedule makes one waiting letter and one activity row; the second press is refused', async () => {
    const { admin, picked } = await people()
    const body = { subject: SUBJECT, bodyHtml: ownLetter(), onlySelected: true, includeMemberIds: picked, sendAt: inMinutes(60) }
    const [first, second] = await Promise.all([
      invoke(campaignsPost, { as: admin, method: 'POST', body }),
      invoke(campaignsPost, { as: admin, method: 'POST', body }),
    ])
    expect([first.status, second.status].sort()).toEqual([201, 409])
    expect(await (first.status === 409 ? first : second).json()).toEqual({ error: SAME_GROUP_EMAIL_WORDS })
    expect(await allSchedules()).toHaveLength(1)
    expect(await auditOf('group_email_scheduled')).toHaveLength(1)
  })

  it('the President seat\'s holder may schedule one, as they may send one', async () => {
    const { picked } = await people()
    const president = await seedMember({ fullName: 'Player Eight', role: 'lca_observer' })
    await seedPresident(president)
    const { id } = await scheduled(president, picked, [])
    expect((await scheduleRow(id)).scheduled_by).toBe(president)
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
    expect(await res.json()).toMatchObject({ scheduleId: id, status: 'scheduled', changed: true, schedule: { sendAt: later, scheduledBy: 'Player Nine' } })
    // Who wrote it, and so typed its addresses, stays the first admin.
    expect(await scheduleRow(id)).toMatchObject({ send_at: later, scheduled_by: other, created_by: admin, status: 'waiting' })
    const logged = await auditOf('group_email_time_changed')
    expect(logged).toHaveLength(1)
    expect(logged[0]).toMatchObject({ actor_id: other, target_label: SUBJECT })
    expect(JSON.parse(logged[0].detail)).toMatchObject({ schedule_id: id, sendAt: later, from: sendAt })

    const again = await invoke(changePut, { as: other, method: 'PUT', params: { id }, body: { sendAt: later } })
    expect(again.status).toBe(200)
    expect(await again.json()).toMatchObject({ changed: false, schedule: { sendAt: later } })
    expect(await auditOf('group_email_time_changed')).toHaveLength(1)
  })

  it('refuses a new time once the letter would repeat the same email sent since, in send now\'s words, changing nothing', async () => {
    const { admin, picked } = await people()
    const { id, sendAt, bodyHtml } = await scheduled(admin, picked, [])
    // The writer sends the same email now, which is still going out.
    const now = await invoke(campaignsPost, { as: admin, method: 'POST', body: { subject: SUBJECT, bodyHtml, onlySelected: true, includeMemberIds: picked } })
    expect(now.status).toBe(201)
    await env.DB.prepare(`UPDATE email_campaigns SET status = 'sending', completed_at = NULL`).run()
    const res = await invoke(changePut, { as: admin, method: 'PUT', params: { id }, body: { sendAt: inMinutes(120) } })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: SAME_GROUP_EMAIL_SENDING_WORDS })
    expect((await scheduleRow(id)).send_at).toBe(sendAt)
    expect(await auditOf('group_email_time_changed')).toEqual([])
    // A different letter's time still changes.
    const other = await scheduled(admin, picked, [])
    expect((await invoke(changePut, { as: admin, method: 'PUT', params: { id: other.id }, body: { sendAt: inMinutes(120) } })).status).toBe(200)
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
    expect((await scheduleRow(id)).send_at).toBe(sendAt)
    expect(await auditOf('group_email_time_changed')).toEqual([])
  })

  it('"Stop it" stops the letter before its time, nothing sent, with one row; a second stop is refused and writes none', async () => {
    const { admin, picked, emails, typed } = await people()
    const { id } = await scheduled(admin, picked, [typed])
    const res = await invoke(stopDelete, { as: admin, method: 'DELETE', params: { id } })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ scheduleId: id, status: 'stopped', heldReason: STOPPED_WORDS, notSent: 3 })
    await expectEnded(id, 'stopped', STOPPED_WORDS, [...emails, typed])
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

    // A stopped letter leaves Sent, and is never sent.
    expect(await sentList(admin)).toEqual([])
    await moveTime(id, '-1 minutes')
    await worker.scheduled(FIVE_MINUTES, bindings)
    for (const to of [...emails, typed]) expect(mailTo(to), to).toEqual([])
    expect(await allCampaigns()).toEqual([])
  })

  it('a stop takes a time changed between its read and its write, and its row names the time it stopped', async () => {
    const { admin, adminEmail, picked, emails } = await people()
    const { id } = await scheduled(admin, picked, [])
    const moved = inMinutes(180)
    const result = await stopCampaign(env.DB, {
      id,
      actor: { id: admin, email: adminEmail },
      // Another person's change lands after the stop's read.
      afterRead: async () => {
        await env.DB.prepare('UPDATE email_campaign_schedules SET send_at = ?2 WHERE id = ?1').bind(id, moved).run()
      },
    })
    expect(result).toEqual({ stopped: { notSent: 2 } })
    await expectEnded(id, 'stopped', STOPPED_WORDS, emails)
    const logged = await auditOf('group_email_unscheduled')
    expect(logged).toHaveLength(1)
    expect(JSON.parse(logged[0].detail)).toEqual({ schedule_id: id, sendAt: moved })
  })

  it('a stop whose letter closed or was sent between its read and its write changes nothing and writes no row', async () => {
    const { admin, adminEmail, picked } = await people()
    const closing = await scheduled(admin, picked, [])
    const closed = await stopCampaign(env.DB, {
      id: closing.id,
      actor: { id: admin, email: adminEmail },
      afterRead: async () => { await moveTime(closing.id, '+5 minutes') },
    })
    expect(closed).toEqual({ closed: String((await scheduleRow(closing.id)).send_at) })
    const going = await scheduled(admin, picked, [])
    const gone = await stopCampaign(env.DB, {
      id: going.id,
      actor: { id: admin, email: adminEmail },
      afterRead: async () => { await env.DB.prepare(`UPDATE email_campaign_schedules SET status = 'sent' WHERE id = ?`).bind(going.id).run() },
    })
    expect(gone).toEqual({ notScheduled: true })
    expect(await auditOf('group_email_unscheduled')).toEqual([])
    expect((await scheduleRow(closing.id)).status).toBe('waiting')
  })

  it('a stop works while sending later is switched off, so a letter can always be stopped', async () => {
    const { admin, picked, emails } = await people()
    const { id } = await scheduled(admin, picked, [])
    flags.laterOn = false
    expect((await invoke(stopDelete, { as: admin, method: 'DELETE', params: { id } })).status).toBe(200)
    await expectEnded(id, 'stopped', STOPPED_WORDS, emails)
  })

  it('refuses a change and a stop once the letter has closed for changes, 10 minutes before its time, writing nothing', async () => {
    const { admin, picked } = await people()
    const { id } = await scheduled(admin, picked, [])
    await moveTime(id, '+5 minutes')
    const before = await scheduleRow(id)
    const sendAt = String(before.send_at)

    const stop = await invoke(stopDelete, { as: admin, method: 'DELETE', params: { id } })
    expect(stop.status).toBe(409)
    expect(await stop.json()).toEqual({ error: closedWords(sendAt, 'stop') })
    expect(closedWords(sendAt, 'stop')).toMatch(/^It is set for [A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2}, \d{4} at \d{1,2}:\d\d [AP]M and closed for changes at \d{1,2}:\d\d [AP]M, so it was not stopped\.$/)
    const change = await invoke(changePut, { as: admin, method: 'PUT', params: { id }, body: { sendAt: inMinutes(90) } })
    expect(change.status).toBe(409)
    expect(await change.json()).toEqual({ error: closedWords(sendAt, 'change') })

    expect(await scheduleRow(id)).toEqual(before)
    expect(await auditOf('group_email_unscheduled')).toEqual([])
    expect(await auditOf('group_email_time_changed')).toEqual([])
  })

  it('answers 404 for no such letter, and for a send made at once, which has no schedule', async () => {
    const { admin, picked } = await people()
    expect((await invoke(stopDelete, { as: admin, method: 'DELETE', params: { id: 'schedule-nowhere' } })).status).toBe(404)
    expect((await invoke(changePut, { as: admin, method: 'PUT', params: { id: 'schedule-nowhere' }, body: { sendAt: inMinutes(90) } })).status).toBe(404)
    await invoke(campaignsPost, { as: admin, method: 'POST', body: { subject: SUBJECT, bodyHtml: LETTER, onlySelected: true, includeMemberIds: picked } })
    await flushWaitUntil()
    const [now] = await allCampaigns()
    const res = await invoke(stopDelete, { as: admin, method: 'DELETE', params: { id: String(now.id) } })
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: NOT_FOUND })
  })

  it('a change that lost to another change made after its read answers CHANGE_LOST, writing no row', async () => {
    const { admin, picked } = await people()
    const { id } = await scheduled(admin, picked, [])
    const theirs = inMinutes(150)
    const db = raceDb(() => env.DB.prepare('UPDATE email_campaign_schedules SET send_at = ?2 WHERE id = ?1').bind(id, theirs).run())
    const res = await invoke(changePut, { as: admin, method: 'PUT', params: { id }, body: { sendAt: inMinutes(120) }, env: { DB: db } })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: CHANGE_LOST })
    expect((await scheduleRow(id)).send_at).toBe(theirs)
    expect(await auditOf('group_email_time_changed')).toEqual([])
  })

  it('a stop whose write changed nothing while the letter still waits and is open answers STOP_LOST, writing no row', async () => {
    const { admin, picked } = await people()
    const { id } = await scheduled(admin, picked, [])
    // One transaction cannot give this: the guard and the read see the same row. The database here reports the stop's
    // write and its row as changing nothing and runs only the batch's last read, so the answer's branch is reached.
    const db = new Proxy(env.DB, {
      get(target, prop) {
        if (prop === 'batch') {
          return async (statements: D1PreparedStatement[]) => {
            const [read] = await target.batch([statements[statements.length - 1]])
            return [...statements.slice(0, -1).map(() => ({ success: true, meta: { changes: 0 }, results: [] })), read]
          }
        }
        const value = Reflect.get(target, prop)
        return typeof value === 'function' ? value.bind(target) : value
      },
    })
    const res = await invoke(stopDelete, { as: admin, method: 'DELETE', params: { id }, env: { DB: db } })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: STOP_LOST })
    expect((await scheduleRow(id)).status).toBe('waiting')
    expect(await auditOf('group_email_unscheduled')).toEqual([])
  })

  it('role safety: signed out, a plain member and an observer are refused both methods, and nothing changes', async () => {
    // The Media manager seat's holder passes the guard since decision 110, and meets another person's letter as one that
    // is not there: case (d) below.
    const { admin, picked } = await people()
    const { id } = await scheduled(admin, picked, [])
    const member = await seedMember({ fullName: 'Player Four' })
    const observer = await seedMember({ fullName: 'Player Five', role: 'lca_observer' })
    const before = await scheduleRow(id)
    const audit = await allAudit()

    expect((await invoke(changePut, { method: 'PUT', params: { id }, body: { sendAt: inMinutes(90) } })).status).toBe(401)
    expect((await invoke(stopDelete, { method: 'DELETE', params: { id } })).status).toBe(401)
    for (const as of [member, observer]) {
      const put = await invoke(changePut, { as, method: 'PUT', params: { id }, body: { sendAt: inMinutes(90) } })
      expect(put.status, as).toBe(403)
      expect(typeof (await put.json<{ error: string }>()).error).toBe('string')
      const del = await invoke(stopDelete, { as, method: 'DELETE', params: { id } })
      expect(del.status, as).toBe(403)
      expect(typeof (await del.json<{ error: string }>()).error).toBe('string')
    }
    expect((await invoke(stopDelete, { as: admin, aal: 'aal1', method: 'DELETE', params: { id } })).status).toBe(403)
    expect(await scheduleRow(id)).toEqual(before)
    expect(await allAudit()).toEqual(audit)
  })
})

describe('(c) the five-minute run', () => {
  it('sends a due letter in the scheduler\'s name, lists it once as its send, and leaves one not yet due', async () => {
    const { admin, picked, emails, typed } = await people()
    const due = await scheduled(admin, [picked[0]], [typed])
    const notYet = await scheduled(admin, [picked[1]], [])
    await moveTime(due.id, '-1 minutes')

    await worker.scheduled(FIVE_MINUTES, bindings)
    await flushWaitUntil()

    for (const to of [emails[0], typed]) expect(mailTo(to).map((e) => e.subject), to).toEqual([SUBJECT])
    expect(mailTo(emails[1])).toEqual([])
    const row = await scheduleRow(due.id)
    expect(row).toMatchObject({ status: 'sent', held_reason: null })
    expect(row.ended_at).not.toBeNull()
    const campaignId = String(row.campaign_id)
    expect(campaignId).toMatch(/^campaign-[0-9a-z]+-[0-9a-f]{8}$/)
    expect(await campaignRow(campaignId)).toMatchObject({ subject: SUBJECT, body_html: due.bodyHtml, created_by: admin, status: 'completed', total_recipients: 2, sent_count: 2, failed_count: 0 })
    expect(JSON.parse(String((await campaignRow(campaignId)).filter_json))).toEqual({ excludedCount: 0, manuallyAddedCount: 1, onlySelected: true, typedInCount: 1 })
    expect((await rowsOf(campaignId)).map((r) => [r.email, r.member_id])).toEqual([[emails[0], picked[0]], [typed, null]].sort((a, b) => String(a[0]).localeCompare(String(b[0]))))
    expect(await scheduleRow(notYet.id)).toMatchObject({ status: 'waiting', campaign_id: null })

    const sent = await auditOf('group_email_sent')
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ actor_id: admin, target_label: SUBJECT })
    expect(JSON.parse(sent[0].detail)).toMatchObject({ campaign_id: campaignId, schedule_id: due.id, recipients: 2, by: 'schedule' })
    expect(await runs()).toEqual([expect.objectContaining({ job: CAMPAIGN_LATER_JOB, outcome: 'ok', detail: 'Started 1 scheduled group email to 2 people.' })])
    // Counts only: the run's record names no subject.
    expect(JSON.stringify(await runs())).not.toContain(SUBJECT)
    expect(heldMail()).toEqual([])

    // Sent lists the send once, with the time it was given, and the letter still waiting; not the letter that went.
    const list = await sentList(admin)
    expect(list.map((c) => [c.kind, c.id]).sort()).toEqual([['campaign', campaignId], ['schedule', notYet.id]].sort())
    expect(list.find((c) => c.kind === 'campaign')).toMatchObject({ status: 'completed', send_at: row.send_at, scheduled_by_name: 'Player One', held_reason: null })

    // The next run sends nothing again.
    await worker.scheduled(FIVE_MINUTES, bindings)
    expect(mailTo(emails[0])).toHaveLength(1)
    expect(await runs()).toHaveLength(1)
  })

  it('a started letter is a Group email send like any other: its writer, or the seat holder who wrote it, may stop it before the sweep sends it', async () => {
    const { picked, emails } = await people()
    const media = await mediaManager()
    const { id } = await scheduled(media, picked, [])
    await moveTime(id, '-1 minutes')
    // The phase makes the send; the sweep, the next phase of a run, has not taken it yet.
    const report = await sendDueCampaigns(bindings)
    const campaignId = report.started[0]?.campaignId as string
    expect(await campaignRow(campaignId)).toMatchObject({ status: 'sending', list_id: null, created_by: media })
    const stopped = await invoke(groupStop, { as: media, method: 'POST', params: { id: campaignId } })
    expect(stopped.status).toBe(200)
    expect(await stopped.json()).toMatchObject({ stopped: 2, sent: 0 })
    await sweepPendingCampaigns(bindings)
    await flushWaitUntil()
    for (const to of emails) expect(mailTo(to), to).toEqual([])
    expect((await campaignRow(campaignId)).status).not.toBe('sending')
  })

  it('two runs over one due letter make one send', async () => {
    const { admin, picked, emails } = await people()
    const { id } = await scheduled(admin, picked, [])
    await moveTime(id, '-1 minutes')
    // The second run reads and sends while the first holds its read, so the first's start finds the letter gone.
    let inner: Awaited<ReturnType<typeof sendDueCampaigns>> | null = null
    const outer = await sendDueCampaigns(bindings, { afterRead: async () => { inner = await sendDueCampaigns(bindings) } })
    // The phase sends nothing itself; the sweep, the next phase of a run, sends what it made.
    expect(emailOutbox.filter((e) => e.subject === SUBJECT)).toEqual([])
    await sweepPendingCampaigns(bindings)
    await flushWaitUntil()
    expect(inner).toMatchObject({ started: [{ campaignId: expect.any(String), recipients: 2 }], held: [] })
    expect(outer).toMatchObject({ started: [], held: [] })
    expect(await allCampaigns()).toHaveLength(1)
    for (const to of emails) expect(mailTo(to), to).toHaveLength(1)
    expect(await auditOf('group_email_sent')).toHaveLength(1)
  })

  it('sends to a member\'s address as it is when the letter goes, not as it was when it was given its time', async () => {
    const { admin, picked, emails, typed } = await people()
    const { id } = await scheduled(admin, picked, [typed])
    const fresh = address('fresh')
    await env.DB.prepare('UPDATE members SET email = ? WHERE id = ?').bind(fresh, picked[0]).run()
    // A member whose new address was typed in too gets it once, as Send skips a typed address already on the list.
    await env.DB.prepare('UPDATE members SET email = ? WHERE id = ?').bind(typed, picked[1]).run()
    await moveTime(id, '-1 minutes')
    await worker.scheduled(FIVE_MINUTES, bindings)
    await flushWaitUntil()
    expect(mailTo(fresh).map((e) => e.subject)).toEqual([SUBJECT])
    expect(mailTo(emails[0])).toEqual([])
    expect(mailTo(typed)).toHaveLength(1)
    expect((await rowsOf(String((await scheduleRow(id)).campaign_id))).map((r) => r.email).sort()).toEqual([fresh, typed].sort())
  })

  it('writes no run record when nothing is due', async () => {
    const { admin, picked } = await people()
    await scheduled(admin, picked, [])
    await worker.scheduled(FIVE_MINUTES, bindings)
    expect(await runs()).toEqual([])
  })

  it('holds a letter whose scheduler no longer holds the President seat, writes one row in their name, and tells them', async () => {
    const { admin, picked, emails, typed } = await people()
    const president = await seedMember({ fullName: 'Player Eight', role: 'lca_observer', email: address('president') })
    await seedPresident(president)
    const { id } = await scheduled(president, picked, [typed])
    await env.DB.prepare(`UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE member_id = ?`).bind(president).run()
    await moveTime(id, '-1 minutes')

    await worker.scheduled(FIVE_MINUTES, bindings)
    await flushWaitUntil()
    await expectEnded(id, 'held', CAMPAIGN_HELD_WORDS.schedulerMayNotSend, [...emails, typed])
    expect(await allCampaigns()).toEqual([])
    const held = await auditOf('group_email_held')
    expect(held).toHaveLength(1)
    expect(held[0].actor_id).toBe(president)
    expect(JSON.parse(held[0].detail)).toMatchObject({ schedule_id: id, cause: 'schedulerMayNotSend', reason: CAMPAIGN_HELD_WORDS.schedulerMayNotSend })
    expect(await auditOf('group_email_sent')).toEqual([])
    // The president who lost the seat, and each LCA admin now.
    expectTold(await emailOf(president), [await emailOf(admin)], CAMPAIGN_HELD_WORDS.schedulerMayNotSend)
    expect(await runs()).toEqual([expect.objectContaining({ job: CAMPAIGN_LATER_JOB, outcome: 'partial', sent_count: 2 })])

    expect(await sentList(admin)).toEqual([expect.objectContaining({ kind: 'schedule', id, status: 'held', held_reason: CAMPAIGN_HELD_WORDS.schedulerMayNotSend, scheduled_by_name: 'Player Eight' })])
    // A hold is final: the next run neither sends it nor tells anyone again.
    await worker.scheduled(FIVE_MINUTES, bindings)
    expect(heldMail()).toHaveLength(2)
  })

  it('holds a letter whose scheduler is no longer an LCA admin, and tells them, the other LCA admins and the president', async () => {
    const { admin, adminEmail, picked, emails } = await people()
    const other = await seedMember({ fullName: 'Player Nine', role: 'lca_admin', email: address('other') })
    const president = await seedMember({ fullName: 'Player Eight', role: 'lca_observer', email: address('president') })
    await seedPresident(president)
    const { id } = await scheduled(admin, picked, [])
    await env.DB.prepare(`UPDATE members SET role = 'member' WHERE id = ?`).bind(admin).run()
    await moveTime(id, '-1 minutes')
    await worker.scheduled(FIVE_MINUTES, bindings)
    await expectEnded(id, 'held', CAMPAIGN_HELD_WORDS.schedulerMayNotSend, emails)
    expectTold(adminEmail, [await emailOf(other), await emailOf(president)], CAMPAIGN_HELD_WORDS.schedulerMayNotSend)
  })

  it('holds a letter whose scheduler\'s account is gone, with a row in no one\'s name, and tells the LCA admins', async () => {
    const { admin, picked, emails } = await people()
    const other = await seedMember({ fullName: 'Player Nine', role: 'lca_admin', email: address('other') })
    const { id } = await scheduled(admin, picked, [])
    // The Admin member delete refuses a member in the activity log, which a scheduler always is; so the account goes as
    // that delete's batch would take it: its activity rows keep the name alone, then the row goes, and the schedule's
    // ON DELETE SET NULL empties scheduled_by and created_by.
    expect((await invoke(memberDelete, { as: other, method: 'DELETE', params: { id: admin } })).status).toBe(409)
    await env.DB.batch([
      env.DB.prepare('UPDATE admin_audit_log SET actor_label = (SELECT full_name FROM members WHERE id = ?1), actor_id = NULL, actor_email = NULL WHERE actor_id = ?1').bind(admin),
      env.DB.prepare('DELETE FROM members WHERE id = ?').bind(admin),
    ])
    expect(await env.DB.prepare('SELECT id FROM members WHERE id = ?').bind(admin).first()).toBeNull()
    expect(await scheduleRow(id)).toMatchObject({ scheduled_by: null, created_by: null })
    await moveTime(id, '-1 minutes')
    await worker.scheduled(FIVE_MINUTES, bindings)
    await expectEnded(id, 'held', CAMPAIGN_HELD_WORDS.schedulerGone, emails)
    const held = await env.DB.prepare(`SELECT actor_id, actor_email, actor_label, target_label, detail FROM admin_audit_log WHERE action = 'group_email_held'`).all<Row>()
    expect(held.results).toEqual([{ actor_id: null, actor_email: null, actor_label: GONE_ACTOR, target_label: SUBJECT, detail: expect.any(String) }])
    expect(JSON.parse(String(held.results[0].detail))).toMatchObject({ schedule_id: id, cause: 'schedulerGone' })
    // Nobody is left to tell as its scheduler; each LCA admin now is told.
    expectTold(null, [await emailOf(other)], CAMPAIGN_HELD_WORDS.schedulerGone)
  })

  it('holds a letter with typed addresses once the person who typed them may no longer send, though its scheduler may', async () => {
    const { admin, picked, emails, typed } = await people()
    const mover = await seedMember({ fullName: 'Player Nine', role: 'lca_admin', email: address('mover') })
    const { id } = await scheduled(admin, picked, [typed])
    // Another LCA admin gives it a new time and becomes its scheduler; the typed addresses stay the first admin's.
    expect((await invoke(changePut, { as: mover, method: 'PUT', params: { id }, body: { sendAt: inMinutes(120) } })).status).toBe(200)
    await env.DB.prepare(`UPDATE members SET role = 'member' WHERE id = ?`).bind(admin).run()
    await moveTime(id, '-1 minutes')
    await worker.scheduled(FIVE_MINUTES, bindings)
    await expectEnded(id, 'held', CAMPAIGN_HELD_WORDS.typerMayNotSend, [...emails, typed])
    const held = await auditOf('group_email_held')
    expect(held).toHaveLength(1)
    expect(held[0].actor_id).toBe(mover)
    // The scheduler is an LCA admin too, and is told once.
    expectTold(await emailOf(mover), [], CAMPAIGN_HELD_WORDS.typerMayNotSend)
  })

  it('holds a letter with typed addresses whose typer\'s account is gone, and sends one without typed addresses', async () => {
    const { admin, adminEmail, picked, emails, typed } = await people()
    const mover = await seedMember({ fullName: 'Player Nine', role: 'lca_admin', email: address('mover') })
    const withTyped = await scheduled(admin, [picked[0]], [typed])
    const withoutTyped = await scheduled(admin, [picked[1]], [])
    for (const { id } of [withTyped, withoutTyped]) {
      expect((await invoke(changePut, { as: mover, method: 'PUT', params: { id }, body: { sendAt: inMinutes(120) } })).status).toBe(200)
      // What the member delete's ON DELETE SET NULL leaves of the writer.
      await env.DB.prepare('UPDATE email_campaign_schedules SET created_by = NULL WHERE id = ?').bind(id).run()
      await moveTime(id, '-1 minutes')
    }
    await worker.scheduled(FIVE_MINUTES, bindings)
    await flushWaitUntil()
    await expectEnded(withTyped.id, 'held', CAMPAIGN_HELD_WORDS.typerGone, [emails[0], typed])
    // Its scheduler, an LCA admin, is told once, though both its scheduler and one of the people who may send; the other
    // LCA admin is told as one of them.
    expectTold(await emailOf(mover), [adminEmail], CAMPAIGN_HELD_WORDS.typerGone)
    expect((await scheduleRow(withoutTyped.id)).status).toBe('sent')
    expect(mailTo(emails[1]).map((e) => e.subject)).toEqual([SUBJECT])
  })

  it('holds a due letter once sending later is switched off', async () => {
    const { admin, adminEmail, picked, emails } = await people()
    const { id } = await scheduled(admin, picked, [])
    flags.laterOn = false
    await moveTime(id, '-1 minutes')
    await worker.scheduled(FIVE_MINUTES, bindings)
    await expectEnded(id, 'held', CAMPAIGN_HELD_WORDS.laterOff, emails)
    // A hold not about who may send is told to its scheduler alone.
    await seedMember({ fullName: 'Player Nine', role: 'lca_admin', email: address('other') })
    expectTold(adminEmail, [], CAMPAIGN_HELD_WORDS.laterOff)
  })

  it('holds a letter more than 6 hours past its time', async () => {
    const { admin, picked, emails } = await people()
    const { id } = await scheduled(admin, picked, [])
    await moveTime(id, '-361 minutes')
    const report = await sendDueCampaigns(bindings)
    expect(report).toMatchObject({ outcome: 'partial', started: [], held: [{ id, cause: 'tooLate' }], sentCount: 1, failedCount: 0 })
    await expectEnded(id, 'held', CAMPAIGN_HELD_WORDS.tooLate, emails)
  })

  it('goes on past a letter whose start throws, counts it, and holds it at the third run in a row', async () => {
    const { admin, adminEmail, picked, emails } = await people()
    const bad = await scheduled(admin, [picked[0]], [])
    const good = await scheduled(admin, [picked[1]], [])
    await moveTime(bad.id, '-2 minutes')
    await moveTime(good.id, '-1 minutes')
    // The first batch each run makes is the bad letter's start, the earliest due; it throws.
    const failing = () => {
      let batches = 0
      return new Proxy(env.DB, {
        get(target, prop) {
          if (prop === 'batch') {
            return async (statements: D1PreparedStatement[]) => {
              if (++batches === 1) throw new Error('Sample failure')
              return target.batch(statements)
            }
          }
          const value = Reflect.get(target, prop)
          return typeof value === 'function' ? value.bind(target) : value
        },
      })
    }
    const first = await sendDueCampaigns({ ...bindings, DB: failing() })
    expect(first).toMatchObject({ outcome: 'partial', failed: [bad.id], started: [{ recipients: 1 }] })
    expect(first.detail).toContain('1 could not be handled and will be tried again.')
    expect(await scheduleRow(good.id)).toMatchObject({ status: 'sent' })
    for (let run = 2; run <= START_TRIES; run++) await sendDueCampaigns({ ...bindings, DB: failing() })
    expect(await scheduleRow(bad.id)).toMatchObject({ status: 'waiting', start_tries: START_TRIES })

    const fourth = await sendDueCampaigns(bindings)
    expect(fourth).toMatchObject({ held: [{ id: bad.id, cause: 'notStarted' }], failed: [] })
    await expectEnded(bad.id, 'held', CAMPAIGN_HELD_WORDS.notStarted, [emails[0]])
    expectTold(adminEmail, [], CAMPAIGN_HELD_WORDS.notStarted)
  })

  it('a hold whose telling throws stays final: reported held, not failed or tried again, its people counted as not told', async () => {
    const { admin, adminEmail, picked, emails } = await people()
    await seedMember({ fullName: 'Player Nine', role: 'lca_admin', email: address('other') })
    const { id } = await scheduled(admin, picked, [])
    await env.DB.prepare(`UPDATE members SET role = 'member' WHERE id = ?`).bind(admin).run()
    await moveTime(id, '-1 minutes')
    // The read of who else to tell, which comes after the hold took, throws.
    const failingTell = new Proxy(env.DB, {
      get(target, prop) {
        if (prop === 'prepare') {
          return (sql: string) => {
            if (sql.includes('ORDER BY lower(m.email), m.id')) throw new Error('Sample failure')
            return target.prepare(sql)
          }
        }
        const value = Reflect.get(target, prop)
        return typeof value === 'function' ? value.bind(target) : value
      },
    })
    const report = await sendDueCampaigns({ ...bindings, DB: failingTell })
    expect(report).toMatchObject({ outcome: 'partial', held: [{ id, cause: 'schedulerMayNotSend' }], failed: [], sentCount: 0, failedCount: 1 })
    expect(report.detail).toBe('1 held, not sent.')
    await expectEnded(id, 'held', CAMPAIGN_HELD_WORDS.schedulerMayNotSend, emails)
    expect(mailTo(adminEmail)).toEqual([])
    expect(await scheduleRow(id)).toMatchObject({ start_tries: 0 })
    // Final: the next run neither tries it again nor tells anyone.
    await sendDueCampaigns(bindings)
    expect(heldMail()).toEqual([])
  })

  it('holds a letter none of whose people is left', async () => {
    const { admin, picked, emails } = await people()
    const { id } = await scheduled(admin, picked, [])
    for (const member of picked) await env.DB.prepare('DELETE FROM members WHERE id = ?').bind(member).run()
    await moveTime(id, '-1 minutes')
    await worker.scheduled(FIVE_MINUTES, bindings)
    await expectEnded(id, 'held', CAMPAIGN_HELD_WORDS.nobody, emails)
    expect(await allCampaigns()).toEqual([])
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
    // The rows are read; then each is stopped (a due letter is past the close, so the endpoint would refuse it, and the
    // write is made here); then the phase tries to start one and hold the other.
    const report = await sendDueCampaigns(bindings, {
      afterRead: async () => {
        await env.DB.prepare(
          `UPDATE email_campaign_schedules SET status = 'stopped', held_reason = ?1, ended_at = datetime('now') WHERE id IN (?2, ?3)`,
        ).bind(STOPPED_WORDS, toStart.id, toHold.id).run()
      },
    })
    expect(report).toMatchObject({ started: [], held: [] })
    await flushWaitUntil()
    for (const to of emails) expect(mailTo(to)).toEqual([])
    expect(await allCampaigns()).toEqual([])
    expect(await auditOf('group_email_sent')).toEqual([])
    expect(await auditOf('group_email_held')).toEqual([])
    expect(heldMail()).toEqual([])
    for (const { id } of [toStart, toHold]) expect((await scheduleRow(id)).status).toBe('stopped')
  })
})

describe('(d) the Media manager seat (decision 110)', () => {
  it('schedules its own letter to members picked by name, changes its time and stops it; typed addresses stay refused', async () => {
    const { picked, emails } = await people()
    const media = await mediaManager()
    const typedRes = await invoke(campaignsPost, {
      as: media, method: 'POST', body: { subject: SUBJECT, bodyHtml: LETTER, onlySelected: true, includeMemberIds: picked, extraEmails: [address('typed')], sendAt: inMinutes(60) },
    })
    expect(typedRes.status).toBe(403)
    expect(await typedRes.json()).toEqual({ error: SEAT_TYPED_REFUSED })
    expect(await allSchedules()).toEqual([])

    const { id } = await scheduled(media, picked, [])
    expect(await scheduleRow(id)).toMatchObject({ created_by: media, scheduled_by: media, status: 'waiting' })
    const moved = await invoke(changePut, { as: media, method: 'PUT', params: { id }, body: { sendAt: inMinutes(120) } })
    expect(moved.status).toBe(200)
    expect(await moved.json()).toMatchObject({ changed: true, schedule: { scheduledBy: 'Player Six' } })
    const stopped = await invoke(stopDelete, { as: media, method: 'DELETE', params: { id } })
    expect(stopped.status).toBe(200)
    await expectEnded(id, 'stopped', STOPPED_WORDS, emails)
    expect((await auditOf('group_email_unscheduled'))[0].actor_id).toBe(media)
  })

  it('meets another person\'s letter as one that is not there, changing nothing', async () => {
    const { admin, picked } = await people()
    const media = await mediaManager()
    const { id } = await scheduled(admin, picked, [])
    const before = await scheduleRow(id)
    const audit = await allAudit()
    for (const res of [
      await invoke(changePut, { as: media, method: 'PUT', params: { id }, body: { sendAt: inMinutes(120) } }),
      await invoke(stopDelete, { as: media, method: 'DELETE', params: { id } }),
      await invoke(stopDelete, { as: media, method: 'DELETE', params: { id: 'schedule-nowhere' } }),
    ]) {
      expect(res.status).toBe(404)
      expect(await res.json()).toEqual({ error: NOT_FOUND })
    }
    expect(await scheduleRow(id)).toEqual(before)
    expect(await allAudit()).toEqual(audit)
  })

  it('sees in Sent its own letters waiting or held, and never another person\'s', async () => {
    const { admin, picked } = await people()
    const media = await mediaManager()
    const othersWaiting = await scheduled(admin, picked, [])
    const othersHeld = await scheduled(admin, picked, [])
    const own = await scheduled(media, picked, [])
    const ownHeld = await scheduled(media, picked, [])
    await env.DB.prepare(`UPDATE email_campaign_schedules SET status = 'held', held_reason = ?2, ended_at = datetime('now') WHERE id IN (?1, ?3)`)
      .bind(othersHeld.id, CAMPAIGN_HELD_WORDS.laterOff, ownHeld.id).run()
    expect((await sentList(media)).map((c) => c.id).sort()).toEqual([own.id, ownHeld.id].sort())
    expect((await sentList(admin)).map((c) => c.id).sort()).toEqual([othersWaiting.id, othersHeld.id, own.id, ownHeld.id].sort())
  })

  it('the worker sends a seat holder\'s letter, which then shows in their Sent as their send, and holds one whose holder lost the seat', async () => {
    const { adminEmail, picked, emails } = await people()
    const media = await mediaManager()
    const sent = await scheduled(media, [picked[0]], [])
    await moveTime(sent.id, '-1 minutes')
    await worker.scheduled(FIVE_MINUTES, bindings)
    await flushWaitUntil()
    expect(mailTo(emails[0]).map((e) => e.subject)).toEqual([SUBJECT])
    const campaignId = String((await scheduleRow(sent.id)).campaign_id)
    expect(await campaignRow(campaignId)).toMatchObject({ created_by: media, status: 'completed' })
    expect((await sentList(media)).map((c) => [c.kind, c.id])).toEqual([['campaign', campaignId]])

    const lost = await scheduled(media, [picked[1]], [])
    await env.DB.prepare(`UPDATE board_seat_assignments SET ended_at = datetime('now') WHERE member_id = ?`).bind(media).run()
    await moveTime(lost.id, '-1 minutes')
    await worker.scheduled(FIVE_MINUTES, bindings)
    await expectEnded(lost.id, 'held', CAMPAIGN_HELD_WORDS.schedulerMayNotSend, [emails[1]])
    expectTold(await emailOf(media), [adminEmail], CAMPAIGN_HELD_WORDS.schedulerMayNotSend)
  })
})
