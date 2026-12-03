// test/integration/newsletter-tournament-page.test.ts
//
// WS16 part 3, change E: the Newsletter page's own client functions
// (src/areas/admin/api.ts) for the tournament kind, driven against the real
// handlers on the D1 database every integration test builds from the
// migrations, so the page's calls and the server agree. The page's calls
// are made by the client as the page makes them, with relative addresses
// and ?kind=tournament; a stand-in for fetch hands each to its handler as
// the site would, and every other request to the harness as before. The
// switches are read through getters on the mocked
// functions/utils/mail/switches, as change A's tests read them. Nothing here
// reaches an outside service.
//
// One case, in the order a sender works: the events to announce; a Start
// from one, with its event; the letter read again for its club and event;
// a save; the event's details changed, and the read's flag; "Take the new
// details" by a save with takeEventFacts, whose answer carries no subject;
// the letter read again, its subject moved with the details and the words
// kept; the last announcements and the templates of the kind; and the
// newsletter untouched by it all.
// Every name, address and word here is made up.
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FACTS_CHANGED_WORDS, isEventFacts } from '../../domain/mail/eventFacts'
import { announcementSubject } from '../../domain/mail/letterSubject'
import { onRequestGet as issueGet, onRequestPut as issuePut } from '../../functions/api/admin/mail/newsletter/issue'
import { onRequestGet as issuesGet } from '../../functions/api/admin/mail/newsletter/issues'
import { onRequestGet as eventsGet, onRequestPost as startPost } from '../../functions/api/admin/mail/newsletter/issue/start'
import { onRequestGet as templatesGet } from '../../functions/api/admin/mail/newsletter/templates'
import { seedClub, seedMember, seedTournament } from './factories'
import { accessToken, invoke, resetHarness } from './harness'

const flags = vi.hoisted(() => ({ tournamentsOn: true, token: '' }))
vi.mock('../../functions/utils/mail/switches', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/mail/switches')>()
  return {
    ...real,
    get MAIL_TOURNAMENTS_ON() {
      return flags.tournamentsOn
    },
    MAIL_PAGE_ON: true,
    MAIL_LISTS_ON: true,
    MAIL_PAGE_SEND_ON: true,
    MAIL_LATER_ON: true,
  }
})
// The signed-in person as the site's client reads them: the harness's own token for the member, nothing else.
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: flags.token } } }),
    },
  },
}))

const api = await import('@/areas/admin/api')

type Handler = Parameters<typeof invoke>[0]
/** The handlers the page's calls reach, by path and method, as the site's routes serve them. */
const ROUTES: Record<string, Partial<Record<string, Handler>>> = {
  '/api/admin/mail/newsletter/issue': { GET: issueGet, PUT: issuePut },
  '/api/admin/mail/newsletter/issue/start': { GET: eventsGet, POST: startPost },
  '/api/admin/mail/newsletter/issues': { GET: issuesGet },
  '/api/admin/mail/newsletter/templates': { GET: templatesGet },
}

/**
 * The clock the case runs on, held still so the event stays inside the 180 days the events read looks ahead, whatever
 * the real day: noon Central on Monday, January 4, 2027. The event is on Saturday, February 6 and Sunday, February 7,
 * 2027, and moves a week later.
 */
const NOW = Date.UTC(2027, 0, 4, 18, 0)
const DAY_ONE = '2027-02-06'
const DAY_TWO = '2027-02-07'
const MAIL_TABLES = ['newsletter_issues', 'email_campaign_recipients', 'email_campaigns', 'mail_list_choices', 'mail_contacts', 'mail_do_not_send', 'admin_audit_log', 'automation_runs']
const asked: string[] = []
let harnessFetch: typeof fetch

beforeEach(async () => {
  resetHarness()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  flags.tournamentsOn = true
  asked.length = 0
  for (const table of MAIL_TABLES) await env.DB.prepare(`DELETE FROM ${table}`).run()
  await env.DB.prepare(`UPDATE members SET role = 'member' WHERE role = 'lca_admin'`).run()
  // Only this case's own event is listed: the seeded ones and earlier files' are hidden, and the listings gone.
  await env.DB.prepare(`UPDATE tournaments SET is_visible = 0`).run()
  await env.DB.prepare(`DELETE FROM clearinghouse`).run()
  // A call the page makes, by its relative address, goes to its handler; every other request to the harness's own.
  harnessFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    if (!url.startsWith('/api/')) return harnessFetch(input, init)
    const method = init?.method ?? 'GET'
    asked.push(`${method} ${url}`)
    const handler = ROUTES[url.split('?')[0]]?.[method]
    if (!handler) return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
    const { response } = await invoke(handler, { method, path: url, headers: init?.headers as Record<string, string>, rawBody: init?.body === undefined ? undefined : String(init.body) })
    return response
  }) as typeof fetch
})
afterEach(() => {
  globalThis.fetch = harnessFetch
  vi.useRealTimers()
})

