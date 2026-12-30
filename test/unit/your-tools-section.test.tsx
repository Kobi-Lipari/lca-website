// @vitest-environment jsdom
//
// Your tools on My LCA (part A of the one mail page), drawn:
//
// - with mailOnePage on, the section at the top of the dashboard, before
//   Profile, in the tools card's place, each row's name a link; the region
//   card keeps its club list and loses its own way in
// - the Email row's count from the clubs' requests, shown only when the
//   call answers with some, and nothing at all, no count and no error, on a
//   404, any other refusal or a failed connection; asked only for an LCA
//   sender
// - the Help card, closed until Help opens it, closed again by "Got it"; and
//   still opened and closed where storage throws
// - a member who holds no tool, no section
// - with mailOnePage off, the dashboard as today: no section, the tools card
//   and the region card's Open My region
//
// No call leaves the test: fetch is answered here. Every name, club and
// event is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { resolveRole } from '@/areas/admin/roles'

// The section's place is drawn on the long page, with dashboardTabs off; with it on, Your tools is on the Overview
// tab (test/unit/dashboard-tabs-page.test.tsx).
const flags = vi.hoisted(() => ({ dashboardRail: false, mailOnePage: true, clubKeepers: true, dashboardTabs: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (typeof key === 'string' && key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)),
    }),
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-your-tools' } } }) } },
}))

const { DashboardPage } = await import('@/pages/DashboardPage')
const { YourTools, TOOLS_HELP_KEY } = await import('@/components/dashboard/YourTools')

const PERSON = {
  id: 'm-your-tools', email: 'player.two@example.org', full_name: 'Player Two', uscf_id: null, uscf_rating: null,
  uscf_rating_updated_at: null, membership_status: 'active', membership_expiry: '2027-06-30', membership_type: null,
  guardian_id: null, uscf_expiration: null, club_id: 'sample-club', created_at: '2025-01-04 18:00:00',
}
const SEAT = { id: 'seat-sample', slug: 'sample-region', role: 'Regional representative', category: 'regional_rep', started_at: '2026-01-01', regions: ['Sample Region'] }
const MANAGED = [{ id: 'sample-chess-club', name: 'Sample Chess Club', region: 'Sample Region' }]
const DIRECTED = [{ id: 'ev-winter', name: 'Sample Winter Open', date: '2026-12-12', status: 'upcoming' }]

/** A request as the server lists it for LCA's senders. */
function request(id: string, status: 'asked' | 'being_written' = 'asked') {
  return {
    id, version: 1, eventKind: 'tournament', eventId: `ev-${id}`, eventName: 'Sample Winter Open', startDate: '2026-12-12', endDate: null,
    clubName: 'Sample Chess Club', askedBy: 'Player Two', askedAt: '2026-12-01 15:00:00', subject: 'Sample Winter Open', status,
  }
}

type RequestsAnswer = 'two' | 'none' | 'being-written' | 'mixed' | 404 | 403 | 'offline'
let requestsAnswer: RequestsAnswer = 'two'
/** The asker's own events, as GET ?mine=1 answers them. */
let mineEvents: unknown[] = []
/** When set, the requests call waits for it before it answers. */
let holdRequests: Promise<void> | null = null
let calls: string[] = []

