// test/integration/newsletter-announcements.test.ts
//
// WS16 part 3, change B (decision 96): a tournament letter carries its club
// and its event (migration 0076). Through the real handlers, batches and
// worker on the D1 database every integration test builds from the
// migrations. The switches are read through getters on the mocked
// functions/utils/mail/switches, as change A's tests read them. Since
// change C, LCA tournament email has its sender in domain/mail/addresses;
// the mocked module can still take it away (setSender(false)), so change
// A's guard for a list with no sender stays covered. Nothing here reaches
// an outside service: the harness stands in for the mail service.
//
// - (a) the migration's shape: the five columns, the index, the table
//   announce_requests with its one-open index and no CHECK.
// - (b) Start: the club and the event, each refusal, the two-letter limit,
//   a past announcement and a template, and two Starts at once.
// - (c) the issue GET and PUT: the club, the stored facts and the
//   facts-changed flag; saving words keeps them; takeEventFacts.
// - (d) the mark: the tournament list's filter_json, its WHERE, the
//   newsletter's statement byte for byte, and, since change C, the marked
//   announcement sent in its own look from LCA Tournaments.
// - (e) the lasting causes through the worker, and through send now and
//   schedule; the worker's order kept.
// - (f) the first round of mends: "past" judged at the letter's own time,
//   a club renamed, takeEventFacts on a listing and its refusals, a listing
//   that is over, and the read's cause.
// - (g) change C: the switch guards sending; the list and the look must
//   match; a broken event or an unknown look is not drawn; the worker sends
//   a marked announcement in its look and sender; send now and the worker
//   measure the tournament look; the test send draws it, or refuses a letter
//   with no event; and the newsletter is as it was.
// Every name, address and word here is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NO_SENDER_WAITING_WORDS } from '../../domain/mail/letterKinds'
import { EMAIL_MAX_BYTES, renderNewsletter } from '../../domain/mail/newsletterLayout'
import { renderTournament } from '../../domain/mail/tournamentLayout'
import { sendTooLong } from '../../domain/mail/newsletterWords'
import { NEWSLETTER_LIST_ID, TOURNAMENTS_LIST_ID } from '../../domain/mail/lists'
import {
  CLUB_MISMATCH_WORDS,
  CLUB_NOT_FOUND_WORDS,
  EVENT_FULL_WORDS,
  FACTS_CHANGED_WORDS,
  LCA_EVENT_NO_CLUB_WORDS,
  LETTER_CLUB_GONE_WORDS,
  LISTING_NEEDS_CLUB_WORDS,
  NEWSLETTER_NO_EVENT_WORDS,
  NO_EVENT_CHOSEN_WORDS,
  EVENT_UNUSABLE_WORDS,
  NO_EVENT_ON_LETTER_WORDS,
  TEST_CLUB_GONE_WORDS,
  TEST_NO_EVENT_WORDS,
  centralDate,
  factsJson,
  startFaultWords,
  tournamentFacts,
  type EventFacts,
  type TournamentFactsRow,
} from '../../domain/mail/eventFacts'
import { ANNOUNCEMENT_HELD_WORDS, ANNOUNCEMENT_SEND_WORDS, announcementRefusalWords, fromSendAt } from '../../domain/mail/sendLater'
import type { Env } from '../../functions/types'
import { onRequestGet as issueGet, onRequestPut as issuePut } from '../../functions/api/admin/mail/newsletter/issue'
import { onRequestPost as schedulePost } from '../../functions/api/admin/mail/newsletter/issue/schedule'
import { onRequestPost as sendPost } from '../../functions/api/admin/mail/newsletter/issue/send'
import { onRequestPost as startPost } from '../../functions/api/admin/mail/newsletter/issue/start'
import { onRequestPost as templatesPost } from '../../functions/api/admin/mail/newsletter/templates'
import { onRequestPost as testPost } from '../../functions/api/admin/mail/newsletter/test'
import {
  EVENT_OVER_WORDS,
  LOOK_UNKNOWN_WORDS,
  TOURNAMENTS_OFF_WORDS,
  TOURNAMENT_LIST_LOOK_WORDS,
  TOURNAMENT_LOOK_ELSEWHERE_WORDS,
  processCampaign,
} from '../../functions/utils/admin/campaigns'
import { listMailParts } from '../../functions/utils/mail/footer'
import { TOURNAMENT_LATER_JOB, sendDueLetter } from '../../functions/utils/mail/later'
import { linkKeyCheck } from '../../functions/utils/mail/links'
import { createLetterCampaign, createListCampaign } from '../../functions/utils/mail/lists'
import { resolveSiteUrl } from '../../functions/utils/site'
import worker from '../../workers/daily-emails/src/index'
import { seedClub, seedMember, seedPresident, seedTournament } from './factories'
import { emailOutbox, flushWaitUntil, invoke, resetHarness } from './harness'
import { bindings } from './mailRuns'

const flags = vi.hoisted(() => ({ tournamentsOn: true, pageOn: true, sendOn: true, listsOn: true, laterOn: true, sender: 'ses', plan: 'paid', complaintStops: true }))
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

// LCA tournament email has its sender since change C. Here it can be taken away while `withSender` is unset, so
// change A's guard for a list with no sender stays covered; the object is the module's own, changed in place.
const senders = vi.hoisted(() => ({ withSender: true, list: {} as Record<string, unknown>, real: undefined as unknown }))
vi.mock('../../domain/mail/addresses', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../domain/mail/addresses')>()
  senders.list = { ...real.LIST_SENDERS }
  senders.real = real.LIST_SENDERS['lca-tournaments']
  return { ...real, LIST_SENDERS: senders.list }
})
function setSender(on: boolean) {
  senders.withSender = on
  if (on) senders.list['lca-tournaments'] = senders.real
  else delete senders.list['lca-tournaments']
}

type Row = Record<string, unknown>

const NEWSLETTER = '/api/admin/mail/newsletter'
const MONTH = 'February 2027'
const SUBJECT = 'Sample Winter Open'
const ANNOUNCEMENT = '<h2>Sample Winter Open</h2><p>Example words for a sample announcement.</p>'
const YEAR = new Date().getUTCFullYear() + 1
const DAY_ONE = `${YEAR}-02-06`
const DAY_TWO = `${YEAR}-02-07`
const MAIL_TABLES = ['newsletter_issues', 'email_campaign_recipients', 'email_campaigns', 'mail_list_choices', 'mail_contacts', 'mail_do_not_send', 'admin_audit_log', 'automation_runs']

let seq = 0
const address = (name: string) => `${name}-${++seq}@announce.test.lca`
const at = (path: string, kind?: string) => (kind === undefined ? path : `${path}?kind=${encodeURIComponent(kind)}`)

const rowOf = async (id: string) => (await env.DB.prepare('SELECT * FROM newsletter_issues WHERE id = ?').bind(id).first<Row>())!
const openRows = async (listId = TOURNAMENTS_LIST_ID) =>
  (await env.DB.prepare('SELECT * FROM newsletter_issues WHERE list_id = ? AND campaign_id IS NULL AND set_aside_at IS NULL').bind(listId).all<Row>()).results
const campaigns = async () => (await env.DB.prepare('SELECT * FROM email_campaigns ORDER BY rowid').all<Row>()).results

