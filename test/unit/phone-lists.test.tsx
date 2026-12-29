// @vitest-environment jsdom
//
// Admin's lists on a phone: no box that scrolls inside the page, and each member is a card with nothing to scroll
// sideways. A computer keeps the boxes and the table. jsdom lays nothing out, so these hold the classes that do it;
// the widths themselves were read in a browser.
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MembersTable, type MembersTableAdminProps } from '@/areas/admin/components/MembersTable'
import { ADMIN_SCROLL, PHONE_FLOWS } from '@/lib/brand'
import type { ApiAdminMember } from '@/lib/api'

afterEach(cleanup)

const member = {
  id: 'member-sample', full_name: 'Player One', email: 'player-one@example.org', role: 'member', club_id: null, uscf_id: null,
  membership_status: 'active', membership_expiry: '2027-01-31', guardian_id: null, created_at: '2026-01-01 00:00:00',
} as unknown as ApiAdminMember

const admin = {
  clubs: [], savingId: null, boardSeats: [], seatHolders: [], onRoleChange: vi.fn(), onClubChange: vi.fn(), onMembershipChange: vi.fn(),
  onNameChange: vi.fn(), onDelete: vi.fn(), onChangeEmail: vi.fn(), onImpersonate: vi.fn(), onSeatAdd: vi.fn(), onSeatRemove: vi.fn(),
} as unknown as MembersTableAdminProps

describe('the members table on a phone', () => {
  it('lets the list run with the page, and keeps the box for a computer', () => {
    render(<MembersTable members={[member]} admin={admin} />)
    const box = screen.getByRole('table').parentElement!
    for (const name of [...ADMIN_SCROLL.split(' '), ...PHONE_FLOWS.split(' ')]) expect([...box.classList], name).toContain(name)
    expect(PHONE_FLOWS.split(' ').every((name) => name.startsWith('max-sm:'))).toBe(true)
  })

  it('draws a member as a card, with every cell still a cell for a screen reader', () => {
    render(<MembersTable members={[member]} admin={admin} />)
    const table = screen.getByRole('table')
    expect([...table.classList]).toContain('max-sm:block')
    expect([...table.classList]).toContain('sm:min-w-[820px]')
    expect([...table.classList]).not.toContain('min-w-[820px]')
    const row = within(table).getAllByRole('row')[1]
    expect(row.querySelectorAll('td:not([role="cell"])')).toHaveLength(0)
    expect(row.className).toContain('max-sm:flex')
  })
})
