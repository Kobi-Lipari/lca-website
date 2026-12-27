// @vitest-environment jsdom
//
// A new account that has to confirm its address: Create account says so in
// place of the form, and the page the person was going to (a join with its
// membership, an event with its section) is kept for when they come back.
// Every person is made up and no request leaves the test.
import './holdLookOff'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { keepPlace, keptPlace, keptTier } from '@/components/auth/profileStep'
import { renewalTier } from '@/areas/membership/joinPath'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/mfa', () => ({ needsChallenge: async () => false, listTotpFactors: async () => [], verifyTotpCode: async () => {} }))
vi.mock('@/areas/membership/components/UscfSearchInput', () => ({ default: () => null }))

const { LoginPage } = await import('@/pages/LoginPage')
const { RegisterPage } = await import('@/pages/RegisterPage')

const EVENT = '/tournaments/fx-t-open?section=Under%201200'
const EMAIL = 'pat.sample@example.org'

function visitor(more: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: null, session: null, member: null, role: 'member', loading: false, memberLoading: false, impersonating: null,
    signIn: vi.fn(async () => ({ error: null })),
    signUp: vi.fn(async () => ({ error: null, needsEmailConfirmation: true, alreadyRegistered: false })),
    syncMember: vi.fn(async () => {}),
    refreshAssurance: async () => {},
    ...more,
  } as unknown as AuthContextValue
}

function Where() {
  const location = useLocation()
  return <output data-testid="where">{`${location.pathname}${location.search}`}</output>
}

function draw(path: string | { pathname: string; state?: unknown }, auth: AuthContextValue) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <Where />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

function createAccount() {
  fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Pat' } })
  fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Sample' } })
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: EMAIL } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'fixture-password' } })
  fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'fixture-password' } })
  fireEvent.click(screen.getByLabelText('I am 13 or older.'))
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('Create account when the address has to be confirmed', () => {
  it('draws "Check your email" in place of the form, with the focus on it', async () => {
    draw('/register', visitor())
    createAccount()
    const heading = await screen.findByRole('heading', { name: 'Check your email' })
    // The page moves focus in an effect, which can run just after the heading is found.
    await waitFor(() => expect(document.activeElement).toBe(heading))
    expect(screen.queryByRole('button', { name: 'Create account' })).toBeNull()
    expect(screen.queryByLabelText('Email')).toBeNull()
    expect(screen.getByText(EMAIL)).toBeTruthy()
  })

  it('keeps the event and section, and sends them with the sign-up', async () => {
    const auth = visitor()
    draw({ pathname: '/register', state: { from: EVENT } }, auth)
    createAccount()
    await screen.findByRole('heading', { name: 'Check your email' })
    expect(vi.mocked(auth.signUp).mock.calls[0][2]).toMatchObject({ returnTo: EVENT })
    expect(keptPlace(EMAIL)).toBe(EVENT)
    expect(keptPlace('someone.else@example.org')).toBeNull()
  })

  it('returns there on a later log in that was handed no page', async () => {
    keepPlace(EVENT, EMAIL)
    draw('/login', visitor())
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: EMAIL } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'fixture-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe(EVENT))
  })

  it('keeps the membership picked on the join page, for the pages that offer one', () => {
    keepPlace('/join?tier=family', EMAIL)
    expect(keptTier(EMAIL)).toBe('family')
    const member = { email: EMAIL, membership_status: 'none', membership_type: null, guardian_id: null }
    expect(renewalTier(member as never)).toBe('family')
  })
})