describe("the page's client functions against the real handlers, for the tournament kind", () => {
  it('lists the events, starts from one, reads its club and event, saves, sees changed details, takes them and reads the moved subject', async () => {
    const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: 'player.one@page.test.lca' })
    flags.token = accessToken(admin)
    const clubId = await seedClub({ name: 'Example Chess Club', city: 'Sample City' })
    const eventId = await seedTournament({ name: 'Sample Winter Open', date: DAY_ONE, clubId })
    await env.DB.prepare(`UPDATE tournaments SET end_date = ?2, location = 'Sample City', venue = 'Example Chess Club Hall', organizer = 'Example Chess Club' WHERE id = ?1`)
      .bind(eventId, DAY_TWO)
      .run()

    // The events to announce, as the start step reads them.
    const { events } = await api.getAnnouncementEvents()
    expect(events).toEqual([expect.objectContaining({ kind: 'tournament', id: eventId, name: 'Sample Winter Open', clubName: 'Example Chess Club', available: true, note: null })])

    // Nothing open yet for the kind: the page draws the start step.
    expect(await api.getNewsletterIssue('tournament')).toEqual({ issue: null, state: 'none', lastSavedBy: null, lastSavedAt: null })

    // A Start from the event, as the page sends it: the event alone for a club's tournament.
    const started = await api.startNewsletterIssue({ from: 'club-tournament', monthLabel: 'December 2026', event: { kind: 'tournament', id: eventId } }, 'tournament')
    if (!('started' in started)) throw new Error('not started')
    const id = started.started.issue!.id
    // The Start's answer names no club or event, so the page reads the letter again for them.
    expect(started.started.announcement).toBeUndefined()
    const read = await api.getNewsletterIssue('tournament')
    expect(read.issue?.id).toBe(id)
    expect(read.announcement).toMatchObject({ clubId, clubName: 'Example Chess Club', factsChanged: false, factsChangedWords: null, eventFault: null })
    expect(isEventFacts(read.announcement?.event)).toBe(true)
    const before = read.announcement!.event as Parameters<typeof announcementSubject>[0]
    expect(read.issue?.subject).toBe(announcementSubject(before))

    // A save of the person's words, as the page saves them.
    const words = { monthLabel: read.issue!.monthLabel, subject: read.issue!.subject, preheader: '', bodyHtml: '<h2>The details</h2><p>Sample words of our own.</p>' }
    const saved = await api.saveNewsletterIssue({ id, version: read.issue!.version, ...words }, undefined, 'tournament')
    if (!('saved' in saved)) throw new Error('not saved')

    // The event moves a week: the read says the details changed, in the server's words.
    await env.DB.prepare(`UPDATE tournaments SET date = ?2, end_date = ?3 WHERE id = ?1`).bind(eventId, '2027-02-13', '2027-02-14').run()
    const changed = await api.getNewsletterIssue('tournament')
    expect(changed.announcement).toMatchObject({ factsChanged: true, factsChangedWords: FACTS_CHANGED_WORDS })

    // "Take the new details": a save with takeEventFacts and the words as saved. Its answer carries no subject.
    const taken = await api.saveNewsletterIssue({ id, version: saved.saved.version, ...words, takeEventFacts: true }, undefined, 'tournament')
    if (!('saved' in taken)) throw new Error('not taken')
    expect(Object.keys(taken.saved).sort()).toEqual(['bodyHtml', 'id', 'savedAt', 'version'])

    // The letter read again: the subject moved with the details, since nobody changed it; the words kept; no flag.
    const after = await api.getNewsletterIssue('tournament')
    expect(after.announcement).toMatchObject({ factsChanged: false, factsChangedWords: null })
    const now = after.announcement!.event as Parameters<typeof announcementSubject>[0]
    expect(now.startDate).toBe('2027-02-13')
    expect(after.issue?.subject).toBe(announcementSubject(now))
    expect(after.issue?.subject).not.toBe(words.subject)
    expect(after.issue?.bodyHtml).toBe(words.bodyHtml)
    expect(after.issue?.version).toBe(taken.saved.version)

    // The kind's own history and templates answer; the newsletter has nothing open, untouched by it all.
    expect(await api.getLastNewsletters('tournament')).toEqual({ issues: [] })
    expect(await api.getNewsletterTemplates('tournament')).toEqual({ templates: [] })
    expect(await api.getNewsletterIssue()).toEqual({ issue: null, state: 'none', lastSavedBy: null, lastSavedAt: null })

    // Every call went with ?kind=tournament but the newsletter's own read, which went with none.
    expect(asked.filter((call) => !call.includes('?kind=tournament'))).toEqual(['GET /api/admin/mail/newsletter/issue'])
  })

  it('answers the kind\'s 404 while the server\'s switch is off, which the page says in words', async () => {
    const admin = await seedMember({ fullName: 'Player One', role: 'lca_admin', email: 'player.one.off@page.test.lca' })
    flags.token = accessToken(admin)
    flags.tournamentsOn = false
    await expect(api.getNewsletterIssue('tournament')).rejects.toMatchObject({ status: 404 })
    await expect(api.getAnnouncementEvents()).rejects.toMatchObject({ status: 404 })
  })
})
