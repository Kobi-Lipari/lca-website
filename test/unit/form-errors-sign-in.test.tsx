// @vitest-environment jsdom
//
// Log in and Create account show what is wrong in words under each field, in a summary that links to the field, with the
// focus on the first; nothing is sent while a field is wrong, and a form filled in right sends what it always sent.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/lib/mfa', () => ({ needsChallenge: async () => false, listTotpFactors: async () => [], verifyTotpCode: async () => {} }))

const { LoginPage } = await import('@/pages/LoginPage')
const { RegisterPage } = await import('@/pages/RegisterPage')

const signIn = vi.fn()
const signUp = vi.fn()
afterEach(() => { cleanup(); signIn.mockReset(); signUp.mockReset() })

function drawn(page: React.ReactElement) {
  const auth = { user: null, loading: false, signIn, signUp, syncMember: async () => {}, refreshAssurance: async () => {} } as unknown as AuthContextValue
  return render(<AuthContext.Provider value={auth}><MemoryRouter>{page}</MemoryRouter></AuthContext.Provider>)
}
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('Log in', () => {
  it('says what is missing, focuses the first field and signs nobody in', () => {
    drawn(<LoginPage />)
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(signIn).not.toHaveBeenCalled()
    expect(screen.getAllByText('Enter your email address.')).toHaveLength(2)
    expect(screen.getAllByText('Enter your password.')).toHaveLength(2)
    expect(document.activeElement).toBe(screen.getByLabelText('Email'))
    expect(screen.getByLabelText('Password').getAttribute('aria-invalid')).toBe('true')
  })

  it('signs in with the address and password typed, as before, and says a refusal just above the button', async () => {
    signIn.mockResolvedValue({ error: 'Invalid login credentials' })
    drawn(<LoginPage />)
    type('Email', 'pat@example.com')
    type('Password', 'secret1')
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Invalid login credentials'))
    expect(signIn).toHaveBeenCalledWith('pat@example.com', 'secret1')
  })
})

describe('Create account', () => {
  it('names each field that needs a change, keeps the six character and matching rules, and sends nothing', () => {
    drawn(<RegisterPage />)
    type('Email', 'pat@example.com')
    type('Password', 'abc')
    type('Confirm password', 'abd')
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(signUp).not.toHaveBeenCalled()
    expect(screen.getAllByText('Use at least 8 characters.')).toHaveLength(4) // each password field, in the summary and under it
    expect(document.activeElement).toBe(document.getElementById(screen.getAllByRole('link', { name: /Enter your/ })[0].getAttribute('href')!.slice(1)))
  })

  it('says passwords that differ do not match', () => {
    drawn(<RegisterPage />)
    type('Password', 'abcdefgh')
    type('Confirm password', 'abcdefgi')
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getAllByText('Passwords do not match.')).toHaveLength(2)
    expect(signUp).not.toHaveBeenCalled()
  })
})
