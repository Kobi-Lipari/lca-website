// functions/utils/auth.ts: what the server says when the sign-in service cannot be asked.
//
// - a 401 or a 403 from the service, or a plain error with no status, is a real no: 401 Unauthorized
// - a 500, a 503, a 429, a failed fetch (status 0) and a service that never answers are unknown: 503 with
//   Retry-After, never 401
// - verifySupabaseUser throws AuthUnavailableError for the unknown cases and returns null for a real no
// - requireUser and optionalAuthedMember turn the unknown into the 503
//
// The sign-in service is stood in for; nothing here calls out. Every token and person is made up.
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Env } from '../../functions/types'

type Answer = () => Promise<unknown>
const state = vi.hoisted(() => ({ answer: null as (() => Promise<unknown>) | null, options: null as unknown }))

vi.mock('@supabase/supabase-js', () => ({
  createClient: (_url: string, _key: string, options: unknown) => { state.options = options; return { auth: { getUser: () => state.answer!() } } },
}))
vi.mock('../../functions/utils/admin/members', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../functions/utils/admin/members')>()
  return { ...real, getMemberById: async () => ({ id: 'player-one', role: 'member' }) }
})

const auth = await import('../../functions/utils/auth')
const { AuthUnavailableError, verifySupabaseUser, requireUser, optionalAuthedMember } = auth

const env = { DB: {} as D1Database, SUPABASE_URL: 'https://example.invalid', SUPABASE_SERVICE_ROLE_KEY: 'example' } as unknown as Env
const withToken = () => new Request('https://example.org/api/me', { headers: { Authorization: 'Bearer example.token.here' } })
const noToken = () => new Request('https://example.org/api/me')

const reply = (error: { name?: string; message?: string; status?: number } | null): Answer => async () =>
  error ? { data: { user: null }, error: { message: 'x', ...error } } : { data: { user: { id: 'player-one' } }, error: null }

afterEach(() => { vi.unstubAllGlobals(); state.answer = null })

describe('a real rejection stays a 401', () => {
  it.each([
    ['401', { name: 'AuthApiError', status: 401 }],
    ['403', { name: 'AuthApiError', status: 403 }],
    ['400', { name: 'AuthApiError', status: 400 }],
    ['an error with no status', { message: 'invalid token' }],
  ])('%s from the service', async (_label, error) => {
    state.answer = reply(error)
    expect(await verifySupabaseUser(withToken(), env)).toBeNull()
    const res = await requireUser(withToken(), env)
    expect(res).toBeInstanceOf(Response)
    expect((res as Response).status).toBe(401)
    expect(await optionalAuthedMember(withToken(), env)).toBeNull()
  })

  it('no token is null without asking the service', async () => {
    state.answer = () => { throw new Error('must not be asked') }
    expect(await verifySupabaseUser(noToken(), env)).toBeNull()
    expect(((await requireUser(noToken(), env)) as Response).status).toBe(401)
  })

  it('a valid token returns the user', async () => {
    state.answer = reply(null)
    expect(await verifySupabaseUser(withToken(), env)).toMatchObject({ id: 'player-one' })
  })
})

describe('an unreachable service is a 503, never a 401', () => {
  const unknown: Array<[string, Answer]> = [
    ['500', reply({ name: 'AuthApiError', status: 500 })],
    ['503', reply({ name: 'AuthRetryableFetchError', status: 503 })],
    ['429', reply({ name: 'AuthApiError', status: 429 })],
    ['a failed fetch (status 0)', reply({ name: 'AuthRetryableFetchError', status: 0 })],
    ['a thrown network failure', async () => { throw new TypeError('fetch failed') }],
  ]

  it.each(unknown)('%s', async (_label, answer) => {
    state.answer = answer
    await expect(verifySupabaseUser(withToken(), env)).rejects.toBeInstanceOf(AuthUnavailableError)
    const res = (await requireUser(withToken(), env)) as Response
    expect(res.status).toBe(503)
    expect(res.headers.get('Retry-After')).toBe('5')
    expect(res.status).not.toBe(401)
    const optional = (await optionalAuthedMember(withToken(), env)) as Response
    expect(optional.status).toBe(503)
  })

  it('a service that never answers is cut off by an abort signal on its request, and the abort reads as unreachable', async () => {
    state.answer = reply(null)
    await verifySupabaseUser(withToken(), env)
    const seen: Array<AbortSignal | undefined> = []
    vi.stubGlobal('fetch', async (_url: unknown, init?: RequestInit) => { seen.push(init?.signal ?? undefined); return new Response('{}') })
    const options = state.options as { global: { fetch: (url: string, init?: RequestInit) => Promise<Response> } }
    await options.global.fetch('https://example.invalid/auth/v1/user')
    expect(seen[0]).toBeInstanceOf(AbortSignal)
    expect(seen[0]!.aborted).toBe(false)
    // What the library reports for an aborted fetch.
    state.answer = reply({ name: 'AuthRetryableFetchError', status: 0 })
    expect(((await requireUser(withToken(), env)) as Response).status).toBe(503)
  })
})

describe('a header that holds no token is a 401 without asking the service', () => {
  const ask = (authorization: string) => new Request('https://example.org/api/me', { headers: { Authorization: authorization } })
  const notAsked = () => { throw new Error('must not be asked') }

  it.each([
    ['Basic credentials', 'Basic ZXhhbXBsZTpleGFtcGxl'],
    ['an empty token', 'Bearer '],
    ['a token with a space', 'Bearer example token'],
    ['a token with a quote', 'Bearer "example"'],
    ['a token with a comma', 'Bearer example,token'],
    ['a token too long to be a session', `Bearer ${'a'.repeat(auth.MAX_TOKEN_LENGTH + 1)}`],
    ['the scheme in lower case', 'bearer example.token.here'],
  ])('%s', async (_label, authorization) => {
    state.answer = notAsked
    expect(await verifySupabaseUser(ask(authorization), env)).toBeNull()
    expect(((await requireUser(ask(authorization), env)) as Response).status).toBe(401)
    expect(await optionalAuthedMember(ask(authorization), env)).toBeNull()
  })

  it('stays a 401 while the service is down, never a 503', async () => {
    state.answer = async () => { throw new TypeError('fetch failed') }
    expect(((await requireUser(ask('Basic ZXhhbXBsZTpleGFtcGxl'), env)) as Response).status).toBe(401)
    expect(((await requireUser(ask('Bearer example token'), env)) as Response).status).toBe(401)
  })

  it('a token of the right characters, at the longest allowed, is still sent to the service to check', async () => {
    let asked = 0
    state.answer = async () => { asked += 1; return { data: { user: null }, error: { name: 'AuthApiError', status: 401, message: 'x' } } }
    for (const token of ['example.token.here', 'tok-admin', 'abc~+/=', 'a'.repeat(auth.MAX_TOKEN_LENGTH)]) {
      expect(((await requireUser(ask(`Bearer ${token}`), env)) as Response).status).toBe(401)
    }
    expect(asked).toBe(4)
  })
})
