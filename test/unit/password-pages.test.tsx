// @vitest-environment jsdom
//
// The two password pages, as a person on a phone meets them
// (src/pages/ForgotPasswordPage.tsx, src/pages/ResetPasswordPage.tsx), drawn
// with the sign-in service stood in for:
//
// - their one button and their fields are the size Log in's are (44 pixels
//   tall), and their labels and button are in sentence case as Log in's are;
// - what went wrong is said as an alert, so a screen reader reads it;
// - after "Check your email", a mistyped address can be put right without
//   leaving the page, and the address typed is kept.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fx = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
  getSession: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      resetPasswordForEmail: fx.resetPasswordForEmail,
      updateUser: fx.updateUser,
      getSession: fx.getSession,
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}))

const { ForgotPasswordPage } = await import('@/pages/ForgotPasswordPage')
const { ResetPasswordPage } = await import('@/pages/ResetPasswordPage')

const { noteRecovery } = await import('@/lib/recovery')

const ADDRESS = 'player-one@example.org'
const tall = (el: HTMLElement) => /(^|\s)(h-11|min-h-11)(\s|$)/.test(el.className)

beforeEach(() => {
  fx.resetPasswordForEmail.mockReset().mockResolvedValue({ error: null })
  fx.updateUser.mockReset().mockResolvedValue({ error: null })
  fx.getSession.mockReset().mockResolvedValue({ data: { session: { user: { id: 'fx-m-reset' } } } })
})
afterEach(cleanup)

describe('Forgot password', () => {
  const draw = () => render(<MemoryRouter><ForgotPasswordPage /></MemoryRouter>)

  it('has a field and a button as tall as Log in\'s', () => {
    draw()
    expect(tall(screen.getByLabelText('Email'))).toBe(true)
    expect(tall(screen.getByRole('button', { name: 'Send reset link' }))).toBe(true)
  })

  it('says what went wrong as an alert', async () => {
    fx.resetPasswordForEmail.mockResolvedValue({ error: { message: 'Something broke' } })
    draw()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: ADDRESS } })
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Something broke')
  })

  it('lets a mistyped address be put right after the link is sent', async () => {
    draw()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: ADDRESS } })
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(await screen.findByText('Check your email')).toBeTruthy()
    const other = screen.getByRole('button', { name: 'Use a different email' })
    expect(tall(other)).toBe(true)
    fireEvent.click(other)
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe(ADDRESS)
    expect(screen.getByRole('button', { name: 'Send reset link' })).toBeTruthy()
  })
})

describe('Reset password', () => {
  const draw = () => render(<MemoryRouter><ResetPasswordPage /></MemoryRouter>)

  // The page is reached through a reset link, unless a test says otherwise.
  beforeEach(() => noteRecovery('fx-m-reset'))
  afterEach(() => sessionStorage.clear())

  it('offers no new password to a sign-in that did not come from a reset link', async () => {
    sessionStorage.clear()
    draw()
    expect((await screen.findByRole('alert', {}, { timeout: 4000 })).textContent).toContain('opens from a password reset link')
    expect(screen.queryByLabelText('New password')).toBeNull()
  })

  it('offers no new password on another account\'s reset link', async () => {
    sessionStorage.clear()
    noteRecovery('fx-m-other')
    draw()
    expect(await screen.findByRole('link', { name: 'Request a new link' }, { timeout: 4000 })).toBeTruthy()
    expect(screen.queryByLabelText('New password')).toBeNull()
  })

  it('names its fields and button in sentence case, each as tall as Log in\'s', async () => {
    draw()
    expect(screen.getByRole('heading', { level: 1, name: 'Reset password' })).toBeTruthy()
    expect(tall(await screen.findByLabelText('New password'))).toBe(true)
    expect(tall(screen.getByLabelText('Confirm password'))).toBe(true)
    expect(tall(screen.getByRole('button', { name: 'Update password' }))).toBe(true)
  })

  it('says two passwords that differ as an alert, and sends nothing', async () => {
    draw()
    fireEvent.change(await screen.findByLabelText('New password'), { target: { value: 'fixture-password' } })
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'fixture-passwerd' } })
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Passwords do not match.')
    expect(fx.updateUser).not.toHaveBeenCalled()
  })

  it('says a link that cannot be used as an alert, with a way to ask for another', async () => {
    window.location.hash = '#error=access_denied&error_description=Email+link+is+invalid+or+has+expired'
    draw()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('That reset link has expired. Request a new one below.'))
    expect(screen.getByRole('link', { name: 'Request a new link' }).getAttribute('href')).toBe('/forgot-password')
    window.location.hash = ''
  })
})
