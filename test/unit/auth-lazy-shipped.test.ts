// @vitest-environment jsdom
//
// The sign-in library as the site ships it, with the lazyAuth switch as
// declared (not stood in for): a visitor is known to be signed out without
// the library only when the browser holds no stored session and the address
// carries no sign-in, magic-link, recovery or confirmation marker. Every
// other visitor loads the library with the page.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FEATURES } from '@/lib/features'
import { knownSignedOut } from '@/lib/authClient'

function at(path: string) {
  history.replaceState(null, '', path)
}

beforeEach(() => {
  localStorage.clear()
  at('/')
})
afterEach(() => {
  localStorage.clear()
  at('/')
})

describe('the shipped lazyAuth switch', () => {
  it('is on', () => {
    expect(FEATURES.lazyAuth).toBe(true)
  })

  it('knows a visitor with nothing stored and a plain address is signed out', () => {
    expect(knownSignedOut()).toBe(true)
    at('/clubs?region=north')
    expect(knownSignedOut()).toBe(true)
  })

  it('does not for a stored session', () => {
    localStorage.setItem('sb-example-auth-token', '{}')
    expect(knownSignedOut()).toBe(false)
  })

  it.each([
    ['a magic link by code', '/login?code=example'],
    ['a magic link by token hash', '/login?token_hash=example&type=magiclink'],
    ['a password reset link', '/reset-password#access_token=example&refresh_token=example&type=recovery'],
    ['a link that failed', '/login#error=access_denied&error_code=otp_expired'],
  ])('does not for %s', (_name, path) => {
    at(path)
    expect(knownSignedOut()).toBe(false)
  })

  it('does not where storage cannot be read, so the library is asked as before', () => {
    const real = Object.getOwnPropertyDescriptor(window, 'localStorage')!
    Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('blocked') } })
    try {
      expect(knownSignedOut()).toBe(false)
    } finally {
      Object.defineProperty(window, 'localStorage', real)
    }
  })
})
