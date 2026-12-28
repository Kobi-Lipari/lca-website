// test/integration/announce-requests.test.ts
//
// WS16 part 3, change F (decision 96 (5)): asking LCA to announce an event.
// Through the real handlers, batches and worker on the D1 database every
// integration test builds from the migrations. The switches are read through
// getters on the mocked functions/utils/mail/switches, as change A's tests read
// them, with MAIL_ASK_ON beside them. Nothing here reaches an outside service:
// the harness stands in for the mail service.
//
// - (a) each method answers 404 first while a switch is unset, before it reads
//   anything, and a Start from a request answers 404 while MAIL_ASK_ON is unset.
// - (b) who may open a request and who may not; a partner listing is refused.
// - (c) one open request per event, and the events that may not be asked for.
// - (d) the draft through the letter cleaner on every save, and no empty draft.
// - (e) PUT: saved at the version read, and refused once started or closed.
// - (f) GET with an event: none, asked, being written, being sent and sent.
// - (g) GET with no event: the senders' list of open requests, and one by id.
// - (h) Start from a request: what it copies, what it refuses, and the race.
// - (i) a letter set aside, reused or held, and what each does to its request.
// - (j) decline and withdraw.
// - (k) the mark closes the request; the close writes the count and sends one
//   email; Stop closes it too.
// - (l) Delete member nulls the three member columns and keeps the rest.
// - (m) the words: weekdays, "7:00 PM", "Nothing was saved.", no dashes.
// Every name, address and word here is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AnnounceRequestClosed, AnnounceRequestEvent, AnnounceRequestMine, AnnounceRequestOne, AnnounceRequestOpen } from '../../domain/contracts/announceRequests'
import {
  ASK_BUSY_WORDS,
  ASK_CANNOT_NOW_WORDS,
  CHANGED_WORDS,
  CLOSED_WORDS,
  DECLINE_REASONS,
  DECLINE_REASON_WORDS,
  DECLINED_FOOTER,
  EMPTY_DRAFT_WORDS,
  LISTING_ASK_WORDS,
  NO_EVENT_ASK_WORDS,
  REQUEST_NOT_WAITING_WORDS,
  SENT_TO_NO_ONE_WORDS,
  STARTED_NO_WITHDRAW_WORDS,
  STARTED_WORDS,
  WHY_NOT,
  askRefusalWords,
  declinedLine,
  declinedSubject,
} from '../../domain/mail/announceRequests'
import { DECLINE_NOT_SENT_LOG, GONE_EVENT_NAME } from '../../functions/utils/mail/announceDecline'
import { SUBJECT_MAX } from '../../domain/mail/letter'
import { isEventFacts } from '../../domain/mail/eventFacts'
import { TOURNAMENTS_LIST_ID } from '../../domain/mail/lists'
import { startSubject } from '../../domain/mail/letterSubject'
import type { Env } from '../../functions/types'
import { onRequestDelete as requestsDelete, onRequestGet as requestsGet, onRequestPost as requestsPost, onRequestPut as requestsPut } from '../../functions/api/admin/mail/announce-requests'
import { onRequestDelete as memberDelete } from '../../functions/api/admin/members/[id]'
import { onRequestPut as issuePut } from '../../functions/api/admin/mail/newsletter/issue'
import { onRequestPost as sendPost } from '../../functions/api/admin/mail/newsletter/issue/send'
import { onRequestPost as startPost } from '../../functions/api/admin/mail/newsletter/issue/start'
import { onRequestPost as stopPost } from '../../functions/api/admin/mail/newsletter/stop'
import { processCampaign, sweepPendingCampaigns } from '../../functions/utils/admin/campaigns'
import { REQUEST_EMAIL_FAILED_LOG, requestCloseStatement, tellRequesters } from '../../functions/utils/mail/announceClose'
import { LETTER_STARTS_SMALL, starterLetter } from '../../functions/utils/mail/issues'
import { sendDueLetter } from '../../functions/utils/mail/later'
import { linkKeyCheck } from '../../functions/utils/mail/links'
import { createLetterCampaign, stopListCampaign } from '../../functions/utils/mail/lists'
import { seedClub, seedMember, seedPresident, seedTournament, seedTournamentDirector } from './factories'
import { emailBehavior, emailOutbox, fetchCount, flushWaitUntil, invoke, resetHarness } from './harness'
import { bindings, countingDb } from './mailRuns'

const flags = vi.hoisted(() => ({ askOn: true, tournamentsOn: true, pageOn: true, sendOn: true, listsOn: true, laterOn: true, sender: 'ses', plan: 'paid', complaintStops: true, regionOn: false }))
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_ASK_ON() {
      return flags.askOn
    },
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
vi.mock('../../functions/utils/clubs/pages', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/clubs/pages')>()
  return {
    ...real,
    get REGION_EVENTS_ON() {
      return flags.regionOn
    },
  }
})

// The one email to a representative can be made to throw, so a test can see that a fault in the email step never
// undoes or fails the close that came before it.
const mailFault = vi.hoisted(() => ({ throwOnEmail: false, throwTimes: 0 }))
vi.mock('../../functions/utils/email', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/email')>()
  return {
    ...real,
    announcementSentEmail: (...args: Parameters<typeof real.announcementSentEmail>) => {
      if (mailFault.throwOnEmail) throw new Error('A made-up fault in the email step.')
      if (mailFault.throwTimes > 0) {
        mailFault.throwTimes -= 1
        throw new Error('A made-up fault in one email.')
      }
      return real.announcementSentEmail(...args)
    },
  }
})

type Row = Record<string, unknown>

/** The close of one campaign's request run again on its own, as each closing batch runs it, then its email. */
const closeAgain = async (campaignId: string) => tellRequesters(bindings, await requestCloseStatement(env.DB, campaignId).run())

const REQUESTS = '/api/admin/mail/announce-requests'
const NEWSLETTER = '/api/admin/mail/newsletter'
const MONTH = 'February 2027'
const YEAR = new Date().getUTCFullYear() + 1
const DAY_ONE = `${YEAR}-02-06`
const DAY_TWO = `${YEAR}-02-07`
const KEYED = { SIGNING_SECRET: 'example-made-up-signing-key-for-announce-requests' }
const WORDS = '<h2>The details</h2><p>Example words for a sample announcement.</p>'
const DRAFT = { subject: 'Sample Winter Open: all welcome', bodyHtml: WORDS }
const SENT_SUBJECT = 'Your announcement was sent'
const MAIL_TABLES = ['newsletter_issues', 'email_campaign_recipients', 'email_campaigns', 'mail_list_choices', 'mail_contacts', 'mail_do_not_send', 'admin_audit_log', 'automation_runs']

let seq = 0
const address = (name: string) => `${name}-${++seq}@announce.test.lca`
const eventPath = (eventId: string) => `${REQUESTS}?eventKind=tournament&eventId=${encodeURIComponent(eventId)}`
const kindPath = (path: string) => `${path}?kind=tournament`
const weekday = (day: string) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(`${day}T12:00:00Z`).getUTCDay()]

// The calls, each as the page makes it.
const getEvent = (as: string | undefined, eventId: string, env2: Partial<Env> = {}) => invoke(requestsGet, { as, path: eventPath(eventId), env: env2 })
const getOpen = (as: string | undefined, query = '') => invoke(requestsGet, { as, path: `${REQUESTS}${query}` })
const post = (as: string | undefined, eventId: string, body: Record<string, unknown> = DRAFT) => invoke(requestsPost, { method: 'POST', as, path: eventPath(eventId), body, env: KEYED })
const put = (as: string | undefined, eventId: string, body: Record<string, unknown>) => invoke(requestsPut, { method: 'PUT', as, path: eventPath(eventId), body })
const close = (as: string | undefined, body: Record<string, unknown>) => invoke(requestsDelete, { method: 'DELETE', as, path: REQUESTS, body })
const startFrom = (as: string | undefined, request: { id: string; version: number }, extra: Record<string, unknown> = {}, db?: D1Database) =>
  invoke(startPost, {
    method: 'POST',
    as,
    path: kindPath(`${NEWSLETTER}/issue/start`),
    body: { from: { requestId: request.id, version: request.version }, monthLabel: MONTH, ...extra },
    env: db ? { DB: db } : undefined,
  })
const startStarter = (as: string, eventId: string) =>
  invoke(startPost, { method: 'POST', as, path: kindPath(`${NEWSLETTER}/issue/start`), body: { from: 'club-tournament', monthLabel: MONTH, event: { kind: 'tournament', id: eventId } } })

const requestRow = async (id: string) => (await env.DB.prepare('SELECT * FROM announce_requests WHERE id = ?').bind(id).first<Row>())!
const requestsOf = async (eventId: string) => (await env.DB.prepare('SELECT * FROM announce_requests WHERE event_id = ? ORDER BY rowid').bind(eventId).all<Row>()).results
const letterRow = async (id: string) => (await env.DB.prepare('SELECT * FROM newsletter_issues WHERE id = ?').bind(id).first<Row>())!
const carrying = async (requestId: string) => (await env.DB.prepare('SELECT * FROM newsletter_issues WHERE request_id = ? ORDER BY rowid').bind(requestId).all<Row>()).results
const campaignRow = async (id: string) => (await env.DB.prepare('SELECT * FROM email_campaigns WHERE id = ?').bind(id).first<Row>())!
const ref = (row: Row) => ({ id: String(row.id), version: Number(row.version) })
const sentMail = () => emailOutbox.filter((e) => e.subject === SENT_SUBJECT)

async function mailTables(): Promise<Record<string, unknown[]>> {
  const out: Record<string, unknown[]> = {}
  for (const table of [...MAIL_TABLES, 'announce_requests']) out[table] = (await env.DB.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all()).results
  return out
}

/** The people: an LCA admin who sends, the president, and a plain member on the lists' audience. */
async function people() {
  const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: address('one') })
  const president = await seedMember({ fullName: 'Player Two', role: 'lca_observer', email: address('two') })
  await seedPresident(president)
  await seedMember({ fullName: 'Player Three', email: address('reader') })
  return { admin }
}

/** A club event on DAY_ONE and, unless `end` says otherwise, DAY_TWO. */
async function tournament(clubId: string | null, o: { name?: string; date?: string; end?: string | null } = {}) {
  const id = await seedTournament({ name: o.name ?? 'Sample Winter Open', date: o.date ?? DAY_ONE, clubId })
  await env.DB.prepare(`UPDATE tournaments SET end_date = ?2, venue = 'Example Chess Club Hall', organizer = 'Example Chess Club' WHERE id = ?1`).bind(id, o.end === undefined ? DAY_TWO : o.end).run()
  return id
}

/** An LCA admin, the club's rep, the club and one of its events. */
async function scene(o: { rep?: { membershipStatus?: string } } = {}) {
  const { admin } = await people()
  const clubId = await seedClub({ name: 'Example Chess Club' })
  const repAddress = address('rep')
  const rep = await seedMember({ fullName: 'Player Four', role: 'club_rep', clubId, email: repAddress, membershipStatus: o.rep?.membershipStatus })
  const eventId = await tournament(clubId)
  return { admin, rep, repAddress, clubId, eventId }
}

/** The rep opens a request for the event; answers the stored row. */
async function asked(as: string, eventId: string, body: Record<string, unknown> = DRAFT) {
  const res = await post(as, eventId, body)
  expect(res.status).toBe(201)
  return (await env.DB.prepare('SELECT * FROM announce_requests WHERE event_id = ? ORDER BY rowid DESC LIMIT 1').bind(eventId).first<Row>())!
}

/** A letter started from the request by a sender; answers the letter's id and version. */
async function started(as: string, request: Row | { id: string; version: number }) {
  const res = await startFrom(as, ref(request as Row))
  expect(res.status).toBe(201)
  const issue = (await res.json<{ issue: { id: string; version: number } }>()).issue
  return { id: issue.id, version: issue.version }
}

/** A raw request row: nothing the handlers wrote, as the table could hold one. */
async function rawRequest(o: { id?: string; eventId: string; status?: string; requestedBy?: string | null; startedBy?: string | null; closedBy?: string | null; clubId?: string | null; subject?: string; createdAt?: string }) {
  const id = o.id ?? `request-sample-${++seq}`
  await env.DB.prepare(
    `INSERT INTO announce_requests (id, event_kind, event_id, club_id, requested_by, started_by, closed_by, subject, body_html, status, created_at)
     VALUES (?1, 'tournament', ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, COALESCE(?10, datetime('now')))`,
  ).bind(id, o.eventId, o.clubId ?? null, o.requestedBy ?? null, o.startedBy ?? null, o.closedBy ?? null, o.subject ?? 'Sample raw subject', WORDS, o.status ?? 'asked', o.createdAt ?? null).run()
  return id
}

/** The page's own save of a letter, at the version given; answers the new version. */
async function saveLetter(as: string, id: string, version: number, words: { subject: string; bodyHtml: string }) {
  const res = await invoke(issuePut, { method: 'PUT', as, path: kindPath(`${NEWSLETTER}/issue`), body: { id, version, monthLabel: MONTH, preheader: '', ...words } })
  expect(res.status).toBe(200)
  return (await res.json<{ version: number }>()).version
}

/** The mark, as the page's Send and the worker make it. */
async function mark(as: string, letterId: string) {
  const row = await letterRow(letterId)
  return createLetterCampaign(env.DB, { listId: TOURNAMENTS_LIST_ID, issueId: letterId, version: Number(row.version), createdBy: as, linkCheck: await linkKeyCheck((env as unknown as Env).MAIL_LINK_SECRET as string) })
}

/** Two letters for an event already marked for sending, as earlier announcements would leave them. */
async function markedLetters(eventId: string, count: number) {
  for (let i = 0; i < count; i++) {
    await env.DB.prepare(
      `INSERT INTO newsletter_issues (id, list_id, subject, body_html, campaign_id, event_kind, event_id, event_json)
       VALUES (lower(hex(randomblob(16))), ?1, 'Sample earlier announcement', '<p>Example</p>', ?2, 'tournament', ?3, '{}')`,
    ).bind(TOURNAMENTS_LIST_ID, `campaign-sample-${++seq}`, eventId).run()
  }
}

/** A request asked, started, written over and marked for sending: the campaign is sending, nothing has gone. */
async function marked(o: { repMember?: { membershipStatus?: string }; words?: { subject: string; bodyHtml: string } } = {}) {
  const s = await scene({ rep: o.repMember })
  const request = await asked(s.rep, s.eventId)
  let letter = await started(s.admin, request)
  if (o.words) letter = { id: letter.id, version: await saveLetter(s.admin, letter.id, letter.version, o.words) }
  const made = await mark(s.admin, letter.id)
  if (!('made' in made)) throw new Error('The mark was refused.')
  return { ...s, requestId: String(request.id), letterId: letter.id, campaignId: made.made.campaignId }
}

