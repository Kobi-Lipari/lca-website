// @vitest-environment jsdom
//
// The Newsletter page's tournament announcements (WS16 part 3, change E),
// with src/App.tsx drawn whole at the address a person types, the signed-in
// person given to the site's auth context, and every call answered by a
// stand-in for fetch that keeps a list of what was asked. The switches are
// flipped inside this file through getters on the mocked FEATURES.
//
// - With mailTournaments off the page is as it was: no kind links, no new
//   request, and ?kind=tournament is the newsletter.
// - With it on: the head's two kind links in a nav named "Kind of email",
//   the one on show the current page; the kind kept in the address, an
//   unknown kind the newsletter; each kind its own desk, the title and the
//   heading the kind's, the focus on the heading after a change; the leave
//   question before unsaved words are lost, and the save as a kind is left
//   going to that kind.
// - The start step with no announcement open: the head and the start step
//   alone; the events as one radio group, a full event aria-disabled with
//   its note; a partner listing asking for its club; empty and failed
//   reads; the starters by kind, aria-disabled until an event is chosen;
//   the Start's event and club; the letter read again after the Start.
// - An open announcement: the From row with LCA Tournaments and the club,
//   and where replies go; the band with the event and no month; the Add
//   menu's line alone; the preview in the tournament look from checked
//   facts, its links inert, and words in its place for facts that fail.
// - Changed details: the warning, "Take the new details" saving, taking
//   and reading the letter again (the save's answer stands in with no
//   subject, the read with the moved one); a refusal in the server's words;
//   a lasting cause; Send opening no question while either holds.
// - The Send question naming the announcement; Help's tournament cards; a
//   404 for the kind.
// The editor's library measures text through browser APIs jsdom lacks; they
// are given stand-ins here, in this file only. Every name, word and number
// here is made up.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { ANNOUNCEMENT_SEND_WORDS } from '@domain/mail/sendLater'
import { NO_EVENT_ON_LETTER_WORDS } from '@domain/mail/eventFacts'
import { LIST_FOOTER_WORDS } from '@domain/mail/footer'
import { announcementSubject } from '@domain/mail/letterSubject'
import { TOURNAMENT_WORDS as LOOK_WORDS } from '@domain/mail/tournamentLayout'

// The page's code loads as the first case draws it, and a case draws the whole site: each case has its own 30 seconds.
vi.setConfig({ testTimeout: 30_000 })

const flags = vi.hoisted(() => ({ mailTournaments: true, mailPageSend: false, mailLater: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      // mailOnePage and mailRequestsTab ship on; this file holds the pages and header as they are with them off.
      mailOnePage: false,
      mailRequestsTab: false,
      mailLists: true,
      mailPage: true,
      get mailTournaments() {
        return flags.mailTournaments
      },
      get mailPageSend() {
        return flags.mailPageSend
      },
      get mailLater() {
        return flags.mailLater
      },
    },
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'sample-token' } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getAnnouncements: async () => ({ announcements: [] }),
}))
vi.mock('@/pages/AdminPage', () => ({ AdminPage: () => 'Admin stand-in' }))
vi.mock('@/pages/DashboardPage', () => ({ DashboardPage: () => 'Dashboard stand-in' }))
vi.mock('@/pages/WorkspacePage', () => ({ WorkspacePage: () => 'Workspace stand-in' }))

const { default: App } = await import('@/App')
const { AuthContext } = await import('@/contexts/auth-context')
const { RETAKEN_WORDS } = await import('@/areas/admin/newsletter/NewsletterHead')
const { FACTS_UNUSABLE_PREVIEW, UNREAD_PREVIEW } = await import('@/areas/admin/newsletter/SidePreview')

const N_ISSUE = '/api/admin/mail/newsletter/issue'
const N_COUNT = '/api/admin/mail/newsletter'
const T = '?kind=tournament'
const T_ISSUE = `${N_ISSUE}${T}`
const T_COUNT = `${N_COUNT}${T}`
const T_START = `/api/admin/mail/newsletter/issue/start${T}`
const T_ISSUES = `/api/admin/mail/newsletter/issues${T}`
const T_TEMPLATES = `/api/admin/mail/newsletter/templates${T}`
const CLUBS = '/api/clubs'
const BODY = '<h2>The details</h2><p>Sample words about the event</p><h2>Good to know</h2><p>Sample words about the hall</p>'

const FACTS = {
  v: 1, kind: 'tournament', id: 'sample-event-1', name: 'Sample Winter Open', startDate: '2027-01-09', endDate: '2027-01-10', venue: 'Sample Hall',
  city: 'Sample City', organizer: 'Example Chess Club', registersHere: true, link: null, clubId: 'sample-club-1', clubName: 'Example Chess Club',
}
const SUBJECT = announcementSubject(FACTS as Parameters<typeof announcementSubject>[0])

function announcement(over: Record<string, unknown> = {}) {
  return { clubId: 'sample-club-1', clubName: 'Example Chess Club', event: FACTS, factsChanged: false, factsChangedWords: null, eventFault: null, ...over }
}
function openLetter(over: Record<string, unknown> = {}, about: Record<string, unknown> = {}) {
  return {
    issue: { id: 'sample-letter-7', version: 2, monthLabel: 'December 2026', subject: SUBJECT, preheader: '', bodyHtml: BODY, createdAt: '2026-12-02 15:00:00', updatedAt: '2026-12-02 15:10:00', ...over },
    state: 'draft', lastSavedBy: 'Player Two', lastSavedAt: '2026-12-02 15:10:00',
    announcement: announcement(about),
  }
}
const NONE = { issue: null, state: 'none', lastSavedBy: null, lastSavedAt: null }
const newsletterLetter = {
  issue: { id: 'sample-letter-1', version: 3, monthLabel: 'December 2026', subject: 'LCA Newsletter · December 2026', preheader: '', bodyHtml: '<h2>Sample heading</h2><p>Sample words</p>', createdAt: '2026-11-13 15:00:00', updatedAt: '2026-11-13 20:15:00' },
  state: 'draft', lastSavedBy: 'Player Two', lastSavedAt: '2026-11-13 20:15:00',
}
const count = (willGet: number) => ({
  list: { id: 'lca-tournaments', name: 'LCA tournament email' }, from: 'LCA Tournaments', sendsThrough: 'ses',
  summary: { addresses: willGet + 2, turnedOff: 1, stoppedAll: 0, doNotSend: 1, willGet, recent: [], waits: null },
})
const EVENTS = [
  { kind: 'tournament', id: 'sample-event-1', name: 'Sample Winter Open', startDate: '2027-01-09', endDate: '2027-01-10', city: 'Sample City', clubId: 'sample-club-1', clubName: 'Example Chess Club', announcements: 0, available: true, note: null },
  { kind: 'listing', id: 'Sample Spring Swiss|2027-02-06', name: 'Sample Spring Swiss', startDate: '2027-02-06', endDate: '2027-02-06', city: 'Sample City, LA', clubId: null, clubName: null, announcements: 1, available: true, note: null },
  { kind: 'tournament', id: 'sample-event-3', name: 'Sample Full Open', startDate: '2027-03-06', endDate: '2027-03-06', city: null, clubId: null, clubName: null, announcements: 2, available: false, note: 'This event has already had two announcements.' },
]

