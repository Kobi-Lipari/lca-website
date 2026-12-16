// test/integration/newsletter-kinds.test.ts
//
// WS16 part 3, change A (decision 96): the Newsletter page's nine endpoints,
// the engine's list helpers and the scheduled-jobs worker serve either kind
// of letter, the newsletter or a club tournament announcement (LCA
// tournament email, lca-tournaments), on the same endpoints, by ?kind=.
// Through the real handlers, guard, batches and worker on the D1 database
// every integration test builds from the migrations. MAIL_TOURNAMENTS_ON
// and the mail module's other constants are read through getters on the
// mocked functions/utils/mail/switches, set before every case. Nothing here
// reaches an outside service: the harness stands in for the mail service.
//
// - (a) the kind: no kind is the newsletter, as before; a kind not known is
//   400 in words on every method, nothing written.
// - (b) the switch off: ?kind=tournament is 404 on every method, nothing
//   written; the email choices page shows the tournament list only to a
//   person who holds a choice on it.
// - (c) the switch on: each kind keeps its own open letter, last letters
//   and templates; a letter of one kind is not found under the other.
// - (d) the audience: the tournament list's is the newsletter's (active
//   members), widened the same way; an "out" on one list never stops the
//   other, both ways; leaving a sending list leaves that list's alone.
// - (e) the sender guard: with no sender written for LCA tournament email
//   (taken away through the mocked domain/mail/addresses, since change C
//   writes one), the tab's send, the test (both forms), Send now and a time
//   given are refused in words, with nothing sent and nothing written.
// - (f) the worker: the later phase runs for each list whose switch is on,
//   the tournament list under five_minute:tournament_later; a due
//   announcement with no sender (taken away as in (e)) waits and sends
//   nothing; a hold names the announcement; one list's failure never stops
//   the other's run.
// - (i) the list as it now is, with its sender (change C): the tab's send
//   and a test to a typed address refuse the tournament kind in words; a
//   test, Send now and a time given refuse a letter with no event.
// - (g) the email choices page with the switch on: the tournament list
//   shown to everyone in its audience, and turned off on its own.
// Every name, address and word here is made up.
import { env } from 'cloudflare:test'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  LETTER_KIND_LISTS,
  NO_SENDER_HELD_WORDS,
  NO_SENDER_SCHEDULE_WORDS,
  NO_SENDER_WAITING_WORDS,
  NO_SENDER_WORDS,
  TOURNAMENT_FROM_PAGE_WORDS,
  UNKNOWN_KIND_WORDS,
} from '../../domain/mail/letterKinds'
import { TEST_NO_EVENT_WORDS } from '../../domain/mail/eventFacts'
import { NEWSLETTER_LIST_ID, TOURNAMENTS_LIST_ID } from '../../domain/mail/lists'
import { ANNOUNCEMENT_HELD_WORDS, GIVE_UP_HOURS, HELD_WORDS, announcementRefusalWords } from '../../domain/mail/sendLater'
import type { Env } from '../../functions/types'
import { onRequestGet as newsletterGet, onRequestPost as newsletterPost } from '../../functions/api/admin/mail/newsletter'
import { onRequestGet as issueGet, onRequestPut as issuePut } from '../../functions/api/admin/mail/newsletter/issue'
import { onRequestDelete as unschedule, onRequestPost as schedulePost } from '../../functions/api/admin/mail/newsletter/issue/schedule'
import { onRequestPost as sendPost } from '../../functions/api/admin/mail/newsletter/issue/send'
import { onRequestGet as eventsGet, onRequestPost as startPost } from '../../functions/api/admin/mail/newsletter/issue/start'
import { onRequestGet as issuesGet } from '../../functions/api/admin/mail/newsletter/issues'
import { onRequestPost as stopPost } from '../../functions/api/admin/mail/newsletter/stop'
import {
  onRequestDelete as templatesDelete,
  onRequestGet as templatesGet,
  onRequestPost as templatesPost,
  onRequestPut as templatesPut,
} from '../../functions/api/admin/mail/newsletter/templates'
import { onRequestPost as testPost } from '../../functions/api/admin/mail/newsletter/test'
import { onRequestDelete as memberDelete } from '../../functions/api/admin/members/[id]'
import { onRequestGet as preferencesGet, onRequestPatch as preferencesPatch } from '../../functions/api/mail/preferences/[token]'
import { LATER_JOB, TOURNAMENT_LATER_JOB, sendDueLetter } from '../../functions/utils/mail/later'
import { newsletterMailers } from '../../functions/utils/mail/listMailers'
import { linkKeyCheck, signLink } from '../../functions/utils/mail/links'
import {
  createListCampaign,
  inListAudience,
  leaveSendingList,
  leaveSendingNewsletter,
  listCounts,
  newsletterCounts,
} from '../../functions/utils/mail/lists'
import worker from '../../workers/daily-emails/src/index'
import { seedMember, seedMailContact, seedPresident, seedTournament } from './factories'
import { emailOutbox, invoke, resetHarness } from './harness'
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

// LCA tournament email has its sender since change C. The cases written for a list with no sender take it away here,
// through the module's own object changed in place, so change A's guard stays covered.
const senders = vi.hoisted(() => ({ list: {} as Record<string, unknown>, real: undefined as unknown }))
vi.mock('../../domain/mail/addresses', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../domain/mail/addresses')>()
  senders.list = { ...real.LIST_SENDERS }
  senders.real = real.LIST_SENDERS['lca-tournaments']
  return { ...real, LIST_SENDERS: senders.list }
})
function setSender(on: boolean) {
  if (on) senders.list['lca-tournaments'] = senders.real
  else delete senders.list['lca-tournaments']
}

type Row = Record<string, unknown>
type Handler = Parameters<typeof invoke>[0]

