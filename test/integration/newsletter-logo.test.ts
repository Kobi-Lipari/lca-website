// test/integration/newsletter-logo.test.ts
//
// The newsletter's "Add the official LCA logo" (migration 0086), through the
// real handlers and the real worker, on the D1 database every integration
// test builds from the migrations. The switches are read through getters on
// the mocked functions/utils/mail/switches. Nothing here reaches an outside
// service: the harness answers the sign-in service and stands in for the
// mail service.
// - On, as every newsletter is unless a person turns it off: a letter that
//   never named it reads with no logo key and its row holds nothing; the
//   test, Send now and a scheduled send each draw the logo once, and the
//   campaign's look holds 'logo' true.
// - Turned off: stored as 0 and read back as false; a save that does not
//   name it keeps it; true turns it on again. The test, Send now and a
//   scheduled send draw no logo, and the campaign's look holds the keys it
//   held before the logo.
// - A tournament announcement never stores it.
// Every name, address and word here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TOURNAMENTS_LIST_ID } from '../../domain/mail/lists'
import { LOGO_ALT } from '../../domain/mail/newsletterLayout'
import { onRequestGet as issueGet, onRequestPut as issuePut } from '../../functions/api/admin/mail/newsletter/issue'
import { onRequestPost as schedulePost } from '../../functions/api/admin/mail/newsletter/issue/schedule'
import { onRequestPost as sendPost } from '../../functions/api/admin/mail/newsletter/issue/send'
import { onRequestPost as testPost } from '../../functions/api/admin/mail/newsletter/test'
import worker from '../../workers/daily-emails/src/index'
import { seedMember } from './factories'
import { emailOutbox, flushWaitUntil, invoke, resetHarness } from './harness'
import { bindings } from './mailRuns'

const flags = vi.hoisted(() => ({ tournamentsOn: false, pageOn: true, sendOn: true, listsOn: true, laterOn: true, sender: 'ses', plan: 'paid', complaintStops: true }))
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_TOURNAMENTS_ON() {
      return flags.tournamentsOn
    },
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

const FIVE_MINUTES = { cron: '*/5 * * * *' } as ScheduledController
const MONTH = 'January 2027'
const SUBJECT = 'Sample logo subject'
const LETTER = '<h2>Sample heading one</h2><p>Example words for a sample letter.</p>'
const LOGO = '/email-logo.jpg'
/** Next year's January 4, a day always to come, so the schedule endpoint takes it; the case then moves send_at itself. */
const DAY = `${new Date().getUTCFullYear() + 1}-01-04`

let seq = 0
const address = (name: string) => `${name}-${++seq}@logo.test.lca`

const rowOf = async (id: string) => (await env.DB.prepare('SELECT * FROM newsletter_issues WHERE id = ?').bind(id).first<Row>())!
const campaigns = async () => (await env.DB.prepare('SELECT * FROM email_campaigns ORDER BY rowid').all<Row>()).results
const letterMail = () => emailOutbox.filter((e) => e.subject === SUBJECT)
const logosIn = (html: string) => html.split(`${LOGO}"`).length - 1
/** The worker's five-minute run, after the send's own work in the background has finished, so no send outlives its case. */
const fiveMinuteRun = async () => {
  await flushWaitUntil()
  await worker.scheduled(FIVE_MINUTES, bindings)
  await flushWaitUntil()
}

/** A save through the page's own PUT: the first when `letter` is null, with `logo` named only when given. */
async function save(as: string, letter: { id: string; version: number } | null, logo?: boolean, path?: string) {
  const body = { id: letter?.id ?? null, version: letter?.version ?? 0, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: LETTER, ...(logo === undefined ? {} : { logo }) }
  const res = await invoke(issuePut, { method: 'PUT', as, body, ...(path ? { path } : {}) })
  expect(res.status, JSON.stringify(await res.json())).toBe(200)
  const answer = await res.json<{ id: string; version: number }>()
  return { id: answer.id, version: answer.version }
}

const openLetter = async (as: string) => (await (await invoke(issueGet, { method: 'GET', as })).json<{ issue: Row | null }>()).issue

async function people() {
  const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: address('one') })
  await seedMember({ fullName: 'Player Two', email: address('two') })
  return { admin }
}

beforeEach(async () => {
  resetHarness()
  Object.assign(flags, { tournamentsOn: false, pageOn: true, sendOn: true, listsOn: true, laterOn: true, sender: 'ses', plan: 'paid', complaintStops: true })
  for (const table of ['newsletter_issues', 'email_campaign_recipients', 'email_campaigns', 'mail_list_choices', 'mail_contacts', 'mail_do_not_send', 'automation_runs']) {
    await env.DB.prepare(`DELETE FROM ${table}`).run()
  }
})

