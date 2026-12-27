// @vitest-environment jsdom
//
// The log in page holds the syncMember it had before the sign-in. Calling it afterwards must leave the member who
// signed in in hand: it once put them away, so the event page they returned to showed no family.
import './holdLookOff'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Listener = (event: string, session: unknown) => unknown
const signIn = vi.hoisted(() => ({ listeners: new Set<Listener>() }))
const person = { id: 'u1', email: 'dana@example.org', fullName: 'Dana Test', role: 'member' }

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
      onAuthStateChange: (listener: Listener) => {
        signIn.listeners.add(listener)
        return { data: { subscription: { unsubscribe: () => signIn.listeners.delete(listener) } } }
      },
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null }) },
    },
  },
}))
vi.mock('@/areas/membership/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/areas/membership/api')>()),
  syncMember: async () => person,
  getMe: async () => ({ member: person, registrations: [], directedTournaments: [] }),
}))
vi.mock('@/areas/governance/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getMySeats: async () => ({ seats: [], managedClubs: [] }),
}))

const { AuthProvider } = await import('@/contexts/AuthContext')
const { useAuth } = await import('@/contexts/auth-context')

let first: (() => Promise<void>) | null = null
function Probe() {
  const { member, syncMember, loading } = useAuth()
  first ??= syncMember
  return <p>{loading ? 'loading' : member?.fullName ?? 'no member'}</p>
}

afterEach(() => { cleanup(); first = null })

describe('signing in', () => {
  it('keeps the member when the function held from before the sign-in is called', async () => {
    render(<AuthProvider><Probe /></AuthProvider>)
    await screen.findByText('no member')
    // The page draws with the session before its member arrives, as it does in a browser.
    act(() => {
      for (const l of [...signIn.listeners]) void l('SIGNED_IN', { access_token: 't', user: { id: 'u1', email: person.email, user_metadata: {} } })
    })
    await screen.findByText('Dana Test')
    await act(async () => { await first!() })
    await waitFor(() => expect(screen.getByText('Dana Test')).toBeTruthy())
  })
})
