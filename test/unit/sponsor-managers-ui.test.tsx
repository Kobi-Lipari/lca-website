// @vitest-environment jsdom
//
// Who is shown the sponsors' page (sponsors): an LCA admin, the President seat's holder and the Media manager seat's holder,
// and nobody else. The links and rows only draw the page; the server decides (test/integration/contracts/sponsor-managers.test.ts).
// Held here: the seat rule, the Your tools row, the Admin menu rows, and the route's guard. Every name is made up.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { homeGroups } from '@/areas/admin/adminGroups'
import { holdsSponsorSeat, type MemberRole } from '@/areas/admin/roles'
import { SPONSORS_HREF, yourToolsRows, type ToolsHolder } from '@/components/dashboard/yourTools'
import { FEATURES } from '@/lib/features'

const auth = vi.hoisted(() => ({ value: null as unknown }))
vi.mock('@/contexts/auth-context', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/contexts/auth-context')>()), useAuth: () => auth.value }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/areas/admin/useMediaManager', () => ({ useMediaManager: () => ({ asking: false, mediaManager: false }) }))

const { RoleProtectedRoute } = await import('@/components/auth/RoleProtectedRoute')

const seat = (slug: string) => ({ slug })

function holder(role: MemberRole, seats: Array<{ slug: string }> = []): ToolsHolder {
  return {
    role, accountRole: role, clubId: null, isBoardMember: seats.length > 0,
    president: seats.some((s) => s.slug === 'president'), sponsorSeat: holdsSponsorSeat(seats), mediaManager: false, directedTournaments: [], managedClubs: 0,
  }
}
const ids = (h: ToolsHolder, features = FEATURES) => yourToolsRows(h, features).map((r) => r.id)
const ON = { ...FEATURES, sponsors: true }
const OFF = { ...FEATURES, sponsors: false }

afterEach(cleanup)

describe('the seats that may manage the sponsors', () => {
  it('are the President seat and the Media manager seat, by their link names', () => {
    expect(holdsSponsorSeat([seat('president')])).toBe(true)
    expect(holdsSponsorSeat([seat('media-manager')])).toBe(true)
    expect(holdsSponsorSeat([seat('treasurer'), seat('media-manager')])).toBe(true)
  })
  it('are no other seat, and no seat at all', () => {
    for (const slug of ['treasurer', 'secretary', 'vice-president', 'media-manager-2', 'President', '']) expect(holdsSponsorSeat([seat(slug)]), slug).toBe(false)
    expect(holdsSponsorSeat([])).toBe(false)
  })
})

describe('the Sponsors row of Your tools', () => {
  it('is there for an LCA admin, the President seat\'s holder and the Media manager seat\'s holder, with sponsors on', () => {
    expect(ids(holder('lca_admin'), ON)).toContain('sponsors')
    expect(ids(holder('member', [seat('president')]), ON)).toContain('sponsors')
    expect(ids(holder('member', [seat('media-manager')]), ON)).toContain('sponsors')
    expect(ids(holder('lca_observer', [seat('media-manager')]), ON)).toContain('sponsors')
    expect(ids(holder('lca_officer', [seat('president')]), ON)).toContain('sponsors')
  })
  it('is not there for a plain member, an observer or officer without a seat, or another seat\'s holder', () => {
    expect(ids(holder('member'), ON)).not.toContain('sponsors')
    expect(ids(holder('lca_observer'), ON)).not.toContain('sponsors')
    expect(ids(holder('lca_officer'), ON)).not.toContain('sponsors')
    expect(ids(holder('member', [seat('treasurer')]), ON)).not.toContain('sponsors')
    expect(ids(holder('club_rep'), ON)).not.toContain('sponsors')
  })
  it('is not there while the sponsors switch is off, whoever the person is', () => {
    for (const h of [holder('lca_admin'), holder('member', [seat('president')]), holder('member', [seat('media-manager')])]) expect(ids(h, OFF)).not.toContain('sponsors')
  })
  it('opens the sponsors page, in plain words', () => {
    const row = yourToolsRows(holder('lca_admin'), ON).find((r) => r.id === 'sponsors')!
    expect(row).toMatchObject({ name: 'Sponsors', href: '/admin/sponsors' })
    expect(SPONSORS_HREF).toBe('/admin/sponsors')
    expect(row.line).toMatch(/^[A-Z].*\.$/)
    expect(row.line).not.toMatch(/[\u2013\u2014]/)
  })
})

describe('the Sponsors row of the Admin menu', () => {
  const content = (sponsors: boolean) => homeGroups('Email', true, false, sponsors).find((g) => g.label === 'Content')!.items.map((i) => i.id)
  it('is in the Content group when asked for, and not otherwise', () => {
    expect(content(true)).toContain('sponsors')
    expect(content(false)).not.toContain('sponsors')
    expect(homeGroups('Email', true).flatMap((g) => g.items).map((i) => i.id)).not.toContain('sponsors')
  })
})

describe("the route's guard", () => {
  function draw(role: MemberRole, seats: Array<{ slug: string }>) {
    auth.value = {
      user: { id: 'u1' }, role, member: { id: 'm1', role, club_id: null }, loading: false, memberLoading: false, directedTournamentIds: [], managedClubs: [],
      seats, mfaRequired: false, impersonating: false, isBoardMember: seats.length > 0,
    }
    return render(
      <MemoryRouter initialEntries={['/admin/sponsors']}>
        <Routes>
          <Route path="/admin/sponsors" element={<RoleProtectedRoute roles={['lca_admin']} allowSponsorSeats fallbackToToolsHome><p>Sponsors page</p></RoleProtectedRoute>} />
          <Route path="*" element={<p>Sent away</p>} />
        </Routes>
      </MemoryRouter>,
    )
  }
  it('lets in an LCA admin, the President seat\'s holder and the Media manager seat\'s holder', () => {
    for (const [role, seats] of [['lca_admin', []], ['member', [seat('president')]], ['member', [seat('media-manager')]], ['lca_officer', [seat('media-manager')]]] as const) {
      draw(role, [...seats])
      expect(screen.getByText('Sponsors page'), `${role} ${seats.map((s) => s.slug)}`).toBeTruthy()
      cleanup()
    }
  })
  it('sends away a plain member, an observer, an officer without a seat and another seat\'s holder', () => {
    for (const [role, seats] of [['member', []], ['lca_observer', []], ['lca_officer', []], ['member', [seat('treasurer')]]] as const) {
      draw(role, [...seats])
      expect(screen.queryByText('Sponsors page'), `${role} ${seats.map((s) => s.slug)}`).toBeNull()
      expect(screen.getByText('Sent away')).toBeTruthy()
      cleanup()
    }
  })
})
