// @vitest-environment jsdom
//
// My LCA with dashboardRail (decision 126, step 5), the review fixes, drawn by the real page with fetch stubbed:
// the switch off asks for no role read, the counts on the rail path with the tabs switch off, Announce an event
// (its rows, its count, a failed read, no events), the tools that stay reachable, the Email panel's own list, the
// guest regional seat's words, the Board page entry note and the focus. No request leaves the test.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({
  dashboardTabs: false, dashboardRail: true, mailOnePage: false, mailAsk: false, mailPage: false, mailTools: false, clubKeepers: false,
}))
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
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-rail' } } }) } },
}))

const { DashboardPage } = await import('@/pages/DashboardPage')

const ME = {
  id: 'm-rv-1', email: 'm-rv-1@example.org', full_name: 'Sample Person', first_name: 'Sample', last_name: 'Person', uscf_id: null, uscf_rating: null,
  uscf_rating_updated_at: null, membership_status: 'active', membership_expiry: '2027-12-31', membership_type: 'adult', guardian_id: null,
  uscf_expiration: null, club_id: null, created_at: '2025-01-04 18:00:00', role: 'member',
}

let calls: string[] = []
let announce: { status: number; body: unknown } = { status: 200, body: { events: [] } }
let announceFailures = 0
let mediaManager = false
let mediaDelay = 0

const EVENT = { eventId: 'e-1', eventName: 'Sample Open', startDate: '2099-02-01', state: 'none', askedAt: null, sentCount: null, sentAt: null, canAsk: true }

