// test/integration/newsletter-tournament-starter.test.ts
//
// WS16 part 3, change D (decision 96): the "Club tournament announcement"
// starter, the subject an announcement starts with, and the read of the
// events LCA's senders may announce (GET .../issue/start?kind=tournament).
// Through the real handlers, batches and worker on the D1 database every
// integration test builds from the migrations. The switches are read
// through getters on the mocked functions/utils/mail/switches, as change
// A's tests read them. Nothing here reaches an outside service: the
// harness stands in for the mail service.
//
// - (a) a starter belongs to its kind: Start refuses one of the other kind.
// - (b) the subject: the event's name and dates for every source; an
//   untouched announcement is reused, not set aside; a long name cut so a
//   later save takes it; the newsletter's as before.
// - (c) the events read: who may read it, the switch, the kind, each
//   filter, the two-announcement mark, the 180 days and the 100 rows, one
//   grouped count, and agreement with Start.
// - (d) already built, tested here: the worker sends a club-tournament
//   letter in the tournament look from LCA Tournaments while the switch is
//   on and runs nothing on the tournament list while it is off; the test
//   send; an untouched starter letter is held.
// Every name, address and word here is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LIST_SENDERS } from '../../domain/mail/addresses'
import { STARTER_OTHER_KIND_WORDS, UNKNOWN_KIND_WORDS } from '../../domain/mail/letterKinds'
import { NEWSLETTER_LIST_ID, TOURNAMENTS_LIST_ID } from '../../domain/mail/lists'
import { LCA_LISTING_WORDS, centralDate, factsJson, startFaultWords, tournamentFacts, type EventFacts, type TournamentFactsRow } from '../../domain/mail/eventFacts'
import { NEWSLETTER_STARTERS, STARTER_IDS, STARTER_KINDS, defaultSubject, letterParts } from '../../domain/mail/letter'
import { announcementSubject } from '../../domain/mail/letterSubject'
import { announcementRefusalWords, heldWordsOf } from '../../domain/mail/sendLater'
import { eventDates, renderTournament } from '../../domain/mail/tournamentLayout'
import type { Env } from '../../functions/types'
import { onRequestPut as issuePut } from '../../functions/api/admin/mail/newsletter/issue'
import { onRequestPost as schedulePost } from '../../functions/api/admin/mail/newsletter/issue/schedule'
import { onRequestPost as sendPost } from '../../functions/api/admin/mail/newsletter/issue/send'
import { onRequestGet as eventsGet, onRequestPost as startPost } from '../../functions/api/admin/mail/newsletter/issue/start'
import { onRequestPost as templatesPost } from '../../functions/api/admin/mail/newsletter/templates'
import { onRequestPost as testPost } from '../../functions/api/admin/mail/newsletter/test'
import { listMailParts } from '../../functions/utils/mail/footer'
import { EVENTS_AHEAD_DAYS, EVENTS_MAX, EVENTS_NEWSLETTER_WORDS, EVENT_FULL_NOTE } from '../../functions/utils/mail/eventsToAnnounce'
import { sendDueLetter } from '../../functions/utils/mail/later'
import { linkKeyCheck } from '../../functions/utils/mail/links'
import { starterLetter } from '../../functions/utils/mail/issues'
import { cleanLetterHtml } from '../../functions/utils/mail/letterClean'
import { resolveSiteUrl } from '../../functions/utils/site'
import worker from '../../workers/daily-emails/src/index'
import { MEDIA_MANAGER_SEAT } from '../../functions/utils/admin/mediaManager'
import { seedClub, seedMember, seedPresident, seedSeat, seedTournament } from './factories'
import { emailOutbox, invoke, resetHarness } from './harness'
import { bindings, countingDb } from './mailRuns'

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

type Row = Record<string, unknown>
interface EventRow {
  kind: string
  id: string
  name: string
  startDate: string
  endDate: string
  city: string | null
  clubId: string | null
  clubName: string | null
  announcements: number
  available: boolean
  note: string | null
}

const NEWSLETTER = '/api/admin/mail/newsletter'
const MONTH = 'February 2027'
const SUBJECT = 'Sample Winter Open news'
const ANNOUNCEMENT = '<h2>The details</h2><p>Example words for a sample announcement.</p>'
const YEAR = new Date().getUTCFullYear() + 1
const DAY_ONE = `${YEAR}-02-06`
const DAY_TWO = `${YEAR}-02-07`
const MAIL_TABLES = ['newsletter_issues', 'email_campaign_recipients', 'email_campaigns', 'mail_list_choices', 'mail_contacts', 'mail_do_not_send', 'admin_audit_log', 'automation_runs']
/** LCA tournament email's From line, as LIST_SENDERS writes it since change C. */
const TOURNAMENT_SENDER = LIST_SENDERS[TOURNAMENTS_LIST_ID]!
const TOURNAMENT_FROM = `${TOURNAMENT_SENDER.name} <${TOURNAMENT_SENDER.from}>`

let seq = 0
const address = (name: string) => `${name}-${++seq}@starter.test.lca`
const at = (path: string, kind?: string) => (kind === undefined ? path : `${path}?kind=${encodeURIComponent(kind)}`)
const rowOf = async (id: string) => (await env.DB.prepare('SELECT * FROM newsletter_issues WHERE id = ?').bind(id).first<Row>())!
const rows = async () => (await env.DB.prepare('SELECT * FROM newsletter_issues ORDER BY rowid').all<Row>()).results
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
  const reader = await seedMember({ fullName: 'Player Three', email: address('reader') })
  return { admin, president, reader }
}

