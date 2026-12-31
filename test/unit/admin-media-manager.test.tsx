// @vitest-environment jsdom
//
// The media manager on the site (WS16 step 6), with src/App.tsx drawn whole,
// as test/unit/email-choice-app-routes.test.tsx draws it: today's header with
// its account menu, the routes and the footer, at the address a person types
// or follows, with the signed-in person given to the site's auth context and
// every call answered by a stand-in for fetch that keeps a list of what was
// asked. mailLists is flipped inside this file through a getter on the mocked
// FEATURES, so both sides are drawn from the same code.
//
// - With mailLists on, the holder of the Media manager seat whose role Admin
//   does not let in is let into Admin, which holds Group email alone, and in
//   it the newsletter's tab alone: no Specific people, no Groups of members,
//   no way to add people or type addresses, no Send history column, no Amazon
//   SES box, the subtitle "Send the LCA newsletter.", Help and Who gets it as
//   WS16 step 5 drew them, and the newsletter's recent sends and its stop
//   under its tab; and no call but the newsletter's own and the one question
//   of who they are.
// - Any other Admin address they type goes to Group email, with nothing of
//   another section asked for on the way.
// - Without a second factor, one line linked to where it is set up, in place
//   of the send buttons, and no newsletter call.
// - While the question is on the way the route shows its loading line, with
//   no Admin drawn and nobody sent away; an answer of no then sends the person
//   where today's rule sends them.
// - The account menu's Group email link, for them alone.
// - The question is asked once a session, shared by the route and the menu,
//   and never for a person Admin lets in by role or for a member who holds no
//   seat while they browse.
// - With mailLists off, the route turns the same member away as today, the
//   menu has no new link, and no question is asked.
// - Admin's page is today's, drawn beside test/unit/fixtures/admin-page-today.tsx
//   (src/pages/AdminPage.tsx at 5e7a23c) at each address: for everyone Admin
//   lets in by role, a holder of the seat among them, with mailLists off and
//   on, and for a member's role who holds the seat, off and on, while the
//   route hands down no answer of yes; memberImport is held off here, since
//   the copy is from before Add past members.
// - Since checkpoint M's review, a question that failed is asked again the
//   next time a page needs the answer, with the loading line shown meanwhile
//   and nobody sent away, and never in a loop; nobody is asked before their
//   own record has arrived; and an officer who types Group email's address
//   keeps it while the answer is on the way, and goes to Admin once it says
//   no, with no wait for an officer who holds no seat.
// - Before the switch-on (F5), the header's badge reads "View only, except
//   the newsletter" for an officer who holds the seat, with mailLists on and
//   the answer yes, and "View only" for everyone else, as today, byte for
//   byte with mailLists off.
// Every name, address, subject and seat title here is made up but the seat's
// own, "Media manager", whose link name the code keys on.
import './holdAdminFrameOff'
import './holdLookOff'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ComponentType } from 'react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MemberRole } from '@/areas/admin/roles'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiNewsletter } from '@/lib/api'
import { asMembersPage, type MemberRow } from './helpers/membersPage'

const flags = vi.hoisted(() => ({ mailLists: false }))
/** The two second-factor constants: null reads the real one (both ship unset); a case that holds the line sets one. */
const asked = vi.hoisted(() => ({ president: null as boolean | null, mediaManager: null as boolean | null }))
vi.mock('@domain/mail/senders', async (importOriginal) => {
  const real = await importOriginal<typeof import('@domain/mail/senders')>()
  return {
    ...real,
    get PRESIDENT_NEEDS_SECOND_FACTOR() {
      return asked.president ?? real.PRESIDENT_NEEDS_SECOND_FACTOR
    },
    get MEDIA_MANAGER_NEEDS_SECOND_FACTOR() {
      return asked.mediaManager ?? real.MEDIA_MANAGER_NEEDS_SECOND_FACTOR
    },
  }
})
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      // mailOnePage and mailRequestsTab ship on; this file holds the pages and header as they are with them off.
      mailOnePage: false,
      mailRequestsTab: false,
      // Held off here since the switch-on of the new admin home: these cases draw Admin's page beside the copy of it as it stood at
      // 5e7a23c, which is the sidebar page, and the media manager's one-section Admin, which keeps that frame. The new frame's own
      // pages, rows and reach are in test/unit/admin-home-page.test.tsx and the browser specs on the a11y builds.
      adminHome: false,
      // Held off here since the switch-on of the mail archive: these cases are Admin's pages and tools without its row and link.
      // The archive's own reach is in test/unit/mail-archive-config.test.ts and the Your tools tests.
      mailArchive: false,
      // Held off here as the archive is: these cases are Admin's pages and tools without the Sponsors row. Who is shown it is in
      // test/unit/sponsor-managers-ui.test.tsx, and who may use it in test/integration/contracts/sponsor-managers.test.ts.
      sponsors: false,
      // On since decision 117; held off here, so the header and the footer are today's chrome.
      newNav: false,
      // Held off here: the copy is Admin's club page from before the new club pages, which newClubs now turns on.
      newClubs: false,
      get mailLists() {
        return flags.mailLists
      },
      // Held off here: test/unit/fixtures/admin-page-today.tsx is Admin's page from before Add past members, whose button
      // beside Export the switch draws.
      memberImport: false,
      // Held off here as well: the copy is from before "Names to check", whose button beside Export nameParts draws for an
      // LCA admin. The panel itself is in test/unit/name-check-panel.test.tsx.
      nameParts: false,
      // Held off here too, since the switch-on of the mail tools: these cases are the seat's reach without them, Group email
      // alone and the shorter badge, and the copy of Admin as stored is from before them. With them on, the seat's reach is in
      // test/unit/admin-mail-tools.test.tsx.
      mailTools: false,
      // Held off here as well, since the switch-on of Site settings: the copy of Admin as stored is from before its line to
      // Admin's Site settings page, which the switch draws, and its calls are from before the page read the settings.
      siteSettings: false,
    },
  }
})
/** The token the sign-in service would hand the site, read by the site's calls; each case sets its own. */
const session = vi.hoisted(() => ({ token: '' }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: session.token } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getAnnouncements: async () => ({ announcements: [] }),
}))
// The real editor needs a browser's layout; a text box stands in for it.
vi.mock('@/areas/governance/components/RichTextEditor', async () => {
  const { createElement } = await import('react')
  return {
    RichTextEditor: ({ content, onChange }: { content: string; onChange: (html: string) => void }) =>
      createElement('textarea', { 'aria-label': 'Message', value: content, onChange: (e: { target: { value: string } }) => onChange(e.target.value) }),
  }
})
// Where today's rule sends a member or a club rep, drawn as plain words, so a case reads where the person landed.
vi.mock('@/pages/DashboardPage', () => ({ DashboardPage: () => 'Dashboard stand-in' }))
vi.mock('@/pages/WorkspacePage', () => ({ WorkspacePage: () => 'Workspace stand-in' }))

const { default: App } = await import('@/App')
const { AuthContext } = await import('@/contexts/auth-context')
const { AdminPage } = await import('@/pages/AdminPage')
const { AdminPageToday } = await import('./fixtures/admin-page-today')
const { MediaManagerAnswerContext } = await import('@/areas/admin/mediaManagerAnswer')

