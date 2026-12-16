// @vitest-environment jsdom
//
// The sign-in library cannot be fetched (src/lib/authClient.ts): the failure
// is not kept, a form is told in words, a public call still goes out and a
// stored session ends its loading as signed out. This file's own page state:
// the fetch is made once per file, so these cases sit apart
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
import { authHeaders } from '@/lib/http'

const flags = vi.hoisted(() => ({ lazyAuth: true }))
vi.mock('@/lib/features', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/features')>()
  return { ...real, FEATURES: new Proxy(real.FEATURES, { get: (t, k) => (k === 'lazyAuth' ? flags.lazyAuth : Reflect.get(t, k)) }) }
})

const STORED = 'sb-example-auth-token'

const lib = vi.hoisted(() => ({
  fetched: 0,
  listeners: [] as Array<(event: string, session: unknown) => void>,
  session: null as null | { access_token: string; user: { id: string; email: string; user_metadata: Record<string, unknown> } },
  signedInWith: [] as string[],
  failFetch: false,
}))

vi.mock('@/lib/supabase', () => {
  if (lib.failFetch) throw new Error('the file is gone')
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
  lib.failFetch = false
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
  window.history.replaceState(null, '', '/')
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('the library fails to load, then loads', () => {
  it('a public call still goes out, with no token, when the library cannot be fetched after a session was stored', async () => {
    localStorage.setItem(STORED, '{}')
    lib.failFetch = true
    expect(await authHeaders()).toEqual({ 'Content-Type': 'application/json' })
  })

  it('a stored session whose library will not load ends loading, as signed out', async () => {
    localStorage.setItem(STORED, '{}')
    lib.failFetch = true
    open()
    await waitFor(() => expect(draws.at(-1)?.loading).toBe(false))
    expect(draws.at(-1)?.user).toBe(false)
  })

  it('signing in reports a failed fetch in words, and the next try fetches again (last: it ends with the library loaded)', async () => {
    open()
    lib.failFetch = true
    let first: { error: string | null } | undefined
    await act(async () => {
      first = await auth.signIn('player.one@example.org', 'made-up-password')
    })
    expect(first?.error).toMatch(/could not be loaded/)
    expect(lib.signedInWith).toEqual([])
    lib.failFetch = false
    let second: { error: string | null } | undefined
    await act(async () => {
      second = await auth.signIn('player.one@example.org', 'made-up-password')
    })
    expect(second).toEqual({ error: null })
    expect(lib.signedInWith).toEqual(['player.one@example.org'])
  })
})

