// @vitest-environment jsdom
//
// The Workspace's My club tab when nobody is listed as running the club: the count of 0 says what it counts and
// names the club's rep, so it is not read as no one in charge. Every club and name is made up.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ newClubs: false, newLook: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (typeof key === 'string' && key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)),
    }),
  }
})
const api = vi.hoisted(() => ({ adminGetClub: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { WorkspacePage } = await import('@/pages/WorkspacePage')

const CLUB_ID = 'example-chess-club'
const CLUB = {
  id: CLUB_ID, name: 'Example Chess Club', city: 'Example City', location: 'Example Library', description: 'A made up club.',
  meeting_schedule: 'Tuesdays, 7:00 PM', contact_email: 'club@example.org', created_at: '2026-01-03 18:00:00', color: '#1f4e79',
  image_url: null, region: 'Bayou Region', latitude: null, longitude: null,
}
const EVENT = { id: 't1', name: 'Example Club Open', date: '2026-10-24', end_date: null, status: 'upcoming', is_visible: 1, registration_status: 'open' }

function authForRep(): AuthContextValue {
  const member = { id: 'm-rep', email: 'rep@example.org', full_name: 'Club Rep One', role: 'club_rep', club_id: CLUB_ID }
  return {
    user: { id: member.id, email: member.email }, member, session: null, role: 'club_rep', loading: false, memberLoading: false,
    seats: [], managedClubs: [], isBoardMember: false, assuranceLevel: 'aal2', mfaRequired: false,
    directedTournaments: [], directedTournamentIds: [],
  } as unknown as AuthContextValue
}

async function openMyClub(answer: Record<string, unknown>) {
  api.adminGetClub.mockResolvedValue(answer)
  render(
    <AuthContext.Provider value={authForRep()}>
      <MemoryRouter initialEntries={['/workspace']}>
        <Routes><Route path="/workspace" element={<WorkspacePage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByRole('heading', { level: 2, name: 'Example Chess Club' })
}

afterEach(cleanup)

describe('the Workspace with nobody listed', () => {
  it('says no one is listed yet and names the rep', async () => {
    flags.newClubs = true
    flags.newLook = true
    await openMyClub({ club: CLUB, officers: [], reps: [{ member_id: 'm-rep', full_name: 'Club Rep One' }], tournaments: [EVENT] })
    expect(screen.getByText(/No one is listed on your club/).textContent).toContain('The club rep is Club Rep One.')
  })
})