const FIVE_MINUTES = { cron: '*/5 * * * *' } as ScheduledController
const MONTH = 'January 2027'
const SUBJECT = 'Sample Winter Open'
const LETTER = '<h2>Sample heading one</h2><p>Example words for a sample letter.</p>'
const ANNOUNCEMENT = '<h2>Sample Winter Open</h2><p>Example words for a sample announcement.</p>'
const DAY = `${new Date().getUTCFullYear() + 1}-01-04`
const MAIL_TABLES = ['newsletter_issues', 'email_campaign_recipients', 'email_campaigns', 'mail_list_choices', 'mail_contacts', 'mail_do_not_send', 'admin_audit_log', 'automation_runs']

let seq = 0
const address = (name: string) => `${name}-${++seq}@kinds.test.lca`
const at = (path: string, kind?: string) => (kind === undefined ? path : `${path}?kind=${encodeURIComponent(kind)}`)
const NEWSLETTER = '/api/admin/mail/newsletter'

const rowOf = async (id: string) => (await env.DB.prepare('SELECT * FROM newsletter_issues WHERE id = ?').bind(id).first<Row>())!
const campaigns = async () => (await env.DB.prepare('SELECT * FROM email_campaigns ORDER BY rowid').all<Row>()).results
const runs = async () => (await env.DB.prepare('SELECT job, outcome, detail FROM automation_runs ORDER BY id').all<Row>()).results
const fiveMinuteRun = () => worker.scheduled(FIVE_MINUTES, bindings)

/** Every row of the mail tables, to show that a call wrote nothing. */
async function mailTables(): Promise<Record<string, unknown[]>> {
  const out: Record<string, unknown[]> = {}
  for (const table of MAIL_TABLES) out[table] = (await env.DB.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all()).results
  return out
}

/** A letter of a kind saved through the page's own PUT; the kind left out for the newsletter. */
async function savedLetter(as: string, kind?: string, bodyHtml = kind === 'tournament' ? ANNOUNCEMENT : LETTER) {
  const body = { id: null, version: 0, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml }
  const saved = await invoke(issuePut, { method: 'PUT', as, body, path: at(`${NEWSLETTER}/issue`, kind) })
  expect(saved.status).toBe(200)
  return saved.json<{ id: string; version: number }>()
}

/**
 * A letter of a kind due now: saved through the page, then given a time `minutesAgo` in the past (or, negative, that many
 * minutes ahead) by its row, as the
 * schedule endpoint would write it, since no time can be given to a list with no sender.
 */
async function dueLetter(as: string, kind: 'newsletter' | 'tournament', minutesAgo = 1) {
  // Saved with the switch on, as a letter written before the switch was turned off again would be.
  const on = flags.tournamentsOn
  flags.tournamentsOn = true
  const letter = await savedLetter(as, kind === 'newsletter' ? undefined : kind).finally(() => {
    flags.tournamentsOn = on
  })
  const check = await linkKeyCheck((env as unknown as Env).MAIL_LINK_SECRET as string)
  await env.DB.prepare(
    `UPDATE newsletter_issues
        SET send_at = strftime('%Y-%m-%d %H:%M:00', 'now', ?2), scheduled_by = ?3, scheduled_at = datetime('now', '-1 day'), link_check = ?4,
            send_choice = '{"alsoEnded":false,"extras":[]}', version = version + 1
      WHERE id = ?1`,
  )
    .bind(letter.id, minutesAgo >= 0 ? `-${minutesAgo} minutes` : `+${-minutesAgo} minutes`, as, check)
    .run()
  const row = await rowOf(letter.id)
  return { id: letter.id, version: Number(row.version), sendAt: String(row.send_at) }
}

/** The people: an LCA admin who sends, the president, and two plain members on the lists' audience. */
async function people() {
  const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: address('one') })
  const president = await seedMember({ fullName: 'Player Two', role: 'lca_observer', email: address('two') })
  await seedPresident(president)
  const reader = address('reader')
  await seedMember({ fullName: 'Player Three', email: reader })
  return { admin, president, reader }
}

/** Every method of the nine endpoints, each with a body it would take, as [name, handler, method, path, body]. */
function everyMethod(letter: { id: string; version: number }): Array<[string, Handler, string, string, unknown]> {
  const issue = { issueId: letter.id, version: letter.version }
  return [
    ['GET newsletter', newsletterGet, 'GET', NEWSLETTER, undefined],
    ['POST newsletter', newsletterPost, 'POST', NEWSLETTER, { subject: SUBJECT, bodyHtml: LETTER }],
    ['GET templates', templatesGet, 'GET', `${NEWSLETTER}/templates`, undefined],
    ['POST templates', templatesPost, 'POST', `${NEWSLETTER}/templates`, { name: 'Sample template', bodyHtml: LETTER }],
    ['PUT templates', templatesPut, 'PUT', `${NEWSLETTER}/templates`, { id: 'tpl-none', version: 1, name: 'Sample name' }],
    ['DELETE templates', templatesDelete, 'DELETE', `${NEWSLETTER}/templates`, { id: 'tpl-none', version: 1 }],
    ['GET issue', issueGet, 'GET', `${NEWSLETTER}/issue`, undefined],
    ['PUT issue', issuePut, 'PUT', `${NEWSLETTER}/issue`, { id: null, version: 0, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: LETTER }],
    ['POST test', testPost, 'POST', `${NEWSLETTER}/test`, { to: address('test'), subject: SUBJECT, bodyHtml: LETTER }],
    ['POST test of a letter', testPost, 'POST', `${NEWSLETTER}/test`, issue],
    ['POST stop', stopPost, 'POST', `${NEWSLETTER}/stop`, undefined],
    ['GET issues', issuesGet, 'GET', `${NEWSLETTER}/issues`, undefined],
    ['POST schedule', schedulePost, 'POST', `${NEWSLETTER}/issue/schedule`, { ...issue, day: DAY, time: '09:00' }],
    ['DELETE schedule', unschedule, 'DELETE', `${NEWSLETTER}/issue/schedule`, issue],
    ['POST send', sendPost, 'POST', `${NEWSLETTER}/issue/send`, issue],
    ['POST send, count only', sendPost, 'POST', `${NEWSLETTER}/issue/send`, { ...issue, countOnly: true }],
    ['POST start', startPost, 'POST', `${NEWSLETTER}/issue/start`, { from: 'blank', monthLabel: MONTH }],
    // Change D: the events one may announce, on the start's own handler.
    ['GET start, the events', eventsGet, 'GET', `${NEWSLETTER}/issue/start`, undefined],
  ]
}

