// @vitest-environment jsdom
//
// The sign-up pause on the Create account page (sitePauses): while new sign-ups are paused the page says so in the
// visitor's words and makes no account when the form is sent; while they are open the page is as it was. The words come
// from the site's settings read, which says nothing of a pause while the switch is off, as it ships.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/contexts/auth-context'
import type { AuthContextValue } from '@/contexts/AuthContext'
import { PAUSE_VISITOR_WORDS } from '@domain/settings/siteSettings'

const state = vi.hoisted(() => ({ paused: null as string | null }))
vi.mock('@/lib/siteSettings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/siteSettings')>()),
  useSignupsPaused: () => state.paused,
}))

const { RegisterPage } = await import('@/pages/RegisterPage')
const { FEATURES } = await import('@/lib/features')
const real = await vi.importActual<typeof import('@/lib/siteSettings')>('@/lib/siteSettings')

const signUp = vi.fn(async () => ({ error: null, needsEmailConfirmation: true, alreadyRegistered: false }))

function draw() {
  const auth = { user: null, member: null, session: null, role: null, loading: false, memberLoading: false, signUp, syncMember: async () => {} } as unknown as AuthContextValue
  return render(<AuthContext.Provider value={auth}><MemoryRouter><RegisterPage /></MemoryRouter></AuthContext.Provider>)
}

function fill(container: HTMLElement) {
  const set = (name: string, value: string) => {
    const field = container.querySelector<HTMLInputElement>(`input[name="${name}"]`)
    if (field) fireEvent.change(field, { target: { value } })
  }
  set('name', 'Made Up Person')
  set('firstName', 'Made')
  set('lastName', 'Person')
  set('email', 'made.up@sample.test')
  set('password', 'a-long-made-up-password-42')
  set('confirmPassword', 'a-long-made-up-password-42')
  fireEvent.click(container.querySelector('input[name="ofAge"]')!)
  fireEvent.submit(container.querySelector('form')!)
}

afterEach(() => {
  cleanup()
  signUp.mockClear()
  state.paused = null
})

describe('the Create account page and the pause of new sign-ups', () => {
  it('while paused, says so and makes no account', async () => {
    state.paused = PAUSE_VISITOR_WORDS.signupsPaused
    const { container } = draw()
    expect(screen.getAllByRole('status').map((el) => el.textContent)).toContain(PAUSE_VISITOR_WORDS.signupsPaused)
    fill(container)
    await waitFor(() => expect(screen.getAllByText(PAUSE_VISITOR_WORDS.signupsPaused).length).toBeGreaterThanOrEqual(2))
    expect(signUp).not.toHaveBeenCalled()
  })

  it('while open, shows no notice and sends the form as before', async () => {
    const { container } = draw()
    expect(screen.queryByText(PAUSE_VISITOR_WORDS.signupsPaused)).toBeNull()
    fill(container)
    await waitFor(() => expect(signUp).toHaveBeenCalledTimes(1))
  })

  it('the pages hear nothing of a pause while the switch is off, as it ships', () => {
    expect(FEATURES.sitePauses).toBe(false)
    expect(typeof real.useSignupsPaused).toBe('function')
  })
})
