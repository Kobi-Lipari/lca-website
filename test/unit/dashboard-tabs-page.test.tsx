// @vitest-environment jsdom
//
// My LCA in tabs, drawn whole (dashboardTabs on): the real Dashboard runs
// with fetch stubbed and never reaches a server. It checks the row of tabs
// each person is shown and its order, that the open tab is in the address
// and Back returns to the one before, that the old anchors open the tab
// their part is on, the counts and the words a screen reader hears for them,
// the keys of the tab row, where each role's tools went, and that with the
// switch off the page is the one long page again. Every name is made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ dashboardTabs: true, mailOnePage: false }))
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
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-tabs' } } }) } },
}))

const { DashboardPage } = await import('@/pages/DashboardPage')

let serial = 0
interface Person {
  id: string
  role: string
  accountRole?: string
  clubId?: string | null
  seats?: Array<{ id: string; slug: string; role: string; category: 'officer' | 'regional_rep'; started_at: string }>
  managedClubs?: Array<{ id: string; name: string; region: string | null }>
  directed?: Array<{ id: string; name: string; date: string }>
  children?: Array<{ id: string; full_name: string }>
  membershipStatus?: string
  membershipExpiry?: string | null
  membershipType?: string | null
  mediaManager?: boolean
}
const person = (over: Partial<Person> & { role: string }): Person => ({ id: `m-tabs-${++serial}`, ...over })

const SEAT = { id: 'seat-1', slug: 'secretary', role: 'Secretary', category: 'officer' as const, started_at: '2026-01-10 12:00:00' }
const REGION_SEAT = { id: 'seat-2', slug: 'rep-bayou', role: 'Bayou Region Representative', category: 'regional_rep' as const, started_at: '2026-02-01 12:00:00' }
const CLUBS = [{ id: 'club-a', name: 'Example Chess Club', region: 'Bayou Region' }]

let asked: string[] = []
let answers: Record<string, unknown> = {}
let tickets: Array<Record<string, unknown>> = []

function memberRow(p: Person) {
  return {
    id: p.id, email: `${p.id}@example.org`, full_name: 'Sample Person', first_name: 'Sample', last_name: 'Person', uscf_id: null, uscf_rating: null,
    uscf_rating_updated_at: null, membership_status: p.membershipStatus ?? 'active', membership_expiry: p.membershipExpiry === undefined ? '2027-12-31' : p.membershipExpiry,
    membership_type: p.membershipType ?? 'adult', guardian_id: null, uscf_expiration: null, club_id: p.clubId ?? null,
    created_at: '2025-01-04 18:00:00', role: p.accountRole ?? p.role,
  }
}

let current: Person
beforeEach(() => {
  flags.dashboardTabs = true
  flags.mailOnePage = false
  asked = []
  answers = {}
  tickets = []
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    asked.push(url)
    const path = url.split('?')[0]
    const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
    if (path in answers) return reply(200, answers[path])
    if (path === '/api/me') {
      return reply(200, {
        member: memberRow(current),
        registrations: [{
          id: 'r-1', tournament_id: 't-1', section: 'Open', payment_status: 'paid', withdrawn_at: null, waitlisted_at: null,
          registered_at: '2026-11-01 15:00:00', tournament_name: 'Sample Winter Open', tournament_date: 'Sat, Jan 9, 2027', tournament_location: 'Example City, LA',
        }],
        directedTournaments: current.directed ?? [],
        children: current.children ?? [],
      })
    }
    if (path === '/api/support') return reply(200, { tickets })
    if (path === '/api/me/children') return reply(200, { children: current.children ?? [] })
    if (path === '/api/me/media-manager') return reply(200, { mediaManager: !!current.mediaManager, secondFactor: false })
    if (path === '/api/board/seats') return reply(200, { seats: [] })
    return reply(404, { error: 'Not found' })
  }))
})
const scrollIntoView = Element.prototype.scrollIntoView
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  Element.prototype.scrollIntoView = scrollIntoView
})

/** Where the page is, and a Back button, as a browser would have them. */
function Where() {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <output data-testid="where">{location.pathname + location.search + location.hash}</output>
      <button type="button" data-testid="back" onClick={() => navigate(-1)}>Test back</button>
    </>
  )
}

