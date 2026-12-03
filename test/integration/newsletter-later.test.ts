// test/integration/newsletter-later.test.ts
//
// Sending the newsletter later, the server side (ws16-sending-next.md, Part
// 1), through the real handlers, the real guard (requireListMailer) and the
// real batches, on the D1 database every integration test builds from the
// migrations. MAIL_LATER_ON and the mail module's other constants are read
// through getters on the mocked functions/utils/mail/switches, set before
// every case. Nothing here reaches an outside service: the harness answers
// the sign-in service and stands in for the mail service. The worker's phase
// is not here; its mark is createLetterCampaign with `due`, called as the
// phase will call it.
//
// - (a) who may: the Send's own people, and everyone else refused by the
//   guard, with nothing written.
// - (b) switched off: 404 before anything is read; the read and a save as
//   before.
// - (c) the time: both clock Sundays of 2027, a past time, a day that does
//   not exist, and send_at's form.
// - (d) one letter, sent once: a stale version; a time refused while a
//   newsletter is sending; the version moving at each write; who scheduled
//   it; "Do not send it"; the activity rows.
// - (e) a Start never shelves a scheduled letter (rule 5).
// - (f) closed for changes 10 minutes before (rule 8).
// - (g) the mark (rules 2, 3, 4 and 24): two marks, a Send racing a mark, a
//   mark before its time.
// - (h) who gets it (rules 21 and 22, and K's decision 91: the media
//   manager moves, sends and stops a letter holding typed addresses, which
//   still only an LCA admin or the president adds), and "Send now".
// - (i) the read's two facts for the Send's warnings (rule 16).
// - (j) Group email's plain newsletter while a letter is scheduled (rule 7).
// Every name, address and word here is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NEWSLETTER_LIST_ID } from '../../domain/mail/lists'
import { wordsHash } from '../../domain/mail/sendLater'
import { onRequestPost as newsletterPost } from '../../functions/api/admin/mail/newsletter'
import { onRequestGet as issueGet, onRequestPut as issuePut } from '../../functions/api/admin/mail/newsletter/issue'
import {
  SCHEDULE_CHANGED,
  onRequestDelete as scheduleDelete,
  onRequestOptions as scheduleOptions,
  onRequestPost as schedulePost,
} from '../../functions/api/admin/mail/newsletter/issue/schedule'
import { onRequestPost as sendPost } from '../../functions/api/admin/mail/newsletter/issue/send'
import { onRequestPost as startPost } from '../../functions/api/admin/mail/newsletter/issue/start'
import type { Env } from '../../functions/types'
import { MEDIA_MANAGER_SEAT } from '../../functions/utils/admin/mediaManager'
import { LIST_MAILERS_ONLY } from '../../functions/utils/auth'
import { SENDING_WHILE_STARTING, starterLetter } from '../../functions/utils/mail/issues'
import { linkKeyCheck } from '../../functions/utils/mail/links'
import { createLetterCampaign, type DueMark, type SendChoice } from '../../functions/utils/mail/lists'
import { CHOICE_IS_THE_SCHEDULE_S, EXTRAS_ADDER_MAY_NOT, NOT_SCHEDULED, SENDING_WHILE_SCHEDULING } from '../../functions/utils/mail/schedule'
import { seedAdmin, seedMember, seedPresident, seedSeat } from './factories'
import { emailOutbox, invoke, resetHarness, type InvokeOptions } from './harness'
import { countingDb } from './mailRuns'

