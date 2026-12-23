// @vitest-environment jsdom
//
// The pages for an LCA Observer who creates tournaments (decision 18),
// behind standingDirectors. With the switch on and the creation answer
// giving the Observer the standing director's grant:
// - Admin > Tournaments shows New tournament, reads the list signed in and
//   keeps today's listed events with the Observer's own drafts and the
//   drafts they direct, no one else's, and offers no Directors button, as a
//   standing director names no directors;
// - the manage page opens editable on an event the Observer directs, and
//   stays view-only, with its note, on every other event.
// With the switch off, or with no grant, the section is today's: no New
// tournament. An lca_officer is answered no grant and gets none either. The
// real pages run through the real client, with fetch stubbed.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import './fixtures/storedSession'

const flags = vi.hoisted(() => ({ standingDirectors: true }))
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-observer' } } }) } },
}))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (key === 'standingDirectors' ? flags.standingDirectors : Reflect.get(target, key)),
    }),
  }
})

const { AdminPage } = await import('@/pages/AdminPage')
const { TournamentManagePage } = await import('@/pages/TournamentManagePage')

const CREATION = '/api/me/tournament-creation'
const OBSERVER_ID = 'm-obs'
const STANDING_ANSWER = { grant: 'standing_director', canCreate: true, canChargeFees: true, clubId: null }
const NO_GRANT = { grant: 'none', canCreate: false, canChargeFees: false, clubId: null }

/** One row of the list as GET /api/tournaments answers it. */
function event(id: string, name: string, over: Record<string, unknown> = {}) {
  return { id, name, date: '2026-12-12', location: 'Baton Rouge, LA', rounds: 5, status: 'upcoming', is_visible: 1, club_id: null, club_name: null, ...over }
}

const OWN = event('t-own', 'Sample Winter Open', { is_visible: 0, created_by: OBSERVER_ID })
const DIRECTED = event('t-directed', 'Sample Spring Open', { is_visible: 0, created_by: 'm-admin' })
const LISTED = event('t-listed', 'Sample Summer Open', { created_by: 'm-admin' })
const OTHER_DRAFT = event('t-other', 'Sample Club Quads', { is_visible: 0, created_by: 'm-rep', club_id: 'club-s', club_name: 'Sample Chess Club' })

interface Seen {
  url: string
  method: string
  headers: Record<string, string>
}
let seen: Seen[] = []
let answers: Record<string, { status: number; body: unknown }> = {}