/** The database, with `between` run before its first batch: another person's write landing between a start's read and its write. */
function landsFirst(between: D1PreparedStatement): D1Database {
  let landed = false
  return {
    prepare: (sql: string) => env.DB.prepare(sql),
    batch: async (statements: D1PreparedStatement[]) => {
      if (!landed) {
        landed = true
        await between.run()
      }
      return env.DB.batch(statements)
    },
    exec: (sql: string) => env.DB.exec(sql),
    dump: () => env.DB.dump(),
  } as unknown as D1Database
}

/** A letter's time given as the schedule would write it, `minutesAgo` before now. */
async function makeDue(id: string, as: string, minutesAgo = 1) {
  const check = await linkKeyCheck((env as unknown as Env).MAIL_LINK_SECRET as string)
  await env.DB.prepare(
    `UPDATE newsletter_issues
        SET send_at = strftime('%Y-%m-%d %H:%M:00', 'now', ?2), scheduled_by = ?3, scheduled_at = datetime('now', '-1 day'), link_check = ?4,
            send_choice = '{"alsoEnded":false,"extras":[]}', version = version + 1
      WHERE id = ?1`,
  ).bind(id, `-${minutesAgo} minutes`, as, check).run()
}

beforeEach(async () => {
  resetHarness()
  Object.assign(flags, { askOn: true, tournamentsOn: true, pageOn: true, sendOn: true, listsOn: true, laterOn: true, sender: 'ses', plan: 'paid', complaintStops: true, regionOn: false })
  for (const table of MAIL_TABLES) await env.DB.prepare(`DELETE FROM ${table}`).run()
  await env.DB.prepare('DELETE FROM announce_requests').run()
  await env.DB.prepare(`DELETE FROM board_seat_assignments`).run()
  await env.DB.prepare(`DELETE FROM board_members WHERE id LIKE 'seat-%'`).run()
  await env.DB.prepare(`UPDATE members SET role = 'member' WHERE role = 'lca_admin'`).run()
  await env.DB.prepare(`UPDATE members SET membership_status = 'expired' WHERE email LIKE '%@announce.test.lca'`).run()
})

afterEach(() => {
  vi.useRealTimers()
  emailBehavior.failFor = null
  mailFault.throwOnEmail = false
  mailFault.throwTimes = 0
})

describe('(a) the switches', () => {
  // A database that throws at any touch: a handler that answered 404 first reads nothing, not even the session.
  const untouched = new Proxy({} as D1Database, {
    get() {
      throw new Error('The database was read.')
    },
  })
  const calls = (as: string, eventId: string) => ({
    'GET with an event': () => invoke(requestsGet, { as, path: eventPath(eventId), env: { DB: untouched } }),
    'GET with no event': () => invoke(requestsGet, { as, path: REQUESTS, env: { DB: untouched } }),
    POST: () => invoke(requestsPost, { method: 'POST', as, path: eventPath(eventId), body: DRAFT, env: { DB: untouched, ...KEYED } }),
    PUT: () => invoke(requestsPut, { method: 'PUT', as, path: eventPath(eventId), body: { id: 'request-sample', version: 1, ...DRAFT }, env: { DB: untouched } }),
    DELETE: () => invoke(requestsDelete, { method: 'DELETE', as, path: REQUESTS, body: { id: 'request-sample' }, env: { DB: untouched } }),
  })

  it.each(['askOn', 'tournamentsOn', 'pageOn'] as const)('answers every method 404 { error: "Not found" } before reading anything while %s is unset', async (flag) => {
    const { admin, eventId } = await scene()
    const before = await mailTables()
    flags[flag] = false
    for (const [label, call] of Object.entries(calls(admin, eventId))) {
      const res = await call()
      expect(res.status, label).toBe(404)
      expect(await res.json(), label).toEqual({ error: 'Not found' })
    }
    // Signed out gets the same answer: the session is not read either.
    expect((await invoke(requestsGet, { path: eventPath(eventId), env: { DB: untouched } })).status).toBe(404)
    flags[flag] = true
    expect(await mailTables()).toEqual(before)
  })

  it('answers 404 for a Start from a request while MAIL_ASK_ON is unset, writing nothing, and still starts from a starter', async () => {
    const { admin, rep, eventId } = await scene()
    const request = await asked(rep, eventId)
    const before = await mailTables()
    flags.askOn = false
    const res = await startFrom(admin, ref(request))
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Not found' })
    // With no version given, the switch still answers first: 404, not the contract's 400.
    const noVersion = await invoke(startPost, { method: 'POST', as: admin, path: kindPath(`${NEWSLETTER}/issue/start`), body: { from: { requestId: String(request.id) }, monthLabel: MONTH } })
    expect(noVersion.status).toBe(404)
    expect(await noVersion.json()).toEqual({ error: 'Not found' })
    expect(await mailTables()).toEqual(before)
    flags.askOn = true
    const asked400 = await invoke(startPost, { method: 'POST', as: admin, path: kindPath(`${NEWSLETTER}/issue/start`), body: { from: { requestId: String(request.id) }, monthLabel: MONTH } })
    expect(asked400.status).toBe(400)
    expect(await asked400.json()).toEqual({ error: 'Give the version of the request you read. Nothing was saved.' })
    expect(await mailTables()).toEqual(before)
    flags.askOn = false
    const plain = await startStarter(admin, eventId)
    expect(plain.status).toBe(201)
    const letter = (await plain.json<{ issue: { id: string } }>()).issue
    expect((await letterRow(letter.id)).request_id).toBeNull()
    expect((await requestRow(String(request.id))).status).toBe('asked')
  })

  it('answers a Start from a request on the newsletter, or for a request that is not there, in words, writing nothing', async () => {
    const { admin, rep, eventId } = await scene()
    const request = await asked(rep, eventId)
    const before = await mailTables()
    const newsletter = await invoke(startPost, { method: 'POST', as: admin, path: `${NEWSLETTER}/issue/start`, body: { from: { requestId: String(request.id), version: 1 }, monthLabel: MONTH } })
    expect(newsletter.status).toBe(404)
    const nowhere = await startFrom(admin, { id: 'request-nowhere', version: 1 })
    expect(nowhere.status).toBe(404)
    expect(await nowhere.json()).toEqual({ error: 'That request was not found. Nothing was saved.' })
    expect(await mailTables()).toEqual(before)
  })
})

describe('(b) who may open a request', () => {
  const REGION = 'Example Bayou Region'

  /** A member who holds a regional seat over the region now. */
  async function representativeOf(region: string) {
    const id = await seedMember({ fullName: 'Player Five', email: address('region') })
    const seat = `seat-region-${++seq}`
    await env.DB.prepare(`INSERT INTO board_members (id, role, name, sort_order, slug, category, is_active) VALUES (?1, 'Example Region Representative', '', 99, ?1, 'regional_rep', 1)`).bind(seat).run()
    await env.DB.prepare('INSERT INTO seat_regions (seat_id, region) VALUES (?, ?)').bind(seat, region).run()
    await env.DB.prepare('INSERT INTO board_seat_assignments (id, seat_id, member_id) VALUES (?, ?, ?)').bind(`term-region-${++seq}`, seat, id).run()
    return id
  }

  const openers: Array<[string, (s: Awaited<ReturnType<typeof scene>>) => Promise<string>]> = [
    ['an LCA admin', async (s) => s.admin],
    ["the club's rep", async (s) => s.rep],
    ['an assigned director', async (s) => {
      const director = await seedMember({ fullName: 'Player Six', email: address('director') })
      await seedTournamentDirector(s.eventId, director)
      return director
    }],
    ['the regional representative, with REGION_EVENTS_ON set', async (s) => {
      flags.regionOn = true
      await env.DB.prepare('UPDATE clubs SET region = ? WHERE id = ?').bind(REGION, s.clubId).run()
      return representativeOf(REGION)
    }],
  ]

  it.each(openers)('lets %s read the event and open a request, recorded in their name', async (_label, who) => {
    const s = await scene()
    const as = await who(s)
    const read = await getEvent(as, s.eventId)
    expect(read.status).toBe(200)
    expect(await read.json()).toMatchObject({ state: 'none', canAsk: true })
    const res = await post(as, s.eventId)
    expect(res.status).toBe(201)
    expect(await res.json()).toMatchObject({ state: 'asked' })
    expect(await requestsOf(s.eventId)).toEqual([expect.objectContaining({ requested_by: as, club_id: s.clubId, status: 'asked', version: 1, subject: DRAFT.subject, body_html: WORDS })])
  })

  it("refuses another club's rep, a plain member and a signed-out visitor, on every method that names the event, and never gives the data", async () => {
    const s = await scene()
    const request = await asked(s.rep, s.eventId)
    const otherClub = await seedClub({ name: 'Example Other Club' })
    const otherRep = await seedMember({ fullName: 'Player Seven', role: 'club_rep', clubId: otherClub, email: address('other') })
    const plain = await seedMember({ fullName: 'Player Eight', email: address('plain') })
    const before = await mailTables()
    for (const [label, as, status] of [['another club', otherRep, 403], ['a plain member', plain, 403], ['signed out', undefined, 401]] as const) {
      for (const res of [
        await getEvent(as, s.eventId),
        await post(as, s.eventId),
        await put(as, s.eventId, { ...ref(request), ...DRAFT }),
      ]) {
        expect(res.status, label).toBe(status)
        const body = await res.json<Row>()
        expect(Object.keys(body), label).toEqual(['error'])
      }
    }
    expect(await mailTables()).toEqual(before)
  })

  it('refuses the regional representative while REGION_EVENTS_ON is unset, and another region\'s representative with it set', async () => {
    const s = await scene()
    await env.DB.prepare('UPDATE clubs SET region = ? WHERE id = ?').bind(REGION, s.clubId).run()
    const representative = await representativeOf(REGION)
    const far = await representativeOf('Example Far Region')
    for (const [label, as, on] of [['switch unset', representative, false], ['another region', far, true]] as const) {
      flags.regionOn = on
      expect((await post(as, s.eventId)).status, label).toBe(403)
    }
    expect(await requestsOf(s.eventId)).toEqual([])
  })

  it('answers a partner listing, and an event that is not named well, 400 in words before the session is read', async () => {
    const { admin, eventId } = await scene()
    const listing = `${REQUESTS}?eventKind=listing&eventId=sample-spring-open`
    for (const [method, call] of [
      ['GET', () => invoke(requestsGet, { as: admin, path: listing })],
      ['POST', () => invoke(requestsPost, { method: 'POST', as: admin, path: listing, body: DRAFT, env: KEYED })],
      ['PUT', () => invoke(requestsPut, { method: 'PUT', as: admin, path: listing, body: { id: 'request-sample', version: 1, ...DRAFT } })],
    ] as const) {
      const res = await call()
      expect(res.status, method).toBe(400)
      expect(await res.json(), method).toEqual({ error: LISTING_ASK_WORDS })
    }
    expect((await invoke(requestsGet, { path: listing })).status).toBe(400)
    const noId = await invoke(requestsGet, { as: admin, path: `${REQUESTS}?eventKind=tournament` })
    expect(noId.status).toBe(400)
    expect(await noId.json()).toEqual({ error: NO_EVENT_ASK_WORDS })
    const noEvent = await invoke(requestsPost, { method: 'POST', as: admin, path: REQUESTS, body: DRAFT, env: KEYED })
    expect(noEvent.status).toBe(400)
    expect(await noEvent.json()).toEqual({ error: NO_EVENT_ASK_WORDS })
    expect(await requestsOf(eventId)).toEqual([])
  })

  it('counts no refused ask toward the hour: a hidden event or an empty draft uses none of it', { timeout: 60_000 }, async () => {
    const { admin, eventId } = await scene()
    const hits = async () => (await env.DB.prepare('SELECT COALESCE(SUM(hits), 0) AS n FROM rate_limits').first<{ n: number }>())!.n
    const before = await hits()
    expect((await post(admin, eventId, { ...DRAFT, bodyHtml: '' })).status).toBe(400)
    await env.DB.prepare('UPDATE tournaments SET is_visible = 0 WHERE id = ?').bind(eventId).run()
    expect((await post(admin, eventId)).status).toBe(409)
    expect(await hits()).toBe(before)
    await env.DB.prepare('UPDATE tournaments SET is_visible = 1 WHERE id = ?').bind(eventId).run()
    expect((await post(admin, eventId)).status).toBe(201)
    expect(await hits()).toBe(before + 1)
  })

  it('counts a member\'s requests an hour, and answers 429 in words with nothing saved; with no signing key it answers 503', { timeout: 60_000 }, async () => {
    const { admin, clubId } = await scene()
    const events: string[] = []
    for (let i = 0; i < 21; i++) events.push(await tournament(clubId, { name: `Sample Open ${i + 1}` }))
    const unkeyed = await invoke(requestsPost, { method: 'POST', as: admin, path: eventPath(events[0]), body: DRAFT, env: { SIGNING_SECRET: '' } })
    expect(unkeyed.status).toBe(503)
    expect(await unkeyed.json()).toEqual({ error: ASK_CANNOT_NOW_WORDS })
    expect(await requestsOf(events[0])).toEqual([])
    for (const eventId of events.slice(0, 20)) expect((await post(admin, eventId)).status).toBe(201)
    const busy = await post(admin, events[20])
    expect(busy.status).toBe(429)
    expect(await busy.json()).toEqual({ error: ASK_BUSY_WORDS })
    expect(await requestsOf(events[20])).toEqual([])
  })
})

