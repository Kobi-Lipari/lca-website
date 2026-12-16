// test/integration/club-worker-lines.test.ts
//
// The daily-emails worker's two club lines (WS09 steps 15 and 29): the
// monthly check in the five-minute run and the 14 days in the daily run,
// through the worker's own scheduled handler on D1 built from the
// migrations.
// - The monthly check: due on the first Monday of the month from 8:00 AM
//   Central alone, read before any query; never in the daily run; never in a
//   five-minute run where a held letter was due, and always after the
//   newsletter's phases; at most TIMED_SENDS people a run; once a person a
//   month however many runs; an LCA admin's press while it is due counting
//   as the month's send, and a press on another day not; nothing while
//   CLUB_KEEPERS_ON is unset; and with no signing key long enough, no send
//   and one log line a day that names no key, in the 8:00 AM run alone.
// - The 14 days: a suggestion is passed on at 14 days and not at 13; once,
//   however many daily runs, and not again after an LCA admin's press;
//   never in the five-minute run; nothing while CLUB_KEEPERS_ON is unset;
//   on the free plan's budget, only when the reminders left 15 outside
//   calls, which come out of the rating lookups' share, and no line about
//   waiting while CLUB_KEEPERS_ON is unset.
// - A throw in either job logs one line and the rest of its run goes on.
// CLUB_KEEPERS_ON and the mail switches are read through getters on mocks of
// their modules, and the send-later phase's three calls through a mock of
// functions/utils/mail/later.ts, so a case says whether a held letter is
// due. Only Date is held; every club, person, address and key is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHECK_JOB, TIMED_SENDS, runMonthlyCheck, type MonthlyCheckEnv } from '../../functions/utils/clubs/monthlyCheck'
import { CLOCK_JOB, runReportClock, type ReportClockEnv } from '../../functions/utils/clubs/reportClock'
import { NEWSLETTER_LIST_ID, TOURNAMENTS_LIST_ID } from '../../domain/mail/lists'
import worker from '../../workers/daily-emails/src/index'
import { seedMember } from './factories'
import { emailBehavior, emailOutbox, resetHarness, uscfBehavior } from './harness'
import { MAIL_HOST, bindings, countingDb, noWaits, paidEntrants, rated, recordHosts, throttleMail } from './mailRuns'

const flags = vi.hoisted(() => ({ keepersOn: true, listsOn: false, sender: 'resend' as 'resend' | 'ses', plan: 'paid' as 'free' | 'paid' }))
vi.mock('../../functions/utils/clubs/pages', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/clubs/pages')>()
  return {
    ...real,
    get CLUB_KEEPERS_ON() {
      return flags.keepersOn
    },
  }
})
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
  }
})

/** The send-later phase's calls, in the order the run makes them, beside the statements a counting database logs. */
const later = vi.hoisted(() => ({ due: false, order: [] as string[] }))
vi.mock('../../functions/utils/mail/later', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/later')>()
  return {
    ...real,
    laterRunsFor: () => true,
    letterDue: async (_db: D1Database, listId: string) => {
      later.order.push(`letter due? ${listId}`)
      return later.due
    },
    sendDueLetter: async (_env: unknown, listId: string) => {
      later.order.push(`letter sent ${listId}`)
      return { outcome: 'ok' as const, sentCount: 0, failedCount: 0, detail: 'a held letter, in this test' }
    },
  }
})

type WorkerEnv = Parameters<typeof worker.scheduled>[1]
const FIVE_MINUTES = { cron: '*/5 * * * *' } as ScheduledController
const DAILY = { cron: '0 12 * * *' } as ScheduledController

/** A made-up key, long enough to sign with, used nowhere else. */
const KEY = 'example-made-up-signing-key-for-the-worker-0001'
const SHORT_KEY = 'example-too-short-key'
const SITE = 'https://www.louisianachess.org'
/** The check's bindings with the made-up key, for an LCA admin's press called directly. */
const keyed = (): MonthlyCheckEnv => ({ ...(env as unknown as MonthlyCheckEnv), SITE_URL: SITE, SIGNING_SECRET: KEY })

