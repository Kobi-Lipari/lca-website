// @vitest-environment jsdom
//
// refreshMember in src/contexts/AuthContext.tsx, for a person who is signed in with a member in hand:
//
// - an answer of 401 ends the session (signed out), as it always has
// - an answer of 503, or a network error, keeps the session and the member, shows the calm notice, and tries
//   again with a wait; when the server answers, the notice goes and the member is the fresh one
// - when it never answers, the member and session are still kept and the notice stays, with a way to try now
//
// The first load with no member is unchanged and stays pinned by auth-first-draw.test.tsx.
// Every person, address and token here is made up.
import { useLayoutEffect } from 'react'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '@/contexts/AuthContext'
import { useAuth } from '@/contexts/auth-context'
import { clientCreated } from '@/lib/authClient'
import type { SupabaseClient } from '@supabase/supabase-js'
import { navPersona, type NavPersona } from './fixtures/navPersonas'

const holder = vi.hoisted(() => ({ client: null as object | null }))
vi.mock('@/lib/supabase', () => ({
  supabase: new Proxy({}, { get: (_target, prop) => Reflect.get(holder.client as object, prop) }),
}))

interface StandInSession {
  access_token: string
  refresh_token: string
  user: { id: string; email: string; user_metadata: Record<string, unknown> }
  aal: 'aal1' | 'aal2'
}

type Listener = (event: string, session: StandInSession | null) => unknown

/** A sign-in client whose listener hears an event only from speak(). */
function standIn(start: StandInSession | null) {
  const listeners = new Set<Listener>()
  const state = { session: start }
  const speak = (event: string, session: StandInSession | null) => {
    state.session = session
    for (const listener of [...listeners]) void listener(event, session)
  }
  holder.client = {
    auth: {
      getSession: async () => ({ data: { session: state.session }, error: null }),
      onAuthStateChange: (listener: Listener) => {
        listeners.add(listener)
        return { data: { subscription: { unsubscribe: () => listeners.delete(listener) } } }
      },
      signOut: async () => {
        speak('SIGNED_OUT', null)
        return { error: null }
      },
      mfa: {
        getAuthenticatorAssuranceLevel: async () => ({
          data: { currentLevel: state.session?.aal ?? null, nextLevel: state.session?.aal ?? null },
          error: null,
        }),
      },
    },
  }
  // As src/lib/supabase.ts reports the client it builds, in the turn it builds it.
  clientCreated(holder.client as SupabaseClient)
  return { speak }
}

function sessionFor(person: NavPersona, token = `tok-${person.key}`): StandInSession {
  return {
    access_token: token,
    refresh_token: `refresh-${person.key}`,
    user: { id: person.user!.id, email: person.user!.email, user_metadata: { role: 'member' } },
    aal: person.aal ?? 'aal1',
  }
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/** How the member's calls are answered right now: each person's own answers, or a failure. */
const mode = { fail: null as null | (() => Response | Promise<Response>) }

function site(people: NavPersona[]) {
  const calls: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input), window.location.href)
      const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
      const call = `${method} ${url.pathname}`
      calls.push(call)
      if (mode.fail) return mode.fail()
      const auth = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined)).get('Authorization') ?? ''
      const person = people.find((p) => auth.endsWith(`tok-${p.key}`)) ?? people[0]
      const answers = person.answers!
      if (call === 'POST /api/me') return json(answers.synced, 201)
      if (call === 'GET /api/me') return json(answers.me)
      if (call === 'GET /api/board/my-seats') return json(answers.mySeats)
      return json({ error: 'Unauthorized' }, 401)
    }),
  )
  return calls
}



let refresh: () => Promise<void> = async () => {}
const seenNow = { member: null as string | null, user: false }
function Hook() {
  const auth = useAuth()
  useLayoutEffect(() => {
    refresh = auth.refreshMember
    seenNow.member = auth.member?.id ?? null
    seenNow.user = !!auth.user
  })
  return null
}

const person = navPersona('admin')

async function signedInWithMember() {
  const calls = site([person])
  const client = standIn(sessionFor(person))
  render(<AuthProvider><Hook /></AuthProvider>)
  await act(async () => client.speak('INITIAL_SESSION', sessionFor(person)))
  await waitFor(() => expect(seenNow.member).toBe(person.user!.id))
  await act(async () => { await new Promise((r) => setTimeout(r, 60)) })
  return { calls }
}

afterEach(() => {
  cleanup()
  holder.client = null
  mode.fail = null
  seenNow.member = null
  seenNow.user = false
  vi.unstubAllGlobals()
})

const NOTICE = /trouble reaching the server, trying again/i

describe('refreshMember with a member in hand', () => {
  it('an answer of 401 signs the person out', async () => {
    await signedInWithMember()
    mode.fail = () => json({ error: 'Unauthorized' }, 401)
    await act(async () => { await refresh() })
    await waitFor(() => expect(seenNow.user).toBe(false))
    expect(seenNow.member).toBeNull()
    expect(screen.queryByText(NOTICE)).toBeNull()
  })

  it.each([
    ['an answer of 503', () => json({ error: 'try again', retryable: true }, 503)],
    ['a network error', () => Promise.reject(new TypeError('Failed to fetch'))],
  ] as const)('%s keeps the session and member, shows the notice and tries again until the server answers', async (_name, failure) => {
    const { calls } = await signedInWithMember()
    const before = calls.length
    mode.fail = failure
    let pending: Promise<void> = Promise.resolve()
    act(() => { pending = refresh() })
    await screen.findByText(NOTICE, undefined, { timeout: 3000 })
    expect(seenNow.user).toBe(true)
    expect(seenNow.member).toBe(person.user!.id)
    mode.fail = null
    await act(async () => { await pending })
    await waitFor(() => expect(screen.queryByText(NOTICE)).toBeNull(), { timeout: 3000 })
    expect(seenNow.user).toBe(true)
    expect(seenNow.member).toBe(person.user!.id)
    expect(calls.slice(before).filter((c) => c === 'GET /api/me').length).toBeGreaterThan(1)
  })

  it('a server that never answers still leaves the person signed in with their member, and the notice stays', async () => {
    await signedInWithMember()
    mode.fail = () => json({ error: 'try again' }, 503)
    await act(async () => { await refresh() })
    expect(seenNow.user).toBe(true)
    expect(seenNow.member).toBe(person.user!.id)
    expect(screen.getByText(NOTICE)).toBeTruthy()
    expect(screen.getByRole('button', { name: /try now/i })).toBeTruthy()
  }, 30000)
})