/** A club event, or an LCA event with `club: null`, from `start` to `end`, in Sample City. */
async function tournament(opts: { club?: string | null; name?: string; start?: string; end?: string | null } = {}) {
  const clubId = opts.club === undefined ? await seedClub({ name: 'Example Chess Club', city: 'Sample City' }) : opts.club
  const id = await seedTournament({ name: opts.name ?? 'Sample Winter Open', date: opts.start ?? DAY_ONE, clubId })
  await env.DB.prepare(`UPDATE tournaments SET end_date = ?2, location = 'Sample City', venue = 'Example Chess Club Hall', organizer = 'Example Chess Club' WHERE id = ?1`)
    .bind(id, opts.end === undefined ? DAY_TWO : opts.end)
    .run()
  return { id, clubId }
}

/** The facts of a tournament as stored now, through the pure function. */
async function factsOfTournament(id: string): Promise<EventFacts> {
  const row = (await env.DB.prepare(
    `SELECT t.id, t.name, t.location, t.venue, t.date, t.end_date, t.organizer, t.registration_url, t.club_id, c.name AS club_name
       FROM tournaments t LEFT JOIN clubs c ON c.id = t.club_id WHERE t.id = ?`,
  ).bind(id).first<TournamentFactsRow>())!
  return tournamentFacts(row)
}

/** A partner listing, as the clearinghouse sync writes one; `lca` for one of LCA's own. */
async function listing(opts: { name?: string; start?: string; end?: string; lca?: boolean } = {}) {
  const name = opts.name ?? 'Sample Spring Open'
  const start = opts.start ?? DAY_ONE
  const id = `${name.toLowerCase().replace(/\s+/g, '-')}-${start}-${++seq}`
  await env.DB.prepare(
    `INSERT INTO clearinghouse (id, name, start_date, end_date, organizer, city, state, venue, link, contact, is_lca)
     VALUES (?1, ?2, ?3, ?4, 'Example Organizer', 'Sample City', 'LA', '', 'https://example.org/sample', 'Sample contact words', ?5)`,
  ).bind(id, name, start, opts.end ?? '', opts.lca ? 1 : 0).run()
  return id
}

/** A Start of the kind named; null names no kind, the newsletter. */
const startOf = (as: string, body: Record<string, unknown>, kind: string | null = 'tournament') =>
  invoke(startPost, { method: 'POST', as, path: at(`${NEWSLETTER}/issue/start`, kind ?? undefined), body: { from: 'blank', monthLabel: MONTH, ...body } })

/** The events read, of the kind named; null names no kind. */
const eventsOf = (as: string | undefined, kind: string | null = 'tournament', db?: D1Database) =>
  invoke(eventsGet, { method: 'GET', as, path: at(`${NEWSLETTER}/issue/start`, kind ?? undefined), ...(db ? { env: { DB: db } } : {}) })

async function eventList(as: string): Promise<EventRow[]> {
  const res = await eventsOf(as)
  expect(res.status).toBe(200)
  return (await res.json<{ events: EventRow[] }>()).events
}

/** Letters for an event already marked for sending, as earlier announcements would leave them. */
async function markedLetters(kind: string, eventId: string, count: number) {
  for (let i = 0; i < count; i++) {
    await env.DB.prepare(
      `INSERT INTO newsletter_issues (id, list_id, subject, body_html, campaign_id, event_kind, event_id, event_json)
       VALUES (lower(hex(randomblob(16))), ?1, 'Sample earlier announcement', '<p>Example</p>', ?2, ?3, ?4, '{}')`,
    ).bind(TOURNAMENTS_LIST_ID, `campaign-sample-${++seq}`, kind, eventId).run()
  }
}

/** Makes a letter due now, as the schedule would write it, a minute before now. */
async function makeDue(id: string, as: string) {
  const check = await linkKeyCheck((env as unknown as Env).MAIL_LINK_SECRET as string)
  await env.DB.prepare(
    `UPDATE newsletter_issues
        SET send_at = strftime('%Y-%m-%d %H:%M:00', 'now', '-1 minutes'), scheduled_by = ?2, scheduled_at = datetime('now', '-1 day'), link_check = ?3,
            send_choice = '{"alsoEnded":false,"extras":[]}', version = version + 1
      WHERE id = ?1`,
  ).bind(id, as, check).run()
}

/** The announcement as the tournament look draws it for one contact, with that contact's own footer. */
async function drawn(contactId: string, parts: { subject: string; bodyHtml: string; preheader: string; clubName: string | null; facts: EventFacts }) {
  const { footerHtml } = await listMailParts(bindings, { contactId, listId: TOURNAMENTS_LIST_ID })
  return renderTournament({ siteUrl: resolveSiteUrl(bindings), ...parts, footerHtml })
}

/** A day "YYYY-MM-DD" moved by `days`. */
function dayAfter(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d! + days)).toISOString().slice(0, 10)
}

