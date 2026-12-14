// @vitest-environment jsdom
//
// One truth about a seat: the Board page and the Contact form's "Send to"
// list read the same rule (src/areas/governance/seatHolder.ts), so a seat the
// Board page shows with a named officer is never called open in the list, and
// an open seat is open in both. The case that drifted: a seat with a name
// typed on it and no member account linked (holder_count 0), which the Board
// page names and the list called "seat open". Every name is made up.
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiBoardSeat } from '@/lib/api'
import { holderNameOf, seatIsOpen } from '@/areas/governance/seatHolder'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))

const seat = (id: string, role: string, holder_name: string, holders: ApiBoardSeat['holders'] = [], category: ApiBoardSeat['category'] = 'officer'): ApiBoardSeat => ({
  id, slug: id, role, category, sort_order: 0, is_shared: 0, holder_name, holder_count: holders.length, photo_url: null, holders,
})
const SEATS: ApiBoardSeat[] = [
  seat('president', 'President', 'Player One', [{ member_id: 'm1', name: 'Player One', photo_url: null }]),
  seat('scholastic', 'Scholastic Director', 'Player Two'), // a name typed on the seat, no account linked
  seat('treasurer', 'Treasurer', 'TBD'),
  seat('secretary', 'Secretary', ''),
  seat('rep-north', 'North Representative', 'Player Three', [], 'regional_rep'),
]

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  getBoardSeats: async () => SEATS,
  getBoardMembers: async () => [],
}))

const { BoardPage } = await import('@/pages/BoardPage')
const { ContactPage } = await import('@/pages/ContactPage')
const { AuthContext } = await import('@/contexts/auth-context')
const { visitor } = await import('./helpers/heritagePages')

afterEach(cleanup)

describe('the one rule', () => {
  it('names the holder, and calls a seat open only when no name is on it', () => {
    expect(holderNameOf(SEATS[0])).toBe('Player One')
    expect(holderNameOf(SEATS[1])).toBe('Player Two')
    expect(holderNameOf(SEATS[2])).toBeNull()
    expect(holderNameOf(SEATS[3])).toBeNull()
    expect(holderNameOf({ holder_name: '  tbd ' })).toBeNull()
    expect(SEATS.map(seatIsOpen)).toEqual([false, false, true, true, false])
  })
})

describe('the Board page and the Send to list', () => {
  it('say the same about every seat', async () => {
    await act(async () => {
      render(
        <AuthContext.Provider value={visitor('member')}>
          <MemoryRouter initialEntries={['/board']}>
            <Routes><Route path="/board" element={<BoardPage />} /></Routes>
          </MemoryRouter>
        </AuthContext.Provider>,
      )
    })
    await screen.findByText('Player Two')
    const open = (document.body.textContent ?? '').match(/This seat is currently open/g)?.length ?? 0
    expect(open).toBe(2)
    cleanup()

    render(
      <MemoryRouter initialEntries={['/contact']}>
        <Routes><Route path="/contact" element={<ContactPage />} /></Routes>
      </MemoryRouter>,
    )
    const select = await screen.findByRole('combobox', { name: 'Send to' })
    await screen.findByRole('option', { name: /Treasurer/ })
    const labels = within(select).getAllByRole('option').map((o) => o.textContent?.trim())
    expect(labels).toEqual([
      'General inquiry',
      'President · Player One',
      'Scholastic Director · Player Two',
      'Treasurer (seat open)',
      'Secretary (seat open)',
      'North Representative · Player Three',
    ])
    expect(labels.filter((l) => l?.includes('(seat open)'))).toHaveLength(open)
  })
})
