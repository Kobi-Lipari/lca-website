// @vitest-environment jsdom
// test/unit/members-table-control-names.test.tsx
// Every control in a row of Admin's Members table has a name that says what it changes and for whom: the name box
// ("Name for Player One", as before), and now the membership, its expiry (under the "Expires" heading), the role, the
// club, the board seat's plus, Log in as and Delete ("Membership for Player One", "Expires for Player One", "Role for
// Player One", "Club for Player One", "Add a seat for Player One", "Log in as Player One", "Delete Player One"), so a
// screen reader tells one row's controls from the next. An account made ahead with no name yet carries the same
// placeholder name on every row, so its row's controls are named by its email. The club select draws only with the
// club pages off. Every name and address is made up.
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiAdminMember } from '@/lib/api'
import type { MembersTableAdminProps } from '@/areas/admin/components/MembersTable'
import { PAST_MEMBER_NAME } from '@domain/members/pastMember'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  // The club pages off, so the Club column and its select draw.
  return { ...real, FEATURES: { ...real.FEATURES, newClubs: false, newLook: false } }
})

const { MembersTable } = await import('@/areas/admin/components/MembersTable')

const member = (id: string, name: string): ApiAdminMember => ({
  id, email: `${id}@example.org`, full_name: name, uscf_id: null, membership_status: 'active', membership_expiry: '2027-06-30',
  role: 'member', club_id: null, club_name: null,
})

function adminProps(over: Partial<MembersTableAdminProps> = {}): MembersTableAdminProps {
  return {
    clubs: [], savingId: null, boardSeats: [], seatHolders: [],
    onRoleChange: () => {}, onClubChange: () => {}, onMembershipChange: () => {}, onNameChange: async () => true,
    onDelete: () => {}, onImpersonate: () => {}, onSeatAdd: () => {}, onSeatRemove: () => {},
    ...over,
  }
}

afterEach(() => cleanup())

describe('the Members table names each row\'s controls for its member', () => {
  it('names the name, membership, expiry, role and club of each row', () => {
    const seat = { id: 'seat-sample', slug: 'seat-sample', role: 'Sample seat', category: 'officer', is_active: 1, is_shared: 0, is_listed: 1, sort_order: 10, fallback_name: '', ticket_count: 0 }
    const holder = { assignment_id: 'a-1', seat_id: seat.id, member_id: 'player-one', member_name: 'Player One', member_email: 'player-one@example.org', started_at: '2026-01-01' }
    render(<MembersTable members={[member('player-one', 'Player One'), member('player-two', 'Player Two')]} admin={adminProps({ boardSeats: [seat] as unknown as MembersTableAdminProps['boardSeats'], seatHolders: [holder] })} />)
    for (const name of ['Player One', 'Player Two']) {
      expect(screen.getByRole('textbox', { name: `Name for ${name}` })).toBeTruthy()
      expect(screen.getByRole('combobox', { name: `Membership for ${name}` })).toBeTruthy()
      expect(screen.getByLabelText(`Expires for ${name}`).getAttribute('type')).toBe('date')
      expect(screen.getByRole('combobox', { name: `Role for ${name}` })).toBeTruthy()
      expect(screen.getByRole('combobox', { name: `Club for ${name}` })).toBeTruthy()
      expect(screen.getByRole('button', { name: `Add a seat for ${name}` })).toBeTruthy()
      expect(screen.getByRole('button', { name: `Log in as ${name}` })).toBeTruthy()
      expect(screen.getByRole('button', { name: `Delete ${name}` })).toBeTruthy()
    }
    // Player One holds a seat: the plus beside the seat's chip shows no words, and keeps its name.
    expect(screen.getByRole('button', { name: 'Remove Player One from Sample seat' })).toBeTruthy()
    // No select, date box or button in the table is left without a name.
    for (const control of document.querySelectorAll('tbody select, tbody input, tbody button')) {
      expect(control.getAttribute('aria-label'), control.outerHTML).toBeTruthy()
    }
  })

  it('names an account with no name yet by its email, and says Log in as is not for another admin', () => {
    const ahead = { ...member('ahead-one', PAST_MEMBER_NAME), email: 'ahead-one@example.org' }
    const admin = { ...member('admin-one', 'Admin One'), role: 'lca_admin' }
    render(<MembersTable members={[ahead, admin]} admin={adminProps()} />)
    expect(screen.getByRole('textbox', { name: 'Name for ahead-one@example.org' })).toBeTruthy()
    expect(screen.getByRole('combobox', { name: 'Role for ahead-one@example.org' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Delete ahead-one@example.org' })).toBeTruthy()
    expect(screen.queryByText(new RegExp(`for ${PAST_MEMBER_NAME.replace(/[()]/g, '\\$&')}`))).toBeNull()
    const login = screen.getByRole('button', { name: 'Log in as Admin One. Not for another admin.' }) as HTMLButtonElement
    expect(login.disabled).toBe(true)
  })

  it('draws no edit control, and so no such name, for the read-only lookup or a view-only reader', () => {
    render(<MembersTable members={[member('player-one', 'Player One')]} />)
    expect(screen.queryByRole('combobox')).toBeNull()
    cleanup()
    render(<MembersTable members={[member('player-one', 'Player One')]} admin={adminProps({ viewOnly: true })} />)
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.queryByLabelText('Expires for Player One')).toBeNull()
  })
})
