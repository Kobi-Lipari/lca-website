// @vitest-environment jsdom
//
// Players are not tied to clubs once the club pages are on (decision 19), so
// the club parts of Group email's audience and of Admin's members go with
// them; with the club pages off each stays as today. newClubs and newLook
// are flipped inside this one file through getters on the mocked FEATURES,
// so both sides are drawn from the same code, and the site's calls are
// mocked through '@/lib/api'. Drawn here, each with the switch on and off:
// Group email, which since decision 107 offers no member groups and so no
// club picker either way, and asks for no clubs; the members table's Club column and club select, for an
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
import { findMembersIn } from './helpers/membersPage'

const flags = vi.hoisted(() => ({ pagesOn: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      // mailOnePage and mailRequestsTab ship on; this file holds the pages and header as they are with them off.
      mailOnePage: false,
      mailRequestsTab: false,
      // Held off here: the cases read the Members section's own line, which the new admin frame replaces with the guide's first sentence
      // (test/unit/admin-home-page.test.tsx draws that), and the Club column, which the frame does not touch.
      adminHome: false,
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
  adminFindMembers: vi.fn(),
  adminGetBoardSeats: vi.fn(),
  getCampaigns: vi.fn(),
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
const PEOPLE_SUBTITLE = 'Send an email to specific people: members by name, or any email address.'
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
  // The Members tab reads a page of the list (the paging plan's third part).
  api.adminFindMembers.mockImplementation(findMembersIn(MEMBERS))
  api.adminGetBoardSeats.mockResolvedValue({ seats: [], holders: [] })
  api.getCampaigns.mockResolvedValue([])
  window.localStorage.clear()
})
afterEach(() => {
  cleanup()
  flags.pagesOn = false
})

describe('Group email', () => {
  // Since decision 107 Group email offers no member groups at all, so neither side draws a club picker: the club
  // pages switch changes nothing on it, and the send names the people picked and no filter.
  for (const on of [false, true]) {
    it(`with the club pages ${on ? 'on' : 'off'}, has no club picker and no "All clubs", asks for no clubs, and sends no filter`, async () => {
      flags.pagesOn = on
      draw(<AdminEmailPage embedded />)
      await screen.findByText('Specific people')
      await act(async () => {})
      for (const words of ['All clubs', 'All roles', 'Any status', 'Groups of members', TODAY_SUBTITLE, ON_SUBTITLE]) {
        expect(document.body.textContent ?? '', words).not.toContain(words)
      }
      expect(screen.getByText(PEOPLE_SUBTITLE)).toBeTruthy()
      expect(api.getClubs).not.toHaveBeenCalled()
    })
  }

  // A child's profile carries its parent's address, and the send keeps one copy for each address (onePickedPerAddress),
  // so the number the confirm step shows counts one entry per address too: the number it shows is the number sent.
  it('counts a household picked person by person once, as the send does', async () => {
    const household = (id: string, name: string): ApiAdminMember => ({
      id, email: 'household@example.org', full_name: name, uscf_id: null, membership_status: 'active', membership_expiry: null, role: 'member', club_id: null, club_name: null,
    })
    const everyone = [...MEMBERS, household('member-3', 'Sample Parent'), household('member-4', 'Sample Child One'), household('member-5', 'Sample Child Two')]
    api.adminGetMembers.mockResolvedValue(everyone)
    api.adminFindMembers.mockImplementation(findMembersIn(everyone))
    draw(<AdminEmailPage embedded />)
    await screen.findByText('Specific people')
    await act(async () => {})
    fireEvent.click(screen.getByRole('button', { name: 'Choose people' }))
    const search = screen.getByPlaceholderText('Add a member by name, or type / paste email addresses…')
    for (const name of ['Sample Child One', 'Sample Parent', 'Sample Child Two', 'Player One']) {
      fireEvent.change(search, { target: { value: name } })
      fireEvent.click(await screen.findByRole('button', { name: new RegExp(name) }))
    }
    expect(screen.getByText(/This will email/).textContent).toBe('This will email 2 people.')
  })

  it('words the page without a dash of either kind', () => {
    for (const words of [PEOPLE_SUBTITLE, ON_FORM_LINE]) expect(words).not.toMatch(/[\u2013\u2014]/)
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
