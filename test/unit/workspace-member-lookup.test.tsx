// @vitest-environment jsdom
// test/unit/workspace-member-lookup.test.tsx
// The Workspace's Member lookup: one person at a time, by name. A director is not sent the member list: nothing is
// asked until three letters are typed, the few who match are drawn with their US Chess ID and membership and no
// address, and a search that cannot be answered says so under the box. Every name is made up. The real page runs
// through the real client, with fetch stubbed.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { MEMBERS_FIND_MIN } from '../../domain/contracts/members'

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-lookup' } } }) } },
}))

const { WorkspacePage } = await import('@/pages/WorkspacePage')
const { MEMBER_FIND_MIN } = await import('@/areas/admin/components/MemberLookup')

const FOUND = { id: 'm-1', full_name: 'Player Twin', uscf_id: '30000001', membership_status: 'expired', membership_expiry: '2026-03-01' }

let asked: string[] = []
/** The searches the stand-in refuses, as a failed request would. */
let failing = new Set<string>()

beforeEach(() => {
  asked = []
  failing = new Set()
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    asked.push(url)
    if (url.startsWith('/api/admin/members?')) {
      const find = new URL(url, 'https://example.org').searchParams.get('find')!
      if (failing.has(find)) return new Response(JSON.stringify({ error: 'The search cannot be made right now. Try again later.' }), { status: 503 })
      const match = FOUND.full_name.toLowerCase().includes(find.toLowerCase())
      return new Response(JSON.stringify({ members: match ? [FOUND] : [], more: find === 'Player' }), { status: 200 })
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
    session: null, role: 'tournament_director', loading: false, memberLoading: false, seats: [],
    directedTournamentIds: [], directedTournaments: [], refreshMember: async () => {},
  } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/workspace?tab=lookup']}>
        <Routes><Route path="/workspace" element={<WorkspacePage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
  return screen.findByLabelText('Look up a member by name')
}

const type = (box: HTMLElement, words: string) => act(async () => { fireEvent.change(box, { target: { value: words } }) })
const lookups = () => asked.filter((u) => u.startsWith('/api/admin/members'))

describe('the Workspace\'s Member lookup, by name', () => {
  it('asks nothing until three letters are typed, and never for the list', async () => {
    const box = await openLookup()
    await type(box, 'Pl')
    await act(() => new Promise((r) => setTimeout(r, 400)))
    expect(lookups()).toEqual([])
    await type(box, 'Player')
    await screen.findByText('Player Twin')
    expect(lookups()).toEqual(['/api/admin/members?find=Player'])
    expect(screen.getByText('US Chess ID 30000001')).toBeTruthy()
    expect(screen.getByText('Expired')).toBeTruthy()
    expect(screen.getByText('More people match. Type more of the name.')).toBeTruthy()
    expect(document.body.textContent).not.toContain('@')
  })

  it('says when no one matches, and says a search that could not be made, keeping the box', async () => {
    const box = await openLookup()
    await type(box, 'Nobody')
    await screen.findByText('No members match "Nobody".')
    failing.add('Player')
    await type(box, 'Player')
    await screen.findByText('The search cannot be made right now. Try again later.')
    expect(screen.getByLabelText('Look up a member by name')).toBe(box)
  })

  it('holds the page\'s fewest letters to the server\'s', () => {
    expect(MEMBER_FIND_MIN).toBe(MEMBERS_FIND_MIN)
  })
})
