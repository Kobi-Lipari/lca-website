// @vitest-environment jsdom
//
// Leaving "view as a member" (exitImpersonation in src/contexts/AuthContext.tsx): the admin's own session comes back first,
// then the session made for the view is closed by its own token and no other the member has. A close that fails keeps
// nobody in the view.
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
const seen = { exit: null as null | (() => Promise<void>), viewing: false }
function Probe() {
  const auth = useAuth()
  useLayoutEffect(() => {
    seen.exit = auth.exitImpersonation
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
afterEach(() => { cleanup(); sessionStorage.clear(); vi.unstubAllGlobals() })

function open(closing: () => Promise<{ error: null }>) {
  let token = 'tok-viewed'
  const user = { id: 'm-viewed', email: 'player@example.com', user_metadata: {} }
  holder.client = {
    auth: {
      getSession: async () => ({ data: { session: { access_token: token, refresh_token: 'refresh', user } }, error: null }),
      setSession: async (next: { access_token: string }) => { did.push(`back to ${next.access_token}`); token = next.access_token; return { error: null } },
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