const flags = vi.hoisted(() => ({ pageOn: true, sendOn: true, listsOn: true, laterOn: true, sender: 'ses', plan: 'paid', complaintStops: true }))
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_PAGE_ON() {
      return flags.pageOn
    },
    get MAIL_PAGE_SEND_ON() {
      return flags.sendOn
    },
    get MAIL_LISTS_ON() {
      return flags.listsOn
    },
    get MAIL_LATER_ON() {
      return flags.laterOn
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

type Row = Record<string, unknown>

const MONTH = 'January 2027'
const LETTER = '<h2>Sample heading one</h2><p>Example words for a sample letter.</p>'
const NOT_FOUND = { error: 'Not found' }
/** Next year, so its days are always to come; the letter's day is its first Monday of January, a time under standard time. */
const YEAR = new Date().getUTCFullYear() + 1
const MONDAY = [1, 2, 3, 4, 5, 6, 7].find((d) => new Date(Date.UTC(YEAR, 0, d)).getUTCDay() === 1)!
const DAY = `${YEAR}-01-0${MONDAY}`
const DAY_WORDS = `Monday, January ${MONDAY}, ${YEAR} at 9:00 AM`
/** 9:00 AM Central on DAY, in UTC, as send_at holds it. */
const DAY_SEND_AT = `${DAY} 15:00:00`
const LATER_DAY = `${YEAR}-02-01`

let seq = 0
const address = (name: string) => `${name}-${++seq}@later.test.lca`
const key = () => (env as unknown as Env).MAIL_LINK_SECRET as string

/** A letter saved through the page's own save. */
async function saved(as: string, bodyHtml = LETTER): Promise<{ id: string; version: number }> {
  const body = { id: null, version: 0, monthLabel: MONTH, subject: 'Sample subject one', preheader: '', bodyHtml }
  const res = await invoke(issuePut, { method: 'PUT', as, body })
  expect(res.status, JSON.stringify(await res.json())).toBe(200)
  const answer = await res.json<{ id: string; version: number }>()
  return { id: answer.id, version: answer.version }
}

const schedule = (as: string | undefined, body: unknown, opts: InvokeOptions = {}) => invoke(schedulePost, { method: 'POST', ...(as ? { as } : {}), body, ...opts })
const unschedule = (as: string | undefined, body: unknown, opts: InvokeOptions = {}) => invoke(scheduleDelete, { method: 'DELETE', ...(as ? { as } : {}), body, ...opts })
const named = (letter: { id: string; version: number }) => ({ issueId: letter.id, version: letter.version })
const at = (letter: { id: string; version: number }, day = DAY, time = '09:00', more: Record<string, unknown> = {}) => ({ ...named(letter), day, time, ...more })

const rowOf = async (id: string) => (await env.DB.prepare('SELECT * FROM newsletter_issues WHERE id = ?').bind(id).first<Row>())!
const campaigns = async () => (await env.DB.prepare('SELECT * FROM email_campaigns ORDER BY rowid').all<Row>()).results
const auditOf = async (action: string) =>
  (await env.DB.prepare('SELECT actor_id, target_label, detail FROM admin_audit_log WHERE action = ? ORDER BY rowid').bind(action).all<{ actor_id: string; target_label: string; detail: string }>()).results

/** Every table a refused write must leave as it was. */
async function tables() {
  const all = async (sql: string) => JSON.stringify((await env.DB.prepare(sql).all<Row>()).results)
  return {
    letters: await all('SELECT * FROM newsletter_issues ORDER BY rowid'),
    campaigns: await all('SELECT * FROM email_campaigns ORDER BY rowid'),
    audit: await all('SELECT * FROM admin_audit_log ORDER BY rowid'),
    sent: emailOutbox.length,
  }
}

/** A letter's time put where a test needs it, in send_at's own form, `minutes` from now (negative for past). */
async function timeIn(id: string, minutes: number): Promise<string> {
  await env.DB.prepare(`UPDATE newsletter_issues SET send_at = strftime('%Y-%m-%d %H:%M:00', 'now', ?2) WHERE id = ?1`).bind(id, `${minutes} minutes`).run()
  return String((await rowOf(id)).send_at)
}

/** The worker's mark, as its phase will make it: the letter at the version and time it read, in the scheduler's name. */
async function dueMark(id: string, version: number, sendAt: string, scheduler: string, choice?: SendChoice) {
  const email = (await env.DB.prepare('SELECT email FROM members WHERE id = ?').bind(scheduler).first<{ email: string }>())!.email
  const due: DueMark = { sendAt, actor: { id: scheduler, email }, detail: { by: 'schedule', month: MONTH } }
  return createLetterCampaign(env.DB, { listId: NEWSLETTER_LIST_ID, issueId: id, version, createdBy: scheduler, linkCheck: await linkKeyCheck(key()), due, ...(choice ? { choice } : {}) })
}

beforeEach(async () => {
  resetHarness()
  Object.assign(flags, { pageOn: true, sendOn: true, listsOn: true, laterOn: true, sender: 'ses', plan: 'paid', complaintStops: true })
  for (const table of ['newsletter_issues', 'email_campaign_recipients', 'email_campaigns', 'mail_list_choices', 'mail_contacts', 'mail_do_not_send', 'admin_audit_log']) {
    await env.DB.prepare(`DELETE FROM ${table}`).run()
  }
  await env.DB.prepare(`DELETE FROM board_members WHERE id LIKE 'seat-%'`).run()
  await seedMember({ fullName: 'Player Nine', email: address('reader') })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('(a) who may give a time', () => {
  it('lets in the Send\'s own people and refuses everyone else as the guard does, writing nothing', async () => {
    const writer = await seedAdmin()
    const president = await seedMember({ fullName: 'Player Two', role: 'lca_observer', email: address('president') })
    await seedPresident(president)
    const seated = await seedMember({ fullName: 'Player Three', role: 'lca_observer', email: address('seated') })
    await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [seated])
    const refused: Array<[string, string | undefined, number, unknown]> = [
      ['nobody signed in', undefined, 401, { error: 'Unauthorized' }],
      ['a plain member', await seedMember({ email: address('member') }), 403, { error: LIST_MAILERS_ONLY }],
      ['an LCA Observer without a seat', await seedMember({ role: 'lca_observer', email: address('observer') }), 403, { error: LIST_MAILERS_ONLY }],
      ['a club rep', await seedMember({ role: 'club_rep', email: address('rep') }), 403, { error: LIST_MAILERS_ONLY }],
    ]
    for (const [who, as, status, body] of refused) {
      const letter = await saved(writer)
      const before = await tables()
      for (const res of [await schedule(as, at(letter)), await unschedule(as, named(letter))]) {
        expect(res.status, who).toBe(status)
        expect(await res.json(), who).toEqual(body)
      }
      expect(await tables(), who).toEqual(before)
      await env.DB.prepare('DELETE FROM newsletter_issues').run()
    }
    for (const [who, as] of [['an LCA admin', writer], ['the president', president], ['the media manager', seated]] as const) {
      const letter = await saved(writer)
      const set = await schedule(as, at(letter))
      expect(set.status, who).toBe(200)
      expect((await rowOf(letter.id)).scheduled_by, who).toBe(as)
      const stop = await unschedule(as, named({ id: letter.id, version: letter.version + 1 }))
      expect(stop.status, who).toBe(200)
      await env.DB.prepare('DELETE FROM newsletter_issues').run()
    }
    expect(emailOutbox).toEqual([])
  })
})

describe('(b) switched off', () => {
  for (const off of ['laterOn', 'sendOn', 'pageOn'] as const) {
    it(`answers 404 to everyone with ${off} unset, before the session, the body or the database is read`, async () => {
      const admin = await seedAdmin()
      const letter = await saved(admin)
      flags[off] = false
      const before = await tables()
      const counting = countingDb()
      for (const as of [admin, undefined]) {
        for (const body of [at(letter), 'not json {']) {
          for (const res of [await schedule(as, body, { env: { DB: counting.db } }), await unschedule(as, body, { env: { DB: counting.db } })]) {
            expect(res.status).toBe(404)
            expect(await res.json()).toEqual(NOT_FOUND)
          }
        }
      }
      expect(counting.ran).toEqual([])
      expect(await tables()).toEqual(before)
      expect((await invoke(scheduleOptions, { method: 'OPTIONS' })).status).toBe(204)
    })
  }

  it('with MAIL_LATER_ON unset, the read has no later and a save near a time is today\'s', async () => {
    const admin = await seedAdmin()
    const letter = await saved(admin)
    await timeIn(letter.id, 9)
    flags.laterOn = false
    const read = await (await invoke(issueGet, { as: admin })).json<Row>()
    expect(Object.keys(read).sort()).toEqual(['issue', 'lastSavedAt', 'lastSavedBy', 'state'])
    const res = await invoke(issuePut, { method: 'PUT', as: admin, body: { id: letter.id, version: letter.version, monthLabel: MONTH, subject: 'Sample subject two', preheader: '', bodyHtml: LETTER } })
    expect(res.status).toBe(200)
  })
})

describe('(c) the time', () => {
  it('refuses 2:30 AM on Sunday, March 14, 2027, when the clocks go forward, and takes 1:30 AM on Sunday, November 7, 2027 as the first', async () => {
    // The two nights are fixed days, so the clock is held on a day before both: a time that has passed is refused first.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-03T18:00:00Z'))
    const admin = await seedAdmin()
    const letter = await saved(admin)
    const before = await tables()
    const skipped = await schedule(admin, at(letter, '2027-03-14', '02:30'))
    expect(skipped.status).toBe(400)
    expect(await skipped.json()).toEqual({ error: 'There is no 2:30 AM on Sunday, March 14, 2027: the clocks go forward an hour that night. Pick another time.' })
    expect(await tables()).toEqual(before)
    const twice = await schedule(admin, at(letter, '2027-11-07', '01:30'))
    expect(twice.status).toBe(200)
    // 1:30 AM Central daylight time is 6:30 AM in UTC; the second 1:30 AM, under standard time, would be 7:30 AM.
    expect(await twice.json()).toMatchObject({ version: letter.version + 1, schedule: { sendAt: '2027-11-07 06:30:00' } })
    expect((await rowOf(letter.id)).send_at).toBe('2027-11-07 06:30:00')
  })

  it('refuses a time that has passed, a day that does not exist and a form it cannot read, in words, writing nothing', async () => {
    const admin = await seedAdmin()
    const letter = await saved(admin)
    const before = await tables()
    for (const [day, time, words] of [
      ['2026-01-05', '09:00', 'Monday, January 5, 2026 at 9:00 AM has already passed. Pick a later time.'],
      [`${YEAR}-02-30`, '09:00', `There is no February 30, ${YEAR}. Pick another day.`],
      [DAY, '9am', 'The day or the time could not be read. Pick a day and a time.'],
    ] as const) {
      const res = await schedule(admin, at(letter, day, time))
      expect(res.status, day).toBe(400)
      expect(await res.json(), day).toEqual({ error: words })
    }
    expect(await tables()).toEqual(before)
  })
})

describe('(d) one letter, sent once', () => {
  it('moves the version at each write, makes whoever gives or changes the time the person who scheduled it, and logs each in words', async () => {
    const one = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: address('one') })
    const two = await seedMember({ fullName: 'Player Two', role: 'lca_admin', email: address('two') })
    const letter = await saved(one)
    const first = await schedule(one, at(letter))
    expect(first.status).toBe(200)
    expect(await first.json()).toMatchObject({ version: letter.version + 1, schedule: { sendAt: DAY_SEND_AT, scheduledBy: 'Player One' } })
    let row = await rowOf(letter.id)
    expect(row).toMatchObject({ version: letter.version + 1, scheduled_by: one, link_check: await linkKeyCheck(key()), held_reason: null })
    expect(JSON.parse(String(row.send_choice))).toEqual({ alsoEnded: false, extras: [], extrasBy: null })

    const changed = await schedule(two, at({ id: letter.id, version: letter.version + 1 }, LATER_DAY, '18:15'))
    expect(changed.status).toBe(200)
    row = await rowOf(letter.id)
    expect(row).toMatchObject({ version: letter.version + 2, scheduled_by: two, send_at: `${YEAR}-02-02 00:15:00` })

    const stop = await unschedule(one, named({ id: letter.id, version: letter.version + 2 }))
    expect(stop.status).toBe(200)
    expect(await stop.json()).toEqual({ version: letter.version + 3, schedule: null })
    row = await rowOf(letter.id)
    expect(row).toMatchObject({ send_at: null, scheduled_by: null, scheduled_at: null, link_check: null, campaign_id: null, set_aside_at: null })
    // "Do not send it" keeps who it goes to (rule 21).
    expect(row.send_choice).not.toBeNull()
    const again = await unschedule(one, named({ id: letter.id, version: letter.version + 3 }))
    expect(again.status).toBe(409)
    expect(await again.json()).toEqual({ error: NOT_SCHEDULED })

    const scheduled = await auditOf('newsletter_scheduled')
    expect(scheduled).toHaveLength(1)
    expect(scheduled[0]).toMatchObject({ actor_id: one, target_label: 'Sample subject one' })
    expect(JSON.parse(scheduled[0].detail)).toMatchObject({ month: MONTH, day: DAY, time: '09:00', sendAt: DAY_SEND_AT, extraCount: 0 })
    const moved = await auditOf('newsletter_time_changed')
    expect(moved).toHaveLength(1)
    expect(JSON.parse(moved[0].detail)).toMatchObject({ month: MONTH, day: LATER_DAY, time: '18:15', from: DAY_SEND_AT })
    expect(moved[0].actor_id).toBe(two)
    const stopped = await auditOf('newsletter_unscheduled')
    expect(stopped).toHaveLength(1)
    // The Central day and time, as the set and change rows carry them: 6:15 PM on February 1 is 00:15 on February 2 in UTC.
    expect(JSON.parse(stopped[0].detail)).toEqual({ month: MONTH, sendAt: `${YEAR}-02-02 00:15:00`, day: LATER_DAY, time: '18:15' })
  })

  it('refuses a stale version with who changed it and when, writing nothing: the scheduler when the time changed last, else the last saver', async () => {
    const one = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: address('one') })
    const two = await seedMember({ fullName: 'Player Two', role: 'lca_admin', email: address('two') })
    const letter = await saved(one)
    expect((await schedule(two, at(letter))).status).toBe(200)
    const scheduledAt = String((await rowOf(letter.id)).scheduled_at)
    let before = await tables()
    for (const res of [await schedule(one, at(letter, LATER_DAY)), await unschedule(one, named(letter))]) {
      expect(res.status).toBe(409)
      expect(await res.json()).toEqual({ error: SCHEDULE_CHANGED, reason: 'changed', changedBy: 'Player Two', changedAt: scheduledAt })
    }
    expect(await tables()).toEqual(before)
    // A save after the time was given: the last saver is named, as a save's 409 names them.
    await env.DB.prepare(`UPDATE newsletter_issues SET scheduled_at = '2026-11-30 10:00:00' WHERE id = ?`).bind(letter.id).run()
    const body = { id: letter.id, version: letter.version + 1, monthLabel: MONTH, subject: 'Sample subject two', preheader: '', bodyHtml: LETTER }
    expect((await invoke(issuePut, { method: 'PUT', as: one, body })).status).toBe(200)
    before = await tables()
    const stale = await schedule(two, at({ id: letter.id, version: letter.version + 1 }, LATER_DAY))
    expect(stale.status).toBe(409)
    expect(await stale.json()).toMatchObject({ reason: 'changed', changedBy: 'Player One', changedAt: (await rowOf(letter.id)).updated_at })
    expect(await tables()).toEqual(before)
  })

  it('refuses a time while a newsletter on the list is sending, in the statement itself, writing nothing', async () => {
    const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: address('one') })
    const letter = await saved(admin)
    await env.DB.prepare(
      `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, status, created_by, list_id, created_at)
       VALUES ('campaign-sample', 'Sample newsletter', '', '{}', 3, 'sending', ?1, ?2, '2026-11-30 15:00:00')`,
    ).bind(admin, NEWSLETTER_LIST_ID).run()
    const before = await tables()
    const res = await schedule(admin, at(letter))
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: SENDING_WHILE_SCHEDULING, reason: 'sending', changedBy: 'Player One', changedAt: '2026-11-30 15:00:00' })
    expect(await tables()).toEqual(before)
  })
})