beforeEach(() => {
  flags.standingDirectors = true
  seen = []
  answers = {
    'GET /api/tournaments': { status: 200, body: { tournaments: [OWN, DIRECTED, LISTED, OTHER_DRAFT] } },
    'GET /api/clubs': { status: 200, body: { clubs: [{ id: 'club-s', name: 'Sample Chess Club', color: null }] } },
    [`GET ${CREATION}`]: { status: 200, body: STANDING_ANSWER },
  }
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    seen.push({ url, method, headers: (init?.headers ?? {}) as Record<string, string> })
    const answer = answers[`${method} ${url.split('?')[0]}`] ?? { status: 404, body: { error: 'Not found' } }
    return new Response(JSON.stringify(answer.body), { status: answer.status })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const requestsTo = (path: string) => seen.filter((s) => s.url.split('?')[0] === path)

function authFor(role: string, id: string, directed: string[]): AuthContextValue {
  const member = { id, role, club_id: null, full_name: 'Player One' }
  return {
    user: { id }, member, session: null, role, loading: false, memberLoading: false,
    seats: [], directedTournamentIds: directed, directedTournaments: [], refreshMember: async () => {},
  } as unknown as AuthContextValue
}

async function openTournaments(role = 'lca_observer', directed: string[] = ['t-own', 't-directed']) {
  render(
    <AuthContext.Provider value={authFor(role, OBSERVER_ID, directed)}>
      <MemoryRouter initialEntries={['/admin/tournaments']}>
        <Routes>
          <Route path="/admin/:section" element={<AdminPage />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByText(/Tournaments · \d+ current/)
}

const newTournament = () => screen.queryByRole('button', { name: /New tournament/ })

describe('Admin > Tournaments for an Observer who creates (decision 18)', () => {
  it('shows New tournament, and no Directors button on any event', async () => {
    await openTournaments()
    expect(newTournament()).not.toBeNull()
    expect(screen.queryByRole('button', { name: /Directors/ })).toBeNull()
    // The view-only section keeps no club picker on the rows.
    expect(screen.queryByText('LCA (no club)')).toBeNull()
  })

  it('reads the list signed in, and lists the listed events, their own draft and the draft they direct, and no one else\'s draft', async () => {
    await openTournaments()
    const list = requestsTo('/api/tournaments')
    expect(list).toHaveLength(1)
    expect(list[0].headers.Authorization).toBe('Bearer tok-observer')
    expect(screen.getByText('Sample Winter Open')).toBeTruthy()
    expect(screen.getByText('Sample Spring Open')).toBeTruthy()
    expect(screen.getByText('Sample Summer Open')).toBeTruthy()
    expect(screen.queryByText('Sample Club Quads')).toBeNull()
    const own = screen.getByText('Sample Winter Open').closest('.rounded-xl') as HTMLElement
    expect(within(own).getByText('Draft')).toBeTruthy()
  })

  it('shows no New tournament when the answer gives no grant, as while the server switch is off', async () => {
    answers[`GET ${CREATION}`] = { status: 200, body: NO_GRANT }
    await openTournaments()
    expect(newTournament()).toBeNull()
  })

  it('shows an LCA officer no New tournament: the answer gives the officer no grant', async () => {
    answers[`GET ${CREATION}`] = { status: 200, body: NO_GRANT }
    await openTournaments('lca_officer', [])
    expect(newTournament()).toBeNull()
  })

  it('with the switch off, asks nothing about creation and shows no New tournament', async () => {
    flags.standingDirectors = false
    await openTournaments()
    expect(requestsTo(CREATION)).toHaveLength(0)
    expect(newTournament()).toBeNull()
  })
})

// ── The manage page ──────────────────────────────────────────────────────────

const VIEW_ONLY = /^View only: you can see everything about this event/

function managed(id: string, over: Record<string, unknown> = {}) {
  return {
    id, name: 'Sample Winter Open', location: 'Baton Rouge, LA', venue: null, date: '2026-12-12', end_date: null,
    entry_fee: 0, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
    member_discount: 0, requires_lca_membership: 1,
    sections: [], rounds: 3, max_players: null, status: 'upcoming', description: null, registration_deadline: null,
    club_id: null, created_by: OBSERVER_ID, created_at: '2026-11-05 18:00:00', registration_status: 'draft', registration_opens_at: null,
    is_rated: 1, is_visible: 0, round_schedule: [], registration_closes_at: null, custom_details: [], time_control: null,
    registration_url: null, eligibility: null, organizer: null, accelerated: 0, keep_apart: 'family',
    report_settings: null, is_state_championship: 0, review_notified_at: null, club_name: null, club_color: null, ...over,
  }
}

async function openManage(id: string, directed: string[], over: Record<string, unknown> = {}) {
  answers[`GET /api/admin/tournaments/${id}/manage`] = { status: 200, body: { tournament: managed(id, over), roster: [], games: [], standings: [], prizes: [], directors: [] } }
  const auth = authFor('lca_observer', OBSERVER_ID, directed)
  answers['GET /api/me'] = { status: 200, body: { member: auth.member, registrations: [], directedTournaments: [] } }
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[`/admin/tournaments/${id}?tab=details`]}>
        <Routes>
          <Route path="/admin/tournaments/:id" element={<TournamentManagePage />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByRole('heading', { name: /Sample Winter Open/ })
  await waitFor(() => expect(requestsTo('/api/me')).toHaveLength(1))
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)) })
}

const nameDisabled = () => (screen.getByLabelText('Tournament name') as HTMLInputElement).matches(':disabled')

describe('the manage page for an Observer who creates (decision 18)', () => {
  it('opens editable, with no View only note, on the event they direct', async () => {
    await openManage('t-own', ['t-own'])
    expect(nameDisabled()).toBe(false)
    expect(screen.queryByText(VIEW_ONLY)).toBeNull()
  })

  it('stays view-only, with its note, on an event they do not direct', async () => {
    await openManage('t-listed', ['t-own'], { created_by: 'm-admin', is_visible: 1 })
    expect(nameDisabled()).toBe(true)
    expect(screen.getByText(VIEW_ONLY)).toBeTruthy()
  })

  it('stays view-only on their own event once they no longer direct it', async () => {
    await openManage('t-own', [])
    expect(nameDisabled()).toBe(true)
    expect(screen.getByText(VIEW_ONLY)).toBeTruthy()
  })
})
