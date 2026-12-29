// @vitest-environment jsdom
//
// The manage page's line that says why a save did not happen is drawn at the
// top of the page, and Save sits at the foot of a long tab. When the line
// appears out of view it is brought into view, and it is an alert, so a
// screen reader says it; a line already in view moves nothing. Every name is
// made up.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const api = vi.hoisted(() => ({
  adminGetTournamentManage: vi.fn(),
  adminUpdateTournament: vi.fn(),
  getMe: vi.fn(async () => ({})),
  // The Details tab's Cancel event card reads how the event stands: on, with nothing paid.
  getEventCancel: vi.fn(async () => ({ cancelledAt: null, refunds: { lines: [], totals: { card: 0, door: 0 } }, emailCount: 0, noEmail: [] })),
}))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api')>()), ...api }))

const { TournamentManagePage } = await import('@/pages/TournamentManagePage')

const ANSWER = {
  tournament: {
    id: 't1', name: 'Example Club Open', location: 'Example City, LA', venue: null, date: '2026-10-24', end_date: null,
    entry_fee: 30, early_deadline: null, early_discount: 0, late_after: null, late_fee: 0,
    member_discount: 0, requires_lca_membership: 0,
    sections: [], rounds: 4, max_players: null, status: 'upcoming', description: null, registration_deadline: null,
    club_id: 'club-a', created_by: null, created_at: '2026-09-01 12:00:00', registration_status: 'open', registration_opens_at: null,
    is_rated: 1, is_visible: 1, round_schedule: [], registration_closes_at: null, custom_details: [], time_control: null,
    registration_url: null, eligibility: null, organizer: null, pairing_system: 'uscf', accelerated: 0, keep_apart: 'family',
    report_settings: null, is_state_championship: 0, club_name: 'Example Chess Club', club_color: null, waitlist_count: 0,
  },
  roster: [], games: [], standings: [], prizes: [],
}

/** Where the error line is drawn, as the test says: its top and bottom in a window 800 pixels tall. */
let lineBox = { top: -900, bottom: -860 }
const scrolled = vi.fn()

beforeEach(() => {
  scrolled.mockReset()
  lineBox = { top: -900, bottom: -860 }
  api.adminGetTournamentManage.mockReset().mockResolvedValue(ANSWER)
  api.adminUpdateTournament.mockReset()
  Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true })
  Element.prototype.scrollIntoView = function (this: Element, options?: boolean | ScrollIntoViewOptions) { scrolled(this.textContent, options) }
  vi.spyOn(HTMLParagraphElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ ...lineBox, left: 0, right: 600, width: 600, height: 40, x: 0, y: lineBox.top, toJSON: () => ({}) }))
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

async function openDetails() {
  const auth = { user: { id: 'm1' }, member: { id: 'm1', role: 'lca_admin', club_id: null }, session: null, role: 'lca_admin', loading: false } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/admin/tournaments/t1?tab=details']}>
        <Routes><Route path="/admin/tournaments/:id" element={<TournamentManagePage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  return await screen.findByRole('button', { name: 'Save details' }) as HTMLButtonElement
}

describe('the manage page\'s error line', () => {
  it('is an alert, and is brought into view when a refused save draws it out of view', async () => {
    api.adminUpdateTournament.mockRejectedValue(new Error('That did not save. Try again.'))
    const save = await openDetails()
    fireEvent.change(screen.getByLabelText('Tournament name'), { target: { value: 'Example Club Open II' } })
    fireEvent.click(save)
    const line = await screen.findByRole('alert')
    expect(within(line).getByText('That did not save. Try again.')).toBeTruthy()
    await waitFor(() => expect(scrolled).toHaveBeenCalledTimes(1))
    expect(scrolled).toHaveBeenCalledWith('That did not save. Try again.', { block: 'center' })
  })

  it('is brought into view for a problem the page itself finds, an emptied name', async () => {
    const save = await openDetails()
    fireEvent.change(screen.getByLabelText('Tournament name'), { target: { value: '' } })
    fireEvent.click(save)
    expect(within(await screen.findByRole('alert')).getByText('Name, start date, and location are required.')).toBeTruthy()
    await waitFor(() => expect(scrolled).toHaveBeenCalledTimes(1))
    expect(api.adminUpdateTournament).not.toHaveBeenCalled()
  })

  it('moves nothing when the line is already in view', async () => {
    lineBox = { top: 120, bottom: 160 }
    const save = await openDetails()
    fireEvent.change(screen.getByLabelText('Tournament name'), { target: { value: '' } })
    fireEvent.click(save)
    await screen.findByRole('alert')
    expect(scrolled).not.toHaveBeenCalled()
  })

  it('draws no line, and moves nothing, after a save the server takes', async () => {
    api.adminUpdateTournament.mockResolvedValue({})
    const save = await openDetails()
    fireEvent.change(screen.getByLabelText('Tournament name'), { target: { value: 'Example Club Open II' } })
    fireEvent.click(save)
    await waitFor(() => expect(api.adminUpdateTournament).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(scrolled).not.toHaveBeenCalled()
  })
})

describe('the manage page after a save that worked', () => {
  it('stays drawn while it reads the event again, so whoever saved keeps their place', async () => {
    api.adminUpdateTournament.mockResolvedValue({})
    const save = await openDetails()
    const name = screen.getByLabelText('Tournament name')
    let answer: (value: unknown) => void = () => {}
    api.adminGetTournamentManage.mockReturnValueOnce(new Promise((resolve) => { answer = resolve }))
    fireEvent.change(name, { target: { value: 'Example Club Open II' } })
    fireEvent.click(save)
    await waitFor(() => expect(api.adminGetTournamentManage).toHaveBeenCalledTimes(2))
    expect(screen.queryByText('Loading tournament...')).toBeNull()
    expect(screen.getByLabelText('Tournament name')).toBe(name)
    answer(ANSWER)
  })
})

describe('the word beside Save on the manage page', () => {
  it('says Saved. after a save that worked, is heard by a screen reader, and goes when something is edited again', async () => {
    api.adminUpdateTournament.mockResolvedValue({})
    const save = await openDetails()
    const note = () => document.querySelector('[data-slot="saved-note"]') as HTMLElement
    expect(note().getAttribute('role')).toBe('status')
    expect(note().textContent).toBe('')
    api.adminGetTournamentManage.mockResolvedValue({ ...ANSWER, tournament: { ...ANSWER.tournament, name: 'Example Club Open II' } })
    fireEvent.change(screen.getByLabelText('Tournament name'), { target: { value: 'Example Club Open II' } })
    fireEvent.click(save)
    await waitFor(() => expect(note().textContent).toBe('Saved.'))
    fireEvent.change(screen.getByLabelText('Tournament name'), { target: { value: 'Example Club Open III' } })
    expect(note().textContent).toBe('')
    // Edited back to what was saved, it does not come back.
    fireEvent.change(screen.getByLabelText('Tournament name'), { target: { value: 'Example Club Open II' } })
    expect(note().textContent).toBe('')
  })

  it('says nothing after a save that was refused', async () => {
    api.adminUpdateTournament.mockRejectedValue(new Error('That did not save.'))
    const save = await openDetails()
    fireEvent.change(screen.getByLabelText('Tournament name'), { target: { value: 'Example Club Open II' } })
    fireEvent.click(save)
    await screen.findByRole('alert')
    expect(document.querySelector('[data-slot="saved-note"]')!.textContent).toBe('')
  })
})