describe('(e) a Start never shelves a scheduled letter', () => {
  it('changes no row when started against a scheduled letter, and says who scheduled it and for when', async () => {
    const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: address('one') })
    for (const words of [LETTER, '']) {
      await env.DB.prepare('DELETE FROM newsletter_issues').run()
      // A letter that holds words would be set aside, and one that holds none reused: neither happens.
      const letter = words ? await saved(admin) : { id: (await (await invoke(startPost, { method: 'POST', as: admin, body: { from: 'blank', monthLabel: MONTH } })).json<{ issue: { id: string; version: number } }>()).issue.id, version: 1 }
      expect((await schedule(admin, at(letter))).status).toBe(200)
      const before = await tables()
      const res = await invoke(startPost, { method: 'POST', as: admin, body: { from: 'monthly', monthLabel: 'February 2027' } })
      expect(res.status).toBe(409)
      expect(await res.json()).toMatchObject({
        reason: 'scheduled',
        changedBy: 'Player One',
        error: `Player One scheduled the newsletter's letter for ${DAY_WORDS}, so no new letter was started. To start another, choose "Do not send it" on that letter first.`,
      })
      expect(await tables()).toEqual(before)
    }
  })

  it('refuses a start while a newsletter is sending, and writes what a start wrote as its hash', async () => {
    const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: address('one') })
    await env.DB.prepare(
      `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, status, created_by, list_id, created_at)
       VALUES ('campaign-sample', 'Sample newsletter', '', '{}', 3, 'sending', ?1, ?2, '2026-11-30 15:00:00')`,
    ).bind(admin, NEWSLETTER_LIST_ID).run()
    const refused = await invoke(startPost, { method: 'POST', as: admin, body: { from: 'blank', monthLabel: MONTH } })
    expect(refused.status).toBe(409)
    expect(await refused.json()).toEqual({ error: SENDING_WHILE_STARTING, reason: 'sending', changedBy: 'Player One', changedAt: '2026-11-30 15:00:00' })
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM newsletter_issues').first('n')).toBe(0)
    await env.DB.prepare(`UPDATE email_campaigns SET status = 'completed'`).run()
    const made = await invoke(startPost, { method: 'POST', as: admin, body: { from: 'blank', monthLabel: MONTH } })
    expect(made.status).toBe(201)
    const { issue } = await made.json<{ issue: { id: string } }>()
    // The hash of no words, SHA-256 of nothing.
    expect((await rowOf(issue.id)).started_words_hash).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
  })
})