async function mailTables(): Promise<Record<string, unknown[]>> {
  const out: Record<string, unknown[]> = {}
  for (const table of MAIL_TABLES) out[table] = (await env.DB.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all()).results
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

/** A club event, or an LCA event with `club: null`, on DAY_ONE and DAY_TWO, with the columns the facts read. */
async function tournament(opts: { club?: string | null; name?: string } = {}) {
  const clubId = opts.club === undefined ? await seedClub({ name: 'Example Chess Club' }) : opts.club
  const id = await seedTournament({ name: opts.name ?? 'Sample Winter Open', date: DAY_ONE, clubId })
  await env.DB.prepare(`UPDATE tournaments SET end_date = ?2, venue = 'Example Chess Club Hall', organizer = 'Example Chess Club' WHERE id = ?1`).bind(id, DAY_TWO).run()
  return { id, clubId }
}

/** The facts of a tournament as stored now, through the pure function. */
async function factsOfTournament(id: string) {
  const row = (await env.DB.prepare(
    `SELECT t.id, t.name, t.location, t.venue, t.date, t.end_date, t.organizer, t.registration_url, t.club_id, c.name AS club_name
       FROM tournaments t LEFT JOIN clubs c ON c.id = t.club_id WHERE t.id = ?`,
  ).bind(id).first<TournamentFactsRow>())!
  return tournamentFacts(row)
}

/** A partner listing on DAY_ONE, as the clearinghouse sync writes one. */
async function listing(name = 'Sample Spring Open') {
  const id = `${name.toLowerCase().replace(/\s+/g, '-')}-${DAY_ONE}-${++seq}`
  await env.DB.prepare(
    `INSERT INTO clearinghouse (id, name, start_date, end_date, organizer, city, state, venue, link, is_lca) VALUES (?1, ?2, ?3, '', 'Example Organizer', 'Lafayette', 'LA', '', 'https://example.org/sample', 0)`,
  ).bind(id, name, DAY_ONE).run()
  return id
}

/** A Start of the kind named; null names no kind, the newsletter. */
const startOf = (as: string, body: Record<string, unknown>, kind: string | null = 'tournament') =>
  invoke(startPost, { method: 'POST', as, path: at(`${NEWSLETTER}/issue/start`, kind ?? undefined), body: { from: 'blank', monthLabel: MONTH, ...body } })

/** An announcement started for an event and given words of its own through the page's PUT, at its new version. */
async function written(as: string, event: { kind: string; id: string }, clubId?: string) {
  const started = await startOf(as, { event, ...(clubId ? { clubId } : {}) })
  expect(started.status).toBe(201)
  const issue = (await started.json<{ issue: { id: string; version: number } }>()).issue
  const saved = await invoke(issuePut, {
    method: 'PUT',
    as,
    path: at(`${NEWSLETTER}/issue`, 'tournament'),
    body: { id: issue.id, version: issue.version, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: ANNOUNCEMENT },
  })
  expect(saved.status).toBe(200)
  return { id: issue.id, version: (await saved.json<{ version: number }>()).version }
}

/** Makes a letter due now, as the schedule would write it, `minutesAgo` before now. */
async function makeDue(id: string, as: string, minutesAgo = 1) {
  const check = await linkKeyCheck((env as unknown as Env).MAIL_LINK_SECRET as string)
  await env.DB.prepare(
    `UPDATE newsletter_issues
        SET send_at = strftime('%Y-%m-%d %H:%M:00', 'now', ?2), scheduled_by = ?3, scheduled_at = datetime('now', '-1 day'), link_check = ?4,
            send_choice = '{"alsoEnded":false,"extras":[]}', version = version + 1
      WHERE id = ?1`,
  ).bind(id, `-${minutesAgo} minutes`, as, check).run()
  return rowOf(id)
}

/** Two letters for an event already marked for sending, as earlier announcements would leave them. */
async function markedLetters(kind: string, eventId: string, count: number) {
  for (let i = 0; i < count; i++) {
    await env.DB.prepare(
      `INSERT INTO newsletter_issues (id, list_id, subject, body_html, campaign_id, event_kind, event_id, event_json)
       VALUES (lower(hex(randomblob(16))), ?1, 'Sample earlier announcement', '<p>Example</p>', ?2, ?3, ?4, '{}')`,
    ).bind(TOURNAMENTS_LIST_ID, `campaign-sample-${++seq}`, kind, eventId).run()
  }
}

/** LCA tournament email's From line, as LIST_SENDERS writes it since change C. */
const TOURNAMENT_FROM = 'LCA Tournaments <tournaments@news.louisianachess.org>'

/** The announcement as the tournament look draws it for one contact, with that contact's own footer. */
async function drawn(contactId: string, parts: { subject: string; bodyHtml: string; preheader: string; clubName: string | null; facts: EventFacts }) {
  const { footerHtml } = await listMailParts(bindings, { contactId, listId: TOURNAMENTS_LIST_ID })
  return renderTournament({ siteUrl: resolveSiteUrl(bindings), ...parts, footerHtml })
}

async function goneTournament(id: string) {
  await env.DB.prepare('DELETE FROM tournament_sections WHERE tournament_id = ?').bind(id).run()
  await env.DB.prepare('DELETE FROM tournaments WHERE id = ?').bind(id).run()
}

beforeEach(async () => {
  resetHarness()
  Object.assign(flags, { tournamentsOn: true, pageOn: true, sendOn: true, listsOn: true, laterOn: true, sender: 'ses', plan: 'paid', complaintStops: true })
  setSender(true)
  for (const table of MAIL_TABLES) await env.DB.prepare(`DELETE FROM ${table}`).run()
  await env.DB.prepare(`DELETE FROM board_seat_assignments`).run()
  await env.DB.prepare(`DELETE FROM board_members WHERE id LIKE 'seat-%'`).run()
  await env.DB.prepare(`UPDATE members SET role = 'member' WHERE role = 'lca_admin'`).run()
  await env.DB.prepare(`UPDATE members SET membership_status = 'expired' WHERE email LIKE '%@announce.test.lca'`).run()
})

describe('(a) migration 0076', () => {
  it('adds the five columns to newsletter_issues, with the club and the request set to none when they go, and the event index', async () => {
    const columns = (await env.DB.prepare(`PRAGMA table_info(newsletter_issues)`).all<{ name: string; type: string; notnull: number }>()).results
    const added = columns.filter((c) => ['club_id', 'event_kind', 'event_id', 'event_json', 'request_id'].includes(c.name))
    expect(added.map((c) => [c.name, c.type.toLowerCase(), c.notnull])).toEqual([
      ['club_id', 'text', 0],
      ['event_kind', 'text', 0],
      ['event_id', 'text', 0],
      ['event_json', 'text', 0],
      ['request_id', 'text', 0],
    ])
    const keys = (await env.DB.prepare(`PRAGMA foreign_key_list(newsletter_issues)`).all<{ table: string; from: string; on_delete: string }>()).results
    expect(keys.find((k) => k.from === 'club_id')).toMatchObject({ table: 'clubs', on_delete: 'SET NULL' })
    expect(keys.find((k) => k.from === 'request_id')).toMatchObject({ table: 'announce_requests', on_delete: 'SET NULL' })
    expect(keys.find((k) => k.from === 'event_id')).toBeUndefined()
    const index = (await env.DB.prepare(`PRAGMA index_info(newsletter_issues_event)`).all<{ name: string }>()).results
    expect(index.map((c) => c.name)).toEqual(['event_kind', 'event_id'])
  })

  it('creates announce_requests with its columns, its one-open index and no CHECK', async () => {
    const columns = (await env.DB.prepare(`PRAGMA table_info(announce_requests)`).all<{ name: string; notnull: number; dflt_value: string | null; pk: number }>()).results
    expect(columns.map((c) => c.name)).toEqual([
      'id', 'event_kind', 'event_id', 'club_id', 'requested_by', 'started_by', 'closed_by', 'subject', 'body_html', 'version', 'status',
      'closed_reason', 'campaign_id', 'sent_count', 'sent_at', 'created_at', 'updated_at',
    ])
    const by = Object.fromEntries(columns.map((c) => [c.name, c]))
    expect(by.id.pk).toBe(1)
    expect([by.event_kind.notnull, by.event_id.notnull, by.subject.notnull, by.body_html.notnull, by.version.notnull, by.status.notnull]).toEqual([1, 1, 1, 1, 1, 1])
    expect(by.status.dflt_value).toBe("'asked'")
    expect(by.version.dflt_value).toBe('1')
    const keys = (await env.DB.prepare(`PRAGMA foreign_key_list(announce_requests)`).all<{ table: string; from: string; on_delete: string }>()).results
    expect(keys.map((k) => [k.from, k.table, k.on_delete]).sort()).toEqual([
      ['closed_by', 'members', 'SET NULL'],
      ['club_id', 'clubs', 'SET NULL'],
      ['requested_by', 'members', 'SET NULL'],
      ['started_by', 'members', 'SET NULL'],
    ])
    const table = (await env.DB.prepare(`SELECT sql FROM sqlite_master WHERE name = 'announce_requests'`).first<{ sql: string }>())!
    expect(table.sql).not.toMatch(/CHECK/i)
    const open = (await env.DB.prepare(`SELECT sql FROM sqlite_master WHERE name = 'announce_requests_one_open'`).first<{ sql: string }>())!
    expect(open.sql).toMatch(/CREATE UNIQUE INDEX/i)
    expect(open.sql).toMatch(/\(\s*`?event_kind`?\s*,\s*`?event_id`?\s*\)\s*WHERE\s+status IN \('asked', 'being_written'\)/i)
  })

  it('lets one request per event be open at a time, and a closed one beside it', async () => {
    const insert = (id: string, status: string) =>
      env.DB.prepare(`INSERT INTO announce_requests (id, event_kind, event_id, status) VALUES (?, 'tournament', 'tour-sample-one-open', ?)`).bind(id, status).run()
    await insert(`req-${++seq}`, 'asked')
    await expect(insert(`req-${++seq}`, 'being_written')).rejects.toThrow()
    await insert(`req-${++seq}`, 'sent')
    await env.DB.prepare(`DELETE FROM announce_requests`).run()
  })

  it("sets a letter's club to none when the club is deleted", async () => {
    const { admin } = await people()
    const clubId = await seedClub({ name: 'Example Chess Club' })
    const letter = await written(admin, { kind: 'listing', id: await listing() }, clubId)
    expect((await rowOf(letter.id)).club_id).toBe(clubId)
    await env.DB.prepare('DELETE FROM clubs WHERE id = ?').bind(clubId).run()
    expect((await rowOf(letter.id)).club_id).toBeNull()
  })
})

describe('(b) Start with a club and an event', () => {
  it('refuses an event or a club for the newsletter, with a 400 in words, and writes nothing', async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const before = await mailTables()
    for (const body of [{ event: { kind: 'tournament', id } }, { clubId: 'club-anything' }]) {
      for (const kind of [null, 'newsletter']) {
        const res = await startOf(admin, body, kind)
        expect(res.status).toBe(400)
        expect(await res.json()).toEqual({ error: NEWSLETTER_NO_EVENT_WORDS })
      }
    }
    expect(await mailTables()).toEqual(before)
  })

  it('refuses an announcement with no event, or an event of no known kind', async () => {
    const { admin } = await people()
    const before = await mailTables()
    const none = await startOf(admin, {})
    expect(none.status).toBe(400)
    expect(await none.json()).toEqual({ error: NO_EVENT_CHOSEN_WORDS })
    const odd = await startOf(admin, { event: { kind: 'party', id: 'x' } })
    expect(odd.status).toBe(400)
    expect(await mailTables()).toEqual(before)
  })

  it("takes a club event's own club and writes the four columns in the statement that makes the letter", async () => {
    const { admin } = await people()
    const { id, clubId } = await tournament()
    const res = await startOf(admin, { event: { kind: 'tournament', id } })
    expect(res.status).toBe(201)
    const issue = (await res.json<{ issue: { id: string } }>()).issue
    const row = await rowOf(issue.id)
    expect(row).toMatchObject({ list_id: TOURNAMENTS_LIST_ID, club_id: clubId, event_kind: 'tournament', event_id: id, request_id: null })
    expect(row.event_json).toBe(factsJson(await factsOfTournament(id)))
    expect(JSON.parse(String(row.event_json))).toMatchObject({ v: 1, kind: 'tournament', id, clubId, clubName: 'Example Chess Club', registersHere: true })
    // The same club named is taken too.
    const again = await startOf(admin, { event: { kind: 'tournament', id }, clubId })
    expect(again.status).toBe(201)
  })

  it("refuses a club other than a club event's own, and any club for one of LCA's own events", async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const other = await seedClub({ name: 'Another Sample Club' })
    const before = await mailTables()
    const mismatch = await startOf(admin, { event: { kind: 'tournament', id }, clubId: other })
    expect(mismatch.status).toBe(400)
    expect(await mismatch.json()).toEqual({ error: CLUB_MISMATCH_WORDS })
    const lca = await tournament({ club: null })
    const withClub = await startOf(admin, { event: { kind: 'tournament', id: lca.id }, clubId: other })
    expect(withClub.status).toBe(400)
    expect(await withClub.json()).toEqual({ error: LCA_EVENT_NO_CLUB_WORDS })
    expect(await mailTables()).toEqual(before)
    const plain = await startOf(admin, { event: { kind: 'tournament', id: lca.id } })
    expect(plain.status).toBe(201)
    const row = (await openRows())[0]!
    expect(row.club_id).toBeNull()
    expect(JSON.parse(String(row.event_json))).toMatchObject({ clubId: null, clubName: null })
  })

  it('needs a club that exists for a partner listing, and takes it', async () => {
    const { admin } = await people()
    const id = await listing()
    const before = await mailTables()
    const none = await startOf(admin, { event: { kind: 'listing', id } })
    expect(none.status).toBe(400)
    expect(await none.json()).toEqual({ error: LISTING_NEEDS_CLUB_WORDS })
    const unknown = await startOf(admin, { event: { kind: 'listing', id }, clubId: 'club-not-there' })
    expect(unknown.status).toBe(400)
    expect(await unknown.json()).toEqual({ error: CLUB_NOT_FOUND_WORDS })
    expect(await mailTables()).toEqual(before)
    const clubId = await seedClub({ name: 'Example Chess Club' })
    const ok = await startOf(admin, { event: { kind: 'listing', id }, clubId })
    expect(ok.status).toBe(201)
    const row = (await openRows())[0]!
    expect(row).toMatchObject({ club_id: clubId, event_kind: 'listing', event_id: id })
    expect(JSON.parse(String(row.event_json))).toMatchObject({ kind: 'listing', id, clubId, clubName: 'Example Chess Club', registersHere: false, link: 'https://example.org/sample', city: 'Lafayette, LA' })
  })

  it('refuses an event that cannot be announced, in plain words, and writes nothing', async () => {
    const { admin } = await people()
    const clubId = await seedClub({ name: 'Example Chess Club' })
    const hidden = await tournament()
    await env.DB.prepare('UPDATE tournaments SET is_visible = 0 WHERE id = ?').bind(hidden.id).run()
    const waiting = await tournament()
    await env.DB.prepare('UPDATE tournaments SET needs_lca_approval = 1, is_visible = 0 WHERE id = ?').bind(waiting.id).run()
    const past = await tournament()
    await env.DB.prepare(`UPDATE tournaments SET date = '2020-01-04', end_date = '2020-01-05' WHERE id = ?`).bind(past.id).run()
    const before = await mailTables()
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ event: { kind: 'tournament', id: 'tour-not-there' } }, startFaultWords('tournament', 'gone')],
      [{ event: { kind: 'listing', id: 'listing-not-there' }, clubId }, startFaultWords('listing', 'gone')],
      [{ event: { kind: 'tournament', id: hidden.id } }, startFaultWords('tournament', 'hidden')],
      [{ event: { kind: 'tournament', id: waiting.id } }, startFaultWords('tournament', 'awaitingApproval')],
      [{ event: { kind: 'tournament', id: past.id } }, startFaultWords('tournament', 'past')],
    ]
    for (const [body, words] of cases) {
      const res = await startOf(admin, body)
      expect(res.status, words).toBe(409)
      expect(await res.json()).toEqual({ error: words })
      expect(words).toMatch(/Nothing was saved\.$/)
    }
    expect(startFaultWords('listing', 'gone')).toMatch(/start a new announcement/)
    expect(await mailTables()).toEqual(before)
  })

  it('an approved club event may be announced', async () => {
    const { admin } = await people()
    const approved = await tournament()
    await env.DB.prepare(`UPDATE tournaments SET needs_lca_approval = 1, approved_at = datetime('now') WHERE id = ?`).bind(approved.id).run()
    expect((await startOf(admin, { event: { kind: 'tournament', id: approved.id } })).status).toBe(201)
  })

  it('refuses a third announcement of an event once two letters for it were marked for sending (decision 96 (7))', async () => {
    const { admin } = await people()
    const { id } = await tournament()
    await markedLetters('tournament', id, 1)
    expect((await startOf(admin, { event: { kind: 'tournament', id } })).status).toBe(201)
    await markedLetters('tournament', id, 1)
    const res = await startOf(admin, { event: { kind: 'tournament', id } })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: EVENT_FULL_WORDS })
  })

  it('a Start from a past announcement takes the club and the event from the body, never from the letter it copies', async () => {
    const { admin } = await people()
    const first = await tournament({ name: 'Sample Winter Open' })
    const second = await tournament({ name: 'Sample Summer Open' })
    const old = await written(admin, { kind: 'tournament', id: first.id })
    const res = await startOf(admin, { from: { issueId: old.id }, event: { kind: 'tournament', id: second.id } })
    expect(res.status).toBe(201)
    const issue = (await res.json<{ issue: { id: string; bodyHtml: string } }>()).issue
    expect(issue.bodyHtml).toBe(ANNOUNCEMENT)
    expect(await rowOf(issue.id)).toMatchObject({ club_id: second.clubId, event_id: second.id })
    expect(await rowOf(old.id)).toMatchObject({ club_id: first.clubId, event_id: first.id })
  })

  it('a reused open letter takes the new event, and a template never carries one', async () => {
    const { admin } = await people()
    const first = await tournament()
    const second = await tournament({ name: 'Sample Summer Open' })
    const a = await startOf(admin, { event: { kind: 'tournament', id: first.id } })
    const b = await startOf(admin, { event: { kind: 'tournament', id: second.id } })
    const idA = (await a.json<{ issue: { id: string } }>()).issue.id
    const idB = (await b.json<{ issue: { id: string } }>()).issue.id
    // A letter with no words of its own is reused in place: one row, now the second event's.
    expect(idB).toBe(idA)
    expect(await rowOf(idA)).toMatchObject({ event_id: second.id, club_id: second.clubId, event_json: factsJson(await factsOfTournament(second.id)) })
    const saved = await invoke(templatesPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/templates`, 'tournament'), body: { name: 'Sample template', bodyHtml: ANNOUNCEMENT } })
    expect(saved.status).toBe(201)
    const template = (await env.DB.prepare(`SELECT * FROM newsletter_issues WHERE pinned_name = 'Sample template'`).first<Row>())!
    expect([template.club_id, template.event_kind, template.event_id, template.event_json]).toEqual([null, null, null, null])
  })

  it('two Starts at once leave one open letter, whole: the one-open index and the guard cover the race', async () => {
    const { admin } = await people()
    const first = await tournament()
    const second = await tournament({ name: 'Sample Summer Open' })
    await written(admin, { kind: 'tournament', id: first.id })
    const answers = await Promise.all([
      startOf(admin, { event: { kind: 'tournament', id: first.id } }),
      startOf(admin, { event: { kind: 'tournament', id: second.id } }),
    ])
    for (const answer of answers) expect([201, 409]).toContain(answer.status)
    expect(answers.some((a) => a.status === 201)).toBe(true)
    const open = await openRows()
    expect(open).toHaveLength(1)
    const facts = JSON.parse(String(open[0]!.event_json)) as { id: string; clubId: string }
    expect(facts.id).toBe(open[0]!.event_id)
    expect(facts.clubId).toBe(open[0]!.club_id)
  })
})

describe('(c) the issue GET and PUT', () => {
  const read = async (as: string, kind?: string) => (await invoke(issueGet, { as, path: at(`${NEWSLETTER}/issue`, kind) })).json<Row & { announcement?: Row }>()

  it("returns the club, the stored facts and no flag while the event is as it was; the newsletter's GET has none", async () => {
    const { admin } = await people()
    const { id, clubId } = await tournament()
    await written(admin, { kind: 'tournament', id })
    const body = await read(admin, 'tournament')
    expect(body.announcement).toEqual({
      clubId,
      clubName: 'Example Chess Club',
      event: await factsOfTournament(id),
      factsChanged: false,
      factsChangedWords: null,
      eventFault: null,
    })
    const news = await invoke(issuePut, { method: 'PUT', as: admin, path: `${NEWSLETTER}/issue`, body: { id: null, version: 0, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: ANNOUNCEMENT } })
    expect(news.status).toBe(200)
    expect('announcement' in (await read(admin))).toBe(false)
  })

  it('flags the facts changed, in plain words, once the live event differs; saving words never changes the club or the facts', async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const letter = await written(admin, { kind: 'tournament', id })
    const kept = await rowOf(letter.id)
    await env.DB.prepare(`UPDATE tournaments SET venue = 'Another Sample Hall' WHERE id = ?`).bind(id).run()
    const body = await read(admin, 'tournament')
    expect(body.announcement).toMatchObject({ factsChanged: true, factsChangedWords: FACTS_CHANGED_WORDS })
    const saved = await invoke(issuePut, {
      method: 'PUT',
      as: admin,
      path: at(`${NEWSLETTER}/issue`, 'tournament'),
      body: { id: letter.id, version: letter.version, monthLabel: MONTH, subject: 'Sample other subject', preheader: '', bodyHtml: ANNOUNCEMENT },
    })
    expect(saved.status).toBe(200)
    const now = await rowOf(letter.id)
    expect([now.club_id, now.event_kind, now.event_id, now.event_json]).toEqual([kept.club_id, kept.event_kind, kept.event_id, kept.event_json])
  })

  it('takes the live facts again with takeEventFacts, moving the version, so the flag clears', async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const letter = await written(admin, { kind: 'tournament', id })
    await env.DB.prepare(`UPDATE tournaments SET venue = 'Another Sample Hall' WHERE id = ?`).bind(id).run()
    const res = await invoke(issuePut, {
      method: 'PUT',
      as: admin,
      path: at(`${NEWSLETTER}/issue`, 'tournament'),
      body: { id: letter.id, version: letter.version, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: ANNOUNCEMENT, takeEventFacts: true },
    })
    expect(res.status).toBe(200)
    expect((await res.json<{ version: number }>()).version).toBe(letter.version + 1)
    const row = await rowOf(letter.id)
    expect(row.event_json).toBe(factsJson(await factsOfTournament(id)))
    expect(JSON.parse(String(row.event_json)).venue).toBe('Another Sample Hall')
    expect((await read(admin, 'tournament')).announcement).toMatchObject({ factsChanged: false })
  })

  it('refuses takeEventFacts for the newsletter, for a letter with no event, and for an event that cannot be announced, saving nothing', async () => {
    const { admin } = await people()
    const news = await invoke(issuePut, { method: 'PUT', as: admin, path: `${NEWSLETTER}/issue`, body: { id: null, version: 0, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: ANNOUNCEMENT, takeEventFacts: true } })
    expect(news.status).toBe(400)
    expect(await news.json()).toEqual({ error: NEWSLETTER_NO_EVENT_WORDS })
    // A tournament letter made by its first save carries no event.
    const bare = await invoke(issuePut, { method: 'PUT', as: admin, path: at(`${NEWSLETTER}/issue`, 'tournament'), body: { id: null, version: 0, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: ANNOUNCEMENT } })
    const bareLetter = await bare.json<{ id: string; version: number }>()
    const before = await mailTables()
    const noEvent = await invoke(issuePut, {
      method: 'PUT',
      as: admin,
      path: at(`${NEWSLETTER}/issue`, 'tournament'),
      body: { id: bareLetter.id, version: bareLetter.version, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: ANNOUNCEMENT, takeEventFacts: true },
    })
    expect(noEvent.status).toBe(409)
    expect(await noEvent.json()).toEqual({ error: NO_EVENT_ON_LETTER_WORDS })
    expect(await mailTables()).toEqual(before)

    const { id } = await tournament()
    const letter = await written(admin, { kind: 'tournament', id })
    await env.DB.prepare('UPDATE tournaments SET is_visible = 0 WHERE id = ?').bind(id).run()
    const kept = await mailTables()
    const hidden = await invoke(issuePut, {
      method: 'PUT',
      as: admin,
      path: at(`${NEWSLETTER}/issue`, 'tournament'),
      body: { id: letter.id, version: letter.version, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: ANNOUNCEMENT, takeEventFacts: true },
    })
    expect(hidden.status).toBe(409)
    expect(await hidden.json()).toEqual({ error: startFaultWords('tournament', 'hidden') })
    expect(await mailTables()).toEqual(kept)
  })
})

describe('(d) the mark freezes the club and the event', () => {
  it("writes the look 'tournament', the club's name and the stored facts into the campaign, and sends it in that look from LCA Tournaments", async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const letter = await written(admin, { kind: 'tournament', id })
    const stored = String((await rowOf(letter.id)).event_json)
    const res = await invoke(sendPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/issue/send`, 'tournament'), body: { issueId: letter.id, version: letter.version } })
    expect(res.status).toBe(201)
    const campaignId = (await res.json<{ campaignId: string }>()).campaignId
    const campaign = (await campaigns())[0]!
    expect(campaign.list_id).toBe(TOURNAMENTS_LIST_ID)
    const filter = JSON.parse(String(campaign.filter_json))
    expect(Object.keys(filter)).toEqual(['list', 'linkCheck', 'look', 'month', 'preheader', 'club', 'event'])
    expect(filter).toMatchObject({ list: TOURNAMENTS_LIST_ID, look: 'tournament', month: MONTH, preheader: '', club: 'Example Chess Club' })
    expect(filter.event).toEqual(JSON.parse(stored))
    await flushWaitUntil()
    await processCampaign(bindings, campaignId)
    const rows = (await env.DB.prepare('SELECT status, error, email, contact_id FROM email_campaign_recipients WHERE campaign_id = ?').bind(campaignId).all<Row>()).results
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((r) => r.status === 'sent')).toBe(true)
    expect(emailOutbox.map((e) => e.to).sort()).toEqual(rows.map((r) => r.email).sort())
    for (const row of rows) {
      const email = emailOutbox.find((e) => e.to === row.email)!
      expect(email.from).toBe(TOURNAMENT_FROM)
      expect(email.subject).toBe(SUBJECT)
      expect(email.html).toBe(await drawn(String(row.contact_id), { subject: SUBJECT, bodyHtml: ANNOUNCEMENT, preheader: '', clubName: 'Example Chess Club', facts: filter.event }))
    }
  })

  it('its WHERE refuses a letter with no facts, with no club when the facts name one, or whose event has two marked letters', async () => {
    const { admin } = await people()
    const check = await linkKeyCheck((env as unknown as Env).MAIL_LINK_SECRET as string)
    const mark = async (id: string) => {
      const row = await rowOf(id)
      return createLetterCampaign(env.DB, { listId: TOURNAMENTS_LIST_ID, issueId: id, version: Number(row.version), createdBy: admin, linkCheck: check })
    }
    const bare = await invoke(issuePut, { method: 'PUT', as: admin, path: at(`${NEWSLETTER}/issue`, 'tournament'), body: { id: null, version: 0, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: ANNOUNCEMENT } })
    const bareId = (await bare.json<{ id: string }>()).id
    expect('made' in (await mark(bareId))).toBe(false)
    expect(await campaigns()).toEqual([])

    const { id } = await tournament()
    const letter = await written(admin, { kind: 'tournament', id })
    await env.DB.prepare('UPDATE newsletter_issues SET club_id = NULL WHERE id = ?').bind(letter.id).run()
    expect('made' in (await mark(letter.id))).toBe(false)
    await env.DB.prepare('UPDATE newsletter_issues SET club_id = (SELECT club_id FROM tournaments WHERE id = ?2) WHERE id = ?1').bind(letter.id, id).run()
    await markedLetters('tournament', id, 2)
    expect('made' in (await mark(letter.id))).toBe(false)
    expect(await campaigns()).toEqual([])
    await env.DB.prepare(`DELETE FROM newsletter_issues WHERE event_id = ? AND campaign_id IS NOT NULL`).bind(id).run()
    await markedLetters('tournament', id, 1)
    expect('made' in (await mark(letter.id))).toBe(true)
  })

  it("leaves the newsletter's statement and filter_json byte for byte as on main", async () => {
    const { admin } = await people()
    const saved = await invoke(issuePut, { method: 'PUT', as: admin, path: `${NEWSLETTER}/issue`, body: { id: null, version: 0, monthLabel: MONTH, subject: SUBJECT, preheader: 'Sample line', bodyHtml: ANNOUNCEMENT } })
    const letter = await saved.json<{ id: string; version: number }>()
    const seen: string[] = []
    const db = new Proxy(env.DB, {
      get(target, prop) {
        if (prop === 'prepare') return (sql: string) => (seen.push(sql), target.prepare(sql))
        const value = Reflect.get(target, prop) as unknown
        return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value
      },
    })
    const check = await linkKeyCheck((env as unknown as Env).MAIL_LINK_SECRET as string)
    const made = await createLetterCampaign(db, { listId: NEWSLETTER_LIST_ID, issueId: letter.id, version: letter.version, createdBy: admin, linkCheck: check })
    expect('made' in made).toBe(true)
    expect(seen[0]).toBe(
      [
        'UPDATE newsletter_issues',
        '            SET campaign_id = ?1, version = version + 1,',
        '                send_at = NULL, scheduled_by = NULL, scheduled_at = NULL, link_check = NULL, held_reason = NULL, send_choice = NULL',
        '          WHERE id = ?3 AND list_id = ?2 AND version = ?4 AND campaign_id IS NULL AND set_aside_at IS NULL AND pinned_name IS NULL',
        "            AND NOT EXISTS (SELECT 1 FROM email_campaigns WHERE list_id = ?2 AND status = 'sending')",
        '            AND NOT EXISTS (SELECT 1 FROM email_campaigns WHERE id = ?1)',
        "            AND (?5 IS NULL OR (send_at IS NOT NULL AND send_at = ?5 AND send_at <= datetime('now')))",
      ].join('\n'),
    )
    expect(seen[1]).toBe(
      [
        'INSERT INTO email_campaigns (id, subject, body_html, filter_json, total_recipients, created_by, status, list_id)',
        "         SELECT ?1, i.subject, i.body_html, json_object('list', ?2, 'linkCheck', ?3, 'look', 'navy', 'month', i.month_label, 'preheader', i.preheader), 0, ?4, 'sending', ?2",
        '           FROM newsletter_issues i',
        '          WHERE i.id = ?5 AND i.list_id = ?2 AND i.campaign_id = ?1',
      ].join('\n'),
    )
    const campaign = (await campaigns())[0]!
    expect(campaign.filter_json).toBe(JSON.stringify({ list: NEWSLETTER_LIST_ID, linkCheck: check, look: 'navy', month: MONTH, preheader: 'Sample line' }))
  })
})