/** Runs the worker's schedule at the moment given, with the bindings given over the test's own. */
async function runAt(when: string, controller: ScheduledController, more: Partial<WorkerEnv> = {}): Promise<void> {
  vi.setSystemTime(new Date(when))
  await worker.scheduled(controller, { ...bindings, SITE_URL: SITE, SIGNING_SECRET: KEY, ...more })
}
const fiveMinutes = (when: string, more: Partial<WorkerEnv> = {}) => runAt(when, FIVE_MINUTES, more)
const daily = (when: string, more: Partial<WorkerEnv> = {}) => runAt(when, DAILY, more)

/** Mon, Dec 7, 2026, the first Monday of December, at 8:00 AM Central (CST, six hours behind UTC), and the times around it. */
const FIRST_MONDAY_8AM = '2026-12-07T14:00:00Z'
const FIRST_MONDAY_805AM = '2026-12-07T14:05:00Z'
const FIRST_MONDAY_810AM = '2026-12-07T14:10:00Z'
const FIRST_MONDAY_759AM = '2026-12-07T13:59:00Z'
/** Tue, Dec 8, 2026 and Mon, Dec 14, 2026, the second Monday, each at 8:00 AM Central. */
const NEXT_DAY_8AM = '2026-12-08T14:00:00Z'
const SECOND_MONDAY_8AM = '2026-12-14T14:00:00Z'

const CHECK_SUBJECT = 'Your region\'s clubs: still accurate?'
/** The worker's two log lines, as it writes them; a Worker's module exports its handler alone. */
const CHECK_NO_KEY_LOG = 'club monthly check: due, but no signing key long enough is set on this worker; nothing was sent'
const CLOCK_WAITS_LOG = 'club report clock: the reminders left less than its share of outside calls; it runs at the next daily run'
/** The last index in a list whose line matches, or -1. */
const lastIndexWhere = (lines: string[], test: RegExp) => lines.reduce((found, line, i) => (test.test(line) ? i : found), -1)
/** The statements of the monthly check, by the tables only it reads and writes. */
const CHECK_SQL = /club_check_marks|board_seat_assignments|seat_regions/
/** The statements of the 14 days, by the table only it reads and writes. */
const CLOCK_SQL = /club_reports/

let seq = 0
const mark = () => `${++seq}${crypto.randomUUID().slice(0, 6)}`

interface Person { id: string; email: string }

/** A made-up person with an address at example.org of their own. */
async function person(role = 'member'): Promise<Person> {
  const email = `player-${mark()}@example.org`
  const id = await seedMember({ fullName: `Player One ${mark()}`, email, role })
  return { id, email }
}

/** A club in a made-up region of its own, with no rep and no seat over it unless a case gives one. */
async function club(): Promise<{ id: string; region: string }> {
  const m = mark()
  const made = { id: `club-${m}`, region: `Example Region ${m}` }
  await env.DB.prepare(
    `INSERT INTO clubs (id, name, city, slug, region, about_text, how_we_meet_text)
     VALUES (?, ?, 'Example City', ?, ?, 'A made up club.', 'Tuesdays at 7:00 PM.')`,
  ).bind(made.id, `Example Knights Club ${m}`, `example-knights-club-${m}`, made.region).run()
  return made
}

/** A holder of an active regional seat over a region of their own with one club in it. */
async function holder(): Promise<Person> {
  const { region } = await club()
  const who = await person()
  const seat = `seat-${mark()}`
  await env.DB.prepare(
    `INSERT INTO board_members (id, role, name, sort_order, slug, category, is_active) VALUES (?, 'Example Region Representative', '', 99, ?, 'regional_rep', 1)`,
  ).bind(seat, seat).run()
  await env.DB.prepare('INSERT INTO seat_regions (seat_id, region) VALUES (?, ?)').bind(seat, region).run()
  await env.DB.prepare('INSERT INTO board_seat_assignments (seat_id, member_id) VALUES (?, ?)').bind(seat, who.id).run()
  return who
}