describe('(e2) a letter set aside never counts as scheduled', () => {
  it('lets a Start, a new time and Group email\'s tab work once a scheduled letter was set aside with sending later switched off', async () => {
    const admin = await seedAdmin()
    const letter = await saved(admin)
    expect((await schedule(admin, at(letter))).status).toBe(200)
    flags.laterOn = false
    // With the switch off a Start sets the letter aside as before, and the shelved row keeps no time.
    expect((await invoke(startPost, { method: 'POST', as: admin, body: { from: 'blank', monthLabel: MONTH } })).status).toBe(201)
    const shelved = await rowOf(letter.id)
    expect(shelved.set_aside_at).not.toBeNull()
    for (const column of ['send_at', 'scheduled_by', 'scheduled_at', 'link_check', 'held_reason', 'send_choice']) expect(shelved[column], column).toBeNull()
    flags.laterOn = true
    // Put back a time on the shelved row, as one shelved before this rule would hold, and nothing counts it.
    await env.DB.prepare(`UPDATE newsletter_issues SET send_at = '2030-01-07 15:00:00' WHERE id = ?`).bind(letter.id).run()
    const started = await invoke(startPost, { method: 'POST', as: admin, body: { from: 'monthly', monthLabel: MONTH } })
    expect(started.status).toBe(201)
    const open = (await started.json<{ issue: { id: string; version: number } }>()).issue
    const tab = await invoke(newsletterPost, { method: 'POST', as: admin, body: { subject: 'Sample subject two', bodyHtml: '<p>Sample words.</p>' } })
    expect(tab.status).toBe(201)
    await env.DB.prepare(`UPDATE email_campaigns SET status = 'completed'`).run()
    expect((await schedule(admin, at(open))).status).toBe(200)
  })
})

describe('(f) closed for changes 10 minutes before', () => {
  it('refuses a save 9 minutes before the time with its own reason, and a schedule change then succeeds', async () => {
    const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: address('one') })
    const letter = await saved(admin)
    expect((await schedule(admin, at(letter))).status).toBe(200)
    const sendAt = await timeIn(letter.id, 9)
    const version = letter.version + 1
    const body = (v: number) => ({ id: letter.id, version: v, monthLabel: MONTH, subject: 'Sample subject two', preheader: '', bodyHtml: LETTER })
    const before = await tables()
    const res = await invoke(issuePut, { method: 'PUT', as: admin, body: body(version) })
    expect(res.status).toBe(409)
    const refused = await res.json<{ error: string; reason: string; changedBy: string }>()
    expect(refused).toMatchObject({ reason: 'closed', changedBy: 'Player One' })
    expect(refused.error).toMatch(/^This letter goes on (Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), [A-Z][a-z]+ \d{1,2}, \d{4} at \d{1,2}:\d{2} (AM|PM) and closed for changes at \d{1,2}:\d{2} (AM|PM), so your words were not saved\. To change it, change the time or choose "Do not send it"\.$/)
    expect(await tables()).toEqual(before)
    expect((await rowOf(letter.id)).send_at).toBe(sendAt)
    // The time can still be changed, and the letter is open again.
    const moved = await schedule(admin, at({ id: letter.id, version }, LATER_DAY))
    expect(moved.status).toBe(200)
    expect((await invoke(issuePut, { method: 'PUT', as: admin, body: body(version + 1) })).status).toBe(200)
  })

  it('lets "Do not send it" through in the last 10 minutes, and a save after it', async () => {
    const admin = await seedAdmin()
    const letter = await saved(admin)
    expect((await schedule(admin, at(letter))).status).toBe(200)
    await timeIn(letter.id, 5)
    expect((await unschedule(admin, named({ id: letter.id, version: letter.version + 1 }))).status).toBe(200)
    const body = { id: letter.id, version: letter.version + 2, monthLabel: MONTH, subject: 'Sample subject two', preheader: '', bodyHtml: LETTER }
    expect((await invoke(issuePut, { method: 'PUT', as: admin, body })).status).toBe(200)
  })
})