function draw(p: Person, entry = '/dashboard') {
  current = p
  const auth = {
    user: { id: p.id, email: `${p.id}@example.org` }, member: memberRow(p), session: null, role: p.role, loading: false, memberLoading: false,
    seats: p.seats ?? [], managedClubs: p.managedClubs ?? [], isBoardMember: (p.seats ?? []).length > 0 || p.role === 'lca_admin',
    assuranceLevel: 'aal1', mfaRequired: false, impersonating: null,
    directedTournaments: p.directed ?? [], directedTournamentIds: (p.directed ?? []).map((t) => t.id),
  } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes><Route path="/dashboard" element={<><DashboardPage /><Where /></>} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

const tablist = () => screen.findByRole('tablist', { name: 'My LCA' }, { timeout: 5000 })
const tabNames = async () => within(await tablist()).getAllByRole('tab').map((t) => t.firstChild?.textContent)
const selected = () => screen.getAllByRole('tab').find((t) => t.getAttribute('aria-selected') === 'true')!
const where = () => screen.getByTestId('where').textContent
const tab = (name: string) => screen.getAllByRole('tab').find((t) => t.firstChild?.textContent === name)!

describe('the tabs each person is shown, in order', () => {
  it.each([
    ['a regular member', person({ role: 'member' }), ['Overview', 'Profile', 'Membership', 'Registrations', 'Security', 'Support']],
    ['an LCA admin', person({ role: 'lca_admin' }), ['Overview', 'Admin', 'Profile', 'Membership', 'Registrations', 'Security', 'Support']],
    ['an officer', person({ role: 'lca_officer', seats: [SEAT] }), ['Overview', 'Admin', 'Board', 'Profile', 'Membership', 'Registrations', 'Security', 'Support']],
    ['a regional representative', person({ role: 'member', seats: [REGION_SEAT], managedClubs: CLUBS }),
      ['Overview', 'Board', 'My region', 'Profile', 'Membership', 'Registrations', 'Security', 'Support']],
    ['a tournament director', person({ role: 'tournament_director', directed: [{ id: 't-9', name: 'Sample Fall Open', date: '2027-03-06' }] }),
      ['Overview', 'Tournaments', 'Profile', 'Membership', 'Registrations', 'Security', 'Support']],
    ['a club manager', person({ role: 'club_rep', clubId: 'club-a' }), ['Overview', 'My club', 'Profile', 'Membership', 'Registrations', 'Security', 'Support']],
    ['the Media manager', person({ role: 'member', seats: [{ ...SEAT, slug: 'media-manager', role: 'Media Manager' }], mediaManager: true }),
      ['Overview', 'Board', 'Mail', 'Profile', 'Membership', 'Registrations', 'Security', 'Support']],
    ['a parent', person({ role: 'member', children: [{ id: 'c-1', full_name: 'Child One' }] }),
      ['Overview', 'Profile', 'Membership', 'Registrations', 'Family', 'Security', 'Support']],
    ['a person with several roles', person({ role: 'club_rep', clubId: 'club-a', seats: [REGION_SEAT], managedClubs: CLUBS, directed: [{ id: 't-9', name: 'Sample Fall Open', date: '2027-03-06' }], children: [{ id: 'c-1', full_name: 'Child One' }] }),
      ['Overview', 'Board', 'My region', 'Tournaments', 'My club', 'Profile', 'Membership', 'Registrations', 'Family', 'Security', 'Support']],
  ] as const)('%s', async (_name, p, names) => {
    draw(p)
    await waitFor(async () => expect(await tabNames()).toEqual(names))
    expect(selected().textContent).toBe('Overview')
  })
})

describe('Overview', () => {
  it('opens first, with Needs your attention and the upcoming registrations', async () => {
    draw(person({ role: 'member' }))
    await tablist()
    const panel = screen.getByRole('tabpanel', { name: 'Overview' })
    expect(within(panel).getByRole('heading', { level: 2, name: 'Needs your attention' })).toBeTruthy()
    expect(within(panel).getByText('Nothing needs your attention right now.')).toBeTruthy()
    expect(within(panel).getByRole('heading', { level: 2, name: 'Upcoming registrations' })).toBeTruthy()
    expect(panel.textContent).toContain('Sample Winter Open')
    // The other tabs' blocks are not drawn.
    expect(screen.queryByRole('heading', { level: 2, name: 'Profile' })).toBeNull()
    expect(screen.queryByRole('heading', { level: 2, name: 'Security' })).toBeNull()
  })

  it('lists what waits, each linked to its tab, with the count on that tab in words a screen reader hears', async () => {
    tickets = [
      { id: 'tk-1', subject: 'Sample question', status: 'answered', created_at: '2026-12-01 10:00:00', updated_at: '2026-12-02 10:00:00', message_count: 2, last_message: 'Thanks' },
      { id: 'tk-2', subject: 'Another', status: 'resolved', created_at: '2026-11-01 10:00:00', updated_at: '2026-11-02 10:00:00', message_count: 1, last_message: 'Done' },
    ]
    draw(person({ role: 'member', membershipStatus: 'expired', membershipExpiry: '2026-11-30' }))
    await tablist()
    const list = await screen.findByRole('region', { name: 'Needs your attention' })
    await waitFor(() => expect(within(list).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Your LCA membership has ended', '/dashboard?tab=membership'],
      ['1 support ticket answered and waiting on you', '/dashboard?tab=support'],
    ]))
    expect(screen.getByRole('tab', { name: 'Support, 1 support ticket answered and waiting on you' })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Membership, Your LCA membership has ended' })).toBeTruthy()
    // A number on Support, a dot on Membership, each for the eye alone.
    expect(tab('Support').querySelector('[data-slot="tab-count"]')?.textContent).toBe('1')
    expect(tab('Support').querySelector('[data-slot="tab-count"]')?.getAttribute('aria-hidden')).toBe('true')
    expect(tab('Membership').querySelector('[data-slot="tab-dot"]')?.getAttribute('aria-hidden')).toBe('true')
    expect(tab('Profile').querySelector('[data-slot="tab-count"], [data-slot="tab-dot"]')).toBeNull()
  })

  it('keeps Your tools on Overview with mailOnePage on', async () => {
    flags.mailOnePage = true
    draw(person({ role: 'lca_admin' }))
    await tablist()
    expect(await screen.findByRole('heading', { level: 2, name: /Your tools/ })).toBeTruthy()
  })

  it('keeps the tools card on Overview for an LCA auditor, whose role has no tab of its own', async () => {
    draw(person({ role: 'lca_auditor' }))
    await tablist()
    expect(screen.getByRole('heading', { level: 2, name: 'LCA Auditor tools' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open workspace' }).getAttribute('href')).toBe('/workspace')
  })
})

describe('the open tab is in the address', () => {
  it('opens the tab a click names, writes it into the address, and Back returns to the tab before', async () => {
    draw(person({ role: 'member' }))
    await tablist()
    fireEvent.click(tab('Membership'))
    expect(where()).toBe('/dashboard?tab=membership')
    expect(selected().textContent).toBe('Membership')
    expect(screen.getByRole('tabpanel', { name: 'Membership' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'LCA membership' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'US Chess membership' })).toBeTruthy()

    fireEvent.click(tab('Support'))
    expect(where()).toBe('/dashboard?tab=support')
    expect(screen.getByRole('heading', { level: 2, name: 'My Support Tickets' })).toBeTruthy()

    fireEvent.click(screen.getByTestId('back'))
    expect(where()).toBe('/dashboard?tab=membership')
    expect(selected().textContent).toBe('Membership')
    fireEvent.click(screen.getByTestId('back'))
    expect(where()).toBe('/dashboard')
    expect(selected().textContent).toBe('Overview')
  })

  it('opens the tab a shared link or a refresh names', async () => {
    draw(person({ role: 'member' }), '/dashboard?tab=security')
    await tablist()
    expect(selected().textContent).toBe('Security')
    expect(screen.getByRole('heading', { level: 2, name: 'Security' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Manage two-factor' })).toBeTruthy()
  })

  it('opens Overview for a tab the person does not have', async () => {
    draw(person({ role: 'member' }), '/dashboard?tab=admin')
    await tablist()
    expect(selected().textContent).toBe('Overview')
    expect(screen.queryByRole('link', { name: 'Admin Panel' })).toBeNull()
  })

  it('keeps the address\'s other parameters when a tab is opened', async () => {
    draw(person({ role: 'member' }), '/dashboard?family=setup')
    await tablist()
    fireEvent.click(tab('Registrations'))
    expect(where()).toBe('/dashboard?family=setup&tab=registrations')
    fireEvent.click(tab('Overview'))
    expect(where()).toBe('/dashboard?family=setup')
  })
})

describe('the old anchors still open the right part', () => {
  it('opens Profile for #profile and #email, and goes to the part', async () => {
    const scrolled: string[] = []
    const was = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function scrollIntoView() { scrolled.push((this as Element).id || (this as Element).getAttribute('role') || '') }
    try {
      draw(person({ role: 'member' }), '/dashboard#profile')
      await tablist()
      expect(selected().textContent).toBe('Profile')
      expect(document.getElementById('profile')).not.toBeNull()
      await waitFor(() => expect(scrolled).toContain('profile'))
      cleanup()
      draw(person({ role: 'member' }), '/dashboard#email')
      await tablist()
      expect(selected().textContent).toBe('Profile')
    } finally {
      Element.prototype.scrollIntoView = was
    }
  })

  it('opens the family card from the family plan\'s thank you page: Profile for an adult with no children yet, Family for a parent', async () => {
    // The family card scrolls itself into view for ?family=setup, which jsdom does not draw.
    Element.prototype.scrollIntoView = vi.fn()
    draw(person({ role: 'member' }), '/dashboard?family=setup#family')
    await tablist()
    expect(selected().textContent).toBe('Profile')
    expect(await screen.findByRole('heading', { level: 2, name: 'My family' })).toBeTruthy()
    cleanup()
    draw(person({ role: 'member', membershipType: 'family', children: [{ id: 'c-1', full_name: 'Child One' }] }), '/dashboard?family=setup#family')
    await tablist()
    expect(selected().textContent).toBe('Family')
    expect(await screen.findByRole('heading', { level: 2, name: 'My family' })).toBeTruthy()
  })

  it('opens My region for the clubs card\'s anchor, and Board for the Board photo\'s', async () => {
    draw(person({ role: 'member', seats: [REGION_SEAT], managedClubs: CLUBS }), '/dashboard#region-clubs')
    await tablist()
    expect(selected().textContent).toBe('My region')
    expect(screen.getByRole('heading', { level: 2, name: 'Clubs in your region' })).toBeTruthy()
    cleanup()
    draw(person({ role: 'member', seats: [SEAT] }), '/dashboard#board-photo-heading')
    await tablist()
    expect(selected().textContent).toBe('Board')
  })

  it('lets an anchor win over the tab named, as when an in-page link adds "#profile" to the Membership tab\'s address', async () => {
    draw(person({ role: 'member' }), '/dashboard?tab=membership#profile')
    await tablist()
    expect(selected().textContent).toBe('Profile')
  })
})

describe('the keys of the tab row', () => {
  it('is one stop in the Tab order, moves with the arrow keys and wraps, and goes to the ends with Home and End', async () => {
    draw(person({ role: 'member' }))
    await tablist()
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1, -1, -1, -1])
    tabs[0].focus()

    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' })
    await waitFor(() => expect(document.activeElement).toBe(tab('Profile')))
    expect(selected().textContent).toBe('Profile')
    expect(where()).toBe('/dashboard?tab=profile')
    expect(screen.getAllByRole('tab').map((t) => t.tabIndex)).toEqual([-1, 0, -1, -1, -1, -1])

    fireEvent.keyDown(tab('Profile'), { key: 'End' })
    await waitFor(() => expect(document.activeElement).toBe(tab('Support')))
    expect(selected().textContent).toBe('Support')

    fireEvent.keyDown(tab('Support'), { key: 'ArrowRight' })
    await waitFor(() => expect(document.activeElement).toBe(tab('Overview')))

    fireEvent.keyDown(tab('Overview'), { key: 'ArrowLeft' })
    await waitFor(() => expect(document.activeElement).toBe(tab('Support')))

    fireEvent.keyDown(tab('Support'), { key: 'Home' })
    await waitFor(() => expect(document.activeElement).toBe(tab('Overview')))
    expect(where()).toBe('/dashboard')
  })

  it('replaces the open tab in the history for a key press, so Back leaves the row as a click left it', async () => {
    draw(person({ role: 'member' }))
    await tablist()
    fireEvent.click(tab('Membership'))
    fireEvent.keyDown(tab('Membership'), { key: 'ArrowRight' })
    await waitFor(() => expect(selected().textContent).toBe('Registrations'))
    fireEvent.click(screen.getByTestId('back'))
    expect(where()).toBe('/dashboard')
  })

  it('ties each tab to its panel, and each tab is at least 44 pixels each way with a focus ring', async () => {
    draw(person({ role: 'member' }))
    await tablist()
    for (const t of screen.getAllByRole('tab')) {
      expect(t.className.split(' ')).toEqual(expect.arrayContaining(['min-h-11', 'min-w-11', 'focus-visible:ring-2']))
      expect(t.getAttribute('type')).toBe('button')
    }
    const panel = screen.getByRole('tabpanel')
    expect(tab('Overview').getAttribute('aria-controls')).toBe(panel.id)
    expect(panel.getAttribute('aria-labelledby')).toBe(tab('Overview').id)
  })
})

describe('each role\'s tab', () => {
  it('gives an LCA admin Admin, with the queues the code already counts and their count on the tab', async () => {
    answers = {
      '/api/workspace/region': {
        clubs: [], regions: [],
        thisMonth: { nextCheck: { day: '2027-01-04', date: 'Mon, Jan 4', time: '9:00 AM' }, checked: 0, notChecked: 0, inReview: 1 },
        clubRequests: [{ kind: 'suggest' }], repRequests: [{ id: 'rr-1' }],
      },
      '/api/admin/mail/announce-requests': { requests: [{ status: 'asked' }, { status: 'being_written' }] },
      '/api/admin/mail/not-delivered': { since: '2026-11-01 00:00:00', addresses: [{}, {}, {}], more: false, bounceRate: { bounces: 0, sent: 0, percent: null } },
    }
    draw(person({ role: 'lca_admin' }), '/dashboard?tab=admin')
    await tablist()
    const admin = await screen.findByRole('tab', {
      name: 'Admin, 2 club requests waiting for review; 1 region event waiting for approval; 1 request to announce an event waiting; 3 addresses on the Not delivered list',
    })
    expect(admin.querySelector('[data-slot="tab-count"]')?.textContent).toBe('7')
    const panel = screen.getByRole('tabpanel', { name: /^Admin/ })
    expect(within(panel).getByRole('link', { name: 'Admin Panel' }).getAttribute('href')).toBe('/admin')
    expect(within(panel).getByRole('link', { name: '2 club requests waiting for review' }).getAttribute('href')).toBe('/workspace/region')
    expect(within(panel).getByRole('link', { name: '3 addresses on the Not delivered list' }).getAttribute('href')).toBe('/admin/email')
    // An LCA admin's newsletter card is on Admin.
    expect(within(panel).getByRole('heading', { name: /newsletter/i })).toBeTruthy()
  })

  it('asks nothing new for a regular member', async () => {
    draw(person({ role: 'member' }))
    await tablist()
    await waitFor(() => expect(asked).toContain('/api/support'))
    expect(asked.filter((u) => /workspace\/region|announce-requests|not-delivered|tournament-creation/.test(u))).toEqual([])
  })

  it('gives an officer seat holder Board: the seats with the weekday, the Board inbox, and from Profile a link to it', async () => {
    draw(person({ role: 'member', seats: [SEAT] }), '/dashboard?tab=board')
    await tablist()
    const panel = screen.getByRole('tabpanel', { name: 'Board' })
    expect(within(panel).getByRole('region', { name: 'Your Board seat' }).textContent).toContain('Secretary, since Sat, Jan 10, 2026')
    expect(within(panel).getByRole('link', { name: 'Board inbox' }).getAttribute('href')).toBe('/board/inbox')
    fireEvent.click(tab('Profile'))
    const link = screen.getByRole('link', { name: 'Board tab' })
    expect(link.getAttribute('href')).toBe('/dashboard?tab=board')
    fireEvent.click(link)
    expect(selected().textContent).toBe('Board')
  })

  it('gives a regional representative My region, with what waits for review there and the clubs', async () => {
    answers = {
      '/api/workspace/region': {
        clubs: [], regions: [],
        thisMonth: { nextCheck: { day: '2027-01-04', date: 'Mon, Jan 4', time: '9:00 AM' }, checked: 0, notChecked: 0 },
        clubRequests: [{ kind: 'suggest' }],
      },
    }
    draw(person({ role: 'member', seats: [REGION_SEAT], managedClubs: CLUBS }), '/dashboard?tab=region')
    await tablist()
    expect(await screen.findByRole('tab', { name: 'My region, 1 club request waiting for review' })).toBeTruthy()
    const panel = screen.getByRole('tabpanel', { name: /^My region/ })
    expect(within(panel).getByRole('link', { name: '1 club request waiting for review' }).getAttribute('href')).toBe('/workspace/region')
    expect(within(panel).getByRole('heading', { level: 2, name: 'Clubs in your region' })).toBeTruthy()
    expect(within(panel).getByRole('link', { name: 'Open My region' }).getAttribute('href')).toBe('/workspace/region')
  })

  it('gives a tournament director Tournaments, each event with its weekday, and no New tournament while standingDirectors is off', async () => {
    draw(person({ role: 'tournament_director', directed: [{ id: 't-9', name: 'Sample Fall Open', date: '2027-03-06' }] }), '/dashboard?tab=tournaments')
    await tablist()
    const panel = screen.getByRole('tabpanel', { name: 'Tournaments' })
    expect(within(panel).getByRole('link', { name: 'Manage Sample Fall Open' }).getAttribute('href')).toBe('/admin/tournaments/t-9')
    expect(panel.textContent).toContain('Sat, Mar 6, 2027')
    expect(within(panel).getByRole('link', { name: 'Open workspace' }).getAttribute('href')).toBe('/workspace')
    expect(within(panel).queryByRole('link', { name: 'New tournament' })).toBeNull()
    expect(asked.filter((u) => u.includes('tournament-creation'))).toEqual([])
  })

  it('gives a club manager My club: the club page\'s editor, the workspace and New tournament, as a club rep has them', async () => {
    draw(person({ role: 'club_rep', clubId: 'club-a' }), '/dashboard?tab=club')
    await tablist()
    const panel = screen.getByRole('tabpanel', { name: 'My club' })
    expect(within(panel).getByRole('link', { name: 'Edit club page' }).getAttribute('href')).toBe('/admin/clubs/club-a')
    expect(within(panel).getByRole('link', { name: 'New tournament' }).getAttribute('href')).toBe('/workspace?tab=events')
    expect(panel.textContent).toContain('go to your regional representative and an LCA admin for review')
  })

  it('gives the Media manager Mail: Group email, News posts, Site banners and the newsletter card', async () => {
    draw(person({ role: 'member', seats: [{ ...SEAT, slug: 'media-manager', role: 'Media Manager' }], mediaManager: true }), '/dashboard?tab=mail')
    await waitFor(async () => expect(await tabNames()).toContain('Mail'))
    await waitFor(() => expect(selected().textContent).toBe('Mail'))
    const panel = screen.getByRole('tabpanel', { name: 'Mail' })
    expect(within(panel).getByRole('link', { name: 'Group email' }).getAttribute('href')).toBe('/admin/email')
    expect(within(panel).getByRole('link', { name: 'News posts' }).getAttribute('href')).toBe('/admin/news')
    expect(within(panel).getByRole('link', { name: 'Site banners' }).getAttribute('href')).toBe('/admin/announcements')
    expect(within(panel).getByRole('heading', { name: /newsletter/i })).toBeTruthy()
  })
})

describe('with dashboardTabs off', () => {
  it('is the one long page: no tab row, and every block drawn', async () => {
    flags.dashboardTabs = false
    draw(person({ role: 'member' }))
    await screen.findByRole('heading', { level: 2, name: 'Profile' }, { timeout: 5000 })
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.queryByRole('tabpanel')).toBeNull()
    for (const name of ['Profile', 'LCA membership', 'US Chess membership', 'Security', 'My Registrations', 'My Support Tickets']) {
      expect(screen.getByRole('heading', { level: 2, name }), name).toBeTruthy()
    }
    expect(screen.queryByRole('heading', { name: 'Needs your attention' })).toBeNull()
    expect(asked.filter((u) => /workspace\/region|announce-requests|not-delivered/.test(u))).toEqual([])
  })
})