beforeEach(async () => {
  resetHarness()
  Object.assign(flags, { tournamentsOn: false, pageOn: true, sendOn: true, listsOn: true, laterOn: true, sender: 'ses', plan: 'paid', complaintStops: true })
  setSender(true)
  for (const table of MAIL_TABLES) await env.DB.prepare(`DELETE FROM ${table}`).run()
  await env.DB.prepare(`DELETE FROM newsletter_issues`).run()
  await env.DB.prepare(`DELETE FROM board_seat_assignments`).run()
  await env.DB.prepare(`DELETE FROM board_members WHERE id LIKE 'seat-%'`).run()
  // Earlier cases' members leave the audience, so each case counts its own.
  await env.DB.prepare(`UPDATE members SET role = 'member' WHERE role = 'lca_admin'`).run()
  await env.DB.prepare(`UPDATE members SET membership_status = 'expired' WHERE email LIKE '%@kinds.test.lca'`).run()
})

describe('(a) the kind', () => {
  it('no kind is the newsletter, and ?kind=newsletter the same, as before', async () => {
    const { admin } = await people()
    const letter = await savedLetter(admin)
    for (const kind of [undefined, 'newsletter']) {
      const read = await invoke(issueGet, { as: admin, path: at(`${NEWSLETTER}/issue`, kind) })
      expect(read.status).toBe(200)
      expect((await read.json<{ issue: { id: string } }>()).issue.id).toBe(letter.id)
      const summary = await (await invoke(newsletterGet, { as: admin, path: at(NEWSLETTER, kind) })).json<{ list: { id: string } }>()
      expect(summary.list.id).toBe(NEWSLETTER_LIST_ID)
    }
    expect((await rowOf(letter.id)).list_id).toBe(NEWSLETTER_LIST_ID)
  })

  it('a kind not known is 400 in words on every method, with the switch on or off, and nothing is written', async () => {
    const { admin } = await people()
    const letter = await savedLetter(admin)
    const before = await mailTables()
    for (const on of [false, true]) {
      flags.tournamentsOn = on
      for (const kind of ['tournaments', 'Tournament', '', 'lca-tournaments', 'club']) {
        for (const [name, handler, method, path, body] of everyMethod(letter)) {
          const res = await invoke(handler, { method, as: admin, path: at(path, kind), body })
          expect(res.status, `${name} ?kind=${kind}`).toBe(400)
          expect(await res.json(), `${name} ?kind=${kind}`).toEqual({ error: UNKNOWN_KIND_WORDS })
        }
      }
    }
    expect(await mailTables()).toEqual(before)
    expect(emailOutbox).toEqual([])
  })

  it('two kinds named at once are refused as a kind not known', async () => {
    const { admin } = await people()
    const res = await invoke(issueGet, { as: admin, path: `${NEWSLETTER}/issue?kind=newsletter&kind=tournament` })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: UNKNOWN_KIND_WORDS })
  })

  it('a signed-out caller meets the guard first on the three endpoints that ask it first, whatever the kind', async () => {
    for (const handler of [newsletterGet, testPost, stopPost]) {
      for (const kind of ['tournament', 'nonsense']) {
        const get = handler === newsletterGet
        const res = await invoke(handler, { method: get ? 'GET' : 'POST', path: at(NEWSLETTER, kind), body: get ? undefined : {} })
        expect(res.status).toBe(401)
      }
    }
  })
})

describe('(b) the switch off', () => {
  it('?kind=tournament is 404 on every method, before anything is written or sent', async () => {
    const { admin } = await people()
    const letter = await savedLetter(admin)
    const before = await mailTables()
    for (const [name, handler, method, path, body] of everyMethod(letter)) {
      const res = await invoke(handler, { method, as: admin, path: at(path, 'tournament'), body })
      expect(res.status, name).toBe(404)
      expect(await res.json(), name).toEqual({ error: 'Not found' })
    }
    expect(await mailTables()).toEqual(before)
    expect(emailOutbox).toEqual([])
  })

  it('the worker runs no tournament phase: a due announcement is left as it is, and no run is recorded for it', async () => {
    const { admin } = await people()
    const due = await dueLetter(admin, 'tournament')
    const before = await rowOf(due.id)
    await fiveMinuteRun()
    expect(await rowOf(due.id)).toEqual(before)
    expect(await campaigns()).toEqual([])
    expect(await runs()).toEqual([])
    expect(emailOutbox).toEqual([])
  })
})