describe('(g) the mark', () => {
  async function scheduledLetter() {
    const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: address('one') })
    const letter = await saved(admin)
    expect((await schedule(admin, at(letter))).status).toBe(200)
    const sendAt = await timeIn(letter.id, -1)
    return { admin, id: letter.id, version: letter.version + 1, sendAt }
  }

  it('makes one campaign of two marks at one version', async () => {
    const { admin, id, version, sendAt } = await scheduledLetter()
    const results = await Promise.all([dueMark(id, version, sendAt, admin), dueMark(id, version, sendAt, admin)])
    expect(results.filter((r) => 'made' in r)).toHaveLength(1)
    expect(await campaigns()).toHaveLength(1)
    // The activity row is in the mark's own batch, so there is exactly one, in the scheduler's name.
    const sent = await auditOf('group_email_sent')
    expect(sent).toHaveLength(1)
    expect(sent[0].actor_id).toBe(admin)
    expect(JSON.parse(sent[0].detail)).toMatchObject({ by: 'schedule', month: MONTH, list: NEWSLETTER_LIST_ID, sendAt, recipients: (await campaigns())[0].total_recipients })
  })

  it('makes one campaign of a person\'s Send racing a mark: the mark first, then a person\'s mark at the same version', async () => {
    const { admin, id, version, sendAt } = await scheduledLetter()
    expect('made' in (await dueMark(id, version, sendAt, admin))).toBe(true)
    // A person's Send reaches the same WHERE with no due clause, at the version it read, and finds the letter sent.
    const person = await createLetterCampaign(env.DB, { listId: NEWSLETTER_LIST_ID, issueId: id, version, createdBy: admin, linkCheck: await linkKeyCheck(key()) })
    expect(person).toMatchObject({ refused: { reason: 'sent' } })
    expect(await campaigns()).toHaveLength(1)
    expect((await rowOf(id)).campaign_id).toBe((await campaigns())[0].id)
  })

  it('records the reach of a widened send in the activity row, as a hand Send does, in the scheduler\'s own address', async () => {
    const { admin, id, version, sendAt } = await scheduledLetter()
    await seedMember({ fullName: 'Player Four', email: address('ended'), membershipStatus: 'expired' })
    expect('made' in (await dueMark(id, version, sendAt, admin, { alsoEnded: true, extras: [] }))).toBe(true)
    const row = (await env.DB.prepare(`SELECT actor_email, detail FROM admin_audit_log WHERE action = 'group_email_sent'`).first<{ actor_email: string; detail: string }>())!
    expect(row.actor_email).toMatch(/^one-\d+@later\.test\.lca$/)
    expect(JSON.parse(row.detail).reach).toEqual(JSON.parse(String((await campaigns())[0].filter_json)).reach)
    expect(JSON.parse(row.detail).reach.ended).toBeGreaterThanOrEqual(1)
  })

  it('makes none before the time and says not yet due, not that another send is going', async () => {
    const { admin, id, version } = await scheduledLetter()
    const ahead = await timeIn(id, 30)
    const before = await tables()
    expect(await dueMark(id, version, ahead, admin)).toEqual({ notDue: true })
    expect(await tables()).toEqual(before)
  })

  it('empties the time and all kept with it in the mark, and copies the time into the campaign only for a send the schedule made', async () => {
    const { admin, id, version, sendAt } = await scheduledLetter()
    expect('made' in (await dueMark(id, version, sendAt, admin))).toBe(true)
    const row = await rowOf(id)
    for (const column of ['send_at', 'scheduled_by', 'scheduled_at', 'link_check', 'held_reason', 'send_choice']) expect(row[column], column).toBeNull()
    expect(JSON.parse(String((await campaigns())[0].filter_json))).toMatchObject({ look: 'navy', sendAt })

    // A send by hand ("Send now") of a scheduled letter empties the same, and carries no time.
    await env.DB.prepare(`UPDATE email_campaigns SET status = 'completed'`).run()
    const next = await saved(admin, `${LETTER}<p>More sample words.</p>`)
    expect((await schedule(admin, at(next))).status).toBe(200)
    const res = await invoke(sendPost, { method: 'POST', as: admin, body: { issueId: next.id, version: next.version + 1 } })
    expect(res.status).toBe(201)
    const hand = await rowOf(next.id)
    for (const column of ['send_at', 'scheduled_by', 'scheduled_at', 'link_check', 'held_reason', 'send_choice']) expect(hand[column], column).toBeNull()
    expect(Object.keys(JSON.parse(String((await campaigns())[1].filter_json)))).not.toContain('sendAt')
  })
})

