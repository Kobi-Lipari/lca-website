// @vitest-environment jsdom
//
// The wizard's basics step says a date or number problem under its own
// field, and neither goes on nor saves a draft while one stands: an end date
// before the start date, a round count that is not a whole number from 1 to
// 20, and a max players box that is not a whole number. A fee typed below $0
// reads as $0.
import './holdLookOff'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { END_BEFORE_START_MESSAGE, MAX_PLAYERS_MESSAGE, ROUNDS_MESSAGE } from '../../domain/events/basics'

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u-1', user_metadata: {} } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}))

const { TournamentWizard } = await import('@/areas/admin/components/TournamentWizard')

let sent = 0
beforeEach(() => {
  sent = 0
  vi.stubGlobal('fetch', vi.fn(async () => { sent += 1; return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 }) }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function openBasics() {
  const auth = {
    user: { id: 'm-1' }, member: { id: 'm-1', role: 'club_rep', club_id: 'c-1', full_name: 'Sample Person' }, session: null, role: 'club_rep',
    loading: false, memberLoading: false, directedTournamentIds: [], directedTournaments: [], refreshMember: async () => {},
  } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter><TournamentWizard templates={[]} onCancel={() => {}} /></MemoryRouter>
    </AuthContext.Provider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: /Continue/ }))
  fireEvent.change(screen.getByLabelText('Tournament name'), { target: { value: 'Sample Spring Open' } })
  fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2027-03-20' } })
  fireEvent.change(screen.getByLabelText('Location'), { target: { value: 'Lafayette, LA' } })
}

/** Whether a press of the button leaves the wizard on the basics with nothing sent. */
const off = (name: string | RegExp) => {
  fireEvent.click(screen.getByRole('button', { name }))
  const held = sent === 0 && !!screen.queryByLabelText('Tournament name')
  if (!held && sent === 0) fireEvent.click(screen.getByRole('button', { name: /Back/ }))
  return held
}

describe('the wizard\'s basics: dates and numbers', () => {
  it('goes on with the three basics and no problem', async () => {
    await openBasics()
    for (const name of [/Next: Sections/, 'Save draft']) expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(false)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('says an end date before the start date under the end date, and holds both buttons until it is put right', async () => {
    await openBasics()
    const end = screen.getByLabelText(/End date/)
    fireEvent.change(end, { target: { value: '2027-03-19' } })
    expect(screen.getByRole('alert').textContent).toBe(END_BEFORE_START_MESSAGE)
    expect(end.getAttribute('aria-invalid')).toBe('true')
    expect(off(/Next: Sections/)).toBe(true)
    expect(off('Save draft')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(sent).toBe(0)
    fireEvent.change(end, { target: { value: '2027-03-21' } })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(off(/Next: Sections/)).toBe(false)
  })

  it('says a round count that is emptied, 0, a part number or above 20, and takes a whole number in range', async () => {
    await openBasics()
    const other = screen.getByLabelText('Another number of rounds')
    for (const value of ['', '0', '2.5', '21']) {
      fireEvent.change(other, { target: { value: '9' } })
      expect(screen.queryByRole('alert')).toBeNull()
      fireEvent.change(other, { target: { value } })
      expect(screen.getByRole('alert').textContent).toBe(ROUNDS_MESSAGE)
      expect(off(/Next: Sections/)).toBe(true)
      expect(off('Save draft')).toBe(true)
    }
    fireEvent.click(screen.getByRole('button', { name: '4' }))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(off(/Next: Sections/)).toBe(false)
  })

  it('says a max players box that is not a whole number of 1 or more', async () => {
    await openBasics()
    const max = screen.getByLabelText(/Max players/)
    for (const value of ['1.5', '0', '-3']) {
      fireEvent.change(max, { target: { value } })
      expect(screen.getByRole('alert').textContent).toBe(MAX_PLAYERS_MESSAGE)
      expect(off(/Next: Sections/)).toBe(true)
    }
    fireEvent.change(max, { target: { value: '60' } })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('reads a fee typed below $0 as $0', async () => {
    await openBasics()
    fireEvent.click(screen.getByRole('button', { name: /Next: Sections/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    const fee = screen.getAllByRole('spinbutton')[0] as HTMLInputElement
    fireEvent.change(fee, { target: { value: '-5' } })
    expect(fee.value).toBe('0')
    fireEvent.change(fee, { target: { value: '40' } })
    expect(fee.value).toBe('40')
  })
})
