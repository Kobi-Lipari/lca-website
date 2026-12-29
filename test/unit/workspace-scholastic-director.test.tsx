// @vitest-environment jsdom
// test/unit/workspace-scholastic-director.test.tsx
// The Scholastic Director on a plain member's account: the Workspace offers New tournament, and no member lookup.
// The wizard says the events are free and must say they are scholastic.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok-scholastic' } } }) } },
}))

const { WorkspacePage } = await import('@/pages/WorkspacePage')

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ tournaments: [] }), { status: 200 })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function open(seats: Array<{ slug: string }>) {
  const auth = {
    user: { id: 'm-seat' }, member: { id: 'm-seat', role: 'member', club_id: null, full_name: 'Player Seat' },
    session: null, role: 'member', loading: false, memberLoading: false, seats,
    directedTournamentIds: [], directedTournaments: [], refreshMember: async () => {},
  } as unknown as AuthContextValue
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/workspace']}>
        <Routes><Route path="/workspace" element={<WorkspacePage />} /></Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('the Scholastic Director\'s Workspace', () => {
  it('offers New tournament, and says in the wizard what such an event must be', async () => {
    open([{ slug: 'scholastic-director' }])
    fireEvent.click(await screen.findByRole('button', { name: 'New tournament' }))
    expect(screen.getByText(/Scholastic events are free for now/)).toBeTruthy()
    expect(screen.queryByRole('tab', { name: 'Member lookup' })).toBeNull()
  })

  it('offers it to no member without the seat', async () => {
    open([])
    await screen.findByText(/Tournaments · 0 current/)
    expect(screen.queryByRole('button', { name: 'New tournament' })).toBeNull()
  })
})