describe('(h) who gets it', () => {
  it('lets an LCA Observer holding the Media manager seat see a count of typed addresses, not the addresses, and not add, alter or empty them', async () => {
    const admin = await seedAdmin()
    const seated = await seedMember({ fullName: 'Player Three', role: 'lca_observer', email: address('seated') })
    await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [seated])
    const letter = await saved(admin)
    const extras = ['first.sample@example.org', 'second.sample@example.org']
    expect((await schedule(admin, at(letter, DAY, '09:00', { extraEmails: extras }))).status).toBe(200)

    const theirs = await (await invoke(issueGet, { as: seated })).json<{ later: { choice: unknown } }>()
    expect(theirs.later.choice).toEqual({ alsoEnded: false, extraEmails: null, extraCount: 2 })
    expect(JSON.stringify(theirs)).not.toContain('example.org')
    const mine = await (await invoke(issueGet, { as: admin })).json<{ later: { choice: unknown } }>()
    expect(mine.later.choice).toEqual({ alsoEnded: false, extraEmails: extras, extraCount: 2 })

    const version = letter.version + 1
    const before = await tables()
    // A guess must not tell whether it is the stored list: the same addresses, in either order, are refused like others.
    for (const typed of [['third.sample@example.org'], [extras[0]], [...extras, 'third.sample@example.org'], [], extras, [extras[1], extras[0]]]) {
      const res = await schedule(seated, at({ id: letter.id, version }, LATER_DAY, '09:00', { extraEmails: typed }))
      expect(res.status, JSON.stringify(typed)).toBe(403)
      expect(await res.json(), JSON.stringify(typed)).toEqual({ error: 'Only an LCA admin or the president may add extra addresses.' })
    }
    expect(await tables()).toEqual(before)
    // So is "Send now" or its count naming them, whether or not they match.
    for (const more of [{ extraEmails: extras }, { extraEmails: extras, countOnly: true }, { extraEmails: ['third.sample@example.org'], countOnly: true }]) {
      const res = await invoke(sendPost, { method: 'POST', as: seated, body: { issueId: letter.id, version, ...more } })
      expect(res.status, JSON.stringify(more)).toBe(403)
      expect(await res.json(), JSON.stringify(more)).toEqual({ error: 'Only an LCA admin or the president may add extra addresses.' })
    }
    expect(await tables()).toEqual(before)
    // "Do not send it" is everyone's, and keeps the addresses and who added them.
    expect((await unschedule(seated, named({ id: letter.id, version }))).status).toBe(200)
    expect(JSON.parse(String((await rowOf(letter.id)).send_choice))).toEqual({ alsoEnded: false, extras, extrasBy: admin })
  })

  it('lets the media manager change the time of a letter holding an LCA admin\'s typed addresses, keeping who added them, and send it now to them', async () => {
    const admin = await seedAdmin()
    const seated = await seedMember({ fullName: 'Player Three', role: 'lca_observer', email: address('seated') })
    await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [seated])
    const letter = await saved(admin)
    const extras = [address('typed'), address('typed')]
    expect((await schedule(admin, at(letter, DAY, '09:00', { extraEmails: extras }))).status).toBe(200)
    const moved = await schedule(seated, at({ id: letter.id, version: letter.version + 1 }, LATER_DAY))
    expect(moved.status).toBe(200)
    const row = await rowOf(letter.id)
    expect(row.scheduled_by).toBe(seated)
    expect(JSON.parse(String(row.send_choice))).toEqual({ alsoEnded: false, extras, extrasBy: admin })
    // The activity rows name who added the addresses, never which they are.
    expect(JSON.parse((await auditOf('newsletter_scheduled'))[0].detail)).toMatchObject({ extraCount: 2, extrasBy: admin })
    const changed = await auditOf('newsletter_time_changed')
    expect(changed[0].actor_id).toBe(seated)
    expect(JSON.parse(changed[0].detail)).toMatchObject({ extraCount: 2, extrasBy: admin })
    for (const typed of extras) expect(changed[0].detail).not.toContain(typed)

    // "Send now" by the media manager goes to the stored choice, typed addresses and all.
    const res = await invoke(sendPost, { method: 'POST', as: seated, body: { issueId: letter.id, version: letter.version + 2 } })
    expect(res.status).toBe(201)
    const { campaignId } = await res.json<{ campaignId: string }>()
    const to = (await env.DB.prepare('SELECT email FROM email_campaign_recipients WHERE campaign_id = ?').bind(campaignId).all<{ email: string }>()).results.map((r) => r.email)
    expect(to).toEqual(expect.arrayContaining(extras))
    const sent = await auditOf('group_email_sent')
    expect(JSON.parse(sent[0].detail)).toMatchObject({ extrasBy: admin, reach: { typedIn: 2 } })
    for (const typed of extras) expect(sent[0].detail).not.toContain(typed)
  })

  it('refuses "Send now" in words once the person who added the addresses is no longer an LCA admin, writing nothing', async () => {
    const admin = await seedAdmin()
    const seated = await seedMember({ fullName: 'Player Three', role: 'lca_observer', email: address('seated') })
    await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [seated])
    const letter = await saved(admin)
    expect((await schedule(admin, at(letter, DAY, '09:00', { extraEmails: ['first.sample@example.org'] }))).status).toBe(200)
    await env.DB.prepare(`UPDATE members SET role = 'member' WHERE id = ?`).bind(admin).run()
    const before = await tables()
    for (const more of [{}, { countOnly: true }]) {
      const res = await invoke(sendPost, { method: 'POST', as: seated, body: { issueId: letter.id, version: letter.version + 1, ...more } })
      expect(res.status, JSON.stringify(more)).toBe(409)
      expect(await res.json(), JSON.stringify(more)).toEqual({ error: EXTRAS_ADDER_MAY_NOT })
    }
    expect(await tables()).toEqual(before)
  })

  it('refuses "Send now" and its count at a version older than the letter\'s, before its stored choice is used', async () => {
    const admin = await seedAdmin()
    const seated = await seedMember({ fullName: 'Player Three', role: 'lca_observer', email: address('seated') })
    await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [seated])
    const letter = await saved(admin)
    expect((await schedule(admin, at(letter, DAY, '09:00', { extraEmails: [address('typed')] }))).status).toBe(200)
    // The LCA admin empties the addresses; the version moves.
    expect((await schedule(admin, at({ id: letter.id, version: letter.version + 1 }, DAY, '09:00', { extraEmails: [] }))).status).toBe(200)
    const before = await tables()
    for (const more of [{}, { countOnly: true }, { keepStoredExtras: true, countOnly: true }]) {
      const res = await invoke(sendPost, { method: 'POST', as: seated, body: { issueId: letter.id, version: letter.version + 1, ...more } })
      expect(res.status, JSON.stringify(more)).toBe(409)
      expect(await res.json(), JSON.stringify(more)).toMatchObject({ reason: 'changed' })
    }
    expect(await tables()).toEqual(before)
  })

  it('lets a president "Send now" a letter whose addresses were added by an LCA admin no longer one, and makes the president the one who added them', async () => {
    const admin = await seedAdmin()
    const president = await seedMember({ fullName: 'Player Two', role: 'lca_observer', email: address('president') })
    await seedPresident(president)
    const letter = await saved(admin)
    const typed = address('typed')
    expect((await schedule(admin, at(letter, DAY, '09:00', { extraEmails: [typed] }))).status).toBe(200)
    await env.DB.prepare(`UPDATE members SET role = 'member' WHERE id = ?`).bind(admin).run()
    const res = await invoke(sendPost, { method: 'POST', as: president, body: { issueId: letter.id, version: letter.version + 1 } })
    expect(res.status).toBe(201)
    const { campaignId } = await res.json<{ campaignId: string }>()
    const to = (await env.DB.prepare('SELECT email FROM email_campaign_recipients WHERE campaign_id = ?').bind(campaignId).all<{ email: string }>()).results.map((r) => r.email)
    expect(to).toContain(typed)
    const sent = await auditOf('group_email_sent')
    expect(sent[0].actor_id).toBe(president)
    expect(JSON.parse(sent[0].detail)).toMatchObject({ extrasBy: president })
  })

  it('makes a president who gives the time the one who added the addresses', async () => {
    const admin = await seedAdmin()
    const president = await seedMember({ fullName: 'Player Two', role: 'lca_observer', email: address('president') })
    await seedPresident(president)
    const letter = await saved(admin)
    expect((await schedule(admin, at(letter, DAY, '09:00', { extraEmails: ['first.sample@example.org'] }))).status).toBe(200)
    expect((await schedule(president, at({ id: letter.id, version: letter.version + 1 }, LATER_DAY))).status).toBe(200)
    expect(JSON.parse(String((await rowOf(letter.id)).send_choice))).toEqual({ alsoEnded: false, extras: ['first.sample@example.org'], extrasBy: president })
    expect(JSON.parse((await auditOf('newsletter_time_changed'))[0].detail)).toMatchObject({ extrasBy: president })
    // Emptied, there is nobody to name.
    expect((await schedule(president, at({ id: letter.id, version: letter.version + 2 }, LATER_DAY, '09:00', { extraEmails: [] }))).status).toBe(200)
    expect(JSON.parse(String((await rowOf(letter.id)).send_choice))).toEqual({ alsoEnded: false, extras: [], extrasBy: null })
  })

  it('counts and sends "Send now" to the choice stored with the time, and refuses a request that names another', async () => {
    const admin = await seedAdmin()
    await seedMember({ fullName: 'Player Four', email: address('ended'), membershipStatus: 'expired' })
    const letter = await saved(admin)
    expect((await schedule(admin, at(letter, DAY, '09:00', { alsoEnded: true }))).status).toBe(200)
    const version = letter.version + 1
    const send = (more: Record<string, unknown>) => invoke(sendPost, { method: 'POST', as: admin, body: { issueId: letter.id, version, ...more } })
    // The count is the stored choice's, past members among it, whatever the request leaves out.
    const listAlone = await (await send({ countOnly: true, alsoEnded: true })).json<{ willGet: number }>()
    const counted = await (await send({ countOnly: true })).json<{ willGet: number }>()
    expect(counted.willGet).toBe(listAlone.willGet)
    const before = await tables()
    for (const more of [{ alsoEnded: false }, { extraEmails: ['third.sample@example.org'] }, { countOnly: true, alsoEnded: false }]) {
      const refused = await send(more)
      expect(refused.status, JSON.stringify(more)).toBe(409)
      expect(await refused.json(), JSON.stringify(more)).toEqual({ error: CHOICE_IS_THE_SCHEDULE_S })
    }
    expect(await tables()).toEqual(before)
    const res = await send({})
    expect(res.status).toBe(201)
    // Past members made by earlier cases of this file are in the database too, so at least the one made here.
    expect(JSON.parse(String((await campaigns())[0].filter_json)).reach.ended).toBeGreaterThanOrEqual(1)
  })

  it('lets the request choose for a draft, so the media manager sends one by hand with or without the typed addresses kept on it', async () => {
    const admin = await seedAdmin()
    const seated = await seedMember({ fullName: 'Player Three', role: 'lca_observer', email: address('seated') })
    await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [seated])
    const letter = await saved(admin)
    const typed = address('typed')
    expect((await schedule(admin, at(letter, DAY, '09:00', { extraEmails: [typed] }))).status).toBe(200)
    expect((await unschedule(admin, named({ id: letter.id, version: letter.version + 1 }))).status).toBe(200)
    const version = letter.version + 2
    // The kept choice stays on the row for the page to offer again.
    expect(JSON.parse(String((await rowOf(letter.id)).send_choice))).toEqual({ alsoEnded: false, extras: [typed], extrasBy: admin })
    const send = (body: Record<string, unknown>) => invoke(sendPost, { method: 'POST', as: seated, body: { issueId: letter.id, version, ...body } })
    const before = await tables()
    // Typed addresses in the request are still the LCA admin's and the president's alone.
    expect((await send({ extraEmails: [typed] })).status).toBe(403)
    // The kept addresses come from the letter, never the request, so naming both is refused.
    const both = await send({ keepStoredExtras: true, extraEmails: [typed] })
    expect(both.status).toBe(400)
    expect(await both.json()).toEqual({ error: 'Send the kept extra addresses or type new ones, not both.' })
    expect(await tables()).toEqual(before)

    const counted = await (await send({ keepStoredExtras: true, countOnly: true })).json<{ willGet: number }>()
    const alone = await (await send({ countOnly: true })).json<{ willGet: number }>()
    expect(counted.willGet).toBe(alone.willGet + 1)
    const res = await send({ keepStoredExtras: true })
    expect(res.status).toBe(201)
    const { campaignId } = await res.json<{ campaignId: string }>()
    const to = (await env.DB.prepare('SELECT email FROM email_campaign_recipients WHERE campaign_id = ?').bind(campaignId).all<{ email: string }>()).results.map((r) => r.email)
    expect(to).toContain(typed)
    expect(JSON.parse((await auditOf('group_email_sent'))[0].detail)).toMatchObject({ extrasBy: admin })
  })

  it('sends a draft by hand without the kept addresses when the request does not keep them', async () => {
    const admin = await seedAdmin()
    const seated = await seedMember({ fullName: 'Player Three', role: 'lca_observer', email: address('seated') })
    await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [seated])
    const letter = await saved(admin)
    const typed = address('typed')
    expect((await schedule(admin, at(letter, DAY, '09:00', { extraEmails: [typed] }))).status).toBe(200)
    expect((await unschedule(admin, named({ id: letter.id, version: letter.version + 1 }))).status).toBe(200)
    const res = await invoke(sendPost, { method: 'POST', as: seated, body: { issueId: letter.id, version: letter.version + 2 } })
    expect(res.status).toBe(201)
    const { campaignId } = await res.json<{ campaignId: string }>()
    const to = (await env.DB.prepare('SELECT email FROM email_campaign_recipients WHERE campaign_id = ?').bind(campaignId).all<{ email: string }>()).results.map((r) => r.email)
    expect(to).not.toContain(typed)
    expect(to.length).toBeGreaterThan(0)
  })

  it('refuses a draft\'s kept addresses in words once the person who added them is no longer an LCA admin or the president', async () => {
    const admin = await seedAdmin()
    const seated = await seedMember({ fullName: 'Player Three', role: 'lca_observer', email: address('seated') })
    await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [seated])
    const letter = await saved(admin)
    expect((await schedule(admin, at(letter, DAY, '09:00', { extraEmails: ['first.sample@example.org'] }))).status).toBe(200)
    expect((await unschedule(admin, named({ id: letter.id, version: letter.version + 1 }))).status).toBe(200)
    await env.DB.prepare(`UPDATE members SET role = 'member' WHERE id = ?`).bind(admin).run()
    const before = await tables()
    const res = await invoke(sendPost, { method: 'POST', as: seated, body: { issueId: letter.id, version: letter.version + 2, keepStoredExtras: true } })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: EXTRAS_ADDER_MAY_NOT })
    expect(await tables()).toEqual(before)
  })

  it('keeps the stored choice when a time is changed without naming it', async () => {
    const admin = await seedAdmin()
    const letter = await saved(admin)
    expect((await schedule(admin, at(letter, DAY, '09:00', { alsoEnded: true, extraEmails: ['first.sample@example.org'] }))).status).toBe(200)
    expect((await schedule(admin, at({ id: letter.id, version: letter.version + 1 }, LATER_DAY))).status).toBe(200)
    expect(JSON.parse(String((await rowOf(letter.id)).send_choice))).toEqual({ alsoEnded: true, extras: ['first.sample@example.org'], extrasBy: admin })
  })
})