beforeEach(async () => {
  resetHarness()
  Object.assign(flags, { tournamentsOn: true, pageOn: true, sendOn: true, listsOn: true, laterOn: true, sender: 'ses', plan: 'paid', complaintStops: true })
  for (const table of MAIL_TABLES) await env.DB.prepare(`DELETE FROM ${table}`).run()
  await env.DB.prepare(`DELETE FROM board_seat_assignments`).run()
  await env.DB.prepare(`DELETE FROM board_members WHERE id LIKE 'seat-%'`).run()
  await env.DB.prepare(`UPDATE members SET role = 'member' WHERE role = 'lca_admin'`).run()
  await env.DB.prepare(`UPDATE members SET membership_status = 'expired' WHERE email LIKE '%@starter.test.lca'`).run()
  // Every case lists only its own events: the seeded ones and earlier cases' are hidden, and the listings gone.
  await env.DB.prepare(`UPDATE tournaments SET is_visible = 0`).run()
  await env.DB.prepare(`DELETE FROM clearinghouse`).run()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('(a) a starter belongs to its kind', () => {
  it("refuses the club tournament announcement for the newsletter, with a 400 in words, and writes nothing", async () => {
    const { admin } = await people()
    const before = await mailTables()
    for (const kind of [null, 'newsletter']) {
      const res = await startOf(admin, { from: 'club-tournament' }, kind)
      expect(res.status, String(kind)).toBe(400)
      expect(await res.json(), String(kind)).toEqual({ error: STARTER_OTHER_KIND_WORDS })
    }
    expect(await mailTables()).toEqual(before)
  })

  it("refuses the newsletter's own starters for an announcement, and takes the blank letter and the announcement's", async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const before = await mailTables()
    for (const from of ['monthly', 'results-and-thanks', 'short-notice']) {
      const res = await startOf(admin, { from, event: { kind: 'tournament', id } })
      expect(res.status, from).toBe(400)
      expect(await res.json(), from).toEqual({ error: STARTER_OTHER_KIND_WORDS })
    }
    expect(await mailTables()).toEqual(before)
    for (const from of ['blank', 'club-tournament']) {
      const res = await startOf(admin, { from, event: { kind: 'tournament', id } })
      expect(res.status, from).toBe(201)
    }
  })

  it('refuses each starter for every kind it does not belong to, as the map says', async () => {
    const { admin } = await people()
    const { id } = await tournament()
    for (const from of STARTER_IDS) {
      for (const kind of ['newsletter', 'tournament'] as const) {
        const res = await startOf(admin, { from, ...(kind === 'tournament' ? { event: { kind: 'tournament', id } } : {}) }, kind)
        expect(res.status, `${from} ${kind}`).toBe(STARTER_KINDS[from].includes(kind) ? 201 : 400)
      }
    }
  })

  it("writes the announcement's three headings, each over an empty part", async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const res = await startOf(admin, { from: 'club-tournament', event: { kind: 'tournament', id } })
    const issue = (await res.json<{ issue: { id: string; bodyHtml: string } }>()).issue
    expect(issue.bodyHtml).toBe('<h2>The details</h2><p></p><h2>Good to know</h2><p></p><h2>Who runs it</h2><p></p>')
    expect((await rowOf(issue.id)).body_html).toBe(starterLetter('club-tournament'))
  })

  it('keeps the announcement\'s headings as its parts, as the cleaner keeps them, with no address or postal line', async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const body = (await (await startOf(admin, { from: 'club-tournament', event: { kind: 'tournament', id } })).json<{ issue: { bodyHtml: string } }>()).issue.bodyHtml
    expect(await cleanLetterHtml(body)).toBe(body)
    expect(letterParts(body).map((p) => p.title)).toEqual(['The details', 'Good to know', 'Who runs it'])
    expect(body).not.toMatch(/\b(?:street|avenue|p\.?o\.? box|suite)\b|\b\d{5}(?:-\d{4})?\b/i)
  })

  it("leaves the newsletter's starters as they were: each starts and is reused untouched", async () => {
    const { admin } = await people()
    for (const from of NEWSLETTER_STARTERS) {
      await env.DB.prepare('DELETE FROM newsletter_issues').run()
      const made = await (await startOf(admin, { from }, null)).json<{ issue: { id: string; subject: string } }>()
      expect(made.issue.subject, from).toBe(defaultSubject(MONTH))
      const again = await (await startOf(admin, { from }, null)).json<{ issue: { id: string } }>()
      expect(again.issue.id, from).toBe(made.issue.id)
      expect(await rows(), from).toHaveLength(1)
    }
  })
})