/** The one LCA admin on file, so the 14 days write to them alone. */
async function onlyAdmin(): Promise<Person> {
  await env.DB.prepare(`UPDATE members SET role = 'member' WHERE role = 'lca_admin'`).run()
  return person('lca_admin')
}

/** A visitor's open suggestion for a club with no keeper but the LCA admins, sent the given whole days before `when`. */
async function suggestion(when: string, daysBefore: number): Promise<number> {
  const { id: clubId, region } = await club()
  const sentAt = new Date(Date.parse(when) - daysBefore * 24 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ')
  const row = await env.DB.prepare(
    `INSERT INTO club_reports (club_id, kind, field, message, region, reporter_email, status, created_at)
     VALUES (?, 'suggestion', 'venue', 'The club now meets at the Example Library.', ?, NULL, 'open', ?) RETURNING id`,
  ).bind(clubId, region, sentAt).first<{ id: number }>()
  return Number(row!.id)
}

const mailTo = (address: string) => emailOutbox.filter((e) => e.to === address)
const checkMail = () => emailOutbox.filter((e) => e.subject === CHECK_SUBJECT)
const escalatedAt = async (id: number) =>
  (await env.DB.prepare('SELECT escalated_at FROM club_reports WHERE id = ?').bind(id).first<{ escalated_at: string | null }>())!.escalated_at
const runsOf = async (job: string) =>
  (await env.DB.prepare('SELECT COUNT(*) AS n FROM automation_runs WHERE job = ?').bind(job).first<{ n: number }>())!.n

/** Every line written to the log, at every level. */
function logLines(): string[] {
  const lines: string[] = []
  for (const level of ['log', 'warn', 'error', 'info'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      lines.push(args.map(String).join(' '))
    })
  }
  return lines
}

