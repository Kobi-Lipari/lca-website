// @vitest-environment jsdom
//
// Create account and the page a person was on their way to. Someone who
// presses Register on an event while signed out is sent to Log in with that
// page handed on (src/pages/TournamentDetailPage.tsx), and a page that needs a
// sign-in hands on its own address (src/components/auth/ProtectedRoute.tsx).
// Here the real pages are drawn with the sign-in itself stood in for, and:
//
// - "Create one" on Log in hands the page on to Create account, and "Log in"
//   on Create account hands it back;
// - a new account goes to that page, not to My LCA, and to My LCA when no page
//   was handed on;
// - someone already signed in who reaches Create account with a page handed
//   to it is sent straight there;
// - a page that is not on this site is never gone to;
// - a page that needs a sign-in hands on its query and its hash as well as
//   its path, so a link to one tab of My LCA opens that tab after the sign-in.
import './holdLookOff'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { User } from '@supabase/supabase-js'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/mfa', () => ({
  needsChallenge: async () => false,
  listTotpFactors: async () => [],
  verifyTotpCode: async () => {},
}))
// The US Chess search is not part of this: it asks the server as the person types.
vi.mock('@/areas/membership/components/UscfSearchInput', () => ({ default: () => null }))

const { LoginPage } = await import('@/pages/LoginPage')
const { RegisterPage } = await import('@/pages/RegisterPage')
const { ProtectedRoute } = await import('@/components/auth/ProtectedRoute')

const EVENT = '/tournaments/fx-t-open'

function visitor(signUp: ReturnType<typeof vi.fn>, signedIn = false): AuthContextValue {
  return {
    user: signedIn ? ({ id: 'fx-m-new' } as User) : null,
    session: null,
    member: null,
    role: 'member',
    seats: [],
    managedClubs: [],
    isBoardMember: false,
    assuranceLevel: signedIn ? 'aal1' : null,
    mfaRequired: false,
    directedTournaments: [],
    directedTournamentIds: [],
    loading: false,
    memberLoading: false,
    impersonating: null,
    signIn: vi.fn(async () => ({ error: null })),
    signUp,
    syncMember: vi.fn(async () => {}),
    refreshAssurance: async () => {},
    signOut: async () => {},
  } as unknown as AuthContextValue
}

/** Writes out where the page is and the page it was handed. */
function Where() {
  const location = useLocation()
  const from = (location.state as { from?: unknown } | null)?.from
  return (
    <>
      <output data-testid="where">{`${location.pathname}${location.search}${location.hash}`}</output>
      <output data-testid="handed">{typeof from === 'string' ? from : ''}</output>
    </>
  )
}

function draw(path: string | { pathname: string; search?: string; hash?: string; state?: unknown }, auth: AuthContextValue) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <Where />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/dashboard" element={<ProtectedRoute finishingProfile><p>My LCA</p></ProtectedRoute>} />
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

const where = () => screen.getByTestId('where').textContent
const handed = () => screen.getByTestId('handed').textContent

function fillIn() {
  fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Pat' } })
  fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Sample' } })
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'pat.sample@example.org' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'fixture-password' } })
  fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'fixture-password' } })
  fireEvent.click(screen.getByLabelText('I am 13 or older.'))
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
}

let signUp: ReturnType<typeof vi.fn>

beforeEach(() => {
  signUp = vi.fn(async () => ({ error: null, needsEmailConfirmation: false, alreadyRegistered: false }))
})
afterEach(cleanup)

describe('Create account and the page a person was going to', () => {
  it('is handed the page by "Create one" on Log in, and hands it back by "Log in"', () => {
    draw({ pathname: '/login', state: { from: EVENT } }, visitor(signUp))
    fireEvent.click(screen.getByRole('link', { name: 'Create one' }))
    expect(where()).toBe('/register')
    expect(handed()).toBe(EVENT)
    fireEvent.click(screen.getByRole('link', { name: 'Log in' }))
    expect(where()).toBe('/login')
    expect(handed()).toBe(EVENT)
  })

  it('goes to that page once the account is made', async () => {
    draw({ pathname: '/register', state: { from: EVENT } }, visitor(signUp))
    fillIn()
    await waitFor(() => expect(where()).toBe(EVENT))
    expect(signUp).toHaveBeenCalledTimes(1)
  })

  it('goes to My LCA when no page was handed on', async () => {
    draw('/register', visitor(signUp))
    fillIn()
    await waitFor(() => expect(where()).toBe('/dashboard'))
  })

  it('sends someone already signed in straight to the page', () => {
    draw({ pathname: '/register', state: { from: `${EVENT}?payment=cancelled` } }, visitor(signUp, true))
    expect(where()).toBe(`${EVENT}?payment=cancelled`)
  })

  it('never goes to a page that is not on this site', async () => {
    draw({ pathname: '/register', state: { from: '//example.org/elsewhere' } }, visitor(signUp))
    fillIn()
    await waitFor(() => expect(where()).toBe('/dashboard'))
  })
})

describe('a page that needs a sign-in', () => {
  it('hands on its query and its hash with its path', () => {
    draw({ pathname: '/dashboard', search: '?tab=family', hash: '#family' }, visitor(signUp))
    expect(where()).toBe('/login')
    expect(handed()).toBe('/dashboard?tab=family#family')
  })
})

describe('the event a visitor was registering for', () => {
  it('is named on Log in and on Create account', () => {
    draw({ pathname: '/login', state: { from: EVENT, eventName: 'Example Spring Open' } }, visitor(signUp))
    expect(screen.getByText(/Log in to register for Example Spring Open/)).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'Create one' }))
    expect(screen.getByText(/account to register for Example Spring Open/)).toBeTruthy()
  })
})

describe('what Create account says before it is sent', () => {
  it('says the account is free and not a membership, with a way to join, the password rule and what a US Chess ID is', () => {
    draw('/register', visitor(vi.fn()))
    expect(document.body.textContent).toContain('An account is free and is not an LCA membership.')
    expect(screen.getByRole('link', { name: 'Join LCA' }).getAttribute('href')).toBe('/join')
    const password = document.getElementById('password') as HTMLInputElement
    expect(document.getElementById(password.getAttribute('aria-describedby')!)!.textContent).toBe('At least 6 characters.')
    expect(screen.getByRole('link', { name: 'US Chess ID' }).getAttribute('href')).toBe('/glossary#us-chess-id')
    expect(screen.getByRole('link', { name: 'join US Chess' }).getAttribute('href')).toBe('https://new.uschess.org/join-us-chess')
  })
})