describe('(c) the switch on: each kind its own letters', () => {
  beforeEach(() => {
    flags.tournamentsOn = true
  })

  it('the summary names the tournament list, its From line since change C, and its own counts', async () => {
    const { admin } = await people()
    const res = await invoke(newsletterGet, { as: admin, path: at(NEWSLETTER, 'tournament') })
    expect(res.status).toBe(200)
    const body = await res.json<{ list: { id: string; name: string }; from: string; summary: { recent: unknown[]; willGet: number } }>()
    expect(body.list).toEqual({ id: TOURNAMENTS_LIST_ID, name: 'LCA tournament email' })
    expect(body.from).toBe('LCA Tournaments <tournaments@news.louisianachess.org>')
    expect(body.summary.recent).toEqual([])
    expect(body.summary.willGet).toBe((await newsletterCounts(env.DB)).willGet)
  })

  it('each kind keeps its own open letter, read and saved, and one kind\'s letter is not found under the other', async () => {
    const { admin } = await people()
    const news = await savedLetter(admin)
    const tour = await savedLetter(admin, 'tournament')
    expect((await rowOf(news.id)).list_id).toBe(NEWSLETTER_LIST_ID)
    expect((await rowOf(tour.id)).list_id).toBe(TOURNAMENTS_LIST_ID)
    const read = async (kind?: string) => (await (await invoke(issueGet, { as: admin, path: at(`${NEWSLETTER}/issue`, kind) })).json<{ issue: { id: string } }>()).issue.id
    expect(await read()).toBe(news.id)
    expect(await read('tournament')).toBe(tour.id)
    // The tournament letter saved under the newsletter's kind is not found, and the other way round.
    const save = (id: string, version: number, kind?: string) =>
      invoke(issuePut, { method: 'PUT', as: admin, path: at(`${NEWSLETTER}/issue`, kind), body: { id, version, monthLabel: MONTH, subject: 'Other', preheader: '', bodyHtml: LETTER } })
    expect((await save(tour.id, tour.version)).status).toBe(404)
    expect((await save(news.id, news.version, 'tournament')).status).toBe(404)
    expect((await save(tour.id, tour.version, 'tournament')).status).toBe(200)
  })

  it('a start sets aside only its own kind\'s letter, and the last letters are listed by kind', async () => {
    const { admin } = await people()
    const news = await savedLetter(admin)
    const tour = await savedLetter(admin, 'tournament')
    // Since change B an announcement is started for an event: one of LCA's own, with no club.
    const event = await seedTournament({ name: 'Sample Winter Open', date: `${new Date().getUTCFullYear() + 1}-02-06`, clubId: null })
    const started = await invoke(startPost, {
      method: 'POST',
      as: admin,
      path: at(`${NEWSLETTER}/issue/start`, 'tournament'),
      body: { from: 'blank', monthLabel: 'February 2027', event: { kind: 'tournament', id: event } },
    })
    expect(started.status).toBe(201)
    expect((await rowOf(tour.id)).set_aside_at).not.toBeNull()
    expect((await rowOf(news.id)).set_aside_at).toBeNull()
    const ids = async (kind?: string) => (await (await invoke(issuesGet, { as: admin, path: at(`${NEWSLETTER}/issues`, kind) })).json<{ issues: Array<{ issueId: string | null }> }>()).issues.map((i) => i.issueId)
    expect(await ids()).not.toContain(tour.id)
    const tournamentIds = await ids('tournament')
    expect(tournamentIds).toContain(tour.id)
    expect(tournamentIds).not.toContain(news.id)
  })

  it('templates are kept by kind: saved, listed, renamed and removed under their own kind alone', async () => {
    const { admin } = await people()
    const saved = await invoke(templatesPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/templates`, 'tournament'), body: { name: 'Sample template', bodyHtml: ANNOUNCEMENT } })
    expect(saved.status).toBe(201)
    const template = (await saved.json<{ template: { id: string; version: number } }>()).template
    const names = async (kind?: string) => (await (await invoke(templatesGet, { as: admin, path: at(`${NEWSLETTER}/templates`, kind) })).json<{ templates: Array<{ id: string }> }>()).templates.map((t) => t.id)
    expect(await names('tournament')).toEqual([template.id])
    expect(await names()).toEqual([])
    const rename = (kind?: string) => invoke(templatesPut, { method: 'PUT', as: admin, path: at(`${NEWSLETTER}/templates`, kind), body: { id: template.id, version: template.version, name: 'Other name' } })
    expect((await rename()).status).toBe(404)
    expect((await rename('tournament')).status).toBe(200)
  })
})

describe('(d) the audience and the outs', () => {
  it('the tournament list\'s audience is the newsletter\'s: active members, once each, no past member unless widened', async () => {
    await people()
    const past = address('past')
    await seedMember({ fullName: 'Player Five', email: past, membershipStatus: 'expired' })
    expect(await inListAudience(env.DB, TOURNAMENTS_LIST_ID, past)).toBe(false)
    const news = await listCounts(env.DB, NEWSLETTER_LIST_ID)
    const tour = await listCounts(env.DB, TOURNAMENTS_LIST_ID)
    expect(tour).toEqual(news)
    expect(tour.addresses).toBeGreaterThan(0)
    // Widened the same ways: the past member and a typed address come in, as on the newsletter.
    const choice = { alsoEnded: true, extras: [address('typed')] }
    const wide = await listCounts(env.DB, TOURNAMENTS_LIST_ID, choice)
    expect(wide.willGet).toBeGreaterThanOrEqual(tour.willGet + 2)
    expect(wide).toEqual(await listCounts(env.DB, NEWSLETTER_LIST_ID, choice))
    expect((await listCounts(env.DB, TOURNAMENTS_LIST_ID, { alsoEnded: false, extras: choice.extras })).willGet).toBe(tour.willGet + 1)
  })

  it('an "out" on the newsletter never stops tournament email, and an "out" on tournament email never stops the newsletter', async () => {
    const { admin, reader } = await people()
    const other = address('other')
    await seedMember({ fullName: 'Player Six', email: other })
    await seedMailContact({ address: reader, choices: { [NEWSLETTER_LIST_ID]: { choice: 'out' } } })
    await seedMailContact({ address: other, choices: { [TOURNAMENTS_LIST_ID]: { choice: 'out' } } })
    const news = await listCounts(env.DB, NEWSLETTER_LIST_ID)
    const tour = await listCounts(env.DB, TOURNAMENTS_LIST_ID)
    expect(news.turnedOff).toBe(1)
    expect(tour.turnedOff).toBe(1)
    expect(news.willGet).toBe(tour.willGet)
    // Who gets each send: the reader is on tournament email alone, the other on the newsletter alone.
    const made = async (listId: string) => {
      await env.DB.prepare(`DELETE FROM email_campaign_recipients`).run()
      await env.DB.prepare(`DELETE FROM email_campaigns`).run()
      const sent = await createListCampaign(env.DB, { listId, subject: SUBJECT, bodyHtml: LETTER, createdBy: admin, linkCheck: 'x' })
      expect(sent).not.toBeNull()
      return (await env.DB.prepare('SELECT email FROM email_campaign_recipients ORDER BY email').all<{ email: string }>()).results.map((r) => r.email)
    }
    const toNews = await made(NEWSLETTER_LIST_ID)
    expect(toNews).toContain(other)
    expect(toNews).not.toContain(reader)
    const toTour = await made(TOURNAMENTS_LIST_ID)
    expect(toTour).toContain(reader)
    expect(toTour).not.toContain(other)
  })

  it('leaving a sending list takes the address out of that list\'s send alone, and the newsletter\'s wrapper is the newsletter\'s', async () => {
    const { admin, reader } = await people()
    await createListCampaign(env.DB, { listId: TOURNAMENTS_LIST_ID, subject: SUBJECT, bodyHtml: ANNOUNCEMENT, createdBy: admin, linkCheck: 'x' })
    const rowsFor = async () =>
      (await env.DB.prepare('SELECT c.list_id AS list FROM email_campaign_recipients r JOIN email_campaigns c ON c.id = r.campaign_id WHERE r.email = ?').bind(reader).all<{ list: string }>()).results
    expect(await rowsFor()).toEqual([{ list: TOURNAMENTS_LIST_ID }])
    // The account leaves the audience (its membership ends), as the member delete leaves it.
    await env.DB.prepare(`UPDATE members SET membership_status = 'expired' WHERE email = ?`).bind(reader).run()
    await env.DB.batch(leaveSendingNewsletter(env.DB, reader))
    expect(await rowsFor()).toEqual([{ list: TOURNAMENTS_LIST_ID }])
    await env.DB.batch(leaveSendingList(env.DB, reader, TOURNAMENTS_LIST_ID))
    expect(await rowsFor()).toEqual([])
    const sent = (await campaigns())[0]
    expect(sent.skipped_count).toBe(1)
    expect(sent.total_recipients).toBe((await env.DB.prepare('SELECT COUNT(*) AS n FROM email_campaign_recipients').first<{ n: number }>())!.n)
  })

  it('the Send\'s count for a tournament letter is the tournament list\'s, and writes nothing', async () => {
    flags.tournamentsOn = true
    const { admin, reader } = await people()
    await seedMailContact({ address: reader, choices: { [TOURNAMENTS_LIST_ID]: { choice: 'out' } } })
    const tour = await savedLetter(admin, 'tournament')
    const before = await mailTables()
    const res = await invoke(sendPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/issue/send`, 'tournament'), body: { issueId: tour.id, version: tour.version, countOnly: true } })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ willGet: (await listCounts(env.DB, TOURNAMENTS_LIST_ID)).willGet })
    expect((await listCounts(env.DB, TOURNAMENTS_LIST_ID)).willGet).toBe((await newsletterCounts(env.DB)).willGet - 1)
    expect(await mailTables()).toEqual(before)
  })
})