describe('(e) the lasting causes of an announcement', () => {
  /** Each cause's case: the letter set up, and what is done to it before it is checked. */
  async function caseOf(admin: string, cause: keyof typeof ANNOUNCEMENT_HELD_WORDS): Promise<{ id: string; version: number }> {
    if (cause === 'noEvent') {
      const bare = await invoke(issuePut, { method: 'PUT', as: admin, path: at(`${NEWSLETTER}/issue`, 'tournament'), body: { id: null, version: 0, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: ANNOUNCEMENT } })
      return bare.json<{ id: string; version: number }>()
    }
    if (cause === 'noClub' || cause === 'listingGone' || cause === 'listingIsLca') {
      const clubId = await seedClub({ name: 'Example Chess Club' })
      const listed = await listing()
      const letter = await written(admin, { kind: 'listing', id: listed }, clubId)
      if (cause === 'noClub') await env.DB.prepare('DELETE FROM clubs WHERE id = ?').bind(clubId).run()
      // Change D: a listing marked as one of LCA's own events after its letter was started.
      else if (cause === 'listingIsLca') await env.DB.prepare('UPDATE clearinghouse SET is_lca = 1 WHERE id = ?').bind(listed).run()
      else await env.DB.prepare('DELETE FROM clearinghouse WHERE id = ?').bind(listed).run()
      return letter
    }
    const { id } = await tournament()
    const letter = await written(admin, { kind: 'tournament', id })
    if (cause === 'eventGone') await goneTournament(id)
    if (cause === 'eventHidden') await env.DB.prepare('UPDATE tournaments SET is_visible = 0 WHERE id = ?').bind(id).run()
    if (cause === 'eventAwaitingApproval') await env.DB.prepare('UPDATE tournaments SET needs_lca_approval = 1 WHERE id = ?').bind(id).run()
    if (cause === 'eventPast') await env.DB.prepare(`UPDATE tournaments SET date = '2020-01-04', end_date = '2020-01-05' WHERE id = ?`).bind(id).run()
    if (cause === 'eventChanged') await env.DB.prepare(`UPDATE tournaments SET name = 'Sample Renamed Open' WHERE id = ?`).bind(id).run()
    if (cause === 'eventFull') await markedLetters('tournament', id, 2)
    // Change C: a stored copy the look cannot draw, its last day before its first.
    if (cause === 'eventUnusable') {
      const facts = JSON.parse(String((await rowOf(letter.id)).event_json))
      await env.DB.prepare('UPDATE newsletter_issues SET event_json = ? WHERE id = ?').bind(JSON.stringify({ ...facts, endDate: '2000-01-01' }), letter.id).run()
    }
    return letter
  }
  const CAUSES = Object.keys(ANNOUNCEMENT_HELD_WORDS) as Array<keyof typeof ANNOUNCEMENT_HELD_WORDS>

  it.each(CAUSES)('the worker holds a due announcement as a draft at once for %s, with plain words, and marks nothing', async (cause) => {
    const { admin } = await people()
    const letter = await caseOf(admin, cause)
    await makeDue(letter.id, admin)
    const report = await sendDueLetter(bindings, TOURNAMENTS_LIST_ID)
    expect(report.letter).toMatchObject({ kind: 'held', cause })
    const row = await rowOf(letter.id)
    expect(row).toMatchObject({ send_at: null, scheduled_by: null, held_reason: ANNOUNCEMENT_HELD_WORDS[cause], campaign_id: null })
    expect(await campaigns()).toEqual([])
    // Everyone who may send is told once, as for any hold.
    expect(emailOutbox.length).toBeGreaterThan(0)
  })

  it.each(CAUSES)('send now refuses %s with a 409 in the same words, sending and saving nothing', async (cause) => {
    const { admin } = await people()
    const letter = await caseOf(admin, cause)
    const now = await rowOf(letter.id)
    const before = await mailTables()
    const res = await invoke(sendPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/issue/send`, 'tournament'), body: { issueId: letter.id, version: Number(now.version) } })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: announcementRefusalWords(cause, 'send') })
    expect(await mailTables()).toEqual(before)
    expect(emailOutbox).toEqual([])
  })

  it.each(CAUSES)('schedule refuses %s with a 409 in the same reason, saving nothing', async (cause) => {
    const { admin } = await people()
    const letter = await caseOf(admin, cause)
    const now = await rowOf(letter.id)
    const before = await mailTables()
    const res = await invoke(schedulePost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/issue/schedule`, 'tournament'), body: { issueId: letter.id, version: Number(now.version), day: DAY_ONE, time: '09:00' } })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: announcementRefusalWords(cause, 'schedule') })
    expect(await mailTables()).toEqual(before)
  })

  it("judges 'already past' at the letter's own time in Central: a time on the last day is given, the day after is refused", async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const letter = await written(admin, { kind: 'tournament', id })
    const after = await invoke(schedulePost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/issue/schedule`, 'tournament'), body: { issueId: letter.id, version: letter.version, day: `${YEAR}-02-08`, time: '09:00' } })
    expect(after.status).toBe(409)
    expect(await after.json()).toEqual({ error: announcementRefusalWords('eventPast', 'schedule') })
    // 11:30 PM Central on the last day is the next day in UTC, and still the last day here.
    const late = await invoke(schedulePost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/issue/schedule`, 'tournament'), body: { issueId: letter.id, version: letter.version, day: DAY_TWO, time: '23:30' } })
    expect(late.status).toBe(200)
    expect(centralDate(Date.UTC(YEAR, 1, 8, 5, 30))).toBe(DAY_TWO)
  })

  it('keeps change A\'s order in the worker: too late first, then no sender waits, then these causes', async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const letter = await written(admin, { kind: 'tournament', id })
    await env.DB.prepare('UPDATE tournaments SET is_visible = 0 WHERE id = ?').bind(id).run()
    setSender(false)
    await makeDue(letter.id, admin)
    const waiting = await sendDueLetter(bindings, TOURNAMENTS_LIST_ID)
    expect(waiting.letter).toEqual({ kind: 'waiting', words: NO_SENDER_WAITING_WORDS })
    expect((await rowOf(letter.id)).send_at).not.toBeNull()
    setSender(true)
    await makeDue(letter.id, admin, 60 * 7)
    const late = await sendDueLetter(bindings, TOURNAMENTS_LIST_ID)
    expect(late.letter).toMatchObject({ kind: 'held', cause: 'tooLate' })
  })

  it('marks a due announcement whose event is as it was, under the tournament job', async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const letter = await written(admin, { kind: 'tournament', id })
    await makeDue(letter.id, admin)
    const report = await sendDueLetter(bindings, TOURNAMENTS_LIST_ID)
    expect(report.letter).toMatchObject({ kind: 'started' })
    const filter = JSON.parse(String((await campaigns())[0]!.filter_json))
    expect(filter).toMatchObject({ look: 'tournament', club: 'Example Chess Club', event: { id } })
    expect(typeof filter.sendAt).toBe('string')
    expect(TOURNAMENT_LATER_JOB).toBe('five_minute:tournament_later')
  })
})