const MEDIA_MANAGER = 'media-manager'
const SECOND_FACTOR_LINE = 'Set up two-factor sign-in to send group email.'
const NEWSLETTER_URL = '/api/admin/mail/newsletter'
const ASK_URL = '/api/me/media-manager'

type Send = ApiNewsletter['summary']['recent'][number]
const SENT: Send = { id: 'campaign-newsletter-1', subject: 'Sample newsletter one', totalRecipients: 9, sentCount: 9, failedCount: 0, skippedCount: 0, status: 'completed', createdAt: '2026-11-03 15:00:00', completedAt: '2026-11-03 15:05:00' }
const SENDING: Send = { ...SENT, id: 'campaign-newsletter-2', subject: 'Sample newsletter two', sentCount: 3, status: 'sending', completedAt: null }

/** The newsletter's answer, with a made-up From line. */
function newsletter(recent: Send[] = [SENT]): ApiNewsletter {
  return {
    list: { id: 'lca-newsletter', name: 'LCA newsletter' },
    from: 'Sample Sender <newsletter@example.org>',
    summary: { addresses: 12, turnedOff: 1, stoppedAll: 1, doNotSend: 1, willGet: 9, recent, waits: null },
  }
}

/** What a stand-in answers: a body now, or one held until the case lets it go. */
interface Answer { status: number; body: unknown }
let calls: Array<{ url: string; method: string }> = []
let answers: Record<string, Answer | Promise<Answer>> = {}
/** How many more times a call fails as a request that got no answer, by method and address, before it is answered. */
let failures: Record<string, number> = {}
const on = (method: string, url: string, answer: Answer | Promise<Answer>) => {
  answers[`${method} ${url}`] = answer
}
const urls = () => calls.map((c) => c.url.split('?')[0])
const asks = () => calls.filter((c) => c.url === ASK_URL)

/** An answer held back, as a slow network holds one, and the way to let it go. */
function held(answer: Answer): { answer: Promise<Answer>; release: () => Promise<void> } {
  let release!: () => void
  const answerLater = new Promise<Answer>((resolve) => {
    release = () => resolve(answer)
  })
  return { answer: answerLater, release: async () => act(async () => release()) }
}