describe('(e) the sender guard: a list with no sender written', () => {
  beforeEach(() => {
    flags.tournamentsOn = true
    setSender(false)
  })

  it('the tab\'s send, both tests, Send now and a time given are refused in words, nothing sent and nothing written', async () => {
    const { admin } = await people()
    const tour = await savedLetter(admin, 'tournament')
    const issue = { issueId: tour.id, version: tour.version }
    const before = await mailTables()
    const asks: Array<[string, Handler, string, unknown, string]> = [
      ['the tab\'s send', newsletterPost, NEWSLETTER, { subject: SUBJECT, bodyHtml: ANNOUNCEMENT }, NO_SENDER_WORDS],
      ['a test to a typed address', testPost, `${NEWSLETTER}/test`, { to: address('test'), subject: SUBJECT, bodyHtml: ANNOUNCEMENT }, NO_SENDER_WORDS],
      ['a test of the letter', testPost, `${NEWSLETTER}/test`, issue, NO_SENDER_WORDS],
      ['Send now', sendPost, `${NEWSLETTER}/issue/send`, issue, NO_SENDER_WORDS],
      ['a time given', schedulePost, `${NEWSLETTER}/issue/schedule`, { ...issue, day: DAY, time: '09:00' }, NO_SENDER_SCHEDULE_WORDS],
    ]
    for (const [name, handler, path, body, words] of asks) {
      const res = await invoke(handler, { method: 'POST', as: admin, path: at(path, 'tournament'), body })
      expect(res.status, name).toBe(409)
      expect(await res.json(), name).toEqual({ error: words })
    }
    expect(await mailTables()).toEqual(before)
    expect(emailOutbox).toEqual([])
  })

  it('the newsletter still sends, tests and takes a time as before', async () => {
    const { admin } = await people()
    const news = await savedLetter(admin)
    const tested = await invoke(testPost, { method: 'POST', as: admin, path: NEWSLETTER + '/test', body: { issueId: news.id, version: news.version } })
    expect(tested.status).toBe(200)
    const timed = await invoke(schedulePost, { method: 'POST', as: admin, path: `${NEWSLETTER}/issue/schedule`, body: { issueId: news.id, version: news.version, day: DAY, time: '09:00' } })
    expect(timed.status).toBe(200)
  })
})