describe('(c) one open request per event, and the events that may not be asked for', () => {
  it('refuses a second request while one is open, in words, saving nothing; a closed one lets another follow', async () => {
    const { rep, admin, eventId } = await scene()
    const first = await asked(rep, eventId)
    const before = await mailTables()
    const second = await post(admin, eventId, { subject: 'Sample second subject', bodyHtml: '<h2>The details</h2><p>Other sample words.</p>' })
    expect(second.status).toBe(409)
    expect(await second.json()).toEqual({ error: askRefusalWords('open') })
    expect(askRefusalWords('open')).toBe('This event already has a request open. Nothing was saved.')
    expect(await mailTables()).toEqual(before)
    // Withdrawn, a new one may be opened.
    expect((await close(rep, { id: first.id })).status).toBe(200)
    expect((await post(rep, eventId)).status).toBe(201)
    expect(await requestsOf(eventId)).toHaveLength(2)
  })

  it('answers 409 and never 500 when an open request is already in the table, or lands between the read and the write', async () => {
    const { rep, eventId } = await scene()
    await rawRequest({ eventId, status: 'being_written' })
    const res = await post(rep, eventId)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: askRefusalWords('open') })
    expect(await requestsOf(eventId)).toHaveLength(1)

    // Another open request lands after the read that found none and before the write.
    const other = await tournament(null, { name: 'Sample Other Open' })
    const landing = env.DB.prepare(`INSERT INTO announce_requests (id, event_kind, event_id, subject, body_html, status) VALUES ('request-landed', 'tournament', ?1, 'Sample landed', '<p>x</p>', 'asked')`).bind(other)
    const wrapped = new Proxy(env.DB, {
      get(target, prop) {
        if (prop === 'prepare') {
          return (sql: string) => {
            const statement = target.prepare(sql)
            if (!/^\s*INSERT INTO announce_requests/.test(sql)) return statement
            return {
              bind: (...values: unknown[]) => ({
                run: async () => {
                  await landing.run()
                  return statement.bind(...values).run()
                },
              }),
            }
          }
        }
        const value = Reflect.get(target, prop) as unknown
        return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value
      },
    })
    const admin = await seedMember({ fullName: 'Player Nine', role: 'lca_admin', email: address('nine') })
    const raced = await invoke(requestsPost, { method: 'POST', as: admin, path: eventPath(other), body: DRAFT, env: { DB: wrapped, ...KEYED } })
    expect(raced.status).toBe(409)
    expect(await raced.json()).toEqual({ error: askRefusalWords('open') })
    expect(await requestsOf(other)).toEqual([expect.objectContaining({ id: 'request-landed' })])
  })

  it('lets one of two requests made at once through, and answers the other 409', async () => {
    const { rep, admin, eventId } = await scene()
    const [one, two] = await Promise.all([post(rep, eventId), post(admin, eventId, { subject: 'Sample second subject', bodyHtml: '<h2>The details</h2><p>Other sample words.</p>' })])
    expect([one.status, two.status].sort()).toEqual([201, 409])
    expect(await requestsOf(eventId)).toHaveLength(1)
  })

  it('refuses an event waiting for LCA\'s approval, until it is approved', async () => {
    const { rep, eventId } = await scene()
    await env.DB.prepare('UPDATE tournaments SET needs_lca_approval = 1, approved_at = NULL WHERE id = ?').bind(eventId).run()
    const read = await getEvent(rep, eventId)
    expect(await read.json()).toMatchObject({ state: 'none', canAsk: false, whyNot: 'LCA has to approve this event before it can be announced.', draft: null })
    const res = await post(rep, eventId)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'LCA has to approve this event before it can be announced. Nothing was saved.' })
    expect(await requestsOf(eventId)).toEqual([])
    await env.DB.prepare(`UPDATE tournaments SET approved_at = datetime('now') WHERE id = ?`).bind(eventId).run()
    expect((await post(rep, eventId)).status).toBe(201)
  })

  it.each([
    ['hidden', async (id: string) => void (await env.DB.prepare('UPDATE tournaments SET is_visible = 0 WHERE id = ?').bind(id).run()), 'hidden'],
    ['over', async (id: string) => void (await env.DB.prepare(`UPDATE tournaments SET date = '2020-01-04', end_date = '2020-01-05' WHERE id = ?`).bind(id).run()), 'past'],
    ['over with no end date', async (id: string) => void (await env.DB.prepare(`UPDATE tournaments SET date = '2020-01-04', end_date = NULL WHERE id = ?`).bind(id).run()), 'past'],
    ['at two announcements', async (id: string) => markedLetters(id, 2), 'full'],
    ['gone', async (id: string) => void (await env.DB.prepare('DELETE FROM tournament_sections WHERE tournament_id = ?').bind(id).run(), await env.DB.prepare('DELETE FROM tournaments WHERE id = ?').bind(id).run()), 'gone'],
  ] as const)('refuses an event that is %s, in words, saving nothing', async (_label, change, fault) => {
    const { admin, eventId } = await scene()
    await change(eventId)
    const read = await getEvent(admin, eventId)
    expect(await read.json()).toMatchObject({ state: 'none', canAsk: false, whyNot: WHY_NOT[fault], draft: null })
    const res = await post(admin, eventId)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: askRefusalWords(fault) })
    expect(await requestsOf(eventId)).toEqual([])
  })

  it('lets one marked announcement be followed by a second request, and refuses a third request at two', async () => {
    const { admin, rep, eventId } = await scene()
    const first = await asked(rep, eventId)
    const letter = await started(admin, first)
    const made = await mark(admin, letter.id)
    expect('made' in made).toBe(true)
    if ('made' in made) await processCampaign(bindings, made.made.campaignId)
    // Its request no longer holds the event: a second is asked, started and marked.
    const second = await asked(rep, eventId, { subject: 'Sample second subject', bodyHtml: '<h2>The details</h2><p>Other sample words.</p>' })
    const again = await started(admin, second)
    const madeAgain = await mark(admin, again.id)
    expect('made' in madeAgain).toBe(true)
    if ('made' in madeAgain) await processCampaign(bindings, madeAgain.made.campaignId)
    const read = await getEvent(rep, eventId)
    expect(await read.json()).toMatchObject({ state: 'sent', canAsk: false, whyNot: WHY_NOT.full })
    const third = await post(rep, eventId)
    expect(third.status).toBe(409)
    expect(await third.json()).toEqual({ error: askRefusalWords('full') })
    expect(await requestsOf(eventId)).toHaveLength(2)
  })

  it('judges "over" on the Central day: an event on today stays askable until midnight in Chicago, and an event with no end date is over the day after', async () => {
    const { rep, eventId } = await scene()
    await env.DB.prepare(`UPDATE tournaments SET date = '2027-01-09', end_date = NULL WHERE id = ?`).bind(eventId).run()
    vi.useFakeTimers({ toFake: ['Date'] })
    // 11:30 PM Central on Saturday, January 9, 2027 is already the 10th in UTC.
    vi.setSystemTime(Date.UTC(2027, 0, 10, 5, 30))
    expect(await (await getEvent(rep, eventId)).json()).toMatchObject({ canAsk: true })
    // 12:30 AM Central on Sunday, January 10.
    vi.setSystemTime(Date.UTC(2027, 0, 10, 6, 30))
    expect(await (await getEvent(rep, eventId)).json()).toMatchObject({ canAsk: false, whyNot: 'This event is over.' })
    const res = await post(rep, eventId)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: askRefusalWords('past') })
    // A last day of the 10th keeps it askable at the same moment.
    await env.DB.prepare(`UPDATE tournaments SET end_date = '2027-01-10' WHERE id = ?`).bind(eventId).run()
    expect((await post(rep, eventId)).status).toBe(201)
  })

  it('judges "over" on the Central day across the clock changes in March and November', async () => {
    const { rep, eventId } = await scene()
    await env.DB.prepare(`UPDATE tournaments SET date = '2027-03-14', end_date = NULL WHERE id = ?`).bind(eventId).run()
    vi.useFakeTimers({ toFake: ['Date'] })
    // 11:30 PM Central on the 14th, in daylight time: 4:30 AM UTC on the 15th.
    vi.setSystemTime(Date.UTC(2027, 2, 15, 4, 30))
    expect(await (await getEvent(rep, eventId)).json()).toMatchObject({ canAsk: true })
    // 12:30 AM Central on the 15th.
    vi.setSystemTime(Date.UTC(2027, 2, 15, 5, 30))
    expect(await (await getEvent(rep, eventId)).json()).toMatchObject({ canAsk: false, whyNot: 'This event is over.' })
    await env.DB.prepare(`UPDATE tournaments SET date = '2027-11-07', end_date = NULL WHERE id = ?`).bind(eventId).run()
    // 11:30 PM Central on November 7, after the clocks went back: 5:30 AM UTC on the 8th.
    vi.setSystemTime(Date.UTC(2027, 10, 8, 5, 30))
    expect(await (await getEvent(rep, eventId)).json()).toMatchObject({ canAsk: true })
    vi.setSystemTime(Date.UTC(2027, 10, 8, 6, 30))
    expect(await (await getEvent(rep, eventId)).json()).toMatchObject({ canAsk: false })
  })
})

describe('(d) the draft, through the cleaner on every save', () => {
  it('takes a script out of the words with what it holds, and drops a pasted style and any other attribute', async () => {
    const { rep, eventId } = await scene()
    const dirty = '<h2 style="color:red">The details</h2><script>alert(1)</script><p style="font-size:40px" onclick="x()">Example words</p>'
    const row = await asked(rep, eventId, { subject: DRAFT.subject, bodyHtml: dirty })
    expect(row.body_html).toBe('<h2>The details</h2><p>Example words</p>')
    // The same on a save.
    const saved = await put(rep, eventId, { ...ref(row), subject: DRAFT.subject, bodyHtml: '<h2>The details</h2><p style="color:blue">More words<script>alert(2)</script></p>' })
    expect(saved.status).toBe(200)
    expect((await requestRow(String(row.id))).body_html).toBe('<h2>The details</h2><p>More words</p>')
    expect(JSON.stringify(await saved.json())).not.toMatch(/script|alert|style/)
  })

  it('refuses words the cleaner cannot keep, in the letter\'s words, saving nothing', async () => {
    const { rep, eventId } = await scene()
    const res = await post(rep, eventId, { subject: DRAFT.subject, bodyHtml: '<h2>The details</h2><p>Sample</p><textarea>' })
    expect(res.status).toBe(400)
    expect(await res.json<{ error: string }>()).toEqual({ error: expect.stringMatching(/email cannot keep/) })
    expect(await requestsOf(eventId)).toEqual([])
    const big = await post(rep, eventId, { subject: DRAFT.subject, bodyHtml: `<h2>The details</h2><p>${'é'.repeat(130_000)}</p>` })
    // Over the letter's input bound in UTF-8 bytes (130,000 characters, 260,000 bytes), refused by the contract itself.
    expect(big.status).toBe(400)
    expect(JSON.stringify(await big.json())).toContain('This announcement is too long for one email.')
    expect(await requestsOf(eventId)).toEqual([])
  })

  it('holds the subject to SUBJECT_MAX on a request and on a save, saving nothing for one character more', async () => {
    const { rep, eventId } = await scene()
    const tooLong = 'a'.repeat(SUBJECT_MAX + 1)
    const refused = await post(rep, eventId, { subject: tooLong, bodyHtml: WORDS })
    expect(refused.status).toBe(400)
    expect(await requestsOf(eventId)).toEqual([])
    const row = await asked(rep, eventId, { subject: 'a'.repeat(SUBJECT_MAX), bodyHtml: WORDS })
    expect(row.subject).toBe('a'.repeat(SUBJECT_MAX))
    const save = await put(rep, eventId, { ...ref(row), subject: tooLong, bodyHtml: WORDS })
    expect(save.status).toBe(400)
    expect(await requestRow(String(row.id))).toEqual(row)
    // An empty subject, or one with a line break, is refused as well.
    for (const subject of ['', '   ', 'Sample\nsubject']) expect((await put(rep, eventId, { ...ref(row), subject, bodyHtml: WORDS })).status, JSON.stringify(subject)).toBe(400)
    expect(await requestRow(String(row.id))).toEqual(row)
  })

  it('refuses a small heading before the first main one, on a request and on a save', async () => {
    const { rep, eventId } = await scene()
    const small = '<h3>A small heading</h3><p>Example words.</p><h2>The details</h2>'
    const refused = await post(rep, eventId, { subject: DRAFT.subject, bodyHtml: small })
    expect(refused.status).toBe(400)
    expect(await refused.json()).toEqual({ error: LETTER_STARTS_SMALL })
    expect(await requestsOf(eventId)).toEqual([])
    const row = await asked(rep, eventId)
    const save = await put(rep, eventId, { ...ref(row), subject: DRAFT.subject, bodyHtml: small })
    expect(save.status).toBe(400)
    expect(await save.json()).toEqual({ error: LETTER_STARTS_SMALL })
    expect(await requestRow(String(row.id))).toEqual(row)
  })

  it.each([
    ['empty words', ''],
    ['an empty paragraph', '<p></p>'],
    ['spaces', '<p>   </p>'],
    ['the untouched starter', starterLetter('club-tournament')],
  ])('refuses %s on a request and on a save, in words, saving nothing', async (_label, bodyHtml) => {
    const { rep, eventId } = await scene()
    const refused = await post(rep, eventId, { subject: DRAFT.subject, bodyHtml })
    expect(refused.status).toBe(400)
    expect(await refused.json()).toEqual({ error: EMPTY_DRAFT_WORDS })
    expect(await requestsOf(eventId)).toEqual([])
    const row = await asked(rep, eventId)
    const save = await put(rep, eventId, { ...ref(row), subject: DRAFT.subject, bodyHtml })
    expect(save.status).toBe(400)
    expect(await save.json()).toEqual({ error: EMPTY_DRAFT_WORDS })
    expect(await requestRow(String(row.id))).toEqual(row)
  })

  it('takes the starter with one part written', async () => {
    const { rep, eventId } = await scene()
    const row = await asked(rep, eventId, { subject: DRAFT.subject, bodyHtml: starterLetter('club-tournament').replace('<h2>The details</h2><p></p>', '<h2>The details</h2><p>Example words.</p>') })
    expect(String(row.body_html)).toContain('<p>Example words.</p>')
  })
})

