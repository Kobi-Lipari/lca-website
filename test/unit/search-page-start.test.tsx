// @vitest-environment jsdom
//
// The search combobox and the /search page (WS02 step 10): ARIA 1.2 combobox
// roles, the arrow keys by aria-activedescendant, Enter, Escape, the
// announced count, and the page's chips; the server's answer is a stand-in.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SearchResponse } from '@domain/contracts/search'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

const flags = vi.hoisted(() => ({ newLook: true, newNav: true, siteSearch: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  const switched = Object.fromEntries(Object.keys(flags).map((n) => [n, { get: () => flags[n as keyof typeof flags], enumerable: true }]))
  return { ...real, FEATURES: Object.defineProperties({ ...real.FEATURES }, switched) }
})
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
const ask = vi.hoisted(() => vi.fn())
vi.mock('@/lib/searchApi', () => ({ fetchSearch: ask }))

const { SearchCombobox } = await import('@/components/search/SearchCombobox')
const { SearchPage } = await import('@/pages/SearchPage')

const ANSWER: SearchResponse = {
  q: 'baton',
  groups: [
    { type: 'tournaments', label: 'Tournaments', items: [{ id: 't1', title: 'Baton Rouge Open', meta: 'Sat, Jan 9, 2027', href: '/tournaments/t1', tag: { label: 'Registration open', tone: 'open' } }] },
    { type: 'clubs', label: 'Clubs', items: [{ id: 'c1', title: 'Baton Rouge Chess Club', href: '/clubs/c1' }] },
  ],
}

const signedOut = { user: null, session: null, member: null, role: 'member', seats: [], managedClubs: [], isBoardMember: false, directedTournamentIds: [], loading: false } as unknown as AuthContextValue

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname + l.search}</div>
}

function mount(ui: React.ReactNode, at = '/') {
  return render(
    <AuthContext.Provider value={signedOut}>
      <MemoryRouter initialEntries={[at]}>
        {ui}
        <Where />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

let n = 0
beforeEach(() => {
  ask.mockReset()
  ask.mockImplementation(async (q: string) => ({ q, groups: [] }) satisfies SearchResponse)
})
afterEach(cleanup)
const fresh = () => `zz${++n}qx`
const page = (at: string) => mount(<Routes><Route path="/search" element={<SearchPage />} /></Routes>, at)
const DESTINATIONS = ['This weekend', 'Scholastic tournaments', 'Find a club', 'Join or renew', 'Contact']

describe('SearchPage header, starting points and empty states', () => {
  it('has the standard page header with the one h1', () => {
    page('/search')
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Search'])
  })

  it('offers the five destinations under the box before anything is asked, with no "Type at least two letters"', () => {
    page('/search')
    const list = screen.getByRole('region', { name: 'Popular places' })
    expect(Array.from(list.querySelectorAll('a')).map((a) => a.textContent)).toEqual(DESTINATIONS)
    expect(Array.from(list.querySelectorAll('a')).map((a) => a.getAttribute('href'))).toEqual(['/tournaments?when=weekend', '/scholastic', '/clubs', '/membership', '/contact'])
    expect(document.body.textContent).not.toContain('Type at least two letters')
    expect(screen.getByRole('status').textContent).toContain('start with one of these')
  })

  it('suggests the same places, Contact among them, when nothing is found', async () => {
    page(`/search?q=${fresh()}`)
    const list = await screen.findByRole('region', { name: 'Try one of these instead' })
    expect(Array.from(list.querySelectorAll('a')).map((a) => a.textContent)).toEqual(DESTINATIONS)
    expect(screen.getByRole('status').textContent).toBe('No results')
  })

  it('does not suggest them next to real results', async () => {
    ask.mockImplementation(async (q: string) => ({ q, groups: [{ type: 'clubs', label: 'Clubs', items: [{ id: 'c1', title: 'Baton Rouge Chess Club', href: '/clubs/c1' }] }] }))
    page(`/search?q=${fresh()}`)
    await screen.findByRole('link', { name: /Baton Rouge Chess Club/ })
    expect(screen.queryByRole('region', { name: 'Try one of these instead' })).toBeNull()
  })
})