describe('(b) the subject an announcement starts with', () => {
  it("is the event's name and its dates, from the starter and from the blank letter", async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const facts = await factsOfTournament(id)
    expect(announcementSubject(facts)).toBe(`Sample Winter Open, ${eventDates(DAY_ONE, DAY_TWO)}`)
    for (const from of ['club-tournament', 'blank']) {
      await env.DB.prepare('DELETE FROM newsletter_issues').run()
      const issue = (await (await startOf(admin, { from, event: { kind: 'tournament', id } })).json<{ issue: { id: string; subject: string } }>()).issue
      expect(issue.subject, from).toBe(announcementSubject(facts))
      expect((await rowOf(issue.id)).subject, from).toBe(announcementSubject(facts))
    }
  })

  it('is the one-day form for a one-day event, and a listing\'s own for a listing', async () => {
    const { admin } = await people()
    const one = await tournament({ end: null })
    const issue = (await (await startOf(admin, { event: { kind: 'tournament', id: one.id } })).json<{ issue: { subject: string } }>()).issue
    expect(issue.subject).toBe(announcementSubject(await factsOfTournament(one.id)))
    expect(issue.subject.endsWith(`, ${YEAR}`)).toBe(true)
    expect(issue.subject).not.toContain(' to ')
    await env.DB.prepare('DELETE FROM newsletter_issues').run()
    const clubId = await seedClub({ name: 'Example Chess Club', city: 'Sample City' })
    const listingId = await listing()
    const started = (await (await startOf(admin, { event: { kind: 'listing', id: listingId }, clubId })).json<{ issue: { id: string; subject: string } }>()).issue
    const stored = JSON.parse(String((await rowOf(started.id)).event_json)) as EventFacts
    expect(started.subject).toBe(announcementSubject(stored))
    expect(started.subject.startsWith('Sample Spring Open, ')).toBe(true)
  })

  it('is the event\'s for a past letter and for a template too, never the words\' own source\'s', async () => {
    const { admin } = await people()
    const first = await tournament()
    const second = await tournament({ name: 'Sample Summer Open' })
    const a = (await (await startOf(admin, { event: { kind: 'tournament', id: first.id } })).json<{ issue: { id: string; version: number } }>()).issue
    const saved = await invoke(issuePut, {
      method: 'PUT', as: admin, path: at(`${NEWSLETTER}/issue`, 'tournament'),
      body: { id: a.id, version: a.version, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: ANNOUNCEMENT },
    })
    expect(saved.status).toBe(200)
    const fromPast = (await (await startOf(admin, { from: { issueId: a.id }, event: { kind: 'tournament', id: second.id } })).json<{ issue: { id: string; subject: string; bodyHtml: string } }>()).issue
    expect(fromPast.bodyHtml).toBe(ANNOUNCEMENT)
    expect(fromPast.subject).toBe(announcementSubject(await factsOfTournament(second.id)))
    const template = await invoke(templatesPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/templates`, 'tournament'), body: { name: 'Sample template', bodyHtml: ANNOUNCEMENT } })
    expect(template.status).toBe(201)
    const templateId = String((await env.DB.prepare(`SELECT id FROM newsletter_issues WHERE pinned_name = 'Sample template'`).first<Row>())!.id)
    const fromTemplate = (await (await startOf(admin, { from: { templateId }, event: { kind: 'tournament', id: first.id } })).json<{ issue: { subject: string } }>()).issue
    expect(fromTemplate.subject).toBe(announcementSubject(await factsOfTournament(first.id)))
  })

  it('reads an untouched announcement as untouched: a second Start reuses it, not set aside, and gives it the new subject', async () => {
    const { admin } = await people()
    const first = await tournament()
    const second = await tournament({ name: 'Sample Summer Open', start: `${YEAR}-03-06`, end: null })
    const a = (await (await startOf(admin, { from: 'club-tournament', event: { kind: 'tournament', id: first.id } })).json<{ issue: { id: string } }>()).issue
    const b = (await (await startOf(admin, { from: 'club-tournament', event: { kind: 'tournament', id: second.id } })).json<{ issue: { id: string; subject: string } }>()).issue
    expect(b.id).toBe(a.id)
    expect(b.subject).toBe(announcementSubject(await factsOfTournament(second.id)))
    const all = await rows()
    expect(all).toHaveLength(1)
    expect(all[0]!.set_aside_at).toBeNull()
    expect(all[0]!.event_json).toBe(factsJson(await factsOfTournament(second.id)))
  })

  it('sets aside an announcement whose subject a person changed, its words kept', async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const a = (await (await startOf(admin, { from: 'club-tournament', event: { kind: 'tournament', id } })).json<{ issue: { id: string; version: number } }>()).issue
    const saved = await invoke(issuePut, {
      method: 'PUT', as: admin, path: at(`${NEWSLETTER}/issue`, 'tournament'),
      body: { id: a.id, version: a.version, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: starterLetter('club-tournament') },
    })
    expect(saved.status).toBe(200)
    const b = (await (await startOf(admin, { from: 'club-tournament', event: { kind: 'tournament', id } })).json<{ issue: { id: string } }>()).issue
    expect(b.id).not.toBe(a.id)
    expect(await rowOf(a.id)).toMatchObject({ subject: SUBJECT, set_aside_at: expect.any(String) })
  })

  it('cuts a long name on a word, so the page can save the letter back as it came', async () => {
    const { admin } = await people()
    const name = Array.from({ length: 50 }, (_, i) => `Sample${i}`).join(' ')
    const { id } = await tournament({ name })
    const issue = (await (await startOf(admin, { from: 'club-tournament', event: { kind: 'tournament', id } })).json<{ issue: { id: string; version: number; subject: string; bodyHtml: string } }>()).issue
    expect(issue.subject.length).toBeLessThanOrEqual(200)
    expect(issue.subject).toBe(announcementSubject(await factsOfTournament(id)))
    const saved = await invoke(issuePut, {
      method: 'PUT', as: admin, path: at(`${NEWSLETTER}/issue`, 'tournament'),
      body: { id: issue.id, version: issue.version, monthLabel: MONTH, subject: issue.subject, preheader: '', bodyHtml: ANNOUNCEMENT },
    })
    expect(saved.status).toBe(200)
  })

  it("moves an untouched subject on with the event's details taken again, so a second Start still reuses the letter", async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const issue = (await (await startOf(admin, { from: 'club-tournament', event: { kind: 'tournament', id } })).json<{ issue: { id: string; version: number; subject: string; bodyHtml: string } }>()).issue
    await env.DB.prepare(`UPDATE tournaments SET name = 'Sample Winter Open Renamed' WHERE id = ?`).bind(id).run()
    const res = await invoke(issuePut, {
      method: 'PUT', as: admin, path: at(`${NEWSLETTER}/issue`, 'tournament'),
      body: { id: issue.id, version: issue.version, monthLabel: MONTH, subject: issue.subject, preheader: '', bodyHtml: issue.bodyHtml, takeEventFacts: true },
    })
    expect(res.status).toBe(200)
    const renamed = announcementSubject(await factsOfTournament(id))
    expect(renamed.startsWith('Sample Winter Open Renamed, ')).toBe(true)
    expect((await rowOf(issue.id)).subject).toBe(renamed)
    const again = (await (await startOf(admin, { from: 'club-tournament', event: { kind: 'tournament', id } })).json<{ issue: { id: string } }>()).issue
    expect(again.id).toBe(issue.id)
    const all = await rows()
    expect(all).toHaveLength(1)
    expect(all[0]!.set_aside_at).toBeNull()
  })

  it("keeps a subject the sender changed when the event's details are taken again", async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const issue = (await (await startOf(admin, { event: { kind: 'tournament', id } })).json<{ issue: { id: string; version: number } }>()).issue
    await env.DB.prepare(`UPDATE tournaments SET name = 'Sample Winter Open Renamed' WHERE id = ?`).bind(id).run()
    const res = await invoke(issuePut, {
      method: 'PUT', as: admin, path: at(`${NEWSLETTER}/issue`, 'tournament'),
      body: { id: issue.id, version: issue.version, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: '', takeEventFacts: true },
    })
    expect(res.status).toBe(200)
    expect((await rowOf(issue.id)).subject).toBe(SUBJECT)
    expect(JSON.parse(String((await rowOf(issue.id)).event_json)).name).toBe('Sample Winter Open Renamed')
  })

  it("leaves the newsletter's subject the month's, and its untouched letter reused, as before", async () => {
    const { admin } = await people()
    const a = (await (await startOf(admin, { from: 'monthly' }, null)).json<{ issue: { id: string; subject: string } }>()).issue
    expect(a.subject).toBe(defaultSubject(MONTH))
    const b = (await (await startOf(admin, { from: 'blank', monthLabel: 'March 2027' }, 'newsletter')).json<{ issue: { id: string; subject: string } }>()).issue
    expect(b.id).toBe(a.id)
    expect(b.subject).toBe(defaultSubject('March 2027'))
    expect((await rowOf(b.id)).list_id).toBe(NEWSLETTER_LIST_ID)
  })
})

describe('(c) the events one may announce', () => {
  /** Noon in Central on Monday, January 4, 2027. */
  const NOW = Date.UTC(2027, 0, 4, 18, 0)
  const TODAY = '2027-01-04'
  const fix = (ms = NOW) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(ms)
  }

  it('is for the senders alone: signed out 401, a plain member, an officer and an observer with no seat 403; the president, an LCA admin and the Media manager seat\'s holder read it', async () => {
    fix()
    const { admin, president, reader } = await people()
    const officer = await seedMember({ fullName: 'Player Four', role: 'lca_officer', email: address('officer') })
    const observer = await seedMember({ fullName: 'Player Five', role: 'lca_observer', email: address('observer') })
    const seated = await seedMember({ fullName: 'Player Six', role: 'lca_officer', email: address('seated') })
    await seedSeat({ slug: MEDIA_MANAGER_SEAT, role: 'Media manager' }, [seated])
    expect((await eventsOf(undefined)).status).toBe(401)
    for (const who of [reader, officer, observer]) expect((await eventsOf(who)).status, who).toBe(403)
    expect((await eventsOf(admin)).status).toBe(200)
    expect((await eventsOf(president)).status).toBe(200)
    const read = await eventsOf(seated)
    expect(read.status).toBe(200)
    expect(await read.json()).toEqual({ events: [] })
  })

  it('with the tournament switch off, answers no kind as the newsletter, after the guard: 400 in words', async () => {
    fix()
    const { admin, reader } = await people()
    flags.tournamentsOn = false
    const res = await eventsOf(admin, null)
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: EVENTS_NEWSLETTER_WORDS })
    expect((await eventsOf(reader, null)).status).toBe(403)
  })

  it('answers 404 while the page or the tournament switch is off, and, after the guard, 400 in words for the newsletter or no kind', async () => {
    fix()
    const { admin } = await people()
    flags.tournamentsOn = false
    expect((await eventsOf(admin)).status).toBe(404)
    flags.tournamentsOn = true
    flags.pageOn = false
    expect((await eventsOf(admin)).status).toBe(404)
    flags.pageOn = true
    for (const kind of [null, 'newsletter']) {
      const res = await eventsOf(admin, kind)
      expect(res.status, String(kind)).toBe(400)
      expect(await res.json(), String(kind)).toEqual({ error: EVENTS_NEWSLETTER_WORDS })
    }
    // The guard is asked first, as on every method of the newsletter's files: one who may not send learns nothing more.
    const { reader } = await people()
    expect((await eventsOf(reader, 'newsletter')).status).toBe(403)
    expect((await eventsOf(undefined, null)).status).toBe(401)
    const unknown = await eventsOf(admin, 'club')
    expect(unknown.status).toBe(400)
    expect(await unknown.json()).toEqual({ error: UNKNOWN_KIND_WORDS })
  })

  it('lists visible, approved tournaments not yet over and partner listings not yet over, each with its public columns alone', async () => {
    fix()
    const { admin } = await people()
    const club = await tournament({ start: '2027-01-09', end: '2027-01-10' })
    const lca = await tournament({ club: null, name: 'Sample LCA Open', start: '2027-01-16', end: null })
    const approved = await tournament({ name: 'Sample Region Open', start: '2027-01-23', end: null })
    await env.DB.prepare(`UPDATE tournaments SET needs_lca_approval = 1, approved_at = '2026-12-01 12:00:00' WHERE id = ?`).bind(approved.id).run()
    const listed = await listing({ start: '2027-01-30', end: '2027-01-31' })
    const events = await eventList(admin)
    expect(events.map((e) => e.id)).toEqual([club.id, lca.id, approved.id, listed])
    for (const event of events) {
      expect(Object.keys(event).sort()).toEqual(['announcements', 'available', 'city', 'clubId', 'clubName', 'endDate', 'id', 'kind', 'name', 'note', 'startDate'])
    }
    expect(events[0]).toEqual({
      kind: 'tournament', id: club.id, name: 'Sample Winter Open', startDate: '2027-01-09', endDate: '2027-01-10', city: 'Sample City',
      clubId: club.clubId, clubName: 'Example Chess Club', announcements: 0, available: true, note: null,
    })
    expect(events[1]).toMatchObject({ kind: 'tournament', clubId: null, clubName: null, startDate: '2027-01-16', endDate: '2027-01-16' })
    expect(events[3]).toEqual({
      kind: 'listing', id: listed, name: 'Sample Spring Open', startDate: '2027-01-30', endDate: '2027-01-31', city: 'Sample City, LA',
      clubId: null, clubName: null, announcements: 0, available: true, note: null,
    })
    const text = JSON.stringify(events)
    for (const hidden of ['Example Organizer', 'Sample contact words', 'example.org', 'Example Chess Club Hall']) expect(text, hidden).not.toContain(hidden)
  })

  it('leaves out a hidden event, one waiting for approval, one over, one whose details cannot be used, and LCA\'s own listings', async () => {
    fix()
    const { admin } = await people()
    const hidden = await tournament({ start: '2027-01-09' })
    await env.DB.prepare(`UPDATE tournaments SET is_visible = 0 WHERE id = ?`).bind(hidden.id).run()
    const waiting = await tournament({ start: '2027-01-09' })
    await env.DB.prepare(`UPDATE tournaments SET needs_lca_approval = 1, approved_at = NULL WHERE id = ?`).bind(waiting.id).run()
    const over = await tournament({ start: '2027-01-02', end: '2027-01-03' })
    const backwards = await tournament({ start: '2027-01-09', end: '2027-01-08' })
    const lcaListing = await listing({ start: '2027-01-09', lca: true })
    const overListing = await listing({ start: '2027-01-02', end: '2027-01-03' })
    const kept = await tournament({ start: '2027-01-09' })
    expect((await eventList(admin)).map((e) => e.id)).toEqual([kept.id])
    void [hidden, waiting, over, backwards, lcaListing, overListing]
  })

  it('keeps an event whose last day is today in Central, even after midnight in UTC, and one that began before today', async () => {
    // 11:30 PM Central on Monday, January 4, 2027 is already Tuesday in UTC.
    fix(Date.UTC(2027, 0, 5, 5, 30))
    expect(centralDate(Date.now())).toBe(TODAY)
    const { admin } = await people()
    const today = await tournament({ start: TODAY, end: null })
    const running = await tournament({ start: '2027-01-03', end: TODAY })
    const listed = await listing({ start: TODAY })
    expect((await eventList(admin)).map((e) => e.id).sort()).toEqual([today.id, running.id, listed].sort())
    // 12:01 AM Central on Tuesday: all three are over.
    fix(Date.UTC(2027, 0, 5, 6, 1))
    expect(await eventList(admin)).toEqual([])
  })

  it(`lists at most the next ${EVENTS_AHEAD_DAYS} days: an event starting on the last of them is in, the day after is out`, async () => {
    fix()
    const { admin } = await people()
    expect(EVENTS_AHEAD_DAYS).toBe(180)
    const last = dayAfter(TODAY, 180)
    expect(last).toBe('2027-07-03')
    const inside = await tournament({ start: last, end: null })
    await tournament({ start: dayAfter(last, 1), end: null })
    const listedIn = await listing({ start: last })
    await listing({ start: dayAfter(last, 1) })
    expect((await eventList(admin)).map((e) => e.id).sort()).toEqual([inside.id, listedIn].sort())
  })

  it(`lists at most ${EVENTS_MAX} events, the soonest first, by their first day`, { timeout: 30_000 }, async () => {
    fix()
    const { admin } = await people()
    expect(EVENTS_MAX).toBe(100)
    const clubId = await seedClub({ name: 'Example Chess Club', city: 'Sample City' })
    const made: Array<{ id: string; start: string }> = []
    for (let i = 0; i < 70; i++) {
      const start = dayAfter(TODAY, 1 + i)
      made.push({ id: (await tournament({ club: clubId, name: `Sample Open ${i}`, start, end: null })).id, start })
      const listed = await listing({ name: `Sample Listing ${i}`, start })
      made.push({ id: listed, start })
    }
    const events = await eventList(admin)
    expect(events).toHaveLength(100)
    const starts = events.map((e) => e.startDate)
    expect([...starts].sort()).toEqual(starts)
    expect(starts[99]).toBe(dayAfter(TODAY, 50))
    expect(new Set(events.map((e) => e.id)).size).toBe(100)
  })

  it('counts the announcements each event had, and marks one at two as not available, in plain words', async () => {
    fix()
    const { admin } = await people()
    const once = await tournament({ start: '2027-01-09' })
    const twice = await tournament({ start: '2027-01-10' })
    const listed = await listing({ start: '2027-01-11' })
    await markedLetters('tournament', once.id, 1)
    await markedLetters('tournament', twice.id, 2)
    await markedLetters('listing', listed, 2)
    // A letter not marked for sending, and one on the newsletter, do not count.
    await env.DB.prepare(`INSERT INTO newsletter_issues (id, list_id, subject, body_html, event_kind, event_id, event_json) VALUES ('sample-open-letter', ?1, 'Sample', '', 'tournament', ?2, '{}')`)
      .bind(TOURNAMENTS_LIST_ID, once.id).run()
    await env.DB.prepare(`INSERT INTO newsletter_issues (id, list_id, subject, body_html, campaign_id, event_kind, event_id, event_json) VALUES ('sample-newsletter-letter', ?1, 'Sample', '', 'campaign-sample-x', 'tournament', ?2, '{}')`)
      .bind(NEWSLETTER_LIST_ID, once.id).run()
    const events = await eventList(admin)
    expect(events.map((e) => [e.id, e.announcements, e.available, e.note])).toEqual([
      [once.id, 1, true, null],
      [twice.id, 2, false, EVENT_FULL_NOTE],
      [listed, 2, false, EVENT_FULL_NOTE],
    ])
    expect(EVENT_FULL_NOTE).toBe('Already announced twice, the most an event may have.')
  })

  it('reads in a fixed number of statements, the counts in one grouped statement with the ids bound as one value', { timeout: 30_000 }, async () => {
    fix()
    const { admin } = await people()
    const measure = async () => {
      const counting = countingDb()
      const res = await eventsOf(admin, 'tournament', counting.db)
      expect(res.status).toBe(200)
      return counting.ran.filter((r) => !/\bmembers\b|board_|seat/.test(r.sql))
    }
    await tournament({ start: '2027-01-09' })
    const few = await measure()
    for (let i = 0; i < 30; i++) {
      await tournament({ name: `Sample Open ${i}`, start: dayAfter(TODAY, 10 + i), end: null })
      await listing({ name: `Sample Listing ${i}`, start: dayAfter(TODAY, 10 + i) })
    }
    const many = await measure()
    expect(many.length).toBe(few.length)
    const counts = many.filter((r) => /newsletter_issues/.test(r.sql))
    expect(counts).toHaveLength(1)
    expect(counts[0]!.sql).toMatch(/json_each/)
    expect(counts[0]!.sql).toMatch(/GROUP BY/i)
    expect(counts[0]!.binds).toBeLessThanOrEqual(3)
    for (const r of many) expect(r.binds, r.sql).toBeLessThanOrEqual(100)
  })

  it('agrees with Start: every event it offers is accepted, and every kind it leaves out is refused', async () => {
    fix()
    const { admin } = await people()
    const clubId = await seedClub({ name: 'Example Chess Club', city: 'Sample City' })
    await tournament({ start: '2027-01-09' })
    await tournament({ club: null, start: '2027-01-10', end: null })
    const approved = await tournament({ start: '2027-01-11', end: null })
    await env.DB.prepare(`UPDATE tournaments SET needs_lca_approval = 1, approved_at = '2026-12-01 12:00:00' WHERE id = ?`).bind(approved.id).run()
    await tournament({ start: '2027-01-03', end: TODAY })
    await listing({ start: '2027-01-12' })
    await listing({ start: '2027-01-02', end: TODAY })
    const offered = await eventList(admin)
    expect(offered).toHaveLength(6)
    for (const event of offered) {
      const res = await startOf(admin, { event: { kind: event.kind, id: event.id }, ...(event.kind === 'listing' ? { clubId } : {}) })
      expect(res.status, `${event.kind} ${event.name}`).toBe(201)
    }

    await env.DB.prepare('DELETE FROM newsletter_issues').run()
    const hidden = await tournament({ start: '2027-01-09' })
    await env.DB.prepare(`UPDATE tournaments SET is_visible = 0 WHERE id = ?`).bind(hidden.id).run()
    const waiting = await tournament({ start: '2027-01-09' })
    await env.DB.prepare(`UPDATE tournaments SET needs_lca_approval = 1, approved_at = NULL WHERE id = ?`).bind(waiting.id).run()
    const over = await tournament({ start: '2027-01-02', end: '2027-01-03' })
    const backwards = await tournament({ start: '2027-01-09', end: '2027-01-08' })
    const overListing = await listing({ start: '2027-01-02', end: '2027-01-03' })
    const lcaListing = await listing({ start: '2027-01-09', lca: true })
    const full = await tournament({ start: '2027-01-09' })
    await markedLetters('tournament', full.id, 2)
    const ids = new Set((await eventList(admin)).map((e) => e.id))
    const refused: Array<[string, { kind: string; id: string }, number]> = [
      ['hidden', { kind: 'tournament', id: hidden.id }, 409],
      ['waiting', { kind: 'tournament', id: waiting.id }, 409],
      ['over', { kind: 'tournament', id: over.id }, 409],
      ['backwards', { kind: 'tournament', id: backwards.id }, 409],
      ['listing over', { kind: 'listing', id: overListing }, 409],
      ["LCA's own listing", { kind: 'listing', id: lcaListing }, 409],
    ]
    for (const [name, event, status] of refused) {
      expect(ids.has(event.id), name).toBe(false)
      const res = await startOf(admin, { event, ...(event.kind === 'listing' ? { clubId } : {}) })
      expect(res.status, name).toBe(status)
    }
    // The list offers an event at two, marked not available; Start refuses it as full.
    expect((await eventList(admin)).find((e) => e.id === full.id)).toMatchObject({ available: false })
    expect((await startOf(admin, { event: { kind: 'tournament', id: full.id } })).status).toBe(409)
    expect(await (await startOf(admin, { event: { kind: 'tournament', id: hidden.id } })).json()).toEqual({ error: startFaultWords('tournament', 'hidden') })
  })

  it("refuses at Start a partner listing that is LCA's own, in plain words, and writes nothing", async () => {
    fix()
    const { admin } = await people()
    const clubId = await seedClub({ name: 'Example Chess Club', city: 'Sample City' })
    const id = await listing({ start: '2027-01-09', lca: true })
    const before = await mailTables()
    const res = await startOf(admin, { event: { kind: 'listing', id }, clubId })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: LCA_LISTING_WORDS })
    expect(startFaultWords('listing', 'lcaOwn')).toBe(LCA_LISTING_WORDS)
    expect(LCA_LISTING_WORDS).toContain('Start it from the tournament instead.')
    expect(await mailTables()).toEqual(before)
  })

  it("holds a listing marked as LCA's own after its letter was started: the list leaves it out, and a fresh copy, a time and send now are refused in words", async () => {
    // On the fixed clock, so the listing stays inside the read's 180 days whatever day the suite runs.
    fix()
    const { admin } = await people()
    const clubId = await seedClub({ name: 'Example Chess Club', city: 'Sample City' })
    const id = await listing({ start: '2027-01-09' })
    const started = await startOf(admin, { from: 'club-tournament', event: { kind: 'listing', id }, clubId })
    expect(started.status).toBe(201)
    const issue = (await started.json<{ issue: { id: string; version: number; subject: string } }>()).issue
    const saved = await invoke(issuePut, {
      method: 'PUT', as: admin, path: at(`${NEWSLETTER}/issue`, 'tournament'),
      body: { id: issue.id, version: issue.version, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: ANNOUNCEMENT },
    })
    const version = (await saved.json<{ version: number }>()).version
    expect((await eventList(admin)).map((e) => e.id)).toContain(id)
    await env.DB.prepare('UPDATE clearinghouse SET is_lca = 1 WHERE id = ?').bind(id).run()
    expect((await eventList(admin)).map((e) => e.id)).not.toContain(id)
    const before = await mailTables()
    const retake = await invoke(issuePut, {
      method: 'PUT', as: admin, path: at(`${NEWSLETTER}/issue`, 'tournament'),
      body: { id: issue.id, version, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml: ANNOUNCEMENT, takeEventFacts: true },
    })
    expect(retake.status).toBe(409)
    expect(await retake.json()).toEqual({ error: LCA_LISTING_WORDS })
    const timed = await invoke(schedulePost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/issue/schedule`, 'tournament'), body: { issueId: issue.id, version, day: '2027-01-09', time: '09:00' } })
    expect(timed.status).toBe(409)
    expect(await timed.json()).toEqual({ error: announcementRefusalWords('listingIsLca', 'schedule') })
    const now = await invoke(sendPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/issue/send`, 'tournament'), body: { issueId: issue.id, version } })
    expect(now.status).toBe(409)
    expect(await now.json()).toEqual({ error: announcementRefusalWords('listingIsLca', 'send') })
    expect(await mailTables()).toEqual(before)
    expect(emailOutbox).toEqual([])
  })
})

describe('(d) already built, tested with the new starter', () => {
  /** A club-tournament letter for a club tournament, with words of its own, at its new version. */
  async function written(admin: string) {
    const { id } = await tournament()
    const started = await startOf(admin, { from: 'club-tournament', event: { kind: 'tournament', id } })
    expect(started.status).toBe(201)
    const issue = (await started.json<{ issue: { id: string; version: number } }>()).issue
    const bodyHtml = `${starterLetter('club-tournament').replace('<h2>The details</h2><p></p>', '<h2>The details</h2><p>Example words for a sample announcement.</p>')}`
    const saved = await invoke(issuePut, {
      method: 'PUT', as: admin, path: at(`${NEWSLETTER}/issue`, 'tournament'),
      body: { id: issue.id, version: issue.version, monthLabel: MONTH, subject: SUBJECT, preheader: '', bodyHtml },
    })
    expect(saved.status).toBe(200)
    return { id: issue.id, version: (await saved.json<{ version: number }>()).version, bodyHtml }
  }
  const recipients = async (campaignId: string) =>
    (await env.DB.prepare('SELECT status, email, contact_id FROM email_campaign_recipients WHERE campaign_id = ? ORDER BY rowid').bind(campaignId).all<Row>()).results

  it('the worker marks a scheduled club-tournament letter and sends it in the tournament look, from LCA Tournaments, while the switch is on', async () => {
    expect(TOURNAMENT_SENDER.name).toBe('LCA Tournaments')
    const { admin } = await people()
    const letter = await written(admin)
    const stored = JSON.parse(String((await rowOf(letter.id)).event_json)) as EventFacts
    await makeDue(letter.id, admin)
    await worker.scheduled({ cron: '*/5 * * * *' } as ScheduledController, bindings)
    const made = await campaigns()
    expect(made.map((c) => [c.list_id, c.status])).toEqual([[TOURNAMENTS_LIST_ID, 'completed']])
    const sent = await recipients(String(made[0]!.id))
    expect(sent.length).toBeGreaterThan(0)
    for (const row of sent) {
      expect(row.status).toBe('sent')
      const email = emailOutbox.find((e) => e.to === row.email)!
      expect(email.from).toBe(TOURNAMENT_FROM)
      expect(email.html).toBe(await drawn(String(row.contact_id), { subject: SUBJECT, bodyHtml: letter.bodyHtml, preheader: '', clubName: 'Example Chess Club', facts: stored }))
    }
  })

  it('with the switch off, nothing on the tournament list runs', async () => {
    const { admin } = await people()
    const letter = await written(admin)
    await makeDue(letter.id, admin)
    const before = await rowOf(letter.id)
    flags.tournamentsOn = false
    await worker.scheduled({ cron: '*/5 * * * *' } as ScheduledController, bindings)
    expect(await campaigns()).toEqual([])
    expect(await rowOf(letter.id)).toEqual(before)
    expect(emailOutbox).toEqual([])
  })

  it('a test send of the letter uses the tournament look and sender', async () => {
    const { admin } = await people()
    const letter = await written(admin)
    const stored = JSON.parse(String((await rowOf(letter.id)).event_json)) as EventFacts
    const res = await invoke(testPost, { method: 'POST', as: admin, path: at(`${NEWSLETTER}/test`, 'tournament'), body: { issueId: letter.id, version: letter.version } })
    expect(res.status).toBe(200)
    expect(emailOutbox).toHaveLength(1)
    const email = emailOutbox[0]!
    const contact = (await env.DB.prepare('SELECT id FROM mail_contacts WHERE address = ?').bind(email.to).first<Row>())!
    expect(email.from).toBe(TOURNAMENT_FROM)
    expect(email.subject).toBe(`[TEST] ${SUBJECT}`)
    expect(email.html).toBe(await drawn(String(contact.id), { subject: SUBJECT, bodyHtml: letter.bodyHtml, preheader: '', clubName: 'Example Chess Club', facts: stored }))
  })

  it("holds an untouched starter letter as the newsletter's are: not sent, a draft again with its reason", async () => {
    const { admin } = await people()
    const { id } = await tournament()
    const issue = (await (await startOf(admin, { from: 'club-tournament', event: { kind: 'tournament', id } })).json<{ issue: { id: string } }>()).issue
    await makeDue(issue.id, admin)
    expect((await sendDueLetter(bindings, TOURNAMENTS_LIST_ID)).letter).toMatchObject({ kind: 'held', cause: 'unchanged' })
    const row = await rowOf(issue.id)
    expect(row.send_at).toBeNull()
    expect(row.held_reason).toBe(heldWordsOf('tournament').unchanged)
    expect(await campaigns()).toEqual([])
    expect(emailOutbox.filter((e) => e.from === TOURNAMENT_FROM)).toEqual([])
  })
})