describe('(i) the read', () => {
  it('gives the time, who and when to everyone who may send, and the two facts the Send warns with', async () => {
    const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: address('one') })
    const letter = await saved(admin)
    const empty = await (await invoke(issueGet, { as: admin })).json<{ later: unknown }>()
    expect(empty.later).toEqual({ status: 'draft', schedule: null, heldReason: null, choice: null, sameAsLastSent: false, sameAsStarted: false, sentInLast12Hours: false, lastSentAt: null })

    const insert = (id: string, body: string, sent: number, ago: string) =>
      env.DB.prepare(
        `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, sent_count, status, created_by, list_id, created_at, completed_at)
         VALUES (?1, 'Sample newsletter', ?2, '{}', 3, ?3, 'completed', ?4, ?5, datetime('now', ?6), datetime('now', ?6))`,
      ).bind(id, body, sent, admin, NEWSLETTER_LIST_ID, ago).run()
    // The same words thirteen hours ago, with a non-breaking space and Enter pressed at the end; a later send that reached nobody.
    await insert('campaign-old', `${LETTER.replace('Example words', 'Example&nbsp;words')}<p></p>`, 3, '-13 hours')
    await insert('campaign-none', '<p>Other sample words.</p>', 0, '-1 hours')
    let read = await (await invoke(issueGet, { as: admin })).json<{ later: Row }>()
    expect(read.later).toMatchObject({ sameAsLastSent: true, sentInLast12Hours: false })
    await insert('campaign-new', '<p>Other sample words.</p>', 2, '-2 hours')
    read = await (await invoke(issueGet, { as: admin })).json<{ later: Row }>()
    expect(read.later).toMatchObject({ sameAsLastSent: false, sentInLast12Hours: true })
    // The last one's time, from which the page offers the next date: when it was made, for a send made by hand.
    const made = await env.DB.prepare(`SELECT created_at FROM email_campaigns WHERE id = 'campaign-new'`).first<{ created_at: string }>()
    expect(read.later.lastSentAt).toBe(made?.created_at)
    // A send the schedule made gives the time it was scheduled for (rule 24), not the time it went.
    await env.DB.prepare(
      `INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, sent_count, status, created_by, list_id, created_at, completed_at)
       VALUES ('campaign-timed', 'Sample newsletter', '<p>Other sample words.</p>', ?1, 3, 3, 'completed', ?2, ?3, datetime('now', '-1 hours'), datetime('now', '-1 hours'))`,
    ).bind(JSON.stringify({ list: NEWSLETTER_LIST_ID, sendAt: '2026-11-02 15:00:00' }), admin, NEWSLETTER_LIST_ID).run()
    read = await (await invoke(issueGet, { as: admin })).json<{ later: Row }>()
    expect(read.later.lastSentAt).toBe('2026-11-02 15:00:00')

    expect((await schedule(admin, at(letter))).status).toBe(200)
    const row = await rowOf(letter.id)
    read = await (await invoke(issueGet, { as: admin })).json<{ later: Row }>()
    expect(read.later.schedule).toEqual({ sendAt: DAY_SEND_AT, scheduledBy: 'Player One', scheduledAt: row.scheduled_at })
  })
})

