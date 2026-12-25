// @vitest-environment jsdom
// test/unit/members-table-expiry-typed.test.tsx
// The expiry box in a row of Admin's Members table saves once, when the box is left or Enter is pressed, and never on
// the way there. A date box reports every key, so typing the year 2027 passes through the years 2, 20 and 202; saving
// each one wrote the year 0002 to the member and, because the box is held while a save runs, put the typist out of it.
// A date in a year no membership ends in is put back and not saved, an emptied box clears the expiry, and Escape puts
// back what was stored. Every name and address is made up.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiAdminMember } from '@/lib/api'
import type { MembersTableAdminProps } from '@/areas/admin/components/MembersTable'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const { MembersTable } = await import('@/areas/admin/components/MembersTable')

const member: ApiAdminMember = {
  id: 'player-one', email: 'player-one@example.org', full_name: 'Player One', uscf_id: null, membership_status: 'active',
  membership_expiry: '2026-06-30', role: 'member', club_id: null, club_name: null,
}

function draw() {
  const onMembershipChange = vi.fn()
  const admin: MembersTableAdminProps = {
    clubs: [], savingId: null, boardSeats: [], seatHolders: [],
    onRoleChange: () => {}, onClubChange: () => {}, onMembershipChange, onNameChange: async () => true,
    onDelete: () => {}, onImpersonate: () => {}, onSeatAdd: () => {}, onSeatRemove: () => {},
  }
  render(<MembersTable members={[member]} admin={admin} />)
  return { box: screen.getByLabelText('Expires for Player One') as HTMLInputElement, onMembershipChange }
}

afterEach(() => cleanup())

describe('the expiry box of the Members table', () => {
  it('saves nothing while a year is being typed, and the finished date once the box is left', () => {
    const { box, onMembershipChange } = draw()
    // What a browser's date box reports as 2027 is typed over the year.
    for (const passing of ['0002-06-30', '0020-06-30', '0202-06-30', '2027-06-30']) {
      fireEvent.change(box, { target: { value: passing } })
      expect(onMembershipChange).not.toHaveBeenCalled()
    }
    expect(box.value).toBe('2027-06-30')
    fireEvent.blur(box)
    expect(onMembershipChange).toHaveBeenCalledTimes(1)
    expect(onMembershipChange).toHaveBeenCalledWith('player-one', 'expiry', '2027-06-30')
  })

  it('puts back the stored date, and saves nothing, when the box is left on a year no membership ends in', () => {
    const { box, onMembershipChange } = draw()
    fireEvent.change(box, { target: { value: '0202-06-30' } })
    fireEvent.blur(box)
    expect(onMembershipChange).not.toHaveBeenCalled()
    expect(box.value).toBe('2026-06-30')
  })

  it('clears the expiry when the box is emptied and left', () => {
    const { box, onMembershipChange } = draw()
    fireEvent.change(box, { target: { value: '' } })
    fireEvent.blur(box)
    expect(onMembershipChange).toHaveBeenCalledWith('player-one', 'expiry', '')
  })

  it('saves nothing when the box is left as it was, and Escape puts back what was stored', () => {
    const { box, onMembershipChange } = draw()
    fireEvent.blur(box)
    fireEvent.change(box, { target: { value: '2028-01-15' } })
    fireEvent.keyDown(box, { key: 'Escape' })
    expect(box.value).toBe('2026-06-30')
    fireEvent.blur(box)
    expect(onMembershipChange).not.toHaveBeenCalled()
  })
})