beforeEach(() => {
  flags.mailOnePage = true
  flags.clubKeepers = true
  requestsAnswer = 'two'
  mineEvents = []
  holdRequests = null
  calls = []
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const path = url.split('?')[0]
    // The asker's read of their own events is its own question, kept apart from the senders' list.
    if (url.endsWith('?mine=1')) {
      calls.push(url)
      return new Response(JSON.stringify({ mode: 'mine', events: mineEvents }), { status: 200 })
    }
    calls.push(path)
    if (path === '/api/admin/mail/announce-requests') {
      if (holdRequests) await holdRequests
      if (requestsAnswer === 'offline') throw new TypeError('Failed to fetch')
      if (requestsAnswer === 404) return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
      if (requestsAnswer === 403) return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 })
      const requests = requestsAnswer === 'two' ? [request('rq-1'), request('rq-2')]
        : requestsAnswer === 'being-written' ? [request('rq-3', 'being_written')]
          : requestsAnswer === 'mixed' ? [request('rq-4'), request('rq-5', 'being_written')]
            : []
      return new Response(JSON.stringify({ mode: 'open', requests }), { status: 200 })
    }
    const body = path === '/api/me' ? { member: { ...PERSON, role: 'member' }, registrations: [], directedTournaments: [], children: [] }
      : path === '/api/support' ? { tickets: [] }
        : path === '/api/me/children' ? { children: [] }
          : path === '/api/me/media-manager' ? { mediaManager: false, secondFactor: false }
            : null
    return body ? new Response(JSON.stringify(body), { status: 200 }) : new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

interface Holds {
  account: string
  seats?: typeof SEAT[]
  managed?: typeof MANAGED
  directed?: typeof DIRECTED
  board?: boolean
}

function authFor({ account, seats = [], managed = [], directed = [], board = false }: Holds): AuthContextValue {
  return {
    user: { id: PERSON.id, email: PERSON.email }, member: { ...PERSON, role: account }, session: null, role: resolveRole(account),
    loading: false, memberLoading: false, seats, managedClubs: managed, isBoardMember: board, assuranceLevel: 'aal1',
    mfaRequired: false, directedTournaments: directed, directedTournamentIds: directed.map((t) => t.id), signOut: async () => {},
  } as unknown as AuthContextValue
}

const ADMIN: Holds = { account: 'lca_admin', board: true }
const PRESIDENT: Holds = { account: 'member', board: true, seats: [{ ...SEAT, slug: 'president', category: 'officer', role: 'President', regions: [] }] }
const CLUB_REP: Holds = { account: 'club_rep', directed: DIRECTED }
const REGIONAL: Holds = { account: 'member', board: true, seats: [SEAT], managed: MANAGED }

function drawSection(holds: Holds) {
  return render(
    <AuthContext.Provider value={authFor(holds)}>
      <MemoryRouter><YourTools /></MemoryRouter>
    </AuthContext.Provider>,
  )
}

async function drawDashboard(holds: Holds) {
  render(
    <AuthContext.Provider value={authFor(holds)}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes><Route path="/dashboard" element={<DashboardPage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByRole('heading', { level: 2, name: 'Profile' }, { timeout: 5000 })
}

const section = () => screen.getByRole('region', { name: 'Your tools' })
const rowNames = () => [...section().querySelectorAll('[data-tool]')].map((li) => li.getAttribute('data-tool'))
const askedForRequests = () => calls.filter((c) => c === '/api/admin/mail/announce-requests').length

// A day is written without its year only in that year in Louisiana, so the clock is held in December 2026, the month
// of the fixture's event.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-07T18:00:00Z'))
})
afterEach(() => { vi.useRealTimers() })