beforeEach(async () => {
  resetHarness()
  flags.keepersOn = true
  flags.listsOn = false
  flags.sender = 'resend'
  flags.plan = 'paid'
  later.due = false
  later.order.length = 0
  vi.useFakeTimers({ toFake: ['Date'] })
  noWaits()
  await env.DB.batch([
    env.DB.prepare('DELETE FROM board_seat_assignments'),
    env.DB.prepare('DELETE FROM club_check_marks'),
    env.DB.prepare('DELETE FROM automation_runs'),
    env.DB.prepare("DELETE FROM club_reports WHERE kind = 'suggestion'"),
    env.DB.prepare('DELETE FROM tournament_attendee_reminders'),
    env.DB.prepare('DELETE FROM tournament_reminders'),
    // No event an earlier case made sends an attendee reminder again.
    env.DB.prepare('UPDATE tournaments SET reminder_1_enabled = 0, reminder_2_enabled = 0'),
    // Every member on file counts as looked up, so a run's rating lookups go only to the members a case adds.
    env.DB.prepare(`UPDATE members SET uscf_rating_updated_at = datetime('now'), uscf_checked_at = datetime('now') WHERE uscf_id IS NOT NULL`),
  ])
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the monthly check in the five-minute run', () => {
  it('sends on the first Monday at 8:00 AM Central, once a person however many runs follow that day', async () => {
    const one = await holder()
    const two = await holder()
    await fiveMinutes(FIRST_MONDAY_8AM)
    expect(mailTo(one.email).map((e) => e.subject)).toEqual([CHECK_SUBJECT])
    expect(mailTo(two.email).map((e) => e.subject)).toEqual([CHECK_SUBJECT])
    expect(mailTo(one.email)[0].text).toContain('It comes on the first Monday of each month at 8:00 AM.')

    // A retried run, and the runs five and ten minutes on: the marks stand, so nobody is sent a second email.
    await fiveMinutes(FIRST_MONDAY_8AM)
    await fiveMinutes(FIRST_MONDAY_805AM)
    await fiveMinutes(FIRST_MONDAY_810AM)
    expect(checkMail()).toHaveLength(2)
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM club_check_marks').first<{ n: number }>())!.n).toBe(2)
    expect(await runsOf(CHECK_JOB)).toBe(1)
  })

  it('reads nothing of the clubs before 8:00 AM, the next day or on the second Monday', async () => {
    await holder()
    for (const when of [FIRST_MONDAY_759AM, NEXT_DAY_8AM, SECOND_MONDAY_8AM]) {
      const { db, ran } = countingDb()
      await fiveMinutes(when, { DB: db })
      expect(ran.filter((r) => CHECK_SQL.test(r.sql) || /automation_runs/.test(r.sql)), when).toEqual([])
    }
    expect(emailOutbox).toEqual([])
  })

  it('is not in the daily run, even at 8:00 AM Central on the first Monday', async () => {
    await holder()
    const { db, ran } = countingDb()
    await daily(FIRST_MONDAY_8AM, { DB: db })
    expect(checkMail()).toEqual([])
    expect(ran.filter((r) => CHECK_SQL.test(r.sql))).toEqual([])
  })

  it('sends to at most TIMED_SENDS people a run, and the rest on the next run', async () => {
    const people: Person[] = []
    for (let i = 0; i < TIMED_SENDS + 2; i++) people.push(await holder())
    await fiveMinutes(FIRST_MONDAY_8AM)
    expect(checkMail()).toHaveLength(TIMED_SENDS)
    await fiveMinutes(FIRST_MONDAY_805AM)
    expect(checkMail()).toHaveLength(TIMED_SENDS + 2)
    await fiveMinutes(FIRST_MONDAY_810AM)
    expect(checkMail()).toHaveLength(TIMED_SENDS + 2)
    for (const who of people) expect(mailTo(who.email), who.email).toHaveLength(1)
  })

  it('makes no query and no send in a run where a held letter was due, and comes after the newsletter\'s phases in the next', async () => {
    const who = await holder()
    later.due = true
    const first = countingDb({ log: later.order })
    await fiveMinutes(FIRST_MONDAY_8AM, { DB: first.db })
    expect(later.order.filter((line) => line.startsWith('letter sent'))).toEqual([`letter sent ${NEWSLETTER_LIST_ID}`, `letter sent ${TOURNAMENTS_LIST_ID}`])
    expect(first.ran.filter((r) => CHECK_SQL.test(r.sql))).toEqual([])
    expect(await runsOf(CHECK_JOB)).toBe(0)
    expect(mailTo(who.email)).toEqual([])

    // Five minutes on no letter is due: the check sends, and only after both letters' reads and the sweep's.
    later.due = false
    later.order.length = 0
    const second = countingDb({ log: later.order })
    await fiveMinutes(FIRST_MONDAY_805AM, { DB: second.db })
    expect(mailTo(who.email)).toHaveLength(1)
    const firstClubStatement = later.order.findIndex((line) => CHECK_SQL.test(line))
    expect(firstClubStatement).toBeGreaterThan(later.order.lastIndexOf(`letter due? ${TOURNAMENTS_LIST_ID}`))
    expect(firstClubStatement).toBeGreaterThan(lastIndexWhere(later.order, /email_campaigns/))
    expect(lastIndexWhere(later.order, /email_campaigns/)).toBeGreaterThan(-1)
  })

  it('does nothing while CLUB_KEEPERS_ON is unset', async () => {
    await holder()
    flags.keepersOn = false
    const { db, ran } = countingDb()
    await fiveMinutes(FIRST_MONDAY_8AM, { DB: db })
    expect(ran.filter((r) => CHECK_SQL.test(r.sql) || /automation_runs/.test(r.sql))).toEqual([])
    expect(emailOutbox).toEqual([])
  })

  it('with no signing key, or one too short, sends nothing, reads nothing and logs one line that names no key', async () => {
    await holder()
    for (const key of [undefined, SHORT_KEY]) {
      const lines = logLines()
      const { db, ran } = countingDb()
      await fiveMinutes(FIRST_MONDAY_8AM, { DB: db, SIGNING_SECRET: key })
      expect(lines.filter((line) => line.startsWith('club monthly check')), String(key)).toEqual([CHECK_NO_KEY_LOG])
      for (const line of lines) {
        expect(line).not.toContain(SHORT_KEY)
        expect(line).not.toContain('SIGNING_SECRET')
      }
      expect(ran.filter((r) => CHECK_SQL.test(r.sql))).toEqual([])
      vi.restoreAllMocks()
      noWaits()
    }
    expect(emailOutbox).toEqual([])
    expect(await runsOf(CHECK_JOB)).toBe(0)
  })

  it('with no signing key logs its line once a day, in the 8:00 AM run alone, and nothing before 8:00 AM or on other days', async () => {
    await holder()
    const lines = logLines()
    const noKey = (when: string) => fiveMinutes(when, { SIGNING_SECRET: undefined })
    for (const when of [FIRST_MONDAY_759AM, NEXT_DAY_8AM, SECOND_MONDAY_8AM]) await noKey(when)
    expect(lines.filter((line) => line.startsWith('club monthly check'))).toEqual([])
    // The first Monday's runs from 8:00 AM to the evening: the line comes from the 8:00 AM run, and from no other.
    for (const when of [FIRST_MONDAY_8AM, FIRST_MONDAY_805AM, FIRST_MONDAY_810AM, '2026-12-08T01:00:00Z']) await noKey(when)
    expect(lines.filter((line) => line.startsWith('club monthly check'))).toEqual([CHECK_NO_KEY_LOG])
    expect(emailOutbox).toEqual([])
  })

  it('an LCA admin\'s press while the check is due counts as the month\'s send: the timed runs skip those it sent to', async () => {
    const one = await holder()
    const pressed = await runMonthlyCheck(keyed(), new Date(FIRST_MONDAY_805AM), true, { pauseMs: 0 })
    expect(pressed).toMatchObject({ stopped: null, sent: 1 })
    expect(mailTo(one.email)).toHaveLength(1)
    // Someone who holds a seat from after the press is sent the timed check; the person the press reached is not.
    const two = await holder()
    await fiveMinutes(FIRST_MONDAY_805AM)
    await fiveMinutes(FIRST_MONDAY_810AM)
    expect(mailTo(one.email)).toHaveLength(1)
    expect(mailTo(two.email)).toHaveLength(1)
    expect(mailTo(two.email)[0].text).toContain('It comes on the first Monday of each month at 8:00 AM.')
  })

  it('a press while the check is due gives its marks back when the mail service asks it to wait, so the timed runs send', async () => {
    const one = await holder()
    const two = await holder()
    // Today's rule, the engine's rules off: a 500 is worth another try, so the press ends at its first send.
    emailBehavior.succeed = false
    emailBehavior.status = 500
    const pressed = await runMonthlyCheck(keyed(), new Date(FIRST_MONDAY_805AM), true, { pauseMs: 0 })
    expect(pressed).toMatchObject({ sent: 0, notSent: 1, notReached: 1 })
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM club_check_marks').first<{ n: number }>())!.n).toBe(0)
    emailBehavior.succeed = true
    await fiveMinutes(FIRST_MONDAY_810AM)
    expect(mailTo(one.email)).toHaveLength(1)
    expect(mailTo(two.email)).toHaveLength(1)
  })

  it('a press on another day is a copy by hand and leaves the first Monday\'s timed send as it was', async () => {
    const one = await holder()
    for (const when of ['2026-12-03T18:00:00Z', FIRST_MONDAY_759AM, NEXT_DAY_8AM]) {
      expect((await runMonthlyCheck(keyed(), new Date(when), true, { pauseMs: 0 })).sent, when).toBe(1)
    }
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM club_check_marks').first<{ n: number }>())!.n).toBe(0)
    resetHarness()
    await fiveMinutes(FIRST_MONDAY_8AM)
    expect(mailTo(one.email).map((e) => e.subject)).toEqual([CHECK_SUBJECT])
    expect(mailTo(one.email)[0].text).toContain('It comes on the first Monday of each month at 8:00 AM.')
  })

  it('a throw in the check logs one line, after the newsletter\'s phases have run', async () => {
    await holder()
    const lines = logLines()
    const { db } = countingDb({ refuse: 'board_seat_assignments', log: later.order })
    await fiveMinutes(FIRST_MONDAY_8AM, { DB: db })
    expect(lines.filter((line) => line.includes('failed'))).toEqual([
      expect.stringMatching(/^daily-emails phase "club monthly check" failed: /),
    ])
    expect(later.order).toContain(`letter due? ${NEWSLETTER_LIST_ID}`)
    expect(later.order).toContain(`letter due? ${TOURNAMENTS_LIST_ID}`)
    expect(later.order.some((line) => /email_campaigns/.test(line))).toBe(true)
    expect(emailOutbox).toEqual([])
  })
})