describe('on, as every newsletter is unless a person turns it off', () => {
  it('reads with no logo key and stores nothing for a letter that never named it', async () => {
    const { admin } = await people()
    const letter = await save(admin, null)
    expect((await rowOf(letter.id)).show_logo).toBeNull()
    const issue = await openLetter(admin)
    expect(Object.keys(issue!).sort()).toEqual(['bodyHtml', 'createdAt', 'id', 'monthLabel', 'preheader', 'subject', 'updatedAt', 'version'])
  })

  it('draws the logo once in the test, and Send now carries it into the look and the email', async () => {
    const { admin } = await people()
    const letter = await save(admin, null)
    const test = await invoke(testPost, { method: 'POST', as: admin, body: { issueId: letter.id, version: letter.version } })
    expect(test.status).toBe(200)
    expect(logosIn(emailOutbox[0].html)).toBe(1)
    expect(emailOutbox[0].html).toContain(`alt="${LOGO_ALT}"`)

    const sent = await invoke(sendPost, { method: 'POST', as: admin, body: { issueId: letter.id, version: letter.version } })
    expect(sent.status, JSON.stringify(await sent.json())).toBe(201)
    const filter = JSON.parse(String((await campaigns())[0].filter_json)) as Row
    expect(Object.keys(filter).sort()).toEqual(['linkCheck', 'list', 'logo', 'look', 'month', 'preheader'])
    expect(filter.logo).toBe(true)
    await fiveMinuteRun()
    expect(letterMail().length).toBeGreaterThanOrEqual(1)
    for (const mail of letterMail()) expect(logosIn(mail.html)).toBe(1)
  })

  it('goes with a scheduled letter that never named it: the worker\'s send draws it', async () => {
    const { admin } = await people()
    const letter = await save(admin, null)
    const timed = await invoke(schedulePost, { method: 'POST', as: admin, body: { issueId: letter.id, version: letter.version, day: DAY, time: '09:00' } })
    expect(timed.status, JSON.stringify(await timed.json())).toBe(200)
    await env.DB.prepare(`UPDATE newsletter_issues SET send_at = strftime('%Y-%m-%d %H:%M:00', 'now', '-1 minutes') WHERE id = ?`).bind(letter.id).run()
    await fiveMinuteRun()
    const made = await campaigns()
    expect(made).toHaveLength(1)
    expect((JSON.parse(String(made[0].filter_json)) as Row).logo).toBe(true)
    expect(letterMail().length).toBeGreaterThanOrEqual(1)
    for (const mail of letterMail()) expect(logosIn(mail.html)).toBe(1)
  })
})

describe('turned off by a person', () => {
  it('is stored as 0 and read back as false; a save that does not name it keeps it; true turns it on again', async () => {
    const { admin } = await people()
    let letter = await save(admin, null, false)
    expect((await rowOf(letter.id)).show_logo).toBe(0)
    expect((await openLetter(admin))!.logo).toBe(false)

    letter = await save(admin, letter)
    expect((await rowOf(letter.id)).show_logo).toBe(0)
    expect((await openLetter(admin))!.logo).toBe(false)

    letter = await save(admin, letter, true)
    expect((await rowOf(letter.id)).show_logo).toBe(1)
    expect(Object.keys((await openLetter(admin))!)).not.toContain('logo')

    letter = await save(admin, letter, false)
    expect((await rowOf(letter.id)).show_logo).toBe(0)
    expect((await openLetter(admin))!.logo).toBe(false)
  })

  it('draws no logo in the test, and Send now makes the look of before and an email with no logo', async () => {
    const { admin } = await people()
    const letter = await save(admin, null, false)
    const test = await invoke(testPost, { method: 'POST', as: admin, body: { issueId: letter.id, version: letter.version } })
    expect(test.status).toBe(200)
    expect(emailOutbox).toHaveLength(1)
    expect(emailOutbox[0].html).not.toContain(LOGO)
    expect(emailOutbox[0].html).not.toContain(LOGO_ALT)

    const sent = await invoke(sendPost, { method: 'POST', as: admin, body: { issueId: letter.id, version: letter.version } })
    expect(sent.status, JSON.stringify(await sent.json())).toBe(201)
    const filter = JSON.parse(String((await campaigns())[0].filter_json)) as Row
    expect(Object.keys(filter).sort()).toEqual(['linkCheck', 'list', 'look', 'month', 'preheader'])
    await fiveMinuteRun()
    expect(letterMail().length).toBeGreaterThanOrEqual(1)
    for (const mail of letterMail()) expect(mail.html).not.toContain(LOGO)
  })

  it('a scheduled letter with it off sends with no logo', async () => {
    const { admin } = await people()
    const letter = await save(admin, null, false)
    const timed = await invoke(schedulePost, { method: 'POST', as: admin, body: { issueId: letter.id, version: letter.version, day: DAY, time: '09:00' } })
    expect(timed.status).toBe(200)
    await env.DB.prepare(`UPDATE newsletter_issues SET send_at = strftime('%Y-%m-%d %H:%M:00', 'now', '-1 minutes') WHERE id = ?`).bind(letter.id).run()
    await fiveMinuteRun()
    const made = await campaigns()
    expect(made).toHaveLength(1)
    expect(Object.keys(JSON.parse(String(made[0].filter_json)) as Row)).not.toContain('logo')
    expect(letterMail().length).toBeGreaterThanOrEqual(1)
    for (const mail of letterMail()) expect(mail.html).not.toContain(LOGO)
  })
})

describe('a tournament announcement', () => {
  it('never stores the choice', async () => {
    flags.tournamentsOn = true
    const { admin } = await people()
    const res = await invoke(issuePut, {
      method: 'PUT',
      as: admin,
      path: '/api/admin/mail/newsletter/issue?kind=tournament',
      body: { id: null, version: 0, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: LETTER, logo: true },
    })
    expect(res.status, JSON.stringify(await res.json())).toBe(200)
    const row = await env.DB.prepare('SELECT show_logo FROM newsletter_issues WHERE list_id = ?').bind(TOURNAMENTS_LIST_ID).first<Row>()
    expect(row).not.toBeNull()
    expect(row!.show_logo).toBeNull()
  })
})
