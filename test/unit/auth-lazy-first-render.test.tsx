// @vitest-environment jsdom
//
// The first render with the sign-in library loaded on demand
// (src/lib/authClient.ts). A visitor who holds no session, and arrives with
// no sign-in link, is known to be signed out without the library: the first
// draw is the signed-out one (loading false, no user), a call to the
// site's own API sends no sign-in header, and the library is not fetched
// until the page has settled or an action needs it. A visitor with a stored
// session, or a sign-in link in the address, loads it at once and reads the
// session as before. Signing in, signing out and "view as" still work from
// the signed-out page: each starts the library, and its listener, first.
//
// Every person, address and token here is made up.
import { useLayoutEffect } from 'react'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '@/contexts/AuthContext'
import { useAuth, type AuthContextValue } from '@/contexts/auth-context'
import { clientCreated, mayHaveSession } from '@/lib/authClient'
import { authHeaders } from '@/lib/http'

// The unit tests' setup answers "maybe" for every page; these cases ask the real question.
vi.unmock('@/lib/authClient')

const STORED = 'sb-example-auth-token'

const lib = vi.hoisted(() => ({
  fetched: 0,
  listeners: [] as Array<(event: string, session: unknown) => void>,
  session: null as null | { access_token: string; user: { id: string; email: string; user_metadata: Record<string, unknown> } },
  signedInWith: [] as string[],
}))

vi.mock('@/lib/supabase', () => {
  lib.fetched += 1
  const speak = (event: string, session: typeof lib.session) => {
    lib.session = session
    for (const listener of [...lib.listeners]) listener(event, session)
  }
  return {
    supabase: {
      auth: {
        getSession: async () => ({ data: { session: lib.session } }),
        onAuthStateChange: (listener: (event: string, session: unknown) => void) => {
          lib.listeners.push(listener)
          return { data: { subscription: { unsubscribe: () => { lib.listeners = lib.listeners.filter((l) => l !== listener) } } } }
        },
        signInWithPassword: async ({ email }: { email: string }) => {
          lib.signedInWith.push(email)
          speak('SIGNED_IN', { access_token: 'tok-example', user: { id: 'u-example', email, user_metadata: { role: 'member' } } })
          return { error: null }
        },
        signOut: async () => {
          speak('SIGNED_OUT', null)
          return { error: null }
        },
        mfa: {
          getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null }),
        },
      },
    },
  }
})

const draws: Array<{ loading: boolean; user: boolean }> = []
let auth: AuthContextValue
function Probe() {
  const value = useAuth()
  useLayoutEffect(() => {
    auth = value
    draws.push({ loading: value.loading, user: !!value.user })
  })
  return null
}

function open() {
  draws.length = 0
  return render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  )
}


beforeEach(() => {
  lib.session = null
  lib.listeners = []
  lib.signedInWith = []
  // The member's calls never answer: these cases are about the first render, not the profile.
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
  window.history.replaceState(null, '', '/')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  localStorage.clear()
})

describe('mayHaveSession', () => {
  it('is false with nothing stored and a plain address', () => {
    expect(mayHaveSession()).toBe(false)
  })

  it('is true with a stored session', () => {
    localStorage.setItem(STORED, '{}')
    expect(mayHaveSession()).toBe(true)
  })

  it.each(['#access_token=abc&type=recovery', '#error=access_denied&error_code=otp_expired', '?code=abc', '?token_hash=abc&type=signup'])(
    'is true for a sign-in link carrying %s',
    (tail) => {
      window.history.replaceState(null, '', `/${tail}`)
      expect(mayHaveSession()).toBe(true)
    },
  )

  it('is false for the addresses the site\'s own pages use', () => {
    window.history.replaceState(null, '', '/tournaments/example/pairings?round=2#board-4')
    expect(mayHaveSession()).toBe(false)
  })
})

describe('a signed-out visitor, no session stored', () => {
  it('draws signed out at the first draw, with the library not fetched, and sends no sign-in header', async () => {
    const before = lib.fetched
    open()
    expect(draws[0]).toEqual({ loading: false, user: false })
    expect(draws.every((d) => !d.loading && !d.user)).toBe(true)
    expect(lib.fetched).toBe(before)
    expect(await authHeaders()).toEqual({ 'Content-Type': 'application/json' })
    expect(lib.fetched).toBe(before)
  })

  it('fetches the library once the page has settled, then listens as before', async () => {
    vi.useFakeTimers()
    open()
    expect(lib.listeners).toHaveLength(0)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(lib.listeners).toHaveLength(1)
    expect(draws.every((d) => !d.loading && !d.user)).toBe(true)
  })

  it('signing in starts the library and its listener first, and the person is then signed in', async () => {
    open()
    expect(lib.listeners).toHaveLength(0)
    let result: { error: string | null } | undefined
    await act(async () => {
      result = await auth.signIn('player.one@example.org', 'made-up-password')
    })
    expect(result).toEqual({ error: null })
    expect(lib.signedInWith).toEqual(['player.one@example.org'])
    await waitFor(() => expect(auth.user?.email).toBe('player.one@example.org'))
  })

  it('a call made after the library is loaded sends the session\'s token', async () => {
    open()
    await act(async () => {
      await auth.signIn('player.one@example.org', 'made-up-password')
    })
    // The stand-in library reports the client it builds, as src/lib/supabase.ts does.
    const { supabase } = await import('@/lib/supabase')
    clientCreated(supabase as never)
    expect((await authHeaders()) as Record<string, string>).toMatchObject({ Authorization: 'Bearer tok-example' })
  })
})

describe('a visitor with a stored session', () => {
  it('draws loading at the first draw, fetches the library at once and reads the session', async () => {
    localStorage.setItem(STORED, '{}')
    lib.session = { access_token: 'tok-example', user: { id: 'u-example', email: 'player.one@example.org', user_metadata: { role: 'member' } } }
    const before = lib.fetched
    open()
    expect(draws[0]).toEqual({ loading: true, user: false })
    await waitFor(() => expect(auth.user?.id).toBe('u-example'))
    expect(draws.at(-1)).toEqual({ loading: false, user: true })
    expect(lib.fetched).toBeGreaterThanOrEqual(before)
    expect(lib.listeners).toHaveLength(1)
  })

  it('and one arriving by a recovery link loads the library at once too', async () => {
    window.history.replaceState(null, '', '/#access_token=abc&type=recovery')
    open()
    expect(draws[0]).toEqual({ loading: true, user: false })
    await waitFor(() => expect(lib.listeners).toHaveLength(1))
    await waitFor(() => expect(draws.at(-1)?.loading).toBe(false))
  })
})