describe('(f) the mends', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  const put = (as: string, letter: { id: string; version: number }, extra: Record<string, unknown> = {}) =>
    invoke(issuePut, {
      method: 'PUT',
      as,
      path: at(`${NEWSLETTER}/issue`, 'tournament'),
      body: { id: letter.id, version: letter.version, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: ANNOUNCEMENT, ...extra },
    })

  /** The first instant after `ms` whose Central day is not `day`, plus 30 minutes: just after midnight Central. */
  function afterMidnight(ms: number, day: string): number {
    let at = ms
    while (centralDate(at) === day) at += 15 * 60_000
    return at + 30 * 60_000
  }

  /** A due announcement whose event's last day is `shift` days from the Central day of its own time, its copy taken as the event now stands. */
  async function dueOnLastDay(admin: string, shift: number) {
    const { id } = await tournament()
    const letter = await written(admin, { kind: 'tournament', id })
    const row = await makeDue(letter.id, admin)
    const sendMs = fromSendAt(String(row.send_at))
    const lastDay = centralDate(sendMs + shift * 24 * 60 * 60_000)
    await env.DB.prepare('UPDATE tournaments SET date = ?2, end_date = ?2 WHERE id = ?1').bind(id, lastDay).run()
    await env.DB.prepare('UPDATE newsletter_issues SET event_json = ?2 WHERE id = ?1').bind(letter.id, factsJson(await factsOfTournament(id))).run()
    return { id: letter.id, sendMs, lastDay }
  }

  it("judges 'past' at the letter's own time: timed on the event's last day and run after midnight Central, it goes out", async () => {
    const { admin } = await people()
    const due = await dueOnLastDay(admin, 0)
    // The run's clock is past midnight Central, the day after the event's last day; the letter's own time is not.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(afterMidnight(due.sendMs, due.lastDay))
    expect(centralDate(Date.now()) > due.lastDay).toBe(true)
    const report = await sendDueLetter(bindings, TOURNAMENTS_LIST_ID)
    expect(report.letter).toMatchObject({ kind: 'started' })
    expect((await rowOf(due.id)).campaign_id).not.toBeNull()
  })

  it("and holds one timed after the event's last day as over, even while the run's clock is still on that day", async () => {
    const { admin } = await people()
    const due = await dueOnLastDay(admin, -1)
    // The run's clock is set back to the event's last day, so only the letter's own time is after it.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(due.sendMs - 24 * 60 * 60_000)
    expect(centralDate(Date.now())).toBe(due.lastDay)
    const report = await sendDueLetter(bindings, TOURNAMENTS_LIST_ID)
    expect(report.letter).toMatchObject({ kind: 'held', cause: 'eventPast' })
    expect((await rowOf(due.id)).held_reason).toBe(ANNOUNCEMENT_HELD_WORDS.eventPast)
  })

  it("holds a scheduled announcement as changed when a club event's club is renamed", async () => {
    const { admin } = await people()
    const { id, clubId } = await tournament()
    const letter = await written(admin, { kind: 'tournament', id })
    await makeDue(letter.id, admin)
    await env.DB.prepare(`UPDATE clubs SET name = 'Sample Renamed Club' WHERE id = ?`).bind(clubId).run()
    const report = await sendDueLetter(bindings, TOURNAMENTS_LIST_ID)
    expect(report.letter).toMatchObject({ kind: 'held', cause: 'eventChanged' })
    expect(await campaigns()).toEqual([])
  })

  it("holds a scheduled announcement as changed when a listing's chosen club is renamed", async () => {
    const { admin } = await people()
    const clubId = await seedClub({ name: 'Example Chess Club' })
    const letter = await written(admin, { kind: 'listing', id: await listing() }, clubId)
    await makeDue(letter.id, admin)
    await env.DB.prepare(`UPDATE clubs SET name = 'Sample Renamed Club' WHERE id = ?`).bind(clubId).run()
    const report = await sendDueLetter(bindings, TOURNAMENTS_LIST_ID)
    expect(report.letter).toMatchObject({ kind: 'held', cause: 'eventChanged' })
    expect(await campaigns()).toEqual([])
  })

  it("takes a listing's details again with takeEventFacts, keeping the letter's club", async () => {
    const { admin } = await people()
    const clubId = await seedClub({ name: 'Example Chess Club' })
    const listed = await listing()
    const letter = await written(admin, { kind: 'listing', id: listed }, clubId)
    await env.DB.prepare(`UPDATE clearinghouse SET venue = 'Another Sample Hall' WHERE id = ?`).bind(listed).run()
    const res = await put(admin, letter, { takeEventFacts: true })
    expect(res.status).toBe(200)
    const row = await rowOf(letter.id)
    expect(row.club_id).toBe(clubId)
    expect(JSON.parse(String(row.event_json))).toMatchObject({ kind: 'listing', id: listed, venue: 'Another Sample Hall', clubId, clubName: 'Example Chess Club' })
  })

  it('refuses takeEventFacts for an event already announced twice, saving nothing', async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const letter = await written(admin, { kind: 'tournament', id })
    await markedLetters('tournament', id, 2)
    const before = await mailTables()
    const res = await put(admin, letter, { takeEventFacts: true })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: EVENT_FULL_WORDS })
    expect(await mailTables()).toEqual(before)
  })

  it("refuses takeEventFacts for a listing whose club is gone, saving nothing", async () => {
    const { admin } = await people()
    const clubId = await seedClub({ name: 'Example Chess Club' })
    const letter = await written(admin, { kind: 'listing', id: await listing() }, clubId)
    await env.DB.prepare('DELETE FROM clubs WHERE id = ?').bind(clubId).run()
    const before = await mailTables()
    const res = await put(admin, letter, { takeEventFacts: true })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: LETTER_CLUB_GONE_WORDS })
    expect(await mailTables()).toEqual(before)
  })

  it('refuses a Start for a partner listing that is over', async () => {
    const { admin } = await people()
    const clubId = await seedClub({ name: 'Example Chess Club' })
    const id = `sample-old-open-2020-01-04-${++seq}`
    await env.DB.prepare(`INSERT INTO clearinghouse (id, name, start_date, end_date, link, is_lca) VALUES (?1, 'Sample Old Open', '2020-01-04', '2020-01-05', 'https://example.org/old', 0)`).bind(id).run()
    const before = await mailTables()
    const res = await startOf(admin, { event: { kind: 'listing', id }, clubId })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: startFaultWords('listing', 'past') })
    expect(await mailTables()).toEqual(before)
  })

  it('names on the read the cause that would hold the letter now', async () => {
    const { admin } = await people()
    const { id } = await tournament()
    await written(admin, { kind: 'tournament', id })
    await env.DB.prepare('UPDATE tournaments SET is_visible = 0 WHERE id = ?').bind(id).run()
    const body = await (await invoke(issueGet, { as: admin, path: at(`${NEWSLETTER}/issue`, 'tournament') })).json<{ announcement: Row }>()
    expect(body.announcement).toMatchObject({ eventFault: 'eventHidden', factsChanged: false, factsChangedWords: null })
  })
})

