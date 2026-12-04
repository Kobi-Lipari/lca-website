// @vitest-environment jsdom
// test/unit/members-table-control-names.test.tsx
// Every control in a row of Admin's Members table has a name that says what it changes and for whom: the name box
// ("Name for Player One", as before), and now the membership, its expiry, the role and the club ("Membership for
// Player One", "Membership expiry for Player One", "Role for Player One", "Club for Player One"), so a screen reader
// tells one row's controls from the next. The club select draws only with the club pages off. Every name is made up.
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiAdminMember } from '@/lib/api'
import type { MembersTableAdminProps } from '@/areas/admin/components/MembersTable'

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
    render(<MembersTable members={[member('player-one', 'Player One'), member('player-two', 'Player Two')]} admin={adminProps()} />)
    for (const name of ['Player One', 'Player Two']) {
      expect(screen.getByRole('textbox', { name: `Name for ${name}` })).toBeTruthy()
      expect(screen.getByRole('combobox', { name: `Membership for ${name}` })).toBeTruthy()
      expect(screen.getByLabelText(`Membership expiry for ${name}`).getAttribute('type')).toBe('date')
      expect(screen.getByRole('combobox', { name: `Role for ${name}` })).toBeTruthy()
      expect(screen.getByRole('combobox', { name: `Club for ${name}` })).toBeTruthy()
    }
    // No select or date box in the table is left without a name.
    for (const control of document.querySelectorAll('tbody select, tbody input[type="date"]')) {
      expect(control.getAttribute('aria-label'), control.outerHTML).toBeTruthy()
    }
  })

  it('draws no edit control, and so no such name, for the read-only lookup or a view-only reader', () => {
    render(<MembersTable members={[member('player-one', 'Player One')]} />)
    expect(screen.queryByRole('combobox')).toBeNull()
    cleanup()
    render(<MembersTable members={[member('player-one', 'Player One')]} admin={adminProps({ viewOnly: true })} />)
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.queryByLabelText('Membership expiry for Player One')).toBeNull()
  })
})
