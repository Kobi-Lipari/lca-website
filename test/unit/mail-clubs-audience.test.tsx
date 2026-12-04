// @vitest-environment jsdom
//
// Players are not tied to clubs once the club pages are on (decision 19), so
// the club parts of Group email's audience and of Admin's members go with
// them; with the club pages off each stays as today. newClubs and newLook
// are flipped inside this one file through getters on the mocked FEATURES,
// so both sides are drawn from the same code, and the site's calls are
// mocked through '@/lib/api'. Drawn here, each with the switch on and off:
// Group email's subtitle, its "Leave ... at their defaults" line, the club
// picker and "All clubs", whether the clubs are asked for, and the filter
// the review sends; the members table's Club column and club select, for an
// LCA admin who edits, an observer who reads, and the Workspace's Member
// lookup, which draws no club either way; Admin's Members heading line; and
// the new club form's sentence. Every name, club and address is made up.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MemberRole } from '@/areas/admin/roles'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { AuthContext } from '@/contexts/auth-context'
import type { ApiAdminMember, ApiClubListItem } from '@/lib/api'

const flags = vi.hoisted(() => ({ pagesOn: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      get newClubs() {
        return flags.pagesOn
      },
      get newLook() {
        return flags.pagesOn
      },
      get mailLists() {
        return false
      },
    },
  }
})
vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'sample-session-token' } } }) } },
}))
const api = vi.hoisted(() => ({
  getClubs: vi.fn(),
  adminGetMembers: vi.fn(),
  adminGetBoardSeats: vi.fn(),
  getCampaigns: vi.fn(),
  previewCampaignCount: vi.fn(),
}))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))
vi.mock('@/areas/governance/components/RichTextEditor', async () => {
  const { createElement } = await import('react')
  return {
    RichTextEditor: ({ content, onChange }: { content: string; onChange: (html: string) => void }) =>
      createElement('textarea', { 'aria-label': 'Message', value: content, onChange: (e: { target: { value: string } }) => onChange(e.target.value) }),
  }
})

const { AdminEmailPage } = await import('@/pages/AdminEmailPage')
const { AdminPage } = await import('@/pages/AdminPage')
const { MembersTable } = await import('@/areas/admin/components/MembersTable')

const DASH = String.fromCharCode(0x2014)
const TODAY_SUBTITLE = `Send an email to members ${DASH} everyone, or a targeted group by role, club, or membership status.`
const ON_SUBTITLE = 'Send an email to members: everyone, or a targeted group by role or membership status.'
const TODAY_FORM_LINE = "You'll add the description, meeting details, logo and officers on the next screen."
const ON_FORM_LINE = "You'll add the description, meeting details, logo and the people who run the club on the next screen."

const CLUBS = [{ id: 'club-sample', name: 'Example Chess Club', city: 'Sample City', meeting_schedule: 'Tuesdays', color: null, image_url: null, region: null }] as ApiClubListItem[]
const MEMBERS: ApiAdminMember[] = [
  { id: 'member-1', email: 'player.one@example.org', full_name: 'Player One', uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'member', club_id: 'club-sample', club_name: 'Example Chess Club' },
  { id: 'member-2', email: 'player.two@example.org', full_name: 'Player Two', uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'member', club_id: null, club_name: null },
]

const who = (role: MemberRole) => ({ role, seats: [], assuranceLevel: 'aal2', member: { id: 'admin-sample', email: 'admin@example.org' } }) as unknown as AuthContextValue

function draw(page: ReactElement, role: MemberRole = 'lca_admin') {
  return render(
    <MemoryRouter>
      <AuthContext.Provider value={who(role)}>{page}</AuthContext.Provider>
    </MemoryRouter>,
  )
}

