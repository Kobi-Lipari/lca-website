// test/unit/club-request-add-club.test.tsx
// @vitest-environment jsdom
//
// Add the club, on a suggested club in My region: the link carries what the person typed to Admin's Clubs page, and
// the New club form there opens with it filled in, so an admin does not type the club's name, city and region again.
//
// - newClubStart reads a row: the name, the place as the city unless a ZIP code was typed, the region or none;
// - readNewClubStart reads what a link handed over, and nothing it cannot read;
// - the link on a row hands the row's values on, at the same address as before;
// - the Clubs page opens the form filled in for an admin, opens nothing with no hand-over, and shows no form to
//   someone who can only look.
// Every club, person and address is made up.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MemberRole } from '@/areas/admin/roles'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { AuthContext } from '@/contexts/auth-context'
import type { ClubRequestRow } from '@domain/contracts'
import { newClubStart, readNewClubStart } from '@/areas/clubs/newClubStart'
import { ClubRequestRows } from '@/areas/clubs/components/ClubRequestRows'

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-session-token' } } }) } },
}))
const api = vi.hoisted(() => ({ getClubs: vi.fn(), adminCreateClub: vi.fn() }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { AdminPage } = await import('@/pages/AdminPage')

const row: ClubRequestRow = {
  id: 7, kind: 'new_club', clubName: ' Example Pawns Club ', place: 'Sulphur', message: 'Mondays at 6:30 PM.',
  name: 'Player Three', email: 'player.three@example.org', region: 'Lake Charles / Southwestern', ageDays: 2,
}

function who(role: MemberRole): AuthContextValue {
  return { role, seats: [], assuranceLevel: 'aal2', member: { id: 'admin-sample', email: 'admin@example.org' }, managedClubs: [] } as unknown as AuthContextValue
}

/** What the visit holds now, as the router has it. */
function Held() {
  return <p data-testid="held">{JSON.stringify(useLocation().state)}</p>
}

async function drawClubs(state: unknown, role: MemberRole = 'lca_admin') {
  await act(async () => {
    render(
      <AuthContext.Provider value={who(role)}>
        <MemoryRouter initialEntries={[{ pathname: '/admin/clubs', state }]}>
          <Held />
          <Routes>
            <Route path="/admin/:section" element={<AdminPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )
  })
  await screen.findByRole('searchbox', { name: 'Search clubs by name or city' })
}

beforeEach(() => {
  for (const mock of Object.values(api)) mock.mockReset()
  api.getClubs.mockResolvedValue([])
})
afterEach(() => cleanup())

describe('what Add the club hands over', () => {
  it('is the club\'s name, the place as the city and the region found', () => {
    expect(newClubStart(row)).toEqual({ name: 'Example Pawns Club', city: 'Sulphur', region: 'Lake Charles / Southwestern' })
  })

  it('leaves the city empty for a ZIP code, and the region empty when none was found or it is not a region', () => {
    expect(newClubStart({ ...row, place: '70601' }).city).toBe('')
    expect(newClubStart({ ...row, place: '70601-1234' }).city).toBe('')
    expect(newClubStart({ ...row, region: null }).region).toBe('')
    expect(newClubStart({ ...row, region: 'Example Region' }).region).toBe('')
  })

  it('is read back only when it is whole', () => {
    const start = newClubStart(row)
    expect(readNewClubStart({ newClub: start })).toEqual(start)
    expect(readNewClubStart({ newClub: { ...start, region: 'Example Region' } })).toEqual({ ...start, region: '' })
    for (const state of [null, undefined, 'clubs', {}, { newClub: null }, { newClub: 'x' }, { newClub: { name: 'A' } }, { newClub: { name: 1, city: '', region: '' } }]) {
      expect(readNewClubStart(state)).toBeNull()
    }
  })
})

describe('the link on a row', () => {
  function Arrived() {
    const location = useLocation()
    return <p data-testid="arrived">{location.pathname} {JSON.stringify(location.state)}</p>
  }

  it('goes to Admin\'s Clubs page with the row\'s values', () => {
    render(
      <MemoryRouter initialEntries={['/workspace/region']}>
        <Routes>
          <Route path="/workspace/region" element={<ClubRequestRows rows={[row]} isAdmin onHandled={() => {}} />} />
          <Route path="/admin/clubs" element={<Arrived />} />
        </Routes>
      </MemoryRouter>,
    )
    const link = screen.getByRole('link', { name: /^Add the club:/ })
    expect(link.getAttribute('href')).toBe('/admin/clubs')
    fireEvent.click(link)
    expect(screen.getByTestId('arrived').textContent).toBe(`/admin/clubs ${JSON.stringify({ newClub: newClubStart(row) })}`)
  })
})

describe('Admin\'s Clubs page', () => {
  const field = (id: string) => document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null

  it('opens the New club form filled in when Add the club handed a club over, and creates that club', async () => {
    api.adminCreateClub.mockResolvedValue({ id: 'example-pawns-club' })
    await drawClubs({ newClub: newClubStart(row) })
    expect(field('nc-name')!.value).toBe('Example Pawns Club')
    expect(field('nc-city')!.value).toBe('Sulphur')
    expect(field('nc-region')!.value).toBe('Lake Charles / Southwestern')
    // Used once: the visit no longer holds it, so a reload opens the page as usual, and the form keeps its values.
    expect(screen.getByTestId('held').textContent).toBe('null')
    // The form is open, so the button that opens it is not drawn.
    expect(screen.queryByRole('button', { name: /New club/ })).toBeNull()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Create club' })) })
    expect(api.adminCreateClub).toHaveBeenCalledWith({ name: 'Example Pawns Club', city: 'Sulphur', region: 'Lake Charles / Southwestern' })
  })

  it('opens no form when nothing was handed over, or what was handed over cannot be read', async () => {
    for (const state of [null, { newClub: { name: 'Example Pawns Club' } }]) {
      await drawClubs(state)
      expect(field('nc-name')).toBeNull()
      expect(screen.getByRole('button', { name: /New club/ })).toBeTruthy()
      cleanup()
    }
  })

  it('shows no form to someone who can only look', async () => {
    await drawClubs({ newClub: newClubStart(row) }, 'lca_observer')
    expect(field('nc-name')).toBeNull()
    expect(screen.queryByRole('button', { name: /New club/ })).toBeNull()
  })
})
