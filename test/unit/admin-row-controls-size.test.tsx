// @vitest-environment jsdom
// test/unit/admin-row-controls-size.test.tsx
// The controls in the rows of Admin's Members table and State champions table are each at least 44 pixels to the
// finger: every box, select and button carries the site's 44 pixel height (h-11 or min-h-11), and a button that is
// only an icon carries the 44 pixel width too (min-w-11). Log in as and Delete were 16 pixel icons side by side, and
// the champions' Edit and Remove 14, which a thumb on a phone could not tell apart. The search above the members has a
// name of its own, where it had only its placeholder. Every name and address is made up.
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiAdminMember, ApiChampion } from '@/lib/api'
import type { MembersTableAdminProps } from '@/areas/admin/components/MembersTable'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const champions: ApiChampion[] = [
  { id: 'c-1', year: 2026, title: 'Sample State Champion', champion: 'Player One', notes: null, tournament_id: null, kind: 'state', photo_url: null } as unknown as ApiChampion,
]
vi.mock('@/lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/api')>()
  return { ...real, getChampions: async () => ({ champions, upcoming: [] }) }
})
vi.mock('@/hooks/useViewOnly', () => ({ useViewOnly: () => false }))

const { MembersTable } = await import('@/areas/admin/components/MembersTable')
const { ChampionsPanel } = await import('@/areas/admin/components/ChampionsPanel')

const tall = (el: Element) => /(^|\s)(min-h-11|h-11)(\s|$)/.test(el.className)
const wide = (el: Element) => /(^|\s)min-w-11(\s|$)/.test(el.className)
const iconOnly = (el: Element) => el.tagName === 'BUTTON' && (el.textContent ?? '').trim() === ''

afterEach(() => cleanup())

describe('row controls an admin taps are 44 pixels', () => {
  it('in the Members table: every box, select and button, with the seat chip and its remove', () => {
    const member: ApiAdminMember = { id: 'player-one', email: 'player-one@example.org', full_name: 'Player One', uscf_id: null, membership_status: 'active', membership_expiry: '2027-06-30', role: 'member', club_id: null, club_name: null }
    const seat = { id: 'seat-sample', slug: 'seat-sample', role: 'Sample seat', category: 'officer', is_active: 1, is_shared: 0, is_listed: 1, sort_order: 10, fallback_name: '', ticket_count: 0 }
    const holder = { assignment_id: 'a-1', seat_id: seat.id, member_id: 'player-one', member_name: 'Player One', member_email: 'player-one@example.org', started_at: '2026-01-01' }
    const admin: MembersTableAdminProps = {
      clubs: [], savingId: null, boardSeats: [seat] as unknown as MembersTableAdminProps['boardSeats'], seatHolders: [holder],
      onRoleChange: () => {}, onClubChange: () => {}, onMembershipChange: () => {}, onNameChange: async () => true,
      onDelete: () => {}, onImpersonate: () => {}, onSeatAdd: () => {}, onSeatRemove: () => {},
    }
    render(<MembersTable members={[member]} admin={admin} />)
    const controls = [...document.querySelectorAll('tbody input, tbody select, tbody button')]
    expect(controls.length).toBeGreaterThanOrEqual(7)
    for (const el of controls) {
      expect(tall(el), `not 44 tall: ${el.outerHTML.slice(0, 160)}`).toBe(true)
      if (iconOnly(el)) expect(wide(el), `not 44 wide: ${el.getAttribute('aria-label')}`).toBe(true)
    }
    // The search and the three choices beside it.
    const search = screen.getByRole('searchbox', { name: 'Search members by name, email or US Chess ID' })
    expect(tall(search)).toBe(true)
    for (const name of ['Active only', 'All members']) expect(tall(screen.getByRole('button', { name }))).toBe(true)
  })

  it('in the State champions table: Edit and Remove, the add form, and the row being edited', async () => {
    render(<ChampionsPanel />)
    const edit = await screen.findByRole('button', { name: 'Edit Player One' })
    const remove = screen.getByRole('button', { name: 'Remove Player One' })
    for (const el of [edit, remove]) { expect(tall(el)).toBe(true); expect(wide(el)).toBe(true) }
    for (const el of document.querySelectorAll('form input, form select, form button')) expect(tall(el), el.outerHTML.slice(0, 160)).toBe(true)
    edit.click()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy())
    // Each box of the row being edited is 44 tall and has a name.
    for (const el of document.querySelectorAll('tbody input, tbody select, tbody button')) {
      expect(tall(el), el.outerHTML.slice(0, 160)).toBe(true)
      if (el.tagName !== 'BUTTON') expect(el.getAttribute('aria-label') || (el as HTMLInputElement).labels?.length, el.outerHTML.slice(0, 160)).toBeTruthy()
    }
    expect(screen.getAllByLabelText('Championship').length).toBe(2)
    expect(screen.getAllByLabelText('Champion').length).toBe(2)
  })
})
