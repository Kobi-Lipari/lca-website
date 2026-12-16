// @vitest-environment jsdom
//
// The homepage's search band (WS02 step 10, homeSearch): nothing with the
// switch off, one named combobox in a labelled region with it on.
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ homeSearch: false }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: Object.defineProperties({ ...real.FEATURES }, { homeSearch: { get: () => flags.homeSearch, enumerable: true } }) }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
const { HomeSearchBand } = await import('@/components/search/HomeSearchBand')

const auth = { user: null, session: null, member: null, role: 'member', seats: [], managedClubs: [], isBoardMember: false, directedTournamentIds: [], loading: false } as unknown as AuthContextValue
const draw = () =>
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter>
        <HomeSearchBand />
      </MemoryRouter>
    </AuthContext.Provider>,
  )

afterEach(cleanup)

describe('HomeSearchBand', () => {
  it('draws nothing with homeSearch off', () => {
    flags.homeSearch = false
    const { container } = draw()
    expect(container.innerHTML).toBe('')
  })
  it('draws a labelled region with one combobox with it on', () => {
    flags.homeSearch = true
    draw()
    expect(screen.getByRole('region', { name: 'Search the site' })).toBeTruthy()
    expect(screen.getAllByRole('combobox')).toHaveLength(1)
  })
})
