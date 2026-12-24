// @vitest-environment jsdom
//
// Leaving "view as a member" (exitImpersonation in src/contexts/AuthContext.tsx): the admin's own session comes back first,
// then the session made for the view is closed by its own token and no other the member has. A close that fails keeps
// nobody in the view. Signing out ends the view first; a tab that only heard of the view (another tab started it, or the
// one that did was closed) still shows it and ends it; and where the admin's session cannot come back, the viewed one is
// ended rather than left signed in.
//
// Every person, address and token here is made up.
import { useLayoutEffect } from 'react'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '@/contexts/AuthContext'
import { useAuth } from '@/contexts/auth-context'
import { clientCreated } from '@/lib/authClient'
import type { SupabaseClient } from '@supabase/supabase-js'

const holder = vi.hoisted(() => ({ client: null as object | null }))
vi.mock('@/lib/supabase', () => ({
  supabase: new Proxy({}, { get: (_target, prop) => Reflect.get(holder.client as object, prop) }),
}))

const did: string[] = []
const seen = { exit: null as null | (() => Promise<void>), signOut: null as null | (() => Promise<void>), viewing: false }
function Probe() {
  const auth = useAuth()
  useLayoutEffect(() => {
    seen.exit = auth.exitImpersonation
    seen.signOut = auth.signOut
    seen.viewing = !!auth.impersonating
  })
  return null
}

const run = (work?: () => Promise<void>) => act(async () => { await work?.(); await new Promise((r) => setTimeout(r, 40)) })

beforeEach(() => {
  did.length = 0
  sessionStorage.setItem('lca_admin_session_stash', JSON.stringify({ access_token: 'tok-admin', refresh_token: 'refresh-admin' }))
  sessionStorage.setItem('lca_impersonation_target', JSON.stringify({ id: 'm-viewed', fullName: 'Player One', email: 'player@example.com' }))
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })))
})
afterEach(() => { cleanup(); sessionStorage.clear(); localStorage.clear(); vi.unstubAllGlobals() })

function open(closing: () => Promise<{ error: null }>, restore: { error: Error | null } = { error: null }) {
  let token = 'tok-viewed'
  const user = { id: 'm-viewed', email: 'player@example.com', user_metadata: {} }
  holder.client = {
    auth: {
      getSession: async () => ({ data: { session: { access_token: token, refresh_token: 'refresh', user } }, error: null }),
      setSession: async (next: { access_token: string }) => { did.push(`back to ${next.access_token}`); if (!restore.error) token = next.access_token; return restore },
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      signOut: async () => { did.push('signed out here'); return { error: null } },
      admin: { signOut: (jwt: string, scope: string) => { did.push(`closed ${jwt} ${scope}`); return closing() } },
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null }) },
    },
  }
  clientCreated(holder.client as SupabaseClient)
  render(<AuthProvider><Probe /></AuthProvider>)
}

describe('leaving the view of a member', () => {
  it.each([
    ['closes', async () => ({ error: null })],
    ['cannot be closed', async () => { throw new Error('offline') }],
  ] as const)('brings the admin back, then ends the one session made for the view: %s', async (_how, closing) => {
    open(closing as () => Promise<{ error: null }>)
    await run()
    expect(seen.viewing).toBe(true)
    await run(() => seen.exit!())
    expect(did).toEqual(['back to tok-admin', 'closed tok-viewed local'])
    expect(seen.viewing).toBe(false)
  })
})

describe('a view that is not left by its Exit button', () => {
  const closes = async () => ({ error: null })
  const target = () => JSON.stringify({ id: 'm-viewed', fullName: 'Player One', email: 'player@example.com' })

  it('is ended before signing out, so the sign-out is the admin\'s own', async () => {
    open(closes)
    await run()
    await run(() => seen.signOut!())
    expect(did).toEqual(['back to tok-admin', 'closed tok-viewed local', 'signed out here'])
    expect(vi.mocked(fetch).mock.calls.map(([url]) => String(url))).toContain('/api/admin/impersonate/end')
  })

  it('still shows in a tab that only heard of it, and its Exit ends the viewed session there', async () => {
    sessionStorage.clear()
    localStorage.setItem('lca_impersonation_target', target())
    open(closes)
    await run()
    expect(seen.viewing).toBe(true)
    await run(() => seen.exit!())
    expect(did).toEqual(['signed out here'])
    expect(seen.viewing).toBe(false)
    expect(localStorage.getItem('lca_impersonation_target')).toBeNull()
  })

  it('ends the viewed session when the admin\'s own cannot come back', async () => {
    open(closes, { error: new Error('expired') })
    await run()
    await run(() => seen.exit!())
    expect(did).toEqual(['back to tok-admin', 'signed out here'])
    expect(seen.viewing).toBe(false)
  })

  it('is dropped when another tab ends it', async () => {
    open(closes)
    await run()
    await run(async () => { window.dispatchEvent(new StorageEvent('storage', { key: 'lca_impersonation_target', newValue: null })) })
    expect(seen.viewing).toBe(false)
    expect(sessionStorage.getItem('lca_admin_session_stash')).toBeNull()
  })
})