describe('(g) change C: the look, the sender and the switch on sending', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  /**
   * A marked announcement's campaign, made by send now with the switch on, whose drain ran with the switch off, so it is
   * still sending with every row pending; the switch is on again after.
   */
  async function marked(admin: string) {
    const { id } = await tournament()
    const letter = await written(admin, { kind: 'tournament', id })
    const res = await invoke(sendPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/issue/send`, 'tournament'), body: { issueId: letter.id, version: letter.version } })
    expect(res.status).toBe(201)
    flags.tournamentsOn = false
    await flushWaitUntil()
    flags.tournamentsOn = true
    expect(emailOutbox).toEqual([])
    return { campaignId: (await res.json<{ campaignId: string }>()).campaignId, letter, eventId: id }
  }
  const recipients = async (campaignId: string) =>
    (await env.DB.prepare('SELECT status, error, email, contact_id FROM email_campaign_recipients WHERE campaign_id = ? ORDER BY rowid').bind(campaignId).all<Row>()).results
  const statusOf = async (campaignId: string) => (await env.DB.prepare('SELECT status FROM email_campaigns WHERE id = ?').bind(campaignId).first<Row>())!.status
  /** Runs a campaign and says what the first row's note is, holding that nothing was sent and every row is still pending. */
  async function refusedWith(campaignId: string) {
    await processCampaign(bindings, campaignId)
    const rows = await recipients(campaignId)
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((r) => r.status === 'pending')).toBe(true)
    expect(emailOutbox).toEqual([])
    expect(await statusOf(campaignId)).toBe('sending')
    return rows[0]!.error
  }
  const setFilter = (campaignId: string, filter: string) => env.DB.prepare('UPDATE email_campaigns SET filter_json = ? WHERE id = ?').bind(filter, campaignId).run()
  const filterOf = async (campaignId: string) => JSON.parse(String((await env.DB.prepare('SELECT filter_json FROM email_campaigns WHERE id = ?').bind(campaignId).first<Row>())!.filter_json))

  it('with the switch off, a marked announcement is not sent and stays pending; switched on, it goes in its own look', async () => {
    const { admin } = await people()
    const { campaignId } = await marked(admin)
    flags.tournamentsOn = false
    expect(await refusedWith(campaignId)).toBe(TOURNAMENTS_OFF_WORDS)
    // Run again: still nothing.
    expect(await refusedWith(campaignId)).toBe(TOURNAMENTS_OFF_WORDS)
    flags.tournamentsOn = true
    const stored = (await filterOf(campaignId)).event
    await processCampaign(bindings, campaignId)
    const rows = await recipients(campaignId)
    expect(rows.every((r) => r.status === 'sent')).toBe(true)
    expect(emailOutbox.map((e) => e.from)).toEqual(rows.map(() => TOURNAMENT_FROM))
    for (const row of rows) {
      const email = emailOutbox.find((e) => e.to === row.email)!
      expect(email.html).toBe(await drawn(String(row.contact_id), { subject: SUBJECT, bodyHtml: ANNOUNCEMENT, preheader: '', clubName: 'Example Chess Club', facts: stored }))
    }
  })

  it('a held announcement writes its words once: a second run writes nothing', async () => {
    const { admin } = await people()
    const { campaignId } = await marked(admin)
    flags.tournamentsOn = false
    expect(await refusedWith(campaignId)).toBe(TOURNAMENTS_OFF_WORDS)
    // Any write to the campaign's rows from here on fails the run, so a second run that wrote would throw.
    await env.DB.prepare(
      `CREATE TRIGGER sample_no_write BEFORE UPDATE ON email_campaign_recipients WHEN OLD.campaign_id = '${campaignId}' BEGIN SELECT RAISE(ABORT, 'Sample write'); END`,
    ).run()
    try {
      expect(await processCampaign(bindings, campaignId)).toEqual({ sent: 0, failed: 0, remaining: (await recipients(campaignId)).length, done: false })
    } finally {
      await env.DB.prepare('DROP TRIGGER IF EXISTS sample_no_write').run()
    }
    expect((await recipients(campaignId))[0]!.error).toBe(TOURNAMENTS_OFF_WORDS)
  })

  it.each([false, true])('ends an announcement whose event is over by today, nothing sent, with the switch on: %s', async (on) => {
    const { admin } = await people()
    const { campaignId } = await marked(admin)
    const filter = await filterOf(campaignId)
    await setFilter(campaignId, JSON.stringify({ ...filter, event: { ...filter.event, startDate: '2020-01-04', endDate: '2020-01-05' } }))
    flags.tournamentsOn = on
    const count = (await recipients(campaignId)).length
    expect(await processCampaign(bindings, campaignId)).toEqual({ sent: 0, failed: count, remaining: 0, done: true })
    const rows = await recipients(campaignId)
    expect(rows.every((r) => r.status === 'failed' && r.error === EVENT_OVER_WORDS)).toBe(true)
    expect(await env.DB.prepare('SELECT status, failed_count FROM email_campaigns WHERE id = ?').bind(campaignId).first()).toEqual({ status: 'failed', failed_count: count })
    expect(emailOutbox).toEqual([])
    // Switched on later, nothing more goes.
    flags.tournamentsOn = true
    await processCampaign(bindings, campaignId)
    expect(emailOutbox).toEqual([])
  })

  it('holds, refuses and does not test an announcement whose stored facts cannot be used, in words of their own', async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const letter = await written(admin, { kind: 'tournament', id })
    const facts = JSON.parse(String((await rowOf(letter.id)).event_json))
    await env.DB.prepare('UPDATE newsletter_issues SET event_json = ? WHERE id = ?').bind(JSON.stringify({ ...facts, endDate: '2000-01-01' }), letter.id).run()
    const before = await mailTables()
    const sent = await invoke(sendPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/issue/send`, 'tournament'), body: { issueId: letter.id, version: letter.version } })
    expect(sent.status).toBe(409)
    expect(await sent.json()).toEqual({ error: ANNOUNCEMENT_SEND_WORDS.eventUnusable })
    const tested = await invoke(testPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/test`, 'tournament'), body: { issueId: letter.id, version: letter.version } })
    expect(tested.status).toBe(409)
    expect(await tested.json()).toEqual({ error: ANNOUNCEMENT_SEND_WORDS.eventUnusable })
    expect(await mailTables()).toEqual(before)
    await makeDue(letter.id, admin)
    expect((await sendDueLetter(bindings, TOURNAMENTS_LIST_ID)).letter).toMatchObject({ kind: 'held', cause: 'eventUnusable' })
    expect((await rowOf(letter.id)).held_reason).toBe(ANNOUNCEMENT_HELD_WORDS.eventUnusable)
    expect(await campaigns()).toEqual([])
    expect(emailOutbox.filter((e) => e.subject.startsWith('[TEST]'))).toEqual([])
  })

  it('tells a letter whose stored copy cannot be used that its event is gone or over first, and the read reports its details changed truly', async () => {
    const { admin } = await people()
    const unusable = async () => {
      const { id } = await tournament()
      const letter = await written(admin, { kind: 'tournament', id })
      const facts = JSON.parse(String((await rowOf(letter.id)).event_json))
      await env.DB.prepare('UPDATE newsletter_issues SET event_json = ? WHERE id = ?').bind(JSON.stringify({ ...facts, endDate: '2000-01-01' }), letter.id).run()
      return { id, letter }
    }
    const sendOf = (letter: { id: string; version: number }) =>
      invoke(sendPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/issue/send`, 'tournament'), body: { issueId: letter.id, version: letter.version } })

    const first = await unusable()
    const read = await (await invoke(issueGet, { as: admin, path: at(`${NEWSLETTER}/issue`, 'tournament') })).json<{ announcement: Row }>()
    expect(read.announcement).toMatchObject({ eventFault: 'eventUnusable', factsChanged: true })
    await goneTournament(first.id)
    const gone = await sendOf(first.letter)
    expect(gone.status).toBe(409)
    expect(await gone.json()).toEqual({ error: ANNOUNCEMENT_SEND_WORDS.eventGone })
    await env.DB.prepare(`UPDATE newsletter_issues SET set_aside_at = datetime('now') WHERE id = ?`).bind(first.letter.id).run()

    const second = await unusable()
    await env.DB.prepare(`UPDATE tournaments SET date = '2020-01-04', end_date = '2020-01-05' WHERE id = ?`).bind(second.id).run()
    const over = await sendOf(second.letter)
    expect(over.status).toBe(409)
    expect(await over.json()).toEqual({ error: ANNOUNCEMENT_SEND_WORDS.eventPast })
  })

  it('does not end an announcement whose last day is today in Central while UTC is already tomorrow; it ends once Central passes midnight', async () => {
    const { admin } = await people()
    const { campaignId } = await marked(admin)
    const filter = await filterOf(campaignId)
    await setFilter(campaignId, JSON.stringify({ ...filter, event: { ...filter.event, startDate: '2027-01-09', endDate: '2027-01-09' } }))
    flags.tournamentsOn = false
    vi.useFakeTimers({ toFake: ['Date'] })
    // 11:30 PM Central on Saturday, January 9, 2027 is already Sunday in UTC.
    vi.setSystemTime(Date.UTC(2027, 0, 10, 5, 30))
    expect(centralDate(Date.now())).toBe('2027-01-09')
    expect(await refusedWith(campaignId)).toBe(TOURNAMENTS_OFF_WORDS)
    // 12:01 AM Central on Sunday: the event is over, and the campaign ends.
    vi.setSystemTime(Date.UTC(2027, 0, 10, 6, 1))
    const count = (await recipients(campaignId)).length
    expect(await processCampaign(bindings, campaignId)).toEqual({ sent: 0, failed: count, remaining: 0, done: true })
    expect((await recipients(campaignId)).every((r) => r.error === EVENT_OVER_WORDS)).toBe(true)
  })

  it('refuses at Start and at takeEventFacts an event whose details cannot be used: its last day before its first, or no name', async () => {
    const { admin } = await people()
    const backwards = await tournament()
    await env.DB.prepare(`UPDATE tournaments SET end_date = ?2 WHERE id = ?1`).bind(backwards.id, `${YEAR}-02-05`).run()
    let before = await mailTables()
    const start = await startOf(admin, { event: { kind: 'tournament', id: backwards.id } })
    expect(start.status).toBe(409)
    expect(await start.json()).toEqual({ error: EVENT_UNUSABLE_WORDS })
    expect(await mailTables()).toEqual(before)

    const { id } = await tournament({ name: 'Sample Spring Open' })
    const letter = await written(admin, { kind: 'tournament', id })
    await env.DB.prepare(`UPDATE tournaments SET name = '' WHERE id = ?`).bind(id).run()
    before = await mailTables()
    const retaken = await invoke(issuePut, {
      method: 'PUT',
      as: admin,
      path: at(`${NEWSLETTER}/issue`, 'tournament'),
      body: { id: letter.id, version: letter.version, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: ANNOUNCEMENT, takeEventFacts: true },
    })
    expect(retaken.status).toBe(409)
    expect(await retaken.json()).toEqual({ error: EVENT_UNUSABLE_WORDS })
    expect(await mailTables()).toEqual(before)
  })

  it('refuses a campaign on LCA tournament email in no look or the navy look, with the switch on', async () => {
    const { admin } = await people()
    const check = await linkKeyCheck((env as unknown as Env).MAIL_LINK_SECRET as string)
    const plain = await createListCampaign(env.DB, { listId: TOURNAMENTS_LIST_ID, subject: SUBJECT, bodyHtml: ANNOUNCEMENT, createdBy: admin, linkCheck: check })
    expect(await refusedWith(plain!.campaignId)).toBe(TOURNAMENT_LIST_LOOK_WORDS)
    await setFilter(plain!.campaignId, JSON.stringify({ list: TOURNAMENTS_LIST_ID, linkCheck: check, look: 'navy', month: MONTH, preheader: '' }))
    expect(await refusedWith(plain!.campaignId)).toBe(TOURNAMENT_LIST_LOOK_WORDS)
  })

  it('refuses, whatever the switch, a campaign in the tournament look on another list', async () => {
    const { admin } = await people()
    const { campaignId } = await marked(admin)
    const tournamentFilter = await filterOf(campaignId)
    await env.DB.prepare(`UPDATE email_campaigns SET status = 'completed' WHERE id = ?`).bind(campaignId).run()
    const check = await linkKeyCheck((env as unknown as Env).MAIL_LINK_SECRET as string)
    const news = await createListCampaign(env.DB, { listId: NEWSLETTER_LIST_ID, subject: SUBJECT, bodyHtml: ANNOUNCEMENT, createdBy: admin, linkCheck: check })
    await setFilter(news!.campaignId, JSON.stringify({ ...tournamentFilter, list: NEWSLETTER_LIST_ID }))
    expect(await refusedWith(news!.campaignId)).toBe(TOURNAMENT_LOOK_ELSEWHERE_WORDS)
    flags.tournamentsOn = false
    expect(await refusedWith(news!.campaignId)).toBe(TOURNAMENT_LOOK_ELSEWHERE_WORDS)
  })

  it('does not draw a campaign whose event is broken, or whose look is unknown', async () => {
    const { admin } = await people()
    const { campaignId } = await marked(admin)
    const filter = await filterOf(campaignId)
    await setFilter(campaignId, JSON.stringify({ ...filter, event: { ...filter.event, startDate: 'soon' } }))
    expect(await refusedWith(campaignId)).toBe(LOOK_UNKNOWN_WORDS)
    await setFilter(campaignId, JSON.stringify({ ...filter, club: null }))
    expect(await refusedWith(campaignId)).toBe(LOOK_UNKNOWN_WORDS)
    await setFilter(campaignId, JSON.stringify({ ...filter, look: 'sample-look' }))
    expect(await refusedWith(campaignId)).toBe(LOOK_UNKNOWN_WORDS)
  })

  it('the worker marks a due announcement and sends it in its own look, from LCA Tournaments, while the switch is on', async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const letter = await written(admin, { kind: 'tournament', id })
    const stored = JSON.parse(String((await rowOf(letter.id)).event_json))
    await makeDue(letter.id, admin)
    await worker.scheduled({ cron: '*/5 * * * *' } as ScheduledController, bindings)
    const made = await campaigns()
    expect(made.map((c) => [c.list_id, c.status])).toEqual([[TOURNAMENTS_LIST_ID, 'completed']])
    const rows = await recipients(String(made[0]!.id))
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((r) => r.status === 'sent')).toBe(true)
    for (const row of rows) {
      const email = emailOutbox.find((e) => e.to === row.email)!
      expect(email.from).toBe(TOURNAMENT_FROM)
      expect(email.html).toBe(await drawn(String(row.contact_id), { subject: SUBJECT, bodyHtml: ANNOUNCEMENT, preheader: '', clubName: 'Example Chess Club', facts: stored }))
    }
  })

  it('with the switch off, the worker marks nothing on LCA tournament email and sends nothing', async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const letter = await written(admin, { kind: 'tournament', id })
    await makeDue(letter.id, admin)
    const before = await rowOf(letter.id)
    flags.tournamentsOn = false
    await worker.scheduled({ cron: '*/5 * * * *' } as ScheduledController, bindings)
    expect(await campaigns()).toEqual([])
    expect(await rowOf(letter.id)).toEqual(before)
    expect(emailOutbox).toEqual([])
  })

  /** The body whose email, drawn in the tournament look for the stand-in contact the measure uses, is `over` bytes past the limit. */
  async function bodyOver(over: number, facts: EventFacts) {
    const bytes = (text: string) => new TextEncoder().encode(text).byteLength
    const draw = async (n: number) => drawn('0'.repeat(32), { subject: SUBJECT, bodyHtml: `<p>${'a'.repeat(n)}</p>`, preheader: '', clubName: 'Example Chess Club', facts })
    const n = EMAIL_MAX_BYTES + over - bytes(await draw(0))
    expect(bytes(await draw(n))).toBe(EMAIL_MAX_BYTES + over)
    // The same words in the navy look fit, so a measure in the wrong look would let them through.
    const { footerHtml } = await listMailParts(bindings, { contactId: '0'.repeat(32), listId: TOURNAMENTS_LIST_ID })
    expect(bytes(renderNewsletter({ siteUrl: resolveSiteUrl(bindings), month: MONTH, subject: SUBJECT, preheader: '', bodyHtml: `<p>${'a'.repeat(n)}</p>`, footerHtml }))).toBeLessThan(EMAIL_MAX_BYTES)
    return `<p>${'a'.repeat(n)}</p>`
  }

  it('send now measures the tournament look: one byte over is refused, nothing written; at the limit it is sent', async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const letter = await written(admin, { kind: 'tournament', id })
    const facts = JSON.parse(String((await rowOf(letter.id)).event_json)) as EventFacts
    await env.DB.prepare('UPDATE newsletter_issues SET body_html = ? WHERE id = ?').bind(await bodyOver(1, facts), letter.id).run()
    const before = await mailTables()
    const over = await invoke(sendPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/issue/send`, 'tournament'), body: { issueId: letter.id, version: letter.version } })
    expect(over.status).toBe(413)
    expect(await over.json()).toEqual({ error: sendTooLong(1) })
    expect(await mailTables()).toEqual(before)
    await env.DB.prepare('UPDATE newsletter_issues SET body_html = ? WHERE id = ?').bind(await bodyOver(0, facts), letter.id).run()
    const fits = await invoke(sendPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/issue/send`, 'tournament'), body: { issueId: letter.id, version: letter.version } })
    expect(fits.status).toBe(201)
  })

  it('the worker measures the tournament look: one byte over is held as too large; at the limit it is marked', async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const letter = await written(admin, { kind: 'tournament', id })
    const facts = JSON.parse(String((await rowOf(letter.id)).event_json)) as EventFacts
    await env.DB.prepare('UPDATE newsletter_issues SET body_html = ? WHERE id = ?').bind(await bodyOver(1, facts), letter.id).run()
    await makeDue(letter.id, admin)
    expect((await sendDueLetter(bindings, TOURNAMENTS_LIST_ID)).letter).toMatchObject({ kind: 'held', cause: 'tooLarge' })
    await env.DB.prepare('UPDATE newsletter_issues SET body_html = ? WHERE id = ?').bind(await bodyOver(0, facts), letter.id).run()
    await makeDue(letter.id, admin)
    expect((await sendDueLetter(bindings, TOURNAMENTS_LIST_ID)).letter).toMatchObject({ kind: 'started' })
  })

  it('the test send draws the tournament look from the letter\'s club and stored facts, from LCA Tournaments', async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const letter = await written(admin, { kind: 'tournament', id })
    const stored = JSON.parse(String((await rowOf(letter.id)).event_json))
    const res = await invoke(testPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/test`, 'tournament'), body: { issueId: letter.id, version: letter.version } })
    expect(res.status).toBe(200)
    expect(emailOutbox).toHaveLength(1)
    const email = emailOutbox[0]!
    const contact = (await env.DB.prepare('SELECT id FROM mail_contacts WHERE address = ?').bind(email.to).first<Row>())!
    expect(email.from).toBe(TOURNAMENT_FROM)
    expect(email.subject).toBe(`[TEST] ${SUBJECT}`)
    expect(email.html).toBe(await drawn(String(contact.id), { subject: SUBJECT, bodyHtml: ANNOUNCEMENT, preheader: '', clubName: 'Example Chess Club', facts: stored }))
    expect(await campaigns()).toEqual([])
  })

  it('the test send refuses an announcement with no event, and one whose club is gone, nothing written or sent', async () => {
    const { admin } = await people()
    const bare = await invoke(issuePut, { method: 'PUT', as: admin, path: at(`${NEWSLETTER}/issue`, 'tournament'), body: { id: null, version: 0, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: ANNOUNCEMENT } })
    const bareLetter = await bare.json<{ id: string; version: number }>()
    let before = await mailTables()
    const none = await invoke(testPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/test`, 'tournament'), body: { issueId: bareLetter.id, version: bareLetter.version } })
    expect(none.status).toBe(409)
    expect(await none.json()).toEqual({ error: TEST_NO_EVENT_WORDS })
    expect(await mailTables()).toEqual(before)
    await env.DB.prepare('UPDATE newsletter_issues SET set_aside_at = datetime(\'now\') WHERE id = ?').bind(bareLetter.id).run()

    const clubId = await seedClub({ name: 'Example Chess Club' })
    const letter = await written(admin, { kind: 'listing', id: await listing() }, clubId)
    await env.DB.prepare('DELETE FROM clubs WHERE id = ?').bind(clubId).run()
    before = await mailTables()
    const gone = await invoke(testPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/test`, 'tournament'), body: { issueId: letter.id, version: letter.version } })
    expect(gone.status).toBe(409)
    expect(await gone.json()).toEqual({ error: TEST_CLUB_GONE_WORDS })
    expect(await mailTables()).toEqual(before)
    expect(emailOutbox).toEqual([])
  })

  it('leaves the newsletter as it was, with the switch off: sent in the navy look from the newsletter\'s sender', async () => {
    flags.tournamentsOn = false
    const { admin } = await people()
    const saved = await invoke(issuePut, { method: 'PUT', as: admin, path: `${NEWSLETTER}/issue`, body: { id: null, version: 0, monthLabel: MONTH, subject: 'Sample newsletter', preheader: 'Sample preview', bodyHtml: ANNOUNCEMENT } })
    expect(saved.status).toBe(200)
    const letter = await saved.json<{ id: string; version: number }>()
    const res = await invoke(sendPost, { method: 'POST', as: admin, path: `${NEWSLETTER}/issue/send`, body: { issueId: letter.id, version: letter.version } })
    expect(res.status).toBe(201)
    const campaignId = (await res.json<{ campaignId: string }>()).campaignId
    await flushWaitUntil()
    await processCampaign(bindings, campaignId)
    const rows = await recipients(campaignId)
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((r) => r.status === 'sent')).toBe(true)
    for (const row of rows) {
      const email = emailOutbox.find((e) => e.to === row.email)!
      expect(email.from).toBe('Louisiana Chess Association <newsletter@news.louisianachess.org>')
      const { footerHtml } = await listMailParts(bindings, { contactId: String(row.contact_id), listId: NEWSLETTER_LIST_ID })
      // The newsletter shows the official logo unless a person turns it off (migration 0086).
      expect(email.html).toBe(renderNewsletter({ siteUrl: resolveSiteUrl(bindings), month: MONTH, subject: 'Sample newsletter', preheader: 'Sample preview', bodyHtml: ANNOUNCEMENT, footerHtml, logo: true }))
    }
  })
})