describe('(e) PUT', () => {
  it('saves at the version read, moves the version, and refuses an old one with 409 in words', async () => {
    const { rep, eventId } = await scene()
    const row = await asked(rep, eventId)
    const saved = await put(rep, eventId, { ...ref(row), subject: 'Sample changed subject', bodyHtml: '<h2>The details</h2><p>Changed words.</p>' })
    expect(saved.status).toBe(200)
    const body = await saved.json<AnnounceRequestEvent>()
    expect(body.request).toMatchObject({ id: row.id, version: 2, subject: 'Sample changed subject', bodyHtml: '<h2>The details</h2><p>Changed words.</p>' })
    expect(await requestRow(String(row.id))).toMatchObject({ version: 2, subject: 'Sample changed subject', status: 'asked' })
    const old = await put(rep, eventId, { ...ref(row), ...DRAFT })
    expect(old.status).toBe(409)
    expect(await old.json()).toEqual({ error: CHANGED_WORDS })
    expect(await requestRow(String(row.id))).toMatchObject({ version: 2, subject: 'Sample changed subject' })
  })

  it('lets one of two saves at the same version through', async () => {
    const { rep, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    const [one, two] = await Promise.all([
      put(rep, eventId, { ...ref(row), subject: 'Sample subject one', bodyHtml: WORDS }),
      put(admin, eventId, { ...ref(row), subject: 'Sample subject two', bodyHtml: WORDS }),
    ])
    expect([one.status, two.status].sort()).toEqual([200, 409])
    expect((await requestRow(String(row.id))).version).toBe(2)
  })

  it('refuses a save in words once LCA has started on the request, and once it is withdrawn', async () => {
    const { rep, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    await started(admin, row)
    const current = await requestRow(String(row.id))
    expect(current.status).toBe('being_written')
    const started409 = await put(rep, eventId, { ...ref(current), ...DRAFT })
    expect(started409.status).toBe(409)
    expect(await started409.json()).toEqual({ error: STARTED_WORDS })
    expect(await requestRow(String(row.id))).toEqual(current)

    const other = await tournament((await requestRow(String(row.id))).club_id as string, { name: 'Sample Spring Open' })
    const second = await asked(rep, other)
    expect((await close(rep, { id: second.id })).status).toBe(200)
    const closed = await put(rep, other, { ...ref(await requestRow(String(second.id))), ...DRAFT })
    expect(closed.status).toBe(409)
    expect(await closed.json()).toEqual({ error: CLOSED_WORDS })
  })

  it('binds the event the guard checked: a request of another event is not found, and is not changed', async () => {
    const { rep, admin, eventId, clubId } = await scene()
    const mine = await asked(rep, eventId)
    const otherEvent = await tournament(clubId, { name: 'Sample Spring Open' })
    const otherClub = await seedClub({ name: 'Example Other Club' })
    const otherRep = await seedMember({ fullName: 'Player Seven', role: 'club_rep', clubId: otherClub, email: address('other') })
    const theirs = await tournament(otherClub, { name: 'Sample Other Open' })
    const before = await requestRow(String(mine.id))
    // Their own event in the address, my request's id in the body.
    const res = await put(otherRep, theirs, { ...ref(mine), ...DRAFT, subject: 'Sample taken over' })
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Not found' })
    // An admin names another of the club's events: the request is not that event's.
    expect((await put(admin, otherEvent, { ...ref(mine), ...DRAFT, subject: 'Sample taken over' })).status).toBe(404)
    expect((await put(rep, eventId, { id: 'request-nowhere', version: 1, ...DRAFT })).status).toBe(404)
    expect(await requestRow(String(mine.id))).toEqual(before)
  })
})

describe('(f) GET with an event', () => {
  const STARTER_HEADINGS = ['<h2>The details</h2>', '<h2>Good to know</h2>', '<h2>Who runs it</h2>']

  it('reads none with the draft made from the event: its subject, with weekdays, and the starter\'s headings', async () => {
    const { rep, eventId } = await scene()
    const read = await (await getEvent(rep, eventId)).json<AnnounceRequestEvent>()
    expect(read).toEqual({
      mode: 'event',
      eventKind: 'tournament',
      eventId,
      state: 'none',
      request: null,
      sentCount: null,
      sentAt: null,
      sent: null,
      closedReason: null,
      canAsk: true,
      whyNot: null,
      draft: { subject: `Sample Winter Open, ${weekday(DAY_ONE)}, Feb 6 to ${weekday(DAY_TWO)}, Feb 7, ${YEAR}`, bodyHtml: starterLetter('club-tournament') },
      event: expect.objectContaining({ v: 1, kind: 'tournament', id: eventId, name: 'Sample Winter Open', startDate: `${YEAR}-02-06`, endDate: `${YEAR}-02-07` }),
    })
    // The facts are the ones the email's look is drawn from, so the asker's preview is the email members get.
    expect(isEventFacts(read.event)).toBe(true)
    for (const heading of STARTER_HEADINGS) expect(read.draft?.bodyHtml).toContain(heading)
    // One day long, with no end date.
    await env.DB.prepare('UPDATE tournaments SET end_date = NULL WHERE id = ?').bind(eventId).run()
    expect((await (await getEvent(rep, eventId)).json<AnnounceRequestEvent>()).draft?.subject).toBe(`Sample Winter Open, ${weekday(DAY_ONE)}, Feb 6, ${YEAR}`)
  })

  it('reads asked with its words and when it was asked, then being written once a sender starts a letter', async () => {
    const { rep, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    const read = await (await getEvent(rep, eventId)).json<AnnounceRequestEvent>()
    expect(read).toMatchObject({ state: 'asked', canAsk: false, whyNot: WHY_NOT.open, draft: null, sentCount: null, sentAt: null, sent: null, closedReason: null })
    expect(read.request).toEqual({ id: row.id, version: 1, subject: DRAFT.subject, bodyHtml: WORDS, askedAt: row.created_at })
    expect(read.request?.askedAt).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/)
    await started(admin, row)
    const writing = await (await getEvent(rep, eventId)).json<AnnounceRequestEvent>()
    expect(writing).toMatchObject({ state: 'being_written', canAsk: false })
    expect(writing.request).toMatchObject({ id: row.id, version: 2, subject: DRAFT.subject, bodyHtml: WORDS })
  })

  it('reads being sent between the mark and the close, and sent with the count and the version that went', async () => {
    const letterWords = { subject: 'Sample changed subject for the send', bodyHtml: '<h2>The details</h2><p>Words the sender changed before sending.</p>' }
    const m = await marked({ words: letterWords })
    const sending = await (await getEvent(m.rep, m.eventId)).json<AnnounceRequestEvent>()
    expect(sending).toMatchObject({ state: 'being_sent', request: null, sentCount: null, sent: letterWords, closedReason: null, canAsk: true })
    expect(sending.sentAt).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d:00$/)

    await processCampaign(bindings, m.campaignId)
    const campaign = await campaignRow(m.campaignId)
    expect(campaign.status).toBe('completed')
    expect(Number(campaign.sent_count)).toBeGreaterThanOrEqual(2)
    const sent = await (await getEvent(m.rep, m.eventId)).json<AnnounceRequestEvent>()
    expect(sent).toMatchObject({ state: 'sent', request: null, sentCount: campaign.sent_count, sentAt: sending.sentAt, sent: letterWords })
    // The read is the campaign's, not the request's draft, which stays as the representative wrote it.
    expect(await requestRow(m.requestId)).toMatchObject({ subject: DRAFT.subject, body_html: WORDS, sent_count: campaign.sent_count })
    expect(sent.sent?.subject).not.toBe(DRAFT.subject)
  })

  it('reads a request that was withdrawn as none, with the day it was withdrawn in words', async () => {
    const { rep, eventId } = await scene()
    const row = await asked(rep, eventId)
    const res = await close(rep, { id: row.id })
    expect(res.status).toBe(200)
    const read = await (await getEvent(rep, eventId)).json<AnnounceRequestEvent>()
    expect(read).toMatchObject({ state: 'none', request: null, canAsk: true, sentCount: null })
    expect(read.closedReason).toMatch(/^This request was withdrawn on (Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}\.$/)
    expect(read.closedReason).toBe((await res.json<AnnounceRequestClosed>()).closedReason)
  })

  it.each([
    ['Saturday, January 9, 2027', Date.UTC(2027, 0, 10, 5, 30)],
    ['Sunday, January 10, 2027', Date.UTC(2027, 0, 10, 6, 30)],
    ['Saturday, March 13, 2027', Date.UTC(2027, 2, 14, 5, 30)],
    ['Monday, March 15, 2027', Date.UTC(2027, 2, 15, 5, 30)],
    ['Sunday, November 7, 2027', Date.UTC(2027, 10, 8, 5, 30)],
    ['Monday, November 8, 2027', Date.UTC(2027, 10, 8, 6, 30)],
  ])('writes the withdrawal day as "%s" for a withdrawal at that moment, by the Central day around midnight and the clock changes', async (day, moment) => {
    const { rep, eventId } = await scene()
    const id = await rawRequest({ eventId, requestedBy: rep })
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(moment)
    const res = await close(rep, { id })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ id, status: 'withdrawn', closedReason: `This request was withdrawn on ${day}.` })
    expect((await requestRow(id)).closed_reason).toBe(`This request was withdrawn on ${day}.`)
  })

  it('reads a decline as none with the reason LCA chose, readable as it stands', async () => {
    const { rep, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    expect((await close(admin, { id: row.id, reason: DECLINE_REASONS[2] })).status).toBe(200)
    const read = await (await getEvent(rep, eventId)).json<AnnounceRequestEvent>()
    expect(read).toMatchObject({ state: 'none', closedReason: "The event's details need fixing first. Change them, then ask again.", canAsk: true })
  })

  it('reads a campaign that reached nobody as sent with a count of 0, and never as a count of anyone', async () => {
    const m = await marked()
    // The service refuses every address: each row fails, and the campaign closes failed.
    emailBehavior.succeed = false
    emailBehavior.status = 422
    await processCampaign(bindings, m.campaignId)
    emailBehavior.succeed = true
    expect(await campaignRow(m.campaignId)).toMatchObject({ status: 'failed', sent_count: 0 })
    const read = await (await getEvent(m.rep, m.eventId)).json<AnnounceRequestEvent>()
    expect(read).toMatchObject({ state: 'sent', sentCount: 0, request: null })
    expect(read.sentAt).not.toBeNull()
    expect(SENT_TO_NO_ONE_WORDS).toBe('This announcement went to no one. LCA will look into it.')
    expect(sentMail()).toEqual([])
  })
})