async function drawAdmin(path: string, role: MemberRole = 'lca_admin') {
  await act(async () => {
    render(
      <AuthContext.Provider value={who(role)}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/admin/:section" element={<AdminPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )
  })
}

const headers = () => [...document.querySelectorAll('thead th')].map((th) => th.textContent ?? '')
const noop = () => {}
const adminProps = (viewOnly: boolean) => ({
  clubs: CLUBS, savingId: null, boardSeats: [], seatHolders: [], viewOnly,
  onRoleChange: noop, onClubChange: noop, onMembershipChange: noop, onNameChange: async () => true,
  onDelete: noop, onImpersonate: noop, onSeatAdd: noop, onSeatRemove: noop,
})

beforeEach(() => {
  for (const mock of Object.values(api)) mock.mockReset()
  api.getClubs.mockResolvedValue(CLUBS)
  api.adminGetMembers.mockResolvedValue(MEMBERS)
  api.adminGetBoardSeats.mockResolvedValue({ seats: [], holders: [] })
  api.getCampaigns.mockResolvedValue([])
  api.previewCampaignCount.mockResolvedValue({ count: 2, recipients: MEMBERS.map((m) => ({ id: m.id, email: m.email, full_name: m.full_name })) })
  window.localStorage.clear()
})
afterEach(() => {
  cleanup()
  flags.pagesOn = false
})

describe('Group email', () => {
  it('with the club pages off, is today\'s: the club picker, "All clubs", the three-menu line, and the clubs sent', async () => {
    draw(<AdminEmailPage embedded />)
    await screen.findByText('All clubs')
    expect(screen.getByText(TODAY_SUBTITLE)).toBeTruthy()
    expect(screen.getByText('Leave all three at their defaults to reach everyone.')).toBeTruthy()
    expect(api.getClubs).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Review recipients' }))
    await screen.findByText(/This will email/)
    expect(api.previewCampaignCount).toHaveBeenCalledWith({ roles: [], clubIds: [], membershipStatuses: [] })
  })

  it('with the club pages on, has no club picker and no "All clubs", asks for no clubs, and sends no club', async () => {
    flags.pagesOn = true
    draw(<AdminEmailPage embedded />)
    await screen.findByText('All roles')
    await act(async () => {})
    expect(screen.queryByText('All clubs')).toBeNull()
    expect(screen.getByText(ON_SUBTITLE)).toBeTruthy()
    expect(screen.queryByText(TODAY_SUBTITLE)).toBeNull()
    expect(screen.getByText('Leave both at their defaults to reach everyone.')).toBeTruthy()
    expect(screen.getByText('Any status')).toBeTruthy()
    expect(api.getClubs).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Review recipients' }))
    await screen.findByText(/This will email/)
    expect(api.previewCampaignCount).toHaveBeenCalledWith({ roles: [], membershipStatuses: [] })
    for (const words of [ON_SUBTITLE, 'Leave both at their defaults to reach everyone.', ON_FORM_LINE]) expect(words).not.toMatch(/[\u2013\u2014]/)
  })

  it('with the club pages on, writes the page\'s own subtitle under its hero, not today\'s', async () => {
    flags.pagesOn = true
    draw(<AdminEmailPage />)
    await screen.findByText('All roles')
    expect(screen.getByText(ON_SUBTITLE)).toBeTruthy()
    expect(screen.queryByText(TODAY_SUBTITLE)).toBeNull()
  })
})

describe('the members table', () => {
  it('with the club pages off, has the Club column and a club select for an editing admin, and the club by name for a reader', () => {
    render(<MembersTable members={MEMBERS} admin={adminProps(false)} />)
    expect(headers()).toContain('Club')
    const firstRow = document.querySelectorAll('tbody tr')[0] as HTMLElement
    const selects = within(firstRow).getAllByRole('combobox') as HTMLSelectElement[]
    expect(selects.some((s) => [...s.options].some((o) => o.textContent === 'No club'))).toBe(true)
    cleanup()
    render(<MembersTable members={MEMBERS} admin={adminProps(true)} />)
    expect(headers()).toContain('Club')
    expect(screen.getByText('Example Chess Club')).toBeTruthy()
    expect(screen.getByText('No club')).toBeTruthy()
  })

  it('with the club pages on, has no Club column and no club select, for an editing admin or a reader', () => {
    flags.pagesOn = true
    render(<MembersTable members={MEMBERS} admin={adminProps(false)} />)
    expect(headers()).not.toContain('Club')
    expect(document.body.textContent).not.toContain('No club')
    for (const select of screen.getAllByRole('combobox') as HTMLSelectElement[]) {
      expect([...select.options].map((o) => o.textContent)).not.toContain('Example Chess Club')
    }
    const firstRow = document.querySelectorAll('tbody tr')[0]
    expect(firstRow.querySelectorAll('td')).toHaveLength(document.querySelectorAll('thead th').length)
    cleanup()
    render(<MembersTable members={MEMBERS} admin={adminProps(true)} />)
    expect(headers()).not.toContain('Club')
    expect(document.body.textContent).not.toContain('Example Chess Club')
    expect(document.body.textContent).not.toContain('No club')
  })

  it('spans its empty row across every column, with the club pages on and off', () => {
    for (const on of [false, true]) {
      flags.pagesOn = on
      render(<MembersTable members={[]} admin={adminProps(false)} />)
      const cell = document.querySelector('tbody td') as HTMLTableCellElement
      expect(cell.colSpan, String(on)).toBe(document.querySelectorAll('thead th').length)
      cleanup()
    }
  })

  it('draws the Member lookup the same with the club pages on and off, with no club either way', () => {
    render(<MembersTable members={MEMBERS} />)
    const off = document.body.innerHTML
    expect(headers()).not.toContain('Club')
    cleanup()
    flags.pagesOn = true
    render(<MembersTable members={MEMBERS} />)
    expect(document.body.innerHTML).toBe(off)
  })
})

describe('Admin', () => {
  it('with the club pages off, keeps today\'s Members line and its Club column', async () => {
    await drawAdmin('/admin/members')
    await screen.findByDisplayValue('Player One')
    expect(screen.getByText('Edit roles, clubs, and membership; log in as a member to see what they see.')).toBeTruthy()
    expect(headers()).toContain('Club')
  })

  it('with the club pages on, drops clubs from the Members line and the table', async () => {
    flags.pagesOn = true
    await drawAdmin('/admin/members')
    await screen.findByDisplayValue('Player One')
    expect(screen.getByText('Edit roles and membership; log in as a member to see what they see.')).toBeTruthy()
    expect(headers()).not.toContain('Club')
  })

  it('writes the new club form\'s sentence as today with the club pages off, and of the people who run the club with them on', async () => {
    for (const on of [false, true]) {
      flags.pagesOn = on
      await drawAdmin('/admin/clubs')
      fireEvent.click(await screen.findByRole('button', { name: /New club/ }))
      expect(screen.getByText(on ? ON_FORM_LINE : TODAY_FORM_LINE)).toBeTruthy()
      expect(screen.queryByText(on ? TODAY_FORM_LINE : ON_FORM_LINE)).toBeNull()
      cleanup()
    }
  })
})
