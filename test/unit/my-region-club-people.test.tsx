// @vitest-environment jsdom
//
// A club in My region (src/pages/MyRegionClubPage.tsx) with the people who
// run the club (decision 19): with the club pages on, a fourth tab, People
// who run the club, after News, draws the keepers' panel from the club's
// answer, and what the region's representative adds there joins the list;
// with them off the page keeps its three tabs and ?tab=people opens
// Listing. The calls are mocked where the page imports them, and the
// editor is stood in for. Every name and club here is made up.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ newClubs: false, newLook: false, clubKeepers: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: new Proxy(real.FEATURES, {
      get: (target, key) => (typeof key === 'string' && key in flags ? flags[key as keyof typeof flags] : Reflect.get(target, key)),
    }),
  }
})
const api = vi.hoisted(() => ({
  adminGetClub: vi.fn(),
  adminGetClubNews: vi.fn(),
  adminAddClubOfficer: vi.fn(),
  adminRemoveClubOfficer: vi.fn(),
  findClubPeopleCandidates: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
vi.mock('@/areas/clubs/components/ClubEditor', () => ({ ClubEditor: () => null }))

const { MyRegionClubPage } = await import('@/pages/MyRegionClubPage')

const ID = 'example-chess-club'
const CLUB = {
  id: ID, name: 'Example Chess Club', city: 'Example City', location: null, description: null, meeting_schedule: null,
  contact_email: 'club@example.org', created_at: '2026-01-03 18:00:00', color: '#1f4e79', image_url: null, region: 'Bayou Region',
  last_confirmed_at: null,
}
const PRESIDENT = { id: 'officer-1', member_id: 'm-one', role: 'Club President', full_name: 'Player One' }
const COACH = { id: 'officer-2', member_id: 'm-two', role: 'Club Coach', full_name: 'Player Two' }

function representative(): AuthContextValue {
  const member = { id: 'm-holder', email: 'holder@example.org', full_name: 'Region Holder One', role: 'member', club_id: null }
  return {
    user: { id: member.id, email: member.email }, member, session: null, role: 'member', loading: false, memberLoading: false,
    seats: [], managedClubs: [{ id: ID, name: CLUB.name }], isBoardMember: true, assuranceLevel: 'aal1', mfaRequired: false,
    directedTournaments: [], directedTournamentIds: [],
  } as unknown as AuthContextValue
}

async function open(search: string) {
  render(
    <AuthContext.Provider value={representative()}>
      <MemoryRouter initialEntries={[`/workspace/region/clubs/${ID}${search}`]}>
        <Routes><Route path="/workspace/region/clubs/:id" element={<MyRegionClubPage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByRole('heading', { level: 1, name: 'Example Chess Club' })
}

const tabNames = () => screen.getAllByRole('button').filter((b) => b.className.includes('border-b-2')).map((b) => b.textContent)

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  api.adminGetClub.mockResolvedValue({ club: CLUB, officers: [PRESIDENT], rosterKeptBack: true, tournaments: [] })
  api.adminGetClubNews.mockResolvedValue([])
  flags.newClubs = false
  flags.newLook = false
})
afterEach(cleanup)

describe('the people who run the club on a club in My region', () => {
  it('with the club pages on, draws the tab after News and the panel from the club\'s answer, and adds a person to it', async () => {
    flags.newClubs = true
    flags.newLook = true
    api.findClubPeopleCandidates.mockResolvedValue([{ id: 'm-two', full_name: 'Player Two' }])
    api.adminAddClubOfficer.mockResolvedValue([PRESIDENT, COACH])
    await open('?tab=people')
    expect(tabNames()).toEqual(['Listing', 'News', 'People who run the club', 'Events'])
    expect(screen.getByRole('button', { name: 'People who run the club' }).getAttribute('aria-current')).toBe('true')
    expect(screen.getByRole('button', { name: 'Remove Player One, Club President' })).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'player t' } })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Player Two' })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Player Two' }))
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'Club Coach' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Add' })) })
    expect(api.adminAddClubOfficer).toHaveBeenCalledWith(ID, { memberId: 'm-two', title: 'Club Coach' })
    expect(screen.getByRole('button', { name: 'Remove Player Two, Club Coach' })).toBeTruthy()
    expect(document.body.textContent).not.toContain('@example.org')
  })

  it('with the club pages off, keeps the three tabs and opens Listing at ?tab=people', async () => {
    await open('?tab=people')
    expect(tabNames()).toEqual(['Listing', 'News', 'Events'])
    expect(screen.getByRole('button', { name: 'Listing' }).getAttribute('aria-current')).toBe('true')
    expect(screen.queryByRole('heading', { name: 'People who run the club' })).toBeNull()
  })
})