describe('(g) GET with no event, for LCA\'s senders', () => {
  it('answers senders alone: a club rep, a plain member and a visitor never get the list', async () => {
    const { rep, admin, eventId } = await scene()
    await asked(rep, eventId)
    const plain = await seedMember({ fullName: 'Player Eight', email: address('plain') })
    const ok = await getOpen(admin)
    expect(ok.status).toBe(200)
    expect((await ok.json<AnnounceRequestOpen>()).requests).toHaveLength(1)
    for (const [as, status] of [[rep, 403], [plain, 403], [undefined, 401]] as const) {
      const res = await getOpen(as)
      expect(res.status).toBe(status)
      expect(Object.keys(await res.json<Row>())).toEqual(['error'])
      const one = await getOpen(as, '?id=anything')
      expect(one.status).toBe(status)
      expect(Object.keys(await one.json<Row>())).toEqual(['error'])
    }
  })

  it('lists the open requests oldest first, ties by their order in the table, with who asked, the club and the event', async () => {
    const { rep, admin, clubId } = await scene()
    const mk = async (name: string) => tournament(clubId, { name })
    const [a, b, c, d] = [await mk('Sample Open A'), await mk('Sample Open B'), await mk('Sample Open C'), await mk('Sample Open D')]
    const newest = await rawRequest({ id: 'request-newest', eventId: a, requestedBy: rep, createdAt: '2026-11-03 10:00:00', subject: 'Sample newest' })
    const oldest = await rawRequest({ id: 'request-oldest', eventId: b, requestedBy: rep, createdAt: '2026-11-01 10:00:00', subject: 'Sample oldest' })
    const tieFirst = await rawRequest({ id: 'request-tie-first', eventId: c, requestedBy: rep, createdAt: '2026-11-02 10:00:00', subject: 'Sample tie first' })
    const tieSecond = await rawRequest({ id: 'request-tie-second', eventId: d, requestedBy: rep, createdAt: '2026-11-02 10:00:00', subject: 'Sample tie second' })
    await rawRequest({ id: 'request-closed', eventId: await mk('Sample Open E'), status: 'withdrawn', createdAt: '2026-10-01 10:00:00' })
    const list = await (await getOpen(admin)).json<AnnounceRequestOpen>()
    expect(list.mode).toBe('open')
    expect(list.requests.map((r) => r.id)).toEqual([oldest, tieFirst, tieSecond, newest])
    expect(list.requests[0]).toEqual({
      id: oldest,
      version: 1,
      eventKind: 'tournament',
      eventId: b,
      eventName: 'Sample Open B',
      startDate: DAY_ONE,
      endDate: DAY_TWO,
      clubName: 'Example Chess Club',
      askedBy: 'Player Four',
      askedAt: '2026-11-01 10:00:00',
      subject: 'Sample oldest',
      status: 'asked',
      startedBy: null,
      startFault: null,
    })
    expect(JSON.stringify(list)).not.toMatch(/announce\.test\.lca/)
  })

  it('lists at most 100, the oldest, with one statement on the requests', { timeout: 60_000 }, async () => {
    const { admin } = await scene()
    const stamp = (minute: number) => new Date(Date.UTC(2026, 5, 1, 0, minute)).toISOString().slice(0, 19).replace('T', ' ')
    const statements: D1PreparedStatement[] = []
    for (let i = 0; i < 101; i++) {
      statements.push(
        env.DB.prepare(`INSERT INTO announce_requests (id, event_kind, event_id, subject, body_html, created_at) VALUES (?1, 'tournament', ?2, 'Sample subject', '<p>x</p>', ?3)`).bind(`request-limit-${i}`, `event-limit-${i}`, stamp(i + 1)),
      )
    }
    // The oldest is written last, so only its time puts it first.
    statements.push(env.DB.prepare(`INSERT INTO announce_requests (id, event_kind, event_id, subject, body_html, created_at) VALUES ('request-limit-oldest', 'tournament', 'event-limit-oldest', 'Sample subject', '<p>x</p>', '2026-01-01 00:00:00')`))
    await env.DB.batch(statements)
    const counted = countingDb()
    const res = await invoke(requestsGet, { as: admin, path: REQUESTS, env: { DB: counted.db } })
    const list = await res.json<AnnounceRequestOpen>()
    expect(list.requests).toHaveLength(100)
    expect(list.requests[0]?.id).toBe('request-limit-oldest')
    expect(list.requests.map((r) => r.id)).not.toContain('request-limit-100')
    expect(list.requests.map((r) => r.id)).not.toContain('request-limit-99')
    expect(counted.ran.filter((r) => r.sql.includes('announce_requests'))).toHaveLength(1)
  })

  it('shows a request whose event was deleted, with no name and why a Start would refuse it; and one with no one who asked', async () => {
    const { admin, clubId } = await scene()
    const id = await rawRequest({ eventId: 'event-deleted-sample', requestedBy: null, clubId })
    const list = await (await getOpen(admin)).json<AnnounceRequestOpen>()
    expect(list.requests).toHaveLength(1)
    expect(list.requests[0]).toMatchObject({ id, eventName: null, startDate: null, endDate: null, askedBy: null, clubName: 'Example Chess Club', startFault: 'This event no longer exists.' })
  })

  it('says in words why a Start from each request would be refused now, and nothing for one being written', async () => {
    const { rep, admin, clubId } = await scene()
    const ids: Record<string, string> = {}
    const cases: Array<[string, (id: string) => Promise<unknown>, string | null]> = [
      ['over', (id) => env.DB.prepare(`UPDATE tournaments SET date = '2020-01-04', end_date = '2020-01-05' WHERE id = ?`).bind(id).run(), 'This event is over.'],
      ['waiting', (id) => env.DB.prepare('UPDATE tournaments SET needs_lca_approval = 1, approved_at = NULL WHERE id = ?').bind(id).run(), 'LCA has to approve this event before it can be announced.'],
      ['hidden', (id) => env.DB.prepare('UPDATE tournaments SET is_visible = 0 WHERE id = ?').bind(id).run(), 'This event is hidden on the site.'],
      ['full', (id) => markedLetters(id, 2), WHY_NOT.full],
      ['fine', async () => undefined, null],
    ]
    let n = 0
    for (const [name, change] of cases) {
      const eventId = await tournament(clubId, { name: `Sample ${name} Open` })
      await change(eventId)
      ids[name] = await rawRequest({ eventId, requestedBy: rep, createdAt: `2026-11-0${++n} 10:00:00` })
    }
    const list = await (await getOpen(admin)).json<AnnounceRequestOpen>()
    for (const [name, , fault] of cases) expect(list.requests.find((r) => r.id === ids[name])?.startFault, name).toBe(fault)
    // Start the fine one: being written, it is not started again, so nothing is said.
    const row = await requestRow(ids.fine)
    await started(admin, row)
    const after = await (await getOpen(admin)).json<AnnounceRequestOpen>()
    expect(after.requests.find((r) => r.id === ids.fine)).toMatchObject({ status: 'being_written', startedBy: 'Player One', startFault: null })
  })

  it('reads one request by its id with its words, and answers 404 for one that is closed or not there', async () => {
    const { rep, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    const res = await getOpen(admin, `?id=${row.id}`)
    expect(res.status).toBe(200)
    const one = await res.json<AnnounceRequestOne>()
    expect(one.mode).toBe('one')
    expect(one.request).toMatchObject({ id: row.id, bodyHtml: WORDS, subject: DRAFT.subject, askedBy: 'Player Four', eventName: 'Sample Winter Open' })
    // Being written, still read.
    await started(admin, row)
    expect((await getOpen(admin, `?id=${row.id}`)).status).toBe(200)
    expect((await close(admin, { id: row.id, reason: DECLINE_REASONS[0] })).status).toBe(200)
    for (const id of [String(row.id), 'request-nowhere']) {
      const missing = await getOpen(admin, `?id=${id}`)
      expect(missing.status).toBe(404)
      expect(await missing.json()).toEqual({ error: 'Not found' })
    }
  })
})

describe('(h) Start from a request', () => {
  it('copies the subject and words, carries the request, stores no hash, and marks it being written by the sender', async () => {
    const { rep, admin, eventId, clubId } = await scene()
    const row = await asked(rep, eventId)
    const res = await startFrom(admin, ref(row))
    expect(res.status).toBe(201)
    const issue = (await res.json<{ issue: { id: string; subject: string; bodyHtml: string } }>()).issue
    expect(issue).toMatchObject({ subject: DRAFT.subject, bodyHtml: WORDS })
    const letter = await letterRow(issue.id)
    expect(letter).toMatchObject({ list_id: TOURNAMENTS_LIST_ID, subject: DRAFT.subject, body_html: WORDS, request_id: row.id, event_kind: 'tournament', event_id: eventId, club_id: clubId, started_words_hash: null, month_label: MONTH, created_by: admin })
    expect(JSON.parse(String(letter.event_json))).toMatchObject({ id: eventId, name: 'Sample Winter Open', clubId })
    expect(await requestRow(String(row.id))).toMatchObject({ status: 'being_written', started_by: admin, version: 2, requested_by: rep, subject: DRAFT.subject, body_html: WORDS })
  })

  it('copies only cleaned words: markup that reached the table by another road is cleaned again', async () => {
    const { admin, eventId } = await scene()
    const id = await rawRequest({ eventId })
    await env.DB.prepare(`UPDATE announce_requests SET body_html = '<h2>The details</h2><p style="color:red">Example words</p><script>alert(1)</script>' WHERE id = ?`).bind(id).run()
    const letter = await started(admin, { id, version: 1 })
    expect((await letterRow(letter.id)).body_html).toBe('<h2>The details</h2><p>Example words</p>')
  })

  it('takes the request\'s own event and club, and ignores an event or club the body names', async () => {
    const { rep, admin, eventId, clubId } = await scene()
    const row = await asked(rep, eventId)
    const otherClub = await seedClub({ name: 'Example Other Club' })
    const otherEvent = await tournament(otherClub, { name: 'Sample Other Open' })
    const res = await startFrom(admin, ref(row), { event: { kind: 'tournament', id: otherEvent }, clubId: otherClub })
    expect(res.status).toBe(201)
    const letter = await letterRow((await res.json<{ issue: { id: string } }>()).issue.id)
    expect(letter).toMatchObject({ event_id: eventId, club_id: clubId, request_id: row.id })
  })

  it('leaves a letter sendable as it stands: the page\'s Send marks it, and its request is sent', async () => {
    const { rep, admin, eventId, repAddress } = await scene()
    const row = await asked(rep, eventId)
    const letter = await started(admin, row)
    const res = await invoke(sendPost, { method: 'POST', as: admin, path: kindPath(`${NEWSLETTER}/issue/send`), body: { issueId: letter.id, version: letter.version } })
    expect(res.status).toBe(201)
    const campaignId = (await res.json<{ campaignId: string }>()).campaignId
    await flushWaitUntil()
    const campaign = await campaignRow(campaignId)
    expect(campaign).toMatchObject({ status: 'completed', subject: DRAFT.subject, body_html: WORDS })
    expect(await requestRow(String(row.id))).toMatchObject({ status: 'sent', campaign_id: campaignId, closed_by: admin, sent_count: campaign.sent_count })
    expect(sentMail().map((e) => e.to)).toEqual([repAddress])
  })

  it('refuses a request that was withdrawn, saved since the read, or started by someone else, 409 in words, writing nothing', async () => {
    const { rep, admin, eventId, clubId } = await scene()
    const withdrawn = await asked(rep, eventId)
    expect((await close(rep, { id: withdrawn.id })).status).toBe(200)
    const second = await asked(rep, eventId)
    const saved = await put(rep, eventId, { ...ref(second), subject: 'Sample saved since', bodyHtml: WORDS })
    expect(saved.status).toBe(200)
    const third = await tournament(clubId, { name: 'Sample Third Open' })
    const taken = await asked(rep, third)
    await started(admin, taken)

    const before = await mailTables()
    for (const [label, request] of [
      ['withdrawn', ref(await requestRow(String(withdrawn.id)))],
      ['an old version', ref(second)],
      ['being written', ref(await requestRow(String(taken.id)))],
    ] as const) {
      const res = await startFrom(admin, request)
      expect(res.status, label).toBe(409)
      expect(await res.json(), label).toEqual({ error: REQUEST_NOT_WAITING_WORDS })
    }
    // The tables are as the first start left them: one letter, for the third request.
    const after = await mailTables()
    expect(after.newsletter_issues).toHaveLength(1)
    expect(after.email_campaigns).toEqual(before.email_campaigns)
    expect(after.announce_requests).toEqual(before.announce_requests)
    // At the version read it starts.
    const current = await requestRow(String(second.id))
    expect(current.version).toBe(2)
    expect((await startFrom(admin, ref(current))).status).toBe(201)
  })

  it('starts at the version read, and refuses the same Start with the version it had before the save', async () => {
    const { rep, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    await put(rep, eventId, { ...ref(row), subject: 'Sample saved since', bodyHtml: WORDS })
    const before = await mailTables()
    expect((await startFrom(admin, ref(row))).status).toBe(409)
    expect(await mailTables()).toEqual(before)
    const letter = await started(admin, await requestRow(String(row.id)))
    expect((await letterRow(letter.id)).subject).toBe('Sample saved since')
  })

  it('refuses a request whose event cannot be announced now, in the event\'s words, leaving it asked', async () => {
    const { rep, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    await env.DB.prepare('UPDATE tournaments SET is_visible = 0 WHERE id = ?').bind(eventId).run()
    const before = await mailTables()
    const res = await startFrom(admin, ref(row))
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'This event is hidden on the site. Nothing was saved.' })
    expect(await mailTables()).toEqual(before)
  })

  it('refuses a club rep and a signed-out visitor a Start, whoever asked', async () => {
    const { rep, eventId } = await scene()
    const row = await asked(rep, eventId)
    const before = await mailTables()
    expect((await startFrom(rep, ref(row))).status).toBe(403)
    expect((await startFrom(undefined, ref(row))).status).toBe(401)
    expect(await mailTables()).toEqual(before)
  })

  it('writes nothing when the request is withdrawn or saved between the read and the write', async () => {
    const { rep, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    for (const between of [
      env.DB.prepare(`UPDATE announce_requests SET status = 'withdrawn', version = version + 1 WHERE id = ?`).bind(row.id),
      env.DB.prepare(`UPDATE announce_requests SET subject = 'Sample saved between', version = version + 1 WHERE id = ?`).bind(row.id),
    ]) {
      await env.DB.prepare(`UPDATE announce_requests SET status = 'asked', subject = ?2, version = 1 WHERE id = ?1`).bind(row.id, DRAFT.subject).run()
      const res = await startFrom(admin, { id: String(row.id), version: 1 }, {}, landsFirst(between))
      expect(res.status).toBe(409)
      expect(await res.json()).toEqual({ error: REQUEST_NOT_WAITING_WORDS })
      expect((await mailTables()).newsletter_issues).toEqual([])
      expect(await requestRow(String(row.id))).toMatchObject({ started_by: null })
      expect((await requestRow(String(row.id))).status).not.toBe('being_written')
    }
  })

  it('lets only one of two senders racing on one request take it, and one letter carries it', async () => {
    const { rep, admin, eventId } = await scene()
    const other = await seedMember({ fullName: 'Player Nine', role: 'lca_admin', email: address('nine') })
    const row = await asked(rep, eventId)
    const [one, two] = await Promise.all([startFrom(admin, ref(row)), startFrom(other, ref(row))])
    expect([one.status, two.status].sort()).toEqual([201, 409])
    expect(await carrying(String(row.id))).toHaveLength(1)
    const now = await requestRow(String(row.id))
    expect(now).toMatchObject({ status: 'being_written', version: 2 })
    expect([admin, other]).toContain(now.started_by)
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM newsletter_issues WHERE campaign_id IS NULL AND set_aside_at IS NULL').first<{ n: number }>())?.n).toBe(1)
  })
})

describe('(i) a letter set aside, reused or held', () => {
  /** Two events of one club, each with a request from the rep. */
  async function two() {
    const s = await scene()
    const eventB = await tournament(s.clubId, { name: 'Sample Spring Open' })
    const a = await asked(s.rep, s.eventId, { subject: 'Sample subject A', bodyHtml: '<h2>The details</h2><p>Words of A.</p>' })
    const b = await asked(s.rep, eventB, { subject: 'Sample subject B', bodyHtml: '<h2>The details</h2><p>Words of B.</p>' })
    return { ...s, eventB, a, b }
  }

  it('returns the request of a set-aside letter to asked, and clears its link there', async () => {
    const t = await two()
    const first = await started(t.admin, t.a)
    expect(await requestRow(String(t.a.id))).toMatchObject({ status: 'being_written', started_by: t.admin })
    const res = await startFrom(t.admin, ref(t.b))
    expect(res.status).toBe(201)
    const second = (await res.json<{ issue: { id: string } }>()).issue.id
    expect(second).not.toBe(first.id)
    const aside = await letterRow(first.id)
    expect(aside.set_aside_at).not.toBeNull()
    expect(aside.request_id).toBeNull()
    expect(await requestRow(String(t.a.id))).toMatchObject({ status: 'asked', started_by: null, subject: 'Sample subject A', body_html: '<h2>The details</h2><p>Words of A.</p>' })
    expect(await requestRow(String(t.b.id))).toMatchObject({ status: 'being_written', started_by: t.admin })
    expect((await letterRow(second)).request_id).toBe(t.b.id)
    expect(await carrying(String(t.a.id))).toEqual([])
    // Its version moved, so a list read before the Start no longer starts it; the new one does.
    const returned = await requestRow(String(t.a.id))
    expect(returned.version).toBeGreaterThan(Number(t.a.version) + 1)
    expect((await startFrom(t.admin, ref(t.a))).status).toBe(409)
    const again = await startFrom(t.admin, ref(returned))
    expect(again.status).toBe(201)
    expect(await requestRow(String(t.b.id))).toMatchObject({ status: 'asked', started_by: null })
    expect(await requestRow(String(t.a.id))).toMatchObject({ status: 'being_written' })
  })

  it('sets a letter aside for a Start from a starter too, and returns its request to asked', async () => {
    const t = await two()
    const first = await started(t.admin, t.a)
    const res = await startStarter(t.admin, t.eventB)
    expect(res.status).toBe(201)
    expect((await letterRow(first.id)).set_aside_at).not.toBeNull()
    expect((await letterRow(first.id)).request_id).toBeNull()
    expect(await requestRow(String(t.a.id))).toMatchObject({ status: 'asked', started_by: null })
    expect(await requestRow(String(t.b.id))).toMatchObject({ status: 'asked' })
  })

  it.each([
    ['another request', 'request'],
    ['a starter', 'starter'],
  ])('reuses an open letter that holds no words for %s, clearing its link and returning its first request to asked', async (_label, source) => {
    const t = await two()
    const first = await started(t.admin, t.a)
    // The letter is written back to what a Start gives: the starter's headings and its own subject.
    const letterNow = await letterRow(first.id)
    const subject = startSubject('tournament', MONTH, String(letterNow.event_json))
    const version = await saveLetter(t.admin, first.id, first.version, { subject, bodyHtml: starterLetter('club-tournament') })
    expect(version).toBeGreaterThan(first.version)
    const res = source === 'request' ? await startFrom(t.admin, ref(t.b)) : await startStarter(t.admin, t.eventB)
    expect(res.status).toBe(201)
    expect((await res.json<{ issue: { id: string } }>()).issue.id).toBe(first.id)
    const reused = await letterRow(first.id)
    expect(reused.set_aside_at).toBeNull()
    expect(reused.event_id).toBe(t.eventB)
    expect(reused.request_id).toBe(source === 'request' ? t.b.id : null)
    expect(reused.started_words_hash === null).toBe(source === 'request')
    expect(await requestRow(String(t.a.id))).toMatchObject({ status: 'asked', started_by: null })
    expect(await requestRow(String(t.b.id))).toMatchObject(source === 'request' ? { status: 'being_written', started_by: t.admin } : { status: 'asked' })
    expect(await carrying(String(t.a.id))).toEqual([])
  })

  it.each(['eventHidden', 'eventPast', 'eventGone', 'eventAwaitingApproval', 'eventFull'])('keeps the request being written and its link when the worker holds the letter, for %s', async (cause) => {
    const { rep, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    const letter = await started(admin, row)
    await makeDue(letter.id, admin)
    if (cause === 'eventHidden') await env.DB.prepare('UPDATE tournaments SET is_visible = 0 WHERE id = ?').bind(eventId).run()
    if (cause === 'eventPast') await env.DB.prepare(`UPDATE tournaments SET date = '2020-01-04', end_date = '2020-01-05' WHERE id = ?`).bind(eventId).run()
    if (cause === 'eventGone') {
      await env.DB.prepare('DELETE FROM tournament_sections WHERE tournament_id = ?').bind(eventId).run()
      await env.DB.prepare('DELETE FROM tournaments WHERE id = ?').bind(eventId).run()
    }
    if (cause === 'eventAwaitingApproval') await env.DB.prepare('UPDATE tournaments SET needs_lca_approval = 1 WHERE id = ?').bind(eventId).run()
    if (cause === 'eventFull') await markedLetters(eventId, 2)
    const report = await sendDueLetter(bindings, TOURNAMENTS_LIST_ID)
    expect(report.letter).toMatchObject({ kind: 'held', cause })
    const held = await letterRow(letter.id)
    expect(held).toMatchObject({ send_at: null, campaign_id: null, set_aside_at: null, request_id: row.id })
    expect(held.held_reason).not.toBeNull()
    const request = await requestRow(String(row.id))
    expect(request).toMatchObject({ status: 'being_written', started_by: admin, campaign_id: null })
    // The representative still reads it as being written, and its link still names the letter.
    expect((await carrying(String(row.id))).map((l) => l.id)).toEqual([letter.id])
    if (cause === 'eventHidden') expect(await (await getEvent(rep, eventId)).json()).toMatchObject({ state: 'being_written' })
  })
})

describe('(j) decline and withdraw', () => {
  it.each(DECLINE_REASONS)('lets a sender decline an asked request with "%s", recorded as a decline by that sender', async (reason) => {
    const { rep, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    const res = await close(admin, { id: row.id, reason })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ id: row.id, status: 'declined', closedReason: reason })
    expect(await requestRow(String(row.id))).toMatchObject({ status: 'declined', closed_by: admin, closed_reason: reason, started_by: null, version: 2, requested_by: rep, subject: DRAFT.subject, body_html: WORDS })
  })

  it('refuses a reason that is not on the list, 400 in words, changing nothing', async () => {
    const { rep, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    for (const reason of ['Sample reason LCA never offered.', DECLINE_REASONS[0].toLowerCase(), '', `${DECLINE_REASONS[0]} `]) {
      const res = await close(admin, { id: row.id, reason })
      expect(res.status, reason).toBe(400)
      expect(await res.json(), reason).toEqual({ error: DECLINE_REASON_WORDS })
    }
    expect(await requestRow(String(row.id))).toEqual(row)
  })

  it('clears the letter\'s link in the same step when a sender declines a request being written', async () => {
    const { rep, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    const letter = await started(admin, row)
    const res = await close(admin, { id: row.id, reason: DECLINE_REASONS[1] })
    expect(res.status).toBe(200)
    expect(await requestRow(String(row.id))).toMatchObject({ status: 'declined', started_by: null, closed_by: admin })
    // The letter stays the open draft with its words, and no longer carries the request.
    expect(await letterRow(letter.id)).toMatchObject({ request_id: null, campaign_id: null, set_aside_at: null, subject: DRAFT.subject, body_html: WORDS })
    expect(await carrying(String(row.id))).toEqual([])
  })

  it('gives a manager who is not a sender a 404 for a reason, and a plain member, another club\'s rep and a visitor too', async () => {
    const { rep, eventId } = await scene()
    const row = await asked(rep, eventId)
    const plain = await seedMember({ fullName: 'Player Eight', email: address('plain') })
    const otherClub = await seedClub({ name: 'Example Other Club' })
    const otherRep = await seedMember({ fullName: 'Player Seven', role: 'club_rep', clubId: otherClub, email: address('other') })
    for (const as of [rep, plain, otherRep]) {
      const res = await close(as, { id: row.id, reason: DECLINE_REASONS[0] })
      expect(res.status).toBe(404)
      expect(await res.json()).toEqual({ error: 'Not found' })
    }
    expect((await close(undefined, { id: row.id, reason: DECLINE_REASONS[0] })).status).toBe(401)
    expect(await requestRow(String(row.id))).toEqual(row)
  })

  it('lets a club rep withdraw an asked request, in the Central day\'s words, and not one being written', async () => {
    const { rep, admin, eventId, clubId } = await scene()
    const row = await asked(rep, eventId)
    const res = await close(rep, { id: row.id })
    expect(res.status).toBe(200)
    const body = await res.json<AnnounceRequestClosed>()
    expect(body).toMatchObject({ id: row.id, status: 'withdrawn' })
    expect(body.closedReason).toMatch(/^This request was withdrawn on [A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2}, \d{4}\.$/)
    expect(await requestRow(String(row.id))).toMatchObject({ status: 'withdrawn', closed_by: rep, closed_reason: body.closedReason, version: 2 })
    // Withdrawn twice: closed.
    const twice = await close(rep, { id: row.id })
    expect(twice.status).toBe(409)
    expect(await twice.json()).toEqual({ error: CLOSED_WORDS })

    const other = await tournament(clubId, { name: 'Sample Spring Open' })
    const writing = await asked(rep, other)
    await started(admin, writing)
    const before = await requestRow(String(writing.id))
    const refused = await close(rep, { id: writing.id })
    expect(refused.status).toBe(409)
    expect(await refused.json()).toEqual({ error: STARTED_NO_WITHDRAW_WORDS })
    expect(await requestRow(String(writing.id))).toEqual(before)
  })

  it('gives another club\'s rep, a plain member and an unknown id the one 404, changing nothing, and a visitor a 401', async () => {
    const { rep, eventId } = await scene()
    const row = await asked(rep, eventId)
    const otherClub = await seedClub({ name: 'Example Other Club' })
    const otherRep = await seedMember({ fullName: 'Player Seven', role: 'club_rep', clubId: otherClub, email: address('other') })
    const plain = await seedMember({ fullName: 'Player Eight', email: address('plain') })
    const unknown = await close(rep, { id: 'request-nowhere' })
    expect(unknown.status).toBe(404)
    const answer = await unknown.json()
    for (const as of [otherRep, plain]) {
      const res = await close(as, { id: row.id })
      expect(res.status).toBe(404)
      expect(await res.json()).toEqual(answer)
    }
    expect((await close(undefined, { id: row.id })).status).toBe(401)
    expect(await requestRow(String(row.id))).toEqual(row)
  })

  it('records a call by what it asked, not by role: an admin without a reason withdraws, with one declines', async () => {
    const { rep, admin, eventId, clubId } = await scene()
    const one = await asked(rep, eventId)
    const withdrawn = await close(admin, { id: one.id })
    expect(withdrawn.status).toBe(200)
    expect(await requestRow(String(one.id))).toMatchObject({ status: 'withdrawn', closed_by: admin })
    expect((await withdrawn.json<AnnounceRequestClosed>()).status).toBe('withdrawn')
    const other = await tournament(clubId, { name: 'Sample Spring Open' })
    const two = await asked(rep, other)
    const declined = await close(admin, { id: two.id, reason: DECLINE_REASONS[3] })
    expect((await declined.json<AnnounceRequestClosed>()).status).toBe('declined')
    expect(await requestRow(String(two.id))).toMatchObject({ status: 'declined', closed_by: admin })
  })

  it('answers a withdrawal that loses to a Start as being written, not as closed, and changes nothing', async () => {
    const { rep, eventId } = await scene()
    const row = await asked(rep, eventId)
    // A Start takes the request between the withdrawal's read and its write.
    const raced = {
      prepare: (sql: string) => {
        const real = env.DB.prepare(sql)
        if (!sql.includes("SET status = 'withdrawn'")) return real
        return {
          bind: (...values: unknown[]) => ({
            run: async () => {
              await env.DB.prepare(`UPDATE announce_requests SET status = 'being_written', version = version + 1 WHERE id = ?1`).bind(row.id).run()
              return real.bind(...values).run()
            },
          }),
        }
      },
      batch: (statements: D1PreparedStatement[]) => env.DB.batch(statements),
    } as unknown as D1Database
    const res = await invoke(requestsDelete, { method: 'DELETE', as: rep, path: REQUESTS, body: { id: String(row.id) }, env: { DB: raced } })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: STARTED_NO_WITHDRAW_WORDS })
    expect(await requestRow(String(row.id))).toMatchObject({ status: 'being_written', closed_reason: null, closed_by: null })
  })

  it('refuses to decline or withdraw a request that is already closed or sent, in words', async () => {
    const m = await marked()
    for (const call of [close(m.admin, { id: m.requestId, reason: DECLINE_REASONS[0] }), close(m.rep, { id: m.requestId })]) {
      const res = await call
      expect(res.status).toBe(409)
      expect(await res.json()).toEqual({ error: CLOSED_WORDS })
    }
    expect(await requestRow(m.requestId)).toMatchObject({ status: 'sent' })
  })
})

describe('(k) the mark, the close and Stop', () => {
  it('closes the request as sent when the mark takes: the campaign, the minute, the sender, in the same step', { timeout: 60_000 }, async () => {
    const { rep, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    const letter = await started(admin, row)
    const sender = await seedMember({ fullName: 'Player Nine', role: 'lca_admin', email: address('nine') })
    const row2 = await letterRow(letter.id)
    const made = await createLetterCampaign(env.DB, { listId: TOURNAMENTS_LIST_ID, issueId: letter.id, version: Number(row2.version), createdBy: sender, linkCheck: await linkKeyCheck((env as unknown as Env).MAIL_LINK_SECRET as string) })
    expect('made' in made).toBe(true)
    const campaignId = 'made' in made ? made.made.campaignId : ''
    const request = await requestRow(String(row.id))
    expect(request).toMatchObject({ status: 'sent', campaign_id: campaignId, closed_by: sender, sent_count: null, version: 3, requested_by: rep, started_by: admin })
    expect(String(request.sent_at)).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d:00$/)
    expect((await letterRow(letter.id)).campaign_id).toBe(campaignId)
    // The event is no longer held by it: another request may follow.
    expect((await post(rep, eventId)).status).toBe(201)
  })

  it('closes nothing when the mark is refused: a stale version, a send already going, an event at two announcements', { timeout: 60_000 }, async () => {
    const { rep, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    const letter = await started(admin, row)
    const check = await linkKeyCheck((env as unknown as Env).MAIL_LINK_SECRET as string)
    const stale = await createLetterCampaign(env.DB, { listId: TOURNAMENTS_LIST_ID, issueId: letter.id, version: letter.version + 7, createdBy: admin, linkCheck: check })
    expect('made' in stale).toBe(false)

    await env.DB.prepare(`INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, status, created_by, list_id) VALUES ('campaign-sample-going', 'Sample', '<p>x</p>', '{}', 1, 'sending', ?, ?)`).bind(admin, TOURNAMENTS_LIST_ID).run()
    const busy = await createLetterCampaign(env.DB, { listId: TOURNAMENTS_LIST_ID, issueId: letter.id, version: letter.version, createdBy: admin, linkCheck: check })
    expect('made' in busy).toBe(false)
    await env.DB.prepare(`DELETE FROM email_campaigns WHERE id = 'campaign-sample-going'`).run()

    await markedLetters(eventId, 2)
    const full = await createLetterCampaign(env.DB, { listId: TOURNAMENTS_LIST_ID, issueId: letter.id, version: letter.version, createdBy: admin, linkCheck: check })
    expect('made' in full).toBe(false)
    expect(await requestRow(String(row.id))).toMatchObject({ status: 'being_written', campaign_id: null, sent_at: null, closed_by: null, sent_count: null, started_by: admin })
    expect((await letterRow(letter.id)).campaign_id).toBeNull()
  })

  it('closes no other request: the mark of one event leaves another event\'s request as it was', { timeout: 60_000 }, async () => {
    const { rep, admin, eventId, clubId } = await scene()
    const other = await tournament(clubId, { name: 'Sample Spring Open' })
    const bystander = await asked(rep, other)
    const row = await asked(rep, eventId)
    const letter = await started(admin, row)
    expect('made' in (await mark(admin, letter.id))).toBe(true)
    expect(await requestRow(String(bystander.id))).toEqual(bystander)
    expect(await requestRow(String(row.id))).toMatchObject({ status: 'sent' })
  })

  it('writes the count once and sends exactly one email, to the requester, when the send closes; a second close sends none', { timeout: 60_000 }, async () => {
    const m = await marked()
    expect(sentMail()).toEqual([])
    expect(await requestRow(m.requestId)).toMatchObject({ sent_count: null })
    const run = await processCampaign(bindings, m.campaignId)
    expect(run.done).toBe(true)
    const campaign = await campaignRow(m.campaignId)
    expect(campaign.status).toBe('completed')
    const count = Number(campaign.sent_count)
    expect(count).toBeGreaterThanOrEqual(2)
    expect(await requestRow(m.requestId)).toMatchObject({ status: 'sent', sent_count: count })
    const mail = sentMail()
    expect(mail).toHaveLength(1)
    expect(mail[0]).toMatchObject({ to: m.repAddress, subject: SENT_SUBJECT })
    expect(mail[0].html).toContain('Sample Winter Open')
    expect(mail[0].html).toContain(`Sent to ${count} people on `)
    expect(mail[0].html).toContain(`/tournaments/${encodeURIComponent(m.eventId)}`)
    expect(mail[0].text).toContain('Sample Winter Open')
    for (const text of [mail[0].html, mail[0].text ?? '']) {
      expect(text).not.toMatch(/USCF/)
      expect(text).not.toMatch(/[\u2013\u2014]/)
      expect(text).not.toMatch(/\b(?:LA|Louisiana),? \d{5}\b/)
    }
    // Run again: the sweep, the close step itself and a second run of the campaign send none, and change nothing.
    expect(await processCampaign(bindings, m.campaignId)).toMatchObject({ sent: 0, failed: 0 })
    await closeAgain(m.campaignId)
    await closeAgain(m.campaignId)
    expect(sentMail()).toHaveLength(1)
    expect(await requestRow(m.requestId)).toMatchObject({ sent_count: count })
  })

  it.each([
    ['Sat, Jan 9 at 7:00 PM', '2027-01-10 01:00:00', 'Saturday, January 9, 2027 at 7:00 PM'],
    ['just before midnight in Chicago', '2027-01-10 05:59:00', 'Saturday, January 9, 2027 at 11:59 PM'],
    ['just after midnight in Chicago', '2027-01-10 06:01:00', 'Sunday, January 10, 2027 at 12:01 AM'],
    ['summer time', '2027-07-10 00:30:00', 'Friday, July 9, 2027 at 7:30 PM'],
    ['just before the clocks go forward', '2027-03-14 07:59:00', 'Sunday, March 14, 2027 at 1:59 AM'],
    ['just after the clocks go forward', '2027-03-14 08:01:00', 'Sunday, March 14, 2027 at 3:01 AM'],
    ['after the clocks go back', '2027-11-07 07:30:00', 'Sunday, November 7, 2027 at 1:30 AM'],
  ])('tells the time it was sent in Central with its weekday, "7:00 PM" style: %s', async (_label, sentAt, words) => {
    const m = await marked()
    await env.DB.prepare('UPDATE announce_requests SET sent_at = ? WHERE id = ?').bind(sentAt, m.requestId).run()
    await processCampaign(bindings, m.campaignId)
    const mail = sentMail()
    expect(mail).toHaveLength(1)
    expect(mail[0].html).toContain(`on ${words}.`)
    expect(mail[0].text).toContain(`on ${words}.`)
  })

  it('writes the count and says "1 person" for one, and sends the email', { timeout: 60_000 }, async () => {
    const m = await marked({ repMember: { membershipStatus: 'expired' } })
    await env.DB.prepare(`DELETE FROM email_campaign_recipients WHERE campaign_id = ? AND rowid NOT IN (SELECT MIN(rowid) FROM email_campaign_recipients WHERE campaign_id = ?)`).bind(m.campaignId, m.campaignId).run()
    await processCampaign(bindings, m.campaignId)
    expect(await requestRow(m.requestId)).toMatchObject({ sent_count: 1 })
    expect(sentMail()).toHaveLength(1)
    expect(sentMail()[0].html).toContain('Sent to 1 person on ')
  })

  it('sends none for a campaign that fails with every row, or that reaches no one, and leaves the count at 0', { timeout: 60_000 }, async () => {
    const failed = await marked()
    emailBehavior.succeed = false
    emailBehavior.status = 422
    const rows = (await env.DB.prepare('SELECT COUNT(*) AS n FROM email_campaign_recipients WHERE campaign_id = ?').bind(failed.campaignId).first<{ n: number }>())!.n
    const before = fetchCount
    await processCampaign(bindings, failed.campaignId)
    // One call to the service for each row, and none for the representative.
    expect(fetchCount - before).toBe(rows)
    emailBehavior.succeed = true
    expect(await campaignRow(failed.campaignId)).toMatchObject({ status: 'failed', sent_count: 0 })
    expect(await requestRow(failed.requestId)).toMatchObject({ status: 'sent', sent_count: 0 })
    expect(sentMail()).toEqual([])
    await closeAgain(failed.campaignId)
    expect(sentMail()).toEqual([])

    // An event that has passed ends the send with nothing sent, and the service is well.
    const over = await marked()
    await env.DB.prepare(`UPDATE tournaments SET date = '2020-01-04', end_date = '2020-01-05' WHERE id = ?`).bind(over.eventId).run()
    await env.DB.prepare(`UPDATE email_campaigns SET filter_json = json_set(filter_json, '$.event.startDate', '2020-01-04', '$.event.endDate', '2020-01-05') WHERE id = ?`).bind(over.campaignId).run()
    await processCampaign(bindings, over.campaignId)
    expect(await campaignRow(over.campaignId)).toMatchObject({ status: 'failed', sent_count: 0 })
    expect(await requestRow(over.requestId)).toMatchObject({ status: 'sent', sent_count: 0 })
    expect(sentMail()).toEqual([])
    expect(emailOutbox.filter((e) => e.subject === over.requestId)).toEqual([])
  })

  it('sends none, and still writes the count, when no one asked: the requester is no longer a member', { timeout: 60_000 }, async () => {
    const m = await marked()
    await env.DB.prepare('DELETE FROM members WHERE id = ?').bind(m.rep).run()
    expect((await requestRow(m.requestId)).requested_by).toBeNull()
    await processCampaign(bindings, m.campaignId)
    const campaign = await campaignRow(m.campaignId)
    expect(campaign.status).toBe('completed')
    expect(await requestRow(m.requestId)).toMatchObject({ status: 'sent', sent_count: campaign.sent_count, requested_by: null })
    expect(sentMail()).toEqual([])
  })

  it('does not fail the close when the one email is refused, and does not try again', { timeout: 60_000 }, async () => {
    const m = await marked({ repMember: { membershipStatus: 'expired' } })
    // The service is down for the requester's address alone.
    emailBehavior.succeed = false
    emailBehavior.failFor = [m.repAddress]
    emailBehavior.status = 500
    const run = await processCampaign(bindings, m.campaignId)
    expect(run.done).toBe(true)
    expect(await campaignRow(m.campaignId)).toMatchObject({ status: 'completed' })
    const count = Number((await campaignRow(m.campaignId)).sent_count)
    expect(await requestRow(m.requestId)).toMatchObject({ status: 'sent', sent_count: count })
    const attempts = fetchCount
    emailBehavior.failFor = null
    await closeAgain(m.campaignId)
    await processCampaign(bindings, m.campaignId)
    expect(fetchCount).toBe(attempts)
    expect(sentMail()).toEqual([])
  })

  it('closes the request and sends the email when Stop ends a send that reached some people', { timeout: 60_000 }, async () => {
    const m = await marked()
    const run = await processCampaign(bindings, m.campaignId, 1)
    expect(run).toMatchObject({ sent: 1, done: false })
    expect(sentMail()).toEqual([])
    const res = await invoke(stopPost, { method: 'POST', as: m.admin, path: kindPath(`${NEWSLETTER}/stop`) })
    expect(res.status).toBe(200)
    const { stopped } = await res.json<{ stopped: number }>()
    expect(stopped).toBeGreaterThanOrEqual(1)
    expect(await campaignRow(m.campaignId)).toMatchObject({ status: 'completed', sent_count: 1 })
    expect(await requestRow(m.requestId)).toMatchObject({ status: 'sent', sent_count: 1 })
    expect(sentMail()).toHaveLength(1)
    expect(sentMail()[0]).toMatchObject({ to: m.repAddress })
    expect(sentMail()[0].html).toContain('Sent to 1 person on ')
    expect(await (await getEvent(m.rep, m.eventId)).json()).toMatchObject({ state: 'sent', sentCount: 1 })
    // Nothing is sending now, and a second Stop changes nothing.
    expect((await invoke(stopPost, { method: 'POST', as: m.admin, path: kindPath(`${NEWSLETTER}/stop`) })).status).toBe(409)
    expect(sentMail()).toHaveLength(1)
  })

  it('closes the request with a count of 0 and no email when Stop ends a send that reached no one', { timeout: 60_000 }, async () => {
    const m = await marked()
    const res = await invoke(stopPost, { method: 'POST', as: m.admin, path: kindPath(`${NEWSLETTER}/stop`) })
    expect(res.status).toBe(200)
    expect(await campaignRow(m.campaignId)).toMatchObject({ status: 'failed', sent_count: 0 })
    expect(await requestRow(m.requestId)).toMatchObject({ status: 'sent', sent_count: 0 })
    expect(sentMail()).toEqual([])
    expect(await (await getEvent(m.rep, m.eventId)).json()).toMatchObject({ state: 'sent', sentCount: 0 })
  })

  it('leaves an asked request alone when a letter that carries none is marked, sent and closed, and sends no email', { timeout: 60_000 }, async () => {
    const { admin, rep, eventId } = await scene()
    const row = await asked(rep, eventId)
    const res = await startStarter(admin, eventId)
    expect(res.status).toBe(201)
    const issue = (await res.json<{ issue: { id: string; version: number } }>()).issue
    await saveLetter(admin, issue.id, issue.version, { subject: 'Sample subject', bodyHtml: WORDS })
    const made = await mark(admin, issue.id)
    expect('made' in made).toBe(true)
    if ('made' in made) await processCampaign(bindings, made.made.campaignId)
    expect(await requestRow(String(row.id))).toEqual(row)
    expect(sentMail()).toEqual([])
  })

  it('closes the request and answers the Stop when the email step throws: the count kept, the action recorded', { timeout: 60_000 }, async () => {
    const m = await marked()
    expect(await processCampaign(bindings, m.campaignId, 1)).toMatchObject({ sent: 1, done: false })
    mailFault.throwOnEmail = true
    const audit = async () => (await env.DB.prepare(`SELECT COUNT(*) AS n FROM admin_audit_log WHERE action = 'group_email_stopped'`).first<{ n: number }>())!.n
    const before = await audit()
    const res = await invoke(stopPost, { method: 'POST', as: m.admin, path: kindPath(`${NEWSLETTER}/stop`) })
    expect(res.status).toBe(200)
    expect(await audit()).toBe(before + 1)
    expect(await requestRow(m.requestId)).toMatchObject({ status: 'sent', sent_count: 1 })
    expect(sentMail()).toEqual([])
  })

  it('closes the request in the run\'s own close when the email step throws, and the run ends as it would', { timeout: 60_000 }, async () => {
    const m = await marked()
    mailFault.throwOnEmail = true
    const run = await processCampaign(bindings, m.campaignId)
    expect(run.done).toBe(true)
    const campaign = await campaignRow(m.campaignId)
    expect(campaign).toMatchObject({ status: 'completed' })
    expect(await requestRow(m.requestId)).toMatchObject({ status: 'sent', sent_count: Number(campaign.sent_count) })
    expect(sentMail()).toEqual([])
  })

  it('leaves the count to the rows in flight when Stop ends the send, then closes with the real count and one email', { timeout: 60_000 }, async () => {
    const m = await marked()
    expect(await processCampaign(bindings, m.campaignId, 1)).toMatchObject({ sent: 1, done: false })
    // A run has marked the other rows and is sending them when Stop is pressed.
    const flying = await env.DB.prepare(`UPDATE email_campaign_recipients SET sending_at = datetime('now'), claimed_at = datetime('now') WHERE campaign_id = ?1 AND status = 'pending'`).bind(m.campaignId).run()
    const inFlight = flying.meta.changes
    expect(inFlight).toBeGreaterThanOrEqual(1)
    const res = await invoke(stopPost, { method: 'POST', as: m.admin, path: kindPath(`${NEWSLETTER}/stop`) })
    expect(res.status).toBe(200)
    expect(await requestRow(m.requestId)).toMatchObject({ status: 'sent', sent_count: null })
    expect(await (await getEvent(m.rep, m.eventId)).json()).toMatchObject({ state: 'being_sent', sentCount: null })
    expect(sentMail()).toEqual([])
    // The run records its rows as sent, as recordOutcome does, and ends with the campaign's close.
    await env.DB.batch([
      env.DB.prepare(`UPDATE email_campaigns SET sent_count = sent_count + ?2 WHERE id = ?1`).bind(m.campaignId, inFlight),
      env.DB.prepare(`UPDATE email_campaign_recipients SET status = 'sent', sent_at = datetime('now') WHERE campaign_id = ?1 AND status = 'pending'`).bind(m.campaignId),
    ])
    await processCampaign(bindings, m.campaignId)
    expect(await requestRow(m.requestId)).toMatchObject({ status: 'sent', sent_count: 1 + inFlight })
    expect(sentMail()).toHaveLength(1)
    expect(sentMail()[0].html).toContain(`Sent to ${1 + inFlight} people on `)
    await processCampaign(bindings, m.campaignId)
    expect(sentMail()).toHaveLength(1)
  })

  it('closes a stopped send whose rows in flight never finish, through the sweep\'s write-off, with the count that went', { timeout: 60_000 }, async () => {
    const m = await marked()
    expect(await processCampaign(bindings, m.campaignId, 1)).toMatchObject({ sent: 1, done: false })
    await env.DB.prepare(`UPDATE email_campaign_recipients SET sending_at = datetime('now'), claimed_at = datetime('now') WHERE campaign_id = ?1 AND status = 'pending'`).bind(m.campaignId).run()
    expect((await invoke(stopPost, { method: 'POST', as: m.admin, path: kindPath(`${NEWSLETTER}/stop`) })).status).toBe(200)
    expect(await requestRow(m.requestId)).toMatchObject({ sent_count: null })
    // The run died: its claim is older than the claim's timeout, so the sweep writes the rows off.
    await env.DB.prepare(`UPDATE email_campaign_recipients SET claimed_at = datetime('now', '-1 hour') WHERE campaign_id = ?1 AND status = 'pending'`).bind(m.campaignId).run()
    await sweepPendingCampaigns(bindings)
    expect(await requestRow(m.requestId)).toMatchObject({ status: 'sent', sent_count: 1 })
    expect(sentMail()).toHaveLength(1)
    await sweepPendingCampaigns(bindings)
    expect(sentMail()).toHaveLength(1)
  })

  it('sends the email of a request a Stop closed even when nothing on the list was sending, before it answers', { timeout: 60_000 }, async () => {
    const m = await marked()
    expect((await processCampaign(bindings, m.campaignId)).done).toBe(true)
    const count = Number((await campaignRow(m.campaignId)).sent_count)
    expect(count).toBeGreaterThan(0)
    // The send closed, but its request was not counted: a run that died between its last row and its close.
    await env.DB.prepare('UPDATE announce_requests SET sent_count = NULL WHERE id = ?1').bind(m.requestId).run()
    emailOutbox.length = 0
    expect(await stopListCampaign(env.DB, TOURNAMENTS_LIST_ID, bindings)).toBeNull()
    expect(await requestRow(m.requestId)).toMatchObject({ status: 'sent', sent_count: count })
    expect(sentMail()).toHaveLength(1)
    expect(sentMail()[0]).toMatchObject({ to: m.repAddress })
  })

  it('tries each email on its own: one that fails is logged in plain words and the next still goes', { timeout: 60_000 }, async () => {
    const first = await marked()
    expect((await processCampaign(bindings, first.campaignId)).done).toBe(true)
    const second = await marked()
    expect((await processCampaign(bindings, second.campaignId)).done).toBe(true)
    await env.DB.prepare('UPDATE announce_requests SET sent_count = NULL WHERE id IN (?1, ?2)').bind(first.requestId, second.requestId).run()
    emailOutbox.length = 0
    mailFault.throwTimes = 1
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      await sweepPendingCampaigns(bindings)
      expect(warn).toHaveBeenCalledWith(REQUEST_EMAIL_FAILED_LOG)
      expect(JSON.stringify(warn.mock.calls)).not.toMatch(/@/)
    } finally {
      warn.mockRestore()
    }
    expect(await requestRow(first.requestId)).toMatchObject({ status: 'sent', sent_count: Number((await campaignRow(first.campaignId)).sent_count) })
    expect(await requestRow(second.requestId)).toMatchObject({ status: 'sent', sent_count: Number((await campaignRow(second.campaignId)).sent_count) })
    expect(sentMail()).toHaveLength(1)
  })
})

describe('(l) Delete member', () => {
  it('nulls the three member columns of a request and keeps the rest as it was', async () => {
    const { admin } = await people()
    const clubId = await seedClub({ name: 'Example Chess Club' })
    const gone = await seedMember({ fullName: 'Player Ten', role: 'club_rep', clubId, email: address('gone') })
    const stays = await seedMember({ fullName: 'Player Eleven', email: address('stays') })
    const asker = await rawRequest({ eventId: await tournament(clubId, { name: 'Sample Open A' }), requestedBy: gone, clubId, status: 'asked', subject: 'Sample asked by them' })
    const starter = await rawRequest({ eventId: await tournament(clubId, { name: 'Sample Open B' }), requestedBy: stays, startedBy: gone, clubId, status: 'being_written', subject: 'Sample started by them' })
    const closer = await rawRequest({ eventId: await tournament(clubId, { name: 'Sample Open C' }), requestedBy: stays, startedBy: stays, closedBy: gone, clubId, status: 'declined', subject: 'Sample closed by them' })
    const others = await rawRequest({ eventId: await tournament(clubId, { name: 'Sample Open D' }), requestedBy: stays, clubId, status: 'asked', subject: 'Sample untouched' })
    const before = { asker: await requestRow(asker), starter: await requestRow(starter), closer: await requestRow(closer), others: await requestRow(others) }

    const res = await invoke(memberDelete, { method: 'DELETE', as: admin, params: { id: gone } })
    expect(res.status).toBe(200)
    expect(await env.DB.prepare('SELECT id FROM members WHERE id = ?').bind(gone).first()).toBeNull()

    expect(await requestRow(asker)).toEqual({ ...before.asker, requested_by: null })
    expect(await requestRow(starter)).toEqual({ ...before.starter, started_by: null })
    expect(await requestRow(closer)).toEqual({ ...before.closer, closed_by: null })
    expect(await requestRow(others)).toEqual(before.others)
    // The senders' list still shows the request, with no one who asked.
    const list = await (await getOpen(admin)).json<AnnounceRequestOpen>()
    expect(list.requests.find((r) => r.id === asker)).toMatchObject({ askedBy: null, subject: 'Sample asked by them' })
    expect(list.requests.find((r) => r.id === starter)).toMatchObject({ startedBy: null, askedBy: 'Player Eleven' })
  })

  it('does the same when a plain DELETE removes the member with foreign keys on', async () => {
    const { eventId, rep, admin } = await scene()
    const row = await asked(rep, eventId)
    await started(admin, row)
    const before = await requestRow(String(row.id))
    await env.DB.prepare('DELETE FROM members WHERE id = ?').bind(rep).run()
    expect(await requestRow(String(row.id))).toEqual({ ...before, requested_by: null })
  })
})

describe('(m) the words', () => {
  it('writes every refusal in plain words: nothing was saved, no dashes, no "we", no old name for US Chess', async () => {
    const { rep, admin, eventId, clubId } = await scene()
    const refusals: string[] = []
    const take = async (res: { status: number; json: <T>() => Promise<T> }, status: number) => {
      expect(res.status).toBe(status)
      refusals.push((await res.json<{ error: string }>()).error)
    }
    const row = await asked(rep, eventId)
    await take(await post(rep, eventId), 409)
    await take(await post(rep, eventId, { subject: DRAFT.subject, bodyHtml: starterLetter('club-tournament') }), 400)
    await take(await put(rep, eventId, { ...ref(row), subject: DRAFT.subject, bodyHtml: '' }), 400)
    await take(await put(rep, eventId, { id: row.id, version: 9, ...DRAFT }), 409)
    await take(await invoke(requestsGet, { as: admin, path: `${REQUESTS}?eventKind=listing&eventId=x` }), 400)
    await take(await close(admin, { id: row.id, reason: 'Sample reason that LCA never offered.' }), 400)
    await take(await startFrom(admin, { id: row.id, version: 9 }), 409)
    await take(await startFrom(admin, { id: 'request-nowhere', version: 1 }), 404)
    await started(admin, row)
    await take(await put(rep, eventId, { ...ref(await requestRow(String(row.id))), ...DRAFT }), 409)
    await take(await close(rep, { id: row.id }), 409)
    const hidden = await tournament(clubId, { name: 'Sample Hidden Open' })
    await env.DB.prepare('UPDATE tournaments SET is_visible = 0 WHERE id = ?').bind(hidden).run()
    await take(await post(rep, hidden), 409)
    for (const words of [...refusals, ...Object.values(WHY_NOT), ...DECLINE_REASONS, SENT_TO_NO_ONE_WORDS]) {
      expect(words, words).not.toMatch(/[\u2013\u2014]/)
      expect(words, words).not.toMatch(/\bwe\b/i)
      expect(words, words).not.toMatch(/USCF/)
      expect(words, words).not.toMatch(/\d\.5\b/)
    }
    // Each refusal of a write says plainly that nothing was saved (or that the words were not saved).
    for (const words of refusals) expect(words, words).toMatch(/Nothing was saved\.|were not saved\./)
  })
})

describe('the decline email (S3 of the letter page plan)', () => {
  const declineRows = async (requestId: string) =>
    (await env.DB.prepare(`SELECT actor_id, action, target_member_id, target_label, detail FROM admin_audit_log WHERE action = 'announce_request_declined' AND detail LIKE ?1`)
      .bind(`%${requestId}%`).all<Row>()).results
  const declineMail = (to: string) => emailOutbox.filter((e) => e.to === to && e.subject.startsWith('LCA will not announce'))

  it('emails the person who asked once, from the site\'s address, with the reason in the words the event page shows, and writes one activity row', async () => {
    const { rep, repAddress, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    const res = await close(admin, { id: row.id, reason: DECLINE_REASONS[2] })
    expect(res.status).toBe(200)
    const mail = declineMail(repAddress)
    expect(mail).toHaveLength(1)
    expect(mail[0].subject).toBe(declinedSubject('Sample Winter Open'))
    expect(mail[0].subject).toBe('LCA will not announce Sample Winter Open')
    expect(mail[0].from).not.toMatch(/newsletter|tournaments/i)
    for (const words of [declinedLine('Sample Winter Open'), DECLINE_REASONS[2], DECLINED_FOOTER]) {
      expect(mail[0].text, words).toContain(words)
    }
    expect(mail[0].html).toContain('The event&#39;s details need fixing first.')
    // The reason in the email is the reason the event page reads, word for word.
    const page = await (await getEvent(rep, eventId)).json<AnnounceRequestEvent>()
    expect(page.closedReason).toBe(DECLINE_REASONS[2])
    expect(mail[0].text).toContain(page.closedReason!)
    // One row: the event, the request and the reason, never the person who asked or an address.
    const rows = await declineRows(String(row.id))
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ actor_id: admin, target_member_id: null, target_label: 'Sample Winter Open' })
    expect(JSON.parse(String(rows[0].detail))).toEqual({ requestId: row.id, eventId, reason: DECLINE_REASONS[2], emailed: true })
    expect(JSON.stringify(rows[0])).not.toContain(repAddress)
    expect(JSON.stringify(rows[0])).not.toContain(rep)
  })

  it('sends no second email when the request is declined again, closed already', async () => {
    const { rep, repAddress, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    expect((await close(admin, { id: row.id, reason: DECLINE_REASONS[0] })).status).toBe(200)
    expect((await close(admin, { id: row.id, reason: DECLINE_REASONS[0] })).status).toBe(409)
    expect(declineMail(repAddress)).toHaveLength(1)
    expect(await declineRows(String(row.id))).toHaveLength(1)
  })

  it('sends no email when the account of the person who asked is gone, and still writes the row', async () => {
    const { rep, repAddress, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    await env.DB.prepare('UPDATE announce_requests SET requested_by = NULL WHERE id = ?1').bind(row.id).run()
    const before = emailOutbox.length
    const res = await close(admin, { id: row.id, reason: DECLINE_REASONS[3] })
    expect(res.status).toBe(200)
    expect(emailOutbox.length).toBe(before)
    expect(declineMail(repAddress)).toHaveLength(0)
    const rows = await declineRows(String(row.id))
    expect(rows).toHaveLength(1)
    expect(JSON.parse(String(rows[0].detail))).toMatchObject({ reason: DECLINE_REASONS[3], emailed: false })
  })

  it('keeps the decline when the email does not go, logging fixed words with no address, and says so in the row', async () => {
    const { rep, repAddress, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    // The service refuses the asker's address alone.
    emailBehavior.succeed = false
    emailBehavior.failFor = [repAddress]
    emailBehavior.status = 422
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const res = await close(admin, { id: row.id, reason: DECLINE_REASONS[1] })
    expect(res.status).toBe(200)
    expect(await res.json<AnnounceRequestClosed>()).toEqual({ id: row.id, status: 'declined', closedReason: DECLINE_REASONS[1] })
    expect(await requestRow(String(row.id))).toMatchObject({ status: 'declined', closed_reason: DECLINE_REASONS[1] })
    expect(warn.mock.calls.map((c) => String(c[0]))).toContain(DECLINE_NOT_SENT_LOG)
    for (const call of warn.mock.calls) expect(String(call[0])).not.toContain(repAddress)
    expect(JSON.parse(String((await declineRows(String(row.id)))[0].detail))).toMatchObject({ emailed: false })
    warn.mockRestore()
  })

  it('names an event that is gone in plain words', async () => {
    const { rep, repAddress, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    await env.DB.prepare('DELETE FROM tournaments WHERE id = ?1').bind(eventId).run()
    expect((await close(admin, { id: row.id, reason: DECLINE_REASONS[3] })).status).toBe(200)
    const mail = declineMail(repAddress)
    expect(mail).toHaveLength(1)
    expect(mail[0].subject).toBe(`LCA will not announce ${GONE_EVENT_NAME}`)
    expect((await declineRows(String(row.id)))[0]).toMatchObject({ target_label: GONE_EVENT_NAME })
  })

  it('sends nothing and writes nothing while the switches are off, the 404 coming first', async () => {
    const { rep, repAddress, admin, eventId } = await scene()
    const row = await asked(rep, eventId)
    flags.askOn = false
    const res = await close(admin, { id: row.id, reason: DECLINE_REASONS[0] })
    expect(res.status).toBe(404)
    expect(declineMail(repAddress)).toHaveLength(0)
    expect(await declineRows(String(row.id))).toHaveLength(0)
    expect(await requestRow(String(row.id))).toMatchObject({ status: 'asked' })
  })

  it('sends no email when a manager withdraws their own request', async () => {
    const { rep, repAddress, eventId } = await scene()
    const row = await asked(rep, eventId)
    expect((await close(rep, { id: row.id })).status).toBe(200)
    expect(declineMail(repAddress)).toHaveLength(0)
    expect(await declineRows(String(row.id))).toHaveLength(0)
  })
})

describe('GET ?mine=1: the events the caller runs, for Your tools on My LCA', () => {
  const getMine = (as: string | undefined) => invoke(requestsGet, { as, path: `${REQUESTS}?mine=1` })

  it('a club rep gets each club event not yet over, soonest first, with its request\'s state', async () => {
    const { rep, eventId, clubId } = await scene()
    const later = await tournament(clubId, { name: 'Sample Spring Open', date: `${YEAR}-04-10`, end: null })
    await tournament(clubId, { name: 'Sample Old Open', date: '2020-01-04', end: null })
    const row = await asked(rep, later)
    const res = await getMine(rep)
    expect(res.status).toBe(200)
    const body = await res.json<AnnounceRequestMine>()
    expect(body).toEqual({
      mode: 'mine',
      events: [
        { eventId, eventName: 'Sample Winter Open', startDate: DAY_ONE, state: 'none', askedAt: null, sentCount: null, sentAt: null, canAsk: true, finished: false },
        { eventId: later, eventName: 'Sample Spring Open', startDate: `${YEAR}-04-10`, state: 'asked', askedAt: row.created_at, sentCount: null, sentAt: null, canAsk: false, finished: false },
      ],
    })
  })

  it('a director gets the events they direct and no other; another club\'s rep gets none of this club\'s', async () => {
    const { eventId } = await scene()
    const director = await seedMember({ fullName: 'Player Five', email: address('director') })
    await seedTournamentDirector(eventId, director)
    const otherClub = await seedClub({ name: 'Example Other Club' })
    const otherRep = await seedMember({ fullName: 'Player Six', role: 'club_rep', clubId: otherClub, email: address('other') })
    expect((await (await getMine(director)).json<AnnounceRequestMine>()).events.map((e) => e.eventId)).toEqual([eventId])
    expect((await (await getMine(otherRep)).json<AnnounceRequestMine>()).events).toEqual([])
  })

  it('marks a completed event as finished, without changing whether it may be asked for', async () => {
    const { rep, eventId } = await scene()
    await env.DB.prepare("UPDATE tournaments SET status = 'completed' WHERE id = ?").bind(eventId).run()
    const [event] = (await (await getMine(rep)).json<AnnounceRequestMine>()).events
    expect(event).toMatchObject({ eventId, canAsk: true, finished: true })
  })

  it('an LCA admin, who sends rather than asks, gets none; no one signed in is refused', async () => {
    const { admin } = await scene()
    expect((await (await getMine(admin)).json<AnnounceRequestMine>()).events).toEqual([])
    expect((await getMine(undefined)).status).toBe(401)
  })

  it('leaves out an event that may not be asked for and has no request, as one hidden on the site', async () => {
    const { rep, eventId } = await scene()
    await env.DB.prepare('UPDATE tournaments SET is_visible = 0 WHERE id = ?').bind(eventId).run()
    expect((await (await getMine(rep)).json<AnnounceRequestMine>()).events).toEqual([])
  })

  it('still finds the event that may be asked for when ten hidden drafts come first, and keeps at most ten', async () => {
    const { rep, clubId } = await scene()
    for (let i = 0; i < 10; i++) {
      const draft = await tournament(clubId, { name: `Sample Draft ${i}`, date: `${YEAR}-02-0${(i % 9) + 1}`, end: null })
      await env.DB.prepare('UPDATE tournaments SET is_visible = 0 WHERE id = ?').bind(draft).run()
    }
    const open = await tournament(clubId, { name: 'Sample Late Open', date: `${YEAR}-06-10`, end: null })
    const events = (await (await getMine(rep)).json<AnnounceRequestMine>()).events
    expect(events.map((e) => e.eventId)).toContain(open)
    expect(events.length).toBeLessThanOrEqual(10)
  })

  it('writes nothing', async () => {
    const { rep } = await scene()
    const before = await mailTables()
    await getMine(rep)
    expect(await mailTables()).toEqual(before)
  })
})
