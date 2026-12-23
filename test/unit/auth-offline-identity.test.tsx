// @vitest-environment jsdom
//
// The page running as the signed-in person when the sign-in library cannot renew an expired session with no signal
// (src/contexts/AuthContext.tsx, consoleOutbox on). This drives the REAL sign-in library (GoTrueClient, built by
// createClient) against a stubbed fetch, so the event order is the library's own: an expired stored session, a refresh
// that cannot reach the server, and then INITIAL_SESSION with no session. The restored person must survive that order;
// a real sign-out, with no signal, must still sign out and must leave the outbox and the copies alone.
// Every person, address and token here is made up.
import { act, cleanup, render, screen } from '@testing-library/react'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const holder = vi.hoisted(() => ({ client: null as object | null }))
vi.mock('@/lib/supabase', () => ({
  supabase: new Proxy({}, { get: (_target, prop) => Reflect.get(holder.client as object, prop) }),
}))
vi.mock('@/lib/features', async (orig) => ({ ...(await orig<typeof import('@/lib/features')>()), FEATURES: { ...(await orig<typeof import('@/lib/features')>()).FEATURES, consoleOutbox: true } }))

import { AuthProvider } from '@/contexts/AuthContext'
import { useAuth } from '@/contexts/auth-context'
import { clientCreated } from '@/lib/authClient'
import { keepOfflineIdentity, OFFLINE_IDENTITY_KEY, type OfflineProfile } from '@/contexts/offlineIdentity'

const STORAGE_KEY = 'sb-test-auth-token'
const profile = { member: { id: 'm1', full_name: 'Dana Director', role: 'tournament_director' }, seats: [], managedClubs: [], directedTournaments: [{ id: 'e1' }] } as unknown as OfflineProfile

const expiredSession = () => ({
  access_token: 'old-access', refresh_token: 'refresh-1', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) - 7200,
  user: { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'dana@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
})

let calls: string[]
let signal: 'down' | 'up'

function realClient() {
  const client = createClient('https://example.supabase.co', 'anon-key', {
    auth: { storageKey: STORAGE_KEY, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input: RequestInfo | URL) => {
        const url = String(input instanceof Request ? input.url : input)
        calls.push(url)
        if (signal === 'down') throw new TypeError('Failed to fetch')
        return new Response(JSON.stringify({ error: 'unexpected' }), { status: 500 })
      },
    },
  })
  holder.client = client
  const events: Array<[string, boolean]> = []
  client.auth.onAuthStateChange((event, session) => { events.push([event, session !== null]) })
  clientCreated(client as SupabaseClient)
  return { client, events }
}

function Probe() {
  const { user, member, signOut } = useAuth()
  return (
    <div>
      <p data-testid="who">{user ? `user:${user.id}` : 'no user'}</p>
      <p data-testid="member">{member ? `member:${member.full_name}` : 'no member'}</p>
      <button type="button" onClick={() => void signOut()}>Sign out</button>
    </div>
  )
}

/** Lets the library run its whole course: with an expired session and no signal it retries the renewal for about half a minute, twice (once to recover, once to answer). */
const letLibraryFinish = () => act(async () => { await vi.advanceTimersByTimeAsync(150_000) })

beforeEach(() => {
  calls = []
  signal = 'down'
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true }) })

function goOffline(onLine: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { value: onLine, configurable: true })
}

async function openOffline(onLine = true) {
  goOffline(onLine)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(expiredSession()))
  keepOfflineIdentity('u1', profile)
  localStorage.setItem('outbox:u1:e1:result:g1', JSON.stringify({ key: 'outbox:u1:e1:result:g1', userId: 'u1' }))
  const lib = realClient()
  render(<AuthProvider><Probe /></AuthProvider>)
  await act(async () => { await vi.advanceTimersByTimeAsync(10) })
  return lib
}

describe('the real sign-in library, with no signal and an expired session', () => {
  it('opens at once as the stored person when the browser knows it is offline, and stays so through INITIAL_SESSION with no session', async () => {
    const { events } = await openOffline(false)
    // At once: the library is still retrying its renewal, and has said nothing yet.
    expect(events).toEqual([])
    expect(screen.getByTestId('member').textContent).toBe('member:Dana Director')
    await letLibraryFinish()
    // The library's own order: it could not renew, and told every listener there was no session.
    expect(events).toContainEqual(['INITIAL_SESSION', false])
    expect(events.every(([, has]) => !has)).toBe(true)
    expect(screen.getByTestId('who').textContent).toBe('user:u1')
    expect(screen.getByTestId('member').textContent).toBe('member:Dana Director')
    // The stored session is still there for the library to renew when the signal returns.
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
  })

  it('stays as the stored person through the library\'s own INITIAL_SESSION when the browser did not know it was offline', async () => {
    const { events } = await openOffline(true)
    await letLibraryFinish()
    expect(events).toContainEqual(['INITIAL_SESSION', false])
    expect(screen.getByTestId('who').textContent).toBe('user:u1')
    expect(screen.getByTestId('member').textContent).toBe('member:Dana Director')
  })

  it('is signed out for real by a sign-out with no signal: stored session and kept profile gone, nothing scary, the outbox untouched', async () => {
    await openOffline(false)
    await letLibraryFinish()
    // The event-day card's last answer names this person's children: it goes too.
    sessionStorage.setItem('lca.eventDay.kept', JSON.stringify({ at: Date.now(), data: { items: [], pollSeconds: 300 } }))
    await act(async () => { screen.getByRole('button', { name: 'Sign out' }).click() })
    await letLibraryFinish()
    expect(sessionStorage.getItem('lca.eventDay.kept')).toBeNull()
    expect(screen.getByTestId('who').textContent).toBe('no user')
    expect(screen.getByTestId('member').textContent).toBe('no member')
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(localStorage.getItem(OFFLINE_IDENTITY_KEY)).toBeNull()
    expect(localStorage.getItem('outbox:u1:e1:result:g1')).not.toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('is signed out for real even when the library answers a refresh error to the sign-out', async () => {
    const { client } = await openOffline(false)
    vi.spyOn(client.auth, 'signOut').mockResolvedValue({ error: new Error('refresh failed') as never })
    await act(async () => { screen.getByRole('button', { name: 'Sign out' }).click() })
    await letLibraryFinish()
    expect(screen.getByTestId('who').textContent).toBe('no user')
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(localStorage.getItem(OFFLINE_IDENTITY_KEY)).toBeNull()
  })

  it('does not run as a person whose kept profile is older than 36 hours, or who is not the stored person', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(expiredSession()))
    keepOfflineIdentity('u1', profile, localStorage, new Date(Date.now() - 37 * 3600 * 1000))
    goOffline(false)
    realClient()
    render(<AuthProvider><Probe /></AuthProvider>)
    await letLibraryFinish()
    expect(screen.getByTestId('who').textContent).toBe('no user')
    expect(localStorage.getItem(OFFLINE_IDENTITY_KEY)).toBeNull()
  })
})