const saved = {
  rangeRects: Range.prototype.getClientRects,
  rangeBox: Range.prototype.getBoundingClientRect,
  elementFromPoint: document.elementFromPoint,
}
beforeAll(() => {
  Range.prototype.getClientRects = () => Object.assign([], { item: () => null }) as unknown as DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect()
  document.elementFromPoint = () => null
})
afterAll(() => {
  Range.prototype.getClientRects = saved.rangeRects
  Range.prototype.getBoundingClientRect = saved.rangeBox
  document.elementFromPoint = saved.elementFromPoint
})

interface Answer { status: number; body: unknown }
let calls: Array<{ url: string; method: string; body: Record<string, unknown> | null }> = []
let answers: Record<string, Answer[]> = {}
/** The answers for a call, in turn; the last one stays for every call after it. */
const on = (method: string, url: string, ...given: Answer[]) => {
  answers[`${method} ${url}`] = given
}
const ok = (body: unknown, status = 200): Answer => ({ status, body })
const asked = (method: string, url: string) => calls.filter((c) => c.method === method && c.url === url)
const mailCalls = () => calls.filter((c) => c.url.startsWith('/api/admin/mail/')).map((c) => `${c.method} ${c.url}`)

function token(sub: string): string {
  const part = (value: unknown) => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub, session_id: `session-sample-${sub}`, aal: 'aal2', role: 'authenticated' })}.sample-signature`
}
const ADMIN = {
  user: { id: 'member-sample-1', email: 'member-sample-1@example.org', user_metadata: { role: 'lca_admin' } },
  session: { access_token: token('member-sample-1') },
  member: { id: 'member-sample-1', email: 'member-sample-1@example.org', full_name: 'Player One', role: 'lca_admin', club_id: null, membership_status: 'active' },
  role: 'lca_admin', seats: [], managedClubs: [], isBoardMember: false,
  assuranceLevel: 'aal2', mfaRequired: false, refreshAssurance: async () => {}, directedTournaments: [], directedTournamentIds: [],
  loading: false, memberLoading: false, signOut: async () => {}, impersonating: null, exitImpersonation: async () => {},
} as unknown as AuthContextValue

function Where() {
  const at = useLocation()
  return <output data-testid="where">{`${at.pathname}${at.search}`}</output>
}
const where = () => screen.getByTestId('where').textContent
const settle = (ms = 40) => act(async () => new Promise((resolve) => setTimeout(resolve, ms)))

async function site(path: string) {
  await act(async () => {
    render(
      <AuthContext.Provider value={ADMIN}>
        <MemoryRouter initialEntries={[path]}>
          <App />
          <Where />
        </MemoryRouter>
      </AuthContext.Provider>,
    )
  })
  await settle()
}
const heading = (name: string) => screen.findByRole('heading', { level: 1, name }, { timeout: 10_000 })
const fromRow = () => screen.getByRole('group', { name: 'Who it is from and its subject' })
const subjectField = () => within(fromRow()).getByRole('textbox', { name: 'Subject' }) as HTMLInputElement
const kindLinks = () => screen.queryByRole('navigation', { name: 'Kind of email' })

function windowAt(px: number) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      const line = /^\(min-width: (\d+)px\)$/.exec(query)
      return line !== null && px >= Number(line[1])
    },
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

beforeEach(() => {
  flags.mailTournaments = true
  flags.mailPageSend = false
  flags.mailLater = false
  calls = []
  answers = {}
  window.localStorage.clear()
  window.localStorage.setItem('lca-newsletter-page-help', 'shown') // The newsletter's Help has been seen, so it does not open by itself here.
  window.localStorage.setItem('lca.newsletter.formatting', 'open') // The tools open, as this device last left them, so each case reaches them.
  windowAt(1440)
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : null })
    const list = answers[`${method} ${url}`]
    const answer = list && list.length > 0 ? (list.length > 1 ? list.shift() : list[0]) : { status: 404, body: { error: 'Not found' } }
    return new Response(JSON.stringify(answer?.body), { status: answer?.status ?? 404 })
  }))
  on('GET', N_ISSUE, ok(newsletterLetter))
  on('GET', N_COUNT, ok(count(155)))
  on('GET', T_COUNT, ok(count(8)))
  on('GET', T_ISSUES, ok({ issues: [] }))
  on('GET', T_TEMPLATES, ok({ templates: [] }))
  on('GET', T_START, ok({ events: EVENTS }))
  on('GET', CLUBS, ok({ clubs: [{ id: 'sample-club-2', name: 'Second Example Club', city: 'Sample City', meeting_schedule: '', color: null, image_url: null, region: null }, { id: 'sample-club-1', name: 'Example Chess Club', city: 'Sample City', meeting_schedule: '', color: null, image_url: null, region: null }] }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

/** The element that holds a whole sentence, though its number is drawn in a part of its own (the count card's bold number). */
const sentence = (words: string) => (_: string, element: Element | null) =>
  element?.textContent === words && ![...element.children].some((child) => child.textContent === words)

describe('with mailTournaments off', () => {
  it('draws the page as it was: no kind links, the newsletter\'s two reads alone, and ?kind=tournament is the newsletter', async () => {
    flags.mailTournaments = false
    await site('/admin/newsletter?kind=tournament')
    await heading('Newsletter')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    expect(kindLinks()).toBeNull()
    expect(mailCalls().sort()).toEqual([`GET ${N_COUNT}`, `GET ${N_ISSUE}`].sort())
    expect(screen.queryByText('Tournament announcements')).toBeNull()
    expect(document.title).toBe('Admin · Newsletter | Louisiana Chess Association')
  })
})

describe('the kind in the address and the head', () => {
  it('draws the two kinds as links in a nav named "Kind of email", the newsletter the current page, the tournament link keeping its kind in the address', async () => {
    await site('/admin/newsletter')
    await heading('Newsletter')
    const nav = kindLinks()
    expect(nav).not.toBeNull()
    const links = within(nav as HTMLElement).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['Newsletter', 'Tournament announcements'])
    expect(links[0].getAttribute('aria-current')).toBe('page')
    expect(links[1].getAttribute('aria-current')).toBeNull()
    expect(links[1].getAttribute('href')).toBe('/admin/newsletter?kind=tournament')
    expect(links[0].getAttribute('href')).toBe('/admin/newsletter')
    // Not a tab list: links, and the newsletter's own reads with no query.
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(mailCalls().sort()).toEqual([`GET ${N_COUNT}`, `GET ${N_ISSUE}`].sort())
  })

  it('reads the tournament kind\'s own letter and count with ?kind=tournament, with its own title and heading', async () => {
    on('GET', T_ISSUE, ok(openLetter()))
    await site('/admin/newsletter?kind=tournament')
    await heading('Tournament announcements')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    expect(mailCalls().sort()).toEqual([`GET ${T_COUNT}`, `GET ${T_ISSUE}`].sort())
    expect(document.title).toBe('Admin · Tournament announcements | Louisiana Chess Association')
    const links = within(kindLinks() as HTMLElement).getAllByRole('link')
    expect(links[1].getAttribute('aria-current')).toBe('page')
    expect(links[0].getAttribute('aria-current')).toBeNull()
    expect(within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByText('Tournament announcements')).toBeTruthy()
  })

  it.each(['?kind=other', '?kind=Tournament', '?kind=tournament&kind=tournament', '?kind='])('reads %s as the newsletter', async (query) => {
    await site(`/admin/newsletter${query}`)
    await heading('Newsletter')
    expect(mailCalls().sort()).toEqual([`GET ${N_COUNT}`, `GET ${N_ISSUE}`].sort())
  })

  it('changes the kind by its link: the kind\'s own desk is drawn afresh, the focus goes to its heading, and nothing of the other kind is kept', { timeout: 20_000 }, async () => {
    on('GET', T_ISSUE, ok(openLetter()))
    await site('/admin/newsletter')
    await heading('Newsletter')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    calls = []
    fireEvent.click(within(kindLinks() as HTMLElement).getByRole('link', { name: 'Tournament announcements' }))
    await heading('Tournament announcements')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    await settle()
    expect(where()).toBe('/admin/newsletter?kind=tournament')
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Tournament announcements' }))
    expect(mailCalls().sort()).toEqual([`GET ${T_COUNT}`, `GET ${T_ISSUE}`].sort())
    expect(subjectField().value).toBe(SUBJECT)
    // And back: the newsletter's own letter, read again.
    calls = []
    fireEvent.click(within(kindLinks() as HTMLElement).getByRole('link', { name: 'Newsletter' }))
    await heading('Newsletter')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    await settle()
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Newsletter' }))
    expect(mailCalls().sort()).toEqual([`GET ${N_COUNT}`, `GET ${N_ISSUE}`].sort())
    expect(subjectField().value).toBe('LCA Newsletter · December 2026')
    expect(document.title).toBe('Admin · Newsletter | Louisiana Chess Association')
  })

  it('asks before the kind\'s link takes the page away from words not saved, stays for a person who stays, and saves the words to the kind left as it goes', async () => {
    on('GET', T_ISSUE, ok(openLetter()))
    on('PUT', T_ISSUE, ok({ id: 'sample-letter-7', version: 3, savedAt: '2026-12-02 15:20:00', bodyHtml: null }))
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    fireEvent.change(subjectField(), { target: { value: 'Sample subject of our own' } })
    fireEvent.click(within(kindLinks() as HTMLElement).getByRole('link', { name: 'Newsletter' }))
    expect(ask).toHaveBeenCalledWith('Leave this page? Your latest words may not be saved.')
    expect(where()).toBe('/admin/newsletter?kind=tournament')
    expect(asked('PUT', T_ISSUE)).toHaveLength(0)
    ask.mockReturnValue(true)
    fireEvent.click(within(kindLinks() as HTMLElement).getByRole('link', { name: 'Newsletter' }))
    await heading('Newsletter')
    await settle()
    // The save as the kind's desk goes is the tournament kind's, never the newsletter's.
    expect(asked('PUT', T_ISSUE).map((c) => c.body?.subject)).toEqual(['Sample subject of our own'])
    expect(asked('PUT', N_ISSUE)).toHaveLength(0)
  })

  it('says in words that the kind is not available yet when the server answers 404, with the way back, and asks nothing more', async () => {
    on('GET', T_ISSUE, ok({ error: 'Not found' }, 404))
    on('GET', T_COUNT, ok({ error: 'Not found' }, 404))
    await site('/admin/newsletter?kind=tournament')
    await heading('Tournament announcements')
    expect(await screen.findByText('Tournament announcements are not available yet.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to the newsletter' }).getAttribute('href')).toBe('/admin/newsletter')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    await settle(200)
    expect(mailCalls().sort()).toEqual([`GET ${T_COUNT}`, `GET ${T_ISSUE}`].sort())
  })
})

describe('the start step, with no announcement open', () => {
  beforeEach(() => {
    on('GET', T_ISSUE, ok(NONE), ok(openLetter({ subject: SUBJECT, bodyHtml: '<h2>The details</h2><p></p><h2>Good to know</h2><p></p><h2>Who runs it</h2><p></p>' })))
  })
  const step = () => screen.getByRole('region', { name: 'Start an announcement' })
  const useThis = (name: string) => within(step()).getByRole('button', { name: `Use this: ${name}` })

  it('draws the head, the kind links and the start step alone: no From row, no bar, no preview, no count card', async () => {
    await site('/admin/newsletter?kind=tournament')
    await heading('Tournament announcements')
    await within(await screen.findByRole('region', { name: 'Start an announcement' })).findByText('Sample Winter Open')
    expect(screen.queryByRole('group', { name: 'Who it is from and its subject' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Pick, check and send' })).toBeNull()
    expect(screen.queryByRole('complementary')).toBeNull()
    expect(screen.queryByRole('textbox', { name: 'The letter' })).toBeNull()
    expect(screen.queryByText(/will get it/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
    expect(kindLinks()).not.toBeNull()
    // The events, the last announcements and the templates are the kind's own reads.
    expect(asked('GET', T_START)).toHaveLength(1)
    expect(asked('GET', T_ISSUES)).toHaveLength(1)
    expect(asked('GET', T_TEMPLATES)).toHaveLength(1)
    expect(within(step()).getByText('Your last announcements')).toBeTruthy()
  })

  it('lists the events as one radio group with a legend, each with its dates, city and club, and a full one aria-disabled with its note, still named', async () => {
    await site('/admin/newsletter?kind=tournament')
    const group = await screen.findByRole('group', { name: 'Event' })
    const radios = within(group).getAllByRole('radio')
    expect(radios.map((radio) => radio.getAttribute('aria-disabled'))).toEqual([null, null, 'true'])
    expect(within(group).getByText('Sat, Jan 9 to Sun, Jan 10, 2027 · Sample City · Example Chess Club')).toBeTruthy()
    expect(within(group).getByText('Sat, Feb 6, 2027 · Sample City, LA · Partner listing')).toBeTruthy()
    expect(within(group).getByText("Sat, Mar 6, 2027 · LCA's own event")).toBeTruthy()
    const full = within(group).getByRole('radio', { name: /Sample Full Open/ })
    expect(full.getAttribute('aria-describedby')).toBeTruthy()
    expect(document.getElementById(full.getAttribute('aria-describedby') as string)?.textContent).toBe('This event has already had two announcements.')
    fireEvent.click(full)
    expect((full as HTMLInputElement).checked).toBe(false)
  })

  it('offers the tournament kind\'s starters alone, aria-disabled with "Choose an event first." until an event is chosen', async () => {
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('group', { name: 'Event' })
    const names = within(step()).getAllByRole('button', { name: /^Use this: / }).map((button) => button.getAttribute('aria-label'))
    expect(names).toEqual(['Use this: Blank letter', 'Use this: Club tournament announcement'])
    expect(within(step()).getByText("Just the event's band and an empty page.")).toBeTruthy()
    expect(within(step()).getByText("For a club's event")).toBeTruthy()
    expect(useThis('Blank letter').getAttribute('aria-disabled')).toBe('true')
    const line = document.getElementById(useThis('Blank letter').getAttribute('aria-describedby') as string)
    expect(line?.textContent).toBe('Choose an event first.')
    fireEvent.click(useThis('Club tournament announcement'))
    await settle()
    expect(asked('POST', T_START)).toHaveLength(0)
  })

  it('starts from a tournament with its event alone, for the month now, then reads the letter again for its club and event', async () => {
    await site('/admin/newsletter?kind=tournament')
    const group = await screen.findByRole('group', { name: 'Event' })
    on('POST', T_START, ok({ ...openLetter(), announcement: undefined }, 201))
    fireEvent.click(await within(group).findByRole('radio', { name: /Sample Winter Open/ }))
    expect(useThis('Club tournament announcement').getAttribute('aria-disabled')).toBeNull()
    fireEvent.click(useThis('Club tournament announcement'))
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    const start = asked('POST', T_START)
    expect(start).toHaveLength(1)
    expect(start[0].body).toEqual({ from: 'club-tournament', monthLabel: expect.stringMatching(/^[A-Z][a-z]+ \d{4}$/), event: { kind: 'tournament', id: 'sample-event-1' } })
    expect(asked('GET', T_ISSUE)).toHaveLength(2)
    expect(within(fromRow()).getByText('For Example Chess Club')).toBeTruthy()
  })

  it('asks a partner listing for its club, "Choose a club" first, and starts with the club chosen', async () => {
    await site('/admin/newsletter?kind=tournament')
    const group = await screen.findByRole('group', { name: 'Event' })
    on('POST', T_START, ok({ ...openLetter(), announcement: undefined }, 201))
    fireEvent.click(await within(group).findByRole('radio', { name: /Sample Spring Swiss/ }))
    const club = (await within(step()).findByRole('combobox', { name: 'Club' })) as HTMLSelectElement
    await within(club).findByRole('option', { name: 'Example Chess Club' })
    expect(club.value).toBe('')
    expect(Array.from(club.options).map((option) => option.text)).toEqual(['Choose a club', 'Example Chess Club', 'Second Example Club'])
    expect(within(step()).getByText('Choose a club first.')).toBeTruthy()
    expect(useThis('Blank letter').getAttribute('aria-disabled')).toBe('true')
    fireEvent.change(club, { target: { value: 'sample-club-1' } })
    fireEvent.click(useThis('Blank letter'))
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    expect(asked('POST', T_START)[0].body).toEqual({ from: 'blank', monthLabel: expect.any(String), event: { kind: 'listing', id: 'Sample Spring Swiss|2027-02-06' }, clubId: 'sample-club-1' })
  })

  it('says the server\'s words for a refused Start, tied to the club\'s select, and starts nothing', async () => {
    await site('/admin/newsletter?kind=tournament')
    const group = await screen.findByRole('group', { name: 'Event' })
    on('POST', T_START, ok({ error: 'That club was not found. Nothing was saved.' }, 400))
    fireEvent.click(await within(group).findByRole('radio', { name: /Sample Spring Swiss/ }))
    const club = (await within(step()).findByRole('combobox', { name: 'Club' })) as HTMLSelectElement
    await within(club).findByRole('option', { name: 'Example Chess Club' })
    fireEvent.change(club, { target: { value: 'sample-club-1' } })
    fireEvent.click(useThis('Blank letter'))
    await waitFor(() => expect(within(step()).getByText('That club was not found. Nothing was saved.')).toBeTruthy())
    expect(document.getElementById(club.getAttribute('aria-describedby') as string)?.textContent).toBe('That club was not found. Nothing was saved.')
    expect(screen.queryByRole('textbox', { name: 'The letter' })).toBeNull()
  })

  it('says so in words when there is no event, keeping the way back to the newsletter, and offers Try again when the read fails', async () => {
    on('GET', T_START, ok({ events: [] }))
    await site('/admin/newsletter?kind=tournament')
    expect(await within(await screen.findByRole('group', { name: 'Event' })).findByText('No events to announce right now.')).toBeTruthy()
    expect(within(step()).getByRole('link', { name: 'Back to the newsletter' }).getAttribute('href')).toBe('/admin/newsletter')
    cleanup()
    calls = []
    on('GET', T_ISSUE, ok(NONE))
    on('GET', T_START, ok({ error: 'Something went wrong' }, 500), ok({ events: EVENTS }))
    await site('/admin/newsletter?kind=tournament')
    const group = await screen.findByRole('group', { name: 'Event' })
    expect(await within(group).findByText('The events could not be read.')).toBeTruthy()
    fireEvent.click(within(group).getByRole('button', { name: 'Try again' }))
    expect(await within(group).findByText('Sample Winter Open')).toBeTruthy()
    expect(asked('GET', T_START)).toHaveLength(2)
  })

  it('draws an event\'s name and note as text, never as markup', async () => {
    on('GET', T_START, ok({ events: [{ ...EVENTS[2], name: '<b>Sample</b> Open', note: '<i>Full</i>' }] }))
    await site('/admin/newsletter?kind=tournament')
    const group = await screen.findByRole('group', { name: 'Event' })
    expect(await within(group).findByText('<b>Sample</b> Open')).toBeTruthy()
    expect(within(group).getByText('<i>Full</i>')).toBeTruthy()
    expect(group.querySelector('b, i')).toBeNull()
  })
})

describe('an open announcement', () => {
  it('shows From as LCA Tournaments with the club beside it, read only, and where replies go, with no address', async () => {
    on('GET', T_ISSUE, ok(openLetter()))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    const row = fromRow()
    expect(within(row).getByText('LCA Tournaments')).toBeTruthy()
    expect(within(row).getByText('For Example Chess Club')).toBeTruthy()
    expect(within(row).getByText("Replies go to LCA's mailbox.")).toBeTruthy()
    expect(row.textContent).not.toContain('@')
    expect(within(row).queryByRole('combobox')).toBeNull()
    cleanup()
    on('GET', T_ISSUE, ok(openLetter({}, { clubId: null, clubName: null, event: { ...FACTS, clubId: null, clubName: null } })))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    expect(within(fromRow()).getByText("For LCA's own event")).toBeTruthy()
  })

  it('draws the band with the event from its stored facts, no month and no "LCA Newsletter", the Add menu a line alone, and the untouched subject the event\'s', async () => {
    on('GET', T_ISSUE, ok(openLetter()))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    const band = document.querySelector('[data-slot="event-band"]') as HTMLElement
    expect(band.textContent).toBe(`${LOOK_WORDS.bandLabel} Example Chess ClubSample Winter OpenSat, Jan 9 to Sun, Jan 10, 2027 · Sample City`)
    expect(screen.queryByText('LCA Newsletter')).toBeNull()
    expect(screen.queryByRole('button', { name: /Click to edit the month/ })).toBeNull()
    expect(screen.queryByText('December 2026')).toBeNull()
    expect(screen.getByRole('button', { name: 'Add a line' })).toBeTruthy()
    expect(subjectField().value).toBe(SUBJECT)
    // The page's first step does not wiggle as if the letter held no words: a starter's headings untouched hold none.
    expect(screen.getByRole('navigation', { name: 'In this email' })).toBeTruthy()
  })

  it('draws the side preview in the tournament look from checked facts, from LCA Tournaments, with the tournament footer and every link inert', async () => {
    on('GET', T_ISSUE, ok(openLetter()))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    await settle(500)
    const side = screen.getByRole('complementary', { name: 'What members will get' })
    expect(within(side).getByText('LCA Tournaments')).toBeTruthy()
    const frame = side.querySelector('iframe[data-shown]') as HTMLIFrameElement
    expect(frame.getAttribute('sandbox')).toBe('')
    const email = frame.getAttribute('srcdoc') ?? ''
    expect(email).toContain('Sample Winter Open')
    expect(email).toContain(LOOK_WORDS.questions)
    expect(email).toContain(LIST_FOOTER_WORDS['lca-tournaments'].reason.replace(/'/g, '&#39;'))
    expect(email).toContain('Register on')
    expect(email).not.toContain('Louisiana Chess Association</b>')
    // No link of the email can be followed in the frame: the Register button and the registration box's link among them.
    expect([...email.matchAll(/<a\s[^>]*>/g)].every(([tag]) => !/\bhref="(?!#)/.test(tag))).toBe(true)
    expect(email).not.toMatch(/<script/i)
  })

  it('draws no email from facts that do not pass the check, and says so in words in its place', async () => {
    on('GET', T_ISSUE, ok(openLetter({}, { event: { ...FACTS, endDate: '2026-01-01' } })))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    const side = screen.getByRole('complementary', { name: 'What members will get' })
    // Drawn at the page's size, outside the email's scaled box, with what to do now: no new details to take, so start again.
    const words = side.querySelector('[data-slot="no-email"]') as HTMLElement
    expect(words.textContent).toBe(`${FACTS_UNUSABLE_PREVIEW} Start a new announcement from the event.`)
    expect(words.closest('[data-view]')).toBeNull()
    expect(side.querySelector('iframe')).toBeNull()
    cleanup()
    on('GET', T_ISSUE, ok(openLetter({}, { event: { ...FACTS, endDate: '2026-01-01' }, factsChanged: true, factsChangedWords: "The event's details have changed since this letter was started." })))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    expect(document.querySelector('[data-slot="no-email"]')?.textContent).toBe(`${FACTS_UNUSABLE_PREVIEW} Take the new details.`)
  })

  it('treats an announcement whose club and event could not be read after its Start as held, with a way to read it again', { timeout: 20_000 }, async () => {
    flags.mailPageSend = true
    // The read after the Start fails: the started letter stands with no club or event.
    on('GET', T_ISSUE, ok(NONE), ok({ error: 'Something went wrong' }, 500), ok(openLetter()))
    on('POST', T_START, ok({ ...openLetter(), announcement: undefined }, 201))
    await site('/admin/newsletter?kind=tournament')
    const group = await screen.findByRole('group', { name: 'Event' })
    fireEvent.click(await within(group).findByRole('radio', { name: /Sample Winter Open/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Use this: Club tournament announcement' }))
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    // The sender alone, never "LCA's own event" for a club it does not know.
    expect(within(fromRow()).getByText('LCA Tournaments')).toBeTruthy()
    expect(within(fromRow()).queryByText(/^For /)).toBeNull()
    expect(document.querySelector('[data-slot="event-band"]')?.textContent?.trim()).toBe('Tournament announcement')
    const block = document.querySelector('[data-slot="announcement-warning"]') as HTMLElement
    expect(block.textContent).toContain("This announcement's event and club could not be read, so it cannot be sent yet.")
    await screen.findByText(sentence('8 people will get it'))
    fireEvent.click(within(screen.getByRole('region', { name: 'Pick, check and send' })).getByRole('button', { name: '3 Review and send' }))
    await settle()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(document.activeElement).toBe(block)
    fireEvent.click(within(block).getByRole('button', { name: 'Read the letter again' }))
    await waitFor(() => expect(within(fromRow()).getByText('For Example Chess Club')).toBeTruthy())
  })

  it('reads an unread announcement again without losing words typed in the pause, says the email waits for the read, and lands the focus on the Subject', { timeout: 20_000 }, async () => {
    on('GET', T_ISSUE, ok({ ...openLetter(), announcement: undefined }), ok(openLetter()))
    on('PUT', T_ISSUE, ok({ id: 'sample-letter-7', version: 3, savedAt: '2026-12-02 15:20:00', bodyHtml: null }))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    const side = screen.getByRole('complementary', { name: 'What members will get' })
    expect(side.querySelector('[data-slot="no-email"]')?.textContent).toBe(UNREAD_PREVIEW)
    // Typed, and "Read the letter again" pressed within the pause: the words stay, and are saved after it.
    fireEvent.change(subjectField(), { target: { value: 'Sample subject typed just now' } })
    const block = document.querySelector('[data-slot="announcement-warning"]') as HTMLElement
    fireEvent.click(within(block).getByRole('button', { name: 'Read the letter again' }))
    await waitFor(() => expect(within(fromRow()).getByText('For Example Chess Club')).toBeTruthy())
    expect(subjectField().value).toBe('Sample subject typed just now')
    expect(document.activeElement).toBe(subjectField())
    expect(document.querySelector('[data-slot="announcement-warning"]')).toBeNull()
    await waitFor(() => expect(asked('PUT', T_ISSUE).map((c) => c.body?.subject)).toEqual(['Sample subject typed just now']), { timeout: 5_000 })
  })

  it('asks Stop of an unread announcement by its own title, claiming nothing of its event', { timeout: 20_000 }, async () => {
    flags.mailPageSend = true
    const sending = { id: 'sample-send-1', subject: SUBJECT, totalRecipients: 8, sentCount: 2, failedCount: 0, skippedCount: 0, status: 'sending', createdAt: '2026-12-02 15:00:00', completedAt: null }
    on('GET', T_ISSUE, ok({ ...openLetter(), announcement: undefined }))
    on('GET', T_COUNT, ok({ ...count(8), summary: { ...count(8).summary, recent: [sending] } }))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    fireEvent.click(await within(screen.getByRole('region', { name: 'Pick, check and send' })).findByRole('button', { name: /Stop sending/ }))
    const question = await screen.findByRole('alertdialog', { name: 'Stop the announcement?' })
    expect(question.textContent).not.toContain("LCA's own")
    expect(question.textContent).not.toContain('newsletter')
  })

  it('on a phone, says a held letter\'s cause in the email\'s sheet and gives the focus there, the head being behind the sheet', { timeout: 20_000 }, async () => {
    windowAt(390)
    flags.mailPageSend = true
    flags.mailLater = true
    const held = { status: 'draft', schedule: null, heldReason: ANNOUNCEMENT_SEND_WORDS.eventHidden, choice: null, sameAsLastSent: false, sameAsStarted: false, sentInLast12Hours: false, lastSentAt: null }
    on('GET', T_ISSUE, ok({ ...openLetter({}, { eventFault: 'eventHidden' }), later: held }))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    // On the page the head says the cause, and the block does not say it again.
    expect(document.querySelector('[data-slot="announcement-warning"]')).toBeNull()
    fireEvent.click(within(screen.getByRole('region', { name: 'Pick, check and send' })).getByRole('button', { name: /See the email/ }))
    const sheet = await screen.findByRole('dialog', { name: 'What members will get' })
    const block = sheet.querySelector('[data-slot="announcement-warning"]') as HTMLElement
    expect(block.textContent).toBe(ANNOUNCEMENT_SEND_WORDS.eventHidden)
    const foot = sheet.querySelector('[data-slot="email-sheet-foot"]') as HTMLElement
    await waitFor(() => expect(within(foot).getByRole('button', { name: /Review and send/ })).toBeTruthy())
    fireEvent.click(within(foot).getByRole('button', { name: /Review and send/ }))
    await settle()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(document.activeElement).toBe(block)
  })

  it('moves the focus to "Choose an event first." when a held "Use this" is pressed, and draws the held ones with a dashed edge', async () => {
    on('GET', T_ISSUE, ok(NONE))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('group', { name: 'Event' })
    const use = screen.getByRole('button', { name: 'Use this: Blank letter' })
    expect(use.className).toContain('border-dashed')
    fireEvent.click(use)
    expect(document.activeElement?.textContent).toBe('Choose an event first.')
  })

  it('reads the kind\'s own count, and the chooser from the bar starts from an event with the kind\'s starters and history', async () => {
    on('GET', T_ISSUE, ok(openLetter()))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    expect(await screen.findByText(sentence('8 people will get it'))).toBeTruthy()
    const bar = screen.getByRole('region', { name: 'Pick, check and send' })
    fireEvent.click(within(bar).getByRole('button', { name: /Pick a template/ }))
    const chooser = await screen.findByRole('dialog', { name: 'Start an announcement' })
    await within(chooser).findByText('Sample Winter Open')
    expect(within(chooser).getAllByRole('button', { name: /^Use this: / }).map((b) => b.getAttribute('aria-label'))).toEqual(['Use this: Blank letter', 'Use this: Club tournament announcement'])
    expect(asked('GET', T_ISSUES)).toHaveLength(1)
    expect(asked('GET', T_TEMPLATES)).toHaveLength(1)
  })

  it('opens Help from its button alone, with the tournament kind\'s cards, one of them on "Take the new details"', async () => {
    window.localStorage.clear()
    on('GET', T_ISSUE, ok(openLetter()))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    await settle(100)
    // Help never opens by itself on this kind.
    expect(screen.queryByRole('dialog', { name: /Help, step/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Help' }))
    const titles: string[] = []
    for (let at = 1; at <= 7; at++) {
      const card = await screen.findByRole('dialog', { name: `Help, step ${at} of 7` })
      titles.push(within(card).getByRole('heading').textContent ?? '')
      if (at === 2) {
        expect(card.textContent).toContain('LCA Tournaments')
        expect(card.textContent).toContain("Replies reach LCA's mailbox.")
      }
      if (at === 1) expect(card.textContent).toContain('A wrong club means starting again.')
      if (at < 7) fireEvent.click(within(card).getByRole('button', { name: 'Next' }))
    }
    expect(titles).toEqual(['Pick a template to start from', 'From', 'Subject', 'The letter', 'Take the new details', 'What members will get', 'Send a test to me'])
  })
})

describe('changed details, and "Take the new details"', () => {
  const MOVED = { ...FACTS, startDate: '2027-01-16', endDate: '2027-01-17' }
  const MOVED_SUBJECT = announcementSubject(MOVED as Parameters<typeof announcementSubject>[0])
  const changed = { factsChanged: true, factsChangedWords: "The event's details have changed since this letter was started." }
  const block = () => document.querySelector('[data-slot="announcement-warning"]') as HTMLElement

  it('says the server\'s words in plain text above the letter, with one button', async () => {
    on('GET', T_ISSUE, ok(openLetter({}, changed)))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    expect(block().textContent).toContain("The event's details have changed since this letter was started.")
    expect(within(block()).queryAllByRole('alert').map((a) => a.textContent)).toEqual([''])
    expect(within(block()).getAllByRole('button').map((b) => b.textContent)).toEqual(['Take the new details'])
  })

  it('saves first, takes the details with the words as saved, then reads the letter again: the subject moved by the server is shown, said once', async () => {
    // The first read, the read before the take (saveFirst's, the same letter), then the read after it, with the moved subject.
    on('GET', T_ISSUE, ok(openLetter({}, changed)), ok(openLetter({}, changed)), ok(openLetter({ version: 4, subject: MOVED_SUBJECT }, { event: MOVED })))
    // The save's answer carries no subject: the page must read the letter again to see the moved one.
    on('PUT', T_ISSUE, ok({ id: 'sample-letter-7', version: 4, savedAt: '2026-12-02 15:30:00', bodyHtml: null }))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    fireEvent.click(within(block()).getByRole('button', { name: 'Take the new details' }))
    await waitFor(() => expect(subjectField().value).toBe(MOVED_SUBJECT))
    const puts = asked('PUT', T_ISSUE)
    expect(puts).toHaveLength(1)
    expect(puts[0].body).toEqual({ id: 'sample-letter-7', version: 2, monthLabel: 'December 2026', subject: SUBJECT, preheader: '', bodyHtml: BODY, takeEventFacts: true })
    // Read as the page opened, before the take (saveFirst), then again after it.
    expect(asked('GET', T_ISSUE)).toHaveLength(3)
    expect(block()).toBeNull()
    expect(await screen.findByText(RETAKEN_WORDS)).toBeTruthy()
    expect(document.activeElement).toBe(subjectField())
  })

  it('holds the letter and its saves from the press until the letter read again is on the page, and takes a second press as nothing', { timeout: 20_000 }, async () => {
    let answerRead: (value: Response) => void = () => {}
    on('GET', T_ISSUE, ok(openLetter({}, changed)))
    on('PUT', T_ISSUE, ok({ id: 'sample-letter-7', version: 4, savedAt: '2026-12-02 15:30:00', bodyHtml: null }))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    const real = globalThis.fetch as unknown as (url: string, init?: RequestInit) => Promise<Response>
    let reads = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if ((init?.method ?? 'GET') === 'GET' && url === T_ISSUE && ++reads === 2) {
        calls.push({ url, method: 'GET', body: null })
        return new Promise<Response>((resolve) => {
          answerRead = resolve
        })
      }
      return real(url, init)
    }))
    const button = within(block()).getByRole('button', { name: 'Take the new details' })
    fireEvent.click(button)
    await waitFor(() => expect(asked('PUT', T_ISSUE)).toHaveLength(1))
    await waitFor(() => expect(reads).toBe(2))
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByRole('textbox', { name: 'The letter' }).getAttribute('aria-readonly')).toBe('true')
    expect(subjectField().readOnly).toBe(true)
    // Words typed during the take, within the pause, and a second press: neither sends anything while it is at work.
    fireEvent.change(subjectField(), { target: { value: 'Sample words typed during the take' } })
    fireEvent.click(button)
    await settle(2600)
    expect(asked('PUT', T_ISSUE)).toHaveLength(1)
    expect(asked('PUT', T_ISSUE)[0].body?.takeEventFacts).toBe(true)
    // After the take's own save, the next call to the letter is the read, and no save lands between them.
    const afterTake = calls.slice(calls.findIndex((c) => c.method === 'PUT' && c.url === T_ISSUE) + 1).filter((c) => c.url === T_ISSUE)
    expect(afterTake.map((c) => c.method)).toEqual(['GET'])
    await act(async () => answerRead(new Response(JSON.stringify(openLetter({ version: 4, subject: MOVED_SUBJECT }, { event: MOVED })), { status: 200 })))
    await waitFor(() => expect(subjectField().value).toBe(MOVED_SUBJECT))
    expect(subjectField().readOnly).toBe(false)
    expect(screen.getByRole('textbox', { name: 'The letter' }).getAttribute('aria-readonly')).toBeNull()
  })

  it('says a refusal in the server\'s words, nothing changed and nothing read again', async () => {
    on('GET', T_ISSUE, ok(openLetter({}, changed)))
    on('PUT', T_ISSUE, ok({ error: NO_EVENT_ON_LETTER_WORDS }, 409))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    const readsBefore = asked('GET', T_ISSUE).length
    fireEvent.click(within(block()).getByRole('button', { name: 'Take the new details' }))
    await waitFor(() => expect(within(block()).getByRole('alert').textContent).toBe(NO_EVENT_ON_LETTER_WORDS))
    expect(subjectField().value).toBe(SUBJECT)
    // One read for saveFirst, none after the refusal.
    expect(asked('GET', T_ISSUE).length).toBe(readsBefore + 1)
  })

  it('says a take that met the letter closed for changes in its own words, the words on the page saved and the saving going on', async () => {
    on('GET', T_ISSUE, ok(openLetter({}, changed)))
    on('PUT', T_ISSUE, ok({ error: 'Closed for changes.', reason: 'closed', changedBy: 'Player Two', changedAt: '2026-12-02 15:30:00' }, 409))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    fireEvent.click(within(block()).getByRole('button', { name: 'Take the new details' }))
    await waitFor(() => expect(within(block()).getByRole('alert').textContent).toBe("The event's details were not taken: the letter is closed for changes."))
    expect(screen.queryByText(/Your latest changes are not saved/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Show their letter' })).toBeNull()
  })

  it('says a lasting cause in the send words, which end in what to do now', async () => {
    on('GET', T_ISSUE, ok(openLetter({}, { eventFault: 'eventHidden' })))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    expect(block().textContent).toBe(ANNOUNCEMENT_SEND_WORDS.eventHidden)
    expect(within(block()).queryByRole('button')).toBeNull()
  })

  it('opens no Send question while the details have changed or a cause holds it: the focus goes to the block that says why', { timeout: 20_000 }, async () => {
    flags.mailPageSend = true
    for (const about of [changed, { eventFault: 'eventAwaitingApproval' }]) {
      calls = []
      on('GET', T_ISSUE, ok(openLetter({}, about)))
      await site('/admin/newsletter?kind=tournament')
      await screen.findByRole('toolbar', { name: 'Writing tools' })
      await screen.findByText(sentence('8 people will get it'))
      const bar = screen.getByRole('region', { name: 'Pick, check and send' })
      fireEvent.click(within(bar).getByRole('button', { name: '3 Review and send' }))
      await settle()
      expect(screen.queryByRole('dialog', { name: /Send this tournament announcement/ })).toBeNull()
      expect(document.activeElement).toBe(block())
      expect(asked('PUT', T_ISSUE)).toHaveLength(0)
      cleanup()
    }
  })
})

describe('the Send question for an announcement', () => {
  it('names the announcement: its sender, its event, the dates and the club, and that it cannot be taken back', async () => {
    flags.mailPageSend = true
    on('GET', T_ISSUE, ok(openLetter()))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    await screen.findByText(sentence('8 people will get it'))
    const bar = screen.getByRole('region', { name: 'Pick, check and send' })
    fireEvent.click(within(bar).getByRole('button', { name: '3 Review and send' }))
    const question = await screen.findByRole('alertdialog', { name: 'Send this tournament announcement to 8 people?' })
    const words = question.textContent ?? ''
    for (const piece of ['LCA Tournaments', 'the LCA tournament email list', 'Sample Winter Open', 'Sat, Jan 9 to Sun, Jan 10, 2027', 'for Example Chess Club', 'A sent announcement cannot be taken back.']) {
      expect(words, piece).toContain(piece)
    }
    expect(words).not.toContain('newsletter')
  })

  it('reads the announcement again before the question, and opens none when its details changed meanwhile', { timeout: 20_000 }, async () => {
    flags.mailPageSend = true
    // As the page opens nothing holds it; the read the Send makes finds the details changed.
    on('GET', T_ISSUE, ok(openLetter()), ok(openLetter()), ok(openLetter({}, { factsChanged: true, factsChangedWords: "The event's details have changed since this letter was started." })))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    await screen.findByText(sentence('8 people will get it'))
    fireEvent.click(within(screen.getByRole('region', { name: 'Pick, check and send' })).getByRole('button', { name: '3 Review and send' }))
    await waitFor(() => expect(document.querySelector('[data-slot="announcement-warning"]')).not.toBeNull())
    await settle()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(document.activeElement).toBe(document.querySelector('[data-slot="announcement-warning"]'))
  })

  it('asks the count for a widened choice with the kind, so the number is the tournament list\'s', { timeout: 20_000 }, async () => {
    flags.mailPageSend = true
    on('GET', T_ISSUE, ok(openLetter()))
    on('POST', `/api/admin/mail/newsletter/issue/send${T}`, ok({ willGet: 11 }))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    await screen.findByText(sentence('8 people will get it'))
    fireEvent.click(screen.getAllByRole('button', { name: 'Add people' })[0])
    const who = await screen.findByRole('dialog', { name: /Who gets it/ })
    fireEvent.click(within(who).getByRole('checkbox', { name: /Also send to past members/ }))
    await waitFor(() => expect(asked('POST', `/api/admin/mail/newsletter/issue/send${T}`)).toHaveLength(1))
    expect(asked('POST', `/api/admin/mail/newsletter/issue/send${T}`)[0].body).toMatchObject({ issueId: 'sample-letter-7', countOnly: true, alsoEnded: true })
    expect(asked('POST', '/api/admin/mail/newsletter/issue/send')).toHaveLength(0)
    expect(who.textContent).toContain('The LCA tournament email list')
  })

  it('stops a sending announcement with the kind, naming its event, dates and club', { timeout: 20_000 }, async () => {
    flags.mailPageSend = true
    const sending = { id: 'sample-send-1', subject: SUBJECT, totalRecipients: 8, sentCount: 2, failedCount: 0, skippedCount: 0, status: 'sending', createdAt: '2026-12-02 15:00:00', completedAt: null }
    on('GET', T_ISSUE, ok(openLetter()))
    on('GET', T_COUNT, ok({ ...count(8), summary: { ...count(8).summary, recent: [sending] } }))
    on('POST', `/api/admin/mail/newsletter/stop${T}`, ok({ stopped: 6 }))
    await site('/admin/newsletter?kind=tournament')
    await screen.findByRole('toolbar', { name: 'Writing tools' })
    const bar = screen.getByRole('region', { name: 'Pick, check and send' })
    fireEvent.click(await within(bar).findByRole('button', { name: /Stop sending/ }))
    const question = await screen.findByRole('alertdialog', { name: 'Stop the announcement?' })
    for (const piece of ['LCA Tournaments', 'Sample Winter Open', 'Sat, Jan 9 to Sun, Jan 10, 2027', 'for Example Chess Club']) expect(question.textContent, piece).toContain(piece)
    fireEvent.click(within(question).getByRole('button', { name: 'Stop sending' }))
    await waitFor(() => expect(asked('POST', `/api/admin/mail/newsletter/stop${T}`)).toHaveLength(1))
    expect(asked('POST', '/api/admin/mail/newsletter/stop')).toHaveLength(0)
  })
})