describe('(f) the worker: a phase for each list whose switch is on', () => {
  it('the switch off: the newsletter\'s phase runs as today, under its own job, and the announcement is not touched', async () => {
    const { admin } = await people()
    await dueLetter(admin, 'newsletter')
    const tour = await dueLetter(admin, 'tournament')
    const before = await rowOf(tour.id)
    await fiveMinuteRun()
    expect((await runs()).map((r) => r.job)).toEqual([LATER_JOB])
    expect((await campaigns()).map((c) => c.list_id)).toEqual([NEWSLETTER_LIST_ID])
    expect(await rowOf(tour.id)).toEqual(before)
  })

  it('the switch on: a due announcement with no sender waits in words under its own job, the version kept, nothing sent', async () => {
    flags.tournamentsOn = true
    setSender(false)
    const { admin } = await people()
    const tour = await dueLetter(admin, 'tournament')
    await fiveMinuteRun()
    expect(TOURNAMENT_LATER_JOB).toBe('five_minute:tournament_later')
    expect(await runs()).toEqual([{ job: TOURNAMENT_LATER_JOB, outcome: 'partial', detail: NO_SENDER_WAITING_WORDS }])
    const row = await rowOf(tour.id)
    expect(row.held_reason).toBe(NO_SENDER_WAITING_WORDS)
    expect(row.version).toBe(tour.version)
    expect(row.send_at).toBe(tour.sendAt)
    expect(await campaigns()).toEqual([])
    expect(emailOutbox).toEqual([])
    // The phase itself refuses the same way when called for the list, even with nothing else in its way.
    const report = await sendDueLetter(bindings, TOURNAMENTS_LIST_ID)
    expect(report).toMatchObject({ outcome: 'partial', detail: NO_SENDER_WAITING_WORDS, letter: { kind: 'waiting', words: NO_SENDER_WAITING_WORDS } })
    expect(await campaigns()).toEqual([])
  })

  it('both lists due, no sender for the announcement: the newsletter starts and the announcement waits, each under its own job', async () => {
    flags.tournamentsOn = true
    setSender(false)
    const { admin } = await people()
    const news = await dueLetter(admin, 'newsletter')
    await dueLetter(admin, 'tournament')
    await fiveMinuteRun()
    expect((await runs()).map((r) => [r.job, r.outcome])).toEqual([[LATER_JOB, 'ok'], [TOURNAMENT_LATER_JOB, 'partial']])
    expect((await campaigns()).map((c) => c.list_id)).toEqual([NEWSLETTER_LIST_ID])
    expect((await rowOf(news.id)).campaign_id).toBe((await campaigns())[0].id)
  })

  it('an announcement that waited for want of a sender, held at the give-up time, says so, to exactly the newsletter\'s senders, with its list in the activity row', async () => {
    flags.tournamentsOn = true
    setSender(false)
    const { admin } = await people()
    const tour = await dueLetter(admin, 'tournament')
    await fiveMinuteRun()
    expect((await rowOf(tour.id)).held_reason).toBe(NO_SENDER_WAITING_WORDS)
    // The same letter, now more than the give-up time past its time.
    await env.DB.prepare(`UPDATE newsletter_issues SET send_at = strftime('%Y-%m-%d %H:%M:00', 'now', ?2) WHERE id = ?1`).bind(tour.id, `-${GIVE_UP_HOURS * 60 + 1} minutes`).run()
    await fiveMinuteRun()
    const row = await rowOf(tour.id)
    expect(row.held_reason).toBe(NO_SENDER_HELD_WORDS)
    expect(row.send_at).toBeNull()
    const held = emailOutbox.filter((e) => e.subject === 'The tournament announcement was not sent')
    expect(emailOutbox.filter((e) => e.subject === 'The newsletter was not sent')).toEqual([])
    const mailers = (await newsletterMailers(env.DB, true)).map((m) => m.email).sort()
    expect(mailers.length).toBeGreaterThanOrEqual(2)
    expect(held.map((e) => e.to).sort()).toEqual(mailers)
    for (const email of held) {
      expect(email.html).toContain(NO_SENDER_HELD_WORDS)
      expect(email.html).toContain('/admin/newsletter')
    }
    const logged = (await env.DB.prepare(`SELECT detail FROM admin_audit_log WHERE action = 'newsletter_held'`).all<{ detail: string }>()).results
    expect(logged).toHaveLength(1)
    expect(JSON.parse(logged[0].detail)).toMatchObject({ list: TOURNAMENTS_LIST_ID, reason: NO_SENDER_HELD_WORDS })
    expect((await runs()).map((r) => r.job)).toEqual([TOURNAMENT_LATER_JOB, TOURNAMENT_LATER_JOB])
  })

  it('the page reads a letter past the give-up time in the worker\'s own words, before the worker has run: the cause for a list with no sender, the newsletter\'s as before', async () => {
    flags.tournamentsOn = true
    setSender(false)
    const { admin } = await people()
    const late = GIVE_UP_HOURS * 60 + 1
    await dueLetter(admin, 'tournament', late)
    await dueLetter(admin, 'newsletter', late)
    const later = async (kind?: string) => {
      const res = await invoke(issueGet, { as: admin, path: at(`${NEWSLETTER}/issue`, kind) })
      expect(res.status).toBe(200)
      return (await res.json<{ later: { status: string; heldReason: string | null } }>()).later
    }
    expect(await later('tournament')).toMatchObject({ status: 'draft', heldReason: NO_SENDER_HELD_WORDS })
    expect(await later()).toMatchObject({ status: 'draft', heldReason: HELD_WORDS.tooLate })
    // The worker, run now, writes the same words the page read.
    await fiveMinuteRun()
    expect((await env.DB.prepare(`SELECT held_reason FROM newsletter_issues WHERE list_id = ?`).bind(TOURNAMENTS_LIST_ID).first<{ held_reason: string }>())!.held_reason).toBe(NO_SENDER_HELD_WORDS)
  })

  it('a newsletter hold\'s activity row names its list too', async () => {
    const { admin } = await people()
    await dueLetter(admin, 'newsletter', GIVE_UP_HOURS * 60 + 1)
    await fiveMinuteRun()
    const logged = (await env.DB.prepare(`SELECT detail FROM admin_audit_log WHERE action = 'newsletter_held'`).all<{ detail: string }>()).results
    expect(logged).toHaveLength(1)
    expect(JSON.parse(logged[0].detail)).toMatchObject({ list: NEWSLETTER_LIST_ID, cause: 'tooLate' })
  })

  it('one list\'s failure never stops the other\'s run, either way round', async () => {
    flags.tournamentsOn = true
    // With no sender for the announcement, so its run's own outcome, waiting, is known.
    setSender(false)
    const { admin } = await people()
    for (const [failing, other] of [[NEWSLETTER_LIST_ID, TOURNAMENTS_LIST_ID], [TOURNAMENTS_LIST_ID, NEWSLETTER_LIST_ID]]) {
      for (const table of MAIL_TABLES) await env.DB.prepare(`DELETE FROM ${table}`).run()
      await dueLetter(admin, 'newsletter')
      await dueLetter(admin, 'tournament')
      // The failing list's due read throws, by a made-up trigger on what its phase reads first.
      await env.DB.prepare(`CREATE TRIGGER sample_failure BEFORE UPDATE ON newsletter_issues WHEN OLD.list_id = '${failing}' BEGIN SELECT RAISE(ABORT, 'Sample failure'); END`).run()
      try {
        await fiveMinuteRun()
      } finally {
        await env.DB.prepare('DROP TRIGGER IF EXISTS sample_failure').run()
      }
      const byJob = Object.fromEntries((await runs()).map((r) => [r.job, r.outcome]))
      const jobOf = (listId: string) => (listId === NEWSLETTER_LIST_ID ? LATER_JOB : TOURNAMENT_LATER_JOB)
      expect(byJob[jobOf(failing)], failing).toBe('failed')
      expect(byJob[jobOf(other)], other).toBe(other === NEWSLETTER_LIST_ID ? 'ok' : 'partial')
    }
  })
})