describe('Your tools, with mailOnePage on', () => {
  it('draws one row per tool, each name a link with its line, for an LCA admin', async () => {
    localStorage.setItem(TOOLS_HELP_KEY, 'seen')
    drawSection(ADMIN)
    expect(rowNames()).toEqual(['admin', 'email', 'mail-archive', 'sponsors', 'site-photos', 'board-inbox', 'money'])
    const links = within(section()).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])
    expect(links.slice(0, 6)).toEqual([['Admin panel', '/admin'], ['Email', '/admin/mail'], ['Mail archive', '/admin/mail-archive'], ['Sponsors', '/admin/sponsors'], ['Site photos', '/admin/site-photos'], ['Board inbox', '/board/inbox']])
    expect(within(section()).getByText('Members, events, clubs and the site’s settings.')).toBeTruthy()
    expect(within(section()).getByText('Write the newsletter, a letter to chosen people, or a tournament advertisement.')).toBeTruthy()
    // Each name is a 44 pixel target.
    for (const a of within(section()).getAllByRole('link')) expect(a.className).toMatch(/\bmin-h-11\b.*\bmin-w-11\b|\bmin-w-11\b.*\bmin-h-11\b/)
    await waitFor(() => expect(askedForRequests()).toBe(1))
  })

  it('shows the Email row\'s count in words, linked to the requests, when the clubs\' requests answer with some', async () => {
    localStorage.setItem(TOOLS_HELP_KEY, 'seen')
    drawSection(ADMIN)
    const count = await within(section()).findByRole('link', { name: '2 requests from clubs waiting' })
    expect(count.getAttribute('href')).toBe('/admin/mail?tab=requests')
    expect(count.closest('[data-tool]')?.getAttribute('data-tool')).toBe('email')
  })

  it('counts only the requests still asked, not one a sender is already writing', async () => {
    requestsAnswer = 'mixed'
    localStorage.setItem(TOOLS_HELP_KEY, 'seen')
    drawSection(ADMIN)
    expect(await within(section()).findByRole('link', { name: '1 request from a club waiting' })).toBeTruthy()
    expect(within(section()).queryByText(/2 requests/)).toBeNull()
  })

  it('never shows an earlier count while a new answer is on the way', async () => {
    localStorage.setItem(TOOLS_HELP_KEY, 'seen')
    const auth = (holds: Holds) => (
      <AuthContext.Provider value={authFor(holds)}>
        <MemoryRouter><YourTools /></MemoryRouter>
      </AuthContext.Provider>
    )
    const { rerender } = render(auth(ADMIN))
    await within(section()).findByRole('link', { name: '2 requests from clubs waiting' })
    // The person stops being a sender for a moment, then is one again; the new answer is held back.
    rerender(auth({ account: 'club_rep' }))
    let release = () => {}
    holdRequests = new Promise<void>((resolve) => {
      release = resolve
    })
    requestsAnswer = 'none'
    rerender(auth(ADMIN))
    await waitFor(() => expect(askedForRequests()).toBe(2))
    expect(within(section()).queryByText(/waiting/)).toBeNull()
    release()
    await new Promise((r) => setTimeout(r, 0))
    expect(within(section()).queryByText(/waiting/)).toBeNull()
  })

  it.each([['none waiting', 'none'], ['one request being written and none asked', 'being-written'], ['a 404 while the switches are off', 404], ['a refusal', 403], ['a failed connection', 'offline']] as const)(
    'shows no count and says nothing on %s',
    async (_name, answer) => {
      requestsAnswer = answer
      localStorage.setItem(TOOLS_HELP_KEY, 'seen')
      drawSection(ADMIN)
      await waitFor(() => expect(askedForRequests()).toBe(1))
      // Let the answer land before looking.
      await new Promise((r) => setTimeout(r, 0))
      expect(within(section()).queryByText(/waiting/)).toBeNull()
      expect(within(section()).queryByRole('alert')).toBeNull()
      expect(section().textContent).not.toMatch(/Not found|Forbidden|Failed|error/i)
      expect(rowNames()).toEqual(['admin', 'email', 'mail-archive', 'sponsors', 'site-photos', 'board-inbox', 'money'])
    },
  )

  it('asks for the President seat\'s holder, and never for someone who sends no mail', async () => {
    localStorage.setItem(TOOLS_HELP_KEY, 'seen')
    drawSection(PRESIDENT)
    expect(rowNames()).toEqual(['email', 'meeting', 'documents', 'mail-archive', 'sponsors', 'site-photos', 'board-inbox', 'money'])
    await within(section()).findByRole('link', { name: '2 requests from clubs waiting' })
    cleanup()
    calls = []
    drawSection(CLUB_REP)
    expect(rowNames()).toEqual(['workspace', 'club-page', 'event-ev-winter'])
    expect(within(section()).getByRole('link', { name: 'Manage Sample Winter Open' }).getAttribute('href')).toBe('/admin/tournaments/ev-winter')
    expect(within(section()).getByText('Sat, Dec 12. Entries, sections and the event’s details.')).toBeTruthy()
    await new Promise((r) => setTimeout(r, 0))
    expect(askedForRequests()).toBe(0)
  })

  it('a club rep is asked about once for their events, and gets a row for each, opening the asker\'s view', async () => {
    localStorage.setItem(TOOLS_HELP_KEY, 'seen')
    mineEvents = [{ eventId: 'ev-winter', eventName: 'Sample Winter Open', startDate: '2026-12-12', state: 'asked', askedAt: '2026-12-07 18:00:00', sentCount: null, sentAt: null, canAsk: false }]
    drawSection(CLUB_REP)
    const link = await within(section()).findByRole('link', { name: 'Ask LCA to announce Sample Winter Open' })
    expect(link.getAttribute('href')).toBe('/admin/tournaments/ev-winter/announce')
    expect(rowNames()).toEqual(['workspace', 'club-page', 'event-ev-winter', 'ask-ev-winter'])
    expect(calls.filter((c) => c.endsWith('?mine=1'))).toHaveLength(1)
  })

  it('draws nothing for a member who holds no tool, and asks nothing', async () => {
    const { container } = drawSection({ account: 'member' })
    expect(container.innerHTML).toBe('')
    await new Promise((r) => setTimeout(r, 0))
    expect(askedForRequests()).toBe(0)
  })
})