describe('(i) the read: the words a letter started with', () => {
  const sameAsStarted = async (as: string) => (await (await invoke(issueGet, { as })).json<{ later: Row }>()).later.sameAsStarted

  it('says the words are the ones its Start wrote, as the worker counts them unchanged, until they are changed', async () => {
    const admin = await seedAdmin()
    const made = await invoke(startPost, { method: 'POST', as: admin, body: { from: 'monthly', monthLabel: MONTH } })
    expect(made.status).toBe(201)
    const issue = (await made.json<{ issue: { id: string; version: number } }>()).issue
    expect(await sameAsStarted(admin)).toBe(true)
    // Its words changed: no longer the same.
    const put = await invoke(issuePut, { method: 'PUT', as: admin, body: { id: issue.id, version: issue.version, monthLabel: MONTH, subject: 'Sample subject one', preheader: '', bodyHtml: LETTER } })
    expect(put.status).toBe(200)
    expect(await sameAsStarted(admin)).toBe(false)
    // A Start that copied these words wrote their hash: the same again, however the spaces fall.
    await env.DB.prepare('UPDATE newsletter_issues SET started_words_hash = ?1 WHERE id = ?2').bind(await wordsHash(LETTER.replace('Example words', 'Example&nbsp;words')), issue.id).run()
    expect(await sameAsStarted(admin)).toBe(true)
  })

  it('counts a built-in starter left untouched and the empty letter, with no hash of its own Start, as the worker does', async () => {
    const admin = await seedAdmin()
    const letter = await saved(admin)
    await env.DB.prepare(`UPDATE newsletter_issues SET body_html = ?1, started_words_hash = NULL WHERE id = ?2`).bind(starterLetter('results-and-thanks'), letter.id).run()
    expect(await sameAsStarted(admin)).toBe(true)
    await env.DB.prepare(`UPDATE newsletter_issues SET body_html = '<p></p>' WHERE id = ?1`).bind(letter.id).run()
    expect(await sameAsStarted(admin)).toBe(true)
  })
})

describe('(j) Group email\'s plain newsletter', () => {
  it('is refused in words while a letter on the page holds a time, and sends once it is taken away', async () => {
    const admin = await seedAdmin()
    const letter = await saved(admin)
    expect((await schedule(admin, at(letter))).status).toBe(200)
    const before = await tables()
    const res = await invoke(newsletterPost, { method: 'POST', as: admin, body: { subject: 'Sample subject two', bodyHtml: '<p>Sample words.</p>' } })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({
      error: `A letter on the newsletter page is scheduled for ${DAY_WORDS}, so this newsletter was not sent. Send that letter from the newsletter page, or choose "Do not send it" there first.`,
    })
    expect(await tables()).toEqual(before)
    expect((await unschedule(admin, named({ id: letter.id, version: letter.version + 1 }))).status).toBe(200)
    expect((await invoke(newsletterPost, { method: 'POST', as: admin, body: { subject: 'Sample subject two', bodyHtml: '<p>Sample words.</p>' } })).status).toBe(201)
  })
})