beforeEach(() => {
  Object.assign(flags, { dashboardTabs: false, dashboardRail: true, mailOnePage: false, mailAsk: false, mailPage: false, mailTools: false, clubKeepers: false })
  calls = []
  announce = { status: 200, body: { events: [] } }
  announceFailures = 0
  mediaManager = false
  mediaDelay = 0
  Element.prototype.scrollIntoView = vi.fn()
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('min-width: 768px'),
    media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false, onchange: null,
  }))
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    calls.push(url)
    const path = url.split('?')[0]
    const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
    if (path === '/api/me') return reply(200, { member: ME, registrations: [], directedTournaments: [], children: [] })
    if (path === '/api/support') return reply(200, { tickets: [] })
    if (path === '/api/me/children') return reply(200, { children: [] })
    if (path === '/api/me/media-manager') {
      if (mediaDelay) await new Promise((r) => setTimeout(r, mediaDelay))
      return reply(200, { mediaManager, secondFactor: false })
    }
    if (url === '/api/admin/mail/announce-requests?mine=1') {
      if (announceFailures > 0) { announceFailures -= 1; return reply(500, { error: 'down' }) }
      return reply(announce.status, announce.body)
    }
    if (path === '/api/admin/mail/announce-requests') return reply(200, { requests: [{ status: 'asked' }, { status: 'asked' }] })
    if (path === '/api/workspace/region') return reply(200, { clubRequests: [{}, {}, {}], repRequests: [], thisMonth: { inReview: 1 } })
    if (path === '/api/admin/mail/not-delivered') return reply(200, { addresses: [{}, {}, {}] })
    return reply(404, { error: 'Not found' })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function draw(entry = '/dashboard', as: Record<string, unknown> = {}) {
  const auth = {
    user: { id: ME.id, email: ME.email }, member: ME, session: null, role: 'member', loading: false, memberLoading: false, seats: [], managedClubs: [],
    isBoardMember: false, assuranceLevel: 'aal1', mfaRequired: false, impersonating: null, directedTournaments: [], directedTournamentIds: [], ...as,
  } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes><Route path="/dashboard" element={<DashboardPage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}
const rail = () => screen.findByRole('navigation', { name: 'My LCA sections' }, { timeout: 5000 })

const admin = { role: 'lca_admin', member: { ...ME, role: 'lca_admin' } }
const director = { role: 'tournament_director', member: { ...ME, role: 'tournament_director' }, directedTournaments: [{ id: 't-9', name: 'Sample Open', date: '2099-02-01' }] }
const seat = { id: 's-1', category: 'regional_rep', role: 'Regional Rep', started_at: '2025-01-01' }

describe('the switch off', () => {
  // The caller who may ask with the switch on is a director of an event (or a club rep with a club); an LCA admin never asks.
  it('asks for none of announce-requests?mine=1, My region or Not delivered, for a director who would be asked with it on', async () => {
    Object.assign(flags, { dashboardRail: false, dashboardTabs: false, mailOnePage: false, mailAsk: true, mailPage: true, mailTools: true, clubKeepers: true })
    draw('/dashboard', director)
    await screen.findByRole('heading', { level: 1, name: 'My LCA' })
    await waitFor(() => expect(calls).toContain('/api/me'))
    await new Promise((r) => setTimeout(r, 50))
    expect(calls.some((c) => c.includes('announce-requests?mine=1'))).toBe(false)
    expect(calls.some((c) => c.includes('/api/workspace/region'))).toBe(false)
    expect(calls.some((c) => c.includes('not-delivered'))).toBe(false)
  })

  it('asks for announce-requests?mine=1 for a club rep with a club when the rail is on', async () => {
    Object.assign(flags, { mailOnePage: true, mailAsk: true })
    draw('/dashboard?tab=announce', { role: 'club_rep', member: { ...ME, role: 'club_rep', club_id: 'c-1' } })
    await rail()
    await waitFor(() => expect(calls.some((c) => c.includes('announce-requests?mine=1'))).toBe(true))
  })
})

describe('the counts on the rail path, with the tabs switch off', () => {
  it('draws the review count of Waiting for an admin and the Email count the panel lists', async () => {
    Object.assign(flags, { mailPage: true, mailAsk: true, mailTools: true, clubKeepers: true })
    draw('/dashboard', admin)
    await rail()
    expect(await screen.findByRole('link', { name: 'Waiting for an admin, 4 waiting' })).toBeTruthy()
    expect(await screen.findByRole('link', { name: 'Email, 5 waiting' })).toBeTruthy()
  })

  it('lists the announce requests and the addresses under Email, and not under Waiting for an admin', async () => {
    Object.assign(flags, { mailPage: true, mailAsk: true, mailTools: true, clubKeepers: true })
    draw('/dashboard?tab=email', admin)
    await rail()
    expect(await screen.findByText('2 requests to announce an event waiting')).toBeTruthy()
    expect(screen.getByText('3 addresses on the Not delivered list')).toBeTruthy()
    cleanup()
    draw('/dashboard?tab=admin', admin)
    expect(await screen.findByText('3 club requests waiting for review')).toBeTruthy()
    expect(screen.queryByText('2 requests to announce an event waiting')).toBeNull()
    expect(screen.queryByText('3 addresses on the Not delivered list')).toBeNull()
  })
})

describe('the Mail item for the Media manager', () => {
  it('no longer lists Not delivered, which the Email item holds', async () => {
    Object.assign(flags, { mailPage: true })
    mediaManager = true
    const mm = { ...ME, id: 'm-mm-1', email: 'm-mm-1@example.org' }
    draw('/dashboard?tab=mail', { role: 'member', seats: [seat], member: mm, user: { id: mm.id, email: mm.email }, isBoardMember: true })
    await rail()
    await screen.findByRole('heading', { level: 2, name: 'Mail tools' }, { timeout: 5000 })
    expect(document.body.textContent).not.toContain('Not delivered')
  })
})

describe('Announce an event', () => {
  beforeEach(() => Object.assign(flags, { mailOnePage: true, mailAsk: true }))

  it('lists the events that can be announced and counts them', async () => {
    announce = { status: 200, body: { events: [EVENT, { ...EVENT, eventId: 'e-2', eventName: 'Second Open', canAsk: false, state: 'asked', askedAt: '2026-12-07 10:00:00' }] } }
    draw('/dashboard?tab=announce', director)
    await rail()
    expect(await screen.findByRole('link', { name: 'Ask LCA to announce Sample Open' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ask LCA to announce Second Open' })).toBeTruthy()
    expect(await screen.findByRole('link', { name: 'Announce an event, 1 waiting' })).toBeTruthy()
  })

  it('counts no finished event, and asks to announce none', async () => {
    announce = { status: 200, body: { events: [EVENT] } }
    draw('/dashboard?tab=announce', { ...director, directedTournaments: [{ id: 'e-1', name: 'Sample Open', date: '2099-02-01', status: 'completed' }] })
    await rail()
    expect(await screen.findByRole('link', { name: 'Ask LCA to announce Sample Open' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Announce an event' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Events you direct' })).toBeTruthy()
  })

  it('says none can be announced for a person with events that cannot be', async () => {
    announce = { status: 200, body: { events: [{ ...EVENT, canAsk: false }] } }
    draw('/dashboard?tab=announce', director)
    expect(await screen.findByText('None of your events can be announced right now.')).toBeTruthy()
  })

  it('says it could not load when the read fails, and Try again asks again', async () => {
    announceFailures = 1
    announce = { status: 200, body: { events: [EVENT] } }
    draw('/dashboard?tab=announce', director)
    expect(await screen.findByText('We could not load your events.')).toBeTruthy()
    expect(screen.queryByText('Loading your events…')).toBeNull()
    expect(screen.getByRole('link', { name: 'Announce an event' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('link', { name: 'Ask LCA to announce Sample Open' })).toBeTruthy()
  })

  it('gives a standing director with no events no item, and asks for nothing', async () => {
    draw('/dashboard?tab=announce', { role: 'tournament_director', member: { ...ME, role: 'tournament_director' } })
    const nav = await rail()
    expect(nav.textContent).toContain('Events you direct')
    expect(nav.textContent).not.toContain('Announce an event')
    expect(screen.queryByText('Loading your events…')).toBeNull()
    expect(calls.some((c) => c.includes('announce-requests?mine=1'))).toBe(false)
  })
})

describe('tools that stay reachable', () => {
  it('draws the tools card on Home for an auditor with no seat', async () => {
    draw('/dashboard', { role: 'lca_auditor', member: { ...ME, role: 'lca_auditor' } })
    await rail()
    expect(await screen.findByRole('link', { name: /Open workspace/ })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: /tools/ })).toBeTruthy()
  })

  it('draws Your tools on Home, one level under the item\'s heading, with mailOnePage on', async () => {
    flags.mailOnePage = true
    draw('/dashboard', { role: 'lca_auditor', member: { ...ME, role: 'lca_auditor' } })
    await rail()
    expect(await screen.findByRole('heading', { level: 3, name: 'Your tools' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Workspace' }).getAttribute('href')).toBe('/workspace')
  })

  it('points a guest regional seat holder\'s Review queue and region row at Clubs in your region', async () => {
    flags.mailOnePage = true
    const guest = { role: 'member', member: { ...ME, role: 'guest' }, seats: [seat], managedClubs: [{ id: 'c-1', name: 'Sample Club' }] }
    draw('/dashboard?tab=review', guest)
    await rail()
    expect(await screen.findByRole('heading', { level: 2, name: 'Review queue' })).toBeTruthy()
    expect(document.body.textContent).not.toContain('listed below')
    const link = screen.getAllByRole('link', { name: 'Clubs in your region' }).find((a) => a.closest('section[aria-label="Waiting for your review"]'))
    expect(link?.getAttribute('href')).toBe('/dashboard?tab=clubs')
    cleanup()
    draw('/dashboard', guest)
    await rail()
    const tools = (await screen.findByRole('heading', { level: 3, name: 'Your tools' })).closest('section') as HTMLElement
    const row = Array.from(tools.querySelectorAll('a')).find((a) => a.getAttribute('href') === '/dashboard?tab=clubs')
    expect(row?.textContent).toBe('My region’s clubs')
    expect(tools.querySelector('a[href="#region-clubs"]')).toBeNull()
  })

  it('draws the tools card on Home for an auditor who holds a seat, with mailOnePage off', async () => {
    draw('/dashboard', { role: 'lca_auditor', member: { ...ME, role: 'lca_auditor' }, seats: [seat], isBoardMember: true })
    await rail()
    expect(await screen.findByRole('link', { name: /Open workspace/ })).toBeTruthy()
  })

  it('draws the tools card on Home for a club rep with no club who holds a seat, with mailOnePage off', async () => {
    draw('/dashboard', { role: 'club_rep', member: { ...ME, role: 'club_rep' }, seats: [seat], isBoardMember: true })
    await rail()
    expect(await screen.findByRole('link', { name: /Open workspace/ })).toBeTruthy()
  })

  it('draws the tools card once, not twice, for a director whose Events item holds the link', async () => {
    draw('/dashboard', director)
    await rail()
    expect(screen.queryByRole('heading', { level: 3, name: /tools/ })).toBeNull()
  })

  it('makes one announce-requests?mine=1 read on Home with Your tools, not two', async () => {
    Object.assign(flags, { mailOnePage: true, mailAsk: true })
    announce = { status: 200, body: { events: [EVENT] } }
    draw('/dashboard', director)
    await rail()
    await waitFor(() => expect(screen.getAllByRole('link', { name: /Sample Open/ }).length).toBeGreaterThan(0))
    expect(calls.filter((c) => c.includes('announce-requests?mine=1')).length).toBe(1)
  })
})

describe('the Board page entry note and the focus', () => {
  const holder = { role: 'member', seats: [seat], member: ME, isBoardMember: true }

  it('names Board page entry when that item is there', async () => {
    draw('/dashboard?tab=profile', holder)
    await rail()
    const first = await screen.findByText(/You hold a seat on the LCA Board/)
    expect(first.querySelector('a')?.textContent).toBe('Board page entry')
  })

  it('moves the focus to the new item\'s heading when the Profile note\'s link changes the item', async () => {
    draw('/dashboard?tab=profile', holder)
    await rail()
    const note = await screen.findByText(/You hold a seat on the LCA Board/)
    fireEvent.click(note.querySelector('a') as HTMLAnchorElement)
    const heading = await screen.findByRole('heading', { level: 2, name: 'Board page entry' })
    await waitFor(() => expect(document.activeElement).toBe(heading))
  })

  it('leaves the focus alone when the person\'s items arrive late', async () => {
    Object.assign(flags, { mailPage: true })
    mediaManager = true
    mediaDelay = 150
    const late = { ...ME, id: 'm-late-1', email: 'm-late-1@example.org' }
    draw('/dashboard?tab=email', { role: 'member', seats: [seat], member: late, user: { id: late.id, email: late.email }, isBoardMember: true })
    await rail()
    expect(screen.getByRole('heading', { level: 2, name: 'Home' })).toBeTruthy()
    const heading = await screen.findByRole('heading', { level: 2, name: 'Email' }, { timeout: 5000 })
    await new Promise((r) => setTimeout(r, 50))
    expect(document.activeElement).not.toBe(heading)
  })

  it('draws one line saying what Board page entry is for, even when nothing else draws', async () => {
    draw('/dashboard?tab=entry', holder)
    await rail()
    expect(await screen.findByText(/Your photo and bio for the Board page\./)).toBeTruthy()
  })

  it('leaves the focus alone on the first draw', async () => {
    draw('/dashboard?tab=profile', holder)
    await rail()
    const heading = await screen.findByRole('heading', { level: 2, name: 'Profile' })
    expect(document.activeElement).not.toBe(heading)
  })
})