describe('the 14 days in the daily run', () => {
  const RUN = '2026-12-03T12:00:00Z'

  it('passes on a suggestion at 14 days and not at 13, once however many runs that day', async () => {
    const admin = await onlyAdmin()
    const due = await suggestion(RUN, 14)
    const notYet = await suggestion(RUN, 13)
    await daily(RUN)
    expect(mailTo(admin.email)).toHaveLength(1)
    expect(await escalatedAt(due)).not.toBeNull()
    expect(await escalatedAt(notYet)).toBeNull()

    await daily(RUN)
    await daily('2026-12-03T12:05:00Z')
    expect(mailTo(admin.email)).toHaveLength(1)
    expect(await runsOf(CLOCK_JOB)).toBe(1)
  })

  it('sends nothing again after an LCA admin\'s press the same morning, and passes on what the press did not', async () => {
    const admin = await onlyAdmin()
    const pressedOn = await suggestion(RUN, 15)
    const clockEnv = { ...(env as unknown as ReportClockEnv), SITE_URL: SITE }
    const press = await runReportClock(clockEnv, new Date(RUN), { pauseMs: 0, manual: true })
    expect(press.sent).toBe(1)
    const stamp = await escalatedAt(pressedOn)
    // A second suggestion falls due after the press: the daily run passes it on, and the first one alone stays as the press left it.
    const afterPress = await suggestion(RUN, 14)
    await daily(RUN)
    expect(mailTo(admin.email)).toHaveLength(2)
    expect(await escalatedAt(afterPress)).not.toBeNull()
    expect(await escalatedAt(pressedOn)).toBe(stamp)
  })

  it('is not in the five-minute run', async () => {
    const admin = await onlyAdmin()
    await suggestion(RUN, 20)
    const { db, ran } = countingDb()
    await fiveMinutes(RUN, { DB: db })
    expect(ran.filter((r) => CLOCK_SQL.test(r.sql))).toEqual([])
    expect(mailTo(admin.email)).toEqual([])
  })

  it('does nothing while CLUB_KEEPERS_ON is unset, with the mail engine\'s rules off and on', async () => {
    const admin = await onlyAdmin()
    await suggestion(RUN, 20)
    flags.keepersOn = false
    for (const listsOn of [false, true]) {
      flags.listsOn = listsOn
      const { db, ran } = countingDb()
      await daily(RUN, { DB: db })
      expect(ran.filter((r) => CLOCK_SQL.test(r.sql)), String(listsOn)).toEqual([])
    }
    expect(mailTo(admin.email)).toEqual([])
  })

  it('a throw in it logs one line, and the reminders and the rating lookups still run, with the mail engine\'s rules off and on', async () => {
    for (const listsOn of [false, true]) {
      resetHarness()
      flags.listsOn = listsOn
      vi.setSystemTime(new Date(RUN))
      const { addresses } = await paidEntrants(2)
      const lines = logLines()
      const { db, ran } = countingDb({ refuse: 'club_reports' })
      await daily(RUN, { DB: db })
      expect(lines.filter((line) => line.includes('failed')), String(listsOn)).toEqual([
        expect.stringMatching(/^daily-emails phase "club report clock" failed: /),
      ])
      for (const address of addresses) expect(mailTo(address), address).toHaveLength(1)
      expect(ran.some((r) => /SELECT id, uscf_id FROM members/.test(r.sql))).toBe(true)
      vi.restoreAllMocks()
      noWaits()
    }
  })

  it('on the free plan\'s budget takes its share after the reminders, and the rating lookups take what is left', async () => {
    flags.listsOn = true
    flags.plan = 'free'
    vi.setSystemTime(new Date(RUN))
    const admin = await onlyAdmin()
    const due = await suggestion(RUN, 14)
    await paidEntrants(5)
    for (let i = 0; i < 50; i++) {
      const uscfId = `8${String(seq).padStart(3, '0')}${String(i).padStart(4, '0')}`
      uscfBehavior.members[uscfId] = rated(1300 + i)
      await seedMember({ email: `rated-${mark()}@example.org`, uscfId })
    }
    const hosts = recordHosts()
    try {
      await daily(RUN)
    } finally {
      hosts.stop()
    }
    // 5 reminders and 1 email of the 14 days, then 39 lookups: 45 outside calls, as before the clock came in.
    expect(mailTo(admin.email)).toHaveLength(1)
    expect(await escalatedAt(due)).not.toBeNull()
    expect(hosts.hosts.filter((h) => h === MAIL_HOST)).toHaveLength(6)
    expect(hosts.hosts.filter((h) => h === 'ratings-api.uschess.org')).toHaveLength(39)
    expect(hosts.hosts).toHaveLength(45)
  })

  it('on the free plan\'s budget waits for the next daily run when the reminders left less than its bound', async () => {
    flags.listsOn = true
    flags.plan = 'free'
    vi.setSystemTime(new Date(RUN))
    const admin = await onlyAdmin()
    const due = await suggestion(RUN, 14)
    await paidEntrants(30)
    const lines = logLines()
    // The first send of each of the first 6 rows is answered 429 once and sent again: 25 claims and 31 sends, so 14
    // outside calls are left, more than the clock's 10 emails and fewer than the 15 it waits for.
    const throttle = throttleMail((call) => call % 2 === 1 && call <= 11)
    const { db, ran } = countingDb()
    try {
      await daily(RUN, { DB: db })
    } finally {
      throttle.stop()
    }
    expect(throttle.mail()).toHaveLength(31)
    expect(lines.filter((line) => line === CLOCK_WAITS_LOG)).toHaveLength(1)
    expect(ran.filter((r) => CLOCK_SQL.test(r.sql))).toEqual([])
    expect(mailTo(admin.email)).toEqual([])
    expect(await escalatedAt(due)).toBeNull()
    expect(throttle.calls.length).toBeLessThanOrEqual(45)
  })

  it('on the free plan\'s budget writes no line about waiting while CLUB_KEEPERS_ON is unset', async () => {
    flags.listsOn = true
    flags.plan = 'free'
    flags.keepersOn = false
    vi.setSystemTime(new Date(RUN))
    await paidEntrants(30)
    const lines = logLines()
    const throttle = throttleMail((call) => call % 2 === 1 && call <= 11)
    try {
      await daily(RUN)
    } finally {
      throttle.stop()
    }
    expect(throttle.mail()).toHaveLength(31)
    expect(lines.filter((line) => line.startsWith('club report clock'))).toEqual([])
  })
})