describe('the Help card', () => {
  it('is closed on a first visit, opens with Help naming each row, and "Got it" closes it', () => {
    drawSection(REGIONAL)
    expect(section().querySelector('[data-slot="your-tools-help"]')).toBeNull()
    fireEvent.click(within(section()).getByRole('button', { name: 'Help' }))
    const help = section().querySelector('[data-slot="your-tools-help"]') as HTMLElement
    expect(help).toBeTruthy()
    expect(within(help).getByText('Board inbox')).toBeTruthy()
    expect(within(help).getByText('My region’s clubs')).toBeTruthy()
    const gotIt = within(help).getByRole('button', { name: 'Got it' })
    expect(gotIt.className).toMatch(/\bmin-h-11\b/)
    expect(gotIt.className).toMatch(/\bmin-w-11\b/)
    fireEvent.click(gotIt)
    expect(section().querySelector('[data-slot="your-tools-help"]')).toBeNull()
    expect(localStorage.getItem(TOOLS_HELP_KEY)).toBe('seen')
    cleanup()
    drawSection(REGIONAL)
    expect(section().querySelector('[data-slot="your-tools-help"]')).toBeNull()
    // Help brings it back by hand.
    fireEvent.click(within(section()).getByRole('button', { name: 'Help' }))
    expect(section().querySelector('[data-slot="your-tools-help"]')).toBeTruthy()
  })

  it('keeps the Help button there throughout, saying whether the card is open', () => {
    drawSection(REGIONAL)
    const help = within(section()).getByRole('button', { name: 'Help' })
    expect(help.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(help)
    expect(help.getAttribute('aria-expanded')).toBe('true')
    expect(help.getAttribute('aria-controls')).toBe(section().querySelector('[data-slot="your-tools-help"]')!.id)
    expect(help.className).toMatch(/\bmin-h-11\b/)
    expect(help.className).toMatch(/\bmin-w-11\b/)
    fireEvent.click(within(section()).getByRole('button', { name: 'Got it' }))
    expect(within(section()).getByRole('button', { name: 'Help' })).toBe(help)
    expect(help.getAttribute('aria-expanded')).toBe('false')
    expect(help.getAttribute('aria-controls')).toBeNull()
  })

  it('moves focus to the Help button after "Got it", and to the card\'s heading when Help opens it', () => {
    drawSection(REGIONAL)
    // The first draw moves no focus by itself.
    expect(document.activeElement).toBe(document.body)
    fireEvent.click(within(section()).getByRole('button', { name: 'Help' }))
    const gotIt = within(section()).getByRole('button', { name: 'Got it' })
    gotIt.focus()
    fireEvent.click(gotIt)
    const help = within(section()).getByRole('button', { name: 'Help' })
    expect(document.activeElement).toBe(help)
    fireEvent.click(help)
    const heading = within(section()).getByRole('heading', { level: 3, name: 'Every tool you hold is in this list.' })
    expect(heading.getAttribute('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(heading)
    expect(help.getAttribute('aria-expanded')).toBe('true')
    // Help again closes the card, and focus stays on the button.
    help.focus()
    fireEvent.click(help)
    expect(section().querySelector('[data-slot="your-tools-help"]')).toBeNull()
    expect(document.activeElement).toBe(help)
  })

  it('still draws, opens and closes, when storage throws on every read and write', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage is blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage is blocked')
    })
    drawSection(REGIONAL)
    expect(rowNames()).toEqual(['board-inbox', 'my-region'])
    fireEvent.click(within(section()).getByRole('button', { name: 'Help' }))
    const help = section().querySelector('[data-slot="your-tools-help"]') as HTMLElement
    expect(help).toBeTruthy()
    fireEvent.click(within(help).getByRole('button', { name: 'Got it' }))
    expect(section().querySelector('[data-slot="your-tools-help"]')).toBeNull()
  })
})

