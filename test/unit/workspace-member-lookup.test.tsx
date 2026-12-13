// @vitest-environment jsdom
// test/unit/workspace-member-lookup.test.tsx
// The Workspace's Member lookup for a director, read a page at a time (the paging plan's third part): it asks the
// server for the first page of active members, draws the table read-only, and when a search cannot be answered it
// says so above the table and keeps the search box, so the words can be changed and asked again. Every name and
// address is made up. The real page runs through the real client, with fetch stubbed.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { asMembersPage } from './helpers/membersPage'

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-lookup' } } }) } },
}))

const { WorkspacePage } = await import('@/pages/WorkspacePage')

const PLAYERS = Array.from({ length: 130 }, (_, i) => {
  const n = String(i + 1).padStart(3, '0')
  return { id: `m-${n}`, full_name: `Player ${n}`, email: `player-${n}@example.org`, uscf_id: null, membership_status: 'active', membership_expiry: null }
})

let asked: string[] = []
/** The searches the stand-in refuses, as a failed request would. */
let failing = new Set<string>()

beforeEach(() => {
  asked = []
  failing = new Set()
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    asked.push(url)
    if (url.startsWith('/api/admin/members?')) {
      const q = new URL(url, 'https://example.org').searchParams.get('q')
      if (q && failing.has(q)) return new Response(JSON.stringify({ error: 'The search could not be answered.' }), { status: 500 })
      return new Response(JSON.stringify(asMembersPage(PLAYERS, url)), { status: 200 })
    }
    return new Response(JSON.stringify({ tournaments: [] }), { status: 200 })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function openLookup() {
  const auth = {
    user: { id: 'm-director' }, member: { id: 'm-director', role: 'tournament_director', club_id: null, full_name: 'Player Director' },
    session: null, role: 'tournament_director', loading: false, memberLoading: false,
    directedTournamentIds: [], directedTournaments: [], refreshMember: async () => {},
  } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/workspace?tab=lookup']}>
        <Routes><Route path="/workspace" element={<WorkspacePage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  await screen.findByText('Members · 130 active')
}

describe('the Workspace\'s Member lookup, a page at a time', () => {
  it('reads the first 100 active members, read-only, with "Show more"', async () => {
    await openLookup()
    expect(asked.filter((u) => u.startsWith('/api/admin/members'))).toEqual(['/api/admin/members?filter=active&limit=100'])
    expect(screen.getAllByRole('row')).toHaveLength(101)
    expect(screen.queryByLabelText('Name for Player 001')).toBeNull()
    expect(screen.getByRole('button', { name: 'Show 30 more (30 left)' })).toBeTruthy()
  })

  it('says a search that could not be answered above the table, and keeps the box to ask again', async () => {
    await openLookup()
    failing.add('player 12')
    const box = screen.getByPlaceholderText('Search name, email, US Chess ID…')
    box.focus()
    fireEvent.change(box, { target: { value: 'Player 12' } })
    expect((await screen.findByRole('alert')).textContent).toBe('The search could not be answered.')
    expect(screen.getByPlaceholderText('Search name, email, US Chess ID…')).toBe(box)
    expect(document.activeElement).toBe(box)
    fireEvent.change(box, { target: { value: 'Player 120' } })
    await waitFor(() => expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Members · 1 match of 130'))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('sends at most 100 characters of a search, as the server takes', async () => {
    await openLookup()
    const box = screen.getByPlaceholderText('Search name, email, US Chess ID…')
    await act(async () => { fireEvent.change(box, { target: { value: 'x'.repeat(130) } }) })
    await screen.findByText(`No members match "${'x'.repeat(130)}".`)
    const search = asked.filter((u) => u.includes('q='))
    expect(new URL(search.at(-1)!, 'https://example.org').searchParams.get('q')).toBe('x'.repeat(100))
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
