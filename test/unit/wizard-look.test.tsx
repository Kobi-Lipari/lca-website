// @vitest-environment jsdom
//
// The wizard on a phone and in dark mode, and the names of its controls:
// - a starting point's date is in words with its weekday, never 2027-01-17;
// - every box and button of the sections table has a name a screen reader says;
// - the Back, Save draft and Next row wraps, so Next is never cut off at 390 pixels;
// - a selected choice keeps a gold edge in dark mode, where the card is navy as well;
// - the rating choice is in sentence case (docs/style/house-style.md).
import './holdLookOff'
import { readFileSync } from 'node:fs'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import type { ApiTournamentListItem } from '@/lib/api'

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u-1', user_metadata: {} } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}))

const { TournamentWizard } = await import('@/areas/admin/components/TournamentWizard')

afterEach(cleanup)

const PAST = { id: 't-past', name: 'Sample Fall Open', date: '2027-01-17', rounds: 4, time_control: 'G/60+5', sections: [{ name: 'Open', entryFee: 30 }], custom_details: null, club_id: null } as unknown as ApiTournamentListItem

function openWizard() {
  const auth = {
    user: { id: 'm-1' }, member: { id: 'm-1', role: 'club_rep', club_id: 'c-1', full_name: 'Sample Person' }, session: null, role: 'club_rep',
    loading: false, memberLoading: false, directedTournamentIds: [], directedTournaments: [], refreshMember: async () => {},
  } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter><TournamentWizard templates={[PAST]} onCancel={() => {}} /></MemoryRouter>
    </AuthContext.Provider>,
  )
}

async function toSections() {
  openWizard()
  fireEvent.click(await screen.findByRole('button', { name: /Continue/ }))
  fireEvent.change(screen.getByLabelText('Tournament name'), { target: { value: 'Sample Spring Open' } })
  fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2027-03-20' } })
  fireEvent.change(screen.getByLabelText('Location'), { target: { value: 'Lafayette, LA' } })
  fireEvent.click(screen.getByRole('button', { name: /Next: Sections/ }))
  fireEvent.click(screen.getByRole('button', { name: 'U1600' }))
}

describe('the wizard\'s look and names', () => {
  it('offers a past tournament with its date in words, under a named list', async () => {
    openWizard()
    fireEvent.click(await screen.findByRole('button', { name: /From an existing tournament/ }))
    const list = screen.getByLabelText('Tournament to copy from')
    const option = Array.from(list.querySelectorAll('option')).find((o) => o.value === 't-past')!
    expect(option.textContent).toBe('Sample Fall Open (Sun, Jan 17, 2027)')
    expect(option.textContent).not.toContain('2027-01-17')
  })

  it('names every control of the sections table', async () => {
    await toSections()
    expect(screen.getByLabelText('Entry fee for U1600, in dollars')).toBeTruthy()
    expect(screen.getByLabelText('Prize fund for U1600')).toBeTruthy()
    expect(screen.getByLabelText('Custom section name')).toBeTruthy()
    const remove = screen.getByRole('button', { name: 'Remove section U1600' })
    fireEvent.click(remove)
    expect(screen.queryByLabelText('Entry fee for U1600, in dollars')).toBeNull()
  })

  it('lets the Back, Save draft and Next row wrap on a narrow screen', async () => {
    await toSections()
    const next = screen.getByRole('button', { name: /Next: Schedule/ })
    expect(next.parentElement!.className).toContain('flex-wrap')
    expect(next.parentElement!.parentElement!.className).toContain('flex-wrap')
  })

  it('keeps a gold edge on a selected choice in dark mode, and none on the others', async () => {
    await toSections()
    expect(screen.getByRole('button', { name: 'U1600' }).className).toContain('dark:border-lca-gold')
    expect(screen.getByRole('button', { name: 'U1800' }).className).not.toContain('dark:border-lca-gold')
  })

  it('writes the rating choice in sentence case', async () => {
    openWizard()
    fireEvent.click(await screen.findByRole('button', { name: /Continue/ }))
    expect(screen.getByRole('button', { name: 'US Chess rated' })).toBeTruthy()
    expect(screen.queryByText('US Chess Rated')).toBeNull()
  })

  it('keeps the manage page\'s tabs at the width of their words, so the bar scrolls on a phone', () => {
    const page = readFileSync('src/pages/TournamentManagePage.tsx', 'utf8')
    expect(page).toContain('\'relative shrink-0 whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition-colors\'')
  })
})