describe('the dashboard', () => {
  it('with mailOnePage on, draws Your tools before Profile in the tools card\'s place, and keeps the region card\'s clubs without its way in', async () => {
    localStorage.setItem(TOOLS_HELP_KEY, 'seen')
    await drawDashboard({ ...REGIONAL, account: 'tournament_director', directed: DIRECTED })
    const tools = section()
    const profile = screen.getByRole('heading', { level: 2, name: 'Profile' })
    expect(tools.compareDocumentPosition(profile) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(rowNames()).toEqual(['workspace', 'board-inbox', 'my-region', 'event-ev-winter'])
    expect(within(tools).getByRole('link', { name: 'My region’s clubs' }).getAttribute('href')).toBe('/workspace/region')
    // Today's tools card is gone.
    expect(screen.getAllByRole('heading', { name: /tools$/, level: 2 }).map((h) => h.textContent?.trim())).toEqual(['Your tools'])
    expect(screen.queryByRole('link', { name: 'Open workspace' })).toBeNull()
    // The region card keeps its list, and its own way in moves into Your tools.
    expect(screen.getByRole('heading', { level: 2, name: 'Clubs in your region' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Open My region' })).toBeNull()
    expect(screen.getByRole('link', { name: /Sample Chess Club/ }).getAttribute('href')).toBe('/admin/clubs/sample-chess-club')
  })

  it('with mailOnePage on, points a guest\'s region row at the club list on the page', async () => {
    localStorage.setItem(TOOLS_HELP_KEY, 'seen')
    await drawDashboard({ ...REGIONAL, account: 'guest' })
    const row = within(section()).getByRole('link', { name: 'My region’s clubs' })
    expect(row.getAttribute('href')).toBe('#region-clubs')
    expect(document.getElementById('region-clubs')?.textContent).toContain('Clubs in your region')
  })

  it('with mailOnePage on, draws no section for a member who holds no tool', async () => {
    await drawDashboard({ account: 'member' })
    expect(screen.queryByRole('region', { name: 'Your tools' })).toBeNull()
    expect(screen.queryByText('Your tools')).toBeNull()
  })

  it('with mailOnePage off, is the page as today: no section, the tools card and Open My region', async () => {
    flags.mailOnePage = false
    await drawDashboard({ ...REGIONAL, account: 'tournament_director', directed: DIRECTED })
    expect(screen.queryByRole('region', { name: 'Your tools' })).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: /director tools$/i })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open workspace' }).getAttribute('href')).toBe('/workspace')
    expect(screen.getByRole('link', { name: 'Manage Sample Winter Open' }).getAttribute('href')).toBe('/admin/tournaments/ev-winter')
    expect(screen.getByRole('link', { name: 'Open My region' }).getAttribute('href')).toBe('/workspace/region')
    expect(askedForRequests()).toBe(0)
  })
})