describe('(h) the stop, the removes and the member delete, by kind', () => {
  /** A send on a list that is sending, made as the tab's send makes one, with a pending row for each address of the audience. */
  const sendingOn = async (listId: string, createdBy: string) => {
    const made = await createListCampaign(env.DB, { listId, subject: SUBJECT, bodyHtml: ANNOUNCEMENT, createdBy, linkCheck: 'x' })
    expect(made).not.toBeNull()
    return made!.campaignId
  }
  const statusOf = async (id: string) => (await env.DB.prepare('SELECT status FROM email_campaigns WHERE id = ?').bind(id).first<{ status: string }>())!.status

  it('the stop, with the switch on, stops the announcement that is sending and leaves the newsletter\'s', async () => {
    flags.tournamentsOn = true
    const { admin } = await people()
    const nothing = await invoke(stopPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/stop`, 'tournament') })
    expect(nothing.status).toBe(409)
    const news = await sendingOn(NEWSLETTER_LIST_ID, admin)
    const tour = await sendingOn(TOURNAMENTS_LIST_ID, admin)
    const stopped = await invoke(stopPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/stop`, 'tournament') })
    expect(stopped.status).toBe(200)
    expect((await stopped.json<{ stopped: number }>()).stopped).toBeGreaterThan(0)
    expect(await statusOf(tour)).not.toBe('sending')
    expect(await statusOf(news)).toBe('sending')
  })

  it('the stop, with the switch off, still stops an announcement already sending, and is 404 with none', async () => {
    const { admin } = await people()
    const none = await invoke(stopPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/stop`, 'tournament') })
    expect(none.status).toBe(404)
    const tour = await sendingOn(TOURNAMENTS_LIST_ID, admin)
    const stopped = await invoke(stopPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/stop`, 'tournament') })
    expect(stopped.status).toBe(200)
    expect(await statusOf(tour)).not.toBe('sending')
  })

  it('a tournament template is removed under its own kind, and not found under the newsletter\'s', async () => {
    flags.tournamentsOn = true
    const { admin } = await people()
    const saved = await invoke(templatesPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/templates`, 'tournament'), body: { name: 'Sample template', bodyHtml: ANNOUNCEMENT } })
    const template = (await saved.json<{ template: { id: string; version: number } }>()).template
    const remove = (kind?: string) => invoke(templatesDelete, { method: 'DELETE', as: admin, path: at(`${NEWSLETTER}/templates`, kind), body: { id: template.id, version: template.version } })
    expect((await remove()).status).toBe(404)
    const removed = await remove('tournament')
    expect(removed.status).toBe(200)
    expect(await removed.json()).toEqual({ removed: true })
    const listed = await (await invoke(templatesGet, { as: admin, path: at(`${NEWSLETTER}/templates`, 'tournament') })).json<{ templates: unknown[] }>()
    expect(listed.templates).toEqual([])
  })

  it('"Do not send it" takes a tournament letter\'s time away under its own kind, and the letter is not found under the newsletter\'s', async () => {
    flags.tournamentsOn = true
    const { admin } = await people()
    const tour = await dueLetter(admin, 'tournament', -60 * 24)
    const take = (kind?: string) => invoke(unschedule, { method: 'DELETE', as: admin, path: at(`${NEWSLETTER}/issue/schedule`, kind), body: { issueId: tour.id, version: tour.version } })
    expect((await take()).status).toBe(404)
    const taken = await take('tournament')
    expect(taken.status).toBe(200)
    expect(await taken.json()).toMatchObject({ schedule: null })
    const row = await rowOf(tour.id)
    expect(row.send_at).toBeNull()
    expect(row.campaign_id).toBeNull()
    expect(emailOutbox).toEqual([])
  })

  it('the member delete takes the address out of a tournament announcement that is sending, as out of the newsletter\'s', async () => {
    flags.tournamentsOn = true
    const { admin } = await people()
    const leaving = address('leaving')
    const id = await seedMember({ fullName: 'Player Eight', email: leaving })
    const news = await sendingOn(NEWSLETTER_LIST_ID, admin)
    const tour = await sendingOn(TOURNAMENTS_LIST_ID, admin)
    const pendingFor = async (campaignId: string) =>
      (await env.DB.prepare(`SELECT COUNT(*) AS n FROM email_campaign_recipients WHERE campaign_id = ? AND email = ? AND status = 'pending'`).bind(campaignId, leaving).first<{ n: number }>())!.n
    expect(await pendingFor(news)).toBe(1)
    expect(await pendingFor(tour)).toBe(1)
    expect((await invoke(memberDelete, { method: 'DELETE', as: admin, params: { id } })).status).toBe(200)
    expect(await pendingFor(news)).toBe(0)
    expect(await pendingFor(tour)).toBe(0)
    const counted = await env.DB.prepare('SELECT skipped_count, total_recipients, (SELECT COUNT(*) FROM email_campaign_recipients r WHERE r.campaign_id = c.id) AS rows FROM email_campaigns c WHERE c.id = ?').bind(tour).first<{ skipped_count: number; total_recipients: number; rows: number }>()
    expect(counted!.skipped_count).toBe(1)
    expect(counted!.total_recipients).toBe(counted!.rows)
  })
})

describe('(g) the email choices page', () => {
  const token = async (contactId: string) => signLink((env as unknown as Env).MAIL_LINK_SECRET as string, contactId, 'preferences')
  const choices = async (contactId: string) => {
    const t = await token(contactId)
    return (await invoke(preferencesGet, { params: { token: t }, path: `/api/mail/preferences/${t}` })).json<{ lists: Array<{ id: string; on: boolean }> }>()
  }

  it('the switch off: tournament email shows only to a person who holds a choice on it, as today', async () => {
    const { reader } = await people()
    const plain = await seedMailContact({ address: reader })
    expect((await choices(plain)).lists.map((l) => l.id)).toEqual([NEWSLETTER_LIST_ID])
    const chooser = address('chooser')
    await seedMember({ fullName: 'Player Seven', email: chooser })
    const holds = await seedMailContact({ address: chooser, choices: { [TOURNAMENTS_LIST_ID]: { choice: 'in' } } })
    expect((await choices(holds)).lists.map((l) => l.id)).toEqual([NEWSLETTER_LIST_ID, TOURNAMENTS_LIST_ID])
  })

  it('the switch on: shown to everyone in its audience, on until turned off, and turned off on its own', async () => {
    flags.tournamentsOn = true
    const { reader } = await people()
    const contact = await seedMailContact({ address: reader })
    expect((await choices(contact)).lists).toEqual([
      { id: NEWSLETTER_LIST_ID, name: 'LCA newsletter', on: true },
      { id: TOURNAMENTS_LIST_ID, name: 'LCA tournament email', on: true },
    ])
    const t = await token(contact)
    const off = await invoke(preferencesPatch, { method: 'PATCH', params: { token: t }, path: `/api/mail/preferences/${t}`, body: { lists: { [TOURNAMENTS_LIST_ID]: false } } })
    expect(off.status).toBe(200)
    expect((await off.json<{ lists: Array<{ id: string; on: boolean }> }>()).lists).toEqual([
      { id: NEWSLETTER_LIST_ID, name: 'LCA newsletter', on: true },
      { id: TOURNAMENTS_LIST_ID, name: 'LCA tournament email', on: false },
    ])
    expect((await listCounts(env.DB, TOURNAMENTS_LIST_ID)).turnedOff).toBe(1)
    expect((await listCounts(env.DB, NEWSLETTER_LIST_ID)).turnedOff).toBe(0)
  })

  it('the switch on: not shown to an address outside its audience that holds no choice, and kept for one that does', async () => {
    flags.tournamentsOn = true
    const stranger = await seedMailContact({ address: address('stranger') })
    expect((await choices(stranger)).lists).toEqual([])
    const kept = await seedMailContact({ address: address('kept'), choices: { [TOURNAMENTS_LIST_ID]: { choice: 'out' } } })
    expect((await choices(kept)).lists).toEqual([{ id: TOURNAMENTS_LIST_ID, name: 'LCA tournament email', on: false }])
  })

  it('maps the tournament kind to the list the page shows', () => {
    expect(LETTER_KIND_LISTS.tournament).toBe(TOURNAMENTS_LIST_ID)
  })
})

describe('(i) LCA tournament email as it now is, with its sender (change C)', () => {
  beforeEach(() => {
    flags.tournamentsOn = true
  })

  it('the tab\'s send and a test to a typed address refuse the tournament kind in words, nothing sent and nothing written', async () => {
    const { admin } = await people()
    const before = await mailTables()
    const asks: Array<[string, Handler, string, unknown]> = [
      ['the tab\'s send', newsletterPost, NEWSLETTER, { subject: SUBJECT, bodyHtml: ANNOUNCEMENT }],
      ['a test to a typed address', testPost, `${NEWSLETTER}/test`, { to: address('test'), subject: SUBJECT, bodyHtml: ANNOUNCEMENT }],
    ]
    for (const [name, handler, path, body] of asks) {
      const res = await invoke(handler, { method: 'POST', as: admin, path: at(path, 'tournament'), body })
      expect(res.status, name).toBe(409)
      expect(await res.json(), name).toEqual({ error: TOURNAMENT_FROM_PAGE_WORDS })
    }
    expect(await mailTables()).toEqual(before)
    expect(emailOutbox).toEqual([])
  })

  it('a test, Send now and a time given refuse an announcement with no event, nothing sent and nothing written', async () => {
    const { admin } = await people()
    const tour = await savedLetter(admin, 'tournament')
    const issue = { issueId: tour.id, version: tour.version }
    const before = await mailTables()
    const asks: Array<[string, Handler, string, unknown, string]> = [
      ['a test of the letter', testPost, `${NEWSLETTER}/test`, issue, TEST_NO_EVENT_WORDS],
      ['Send now', sendPost, `${NEWSLETTER}/issue/send`, issue, announcementRefusalWords('noEvent', 'send')],
      ['a time given', schedulePost, `${NEWSLETTER}/issue/schedule`, { ...issue, day: DAY, time: '09:00' }, announcementRefusalWords('noEvent', 'schedule')],
    ]
    for (const [name, handler, path, body, words] of asks) {
      const res = await invoke(handler, { method: 'POST', as: admin, path: at(path, 'tournament'), body })
      expect(res.status, name).toBe(409)
      expect(await res.json(), name).toEqual({ error: words })
    }
    expect(await mailTables()).toEqual(before)
    expect(emailOutbox).toEqual([])
  })

  it('the newsletter\'s tab, tests and sends are as before', async () => {
    const { admin } = await people()
    const tab = await invoke(newsletterPost, { method: 'POST', as: admin, path: NEWSLETTER, body: { subject: SUBJECT, bodyHtml: LETTER } })
    expect(tab.status).toBe(201)
    const typed = await invoke(testPost, { method: 'POST', as: admin, path: `${NEWSLETTER}/test`, body: { to: address('test'), subject: SUBJECT, bodyHtml: LETTER } })
    expect(typed.status).toBe(200)
  })

  it('a due announcement with no event is held as a draft in its own words, not left waiting', async () => {
    const { admin } = await people()
    const tour = await dueLetter(admin, 'tournament')
    const report = await sendDueLetter(bindings, TOURNAMENTS_LIST_ID)
    expect(report.letter).toMatchObject({ kind: 'held', cause: 'noEvent' })
    expect((await rowOf(tour.id)).held_reason).toBe(ANNOUNCEMENT_HELD_WORDS.noEvent)
    expect(await campaigns()).toEqual([])
  })
})