let seq = 0
/** A bearer token in the sign-in service's shape for a person in a session of their own, with the assurance level given. */
function token(sub: string, sessionId: string, aal: 'aal1' | 'aal2'): string {
  const part = (value: unknown) => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub, session_id: sessionId, aal, role: 'authenticated' })}.sample-signature`
}

/** A signed-in person, each case's own, so no case reads another's answer: their role, their seats and their session. */
function person(opts: { role?: MemberRole; seats?: string[]; aal?: 'aal1' | 'aal2' } = {}): AuthContextValue {
  const id = `member-sample-${++seq}`
  const role = opts.role ?? 'member'
  const access = token(id, `session-sample-${seq}`, opts.aal ?? 'aal2')
  session.token = access
  const seats = (opts.seats ?? []).map((slug, i) => ({ id: `seat-sample-${seq}-${i}`, slug, role: slug === MEDIA_MANAGER ? 'Media manager' : 'Sample seat', category: 'officer' as const, started_at: '2026-11-02 15:00:00' }))
  return {
    user: { id, email: `${id}@example.org`, user_metadata: { role } },
    session: { access_token: access },
    member: { id, email: `${id}@example.org`, full_name: 'Player One', role, club_id: null, membership_status: 'active' },
    role, seats, managedClubs: [], isBoardMember: seats.length > 0 || role === 'lca_admin' || role === 'lca_observer' || role === 'lca_officer',
    assuranceLevel: opts.aal ?? 'aal2', mfaRequired: false, refreshAssurance: async () => {}, directedTournaments: [], directedTournamentIds: [],
    loading: false, memberLoading: false, signOut: async () => {}, impersonating: null, exitImpersonation: async () => {},
  } as unknown as AuthContextValue
}

/** Where the person is, written into the page by a probe beside the site, so a case reads every move the router made. */
function Where() {
  const location = useLocation()
  return <output data-testid="where">{location.pathname}</output>
}
const where = () => screen.getByTestId('where').textContent

/** Lets the calls settle and React draw what they bring. */
const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 30)))

/** The whole site at an address for a person, and the site's own main, outside the one Admin draws within it. */
async function site(path: string, who: AuthContextValue): Promise<HTMLElement> {
  let view: ReturnType<typeof render> | undefined
  await act(async () => {
    view = render(
      <AuthContext.Provider value={who}>
        <MemoryRouter initialEntries={[path]}>
          <App />
          <Where />
        </MemoryRouter>
      </AuthContext.Provider>,
    )
  })
  await settle()
  const main = view!.container.querySelector('main')
  expect(main).not.toBeNull()
  return main!
}

/** Admin's Group email for the media manager, once its code has come. */
const groupEmail = () => screen.findByRole('heading', { level: 2, name: 'Group email' }, { timeout: 10_000 })

/** The account menu's links, opened as a person opens it. */
function accountMenu(): string[] {
  fireEvent.click(screen.getByRole('button', { name: 'More' }))
  return screen.getAllByRole('menuitem').map((link) => link.textContent ?? '')
}

beforeEach(() => {
  flags.mailLists = false
  asked.president = null
  asked.mediaManager = null
  calls = []
  answers = {}
  failures = {}
  window.localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    calls.push({ url, method })
    if ((failures[`${method} ${url}`] ?? 0) > 0) {
      failures[`${method} ${url}`]--
      throw new TypeError('Failed to fetch')
    }
    // The Members tab reads a page of the list a case sets (the paging plan's third part); today's copy reads it whole.
    const paged = method === 'GET' && url.startsWith('/api/admin/members?')
    const answer = await (answers[`${method} ${paged ? '/api/admin/members' : url}`] ?? { status: 404, body: { error: 'Not found' } })
    const body = paged && answer.status === 200 ? asMembersPage((answer.body as { members: MemberRow[] }).members, url) : answer.body
    return new Response(JSON.stringify(body), { status: answer.status })
  }))
  on('GET', NEWSLETTER_URL, { status: 200, body: newsletter() })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the media manager, with mailLists on', () => {
  it('opens Admin with Group email alone, and in it the newsletter\'s tab alone, with nothing of Specific people, Groups of members or the history, and asks for nothing else', async () => {
    flags.mailLists = true
    on('GET', ASK_URL, { status: 200, body: { mediaManager: true, secondFactor: true } })
    const main = await site('/admin/email', person({ seats: [MEDIA_MANAGER] }))
    const heading = await groupEmail()
    expect(main.contains(heading)).toBe(true)
    expect(where()).toBe('/admin/email')

    // Admin's sections: one group, Communications, with Group email and the Newsletter's row, in the sidebar and in the phone's choice.
    const sections = screen.getByRole('navigation', { name: 'Admin sections' })
    expect(within(sections).getAllByRole('link').map((l) => l.textContent?.trim())).toEqual(['Group email', 'Newsletter'])
    expect(within(sections).getByText('Communications')).toBeTruthy()
    const choice = screen.getByLabelText('Section') as HTMLSelectElement
    expect([...choice.options].map((o) => o.textContent)).toEqual(['Group email', 'Newsletter'])
    expect(screen.queryByText('Manage members, clubs, tournaments and communications across the LCA.')).toBeNull()

    // The page: the newsletter's tab alone, its subtitle, Help and Who gets it, and none of Specific people's parts.
    await screen.findByText('9 addresses will get it.')
    expect(screen.getByText('Send the LCA newsletter.')).toBeTruthy()
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['The LCA newsletter list'])
    expect(screen.queryByText('Specific people')).toBeNull()
    expect(screen.queryByText('Groups of members')).toBeNull()
    expect(screen.getByRole('button', { name: 'Help' }).getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('button', { name: 'Who gets it' }).getAttribute('aria-expanded')).toBe('false')
    for (const words of ['Choose people', 'Review recipients', 'Confirm & send']) expect(screen.queryByRole('button', { name: words }), words).toBeNull()
    expect(screen.queryByPlaceholderText(/type \/ paste email addresses/)).toBeNull()
    expect(screen.queryByText(/Start from nobody/)).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Send history' })).toBeNull()
    expect(screen.queryByRole('checkbox', { name: 'Send the test through Amazon SES' })).toBeNull()
    // No test here: it is on the Newsletter page.
    expect(screen.queryByRole('button', { name: 'Send test' })).toBeNull()
    expect(screen.getByRole('button', { name: /Send to the LCA newsletter list/ })).toBeTruthy()

    // The newsletter's recent sends sit under its tab, with their status in words.
    expect(screen.getByText('Sample newsletter one')).toBeTruthy()
    expect(screen.getByText('Completed')).toBeTruthy()

    // The one question and the newsletter's own answer, and nothing of today's history, members, clubs or any other section.
    expect([...new Set(urls())].sort()).toEqual([ASK_URL, NEWSLETTER_URL].sort())
    expect(asks()).toHaveLength(1)
  }, 30_000)

  it('draws the stop under the tab while a newsletter is sending, and reads the newsletter alone again on the page\'s one timer', async () => {
    flags.mailLists = true
    on('GET', ASK_URL, { status: 200, body: { mediaManager: true, secondFactor: true } })
    on('GET', NEWSLETTER_URL, { status: 200, body: newsletter([SENDING, SENT]) })
    await site('/admin/email', person({ seats: [MEDIA_MANAGER] }))
    await groupEmail()
    expect(await screen.findByRole('button', { name: 'Stop sending' })).toBeTruthy()
    expect(screen.getByText('Sample newsletter two')).toBeTruthy()
    calls = []
    await act(async () => new Promise((resolve) => setTimeout(resolve, 3100)))
    expect(urls()).toContain(NEWSLETTER_URL)
    expect(urls().filter((u) => u !== NEWSLETTER_URL)).toEqual([])
  }, 30_000)

  it('sends any other Admin address they type to Group email, asking nothing of another section on the way', async () => {
    flags.mailLists = true
    for (const path of ['/admin', '/admin/members', '/admin/audit', '/admin/support', '/admin/news', '/admin/announcements', '/admin/board-seats', '/admin/tournaments', '/admin/no-such-section']) {
      calls = []
      on('GET', ASK_URL, { status: 200, body: { mediaManager: true, secondFactor: true } })
      await site(path, person({ seats: [MEDIA_MANAGER] }))
      await groupEmail()
      expect(where(), path).toBe('/admin/email')
      expect([...new Set(urls())].sort(), path).toEqual([ASK_URL, NEWSLETTER_URL].sort())
      cleanup()
    }
  }, 60_000)

  it('without a second factor, as the rule ships, draws the send buttons and makes the newsletter call', async () => {
    flags.mailLists = true
    on('GET', ASK_URL, { status: 200, body: { mediaManager: true, secondFactor: false } })
    await site('/admin/email', person({ seats: [MEDIA_MANAGER], aal: 'aal1' }))
    await groupEmail()
    expect(await screen.findByRole('button', { name: /Send to the LCA newsletter list/ }, { timeout: 10_000 })).toBeTruthy()
    expect(screen.queryByRole('link', { name: SECOND_FACTOR_LINE })).toBeNull()
    expect(urls()).toContain(NEWSLETTER_URL)
  }, 30_000)

  it('with MEDIA_MANAGER_NEEDS_SECOND_FACTOR set and no second factor, draws one line linked to where it is set up, in place of the send buttons, and makes no newsletter call', async () => {
    flags.mailLists = true
    asked.mediaManager = true
    on('GET', ASK_URL, { status: 200, body: { mediaManager: true, secondFactor: false } })
    await site('/admin/email', person({ seats: [MEDIA_MANAGER], aal: 'aal1' }))
    await groupEmail()
    const line = screen.getByRole('link', { name: SECOND_FACTOR_LINE })
    expect(line.getAttribute('href')).toBe('/account/security')
    expect(line.className).toMatch(/focus-visible:ring-3/)
    expect(screen.queryByRole('button', { name: 'Send test' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Send to the LCA newsletter list/ })).toBeNull()
    expect(screen.queryByPlaceholderText('you@example.com')).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Message' })).toBeTruthy()
    // A click of their one tab asks nothing of the newsletter either.
    fireEvent.click(screen.getByRole('tab', { name: 'The LCA newsletter list' }))
    await settle()
    // Beside it, only the public settings are read, by the strip that asks whether the authenticator switch is on.
    expect(urls().filter((url) => url !== '/api/site-settings')).toEqual([ASK_URL])
  }, 30_000)

  it('shows the route\'s loading line while the question is on the way, with no Admin drawn and nobody sent away, then lets the media manager in', async () => {
    flags.mailLists = true
    const later = held({ status: 200, body: { mediaManager: true, secondFactor: true } })
    on('GET', ASK_URL, later.answer)
    const main = await site('/admin/email', person({ seats: [MEDIA_MANAGER] }))
    expect(within(main).getByText('Loading...')).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: 'Admin sections' })).toBeNull()
    expect(where()).toBe('/admin/email')
    expect(urls()).toEqual([ASK_URL])
    await later.release()
    await groupEmail()
    expect(where()).toBe('/admin/email')
  }, 30_000)

  it('sends a member the server says is not the media manager where today\'s rule sends them, only once the answer has come', async () => {
    flags.mailLists = true
    const later = held({ status: 200, body: { mediaManager: false, secondFactor: true } })
    on('GET', ASK_URL, later.answer)
    const main = await site('/admin/email', person({ seats: [MEDIA_MANAGER] }))
    expect(within(main).getByText('Loading...')).toBeTruthy()
    expect(where()).toBe('/admin/email')
    await later.release()
    await waitFor(() => expect(where()).toBe('/dashboard'))
    expect(await screen.findByText('Dashboard stand-in')).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: 'Admin sections' })).toBeNull()
  }, 30_000)

  it('puts Group email in the account menu for them, beside Board inbox, asking once for the route and the menu together', async () => {
    flags.mailLists = true
    on('GET', ASK_URL, { status: 200, body: { mediaManager: true, secondFactor: true } })
    await site('/admin/email', person({ seats: [MEDIA_MANAGER] }))
    await groupEmail()
    const links = accountMenu()
    // mailPage ships on since the page's own switch-on change, so the newsletter's own page follows Group email.
    expect(links.slice(links.indexOf('Board inbox'))).toEqual(['Board inbox', 'Group email', 'Newsletter'])
    expect(screen.getByRole('menuitem', { name: 'Group email' }).getAttribute('href')).toBe('/admin/email')
    expect(asks()).toHaveLength(1)
  }, 30_000)

  it('asks for a seat holder\'s menu once, and puts no link there when the answer is no', async () => {
    flags.mailLists = true
    on('GET', ASK_URL, { status: 200, body: { mediaManager: false, secondFactor: true } })
    await site('/sample/no-such-page', person({ seats: ['sample-seat'] }))
    expect(accountMenu()).not.toContain('Group email')
    expect(asks()).toHaveLength(1)
  }, 30_000)

  it('asks nothing for a member who holds no seat while they browse, nor for an LCA admin, who keeps today\'s Admin', async () => {
    flags.mailLists = true
    on('GET', ASK_URL, { status: 200, body: { mediaManager: true, secondFactor: true } })
    await site('/sample/no-such-page', person())
    expect(accountMenu()).not.toContain('Group email')
    expect(asks()).toEqual([])
    cleanup()

    // An LCA officer who holds a seat is asked since checkpoint M's review, and an LCA Observer who holds one since
    // decision 79, in their own cases below.
    for (const role of ['lca_admin'] as const) {
      calls = []
      await site('/admin/members', person({ role, seats: [MEDIA_MANAGER] }))
      await screen.findByRole('heading', { level: 2, name: 'Members' }, { timeout: 10_000 })
      expect(within(screen.getByRole('navigation', { name: 'Admin sections' })).getAllByRole('link').length, role).toBeGreaterThan(1)
      expect(accountMenu(), role).not.toContain('Group email')
      expect(asks(), role).toEqual([])
      cleanup()
    }
  }, 60_000)
})

describe('with mailLists off, the seat holder', () => {
  it('is turned away from the two Admin addresses as today, with no new link in the account menu and no question asked', async () => {
    for (const [path, role, landed] of [
      ['/admin/email', 'member', '/dashboard'], ['/admin', 'member', '/dashboard'], ['/admin/email', 'club_rep', '/workspace'],
    ] as const) {
      calls = []
      on('GET', ASK_URL, { status: 200, body: { mediaManager: true, secondFactor: true } })
      await site(path, person({ role, seats: [MEDIA_MANAGER] }))
      await waitFor(() => expect(where(), path).toBe(landed))
      expect(screen.queryByRole('navigation', { name: 'Admin sections' })).toBeNull()
      expect(accountMenu()).not.toContain('Group email')
      expect(urls(), path).not.toContain(ASK_URL)
      expect(urls(), path).not.toContain(NEWSLETTER_URL)
      cleanup()
    }
  }, 60_000)
})

/** Markup with React's generated ids, in each of the forms React has written them (:r1:, «r1», _r_1_), read in the order they appear, so two drawings compare whatever ids came before. */
function normalised(html: string): string {
  const seen = new Map<string, string>()
  return html.replace(/:r[0-9a-z]+:|«r[0-9a-z]+»|_r_[0-9a-z]+_/g, (id) => {
    if (!seen.has(id)) seen.set(id, `generated-${seen.size}`)
    return seen.get(id)!
  })
}

/** What one drawing of Admin's page gives: its markup once its calls have come, where it landed, the tab's title and the calls it made. */
interface Drawn { markup: string; where: string | null; title: string; calls: string[] }

/**
 * Admin's page alone at an address, under the two routes src/App.tsx gives it, for a person, with the answer the route
 * hands down when one is given; read once its markup stops changing.
 */
async function drawnAdmin(Page: ComponentType, path: string, who: AuthContextValue, answer?: { mediaManager: boolean; secondFactor: boolean }): Promise<Drawn> {
  window.localStorage.clear()
  document.title = ''
  calls = []
  const page = <Page />
  const routed = answer ? <MediaManagerAnswerContext.Provider value={{ asking: false, ...answer }}>{page}</MediaManagerAnswerContext.Provider> : page
  let view: ReturnType<typeof render> | undefined
  await act(async () => {
    view = render(
      <AuthContext.Provider value={who}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/admin" element={routed} />
            <Route path="/admin/:section" element={routed} />
          </Routes>
          <Where />
        </MemoryRouter>
      </AuthContext.Provider>,
    )
  })
  let markup = ''
  for (let round = 0; round < 20; round++) {
    await settle()
    const next = normalised(view!.container.innerHTML)
    if (next === markup) break
    markup = next
  }
  // Since the paging plan's third part, the Members tab reads its first page (GET /api/admin/members?filter=...) where
  // today's copy reads the whole list, and that read can come after the others: it counts here as today's members read,
  // and the Members tab's reads alone are compared in order by name. Every other section's are compared as they came.
  const read = (c: { method: string; url: string }) => `${c.method} ${c.url.startsWith('/api/admin/members?filter=') ? '/api/admin/members' : c.url}`
  const reads = calls.map(read)
  const drawn = { markup, where: where(), title: document.title, calls: reads.includes('GET /api/admin/members') ? reads.sort() : reads }
  cleanup()
  return drawn
}

/** Admin's addresses, a section's, today's old name for one and one Admin does not have among them. */
const ADMIN_PATHS = ['/admin', '/admin/members', '/admin/email', '/admin/activity', '/admin/audit', '/admin/no-such-section']

describe('Admin\'s page, drawn beside a copy of it as it stood at 5e7a23c', () => {
  beforeEach(() => {
    on('GET', '/api/admin/members', { status: 200, body: { members: [{ id: 'member-list-1', email: 'player.two@example.org', full_name: 'Player Two', uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'member', club_id: null, created_at: '2026-11-02 15:00:00' }] } })
    on('GET', '/api/clubs', { status: 200, body: { clubs: [{ id: 'club-sample', name: 'Example Chess Club', city: 'Sample City', meeting_schedule: 'Tuesdays', color: null, image_url: null, region: null }] } })
    on('GET', '/api/admin/board-seats', { status: 200, body: { seats: [], holders: [], history: [] } })
    on('GET', '/api/admin/campaigns', { status: 200, body: { campaigns: [{ id: 'campaign-sample', subject: 'Sample group message', total_recipients: 2, sent_count: 2, failed_count: 0, status: 'completed', created_at: '2026-11-02 15:00:00', completed_at: '2026-11-02 15:01:00' }] } })
  })

  // An LCA Observer who holds no President seat sends no Group email since decision 79, in its own cases at the end.
  it.each([false, true])('is today\'s for an LCA admin and an LCA officer, a holder of the seat among them, at each address, with mailLists %s', async (switchOn) => {
    flags.mailLists = switchOn
    for (const role of ['lca_admin', 'lca_officer'] as const) {
      const who = person({ role, seats: [MEDIA_MANAGER] })
      for (const path of ADMIN_PATHS) {
        const today = await drawnAdmin(AdminPageToday, path, who)
        const now = await drawnAdmin(AdminPage, path, who)
        expect(now, `${role} at ${path}`).toEqual(today)
      }
      // The drawings hold what each section shows, not an empty page: the members' list, and Group email for those it is
      // for, with today's history, or with mailLists on the newsletter's tab and its recent sends beside it.
      expect((await drawnAdmin(AdminPage, '/admin', who)).markup, role).toContain('Player Two')
      const email = await drawnAdmin(AdminPage, '/admin/email', who)
      if (role === 'lca_officer') expect(email.where).toBe('/admin')
      else expect(email.markup, role).toContain(switchOn ? 'Sample newsletter one' : 'Sample group message')
      if (role !== 'lca_officer') expect(email.markup.includes('The LCA newsletter list'), role).toBe(switchOn)
    }
  }, 120_000)

  it('is today\'s for a member\'s role who holds the seat, with mailLists off and on, while the route hands down no answer of yes', async () => {
    for (const switchOn of [false, true]) {
      flags.mailLists = switchOn
      for (const role of ['member', 'club_rep'] as const) {
        const who = person({ role, seats: [MEDIA_MANAGER] })
        for (const answer of [undefined, { mediaManager: false, secondFactor: true }]) {
          for (const path of ['/admin', '/admin/members', '/admin/email']) {
            const today = await drawnAdmin(AdminPageToday, path, who, answer)
            const now = await drawnAdmin(AdminPage, path, who, answer)
            expect(now, `${role} at ${path}, mailLists ${switchOn}, ${answer ? 'an answer of no' : 'no answer'}`).toEqual(today)
            expect(now.markup).not.toContain('Send the LCA newsletter.')
          }
        }
      }
    }
  }, 120_000)
})

describe('an LCA officer who holds the Media manager seat (checkpoint M\'s review, decision 52)', () => {
  beforeEach(() => {
    on('GET', '/api/admin/members', { status: 200, body: { members: [{ id: 'member-list-1', email: 'player.two@example.org', full_name: 'Player Two', uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'member', club_id: null, created_at: '2026-11-02 15:00:00' }] } })
    on('GET', '/api/clubs', { status: 200, body: { clubs: [] } })
    on('GET', '/api/admin/board-seats', { status: 200, body: { seats: [], holders: [], history: [] } })
  })

  it('keeps every read-only section, gains Group email in the media manager\'s form, and finds it in the account menu, with mailLists on', async () => {
    flags.mailLists = true
    on('GET', ASK_URL, { status: 200, body: { mediaManager: true, secondFactor: true } })
    await site('/admin/email', person({ role: 'lca_officer', seats: [MEDIA_MANAGER] }))
    await groupEmail()
    expect(where()).toBe('/admin/email')
    const sections = within(screen.getByRole('navigation', { name: 'Admin sections' })).getAllByRole('link').map((l) => l.textContent?.trim())
    for (const section of ['Members', 'Board seats', 'Tournaments', 'Clubs', 'News posts', 'Group email', 'Site banners', 'Support tickets', 'Admin activity']) {
      expect(sections, section).toContain(section)
    }
    // Since the fix before the switch-on (F5) their header's badge says the newsletter is theirs to send.
    expect(screen.getByText('View only, except the newsletter')).toBeTruthy()
    // The media manager's form: the newsletter's tab alone, no Specific people, no Send history, and no box to type an address in.
    await screen.findByText('9 addresses will get it.')
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['The LCA newsletter list'])
    expect(screen.queryByText('Specific people')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Send history' })).toBeNull()
    expect(screen.queryByPlaceholderText('you@example.com')).toBeNull()
    expect(accountMenu()).toContain('Group email')
    expect(asks()).toHaveLength(1)
  }, 30_000)

  it('draws the line about two-factor sign-in in place of the send buttons when the session has no second factor and MEDIA_MANAGER_NEEDS_SECOND_FACTOR is set', async () => {
    flags.mailLists = true
    asked.mediaManager = true
    on('GET', ASK_URL, { status: 200, body: { mediaManager: true, secondFactor: false } })
    await site('/admin/email', person({ role: 'lca_officer', seats: [MEDIA_MANAGER], aal: 'aal1' }))
    expect(await screen.findByRole('link', { name: SECOND_FACTOR_LINE }, { timeout: 10_000 })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Send to the LCA newsletter list/ })).toBeNull()
  }, 30_000)

  it('draws today\'s Admin, without Group email, while the answer is on the way, and never waits on it', async () => {
    flags.mailLists = true
    const later = held({ status: 200, body: { mediaManager: true, secondFactor: true } })
    on('GET', ASK_URL, later.answer)
    await site('/admin/members', person({ role: 'lca_officer', seats: [MEDIA_MANAGER] }))
    await screen.findByRole('heading', { level: 2, name: 'Members' }, { timeout: 10_000 })
    expect(screen.queryByText('Loading...')).toBeNull()
    const before = within(screen.getByRole('navigation', { name: 'Admin sections' })).getAllByRole('link').map((l) => l.textContent?.trim())
    expect(before).not.toContain('Group email')
    await later.release()
    await settle()
    expect(within(screen.getByRole('navigation', { name: 'Admin sections' })).getAllByRole('link').map((l) => l.textContent?.trim())).toContain('Group email')
  }, 30_000)

  it('asks nothing for an officer who holds no seat, whose Admin and account menu stay today\'s', async () => {
    flags.mailLists = true
    on('GET', ASK_URL, { status: 200, body: { mediaManager: true, secondFactor: true } })
    await site('/admin/members', person({ role: 'lca_officer' }))
    await screen.findByRole('heading', { level: 2, name: 'Members' }, { timeout: 10_000 })
    expect(asks()).toEqual([])
    expect(accountMenu()).not.toContain('Group email')
  }, 30_000)

  it('is today\'s Admin with mailLists off, drawn beside the copy of it as it stood at 5e7a23c, even with an answer of yes handed down', async () => {
    flags.mailLists = false
    on('GET', '/api/admin/campaigns', { status: 200, body: { campaigns: [] } })
    const who = person({ role: 'lca_officer', seats: [MEDIA_MANAGER] })
    for (const path of ['/admin', '/admin/members', '/admin/email']) {
      const today = await drawnAdmin(AdminPageToday, path, who, { mediaManager: true, secondFactor: true })
      const now = await drawnAdmin(AdminPage, path, who, { mediaManager: true, secondFactor: true })
      expect(now, path).toEqual(today)
    }
  }, 60_000)
})

describe('a question that failed, asked again the next time a page needs the answer (checkpoint M\'s review, decision 52, A5)', () => {
  /** The site at an address for a person, with a button that moves within the site, as a link does, without a new load. */
  async function siteWithGo(path: string, who: AuthContextValue): Promise<(to: string) => Promise<void>> {
    let to = '/'
    function Go() {
      const navigate = useNavigate()
      return <button type="button" onClick={() => navigate(to)}>Go on</button>
    }
    await act(async () => {
      render(
        <AuthContext.Provider value={who}>
          <MemoryRouter initialEntries={[path]}>
            <App />
            <Go />
            <Where />
          </MemoryRouter>
        </AuthContext.Provider>,
      )
    })
    await settle()
    return async (next) => {
      to = next
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Go on' }))
      })
    }
  }

  beforeEach(() => {
    flags.mailLists = true
    on('GET', '/api/admin/members', { status: 200, body: { members: [{ id: 'member-list-1', email: 'player.two@example.org', full_name: 'Player Two', uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'member', club_id: null, created_at: '2026-11-02 15:00:00' }] } })
    on('GET', '/api/clubs', { status: 200, body: { clubs: [] } })
    on('GET', '/api/admin/board-seats', { status: 200, body: { seats: [], holders: [], history: [] } })
  })

  it('answers no for the draw that met the failure, once and with no loop, then asks again when the member comes back, with the loading line and no bounce', async () => {
    failures[`GET ${ASK_URL}`] = 1
    const go = await siteWithGo('/admin/email', person({ seats: [MEDIA_MANAGER] }))
    // The draw that met the failure answers no, so nothing waits on it: today's rule sends a member to their dashboard.
    await waitFor(() => expect(where()).toBe('/dashboard'))
    expect(await screen.findByText('Dashboard stand-in')).toBeTruthy()
    await settle()
    await settle()
    expect(asks()).toHaveLength(1)

    // The next time a page needs the answer it is asked again: the route says so in its loading line and sends nobody away.
    const later = held({ status: 200, body: { mediaManager: true, secondFactor: true } })
    on('GET', ASK_URL, later.answer)
    await go('/admin/email')
    expect(within(document.querySelector('main')!).getByText('Loading...')).toBeTruthy()
    expect(where()).toBe('/admin/email')
    expect(asks()).toHaveLength(2)
    await later.release()
    await groupEmail()
    expect(where()).toBe('/admin/email')
    await settle()
    expect(asks()).toHaveLength(2)
  }, 30_000)

  it('keeps an officer\'s Admin as today\'s after a failure, asks no more in a loop, and shows the loading line in Group email\'s section, not a bounce, when they come back to it', async () => {
    failures[`GET ${ASK_URL}`] = 1
    const go = await siteWithGo('/admin/members', person({ role: 'lca_officer', seats: [MEDIA_MANAGER] }))
    await screen.findByRole('heading', { level: 2, name: 'Members' }, { timeout: 10_000 })
    await settle()
    await settle()
    expect(asks()).toHaveLength(1)
    expect(within(screen.getByRole('navigation', { name: 'Admin sections' })).getAllByRole('link').map((l) => l.textContent?.trim())).not.toContain('Group email')

    // Away from Admin and back, as a person does: the question is asked again, and the address is kept while it is on the way.
    await go('/sample/no-such-page')
    await settle()
    const later = held({ status: 200, body: { mediaManager: true, secondFactor: true } })
    on('GET', ASK_URL, later.answer)
    await go('/admin/email')
    expect(within(document.querySelector('main')!).getByText('Loading...')).toBeTruthy()
    expect(where()).toBe('/admin/email')
    expect(asks()).toHaveLength(2)
    await later.release()
    await groupEmail()
    expect(where()).toBe('/admin/email')
    expect(asks()).toHaveLength(2)
  }, 30_000)

  it('asks nobody before their own record has arrived: a person Admin lets in by role is never asked, however long the record takes', async () => {
    on('GET', ASK_URL, { status: 200, body: { mediaManager: true, secondFactor: true } })
    const loaded = person({ role: 'lca_admin', seats: [MEDIA_MANAGER] })
    // Before the record comes the role is read from the sign-in service's own word, a member's, which Admin does not let in.
    const waiting = { ...loaded, member: null, memberLoading: true, role: 'member' } as unknown as AuthContextValue
    let view: ReturnType<typeof render> | undefined
    const at = (who: AuthContextValue) => (
      <AuthContext.Provider value={who}>
        <MemoryRouter initialEntries={['/admin/members']}>
          <App />
          <Where />
        </MemoryRouter>
      </AuthContext.Provider>
    )
    await act(async () => {
      view = render(at(waiting))
    })
    await settle()
    expect(asks()).toEqual([])
    await act(async () => view!.rerender(at(loaded)))
    await screen.findByRole('heading', { level: 2, name: 'Members' }, { timeout: 10_000 })
    await settle()
    expect(asks()).toEqual([])
    expect(where()).toBe('/admin/members')
  }, 30_000)
})

describe('an LCA officer who types Group email\'s address (checkpoint M\'s review, decision 52, A3)', () => {
  beforeEach(() => {
    flags.mailLists = true
    on('GET', '/api/admin/members', { status: 200, body: { members: [{ id: 'member-list-1', email: 'player.two@example.org', full_name: 'Player Two', uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'member', club_id: null, created_at: '2026-11-02 15:00:00' }] } })
    on('GET', '/api/clubs', { status: 200, body: { clubs: [] } })
    on('GET', '/api/admin/board-seats', { status: 200, body: { seats: [], holders: [], history: [] } })
  })

  it('goes to Admin at once, with no loading line and no question, for an officer who holds no seat, as before', async () => {
    on('GET', ASK_URL, { status: 200, body: { mediaManager: true, secondFactor: true } })
    await site('/admin/email', person({ role: 'lca_officer' }))
    await screen.findByRole('heading', { level: 2, name: 'Members' }, { timeout: 10_000 })
    expect(where()).toBe('/admin')
    expect(screen.queryByText('Loading...')).toBeNull()
    expect(asks()).toEqual([])
  }, 30_000)

  it('keeps the address while the answer is on the way and goes to Admin once the answer says they are not the media manager', async () => {
    const later = held({ status: 200, body: { mediaManager: false, secondFactor: true } })
    on('GET', ASK_URL, later.answer)
    await site('/admin/email', person({ role: 'lca_officer', seats: [MEDIA_MANAGER] }))
    expect(within(document.querySelector('main')!).getByText('Loading...')).toBeTruthy()
    expect(where()).toBe('/admin/email')
    expect(screen.queryByRole('heading', { level: 2, name: 'Group email' })).toBeNull()
    await later.release()
    await waitFor(() => expect(where()).toBe('/admin'))
    await screen.findByRole('heading', { level: 2, name: 'Members' }, { timeout: 10_000 })
    expect(within(screen.getByRole('navigation', { name: 'Admin sections' })).getAllByRole('link').map((l) => l.textContent?.trim())).not.toContain('Group email')
  }, 30_000)

  it('draws every other section at once for an officer whose answer is on the way: only Group email\'s own address waits', async () => {
    const later = held({ status: 200, body: { mediaManager: true, secondFactor: true } })
    on('GET', ASK_URL, later.answer)
    await site('/admin/activity', person({ role: 'lca_officer', seats: [MEDIA_MANAGER] }))
    expect(screen.queryByText('Loading...')).toBeNull()
    expect(where()).toBe('/admin/activity')
    await later.release()
  }, 30_000)
})

describe('the recent sends under the media manager\'s form, after the pictures of the real pages (checkpoint M, P6)', () => {
  beforeEach(() => {
    on('GET', '/api/admin/members', { status: 200, body: { members: [] } })
    on('GET', '/api/clubs', { status: 200, body: { clubs: [] } })
    on('GET', '/api/admin/board-seats', { status: 200, body: { seats: [], holders: [], history: [] } })
  })

  it('heads them "Recent newsletters", with "No newsletter sent yet." while there are none, for the media manager and for an officer who holds the seat', async () => {
    flags.mailLists = true
    for (const role of ['member', 'lca_officer'] as const) {
      on('GET', ASK_URL, { status: 200, body: { mediaManager: true, secondFactor: true } })
      on('GET', NEWSLETTER_URL, { status: 200, body: newsletter([]) })
      await site('/admin/email', person({ role, seats: [MEDIA_MANAGER] }))
      await groupEmail()
      const heading = await screen.findByRole('heading', { level: 3, name: 'Recent newsletters' }, { timeout: 10_000 })
      expect(heading.getAttribute('class'), role).toBe('mb-3 text-base font-semibold text-ink')
      expect(within(heading.closest('section')!).getByText('No newsletter sent yet.'), role).toBeTruthy()
      expect(screen.queryByText('No campaigns sent yet.'), role).toBeNull()
      expect(screen.queryByRole('heading', { name: 'Send history' }), role).toBeNull()
      cleanup()
    }
  }, 60_000)
})

describe('the header\'s badge for an LCA officer who holds the Media manager seat, before the switch-on (F5)', () => {
  const BADGE = 'rounded-full border border-white/25 px-2.5 py-0.5 text-xs text-white/85'
  /** The words of the header's badge in a drawing, or null when the header draws none. */
  const badgeOf = (markup: string) => new RegExp(`<span class="${BADGE.replace(/[./]/g, '\\$&')}">([^<]*)</span>`).exec(markup)?.[1] ?? null

  beforeEach(() => {
    on('GET', '/api/admin/members', { status: 200, body: { members: [] } })
    on('GET', '/api/clubs', { status: 200, body: { clubs: [] } })
    on('GET', '/api/admin/board-seats', { status: 200, body: { seats: [], holders: [], history: [] } })
    on('GET', '/api/admin/campaigns', { status: 200, body: { campaigns: [] } })
  })

  it('reads "View only, except the newsletter" for an officer who holds the seat, with mailLists on and the seat\'s answer true', async () => {
    flags.mailLists = true
    const who = person({ role: 'lca_officer', seats: [MEDIA_MANAGER] })
    for (const path of ['/admin', '/admin/members', '/admin/email']) {
      expect(badgeOf((await drawnAdmin(AdminPage, path, who, { mediaManager: true, secondFactor: true })).markup), path).toBe('View only, except the newsletter')
    }
    // And in the whole site, with the route's own answer.
    on('GET', ASK_URL, { status: 200, body: { mediaManager: true, secondFactor: true } })
    await site('/admin/email', person({ role: 'lca_officer', seats: [MEDIA_MANAGER] }))
    await groupEmail()
    expect(screen.getByText('View only, except the newsletter')).toBeTruthy()
    expect(screen.queryByText('View only')).toBeNull()
  }, 60_000)

  it('reads "View only" for every other officer and an officer while the answer is on the way, and the officer\'s words for an LCA Observer the answer names, with mailLists on', async () => {
    flags.mailLists = true
    const holder = person({ role: 'lca_officer', seats: [MEDIA_MANAGER] })
    expect(badgeOf((await drawnAdmin(AdminPage, '/admin/members', holder, { mediaManager: false, secondFactor: true })).markup)).toBe('View only')
    expect(badgeOf((await drawnAdmin(AdminPage, '/admin/members', person({ role: 'lca_officer' }))).markup)).toBe('View only')
    // Since decision 79 an LCA Observer who holds the seat is the media manager as an officer is (decision 52).
    expect(badgeOf((await drawnAdmin(AdminPage, '/admin/members', person({ role: 'lca_observer', seats: [MEDIA_MANAGER] }), { mediaManager: true, secondFactor: true })).markup)).toBe('View only, except the newsletter')
    expect(badgeOf((await drawnAdmin(AdminPage, '/admin/members', person({ role: 'lca_observer', seats: [MEDIA_MANAGER] }), { mediaManager: false, secondFactor: true })).markup)).toBe('View only')
    // While the answer is on the way the route hands down asking, with no yes.
    const later = held({ status: 200, body: { mediaManager: true, secondFactor: true } })
    on('GET', ASK_URL, later.answer)
    await site('/admin/members', person({ role: 'lca_officer', seats: [MEDIA_MANAGER] }))
    await screen.findByRole('heading', { level: 2, name: 'Members' }, { timeout: 10_000 })
    expect(screen.getByText('View only')).toBeTruthy()
    await later.release()
    await settle()
    expect(screen.getByText('View only, except the newsletter')).toBeTruthy()
  }, 60_000)

  it('reads "View only" byte for byte as today\'s with mailLists off, beside the copy of Admin as stored, even with an answer of yes handed down', async () => {
    flags.mailLists = false
    // An LCA Observer without the President seat lost Group email in decision 79, so their Admin is no longer today's.
    for (const role of ['lca_officer'] as const) {
      const who = person({ role, seats: [MEDIA_MANAGER] })
      for (const answer of [undefined, { mediaManager: true, secondFactor: true }]) {
        const today = await drawnAdmin(AdminPageToday, '/admin/members', who, answer)
        const now = await drawnAdmin(AdminPage, '/admin/members', who, answer)
        expect(now, role).toEqual(today)
        expect(badgeOf(now.markup), role).toBe('View only')
      }
    }
  }, 60_000)
})

describe('who sends from Admin since decision 79: an LCA admin, the President seat\'s holder and the media manager', () => {
  const PRESIDENT = 'president'
  const N1 = 'See everything across the LCA. Changes are made by admins.'
  const LIST_MAILERS_ONLY = 'Group email is limited to LCA admins, the president and the media manager.'
  /** The Admin addresses a drawing's sidebar links to, in order. */
  const sectionLinks = (markup: string) => [...new Set([...markup.matchAll(/href="(\/admin\/[a-z-]+)"/g)].map((m) => m[1]))]
  const mailCalls = (drawn: Drawn) => drawn.calls.filter((c) => c.includes('/api/admin/campaigns') || c.includes(NEWSLETTER_URL))

  beforeEach(() => {
    on('GET', '/api/admin/members', { status: 200, body: { members: [] } })
    on('GET', '/api/clubs', { status: 200, body: { clubs: [] } })
    on('GET', '/api/admin/board-seats', { status: 200, body: { seats: [], holders: [], history: [] } })
    on('GET', '/api/admin/campaigns', { status: 200, body: { campaigns: [{ id: 'campaign-sample', subject: 'Sample group message', total_recipients: 2, sent_count: 2, failed_count: 0, status: 'completed', created_at: '2026-11-02 15:00:00', completed_at: '2026-11-02 15:01:00' }] } })
  })

  it.each([false, true])('an LCA Observer who holds neither seat: no Group email among the sections, the subtitle without it, and at its address the reason in words with no mail call, with mailLists %s', async (switchOn) => {
    flags.mailLists = switchOn
    const who = person({ role: 'lca_observer' })
    const members = await drawnAdmin(AdminPage, '/admin/members', who)
    expect(members.markup).toContain(N1)
    expect(sectionLinks(members.markup)).not.toContain('/admin/email')
    expect(sectionLinks(members.markup)).toContain('/admin/activity')
    expect(members.markup).not.toContain('<option value="email">')

    const email = await drawnAdmin(AdminPage, '/admin/email', who)
    expect(email.where).toBe('/admin/email')
    expect(email.markup).toMatch(new RegExp(`<p role="status"[^>]*>${LIST_MAILERS_ONLY.replace(/[.]/g, '\\.')}</p>`))
    expect(email.markup).toContain('View only')
    expect(email.markup).not.toContain('Compose')
    // The phone picker names the address shown, as a choice that cannot be made, and every real section stays choosable.
    expect(email.markup).toContain('<option value="email" disabled="">Group email</option>')
    expect(email.markup).toContain('<option value="members">Members</option>')
    expect(mailCalls(email)).toEqual([])
  }, 60_000)

  it.each([false, true])('an LCA Observer who holds the President seat, with a second factor: Admin as today at each address, with mailLists %s', async (switchOn) => {
    flags.mailLists = switchOn
    const who = person({ role: 'lca_observer', seats: [PRESIDENT] })
    for (const path of ADMIN_PATHS) {
      const today = await drawnAdmin(AdminPageToday, path, who)
      const now = await drawnAdmin(AdminPage, path, who)
      expect(now, path).toEqual(today)
    }
    expect((await drawnAdmin(AdminPage, '/admin/email', who)).markup).toContain(switchOn ? 'Sample newsletter one' : 'Sample group message')
  }, 120_000)

  it.each([false, true])('the same without a second factor, as the rule ships: the send buttons drawn, with mailLists %s', async (switchOn) => {
    flags.mailLists = switchOn
    const who = person({ role: 'lca_observer', seats: [PRESIDENT], aal: 'aal1' })
    const email = await drawnAdmin(AdminPage, '/admin/email', who)
    expect(email.where).toBe('/admin/email')
    expect(email.markup).not.toContain(SECOND_FACTOR_LINE)
    expect(email.markup).toContain(switchOn ? 'Send to the LCA newsletter list' : 'Send test')
    // What the server now accepts is read: the history, and with mailLists on, the newsletter.
    expect(mailCalls(email).some((c) => c.includes('/api/admin/campaigns'))).toBe(true)
    if (switchOn) expect(mailCalls(email).some((c) => c.includes(NEWSLETTER_URL))).toBe(true)
  }, 60_000)

  it.each([false, true])('the same without a second factor and PRESIDENT_NEEDS_SECOND_FACTOR set: the line to set one up in place of the send buttons, and no call for the history or the newsletter, with mailLists %s', async (switchOn) => {
    flags.mailLists = switchOn
    asked.president = true
    const who = person({ role: 'lca_observer', seats: [PRESIDENT], aal: 'aal1' })
    const email = await drawnAdmin(AdminPage, '/admin/email', who)
    expect(email.where).toBe('/admin/email')
    expect(email.markup).toContain(SECOND_FACTOR_LINE)
    expect(email.markup).toContain('href="/account/security"')
    for (const words of ['Send test', 'Send to the LCA newsletter list', 'Review recipients']) expect(email.markup, words).not.toContain(words)
    // With nothing read, no history column: neither a loading line that never ends nor a claim that nothing was sent.
    expect(email.markup).not.toContain('Send history')
    expect(email.markup).not.toContain('Loading')
    expect(email.markup).not.toContain('No campaigns sent yet.')
    expect(mailCalls(email)).toEqual([])
  }, 60_000)

  it.each([null, 'aal1'] as const)('an LCA admin who holds the President seat, with the assurance level %s: the line to set up a second factor and no mail call, as before the rule changed', async (aal) => {
    const who = { ...person({ role: 'lca_admin', seats: [PRESIDENT] }), assuranceLevel: aal } as AuthContextValue
    const email = await drawnAdmin(AdminPage, '/admin/email', who)
    expect(email.markup).toContain(SECOND_FACTOR_LINE)
    expect(email.markup).not.toContain('Send test')
    expect(email.markup).not.toContain('Send history')
    expect(mailCalls(email)).toEqual([])
  }, 60_000)

  it.each([false, true])('a member who holds the President seat: Admin is Group email alone, the whole form with its tabs (no member groups since decision 107), and any other address goes to Group email, with mailLists %s', async (switchOn) => {
    flags.mailLists = switchOn
    const who = person({ role: 'member', seats: [PRESIDENT] })
    for (const path of ['/admin', '/admin/members', '/admin/activity']) {
      expect((await drawnAdmin(AdminPage, path, who)).where, path).toBe('/admin/email')
    }
    const email = await drawnAdmin(AdminPage, '/admin/email', who)
    expect(email.where).toBe('/admin/email')
    expect(sectionLinks(email.markup)).toEqual(['/admin/email', '/admin/newsletter', '/admin/meeting'])
    expect(email.markup).not.toContain('See everything across the LCA.')
    expect(email.markup).not.toContain('Manage members, clubs, tournaments and communications across the LCA.')
    expect(email.markup).not.toContain('View only')
    expect(email.markup).toContain('Specific people')
    if (switchOn) expect(email.markup).toContain('The LCA newsletter list')
    expect(email.markup).not.toContain('Groups of members')
    expect(email.markup).not.toContain('Send the LCA newsletter.')
    expect(email.markup).toContain(switchOn ? 'Sample newsletter one' : 'Sample group message')
  }, 60_000)

  it.each([false, true])('an LCA Officer who holds the President seat: Group email among the sections, the subtitle that says so, View only, and the whole form with its tabs (no member groups since decision 107), with mailLists %s', async (switchOn) => {
    flags.mailLists = switchOn
    const who = person({ role: 'lca_officer', seats: [PRESIDENT] })
    const email = await drawnAdmin(AdminPage, '/admin/email', who)
    expect(email.where).toBe('/admin/email')
    expect(email.markup).toContain('See everything across the LCA. You can send group email; other changes are made by admins.')
    expect(sectionLinks(email.markup)).toContain('/admin/email')
    expect(sectionLinks(email.markup)).toContain('/admin/members')
    expect(email.markup).toContain('View only')
    expect(email.markup).toContain('Specific people')
    if (switchOn) expect(email.markup).toContain('The LCA newsletter list')
    expect(email.markup).not.toContain('Groups of members')
    expect(email.markup).not.toContain(LIST_MAILERS_ONLY)
  }, 60_000)

  it('tells a member who holds the President seat, whose role may not read the member list, that it failed to load when they search it, rather than that nobody matches', async () => {
    flags.mailLists = true
    on('GET', '/api/admin/members', { status: 403, body: { error: 'Forbidden' } })
    await site('/admin/email', person({ role: 'member', seats: [PRESIDENT] }))
    await groupEmail()
    fireEvent.click(screen.getByRole('tab', { name: 'Specific people' }))
    fireEvent.change(screen.getByPlaceholderText('e.g. Fall tournament registration is open'), { target: { value: 'Sample subject' } })
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: '<p>Sample message.</p>' } })
    fireEvent.click(screen.getByRole('button', { name: 'Choose people' }))
    fireEvent.change(await screen.findByPlaceholderText(/type \/ paste email addresses/), { target: { value: 'Player' } })
    expect(await screen.findByText('Failed to load members')).toBeTruthy()
    expect(screen.queryByText(/No members match/)).toBeNull()
  }, 60_000)
})
